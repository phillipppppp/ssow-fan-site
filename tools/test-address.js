/* ============================================================
   Tests for the addresses of the site, as if it were online.

       npm install --no-save esbuild@0.25.12
       node tools/test-address.js [:town | :things | :pages] [--built]

   --built: take _site as it is, for several parts at the same time.

   Nothing goes to the internet. The browser of these tests believes that
   every address in the world is a small server on this computer, which
   answers as the site (the finished copy from tools/build.js), as
   Discord, as our login server (the real code, with a database in
   memory) and as the room. So the browser has the real addresses, and
   all its rules about them count: what it remembers, who may ask whom,
   and the security rules of our pages.
   ============================================================ */

'use strict';

const assert = require('assert'), fs = require('fs'), http = require('http'), https = require('https'), net = require('net'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const B = require('./world-browser.js'), P = require('./world-pictures.js'), Phone = require('./world-phone.js');

const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, '_site'), sleep = B.sleep;
const NEW = 'https://whaleverse.xyz', OLD = 'https://ssow-fan-site.vercel.app', PAGES = 'https://phillipppppp.github.io';
const only = (process.argv[2] || '').replace(':', '');

let passed = 0, failed = 0;
async function test(name, run) {
    try { await run(); passed++; console.log('ok    ' + name); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e && e.message || e).split('\n').slice(0, 7).join('\n        ')); }
}

/* ---------- the whole internet, on this computer ---------- */

