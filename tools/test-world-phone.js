/* ============================================================
   Whale World — tests for tools/world-phone.js: the game and the pages
   behind its doors on a phone over the same Wi-Fi, and nothing else
   from this computer.

       node tools/test-world-phone.js
   ============================================================ */

'use strict';

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const Phone = require('./world-phone.js');
const Map_ = require('../world/map.js');

const ROOT = path.join(__dirname, '..');
let passed = 0, failed = 0;
async function test(name, run) {
    try { await run(); passed++; console.log('ok    ' + name); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e.message).split('\n').slice(0, 5).join('\n        ')); }
}

(async function () {
    /* a pretend gate, that tells what it was asked */
    const heard = [], gate = http.createServer(function (req, res) {
        let body = '';
        req.on('data', function (d) { body += d; });
        req.on('end', function () { heard.push({ url: req.url, method: req.method, head: req.headers, body: body }); res.writeHead(418, { 'Content-Type': 'application/json', 'X-Extra': 'no' }); res.end('{"why":"tea"}'); });
    });
    await new Promise(function (ok) { gate.listen(0, '127.0.0.1', ok); });
    let guest = null;                    /* set: the visit comes from this address and not from this computer */
    const server = Phone.serve({ gate: gate.address().port, who: function (req) { return guest || req.socket.remoteAddress; } });
    await new Promise(function (ok) { server.listen(0, '127.0.0.1', ok); });
    const port = server.address().port;
    /* the path goes out exactly as written: fetch() would tidy up "..", an attacker would not */
    const ask = function (target, method, body, head) {
        return new Promise(function (ok, no) {
            const req = http.request({ host: '127.0.0.1', port: port, path: target, method: method || 'GET', headers: head || {} }, function (res) {
                const parts = [];
                res.on('data', function (d) { parts.push(d); });
                res.on('end', function () { ok({ code: res.statusCode, head: res.headers, body: Buffer.concat(parts) }); });
            });
            req.on('error', no);
            req.end(body);
        });
    };

    await test('the short address leads to the game', async function () {
        for (const from of ['/', '/world']) { const r = await ask(from); assert.strictEqual(r.code, 302); assert.strictEqual(r.head.location, '/world/'); }
        const page = await ask('/world/');
        assert.strictEqual(page.code, 200);
        assert.ok(page.head['content-type'].startsWith('text/html') && page.body.includes('Whale World'));
    });
    await test('everything that the page asks for is there', async function () {
        const page = fs.readFileSync(path.join(ROOT, 'world', 'index.html'), 'utf8'), wanted = ['art/town2.png'];
        page.replace(/(?:src|href)="([^"#]+)"/g, function (all, file) { if (!/^https?:/.test(file)) wanted.push(file); return all; });
        assert.ok(wanted.length > 12);
        for (const file of wanted) {
            const r = await ask(new URL(file, 'http://x/world/').pathname);
            assert.strictEqual(r.code, 200, file + ' ' + r.code);
            assert.ok(r.body.equals(fs.readFileSync(path.join(ROOT, 'world', file))), file);
        }
    });
    await test('the pages behind the doors are there too, with everything they ask for', async function () {
        for (const door of Map_.doors) {
            const page = await ask('/' + door.page), files = [];
            assert.strictEqual(page.code, 200, door.page);
            page.body.toString('utf8').replace(/(?:src|href)="([^"#?]+)[^"]*"/g, function (all, file) { if (!/^(https?:|mailto:|data:)/.test(file)) files.push(file); return all; });
            assert.ok(files.length > 10, door.page + ' asks for ' + files.length + ' files');
            for (const file of files) assert.strictEqual((await ask(new URL(file, 'http://x/').pathname)).code, 200, door.page + ' asks for ' + file);
        }
        const picture = await ask('/images/' + fs.readdirSync(path.join(ROOT, 'images')).find(function (f) { return f.endsWith('.webp'); }));
        assert.strictEqual(picture.code, 200); assert.strictEqual(picture.head['content-type'], 'image/webp');
    });
    await test('nothing else is: no private files, no admin pages, no way out of the folder', async function () {
        assert.ok(fs.existsSync(path.join(ROOT, 'config.example.js')) && fs.existsSync(path.join(ROOT, 'whallion-admin.html')) && fs.existsSync(path.join(ROOT, 'supabase', 'functions', 'poker', 'handler.ts')), 'these must exist, or the test says nothing');
        const no = ['/.env', '/.env.local', '/.git/config', '/WORLD-PLAN.md', '/config.js', '/config.example.js', '/whale-2048-admin.html', '/whallion-admin.html', '/supabase/functions/poker/handler.ts', '/package.json', '/vercel.json', '/tools/world-phone.js', '/tools/build.js', '/originals/whale-test/walk-reference.gif',
            '/world/../.env', '/world/..%2f.env', '/world/%2e%2e/.git/config', '/world/..\\.env', '/world/..%5c.git%5cconfig', '//world/', '/world//index.html', '/world/art/', '/world/none.js', '/world/%', '/world/C:/Windows/win.ini', '/images/logo.png'];
        for (const file of no) assert.strictEqual((await ask(file)).code, 404, file);
    });
    await test('it only gives, it takes nothing', async function () {
        for (const method of ['POST', 'PUT', 'DELETE']) assert.strictEqual((await ask('/world/', method)).code, 405, method);
    });
    const say = function (o, head) { return ask('/gate', 'POST', JSON.stringify(o), Object.assign({ Origin: 'http://192.168.1.5:8080', 'Content-Type': 'text/plain' }, head)); };
    await test('questions for the gate go to the gate, with the page they come from and the address of the device', async function () {
        guest = '192.168.1.7';
        const r = await say({ action: 'enter', whale: 1 }, { 'X-Forwarded-For': '1.2.3.4', Cookie: 'a=b' }), got = heard.pop();
        guest = null;
        assert.deepStrictEqual([r.code, r.body.toString(), r.head['content-type'], r.head['x-extra']], [418, '{"why":"tea"}', 'application/json', undefined]);
        assert.deepStrictEqual([got.url, got.method, got.body, got.head.origin, got.head['x-forwarded-for'], got.head.cookie], ['/', 'POST', '{"action":"enter","whale":1}', 'http://192.168.1.5:8080', '192.168.1.7', undefined]);
        assert.strictEqual((await ask('/gate')).code, 404, 'nothing to look at there');
    });
    await test('the buttons of the test panel go to the gate too', async function () {
        await ask('/dev', 'POST', '{"does":"clock"}', { Origin: 'http://127.0.0.1:8080' });
        assert.strictEqual(heard.pop().url, '/dev');
    });
    await test('the admin page is only for this computer itself, not for the phone', async function () {
        const mine = await say({ action: 'admin_town' });
        assert.strictEqual(mine.code, 418); heard.pop();
        for (const file of ['/world/admin.html', '/world/admin.js']) if (fs.existsSync(path.join(ROOT, file))) assert.strictEqual((await ask(file)).code, 200, file);
        for (const from of ['192.168.1.7', '::ffff:10.0.0.4']) {
            guest = from;
            for (const text of ['{"action":"admin_town"}', '{"action":"\\u0061dmin_login"}', '{"action":"login","action":"admin_town"}']) assert.strictEqual((await ask('/gate', 'POST', text, { Origin: 'http://192.168.1.5:8080' })).code, 403, from + ' ' + text);
            for (const file of ['/world/admin.html', '/world/admin.js']) assert.strictEqual((await ask(file)).code, 404, file);
        }
        guest = null;
        assert.strictEqual(heard.length, 0);
    });
    await test('a very long question or one that is no question does not get through', async function () {
        assert.strictEqual((await ask('/gate', 'POST', 'x'.repeat(20000))).code, 413);
        assert.strictEqual((await ask('/gate', 'POST', 'hello')).code, 400);
        assert.strictEqual(heard.length, 0);
    });
    await test('when the gate is gone the page hears that, and the game itself still opens', async function () {
        const alone = Phone.serve({ gate: 9 });
        await new Promise(function (ok) { alone.listen(0, '127.0.0.1', ok); });
        const at = 'http://127.0.0.1:' + alone.address().port, r = await fetch(at + '/gate', { method: 'POST', body: '{"action":"login"}' });
        assert.deepStrictEqual([r.status, (await r.json()).why], [503, 'trouble']);
        assert.strictEqual((await fetch(at + '/world/')).status, 200);
        alone.close(); alone.closeAllConnections();
    });
    await test('the pretend Discord has its page here, also on the phone, and never without the gate', async function () {
        for (const from of [null, '192.168.1.7']) {
            guest = from;
            const r = await ask('/discord?client_id=1&state=2');
            assert.deepStrictEqual([r.code, r.head['content-type']], [200, 'text/html; charset=utf-8']);
            assert.match(r.body.toString('utf8'), /<title>Pretend Discord<\/title>/);
            assert.match(r.body.toString('utf8'), /only for testing/);
        }
        guest = null;
        assert.strictEqual((await ask('/tools/world-discord.html')).code, 404);
        const alone = Phone.serve();
        await new Promise(function (ok) { alone.listen(0, '127.0.0.1', ok); });
        assert.strictEqual((await fetch('http://127.0.0.1:' + alone.address().port + '/discord')).status, 404);
        alone.close(); alone.closeAllConnections();
    });
    await test('the pretend OpenSea has its page here too; with the real one the same address leads there', async function () {
        guest = '192.168.1.7';
        const r = await ask('/opensea'); guest = null;
        assert.deepStrictEqual([r.code, r.head['content-type']], [200, 'text/html; charset=utf-8']);
        assert.match(r.body.toString('utf8'), /<title>Pretend OpenSea<\/title>/); assert.match(r.body.toString('utf8'), /only for testing/);
        assert.strictEqual((await ask('/tools/world-opensea.html')).code, 404);
        const real = Phone.serve({ gate: 9, real: true });
        await new Promise(function (ok) { real.listen(0, '127.0.0.1', ok); });
        const at = 'http://127.0.0.1:' + real.address().port, to = await fetch(at + '/opensea', { redirect: 'manual' });
        assert.deepStrictEqual([to.status, to.headers.get('location')], [302, 'https://opensea.io/settings/profile']);
        assert.strictEqual((await fetch(at + '/discord')).status, 404, 'and there is no pretend Discord next to the real one');
        real.close(); real.closeAllConnections();
    });
    await test('the gate starts from the copy of deno that is here, and only without one npx has to fetch it', function () {
        const cache = fs.mkdtempSync(path.join(os.tmpdir(), 'whale-deno-'));
        const put = function (name, version, file) { const home = path.join(cache, name, 'node_modules', 'deno'); fs.mkdirSync(home, { recursive: true }); fs.writeFileSync(path.join(home, 'package.json'), JSON.stringify({ version: version })); if (file) fs.writeFileSync(path.join(home, 'deno.exe'), 'x'); };
        try {
            assert.strictEqual(Phone.deno(path.join(cache, 'nothing')), null); assert.strictEqual(Phone.deno(cache), null);
            put('a', '2.9.6', true); put('b', '2.10.1', true); put('c', '2.9.10', true); put('d', '3.0.0', true); put('e', '1.46.3', true); put('f', '2.11.0', false); fs.mkdirSync(path.join(cache, 'g'));
            assert.strictEqual(Phone.deno(cache), path.join(cache, 'b', 'node_modules', 'deno', 'deno.exe'));
        } finally { fs.rmSync(cache, { recursive: true, force: true }); }
    });
    const NUMBERS = { client: '900000000000000001', server: '900000000000000002', role: '900000000000000003' };
    await test('the real Discord: it asks for the three numbers once, until they can be right, and keeps them outside of the project', async function () {
        const home = fs.mkdtempSync(path.join(os.tmpdir(), 'world-numbers-')), file = path.join(home, 'deeper', 'discord.json'), asked = [];
        const answers = ['SSoW', ' 900000000000000001 ', '900000000000000002\r', '900000000000000002', '900000000000000003'];
        try {
            assert.deepStrictEqual(await Phone.numbers(function (what) { asked.push(what); return Promise.resolve(answers.shift()); }, file), NUMBERS);
            assert.deepStrictEqual(JSON.parse(fs.readFileSync(file, 'utf8')), NUMBERS);
            assert.deepStrictEqual(asked.map(function (a) { return /Client ID|Server ID|Role ID/.exec(a)[0]; }), ['Client ID', 'Client ID', 'Server ID', 'Role ID', 'Role ID'], 'the role can’t have the number of the server');
            assert.deepStrictEqual(await Phone.numbers(function () { throw new Error('asked again'); }, file), NUMBERS);
            for (const bad of ['{ broken', 'null', JSON.stringify(Object.assign({}, NUMBERS, { role: NUMBERS.server })), JSON.stringify(Object.assign({}, NUMBERS, { client: 900000000000000001 }))]) {
                fs.writeFileSync(file, bad);
                const more = Object.values(NUMBERS); assert.deepStrictEqual(await Phone.numbers(function () { return Promise.resolve(more.shift()); }, file), NUMBERS, bad);
                assert.deepStrictEqual(JSON.parse(fs.readFileSync(file, 'utf8')), NUMBERS, bad);
            }
        } finally { fs.rmSync(home, { recursive: true }); }
    });
    await test('the real Discord: the gate at home sends you to it and back to this computer, and pretends nothing', async function () {
        const real = await Phone.gate({ quiet: true, real: NUMBERS });
        try {
            const say = async function (where, q, from) { const r = await fetch('http://127.0.0.1:' + real.port + where, { method: 'POST', headers: { Origin: from || 'http://localhost:8080' }, body: JSON.stringify(q) }); return { code: r.status, body: await r.json() }; };
            const l = await say('/', { action: 'login' }), to = new URL(l.body.address);
            assert.strictEqual(to.origin + to.pathname, 'https://discord.com/oauth2/authorize');
            assert.deepStrictEqual([to.searchParams.get('client_id'), to.searchParams.get('redirect_uri')], [NUMBERS.client, 'http://localhost:8080/world/']);
            for (const other of ['http://localhost:8081', 'http://127.0.0.1:8080', 'http://192.168.1.20:8080']) assert.strictEqual((await say('/', { action: 'login' }, other)).code, 403, other + ': Discord would not come back there');
            for (const does of ['people', 'agree', 'role', 'nick', 'discord', 'opensea', 'indexer', 'wallets', 'bio', 'whales']) assert.match((await say('/dev', { does: does })).body.error, /real Discord/, does);
            assert.deepStrictEqual((await say('/dev', { does: 'clock', add: 3600000 })).body, { ahead: 3600000 });
            assert.ok((await say('/', { action: 'login' })).body.now > Date.now() + 3500000, 'the clock of the gate can still be turned');
        } finally { await real.stop(); }
    });
    await test('checked whales: with the real Discord they count from the start when the key and the login are here, and none of these is ever told', async function () {
        const secrets = { OPENSEA_API_KEY: 'not-a-key-of-anybody', WORLD_INDEXER_USER: 'nobody', WORLD_INDEXER_PASSWORD: 'not a password' };
        const gates = await Promise.all([Phone.gate({ quiet: true, real: NUMBERS, secrets: secrets }), Phone.gate({ quiet: true, real: NUMBERS, secrets: Object.assign({}, secrets, { OPENSEA_API_KEY: '' }) }), Phone.gate({ quiet: true, secrets: secrets })]);
        try {
            assert.deepStrictEqual(gates.map(function (g) { return g.checks; }), [true, false, false]);
            assert.ok(!/anybody|nobody|not a password/.test(JSON.stringify(gates)));
        } finally { await Promise.all(gates.map(function (g) { return g.stop(); })); }
    });
    await test('the phone always gets the newest version', async function () { assert.strictEqual((await ask('/world/world.js')).head['cache-control'], 'no-store'); });
    await test('only for devices at home', function () {
        ['127.0.0.1', '::1', '192.168.50.20', '::ffff:192.168.1.7', '10.0.0.4', '172.16.3.1', '172.31.0.9'].forEach(function (a) { assert.strictEqual(Phone.isHome(a), true, a); });
        ['8.8.8.8', '172.32.0.1', '192.169.0.1', '::ffff:93.184.216.34', '2a00:1450::1', '', undefined].forEach(function (a) { assert.strictEqual(Phone.isHome(a), false, String(a)); });
    });

    server.close();
    gate.close();
    console.log(passed + ' passed, ' + failed + ' failed');
    server.closeAllConnections(); gate.closeAllConnections();
    setTimeout(function () { process.exit(failed ? 1 : 0); }, 100);
})();
