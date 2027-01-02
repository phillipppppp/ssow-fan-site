/* ============================================================
   Whale World — the game on your phone, over the same Wi-Fi.

       node tools/world-phone.js          (or double-click tools/play-on-phone.cmd)
       node tools/world-phone.js --open   opens it on this computer too (tools/play-whale-world.cmd)
       node tools/world-phone.js --listen the page where you listen to all sounds (tools/listen-to-whale-world.cmd)
       node tools/world-phone.js --crowd  with 20 pretend whales that walk around, nobody has to log in (tools/play-with-20-whales.cmd)
       node tools/world-phone.js --crowd --chat  the same, and they talk: try the chat (tools/try-the-chat.cmd)
       node tools/world-phone.js --real   with the real Discord, only on this computer (tools/play-with-real-discord.cmd)

   Prints an address to type on the phone. It works as long as the
   window is open and this computer is on. Nothing is published: only
   devices in your own network can open it, and they only get what the
   site itself shows to everybody, nothing else of this folder.

   The gate, with the usernames, runs here too: tools/dev-world.ts, the
   real code with a database that only lives as long as this window.
   Discord is a pretend one (/discord) with a few test accounts, because
   the real one sends you back only to addresses that are in our app, and
   so is OpenSea (/opensea), with a few made-up wallets. The admin page
   opens only on this computer itself.

   --real: the real Discord, with your own account. For this test the app
   has the address http://localhost:8080/world/, so it works only here
   and only on that port. Which app, server and role: see numbers().
   OpenSea and the SSoW indexer are the real ones then too, if their key
   and login are on this computer: see kept().

   The doors of the town open real pages: poker, Whale Pool and the
   minigames play on the real servers there, like on the site.
   ============================================================ */

'use strict';

const { spawn, spawnSync } = require('child_process');
const dgram = require('dgram');
const fs = require('fs');
const http = require('http');
const path = require('path');
const readline = require('readline');

const ROOT = path.join(__dirname, '..');
const TYPES = {
    '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
    '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.svg': 'image/svg+xml'
};
const FOLDERS = ['world', 'data', 'images'];                    /* like tools/build.js: these folders ... */
const PAGES = /\.(html|js|css)$/;                               /* ... and the pages beside them */
const NEVER = /^config\.|admin.*\.(html|js)$/;                  /* no settings, and no admin pages */
const PRIVATE = /^\/world\/admin\./;                             /* the one of the town: only on this computer itself */
const PRETEND = { '/discord': path.join(__dirname, 'world-discord.html'), '/opensea': path.join(__dirname, 'world-opensea.html') };
/* the page where the owner listens to the sounds before they go into the game */
const LISTEN = { '/world/listen': listening, '/world/listen.js': function () { return fs.readFileSync(path.join(__dirname, 'world-listen.js')); } };
const OPENSEA = 'https://opensea.io/settings/profile';          /* and the real page, where the bio is */
const PORT = 8080;                                              /* the address in our Discord app has this one too */
const NUMBERS = path.join(process.env.LOCALAPPDATA || '', 'whale-world', 'discord.json');
const ASKED = [['client', 'Client ID (discord.com/developers, your app, OAuth2)'], ['server', 'Server ID (right-click the server in Discord)'], ['role', 'Role ID (right-click the holder role)']];
const LONGEST = 16384;                                          /* a question for the gate: the gate itself takes even less */

/* '/world/map.js' -> the file on this computer: made fresh at every visit, so only names that are on the list can be asked for */
function files() {
    const list = new Map();
    const add = function (name) { if (TYPES[path.extname(name)]) list.set('/' + name, path.join(ROOT, name)); };
    const all = function (folder) {
        fs.readdirSync(path.join(ROOT, folder), { withFileTypes: true }).forEach(function (one) {
            const name = folder + '/' + one.name;
            if (one.isDirectory()) all(name); else if (one.isFile()) add(name);
        });
    };
    FOLDERS.forEach(all);
    fs.readdirSync(ROOT, { withFileTypes: true }).forEach(function (one) { if (one.isFile() && PAGES.test(one.name) && !NEVER.test(one.name)) add(one.name); });
    list.set('/world/', path.join(ROOT, 'world', 'index.html'));
    return list;
}