const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json' };
const HAVE = [4203, 5714, 7790, 8541].filter(P.have), asked = [];
let gate = null, look = false;
function file(res, name) {
    let f = path.join(OUT, decodeURIComponent(name));
    if (f.startsWith(OUT) && fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!f.startsWith(OUT) || !fs.existsSync(f)) { res.writeHead(404); res.end('not there'); return; }
    let body = fs.readFileSync(f);
    /* the site never gives the town away to a page, and the tests of the town have to look inside: then this one file comes as we wrote it, with one line more */
    if (look && name.endsWith('/world/world.js')) { const was = fs.readFileSync(path.join(ROOT, 'world/world.js'), 'utf8'); body = was.replace('    const World = {', '    queueMicrotask(function () { window.TheTown = World; });\n    const World = {'); assert.notStrictEqual(body, was, 'the town is somewhere else in world.js'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'text/plain' }); res.end(body);
}
function outside(url, res) {
    const say = function (code, type, body) { res.writeHead(code, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*' }); res.end(body); };
    if (/ipfs|pinata|seadn/.test(url)) {
        const last = url.split('/').pop().split('?')[0], n = Number(last.replace('picture-of-', '')), id = P.have(n) ? n : HAVE[n % HAVE.length] || HAVE[0];
        if (last.startsWith('picture-of-')) return say(200, 'image/png', fs.readFileSync(path.join(P.PICS, id + '.png')));
        const traits = P.whale(id).traits;
        return say(200, 'application/json', JSON.stringify({ image: 'ipfs://picture-of-' + n, attributes: Object.keys(traits).map(function (k) { return { trait_type: k, value: traits[k] }; }) }));
    }
    const f = P.font(url);
    return f ? say(f.code, f.type, f.body) : say(404, 'text/plain', 'not there');
}
function answer(req, res) {
    const host = req.headers.host, url = new URL(req.url, 'https://' + host);
    if (host === 'whaleverse.xyz' || host === 'ssow-fan-site.vercel.app') return file(res, url.pathname);
    /* as it is set at Vercel: www leads to the short one */
    if (host === 'www.whaleverse.xyz') { res.writeHead(308, { Location: NEW + req.url }); return res.end(); }
    if (host === 'phillipppppp.github.io' && url.pathname.startsWith('/ssow-fan-site/')) return file(res, url.pathname.slice(14));
    if (host === 'discord.com') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<title>Discord</title>the pretend Discord'); }
    asked.push([req.headers.origin, host + url.pathname]);
    if (/supabase\.co$/.test(host) && url.pathname === '/functions/v1/whale-world' && gate) {
        const on = http.request({ host: '127.0.0.1', port: gate.port, path: req.url, method: req.method, headers: req.headers }, function (r) { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
        on.on('error', function () { res.writeHead(502); res.end(); });
        return req.pipe(on);
    }
    return outside(url.href, res);
}

/* ---------- a browser in there ---------- */

let front = null, dir = null;
async function begin() {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'whale-address-'));
    /* a certificate that nobody trusts, only for the browser of these tests */
    execFileSync(['C:/Program Files/Git/mingw64/bin/openssl.exe', 'C:/Program Files/Git/usr/bin/openssl.exe'].find(fs.existsSync) || 'openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=tests', '-keyout', path.join(dir, 'k'), '-out', path.join(dir, 'c')], { stdio: 'pipe' });
    front = https.createServer({ key: fs.readFileSync(path.join(dir, 'k')), cert: fs.readFileSync(path.join(dir, 'c')) }, answer);
    /* the line to the room, as it comes */
    front.on('upgrade', function (req, page, head) {
        asked.push([req.headers.origin, req.headers.host + req.url]);
        if (req.headers.host !== 'whale-town.ssow-town.workers.dev' || !gate) return page.destroy();
        const on = net.connect(gate.port, '127.0.0.1', function () {
            on.write(req.method + ' ' + req.url + ' HTTP/1.1\r\n' + req.rawHeaders.reduce(function (s, h, i) { return s + h + (i % 2 ? '\r\n' : ': '); }, '') + '\r\n'); on.write(head); page.pipe(on); on.pipe(page);
        });
        for (const s of [page, on]) { s.on('error', function () {}); s.on('close', function () { page.destroy(); on.destroy(); }); }
    });
    await new Promise(function (ok) { front.listen(0, '127.0.0.1', ok); });
}
/* everything with https goes to the server above; the rest (ipfs: in a picture, say) is not there, as in a real browser */
B.site.outside = function (url) { if (process.env.SHOW) console.log('      asked: ' + url); return { code: 404, type: 'text/plain', body: '' }; };
async function open(o) {
    const b = await B.open(Object.assign({ w: 1280, h: 800, dpr: 1, own: 'https://', flags: ['--host-resolver-rules=MAP * 127.0.0.1:' + front.address().port, '--ignore-certificate-errors'] }, o));
    b.wait = async function (js, what, ms) { for (const end = Date.now() + (ms || 12000); Date.now() < end; await sleep(50)) if (await b.eval(js).catch(function () { return false; })) return; throw new Error('waited too long: ' + (what || js)); };
    b.to = async function (address) { b.errors.length = 0; await b.send('Page.navigate', { url: address }); await sleep(150); await b.wait('document.readyState === "complete" && location.protocol === "https:"', address); };
    b.where = function () { return b.eval('location.href'); };
    b.press_ = function (text) { return b.eval('(function () { const x = Array.from(document.querySelectorAll("button, a")).find(function (e) { return e.textContent.trim() === ' + JSON.stringify(text) + ' && e.getClientRects().length; }); if (!x) throw new Error("no button: ' + text + '"); x.scrollIntoView(); const r = x.getBoundingClientRect(); return JSON.stringify([r.left + r.width / 2, r.top + r.height / 2]); })()').then(async function (at) {
        /* a real click, as by a hand: only then a page may open a second tab. It doesn't wait for a picture: behind that tab there are none. */
        const p = JSON.parse(at); for (const type of ['mousePressed', 'mouseReleased']) await b.send('Input.dispatchMouseEvent', { type: type, x: p[0], y: p[1], button: 'left', clickCount: 1 });
    }); };
    return b;
}

/* ---------- the town ---------- */

async function town() {
    gate = await Phone.gate({ quiet: true, live: true }); look = true;
    assert.ok(gate, 'the pretend server starts');
    const ask = async function (where, q, origin) { const r = await fetch('http://127.0.0.1:' + gate.port + where, { method: 'POST', headers: { Origin: origin }, body: JSON.stringify(q) }); return await r.json(); };
    const dev = function (q) { return ask('/dev', q, 'http://127.0.0.1:8080'); };
    const pass = (await ask('/', { action: 'admin_login', password: gate.password }, NEW)).pass, admin = function (action, more) { return ask('/', Object.assign({ action: action, pass: pass }, more), NEW); };
    const open_ = [];
    /* as a player does it: the button, Discord's page, back again */
    const logIn = async function (b, site, folder, id) {
        await b.to(site + folder + 'world/');
        await b.wait('document.getElementById("card") && /Log in with Discord/.test(document.getElementById("card").innerText)', 'the entrance');
        await b.press_('Log in with Discord');
        await b.wait('location.host === "discord.com"', 'Discord');
        const there = new URL(await b.where());
        assert.strictEqual(there.searchParams.get('redirect_uri'), site + folder + 'world/');
        const back = await dev({ does: 'agree', address: there.href, id: id });
        assert.ok(String(back).startsWith(site + folder + 'world/?'), String(back.error || back));
        await b.to(back);
        await b.wait('document.body.classList.contains("is-inside")', 'your whale in town: ' + await b.eval('document.getElementById("card").innerText').catch(function () { return ''; }), 20000);
        assert.strictEqual(new URL(await b.where()).search, '', 'the code is out of the address');
        if (look) await b.eval('TheTown.time = function () { return new Date(2026, 5, 15, 12); }; TheTown.snow = true; 0');
    };
    try {
        for (const n of [0, 1]) await dev({ does: 'ready', n: n });      /* both have a checked whale and a name already */
        for (const what of ['admin_together', 'admin_chat', 'admin_snow']) assert.strictEqual((await admin(what, { mode: 'everybody' })).ok, true, what);
        const a = await open(), c = await open({ w: 390, h: 760, phone: true }); open_.push(a, c);
        await test('login: at the new address, through Discord, and back to the new address', function () { return logIn(a, NEW, '/', '900000000000000101'); });
        await test('login: at the old address just as ever', function () { return logIn(c, OLD, '/', '900000000000000102'); });
        await test('town: one at the new address and one at the old one see each other, and one walks', async function () {
            for (const b of [a, c]) await b.wait('TheTown.scene.whales.length === 2', 'the other whale');
            const at = function () { return c.eval('(function (w) { return w.x; })(TheTown.scene.whales.find(function (w) { return w !== TheTown.me; }))'); }, was = await at();
            await a.press('ArrowLeft', 700); await sleep(900); assert.ok(was - await at() > 20, 'it stands still');
        });
        await test('chat: both ways', async function () {
            for (const [x, y, text] of [[a, c, 'hello from here'], [c, a, 'hello back']]) {
                await x.eval('TheTown.chat.open(true); (function (f) { f.value = ' + JSON.stringify(text) + '; f.form.requestSubmit(); })(document.getElementById("chat-text"));0');
                await y.wait('document.getElementById("chat").textContent.includes(' + JSON.stringify(text) + ')', text); await sleep(300);
            }
            await a.eval('TheTown.chat.open(false); document.activeElement.blur(); 0'); await c.eval('TheTown.chat.open(false);0');
        });
        await test('snowballs: thrown at the new address, seen at the old one', async function () {
            await a.wait('TheTown.snowballs && TheTown.snowballs.state().room === true', 'the switch');
            await a.eval('document.getElementById("seen-ok").click();0').catch(function () {});
            await a.down('ArrowLeft'); await a.wait('WorldMap.snowy(TheTown.me.x + 12, TheTown.me.y)', 'the white ground', 15000); await a.up('ArrowLeft'); await sleep(600);
            await a.down('KeyE'); await sleep(1200); await a.up('KeyE'); await sleep(700);
            assert.ok((await a.eval('TheTown.snowballs.state().balls')) >= 5, 'snow in the hand');
            await c.eval('window.most = 0; setInterval(function () { most = Math.max(most, TheTown.snowballs.state().flying); }, 10); 0');
            const p = JSON.parse(await a.eval('(function () { const s = TheTown.view.size, c = TheTown.view.cam; return JSON.stringify([s.left + (TheTown.me.x - 70 - c.x) * s.css, s.top + (TheTown.me.y - 20 - c.y) * s.css]); })()'));
            for (const type of ['mousePressed', 'mouseReleased']) await a.send('Input.dispatchMouseEvent', { type: type, x: p[0], y: p[1], button: 'left', clickCount: 1 });
            await c.wait('most > 0', 'the ball', 4000);
        });
        await test('town: nothing of all this made an error, and the room heard both addresses', async function () {
            assert.deepStrictEqual([a.errors, c.errors], [[], []]);
            assert.deepStrictEqual(Array.from(new Set(asked.filter(function (x) { return /\/walk$/.test(x[1]); }).map(function (x) { return x[0]; }))).sort(), [OLD, NEW].sort());
        });
        await test('login: the copy at GitHub too', async function () { look = false; const g = await open(); open_.push(g); await logIn(g, PAGES, '/ssow-fan-site/', '900000000000000101'); assert.deepStrictEqual(g.errors, []); });
        await test('www leads to the short address, also deep inside, and the login starts there', async function () {
            const w = await open(); open_.push(w); await w.to('https://www.whaleverse.xyz/world/?a=1'); assert.strictEqual(await w.where(), NEW + '/world/?a=1');
            await w.to('https://www.whaleverse.xyz/poker.html?table=ABCD'); assert.strictEqual((await w.where()).split('?')[0], NEW + '/poker.html');
        });
        await test('admin: sign in, and the switches are there, at both addresses', async function () {
            const m = await open(); open_.push(m);
            for (const site of [NEW, OLD]) {
                await m.to(site + '/world/admin.html'); await m.eval('(function (f) { f.value = ' + JSON.stringify(gate.password) + '; f.form.requestSubmit(); })(document.querySelector("input[type=password]"));0');
                await m.wait('document.getElementById("tabTown").getClientRects().length', 'signed in'); await m.eval('document.getElementById("tabTown").click();0');
                await m.wait('/Everybody in town can throw snowballs/.test(document.getElementById("town").innerText)', 'the switches'); assert.deepStrictEqual(m.errors, []);
            }
        });
        await test('a page at an address that only looks like ours gets no answer', async function () {
            for (const o of ['https://www.whaleverse.xyz', 'https://whaleverse.xyz.evil.test', 'http://whaleverse.xyz', 'https://evil.test']) assert.strictEqual((await ask('/', { action: 'login' }, o)).why, 'bad', o);
        });
    } finally { for (const b of open_) await b.close(); await gate.stop(); gate = null; }
}

/* ---------- what the browser remembers ---------- */

/* the second tab: the page that move.html opens */
async function tab(b, start) {
    for (let i = 0; i < 100; i++, await sleep(80)) {
        const t = (await (await fetch('http://127.0.0.1:' + b.port + '/json')).json()).find(function (p) { return p.type === 'page' && p.url.startsWith(start); });
        if (!t) continue;
        const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(function (ok, no) { ws.onopen = ok; ws.onerror = no; });
        let id = 0; const waiting = new Map(); ws.onmessage = function (m) { const d = JSON.parse(m.data); if (waiting.has(d.id)) waiting.get(d.id)(d.result); };
        const run = async function (js) { const r = await new Promise(function (ok) { setTimeout(ok, 3000); waiting.set(++id, ok); ws.send(JSON.stringify({ id: id, method: 'Runtime.evaluate', params: { expression: js, returnByValue: true, userGesture: true } })); }); return r && r.result && r.result.value; };
        for (let k = 0; k < 60 && !/Yes, send them|Nothing to do/.test(await run('document.body.innerText') || ''); k++) await sleep(80);
        return { eval: run, close: function () { ws.close(); return fetch('http://127.0.0.1:' + b.port + '/json/close/' + t.id).catch(function () {}); } };
    }
    throw new Error('no second tab at ' + start);
}
const KEY = 'ab'.repeat(32), HAD = {
    'ssow-whallion-key': KEY, 'ssow-2048-key': JSON.stringify(KEY), 'ssow-2048-best': '4321', 'ssow-road-guest-key': JSON.stringify(KEY), 'ssow-lounge-profile': '{"name":"Tester"}',
    'ssow-pool-locker': '{"v":1,"pearls":777,"owned":{"house":true,"pixel":true},"equipped":"pixel","daily":"","legend":{},"wallet":""}', 'ssow-theme': 'dark', 'ssow-world:mutes': '["a"]'
}, STAYS = { 'ssow-world:key': 'the login', 'ssow-2048-game': '{"running":1}', 'ssow-lounge-seats': '{"ABCD":{"key":"k"}}', 'ssow-pool-keys': '{}', 'ssow-road-sessions': '{}' };
const all = function (b) { return b.eval('JSON.stringify(Object.assign({}, localStorage))').then(JSON.parse); };

async function things() {
    const b = await open(), SHOWN = '/Did you play at our old address/.test(document.body.innerText)';
    try {
        await b.to(OLD + '/move.html'); await b.eval('localStorage.clear(); Object.entries(' + JSON.stringify(Object.assign({}, HAD, STAYS)) + ').forEach(function (e) { localStorage.setItem(e[0], e[1]); }); 0');
        const before = await all(b);
        await test('line: on the games at the new address, never at the old one or at GitHub, and not on other pages', async function () {
            for (const p of ['minigames', 'whallion', 'whale-2048', 'poker', 'whale-pool', 'game', 'orca-race', 'whale-race']) { await b.to(NEW + '/' + p + '.html'); await b.wait(SHOWN, 'the line on ' + p); assert.deepStrictEqual(b.errors, [], p); }
            for (const p of [OLD + '/minigames.html', OLD + '/whallion.html', PAGES + '/ssow-fan-site/minigames.html', NEW + '/index.html', NEW + '/history.html', NEW + '/whallion-admin.html', NEW + '/world/']) { await b.to(p); await sleep(400); assert.strictEqual(await b.eval(SHOWN), false, p); }
            for (const p of [OLD, PAGES + '/ssow-fan-site']) { await b.to(p + '/minigames.html'); assert.strictEqual(await b.eval('!!document.querySelector("script[src=\'move.js\']")'), false, p + ' loads it'); }
        });
        await test('move: names, scores, Pearls and settings come over after two clicks; the login and running games do not', async function () {
            await b.to(NEW + '/minigames.html'); await b.wait(SHOWN); await b.press_('Bring them here'); await b.wait('location.pathname === "/move.html" && /Bring your things/.test(document.body.innerText)', 'the page');
            await b.press_('Bring them here'); const t = await tab(b, OLD); assert.deepStrictEqual(Object.keys(await all(b)).filter(function (k) { return k === 'ssow-2048-best'; }), [], 'not before the second click');
            await t.eval('Array.from(document.querySelectorAll("button")).find(function (x) { return x.textContent === "Yes, send them"; }).click();0'); await b.wait('/All here!/.test(document.body.innerText)', 'All here'); t.close();
            const now = await all(b); for (const k in HAD) assert.strictEqual(now[k], HAD[k], k); for (const k in STAYS) assert.ok(!(k in now) || now[k] !== STAYS[k], k + ' came over');
            assert.strictEqual(now['ssow-moved'], 'yes'); assert.deepStrictEqual(b.errors, []); assert.strictEqual(new URL(await b.where()).href, NEW + '/move.html', 'nothing in the address');
        });
        await test('move: the old address still has everything, and the games at the new one use it', async function () {
            await b.to(OLD + '/move.html'); assert.deepStrictEqual(await all(b), before);
            await b.to(NEW + '/whale-pool.html'); await sleep(300); assert.match(await b.eval('document.body.innerText'), /777/); assert.strictEqual(await b.eval(SHOWN), false, 'the line is gone');
            await b.to(NEW + '/whallion.html'); await sleep(300); assert.strictEqual(await b.eval('localStorage.getItem("ssow-whallion-key")'), KEY);
        });
        await test('line: “No, thanks” and it never comes back', async function () {
            await b.to(NEW + '/minigames.html'); await b.eval('localStorage.clear();0'); await b.to(NEW + '/minigames.html'); await b.wait(SHOWN); await b.press_('No, thanks'); assert.strictEqual(await b.eval(SHOWN), false); await b.to(NEW + '/poker.html'); await sleep(400); assert.strictEqual(await b.eval(SHOWN), false);
        });
        await test('a strange page that opens the old one gets nothing, and one that writes to the new one changes nothing', async function () {
            await b.to('https://evil.test/x'); await b.eval('window.got = []; addEventListener("message", function (e) { got.push(e.data); }); 0');
            await b.send('Runtime.evaluate', { expression: 'window.w = open("' + OLD + '/move.html", "x"); 0', userGesture: true }); const t = await tab(b, OLD);
            await t.eval('Array.from(document.querySelectorAll("button")).find(function (x) { return x.textContent === "Yes, send them"; }).click();0'); await sleep(600); t.close(); assert.strictEqual(await b.eval('got.length'), 0, 'the strange page got something');
            await b.send('Runtime.evaluate', { expression: 'window.v = open("' + NEW + '/move.html", "y"); 0', userGesture: true }); await sleep(1500); await b.eval('v.postMessage({ what: "ssow-things", things: { "ssow-2048-key": "evil" } }, "*"); 0'); await sleep(400);
            await b.to(NEW + '/move.html'); assert.strictEqual(await b.eval('localStorage.getItem("ssow-2048-key")'), null);
        });
        await test('take: even the old address can only hand over what is on the list', async function () {
            await b.to(NEW + '/move.html'); await b.press_('Bring them here'); const t = await tab(b, OLD);
            await t.eval('opener.postMessage({ what: "ssow-things", things: { "ssow-world:key": "x", "other": "y", "__proto__": "z", "ssow-2048-best": 5, "ssow-2048-name": "ok", "ssow-2048-top": "9".repeat(200000) } }, "' + NEW + '"); 0');
            await b.wait('/All here!/.test(document.body.innerText)'); t.close(); const now = await all(b); assert.deepStrictEqual([now['ssow-world:key'], now.other, now['ssow-2048-best'], now['ssow-2048-name'], now['ssow-2048-top']], [undefined, undefined, undefined, 'ok', undefined]);
        });
        await test('undo: a name made at the new address is not lost: one button brings it back, also after a second move', async function () {
            const MINE = { 'ssow-2048-key': JSON.stringify('cd'.repeat(32)), 'ssow-2048-name': 'Newname', 'ssow-whallion-key': 'cd'.repeat(32) };
            await b.to(NEW + '/move.html'); await b.eval('localStorage.clear(); Object.entries(' + JSON.stringify(MINE) + ').forEach(function (e) { localStorage.setItem(e[0], e[1]); }); 0');
            for (let i = 0; i < 2; i++) {
                await b.to(NEW + '/move.html'); await b.press_('Bring them here'); const t = await tab(b, OLD); await t.eval('Array.from(document.querySelectorAll("button")).find(function (x) { return x.textContent === "Yes, send them"; }).click();0');
                await b.wait('/All here!/.test(document.body.innerText)', 'All here'); t.close(); await sleep(300); assert.strictEqual((await all(b))['ssow-2048-key'], HAD['ssow-2048-key']);
            }
            await b.to(NEW + '/move.html'); await b.press_('Undo: put back what was here'); await b.wait('/Put back/.test(document.body.innerText)');
            const now = await all(b); for (const k in MINE) assert.strictEqual(now[k], MINE[k], k); for (const k of ['ssow-2048-best', 'ssow-pool-locker', 'ssow-before-move']) assert.ok(!(k in now), k + ' is still here');
            await b.to(NEW + '/move.html'); assert.ok(!/Undo/.test(await b.eval('document.body.innerText')));
        });
        /* as the old page hands them over */
        const hand = async function (things) {
            await b.to(NEW + '/move.html'); await b.press_('Bring them here'); const t = await tab(b, OLD);
            await t.eval('opener.postMessage({ what: "ssow-things", things: ' + JSON.stringify(things) + ' }, "' + NEW + '"); 0'); await b.wait('/All here!|That didn’t work/.test(document.body.innerText)'); const text = await b.eval('document.body.innerText'); t.close(); await sleep(300); return text;
        };
        await test('undo: also a name that was made between two moves comes back', async function () {
            await b.to(NEW + '/move.html'); await b.eval('localStorage.clear(); localStorage.setItem("ssow-theme", "light"); 0'); await hand({ 'ssow-theme': 'dark', 'ssow-whallion-key': 'aa' });
            await b.eval('localStorage.setItem("ssow-2048-key", "made here"); 0'); await hand({ 'ssow-theme': 'dark', 'ssow-2048-key': 'from there' }); assert.strictEqual((await all(b))['ssow-2048-key'], 'from there');
            await b.to(NEW + '/move.html'); await b.press_('Undo: put back what was here'); await b.wait('/Put back/.test(document.body.innerText)'); const now = await all(b);
            assert.deepStrictEqual([now['ssow-2048-key'], now['ssow-theme'], now['ssow-whallion-key']], ['made here', 'light', undefined]);
        });
        await test('full: a browser with no room left keeps exactly what it had', async function () {
            await b.to(NEW + '/move.html'); await b.eval('localStorage.clear(); localStorage.setItem("ssow-2048-key", "k".repeat(3000)); localStorage.setItem("ssow-2048-name", "me"); (function () { let n = 1 << 22; for (let i = 0; n; i++) { try { localStorage.setItem("full" + i, "x".repeat(n)); } catch (e) { n >>= 1; } } })(); 0');
            const was = await all(b); assert.match(await hand({ 'ssow-2048-name': 'n'.repeat(4000), 'ssow-2048-key': 'short', 'ssow-pool-locker': 'p'.repeat(90000) }), /Nothing has changed/); const now = await all(b); assert.deepStrictEqual(Object.keys(now).sort(), Object.keys(was).sort()); for (const k in was) assert.ok(now[k] === was[k], k); await b.eval('localStorage.clear();0');
        });
        await test('frame: inside of a strange page there is no button, not even when that page makes itself the opener', async function () {
            for (const site of [OLD, NEW]) {
                await b.to('https://evil.test/y'); await b.eval('document.body.innerHTML = "<iframe name=f style=width:600px;height:500px></iframe>"; 0'); await b.send('Runtime.evaluate', { expression: 'window.open("' + site + '/move.html", "f"); 0', userGesture: true }); await sleep(1500);
                const list = await (await fetch('http://127.0.0.1:' + b.port + '/json')).json(), f = list.find(function (p) { return p.type === 'iframe' && p.url.startsWith(site); }); assert.ok(f, 'no frame');
                const ws = new WebSocket(f.webSocketDebuggerUrl); await new Promise(function (ok) { ws.onopen = ok; });
                const text = await new Promise(function (ok) { ws.onmessage = function (m) { const d = JSON.parse(m.data); if (d.id === 1) ok(d.result.result.value); }; ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: 'document.querySelectorAll("button").length + document.body.textContent', returnByValue: true } })); }); ws.close();
                assert.match(text, /^0\s*Nothing to do here/, site);
            }
        });
        await test('move.html by itself at the old address or at GitHub says that there is nothing to do', async function () {
            for (const p of [OLD + '/move.html', PAGES + '/ssow-fan-site/move.html']) { await b.to(p); assert.match(await b.eval('document.body.innerText'), /Nothing to do here/); }
        });
        await test('list: whoever makes a new key for the browser has to decide about it', function () {
            const KNOWN = ['ssow-world:key', 'ssow-world:login', 'ssow-world:whale', 'ssow-world:og', 'ssow-world:door', 'ssow-world:', 'ssow-world:way-back', 'ssow-world-admin', 'ssow-whallion-admin', 'ssow-2048-contest-admin', 'ssow-2048-game', 'ssow-pool-game', 'ssow-pool-keys', 'ssow-pool-tab', 'ssow-lounge-seats', 'ssow-road-sessions', 'ssow-whale:', 'ssow-pixel:', 'ssow-id-', 'ssow-', 'ssow-booted', 'ssow-moved', 'ssow-before-move', 'ssow-things', 'ssow-got-them', 'ssow-old-address', 'ssow-fan-site', 'ssow-town'];
            const move = fs.readFileSync(path.join(ROOT, 'move.js'), 'utf8'), list = Array.from(/const MOVES = \[([\s\S]*?)\];/.exec(move)[1].matchAll(/'([^']+)'/g), function (m) { return m[1]; }), found = new Set();
            for (const d of [ROOT, path.join(ROOT, 'world')]) for (const f of fs.readdirSync(d).filter(function (x) { return /\.(js|html)$/.test(x) && x !== 'try.js' && x !== 'config.js'; })) for (const m of fs.readFileSync(path.join(d, f), 'utf8').matchAll(/'(ssow-[a-z0-9:-]*)'/g)) found.add(m[1]);
            for (const m of fs.readFileSync(path.join(ROOT, 'world/world.js'), 'utf8').matchAll(/keep\.(?:get|set)\('([a-z-]+)'/g)) found.add('ssow-world:' + m[1]);
            assert.deepStrictEqual(Array.from(found).filter(function (k) { return !list.includes(k) && !KNOWN.includes(k) && !/-theme$/.test(k); }), []);
        });
    } finally { await b.close(); }
}

