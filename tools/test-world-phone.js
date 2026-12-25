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
    const server = Phone.serve();
    await new Promise(function (ok) { server.listen(0, '127.0.0.1', ok); });
    const port = server.address().port;
    /* the path goes out exactly as written: fetch() would tidy up "..", an attacker would not */
    const ask = function (target, method) {
        return new Promise(function (ok, no) {
            const req = http.request({ host: '127.0.0.1', port: port, path: target, method: method || 'GET' }, function (res) {
                const parts = [];
                res.on('data', function (d) { parts.push(d); });
                res.on('end', function () { ok({ code: res.statusCode, head: res.headers, body: Buffer.concat(parts) }); });
            });
            req.on('error', no);
            req.end();
        });
    };

    await test('the short address leads to the game', async function () {
        for (const from of ['/', '/world']) { const r = await ask(from); assert.strictEqual(r.code, 302); assert.strictEqual(r.head.location, '/world/'); }
        const page = await ask('/world/');
        assert.strictEqual(page.code, 200);
        assert.ok(page.head['content-type'].startsWith('text/html') && page.body.includes('Whale World'));
    });
    await test('everything that the page asks for is there', async function () {
        const page = fs.readFileSync(path.join(ROOT, 'world', 'index.html'), 'utf8'), wanted = ['art/town.png'];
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
    await test('the phone always gets the newest version', async function () { assert.strictEqual((await ask('/world/world.js')).head['cache-control'], 'no-store'); });
    await test('only for devices at home', function () {
        ['127.0.0.1', '::1', '192.168.50.20', '::ffff:192.168.1.7', '10.0.0.4', '172.16.3.1', '172.31.0.9'].forEach(function (a) { assert.strictEqual(Phone.isHome(a), true, a); });
        ['8.8.8.8', '172.32.0.1', '192.169.0.1', '::ffff:93.184.216.34', '2a00:1450::1', '', undefined].forEach(function (a) { assert.strictEqual(Phone.isHome(a), false, String(a)); });
    });

    server.close();
    console.log(passed + ' passed, ' + failed + ' failed');
    process.exitCode = failed ? 1 : 0;
})();