/* the page of the town, with its sound and with the buttons of tools/world-listen.js */
function listening() {
    const more = ['sound-make.js', 'music.js', 'sound.js', 'sound-panel.js'], page = fs.readFileSync(path.join(ROOT, 'world', 'index.html'), 'utf8'), tag = function (f) { return '<script src="' + f + '"></script>\n    '; };
    return page.replace('<script src="world.js"></script>', function (own) { return more.filter(function (f) { return !page.includes('"' + f + '"'); }).map(tag).join('') + own + '\n    ' + tag('listen.js'); });
}

/* addresses that only exist inside a home network, and this computer itself */
function isHome(address) {
    const a = String(address || '').replace(/^::ffff:/, '');
    return a === '::1' || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)\d+(\.\d+){1,2}$/.test(a);
}

function isMe(address) { return /^(::1|(::ffff:)?127(\.\d+){3})$/.test(String(address || '')); }

/* o: gate, the port of tools/dev-world.ts on this computer; real: is it the real Discord and OpenSea?; who: says where a visit comes
   from (only tests change it) */
function serve(o) {
    const gate = o && o.gate, who = o && o.who || function (req) { return req.socket.remoteAddress; };

    function toGate(req, res, say, asked, from) {
        const parts = [], no = function (code, text, why) { say(code, JSON.stringify({ error: text, why: why }), { 'Content-Type': 'application/json' }); };
        let size = 0;
        req.on('data', function (d) { size += d.length; if (size <= LONGEST) parts.push(d); });
        req.on('end', function () {
            if (size > LONGEST) { no(413, 'That is too long.', 'bad'); return; }
            let question = null;
            const body = Buffer.concat(parts);
            try { question = JSON.parse(body.toString('utf8')); } catch (e) { /* below */ }
            if (!question || typeof question !== 'object') { no(400, 'That is not a question we know.', 'bad'); return; }
            if (/^admin_/.test(question.action) && !isMe(from)) { no(403, 'The admin page only opens on the computer itself.', 'bad'); return; }
            /* sent on as it was read here, so that the gate can't read something else in it */
            const text = Buffer.from(JSON.stringify(question)), head = { 'Content-Type': 'text/plain', 'Content-Length': text.length, 'X-Forwarded-For': String(from).replace(/^::ffff:/, '') };
            if (req.headers.origin) head.Origin = req.headers.origin;
            const on = http.request({ host: '127.0.0.1', port: gate, path: asked === '/dev' ? '/dev' : '/', method: 'POST', headers: head, timeout: 60000 }, function (r) {
                res.writeHead(r.statusCode, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
                r.pipe(res);
            });
            on.on('timeout', function () { on.destroy(); });
            on.on('error', function () { if (res.headersSent) res.destroy(); else no(503, 'The gate is not running. Close the window and start again.', 'trouble'); });
            on.end(text);
        });
    }

    const site = http.createServer(function (req, res) {
        const say = function (code, text, head) { res.writeHead(code, Object.assign({ 'Content-Type': 'text/plain; charset=utf-8' }, head)); res.end(text); };
        const from = who(req);
        if (!isHome(from)) { req.socket.destroy(); return; }
        if (gate && req.method === 'POST' && (req.url === '/gate' || req.url === '/dev')) { toGate(req, res, say, req.url, from); return; }
        if (req.method !== 'GET' && req.method !== 'HEAD') { say(405, 'only for looking', { Allow: 'GET, HEAD' }); return; }
        const asked = req.url.split('?')[0];
        if (asked === '/' || asked === '/world') { say(302, '', { Location: '/world/' }); return; }
        if (o && o.real && asked === '/opensea') { say(302, '', { Location: OPENSEA }); return; }
        if (LISTEN[asked]) { const data = LISTEN[asked](); res.writeHead(200, { 'Content-Type': TYPES[asked.endsWith('.js') ? '.js' : '.html'], 'Content-Length': Buffer.byteLength(data), 'Cache-Control': 'no-store' }); res.end(req.method === 'HEAD' ? undefined : data); return; }
        const file = gate && !o.real && PRETEND[asked] || files().get(asked);
        if (!file || PRIVATE.test(asked) && !isMe(from)) { say(404, 'not here'); return; }
        fs.readFile(file, function (error, data) {
            if (error) { say(404, 'not here'); return; }
            /* some phones don't count the line to the other whales as "self": here its address is this computer's */
            if (gate && asked === '/world/' && /^[\w.:-]+$/.test(req.headers.host || '')) data = Buffer.from(String(data).replace("connect-src 'self'", "connect-src 'self' ws://" + req.headers.host));
            res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)], 'Content-Length': data.length, 'Cache-Control': 'no-store' });
            res.end(req.method === 'HEAD' ? undefined : data);
        });
    });
    /* the line to the other whales: handed on to the gate, which knows whether it may */
    site.on('upgrade', function (req, socket, first) {
        const from = who(req), words = String(req.headers['sec-websocket-protocol'] || '');
        socket.on('error', function () { socket.destroy(); });
        if (!gate || !isHome(from) || req.url !== '/walk' || words.length > 2000) { socket.destroy(); return; }
        const on = http.request({ host: '127.0.0.1', port: gate, path: '/walk', headers: { Connection: 'Upgrade', Upgrade: 'websocket', Origin: req.headers.origin || '', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': req.headers['sec-websocket-key'] || '', 'Sec-WebSocket-Protocol': words } });
        on.on('error', function () { socket.destroy(); });
        on.on('response', function (r) { r.resume(); socket.end('HTTP/1.1 ' + r.statusCode + ' No\r\nConnection: close\r\nContent-Length: 0\r\n\r\n'); });
        on.on('upgrade', function (r, line, more) {
            const h = r.headers;
            socket.write('HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Accept: ' + h['sec-websocket-accept'] + (h['sec-websocket-protocol'] ? '\r\nSec-WebSocket-Protocol: ' + h['sec-websocket-protocol'] : '') + '\r\n\r\n');
            socket.setNoDelay(true); line.setNoDelay(true);
            if (more.length) socket.write(more);
            if (first.length) line.write(first);
            line.on('error', function () { socket.destroy(); });
            line.on('close', function () { socket.destroy(); });
            socket.on('close', function () { line.destroy(); });
            line.pipe(socket); socket.pipe(line);
        });
        on.end();
    });
    return site;
}

/* This computer's address in the network that leads to the internet (the Wi-Fi), not one of a virtual network.
   Asking for the way there sends nothing. */
function address() {
    return new Promise(function (ok) {
        const probe = dgram.createSocket('udp4'), done = function (a) { try { probe.close(); } catch (e) { /* already closed */ } ok(a); };
        probe.on('error', function () { done(null); });
        probe.connect(53, '1.1.1.1', function () { done(probe.address().address); });
    });
}

/* The newest copy of deno 2 that npx has fetched on this computer, or null. We start it ourselves: npx looks for a newer one
   on the internet every time, and when one of its starts gets stuck, all others wait for that one. */
function deno(cache) {
    const all = [], at = cache || path.join(process.env.LOCALAPPDATA || '', 'npm-cache', '_npx');
    (fs.existsSync(at) ? fs.readdirSync(at) : []).forEach(function (name) {
        const home = path.join(at, name, 'node_modules', 'deno'), file = path.join(home, 'deno.exe');
        if (!fs.existsSync(file)) return;
        const v = JSON.parse(fs.readFileSync(path.join(home, 'package.json'), 'utf8')).version.split('.').map(Number);
        if (v[0] === 2) all.push({ file: file, age: v[1] * 1000 + v[2] });
    });
    return all.length ? all.sort(function (a, b) { return b.age - a.age; })[0].file : null;
}

/* Our Discord app, our server and the holder role: { client, server, role }. Asked for once, then kept on this computer, outside of
   the project. They are not secret; the secret of the app is never asked for here. say: shows a question → the answer */
async function numbers(say, file) {
    const at = file || NUMBERS, all = {};
    const isId = function (v) { return typeof v === 'string' && /^\d{15,20}$/.test(v); };
    let kept = null;
    try { kept = JSON.parse(fs.readFileSync(at, 'utf8')); } catch (e) { /* not there, or not to be read: ask again */ }
    if (kept && ASKED.every(function (a) { return isId(kept[a[0]]); }) && kept.role !== kept.server) return { client: kept.client, server: kept.server, role: kept.role };
    for (const a of ASKED) {
        for (let hint = ''; !all[a[0]];) {
            const answer = String(await say(hint + '  ' + a[1] + ': ')).trim();
            if (!isId(answer)) hint = '  That can’t be it: an ID is a long number, 17 to 20 digits.\n';
            else if (answer === all.server) hint = '  That is the number of the server. The role has its own.\n';
            else all[a[0]] = answer;
        }
    }
    fs.mkdirSync(path.dirname(at), { recursive: true });
    fs.writeFileSync(at, JSON.stringify(all, null, 4) + '\n');
    return all;
}

/* The key for OpenSea and the login for the indexer, if you typed them into the boxes of tools/world-login.ps1: Windows keeps them, only
   for you, outside of this folder. They go to the gate in its environment, and nowhere else. */
function kept() {
    const read = function (more) {
        const got = process.platform === 'win32' ? spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'world-login.ps1'), '-Read'].concat(more), { encoding: 'utf8', windowsHide: true }).stdout : '';
        try { return JSON.parse(got) || {}; } catch (e) { return {}; }
    };
    const login = read([]), sea = read(['-OpenSea']);
    return { OPENSEA_API_KEY: sea.key || '', WORLD_INDEXER_USER: login.user || '', WORLD_INDEXER_PASSWORD: login.password || '' };
}