/* ---------- all pages, and what is shared ---------- */

async function pages() {
    const b = await open();
    try {
        const list = fs.readdirSync(OUT).filter(function (f) { return /\.html$/.test(f); }).concat('', 'world/', 'world', 'world/privacy.html', 'world/admin.html');
        for (const site of [NEW + '/', OLD + '/', PAGES + '/ssow-fan-site/']) await test('pages: all ' + list.length + ' open at ' + site + ' without an error', async function () {
            for (const p of list) { await b.to(site + p); await sleep(120); assert.deepStrictEqual(b.errors, [], p); assert.ok(await b.eval('document.title.length > 5'), p); assert.ok((await b.where()).startsWith(site), p + ' leads away'); }
        });
        await test('pages: the same titles at the new address, and the address is never written as a name', async function () {
            for (const p of list.slice(0, 15)) { await b.to(OLD + '/' + p); const was = await b.eval('document.title'); await b.to(NEW + '/' + p); assert.strictEqual(await b.eval('document.title'), was); }
            /* only the text under a shared link to the home page says the name */
            const said = function (f) { const h = fs.readFileSync(path.join(OUT, f), 'utf8'); return f === 'index.html' ? h.replace(/<meta property="og:(title|image:alt)" content="[^"]*">/g, '') : h; };
            for (const f of fs.readdirSync(OUT).filter(function (x) { return /\.(html|js|css)$/.test(x); })) for (const m of said(f).matchAll(/whaleverse.{0,4}/gi)) assert.ok(/^whaleverse\.xyz/.test(m[0]) || f === 'history.html', f + ': ' + m[0]);
        });
        await test('share: a link to the home page shows its name, a sentence and a picture of 1200 x 630', async function () {
            for (const site of [NEW + '/', OLD + '/', PAGES + '/ssow-fan-site/']) {
                await b.to(site);
                const tag = function (n) { return b.eval('(document.querySelector(\'meta[property="' + n + '"], meta[name="' + n + '"]\') || {}).content'); };
                assert.strictEqual(await tag('og:title'), 'Whaleverse');
                assert.ok((await tag('og:description')).length > 30);
                assert.strictEqual(await tag('description'), await tag('og:description'));
                assert.strictEqual(await tag('twitter:card'), 'summary_large_image');
                assert.ok(await tag('og:image:alt'));
                assert.strictEqual(await tag('og:image'), NEW + '/images/home-link.jpg');
                assert.strictEqual(await tag('og:url'), undefined, 'the page has more than one address: the link that was shared counts');
                assert.strictEqual(await b.eval('document.querySelectorAll("link[rel=canonical]").length'), 0);
            }
            assert.deepStrictEqual(await b.eval('new Promise(function (ok) { const i = new Image(); i.onload = i.onerror = function () { ok([i.naturalWidth, i.naturalHeight]); }; i.src = "' + NEW + '/images/home-link.jpg"; })'), [1200, 630]);
            assert.ok(fs.statSync(path.join(OUT, 'images/home-link.jpg')).size < 300000, 'too big');
        });
        await test('share: the link of Whallion is the address where you are, and the old one where it always was', async function () {
            const js = fs.readFileSync(path.join(ROOT, 'whallion.js'), 'utf8'), line = /const URL = ([^;]+);/.exec(js)[1], at = function (h) { return Function('location', 'return ' + line)({ hostname: h, origin: 'https://' + h }); };
            assert.deepStrictEqual(['whaleverse.xyz', 'ssow-fan-site.vercel.app', 'phillipppppp.github.io', 'localhost', '127.0.0.1', ''].map(at), [NEW + '/whallion.html'].concat(Array(5).fill(OLD + '/whallion.html')));
        });
        await test('share: the pages of the town have a picture with a full address and no fixed address of their own', function () {
            for (const f of ['world/index.html', 'whale-world.html']) { const h = fs.readFileSync(path.join(OUT, f), 'utf8'); assert.ok(!/og:url|rel="canonical"/.test(h), f); assert.match(h, /og:image" content="https:\/\/ssow-fan-site\.vercel\.app\/images\/world-link\.jpg"/); }
        });
    } finally { await b.close(); }
}

(async function () {
    if (!process.argv.includes('--built')) execFileSync(process.execPath, [path.join(__dirname, 'build.js')], { stdio: 'pipe' });
    await begin();
    try { for (const [name, run] of [['town', town], ['things', things], ['pages', pages]]) if (!only || only === name) await run(); }
    finally { front.close(); front.closeAllConnections(); fs.rmSync(dir, { recursive: true, force: true }); }
    console.log('\n' + passed + ' passed, ' + failed + ' failed');
    process.exit(failed ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