/* Starts tools/dev-world.ts and waits until it is there: { port, password, checks: do only checked whales count?, stop }, or null.
   o.crowd: with 20 pretend whales, o.chat: they talk; o.real: the numbers for the real Discord, o.secrets: what kept() gives */
function gate(o) {
    return new Promise(function (ok) {
        const real = o && o.real ? ['--real=' + [o.real.client, o.real.server, o.real.role]] : [];
        const here = deno(), what = ['run', '-A', 'tools/dev-world.ts', '--with-parent', '--port=0'].concat(real, o && o.crowd ? '--crowd' : [], o && o.chat ? '--chat' : [], o && o.live ? '--live' : []), how = { cwd: ROOT, windowsHide: true, stdio: ['pipe', 'pipe', o && o.quiet ? 'ignore' : 'inherit'], env: Object.assign({}, process.env, o && o.secrets) };
        const child = here ? spawn(here, what, how) : spawn('npx --yes deno@2 ' + what.join(' '), Object.assign({ shell: true }, how));
        let heard = '';
        const stop = function () { return new Promise(function (gone) { child.on('exit', gone); child.stdin.end(); }); };
        child.stdin.on('error', function () { /* it stopped by itself */ });
        child.stdout.on('data', function (d) {
            heard += d;
            const ready = /ready (\{.*\})/.exec(heard);
            if (ready) ok(Object.assign(JSON.parse(ready[1]), { stop: stop }));
        });
        child.on('exit', function () { ok(null); });
    });
}

function listen(server, port, host) {
    return new Promise(function (ok, no) { server.once('error', no); server.listen(port, host, function () { ok(server); }); });
}

function question(text) {
    const window_ = readline.createInterface({ input: process.stdin, output: process.stdout });
    return new Promise(function (ok) { window_.question(text, function (answer) { window_.close(); ok(answer); }); });
}

async function start(open, real, listen_, crowd, chat) {
    const app = real ? await numbers(question) : null, found = real ? null : await address(), here = found && isHome(found) ? found : null;
    if (!listen_) console.log('\n  Starting Whale World' + (real ? ' with the real Discord' : crowd ? ' with 20 pretend whales' : '') + '...');
    const door = listen_ ? null : await gate({ crowd: crowd, chat: chat, real: app, secrets: real ? kept() : {} });      /* to listen nobody has to log in */
    if (!door && !listen_) console.log('  The gate did not start, so nobody can log in. The town itself works.');
    const servers = ['127.0.0.1'].concat(here && here !== '127.0.0.1' ? here : []).map(function (host) { return { host: host, server: serve({ gate: door && door.port, real: real }) }; });
    let port = PORT;
    for (; ; port++) {
        try { for (const s of servers) await listen(s.server, port, s.host); break; } catch (e) {
            await Promise.all(servers.map(function (s) { return new Promise(function (ok) { s.server.close(ok); }); }));
            if (real && e.code === 'EADDRINUSE') { console.log('\n  Another Whale World window is still open. Close it, then start this one again.\n'); process.exit(1); }
            if (e.code !== 'EADDRINUSE' || port >= PORT + 10) { console.log('It did not start: ' + e.message); process.exit(1); }
        }
    }
    const mine = 'http://localhost:' + port;
    if (listen_) {
        console.log('\n  Listen to Whale World.\n\n  On this computer:   ' + mine + '/world/listen' + (here ? '\n  On your phone:      http://' + here + ':' + port + '/world/listen   (in the same Wi-Fi)' : '')
            + '\n\n  Leave this window open while you listen. Nothing is published.\n  If Windows asks, allow Node.js on private networks.\n');
        if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '', mine + '/world/listen'], { stdio: 'ignore', windowsHide: true });
        return;
    }
    if (crowd && door) {
        console.log('\n  Whale World with 20 pretend whales is ready. You don’t have to log in.\n\n  On this computer:   ' + mine + '/world/' + (here ? '\n  On your phone:      http://' + here + ':' + port + '   (in the same Wi-Fi)' : '\n  On your phone:      not now. This computer is not on a home network. If a VPN is on, turn it off and start again.')
            + '\n\n  Open both at the same time, and your computer and your phone see each other too.\n  Leave this window open while you play. Nothing is published.\n  If Windows asks, allow Node.js on private networks.\n');
        if (chat && !door.talks) console.log('  The chat is off: the lists of bad words are missing. They belong in\n  ' + require('./world-words.js').FOLDER + '\n');
        else if (chat) console.log('  The chat is on, and the pretend whales talk and answer you.\n\n  The admin page:     ' + mine + '/world/admin.html   (only on this computer)\n                      password for this test: ' + door.password + '\n\n  Changed the lists of bad words? Close this window and start again.\n');
        if (!chat) console.log('  The admin page:     ' + mine + '/world/admin.html   (only on this computer)\n                      password for this test: ' + door.password + '\n');
        if (!door.throws) console.log('  There are no snowballs: their limits are missing. They belong in\n  ' + require('./world-snow.js').FILE + '\n');
        if (open && process.platform === 'win32') spawn('cmd', ['/c', 'start', '', mine + '/world/'], { stdio: 'ignore', windowsHide: true });
        return;
    }
    console.log('\n  Whale World is ready.\n\n  On this computer:   ' + mine + '/world/'
        + (real ? '\n  On your phone:      not with the real Discord. Use play-on-phone.cmd for that.' : here ? '\n  On your phone:      http://' + here + ':' + port + '   (in the same Wi-Fi)' : '\n  On your phone:      not now. This computer is not on a home network. If a VPN is on, turn it off and start again.')
        + (door ? '\n  The admin page:     ' + mine + '/world/admin.html\n                      password for this test: ' + door.password : '')
        + (real ? '\n\n  "Log in with Discord" opens the REAL Discord: log in with your own account.\n  If Discord says "Invalid OAuth2 redirect_uri", this address is missing in your app\n  (OAuth2, Redirects): ' + mine + '/world/'
                + (door && door.checks ? '\n\n  Only checked whales count, with the REAL OpenSea and the real SSoW indexer.\n  You can turn that off on the admin page, under Town.' : '\n\n  Whale numbers are typed in, nobody checks them: the OpenSea key or the login for the\n  indexer is not on this computer yet (tools/try-opensea-bio.cmd and tools/world-login.cmd ask for them).')
            : '\n\n  "Log in with Discord" opens a pretend Discord here, with test accounts. OpenSea is a pretend one\n  too. That only checked whales count, you turn on in the Test panel or on the admin page.')
        + '\n  Leave this window open while you play. Close it to stop: all test names are gone then.\n  If Windows asks, allow Node.js on private networks.\n');
    if (open && process.platform === 'win32') spawn('cmd', ['/c', 'start', '', mine + '/world/'], { stdio: 'ignore', windowsHide: true });
}

module.exports = { serve: serve, isHome: isHome, gate: gate, deno: deno, numbers: numbers, kept: kept };

if (require.main === module) start(process.argv.includes('--open'), process.argv.includes('--real'), process.argv.includes('--listen'), process.argv.includes('--crowd'), process.argv.includes('--chat'));
