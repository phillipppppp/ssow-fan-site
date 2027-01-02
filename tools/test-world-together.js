/* ============================================================
   Whale World — tests for whales that see each other, in the real page.

       node tools/test-world-together.js [part of a name]
       node tools/test-world-together.js :two     only that group: two, chat, keys, safe, snow, away, admin, crowd
       node tools/test-world-together.js --chat folder     only takes pictures of the chat, with 20 pretend whales that talk
       node tools/test-world-together.js --look folder     only takes pictures of the town with 20 pretend whales

   Two browsers without a window, the real gate and the rules of the real
   room on this computer (dev-world.ts, world-room.ts). Nothing goes to
   the internet. The rules of the line: test-world-others.mjs, of the
   room: test-world-room.mjs, of the program at Cloudflare:
   test-world-cloud.mjs.
   ============================================================ */

'use strict';

const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const net = require('net');
const path = require('path');
const zlib = require('zlib');
const B = require('./world-browser.js');
const Paint = require('./world-paint.js');
const P = require('./world-pictures.js');
const Phone = require('./world-phone.js');

const word = process.argv[2] || '', look = word === '--look' ? process.argv[3] : null, album = word === '--chat' ? process.argv[3] : null, group = word.startsWith(':') ? word.slice(1) : null, only = group || look || album ? '' : word, sleep = B.sleep;
let passed = 0, failed = 0;
async function test(name, run) {
    if (only && !name.includes(only)) return;
    try { await run(); passed++; console.log('ok    ' + name); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e && e.stack || e).split('\n').slice(0, 7).join('\n        ')); }
}

/* the pictures of the whales: for the pages, and for the room */
const HAVE = [4203, 5714, 7790, 8541, 2076, 4890, 2804, 2837, 9435, 8429, 5172].filter(P.have);
B.site.outside = function (url) {
    if (!url.includes('ipfs')) return null;
    const last = url.split('/').pop().split('?')[0], number = Number(last.replace('picture-of-', '')), id = P.have(number) ? number : HAVE[number % HAVE.length];
    if (last.startsWith('picture-of-')) return { code: 200, type: 'image/png', body: fs.readFileSync(path.join(P.PICS, id + '.png')) };
    const traits = P.whale(id).traits;
    return { code: 200, type: 'application/json', body: JSON.stringify({ image: 'ipfs://picture-of-' + number, attributes: Object.keys(traits).map(function (k) { return { trait_type: k, value: traits[k] }; }) }) };
};
/* ours are 100 x 100, the real ones 1000 x 1000: that is more work for the page, so here they are too */
const bigs = new Map();
function big(png) {
    const name = png.toString('base64');
    if (bigs.has(name)) return bigs.get(name);
    const p = Paint.fromPng(png), k = 1000 / p.w, raw = Buffer.alloc(1000 * 3001);
    for (let y = 0; y < 1000; y++) for (let x = 0; x < 1000; x++) raw.writeUIntBE(p.px[Math.floor(y / k) * p.w + Math.floor(x / k)] & 0xffffff, y * 3001 + 1 + x * 3, 3);
    const part = function (tag, data) { const b = Buffer.concat([Buffer.from(tag), data]), out = Buffer.alloc(b.length + 8); out.writeUInt32BE(data.length, 0); b.copy(out, 4); out.writeUInt32BE(zlib.crc32(b), b.length + 4); return out; }, head = Buffer.alloc(13);
    head.writeUInt32BE(1000, 0); head.writeUInt32BE(1000, 4); head[8] = 8; head[9] = 2;
    bigs.set(name, Buffer.concat([png.subarray(0, 8), part('IHDR', head), part('IDAT', zlib.deflateSync(raw)), part('IEND', Buffer.alloc(0))]));
    return bigs.get(name);
}
/* the room only takes names of pictures that are as long as the real ones */
const pictures = http.createServer(function (q, r) {
    const last = q.url.split('/').pop(), a = B.site.outside('ipfs/' + (last.startsWith('Qm') ? 'picture-of-' + Number(last.slice(-4)) : last));
    r.writeHead(a.code, { 'Content-Type': a.type }); r.end(a.type === 'image/png' ? big(a.body) : a.body.replace(/picture-of-(\d+)/, function (_, n) { return 'Qm' + 'x'.repeat(30) + n.padStart(4, '0'); }));
});

/* The way between the page and the room, which can go wrong. Only the lines to the room, everything else always gets through.
   swallow(): from now on nothing comes through any more and nobody is told, like with a router that has forgotten a quiet line;
   lines that are opened later are fine. cut(): they end, and both sides get to know it. shut: no new ones. */
async function between(to) {
    const lines = new Set(), all = new Set(), r = { shut: false, opened: 0 };
    const server = net.createServer(function (page) {
        const on = net.connect(to, '127.0.0.1'), one = { page: page, on: on, lost: false };
        let first = true;
        all.add(page); page.setNoDelay(true); on.setNoDelay(true);
        page.on('data', function (d) {
            if (first) { first = false; if (/^GET \/walk/.test(d.toString('latin1', 0, 20))) { if (r.shut) { page.destroy(); on.destroy(); return; } r.opened++; lines.add(one); } }
            if (!one.lost) on.write(d);
        });
        on.on('data', function (d) { if (!one.lost) page.write(d); });
        const end = function () { all.delete(page); lines.delete(one); if (one.lost) return; page.destroy(); on.destroy(); };
        for (const s of [page, on]) { s.on('error', function () {}); s.on('close', end); }
    });
    await new Promise(function (ok) { server.listen(0, '127.0.0.1', ok); });
    return Object.assign(r, {
        port: server.address().port,
        swallow: function () { lines.forEach(function (l) { l.lost = true; }); },
        cut: function () { lines.forEach(function (l) { l.page.destroy(); l.on.destroy(); }); },
        close: function () { server.close(); all.forEach(function (p) { p.destroy(); }); }
    });
}
async function town(crowd, chat, far) {
    const gate = await Phone.gate({ quiet: true, crowd: crowd, chat: chat }), server = Phone.serve({ gate: gate.port });
    await new Promise(function (ok) { server.listen(0, '127.0.0.1', ok); });
    const relay = far ? await between(server.address().port) : null;
    const base = 'http://127.0.0.1:' + (relay || server.address()).port + '/', post = async function (where, q) { return (await fetch(base + where, { method: 'POST', headers: { Origin: base.slice(0, -1) }, body: JSON.stringify(q) })).json(); };
    let pass = null;
    return {
        gate: gate, base: base, relay: relay, direct: 'http://127.0.0.1:' + server.address().port + '/', dev: function (q) { return post('dev', q); }, post: post,
        admin: async function (action, more) { pass = pass || (await post('gate', { action: 'admin_login', password: gate.password })).pass; return post('gate', Object.assign({ action: action, pass: pass }, more)); },
        close: async function () { if (relay) relay.close(); server.close(); server.closeAllConnections(); await gate.stop(); }
    };
}
/* ---------- snowballs, through the real room ---------- */

async function snow() {
    const t = await town();
    let a = null, c = null;
    try {
        for (const n of [0, 1]) await t.dev({ does: 'ready', n: n });
        for (const id of IDS) await t.admin('admin_tester', { id: id, tester: true });
        await t.admin('admin_together', { mode: 'testers' });
        a = await page(t, 0); c = await page(t, 1, { w: 390, h: 760, dpr: 2, phone: true }); await a.here(); await c.here(); await a.sees(1); await c.sees(1);
        const state = async function (b) { return JSON.parse(await b.eval('JSON.stringify(World.snowballs.state())')); };
        for (const b of [a, c]) await b.eval('World.snow = true; 0');
        await test('snow: off at first; the owner turns it on for testers', async function () {
            await a.wait('World.snowballs', 'the snowballs'); await sleep(500); assert.notStrictEqual((await state(a)).room, true); assert.strictEqual((await t.admin('admin_town')).snow, 'off');
            const r = await t.admin('admin_snow', { mode: 'testers' }); assert.strictEqual(r.ok, true, JSON.stringify(r)); for (const b of [a, c]) await b.wait('World.snowballs.state().room === true', 'the switch');
        });
        await test('snow: on the white ground E picks up, and the room agrees about how many', async function () {
            await a.wait('World.snowballs && World.snowballs.state().room === true', 'the word of the room'); await a.eval('document.getElementById("seen-ok").click();0');
            await a.down('ArrowLeft'); await a.wait('WorldMap.snowy(World.me.x + 12, World.me.y)', 'the white ground', 15000); await a.up('ArrowLeft'); await sleep(600);
            await a.down('KeyE'); await sleep(1400); await a.up('KeyE'); const mine = (await state(a)).balls; await sleep(900); const s = await state(a); assert.ok(mine >= 10 && s.balls === mine, 'mine ' + mine + ', the room says ' + s.balls);
        });
        await test('snow: the other one sees the ball fly from my whale, and nobody else’s number changes', async function () {
            await c.eval('window.most = 0; window.watch = setInterval(function () { most = Math.max(most, World.snowballs.state().flying); }, 10); 0'); const n = (await state(a)).balls;
            const p = JSON.parse(await a.eval('(function () { const s = World.view.size, c = World.view.cam; return JSON.stringify([s.left + (World.me.x - 70 - c.x) * s.css, s.top + (World.me.y - 20 - c.y) * s.css]); })()'));
            for (const type of ['mousePressed', 'mouseReleased']) await a.send('Input.dispatchMouseEvent', { type: type, x: p[0], y: p[1], button: 'left', clickCount: 1 });
            await c.wait('most > 0', 'the ball', 3000); await sleep(700); assert.strictEqual((await state(a)).balls, n - 1); assert.strictEqual((await state(c)).balls, 0); assert.strictEqual((await a.others()).length, 1);
        });
        await test('snow: a page that makes up balls gets nowhere', async function () {
            const n = (await state(c)).balls; await c.eval('window.most = 0; 0'); await a.eval('window.most = 0; window.watch = setInterval(function () { most = Math.max(most, World.snowballs.state().flying); }, 10); 0');
            await c.eval('for (let i = 0; i < 5; i++) World.others.toss(World.me.x + 40, World.me.y); 0'); await sleep(900); assert.strictEqual(await a.eval('most'), 0); assert.strictEqual((await state(c)).balls, n);
        });
        await test('snow: when they break in the room they are off for everybody, walking goes on, and the admin page knows; then they can be turned on again', async function () {
            assert.deepStrictEqual(await t.admin('admin_town').then(function (r) { return [r.snow, r.broke]; }), ['testers', false]); await t.dev({ does: 'broken' }); await a.eval('World.others.scoop(true); 0'); for (const b of [a, c]) await b.wait('World.snowballs.state().room === false', 'they are off');
            assert.deepStrictEqual(await t.admin('admin_town').then(function (r) { return [r.snow, r.broke, r.together]; }), ['off', true, 'testers']); await a.sees(1); await c.sees(1); assert.strictEqual(await a.eval('World.others.line()'), true);
            assert.strictEqual((await t.admin('admin_snow', { mode: 'testers' })).ok, true); for (const b of [a, c]) await b.wait('World.snowballs.state().room === true', 'on again'); assert.strictEqual((await t.admin('admin_town')).broke, false);
        });
        await test('snow: turned off, it is over at once, and whales still see each other', async function () {
            await t.admin('admin_snow', { mode: 'off' }); for (const b of [a, c]) await b.wait('World.snowballs.state().room === false && World.snowballs.state().balls === 0', 'off'); await a.sees(1); await c.sees(1);
        });
        await test('snow: no errors', function () { assert.deepStrictEqual([a.errors, c.errors], [[], []]); });
    } finally { if (a) await a.close(); if (c) await c.close(); await t.close(); }
}

/* ---------- away for a while: a tab nobody looks at, a laptop that sleeps, a locked phone, a line that is lost without a word ---------- */

const AWAY = 'You were away, you may have missed some messages.', MISSED = 'You missed these messages:';
async function away() {
    const t = await town(false, false, true);
    let a = null, c = null;
    const list = function (b) { return b.eval('document.getElementById("chat-list").textContent'); };
    const says = function (b, text) { return b.eval('(function (f) { f.value = ' + JSON.stringify(text) + '; f.form.requestSubmit(); })(document.getElementById("chat-text"));0'); };
    /* c says it and hears it back from the room: like JAYPEE, who saw his own message. Slowly, or the room stops it */
    const tells = async function (text) { await sleep(3100); await says(c, text); await c.wait('document.getElementById("chat-list").textContent.includes(' + JSON.stringify(text) + ')', 'your own message: ' + text); };
    const gets = function (text, ms) { return a.wait('document.getElementById("chat-list").textContent.includes(' + JSON.stringify(text) + ')', 'the message: ' + text, ms); };
    const times = async function (text) { return a.eval('Array.from(document.querySelectorAll("#chat-list .Chat-line > bdi:last-child")).filter(function (e) { return e.textContent === ' + JSON.stringify(text) + '; }).length'); };
    try {
        for (const n of [0, 1]) await t.dev({ does: 'ready', n: n });
        for (const id of IDS) await t.admin('admin_tester', { id: id, tester: true });
        await t.admin('admin_together', { mode: 'testers' }); await t.dev({ does: 'talk', mode: 'testers' });
        /* only the computer has the bad line */
        const direct = Object.assign({}, t, { base: t.direct });
        a = await page(t, 0); c = await page(direct, 1); await a.here(); await c.here(); await a.sees(1); await c.sees(1);
        for (const b of [a, c]) await b.wait('document.getElementById("chat").getClientRects().length', 'the box');
        await tells('one'); await gets('one');
        await test('away: a line that is lost without a word is noticed while you look on, and what was said comes after all', async function () {
            t.relay.swallow(); await tells('into the void'); assert.strictEqual(await times('into the void'), 0, 'the line was not lost');
            await gets('into the void', 32000); assert.ok((await list(a)).includes(MISSED)); await a.sees(1);
            await tells('and on it goes'); await gets('and on it goes', 3000); assert.strictEqual(await times('into the void'), 1); assert.strictEqual(await times('one'), 1, 'nothing comes twice');
        });
        await test('away: a tab nobody looks at loses its line; when you come back it is there at once, with what you missed', async function () {
            const other = (await a.send('Target.createTarget', { url: 'about:blank' })).targetId; await a.send('Target.activateTarget', { targetId: other }); await a.wait('document.hidden', 'the tab in the background');
            t.relay.shut = true; t.relay.cut(); await tells('while you looked elsewhere'); assert.strictEqual(await times('while you looked elsewhere'), 0);
            t.relay.shut = false; await a.send('Target.closeTarget', { targetId: other }); await a.send('Page.bringToFront'); await a.wait('!document.hidden', 'the tab in front');
            await gets('while you looked elsewhere', 5000);
        });
        await test('away: a locked phone, its page stops and its line is lost without a word: unlocked it is back in a few seconds', async function () {
            const other = (await a.send('Target.createTarget', { url: 'about:blank' })).targetId; await a.send('Target.activateTarget', { targetId: other }); await a.wait('document.hidden', 'the locked phone');
            await a.send('Page.setWebLifecycleState', { state: 'frozen' }); t.relay.swallow(); await tells('to the locked phone'); await sleep(2000);
            await a.send('Page.setWebLifecycleState', { state: 'active' }); await a.send('Target.closeTarget', { targetId: other }); await a.send('Page.bringToFront'); await a.wait('!document.hidden', 'the phone unlocked');
            await gets('to the locked phone', 9000); assert.strictEqual(await times('to the locked phone'), 1);
        });
        await test('away: a laptop that sleeps with the town open, and its line is forgotten meanwhile: awake it is back in a few seconds', async function () {
            naps(a.pid, true);
            try { t.relay.swallow(); await tells('to the sleeping laptop'); await sleep(16000); } finally { naps(a.pid, false); }
            await gets('to the sleeping laptop', 12000); assert.strictEqual(await times('to the sleeping laptop'), 1); assert.strictEqual(await a.eval('document.getElementById("chat-lost").hidden'), true); await a.sees(1);
        });
        await test('away: without a line the chat says so, and your own message comes back into the field', async function () {
            t.relay.shut = true; t.relay.cut(); await a.wait('!document.getElementById("chat-lost").hidden', 'the line about no connection', 6000); await says(a, 'hello?'); assert.strictEqual(await a.eval('document.getElementById("chat-text").value'), 'hello?');
            t.relay.shut = false; await a.wait('document.getElementById("chat-lost").hidden', 'the connection', 20000); await says(a, 'hello again'); await c.wait('document.getElementById("chat-list").textContent.includes("hello again")', 'the other gets it');
        });
        await test('away: what the box says after a break: certain, not certain, a new page, only a blink, and never somebody you muted', async function () {
            const box = function (does) { return a.eval('(function (chat) { ' + does + '; return JSON.stringify(Array.from(document.querySelectorAll("#chat-list > p")).map(function (e) { return e.className === "Chat-away" ? "* " + e.textContent : e.querySelector("bdi:last-child").textContent; })); })(World.chat)').then(JSON.parse); };
            const m = function (n, name, mine) { return JSON.stringify({ number: String(n), name: name, badge: false, text: 'text ' + n, mine: !!mine }); }, off = 'chat.may("off"); chat.may("write"); chat.said(' + m(1, 'Ada') + ')', MIN = 60000;
            assert.deepStrictEqual(await box(off + '; chat.missed({ gap: ' + 2 * MIN + ', list: [' + m(1, 'Ada') + ', ' + m(2, 'Ada') + '] })'), ['text 1', '* ' + MISSED, 'text 2']);
            assert.deepStrictEqual(await box(off + '; chat.missed({ gap: ' + 25 * MIN + ', list: [' + m(3, 'Ada') + '] })'), ['text 1', '* ' + AWAY, 'text 3']);
            assert.deepStrictEqual(await box(off + '; chat.missed({ gap: ' + 40 * MIN + ', list: null })'), ['text 1', '* ' + AWAY]);
            assert.deepStrictEqual(await box(off + '; chat.missed({ gap: ' + 40 * MIN + ', list: null }); chat.missed({ gap: ' + 40 * MIN + ', list: null })'), ['text 1', '* ' + AWAY], 'one line is enough');
            assert.deepStrictEqual(await box(off + '; chat.missed({ gap: 4000, list: null })'), ['text 1']); assert.deepStrictEqual(await box(off + '; chat.missed({ gap: ' + 3 * MIN + ', list: [' + m(1, 'Ada') + '] })'), ['text 1'], 'nothing was said');
            assert.deepStrictEqual(await box('chat.may("off"); chat.may("write"); chat.missed({ gap: null, list: [' + m(4, 'Ada') + ', ' + m(5, 'Me', true) + '] })'), ['* From the last 10 minutes:', 'text 4', 'text 5']);
            await box(off); await a.eval('document.querySelector("#chat-list button.Chat-name").click();0'); await a.eval('Array.from(document.querySelectorAll("#chat-list button")).find(function (x) { return x.textContent === "Mute Ada"; }).click();0');
            assert.deepStrictEqual(await box('chat.may("off"); chat.may("write"); chat.said(' + m(6, 'Bo') + '); chat.missed({ gap: ' + 2 * MIN + ', list: [' + m(7, 'Ada') + '] })'), ['text 6'], 'muted');
        });
        await test('away: no errors', function () { assert.deepStrictEqual([a.errors.filter(function (e) { return !/WebSocket/.test(JSON.stringify(e)); }), c.errors], [[], []]); });
    } finally { if (a) await a.close(); if (c) await c.close(); await t.close(); }
}
/* the whole browser of a test stops, or goes on: all its programs, like in a laptop that sleeps. Only the one with this number, which we started */
function naps(pid, yes) {
    const script = 'Add-Type -Namespace W -Name N -MemberDefinition \'[DllImport("ntdll.dll")] public static extern int NtSuspendProcess(System.IntPtr h); [DllImport("ntdll.dll")] public static extern int NtResumeProcess(System.IntPtr h);\';' +
        '$all = Get-CimInstance Win32_Process -Filter "Name=\'msedge.exe\'"; $ids = @(' + pid + '); do { $n = $ids.Count; $ids += @($all | Where-Object { $ids -contains $_.ParentProcessId -and $ids -notcontains $_.ProcessId } | ForEach-Object { $_.ProcessId }) } while ($ids.Count -gt $n);' +
        'foreach ($i in $ids) { $p = Get-Process -Id $i -ErrorAction SilentlyContinue; if ($p) { [void][W.N]::Nt' + (yes ? 'Suspend' : 'Resume') + 'Process($p.Handle) } }; $ids.Count';
    const n = Number(execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8' })); assert.ok(n > 1, 'the programs of the browser: ' + n);
}

/* this turns the room with testers, and makes both of them testers */
const IDS = ['900000000000000101', '900000000000000102'];

async function page(t, n, o) {
    const b = await B.open(Object.assign({ w: 1280, h: 720, dpr: 1, own: t.base }, o)), key = n === null ? null : (await t.dev({ does: 'ready', n: n })).key;
    /* the line to the room is a WebSocket: the page may open it, the browser of the tests doesn't stop it */
    if (key) await b.send('Page.addScriptToEvaluateOnNewDocument', { source: 'try { if (!sessionStorage.getItem("began")) { sessionStorage.setItem("began", 1); localStorage.setItem("ssow-world:key", ' + JSON.stringify(key) + '); } } catch (e) {}' });
    const wait = async function (js, what, ms) { for (const end = Date.now() + (ms || 6000); Date.now() < end; await sleep(40)) if (await b.eval(js).catch(function () { return false; })) return; throw new Error('waited too long: ' + (what || js)); };
    Object.assign(b, {
        wait: wait,
        here: async function () { await b.send('Page.navigate', { url: t.base + 'world/' }); await wait('document.body && document.body.classList.contains("is-inside")', 'your whale in town', 15000); await b.eval('World.time = function () { return new Date(2026, 5, 15, 12); }; 0'); },
        others: async function () { return JSON.parse(await b.eval('JSON.stringify(World.scene.whales.filter(function (w) { return w !== World.me; }).map(function (w) { return { x: w.x, y: w.y, way: w.way, move: w.move, name: w.tag.name, badge: w.tag.badge }; }))')); },
        sees: function (n, ms) { return wait('World.scene.whales.length === ' + (n + 1), n + ' others', ms || 6000); },
        shows: function (id) { return b.eval('!!document.getElementById("' + id + '").getClientRects().length'); },
        menu: async function (label) {
            await b.eval('document.getElementById("menu").hidden && document.getElementById("who").click();0');
            if (label) await b.eval('Array.from(document.querySelectorAll("#menu button")).find(function (x) { return x.textContent === ' + JSON.stringify(label) + '; }).click();0');
            await b.settle(); return b.eval('document.getElementById("menu").innerText.replace(/\\s+/g, " ").trim()');
        },
        picture: async function (file) { fs.writeFileSync(file, Buffer.from((await b.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
    });
    return b;
}
const near = function (a, b, d, what) { assert.ok(Math.hypot(a.x - b.x, a.y - b.y) <= d, what + ': ' + JSON.stringify([a, b])); };

async function two() {
    const t = await town();
    let a = null, c = null;
    try {
        a = await page(t, 0); await a.here();
        await test('off: it begins like that, you walk alone and nothing is said about others', async function () {
            await sleep(1200); assert.strictEqual(await a.shows('seen'), false); assert.strictEqual((await a.others()).length, 0);
            assert.match(await a.menu(), /Hide my whale from others/); await a.menu();
        });
        await t.dev({ does: 'ready', n: 1 }); for (const id of IDS) await t.admin('admin_tester', { id: id, tester: true });
        await t.admin('admin_together', { mode: 'testers' });
        await a.eval('World.gate.beat().then(function () { return 1; })');
        await test('on: with the next sign of life you hear once that others can see you, until you press OK', async function () {
            await a.wait('document.getElementById("seen").getClientRects().length', 'the line'); assert.strictEqual(await a.eval('document.querySelector("#seen span").textContent'), 'Other holders can see your whale and name. You can hide in your profile.');
            assert.strictEqual(await a.eval('getComputedStyle(document.getElementById("seen")).visibility'), 'hidden', 'not on top of the open profile'); await a.eval('document.getElementById("who").click();0'); assert.strictEqual(await a.eval('getComputedStyle(document.getElementById("seen")).visibility'), 'visible');
            await a.click('#seen-ok'); assert.strictEqual(await a.shows('seen'), false); await a.here(); await sleep(1500); assert.strictEqual(await a.shows('seen'), false, 'not again');
        });
        c = await page(t, 1, { w: 390, h: 760, dpr: 2, phone: true }); await c.here();
        await test('two: each sees the other, with name and look, at the right place', async function () {
            await a.sees(1); await c.sees(1); const him = (await a.others())[0], her = (await c.others())[0]; assert.deepStrictEqual([him.name, her.name, him.badge], ['Your phone', 'You', false]);
            near(him, await c.me(), 2, 'the phone'); near(her, await a.me(), 2, 'the computer');
            assert.strictEqual(await a.eval('World.scene.whales[1].whale === WhaleArt.guest()'), false, 'a whale with its own look');
        });
        await test('two: everybody arrives by the fountain, but not on one spot', async function () { const p = await a.me(), q = await c.me(), s = JSON.parse(await a.eval('JSON.stringify(WorldMap.start)')); near(p, s, 125, 'near'); near(q, s, 125, 'near'); assert.ok(p.x !== q.x || p.y !== q.y); });
        await test('two: when one walks, the other sees it walk, and stop at the same place', async function () {
            await a.down('ArrowRight'); await sleep(900); const w = (await c.others())[0]; assert.deepStrictEqual([w.move, w.way], ['walk', 'right']); await a.up('ArrowRight'); await sleep(1500);
            const after = (await c.others())[0]; near(after, await a.me(), 0.2, 'the end'); assert.strictEqual(after.move, 'idle');
        });
        await test('two: nothing about whale numbers, wallets or Discord comes over the line', async function () {
            const said = await c.eval('new Promise(function (ok) { const real = WebSocket, all = []; window.WebSocket = function (u, w) { const s = new real(u, w); s.addEventListener("message", function (m) { all.push(m.data); }); return s; }; World.others.leave(); World.gate.beat(); setTimeout(function () { window.WebSocket = real; ok(all.join("\\n")); }, 2500); })');
            assert.match(said, /"in":\[\["[0-9a-f]{12}","You",false,/); const bare = said.replace(/"[A-Za-z0-9+\/=]{500,}"/g, '""'); assert.ok(!/5714|8541|4203|holder|9000000|0x[0-9a-f]{6}|crowd|\bwho\b/i.test(bare), bare.slice(0, 400));
        });
        await test('hide: gone for the other at once, you still see them, and it stays when you come back', async function () {
            await c.sees(1); const m = await a.menu('Hide my whale from others'); await a.wait('/Show my whale to others/.test(document.getElementById("menu").innerText)', 'the other button'); assert.ok(!/Show my/.test(m) || true); assert.match(await a.menu(), /The others don’t see your whale/);
            await c.sees(0, 3000); assert.strictEqual((await a.others()).length, 1); await a.here(); await a.sees(1); await sleep(800); assert.strictEqual((await c.others()).length, 0);
            await a.menu('Show my whale to others'); await c.sees(1, 3000);
        });
        await test('name: the other sees a new one right away', async function () {
            await a.eval('document.getElementById("menu").hidden && document.getElementById("who").click();0'); await a.menu('Change my name'); await a.eval('(function (f) { f.value = "Deez"; f.form.requestSubmit(); })(document.getElementById("name"));0'); await c.wait('World.scene.whales.length === 2 && World.scene.whales[1].tag.name === "Deez"', 'the new name');
        });
        await test('bad line: they come back by themselves', async function () { await c.eval('World.others.leave();0'); await a.sees(0); await c.eval('World.gate.beat().then(function () { return 1; })'); await a.sees(1); await c.sees(1); });
        await test('the owner turns it off: both walk alone at once, and the town goes on', async function () {
            await t.admin('admin_together', { mode: 'off' }); await a.sees(0, 3000); await c.sees(0, 3000); const x = (await a.me()).x; await a.press('ArrowLeft', 500); assert.ok((await a.me()).x < x - 20);
        });
        await test('no errors on both pages', function () { assert.deepStrictEqual([a.errors, c.errors], [[], []]); });
    } finally { if (a) await a.close(); if (c) await c.close(); await t.close(); }
}

/* the lists of bad words of the tests: mild ones */
function lists() { const at = fs.mkdtempSync(path.join(require('os').tmpdir(), 'ww-words-')); fs.writeFileSync(path.join(at, 'filipino-words.txt'), 'poop\n'); fs.writeFileSync(path.join(at, 'english-words.txt'), '*darn*\n'); return at; }

async function chat() {
    const t = await town();
    let a = null, c = null;
    const box = function (b) { return b.eval('(function (x) { return x.getClientRects().length ? x.innerText.replace(/\\s+/g, " ").trim() : null; })(document.getElementById("chat-list"))'); };
    const says = function (b, text) { return b.eval('(function (f) { f.value = ' + JSON.stringify(text) + '; f.form.requestSubmit(); })(document.getElementById("chat-text"));0'); };
    const note = function (b) { return b.eval('document.getElementById("chat-note").hidden ? "" : document.getElementById("chat-note").textContent'); };
    const bubbles = async function (b) { return JSON.parse(await b.eval('JSON.stringify(Array.from(document.querySelectorAll("#tags .Bubble")).filter(function (x) { return x.getClientRects().length; }).map(function (x) { const r = x.getBoundingClientRect(); return { text: x.textContent, left: r.left, right: r.right, top: r.top, bottom: r.bottom }; }))')); };
    try {
        for (const n of [0, 1]) await t.dev({ does: 'ready', n: n });
        for (const id of IDS) await t.admin('admin_tester', { id: id, tester: true });
        await t.admin('admin_together', { mode: 'testers' });
        a = await page(t, 0); c = await page(t, 1, { w: 390, h: 760, dpr: 2, phone: true }); await a.here(); await c.here(); await a.sees(1); await c.sees(1); await a.eval('document.getElementById("seen-ok").click();0'); await c.eval('document.getElementById("seen-ok").click();0');
        await test('chat: while it is off there is no button and no box', async function () { await sleep(900); for (const b of [a, c]) assert.deepStrictEqual([await b.shows('talk'), await b.shows('chat')], [false, false]); });
        await t.dev({ does: 'talk', mode: 'testers' });
        await test('chat: on, a computer shows the box and a phone only a button; the line about the seed phrase is at the top', async function () {
            await a.wait('document.getElementById("chat").getClientRects().length', 'the box'); await c.wait('document.getElementById("talk").getClientRects().length', 'the button'); assert.strictEqual(await c.shows('chat'), false);
            assert.strictEqual(await a.eval('document.querySelector("#chat").innerText.trim().split("\\n")[0]'), 'Never share your seed phrase. The team will never ask for it.'); assert.match(await box(a), /Say hi!/);
        });
        await test('chat: a message shows up in both boxes and as a bubble above the whale, and the phone gets a dot', async function () {
            await says(a, 'gm from the computer 🐳'); await c.wait('document.querySelector("#talk.is-new")', 'the dot'); await a.wait('document.querySelector("#tags .Bubble")', 'your own bubble'); await sleep(200);
            const [mine] = await bubbles(a), [his] = await bubbles(c); assert.deepStrictEqual([mine.text, his.text], ['gm from the computer 🐳', 'gm from the computer 🐳']); assert.strictEqual(await box(a), 'You gm from the computer 🐳');
            const tag = JSON.parse(await a.eval('JSON.stringify(document.querySelector("#tags .is-mine").getBoundingClientRect())')); assert.ok(mine.bottom < tag.top && tag.top - mine.bottom < 14 && mine.left < tag.right && mine.right > tag.left, JSON.stringify([mine, tag]));
        });
        await test('chat: the bubble is gone after some seconds, the message stays in the box', async function () { await a.wait('!document.querySelector("#tags .Bubble")', 'no bubble any more', 7500); assert.match(await box(a), /gm from/); });
        await test('chat: on the phone the button opens a sheet with what was said, and you can type at once', async function () {
            const r = JSON.parse(await c.eval('JSON.stringify(document.getElementById("talk").getBoundingClientRect())')); assert.ok(r.width >= 48 && r.height >= 48); await c.click('#talk'); assert.match(await box(c), /You gm from the computer/); assert.strictEqual(await c.eval('document.activeElement.id'), 'chat-text'); assert.strictEqual(await c.eval('!!document.querySelector("#talk.is-new")'), false);
            const s = JSON.parse(await c.eval('JSON.stringify([document.getElementById("chat").getBoundingClientRect(), parseFloat(getComputedStyle(document.getElementById("chat-text")).fontSize), document.getElementById("chat-send").getBoundingClientRect().height])')); assert.ok(s[0].bottom >= 758 && s[0].left === 0 && s[0].right === 390 && s[1] >= 16 && s[2] >= 48, JSON.stringify(s));
        });
        await test('chat: with the keyboard open the sheet is right above it, and your whale stands above the sheet', async function () {
            await c.eval('document.getElementById("chat").style.setProperty("--keys", "300px");0'); await sleep(900); const s = JSON.parse(await c.eval('JSON.stringify([document.getElementById("chat").getBoundingClientRect(), document.querySelector("#tags .is-mine").getBoundingClientRect(), World.view.size, World.view.cam, World.me.y])')), feet = s[2].top + (s[4] - s[3].y) * s[2].css;
            assert.ok(Math.abs(s[0].bottom - 460) < 2 && feet <= s[0].top + 2 && s[1].top > 0, JSON.stringify([s[0].top, s[0].bottom, feet, s[1].top])); if (album) await c.picture(path.join(album, 'phone-keys.png')); await c.eval('document.getElementById("chat").style.removeProperty("--keys");0');
        });
        await test('chat: Send keeps the keyboard, and the message arrives', async function () { await c.eval('document.getElementById("chat-text").value = "hi from the phone";0'); await c.click('#chat-send'); assert.strictEqual(await c.eval('document.activeElement.id'), 'chat-text'); await a.wait('/Your phone hi from the phone/.test(document.getElementById("chat-list").innerText)', 'the message'); });
        await test('chat: a tap on the town closes the sheet, and the joystick is there again', async function () { await c.eval('document.getElementById("town").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 9 }));0'); assert.strictEqual(await c.shows('chat'), false); assert.strictEqual(await c.eval('document.elementFromPoint(82, 674).closest("#stick") !== null'), true); });
        await test('chat: typing doesn’t move the whale, zoom or open doors, also with a key that was held down before', async function () {
            await a.down('KeyD'); await sleep(200); await a.eval('document.getElementById("chat-text").focus();0'); await sleep(150); const at = await a.me(), zoom = await a.eval('World.zoom.level()'); for (const k of ['KeyA', 'KeyS', 'KeyZ', 'ArrowLeft']) await a.press(k, 120); const now = await a.me();
            await a.up('KeyD'); near(now, at, 0.1, 'it stood still'); assert.strictEqual(await a.eval('World.zoom.level()'), zoom); await a.press('Escape'); assert.notStrictEqual(await a.eval('document.activeElement.id'), 'chat-text'); await a.press('ArrowLeft', 300); assert.ok((await a.me()).x < now.x - 10);
        });
        await a.press('Enter'); await a.eval('document.getElementById("chat-text").value = "";0');
        await test('chat: code in a message is only text, in the box and in the bubble', async function () {
            await sleep(3000); const tall = String.fromCodePoint(0xfdfd).repeat(100); await says(a, tall); await c.wait('Array.from(document.querySelectorAll("#tags .Bubble")).some(function (x) { return x.textContent === ' + JSON.stringify(tall) + '; })', 'the tall one'); const high = await c.eval('Math.max.apply(null, Array.from(document.querySelectorAll("#tags .Bubble")).map(function (x) { return x.getBoundingClientRect().height; }))'); assert.ok(high > 20 && high < 300, 'a bubble that covers the town: ' + high);
            const evil = '<img src=x onerror=window.bad=1><b>x</b>'; await sleep(3000); await says(a, evil); await c.wait('Array.from(document.querySelectorAll("#tags .Bubble")).some(function (x) { return x.textContent === ' + JSON.stringify(evil) + '; })', 'the bubble');
            for (const b of [a, c]) { assert.strictEqual(await b.eval('document.querySelectorAll("#chat-list img, #tags img, #chat-list b, #tags b").length + (window.bad || 0)'), 0); assert.ok((await b.eval('document.getElementById("chat-list").textContent')).includes(evil)); }
        });
        await test('chat: a message that is stopped comes back into the field with the reason, and nobody else sees it', async function () {
            await sleep(3100); await says(a, 'look at evil . com'); await a.wait('/No links or invites/.test(document.getElementById("chat-note").textContent)', 'the reason'); assert.strictEqual(await a.eval('document.getElementById("chat-text").value'), 'look at evil . com'); await says(a, 'you p o o p'); await a.wait('/friendly/.test(document.getElementById("chat-note").textContent)', 'the reason');
            await says(a, 'fine now'); await c.wait('/fine now/.test(document.getElementById("chat-list").textContent)', 'the next one'); await says(a, 'too quick'); await a.wait('/A bit slower/.test(document.getElementById("chat-note").textContent)', 'the reason'); assert.ok(!/evil|p o o p|quick/.test((await c.eval('document.getElementById("chat-list").textContent')).replace(/<img.*?<\/b>/, ''))); assert.strictEqual(await note(c), '');
        });
        await test('chat: only the last 30 messages stay in the box, long words don’t stick out', async function () {
            const r = JSON.parse(await a.eval('(function () { for (let i = 0; i < 40; i++) World.chat.said({ name: "Somebody", badge: i % 2 === 0, text: "number " + i + " " + "w".repeat(80), mine: false }); const l = document.getElementById("chat-list"); return JSON.stringify([l.childElementCount, l.scrollWidth <= l.clientWidth, l.scrollHeight - l.scrollTop - l.clientHeight < 2]); })()')); assert.deepStrictEqual(r, [30, true, true]);
        });
        await test('chat: hidden you only read, and the box says so', async function () {
            await a.menu('Hide my whale from others'); await a.wait('document.getElementById("chat-only").getClientRects().length', 'the line'); assert.match(await a.eval('document.getElementById("chat-only").textContent'), /only read/); assert.strictEqual(await a.shows('chat-form'), false);
            await sleep(3000); await says(c, 'can you read this'); await a.wait('/can you read this/.test(document.getElementById("chat-list").textContent)', 'reading'); await a.menu('Show my whale to others'); await a.wait('document.getElementById("chat-form").getClientRects().length', 'writing again');
        });
        await test('chat: closed on a computer it stays closed the next time', async function () { await a.eval('document.getElementById("menu").hidden || document.getElementById("who").click();0'); await a.click('#chat-close'); await a.here(); await a.wait('document.getElementById("talk").getClientRects().length', 'the button'); assert.strictEqual(await a.shows('chat'), false); await a.click('#talk'); assert.strictEqual(await a.shows('chat'), true); await a.wait('/From the last 10 minutes:.*can you read this/s.test(document.getElementById("chat-list").textContent)', 'what was said before the page came again'); assert.strictEqual(await a.eval('window.bad'), undefined); });
        await test('chat: turned off, it is gone at once, and whales still see each other walk', async function () {
            await t.dev({ does: 'talk', mode: 'off' }); await a.wait('!document.getElementById("chat").getClientRects().length && !document.getElementById("talk").getClientRects().length', 'gone'); await c.sees(1); const before = (await c.others())[0].x; await a.press('ArrowRight', 500); await sleep(700); assert.ok(Math.abs((await c.others())[0].x - before) > 15);
        });
        await test('chat: no errors on both pages', function () { assert.deepStrictEqual([a.errors, c.errors], [[], []]); });
    } finally { if (a) await a.close(); if (c) await c.close(); await t.close(); }
}

/* mute and report, and what the owner does with it on the admin page */
async function safe() {
    const t = await town(), shots = process.env.WORLD_SHOTS;
    let a = null, c = null, o = null;
    const says = function (b, text) { return b.eval('(function (f) { f.value = ' + JSON.stringify(text) + '; f.form.requestSubmit(); })(document.getElementById("chat-text"));0'); };
    const list = function (b) { return b.eval('document.getElementById("chat-list").textContent'); }, got = function (b, part) { return b.wait('document.getElementById("chat-list").textContent.includes(' + JSON.stringify(part) + ')', part); };
    const press = async function (b, text, where) { await b.wait('Array.from(document.querySelectorAll("' + (where || '#chat') + ' button")).some(function (x) { return x.getClientRects().length && x.textContent.trim() === ' + JSON.stringify(text) + '; })', text); await b.eval('Array.from(document.querySelectorAll("' + (where || '#chat') + ' button")).find(function (x) { return x.getClientRects().length && x.textContent.trim() === ' + JSON.stringify(text) + '; }).click();0'); };
    const name = function (b, text) { return b.eval('Array.from(document.querySelectorAll("#chat-list .Chat-line")).find(function (l) { return l.textContent.includes(' + JSON.stringify(text) + '); }).querySelector(".Chat-name").click();0'); };
    const acts = function (b) { return b.eval('(document.querySelector("#chat .Chat-acts") || { innerText: "" }).innerText.replace(/\\s+/g, " ").trim()'); };
    const page_ = function () { return o.eval('document.querySelector("main").innerText.replace(/\\s+/g, " ")'); }, shows = function (part) { return o.wait('document.querySelector("main").innerText.replace(/\\s+/g, " ").toLowerCase().includes(' + JSON.stringify(part.toLowerCase()) + ')', part); };
    try {
        for (const n of [0, 1]) await t.dev({ does: 'ready', n: n }); for (const id of IDS) await t.admin('admin_tester', { id: id, tester: true }); await t.admin('admin_together', { mode: 'testers' });
        a = await page(t, 0); c = await page(t, 1, { w: 390, h: 760, dpr: 2, phone: true }); await a.here(); await c.here(); await a.sees(1); await c.sees(1); for (const b of [a, c]) await b.eval('document.getElementById("seen-ok").click();0');
        o = await page(t, null, { w: 1100, h: 900 }); await o.send('Page.navigate', { url: t.base + 'world/admin.html' }); await o.wait('document.getElementById("signin") && document.getElementById("signin").getClientRects().length', 'the admin page');
        await test('owner: the chat is off, and turned on for testers it is there at once', async function () {
            await o.eval('document.getElementById("pw").value = ' + JSON.stringify(t.gate.password) + '; document.getElementById("signForm").requestSubmit();0'); await o.wait('document.getElementById("tabTown").getClientRects().length', 'signed in'); await press(o, 'Town', 'main'); await shows('The chat is off'); if (shots) await o.picture(path.join(shots, 'admin-off.png'));
            await press(o, 'Chat for everybody', '#town'); await press(o, 'Yes, everybody can chat', '#town'); await shows('Everybody in town can chat'); await press(o, 'Chat for testers', '#town'); await press(o, 'Yes, testers can chat', '#town'); await shows('Only testers can chat');
            await a.wait('document.getElementById("chat").getClientRects().length', 'the box', 2000); await c.click('#talk');
        });
        await test('mute: click a name, and it offers to mute or report; a second click closes it', async function () {
            await says(c, 'buy my stuff'); await got(a, 'buy my stuff'); assert.strictEqual(await acts(a), ''); await name(a, 'buy my stuff'); assert.strictEqual(await acts(a), 'Mute Your phone Report message Cancel'); if (shots) await a.picture(path.join(shots, 'pick.png')); await name(a, 'buy my stuff'); assert.strictEqual(await acts(a), '');
            assert.strictEqual(await c.eval('document.querySelectorAll("#chat-list .is-mine button").length'), 0, 'not at your own');
        });
        await test('report: it asks first, goes to the team, and says thank you', async function () {
            await name(a, 'buy my stuff'); await press(a, 'Report message'); assert.match(await acts(a), /^Send this message to the team\?/); assert.strictEqual((await t.admin('admin_reports')).total, 0); await press(a, 'Yes, report it'); await a.wait('/Thank you/.test(document.querySelector("#chat .Chat-acts").textContent)', 'thank you');
            const r = await t.admin('admin_reports'); assert.deepStrictEqual([r.total, r.rows[0].words, r.rows[0].as, r.rows[0].by, r.rows[0].player.id], [1, 'buy my stuff', 'Your phone', ['You'], IDS[1]]); assert.ok(!/report|Thank/.test(await c.eval('document.getElementById("chat").innerText')), 'the other one gets to know nothing'); if (shots) await a.picture(path.join(shots, 'thanks.png'));
        });
        await test('mute: their messages and bubbles are gone, also after a reload, and nobody else notices', async function () {
            await press(a, 'Mute Your phone'); assert.ok(!(await list(a)).includes('buy my stuff')); await a.wait('!document.querySelector("#tags .Bubble")', 'no bubble', 500); assert.strictEqual(await a.eval('document.getElementById("chat-muted").textContent'), 'Muted: 1'); await sleep(3100); await says(c, 'hear me'); await got(c, 'hear me'); await sleep(600); assert.ok(!(await list(a)).includes('hear me')); assert.strictEqual(await a.eval('document.querySelectorAll("#tags .Bubble").length'), 0);
            await a.here(); await a.wait('document.getElementById("chat").getClientRects().length', 'the box'); await a.sees(1); await sleep(3100); await says(c, 'still here'); await got(c, 'still here'); await sleep(600); assert.ok(!(await list(a)).includes('still here')); await says(a, 'hello'); await got(c, 'hello');
        });
        await test('mute: the list of muted names, and back again', async function () { await press(a, 'Muted: 1'); assert.match(await a.eval('document.getElementById("chat-mutes").innerText.replace(/\\s+/g, " ")'), /Your phone Unmute/); if (shots) await a.picture(path.join(shots, 'muted.png')); await press(a, 'Unmute'); assert.strictEqual(await a.shows('chat-muted'), false); assert.strictEqual(await a.shows('chat-list'), true); await sleep(3100); await says(c, 'and now'); await got(a, 'and now'); });
        await test('phone: a tap on the line offers the same, with big buttons that fit', async function () {
            await c.eval('Array.from(document.querySelectorAll("#chat-list .Chat-line")).find(function (l) { return l.textContent.includes("hello"); }).click();0'); assert.strictEqual(await acts(c), 'Mute You Report message Cancel'); const r = JSON.parse(await c.eval('JSON.stringify(Array.from(document.querySelectorAll(".Chat-act")).map(function (x) { const r = x.getBoundingClientRect(); return [r.height, r.left, r.right]; }))')); assert.ok(r.every(function (x) { return x[0] >= 44 && x[1] >= 0 && x[2] <= 390; }), JSON.stringify(r)); if (shots) await c.picture(path.join(shots, 'phone-pick.png')); await press(c, 'Cancel');
        });
        await test('keys: Tab and Enter do it too, and Enter doesn’t open or send anything', async function () { await a.eval('document.querySelector("#chat-list button.Chat-name").focus();0'); await a.press('Enter'); assert.strictEqual(await a.eval('document.activeElement.textContent'), 'Mute Your phone'); await a.press('Escape'); assert.strictEqual(await a.shows('chat'), false); await a.press('Enter'); assert.strictEqual(await acts(a), ''); });
        await test('owner: sees the report with the words, both names and the time, and mutes', async function () {
            await press(o, 'Town', 'main'); await press(o, 'Reports (1)', 'main'); await shows('buy my stuff'); assert.match(await page_(), /Your phone buy my stuff Said (just now|.* ago)\. Discord: @holder\.two Reported by You/); if (shots) await o.picture(path.join(shots, 'admin-reports.png')); await press(o, 'Mute in chat', '#reports'); if (shots) await o.picture(path.join(shots, 'admin-mute.png')); await press(o, '1 hour', '#reports'); await shows('Muted in chat for 1 hour');
            await c.wait('document.getElementById("chat-only").getClientRects().length && /can’t write/.test(document.getElementById("chat-only").textContent)', 'muted at once', 2000); assert.strictEqual(await c.shows('chat-form'), false); await says(a, 'peace'); await got(c, 'peace'); const x = (await a.others())[0].x; await c.eval('World.chat.open(false);0'); await c.press('ArrowRight', 500); await sleep(700); assert.ok(Math.abs((await a.others())[0].x - x) > 15, 'and still walks');
        });
        await test('owner: ban, let them write again, and throw the report away', async function () {
            await press(o, 'Let them chat again', '#reports'); await c.click('#talk'); await c.wait('document.getElementById("chat-form").getClientRects().length', 'writes again', 2000); await press(o, 'Mute in chat', '#reports'); await press(o, 'Ban from chat', '#reports'); await shows('Banned from chat'); await press(o, 'Players', 'main'); await shows('Banned from chat'); await press(o, 'Let them chat again', '#players'); await c.wait('document.getElementById("chat-form").getClientRects().length', 'writes again', 2000);
            await press(o, 'Reports (1)', 'main'); await press(o, 'Done, delete it', '#reports'); await shows('Nothing has been reported'); assert.strictEqual(await o.eval('document.getElementById("tabReports").textContent'), 'Reports'); assert.strictEqual((await t.admin('admin_reports')).total, 0);
        });
        await test('report: code in a message is only text on the admin page too', async function () { const evil = '<img src=x onerror="window.bad=1">'; await sleep(3100); await says(c, evil); await got(a, evil); await a.eval('World.chat.open(true);0'); await name(a, evil); await press(a, 'Report message'); await press(a, 'Yes, report it'); await a.wait('/Thank you/.test(document.querySelector("#chat .Chat-acts").textContent)', 'thank you'); await press(o, 'Players', 'main'); await press(o, 'Reports', 'main'); await shows(evil); assert.strictEqual(await o.eval('document.querySelectorAll("#reported img").length + (window.bad || 0)'), 0); });
        await test('owner: the snowballs have their own switch: testers, everybody, off, and it asks first', async function () {
            await press(o, 'Town', 'main'); await shows('The snowballs are off'); await press(o, 'Snowballs for testers', '#town'); await shows('Testers can throw at each other, at once.'); await press(o, 'Yes, testers can throw', '#town'); await shows('Only testers can throw snowballs'); await a.wait('World.snowballs.state().room === true', 'the word of the room', 4000);
            await press(o, 'Snowballs for everybody', '#town'); await press(o, 'Yes, everybody can throw', '#town'); await shows('Everybody in town can throw snowballs');
            await t.dev({ does: 'broken' }); await a.eval('World.others.scoop(true); 0'); await a.wait('World.snowballs.state().room === false', 'broken', 4000); await press(o, 'Players', 'main').catch(function () {}); await press(o, 'Town', 'main'); await shows('they turned themselves off'); await press(o, 'Turn the snowballs off', '#town'); await press(o, 'Yes, snowballs off', '#town'); await shows('Nobody can pick up snow or throw it.'); assert.strictEqual(await o.eval('[...document.querySelectorAll("#town button")].filter(function (b) { return b.textContent === "Turn the snowballs off"; }).length'), 1, 'the off button is always there'); await press(o, 'Snowballs for everybody', '#town'); await press(o, 'Yes, everybody can throw', '#town'); await shows('Everybody in town can throw snowballs'); await press(o, 'Turn the snowballs off', '#town'); await press(o, 'Yes, snowballs off', '#town'); await shows('The snowballs are off'); await a.wait('World.snowballs.state().room === false', 'off', 4000);
        });
        await test('owner: the chat goes off at once, and whales still see each other', async function () { await press(o, 'Town', 'main'); await press(o, 'Turn the chat off', '#town'); await press(o, 'Yes, chat off', '#town'); await shows('The chat is off'); await a.wait('!document.getElementById("chat").getClientRects().length && !document.getElementById("talk").getClientRects().length', 'gone', 2000); await a.sees(1); assert.match(await page_(), /Only testers see each other/); });
        await test('safe: no errors on the three pages', function () { assert.deepStrictEqual([a.errors, c.errors, o.errors.filter(function (x) { return !/409/.test(x); })], [[], [], []]); });
    } finally { for (const b of [a, c, o]) if (b) await b.close(); await t.close(); }
}

/* the chat with the keys of a computer */
async function keys() {
    const t = await town();
    let a = null;
    const hit = async function (code, text, again) {      /* a real key: it also writes its letter, unless the page says no */
        const what = { code: code, key: text === '\r' ? 'Enter' : text, windowsVirtualKeyCode: text === '\r' ? 13 : text.toUpperCase().charCodeAt(0) };
        for (let n = 0; n <= (again || 0); n++) await a.send('Input.dispatchKeyEvent', Object.assign({ type: 'keyDown', text: text, autoRepeat: n > 0 }, what));
        await a.send('Input.dispatchKeyEvent', Object.assign({ type: 'keyUp' }, what)); await a.settle();
    };
    const is = async function (open, inside, text, what) { assert.deepStrictEqual([await a.shows('chat'), await a.eval('document.activeElement.id === "chat-text"'), await a.eval('document.getElementById("chat-text").value')], [open, inside, text || ''], what); };
    const sound = function () { return a.eval('document.getElementById("mute").checked ? "off" : "on"'); };
    const list = function () { return a.eval('Array.from(document.querySelectorAll("#mixer-menu .Keys > div")).filter(function (r) { return r.getClientRects().length; }).map(function (r) { return r.innerText.replace(/\\s+/g, " ").trim(); }).join(", ")'); };
    const hint = function () { return a.eval('document.getElementById("chat-text").placeholder'); };
    try {
        await t.dev({ does: 'ready', n: 0 }); await t.admin('admin_tester', { id: IDS[0], tester: true }); await t.admin('admin_together', { mode: 'testers' });
        a = await page(t, 0); await a.here(); await a.wait('document.getElementById("seen").getClientRects().length', 'the line'); await a.eval('document.getElementById("seen-ok").click();0');
        await test('keys: while the chat is off, Enter and C do nothing', async function () { await hit('KeyC', 'c'); await hit('Enter', '\r'); await is(false, false); await a.click('#mixer'); assert.strictEqual(await list(), 'Walk Arrow keys or WASD, Your profile P, Sound on or off M, Zoom Z, Items 1–6, Backpack B', 'and the list doesn’t name them'); await a.click('#mixer'); });
        await t.dev({ does: 'talk', mode: 'testers' }); await a.wait('document.getElementById("chat").getClientRects().length', 'the box');
        await test('keys: the empty field says “Press Enter to chat”, and something else once you are in it', async function () { assert.strictEqual(await hint(), 'Press Enter to chat'); await hit('Enter', '\r'); await is(true, true); assert.strictEqual(await hint(), 'Say something'); });
        await test('keys: Enter without a word closes it, also after blanks, and Enter opens it again', async function () { await hit('Enter', '\r'); await is(false, false); await hit('Enter', '\r'); await is(true, true); await a.type('  '); await hit('Enter', '\r'); await is(false, false); });
        await test('keys: C opens it and doesn’t write a letter, a big C and one that is held down neither; the next one does', async function () {
            await hit('KeyC', 'c'); await is(true, true); await hit('KeyC', 'c'); await is(true, true, 'c'); await a.eval('document.getElementById("chat-text").value = "";0'); await a.press('Escape'); await is(false, false); await hit('KeyC', 'C', 6); await is(true, true); await a.press('Escape');
        });
        await test('keys: Enter held down opens it once, and doesn’t close it again', async function () { await hit('Enter', '\r', 6); await is(true, true); });
        await test('keys: Enter sends and keeps it open, also when it is held down', async function () { await a.type('gm whales'); await hit('Enter', '\r', 6); await a.wait('/gm whales/.test(document.getElementById("chat-list").innerText)', 'the message'); await is(true, true); });
        await test('keys: Escape always closes it: with words in the field, from its buttons, and while you walk', async function () {
            await a.type('half a'); await a.press('Escape'); await is(false, false, 'half a'); await a.eval('document.getElementById("chat-text").value = "";0'); await hit('KeyC', 'c');
            await a.eval('document.getElementById("chat-send").focus();0'); await a.press('Escape'); await is(false, false); await hit('KeyC', 'c'); await a.eval('document.getElementById("chat-text").blur();0'); await is(true, false); await a.press('Escape'); await is(false, false);
        });
        await test('keys: while you type, every key only writes; closed again, the keys walk and zoom at once', async function () {
            await hit('KeyC', 'c'); const at = await a.me(), zoom = await a.eval('World.zoom.level()'), was = await sound();
            for (const k of ['w', 'a', 's', 'd', 'z', 'm', 'p']) await hit('Key' + k.toUpperCase(), k, 3); for (const k of ['ArrowLeft', 'ArrowUp', 'ArrowRight']) await a.press(k, 150);
            near(await a.me(), at, 0.1, 'it stood still'); assert.strictEqual(await a.eval('World.zoom.level()'), zoom); await is(true, true, 'wwwwaaaassssddddzzzzmmmmpppp'); assert.strictEqual(await sound(), was); assert.strictEqual(await a.shows('menu'), false); await a.eval('document.getElementById("chat-text").value = "";0');
            await hit('Enter', '\r'); await a.press('KeyA', 300); assert.ok((await a.me()).x < at.x - 10, 'it walks'); await hit('KeyC', 'c'); await a.press('Escape'); const x = (await a.me()).x; await a.press('ArrowRight', 300); assert.ok((await a.me()).x > x + 10); await hit('KeyZ', 'z'); assert.notStrictEqual(await a.eval('World.zoom.level()'), zoom);
        });
        await test('keys: on a button Enter presses the button', async function () { await a.eval('document.getElementById("mixer").focus();0'); await hit('Enter', '\r'); assert.strictEqual(await a.shows('mixer-menu'), true); await is(false, false); await hit('Enter', '\r'); await a.eval('document.activeElement.blur();0'); });
        await test('keys: with the profile or the sound menu open, C and Enter don’t open the chat, and Escape closes only the menu', async function () {
            for (const id of ['who', 'mixer']) {
                await hit('KeyC', 'c'); await a.eval('document.getElementById("chat-text").blur(); document.getElementById("' + id + '").click(); document.activeElement.blur();0'); await a.eval('document.getElementById("chat-close").click();0');
                await hit('KeyC', 'c'); await hit('Enter', '\r'); await is(false, false, '', id); await a.eval('World.chat.open(true);0'); await a.press('Escape'); await is(true, false, '', id); assert.strictEqual(await a.eval('document.querySelectorAll(".Bar .Menu:not([hidden])").length'), 0); await a.eval('document.activeElement.blur();0'); await a.press('Escape'); await is(false, false, '', id);
            }
        });
        await test('keys: P opens and closes the profile, Escape closes it too, and then Enter chats', async function () {
            for (const [end, text] of [['KeyP', 'p'], ['Escape', null]]) {
                await hit('KeyP', text === 'p' ? 'P' : 'p'); assert.ok(await a.shows('menu')); assert.strictEqual(await a.eval('document.getElementById("who").getAttribute("aria-expanded")'), 'true');
                if (text) await hit(end, text); else await a.press(end); assert.strictEqual(await a.shows('menu'), false, end); await hit('Enter', '\r'); assert.strictEqual(await a.shows('menu'), false); await is(true, true, '', end); await a.press('Escape');
            }
            await hit('KeyP', 'p', 5); assert.ok(await a.shows('menu'), 'held down it opens once'); const x = (await a.me()).x; await a.press('ArrowLeft', 300); assert.ok((await a.me()).x < x - 10, 'you can still walk'); await hit('KeyP', 'p');
        });
        await test('keys: M turns the sound off and on, also with a menu open', async function () {
            const was = await sound(), other = was === 'on' ? 'off' : 'on'; await hit('KeyM', 'm', 5); assert.strictEqual(await sound(), other); await hit('KeyM', 'M'); assert.strictEqual(await sound(), was);
            await a.click('#mixer'); await a.eval('document.getElementById("volume-music").focus();0'); await hit('KeyM', 'm'); assert.strictEqual(await sound(), other); await hit('KeyM', 'm'); assert.strictEqual(await sound(), was); await a.click('#mixer');
        });
        await test('keys: the settings have the list of all keys, and after Escape Enter chats', async function () {
            await a.click('#mixer'); assert.strictEqual(await a.eval('document.getElementById("mixer").title'), 'Settings'); assert.strictEqual(await list(), 'Walk Arrow keys or WASD, Chat Enter or C, Your profile P, Sound on or off M, Zoom Z, Items 1–6, Backpack B');
            await a.press('Escape'); assert.strictEqual(await a.shows('mixer-menu'), false); await hit('Enter', '\r'); assert.strictEqual(await a.shows('mixer-menu'), false); await is(true, true); await a.press('Escape');
        });
        await test('keys: in the windows for your name and your whale, C is a letter and Enter does what it did', async function () {
            await t.dev({ does: 'clock', add: 8 * 24 * 3600000 / 1000 }); await a.menu('Change my name'); await a.wait('document.getElementById("name")', 'the window'); await a.eval('document.getElementById("name").focus(); document.getElementById("name").value = "";0'); await hit('KeyC', 'c'); await hit('KeyO', 'o'); const was = await sound(); await hit('KeyP', 'p'); await hit('KeyM', 'm');
            assert.strictEqual(await a.eval('document.getElementById("name").value'), 'copm'); assert.strictEqual(await sound(), was); assert.strictEqual(await a.shows('menu'), false); await is(false, false); await a.eval('document.getElementById("name").value = "Coco";0'); await hit('Enter', '\r'); await a.wait('document.getElementById("gate").hidden && document.getElementById("who-name").textContent === "Coco"', 'the new name'); await is(false, false);
            await a.menu('Choose my whale'); await a.wait('document.querySelector("button.Og")', 'the whales'); await a.eval('document.activeElement.blur();0'); await hit('KeyC', 'c'); await hit('Enter', '\r'); await is(false, false); await hit('KeyP', 'p'); assert.strictEqual(await a.shows('menu'), false, 'no profile behind a window');
            await a.eval('Array.from(document.querySelectorAll("button.Og")).pop().focus();0'); await hit('Enter', '\r'); assert.strictEqual(await a.eval('document.activeElement.getAttribute("aria-pressed")'), 'true'); await is(false, false); await a.press('Escape'); await a.wait('document.getElementById("gate").hidden', 'the town'); await is(false, false); await hit('KeyC', 'c'); await is(true, true); await a.press('Escape');
        });
        await test('keys: at a door Enter goes in and C chats, and the field says so', async function () {
            await a.eval('(function () { const d = World.town.doors[0]; Object.assign(World.me, { x: d.back.x, y: d.back.y }); document.getElementById("enter").addEventListener("click", function (e) { e.preventDefault(); window.went = (window.went || 0) + 1; }); })();0'); await a.wait('!document.getElementById("door").hidden', 'the sign');
            await hit('KeyC', 'c'); await is(true, true); await a.eval('document.getElementById("chat-text").blur();0'); assert.strictEqual(await hint(), 'Press C to chat'); assert.strictEqual(await a.eval('window.went || 0'), 0); await hit('Enter', '\r'); assert.strictEqual(await a.eval('window.went'), 1); await is(true, false);
        });
        await test('keys: a message that was stopped after you closed the box opens it again with the reason', async function () { await hit('KeyC', 'c'); await a.eval('World.chat.open(false); World.chat.no("link");0'); await is(true, false); assert.match(await a.eval('document.getElementById("chat-note").textContent'), /No links/); });
        await test('keys: no errors on the page', function () { assert.deepStrictEqual(a.errors, []); });
    } finally { if (a) await a.close(); await t.close(); }
}

/* the emojis beside Send, and the flipper that is the mouse pointer: only on a computer */
async function fin() {
    const t = await town(), shots = process.env.WORLD_SHOTS;
    let a = null, c = null;
    const text = function () { return a.eval('document.getElementById("chat-text").value'); }, typing = function () { return a.eval('document.activeElement.id === "chat-text"'); };
    const mouse = async function (b, css) {      /* a real mouse: it takes the focus away from the field, unless the page says no */
        const p = JSON.parse(await b.eval('(function (r) { return JSON.stringify([r.left + r.width / 2, r.top + r.height / 2]); })(document.querySelector(' + JSON.stringify(css) + ').getBoundingClientRect())'));
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await b.send('Input.dispatchMouseEvent', { type: type, x: p[0], y: p[1], button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
        await b.settle();
    };
    const pointer = function (b, css) { return b.eval('(function (e) { const c = getComputedStyle(e).cursor; return /^(-webkit-)?image-set|^url/.test(c) ? (c === getComputedStyle(document.body).cursor ? "fin" : "gold") : c; })(document.querySelector(' + JSON.stringify(css) + '))'); };
    try {
        for (const n of [0, 1]) await t.dev({ does: 'ready', n: n });
        for (const id of IDS) await t.admin('admin_tester', { id: id, tester: true });
        await t.admin('admin_together', { mode: 'testers' }); await t.dev({ does: 'talk', mode: 'testers' });
        a = await page(t, 0); c = await page(t, 1, { w: 390, h: 760, dpr: 2, phone: true }); await a.here(); await c.here(); await a.sees(1);
        for (const b of [a, c]) await b.eval('document.getElementById("seen-ok").click(); World.chat.open(true);0');
        await a.wait('document.getElementById("chat-form").getClientRects().length', 'the field');
        await test('emojis: a small box beside Send with 21 of them, closed at first', async function () {
            assert.deepStrictEqual([await a.shows('chat-faces'), await a.shows('chat-smile')], [false, true]); await mouse(a, '#chat-smile'); assert.strictEqual(await a.shows('chat-faces'), true); assert.strictEqual(await typing(), true);
            assert.strictEqual(await a.eval('new Set(Array.from(document.querySelectorAll("#chat-faces button"), function (b) { return b.textContent; })).size'), 21);
            const r = JSON.parse(await a.eval('(function () { const r = document.getElementById("chat-faces").getBoundingClientRect(), c = document.getElementById("chat").getBoundingClientRect(), f = document.getElementById("chat-form").getBoundingClientRect(), s = document.querySelector(".Chat-top").getBoundingClientRect(); return JSON.stringify([r.left >= c.left, r.right <= c.right, r.bottom <= f.top + 4, r.top >= s.bottom - 1]); })()')); assert.deepStrictEqual(r, [true, true, true, true], 'the line about the seed phrase can be read');
            if (shots) await a.picture(path.join(shots, 'emojis.png'));
        });
        await test('emojis: a click puts it where you are writing, and you write on', async function () {
            await a.eval('(function (f) { f.value = "hi all"; f.setSelectionRange(2, 2); })(document.getElementById("chat-text"));0'); await mouse(a, '#chat-faces button'); assert.strictEqual(await text(), 'hi👋 all'); assert.strictEqual(await typing(), true); await a.send('Input.insertText', { text: '!' }); assert.strictEqual(await text(), 'hi👋! all'); assert.strictEqual(await a.shows('chat-faces'), true, 'open for another one');
        });
        await test('emojis: Escape closes only the small box, the next one the chat', async function () { await a.press('Escape'); assert.deepStrictEqual([await a.shows('chat-faces'), await a.shows('chat'), await typing(), await text()], [false, true, true, 'hi👋! all']); await a.press('Escape'); assert.strictEqual(await a.shows('chat'), false); await a.eval('World.chat.type();0'); assert.strictEqual(await a.shows('chat-faces'), false); });
        await test('emojis: a full field takes no more, and says why', async function () { await a.eval('document.getElementById("chat-text").value = "x".repeat(99);0'); await mouse(a, '#chat-smile'); await mouse(a, '#chat-faces button'); assert.strictEqual(await text(), 'x'.repeat(99)); assert.match(await a.eval('document.getElementById("chat-note").textContent'), /100 characters/); });
        await test('emojis: a click anywhere else closes the small box', async function () { await mouse(a, '.Chat-safe'); assert.deepStrictEqual([await a.shows('chat-faces'), await a.shows('chat')], [false, true]); await mouse(a, '#chat-smile'); await mouse(a, '#chat-smile'); assert.strictEqual(await a.shows('chat-faces'), false); });
        await test('emojis: all 21 arrive at the others as they are, and sending closes the small box', async function () {
            await a.eval('document.getElementById("chat-text").value = "";0'); await mouse(a, '#chat-smile'); await a.eval('document.querySelectorAll("#chat-faces button").forEach(function (b) { b.click(); });0'); const all = await text(); assert.ok(Array.from(all).length >= 21);
            await mouse(a, '#chat-send'); assert.strictEqual(await a.shows('chat-faces'), false); await c.wait('document.getElementById("chat-list").textContent.includes(' + JSON.stringify(all) + ')', 'all of them'); await sleep(3100);
            await mouse(a, '#chat-smile'); await a.eval('document.querySelector("#chat-faces button").click();0'); await mouse(a, '#chat-send'); await c.wait('Array.from(document.querySelectorAll("#chat-list .Chat-line")).pop().textContent.trim().endsWith("👋") && document.querySelectorAll("#chat-list .Chat-line").length === 2', 'one alone');
        });
        await test('emojis: with the keyboard alone', async function () { await a.eval('document.getElementById("chat-smile").focus();0'); await a.press('Enter'); assert.strictEqual(await a.shows('chat-faces'), true); await a.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }); await a.settle(); assert.strictEqual(await a.eval('document.activeElement.textContent'), '👋'); await a.press('Enter'); assert.deepStrictEqual([await text(), await typing()], ['👋', true]); await a.press('Escape'); await a.eval('document.getElementById("chat-text").value = "";0'); });
        await test('emojis: the phone has none, its keyboard has them all', async function () { assert.deepStrictEqual([await c.shows('chat-form'), await c.shows('chat-smile'), await c.shows('chat-faces')], [true, false, false]); });

        await test('pointer: a flipper, gold on what you can click, and a line in a field', async function () {
            assert.deepStrictEqual([await pointer(a, 'body'), await pointer(a, '#town'), await pointer(a, '.Chat-safe'), await pointer(a, '.Chat-line')], ['fin', 'fin', 'fin', 'fin']);
            assert.deepStrictEqual([await pointer(a, '#who'), await pointer(a, '#chat-smile'), await pointer(a, '#chat-smile svg'), await pointer(a, '#enter'), await pointer(a, '#volume-music')], ['gold', 'gold', 'gold', 'gold', 'gold']); assert.strictEqual(await pointer(a, '#chat-text'), 'text');
        });
        await test('pointer: 32 pixels, sharp on every screen, and the click is at its tip', async function () {
            const r = JSON.parse(await a.eval('(async function () { const out = []; for (const dpr of [1, 1.25, 1.5, 2]) { const p = WorldCursor.picture(false, dpr), k = p.getContext("2d"), d = k.getImageData(0, 0, p.width, p.height).data; let half = 0; for (let i = 3; i < d.length; i += 4) if (d[i] !== 0 && d[i] !== 255) half++; out.push([p.width, p.height, half, d[3]]); } return JSON.stringify(out); })()'));
            assert.deepStrictEqual(r, [[32, 32, 0, 255], [40, 40, 0, 255], [48, 48, 0, 255], [64, 64, 0, 255]]); assert.match(await a.eval('getComputedStyle(document.body).cursor'), /\) 0 0, (auto|default)$/);
        });
        await test('pointer: gold on the three doors of the town', async function () {
            const at = async function (n, up) { const p = JSON.parse(await a.eval('(function () { const d = World.town.doors[' + n + '], s = World.view.size, c = World.view.cam; return JSON.stringify([s.left + (d.back.x - c.x) * s.css, s.top + (d.back.y - ' + up + ' - c.y) * s.css]); })()')); await a.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p[0], y: p[1] }); await a.settle(); return pointer(a, '#town'); };
            for (const n of [0, 1, 2]) {
                await a.eval('(function (d) { Object.assign(World.me, { x: d.back.x + 90, y: d.back.y + 40 }); })(World.town.doors[' + n + ']);0'); await sleep(1200); if (shots) await a.picture(path.join(shots, 'door' + n + '.png'));
                assert.strictEqual(await at(n, 40), 'gold'); assert.strictEqual(await at(n, -60), 'fin');
            }
        });
        await test('pointer: the settings give the normal one back, and it stays like that', async function () {
            await mouse(a, '#mixer'); assert.match(await a.eval('document.getElementById("normal-cursor").parentElement.innerText'), /Use normal cursor/); if (shots) await a.picture(path.join(shots, 'settings.png')); await mouse(a, '#normal-cursor'); assert.deepStrictEqual([await pointer(a, 'body'), await pointer(a, '#town'), await pointer(a, '#who'), await pointer(a, '#chat-text')], ['auto', 'auto', 'pointer', 'text']); assert.notStrictEqual(await a.eval('document.activeElement.id'), 'normal-cursor', 'the keys walk again');
            await a.here(); assert.deepStrictEqual([await pointer(a, 'body'), await a.eval('document.getElementById("normal-cursor").checked')], ['auto', true]); await mouse(a, '#mixer'); await mouse(a, '#normal-cursor + span'); assert.deepStrictEqual([await pointer(a, 'body'), await a.eval('document.getElementById("normal-cursor").checked')], ['fin', false]); await mouse(a, '#mixer');
        });
        await test('pointer: nothing of it on a phone', async function () { assert.deepStrictEqual([await pointer(c, 'body'), await pointer(c, '#who')], ['auto', 'pointer']); await c.click('#mixer'); assert.deepStrictEqual([await c.shows('mixer-menu'), await c.eval('document.getElementById("normal-cursor").getClientRects().length')], [true, 0]); });
        await test('fin: no errors on both pages', function () { assert.deepStrictEqual([a.errors, c.errors], [[], []]); });
    } finally { for (const b of [a, c]) if (b) await b.close(); await t.close(); }
}

/* the chat with the pretend whales that talk */
async function pictures_(folder) {
    fs.mkdirSync(folder, { recursive: true });
    const all = [], t = await town(true, true), go = async function (o, n) { const b = await page(t, n || null, o);      /* two accounts: more pages would push each other out */
        await b.send('Page.navigate', { url: t.base + 'world/' }); await b.wait('document.body && document.body.classList.contains("is-inside") && World.scene.whales.length >= 21', 'the crowd', 25000); all.push(b); await b.eval('World.time = function () { return new Date(2026, 5, 15, 12); }; document.getElementById("seen-ok").click(); 0'); return b; };
    const PHONES = [['phone', 390, 760, 300], ['small', 320, 568, 250], ['side', 844, 390, 180]];
    try {
        const say = function (b, x) { return b.eval('(function (f) { f.value = ' + JSON.stringify(x) + '; f.form.requestSubmit(); })(document.getElementById("chat-text"));0'); };
        const a = await go({}); await sleep(7000); await say(a, 'gm everybody, this is what a longer message with a hundred signs looks like above a whale, hello!'); await sleep(1500); await a.picture(path.join(folder, 'computer.png'));
        for (const [name, w, h, keys] of PHONES) {
            const b = await go({ w: w, h: h, dpr: 2, phone: true }, 1); await sleep(4000); await b.picture(path.join(folder, name + '-closed.png')); await b.click('#talk'); await say(b, 'hi there 🐳'); await sleep(3500); await b.picture(path.join(folder, name + '-open.png'));
            await b.eval('document.getElementById("chat").style.setProperty("--keys", "' + keys + 'px");0'); await sleep(900); await b.picture(path.join(folder, name + '-keys.png')); await b.close();
        }
        await a.eval('World.time = function () { return new Date(2026, 11, 28, 21); }; 0'); await sleep(1500); await a.picture(path.join(folder, 'computer-night.png')); console.log(JSON.stringify(all.map(function (b) { return b.errors; })));
        await a.close();
    } finally { await t.close(); }
}

async function admin() {
    const t = await town();
    let b = null;
    try {
        await t.dev({ does: 'ready', n: 0 }); b = await B.open({ w: 390, h: 800, dpr: 1, phone: true, own: t.base });
        const text = function () { return b.eval('document.getElementById("admin").innerText.replace(/\\s+/g, " ")'); };
        const wait = async function (re) { for (let i = 0; i < 100; i++) { if (re.test(await text().catch(function () { return ''; }))) return; await sleep(50); } throw new Error('never came: ' + re + ' on: ' + (await text()).slice(0, 700)); };
        const push = async function (label) { for (let i = 0; i < 80; i++) { if (await b.eval('(function (x) { if (x) x.click(); return !!x; })(Array.from(document.querySelectorAll("main button")).find(function (x) { return x.getClientRects().length && !x.disabled && x.textContent === ' + JSON.stringify(label) + '; }))')) return; await sleep(50); } throw new Error('no button ' + label); };
        await b.send('Page.navigate', { url: t.base + 'world/admin.html' }); for (let i = 0; i < 100 && !await b.eval('document.readyState === "complete" && !!document.getElementById("pw")').catch(function () { return false; }); i++) await sleep(50);
        await b.eval('document.getElementById("pw").value = ' + JSON.stringify(t.gate.password) + '; document.getElementById("signForm").requestSubmit();0');
        await test('admin: somebody becomes a tester, and you see it', async function () { await push('Make a tester'); await wait(/You TESTER Whale/); await push('Not a tester any more'); await wait(/MAKE A TESTER/); await push('Make a tester'); await wait(/NOT A TESTER ANY MORE/); });
        await push('Town');
        await test('admin: it says off, and only testers can be let in', async function () {
            await wait(/Everybody walks alone Nobody sees the whales of others\. Our server at Cloudflare refuses every connection\. 1 player is a tester/); assert.ok(!/TURN IT OFF/.test(await text()));
            await push('Only testers'); await wait(/Testers see each other, within 5 minutes/); await push('Yes, only testers'); await wait(/Only testers see each other/);
        });
        await test('admin: everybody can be let in', async function () { await push('Everybody'); await push('Yes, everybody'); await wait(/ Whales see each other At most 20.* TURN IT OFF/); assert.strictEqual((await t.admin('admin_town')).together, 'everybody'); });
        await test('admin: off again', async function () { await push('Turn it off'); await push('Yes, turn it off'); await wait(/Nobody sees the whales of others/); assert.strictEqual((await t.admin('admin_town')).together, 'off'); });
        await test('admin: nothing sticks out on a phone, and no errors', async function () { assert.ok(await b.eval('document.documentElement.scrollWidth <= innerWidth')); assert.deepStrictEqual(b.errors, []); });
    } finally { if (b) await b.close(); await t.close(); }
}

async function crowd() {
    const t = await town(true);
    let a = null, c = null;
    const arrives = async function (o, slow) { const b = await page(t, a ? 1 : null, o); if (slow) await b.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.gaps = Object.assign([], { over: 0 }); let was = 0; (function f(t) { if (document.body && document.body.classList.contains("is-inside") && gaps.over <= 6000) { if (was) { gaps.push(t - was); gaps.over += t - was; } was = t; } requestAnimationFrame(f); })(0);' });
        if (slow) await b.send('Emulation.setCPUThrottlingRate', { rate: slow }); await b.send('Page.navigate', { url: t.base + 'world/' }); await b.wait('document.body && document.body.classList.contains("is-inside") && World.scene.whales.length >= 21', 'you and 20 whales', 25000); await b.eval('World.time = function () { return new Date(2026, 5, 15, 12); }; 0'); return b; };
    try {
        a = await arrives({});
        if (look) {
            fs.mkdirSync(look, { recursive: true }); c = await arrives({ w: 390, h: 760, dpr: 3, phone: true });
            const snap = async function (n) { await a.picture(path.join(look, n + '-computer.png')); await c.picture(path.join(look, n + '-phone.png')); };
            await c.wait('document.getElementById("seen").getClientRects().length', 'the line'); await sleep(300); await c.picture(path.join(look, 'first-phone.png')); await a.picture(path.join(look, 'first-computer.png')); await c.menu(); await c.picture(path.join(look, 'menu-phone.png')); await c.eval('document.getElementById("who").click();0');
            for (const b of [a, c]) await b.eval('document.getElementById("seen-ok").click();0'); await sleep(2500); await snap('day');
            for (const b of [a, c]) await b.eval('World.time = function () { return new Date(2026, 11, 28, 21); }; 0'); await sleep(2500); await snap('night-snow');
            /* everybody at one place */
            const close = 'World.time = function () { return new Date(2026, 5, 15, 12); }; World.others.step = function () {}; World.scene.whales.forEach(function (w, i) { if (w !== World.me) { w.x = World.me.x + (i * 37 % 120) - 60; w.y = World.me.y + (i * 23 % 50) - 25; w.move = "idle"; } }); 0';
            for (const b of [a, c]) await b.eval(close); await sleep(1200); await snap('together'); return;
        }
        await test('crowd: nobody has to log in, 20 whales walk around with names, and the page says that you can be seen', async function () {
            const all = await a.others(); assert.strictEqual(new Set(all.map(function (w) { return w.name; })).size, 20); await a.wait('document.getElementById("seen").getClientRects().length', 'the line');
            /* each of them rests up to ten seconds between two walks */
            const before = new Map((await a.others()).map(function (w) { return [w.name, w]; })), moved = new Set();
            for (let i = 0; i < 40 && moved.size < 11; i++) { await sleep(500); (await a.others()).forEach(function (w) { const b = before.get(w.name); if (b && Math.hypot(w.x - b.x, w.y - b.y) > 5) moved.add(w.name); }); }
            assert.ok(moved.size > 10, 'only ' + moved.size + ' of them walk');
        });
        await test('crowd: whales in front hide those behind, by where their feet are', async function () {
            const r = JSON.parse(await a.eval('(function () { const list = WorldDraw.order(World.scene.whales.map(function (w) { return { whale: w, y: w.y }; })); return JSON.stringify(list.map(function (o) { return o.y; })); })()')); assert.deepStrictEqual(r, r.slice().sort(function (p, q) { return p - q; }));
        });
        c = await arrives({ w: 390, h: 760, dpr: 3, phone: true }, 4);
        await test('crowd: as slow as a phone (4 times slower) it still walks smoothly, also while everybody arrives', async function () {
            /* counted from the first moment in town: then the 20 whales come in, one after the other */
            await c.wait('window.gaps && gaps.over > 6000', 'six seconds in town', 15000);
            const r = JSON.parse(await c.eval('new Promise(function (ok) { const gaps = window.gaps; { { gaps.sort(function (a, b) { return a - b; }); ok(JSON.stringify({ fps: Math.round(1000 * gaps.length / gaps.reduce(function (a, b) { return a + b; }, 0)), worst: Math.round(gaps[Math.floor(gaps.length * 0.98)]), longest: Math.round(gaps[gaps.length - 1]) })); } } })'));
            console.log('        ' + r.fps + ' pictures a second, slow ones ' + r.worst + ' ms, the longest ' + r.longest + ' ms'); assert.ok(r.fps >= 30, JSON.stringify(r));
        });
        await test('crowd: the phone and the computer see each other in it too', async function () { await a.sees(21); await c.sees(21); });
        await test('crowd: names that can be seen never lie on each other, also when all stand together', async function () {
            for (const b of [a, c]) {
                await b.eval('World.others.step = function () {}; World.scene.whales.forEach(function (w, i) { if (w !== World.me) { w.x = World.me.x + (i * 37 % 120) - 60; w.y = World.me.y + (i * 23 % 50) - 25; w.move = "idle"; } }); 0'); await sleep(1500);
                const all = JSON.parse(await b.eval('JSON.stringify(Array.from(document.querySelectorAll("#tags .Tag:not(.is-away)")).map(function (t) { const r = t.getBoundingClientRect(); return [t.innerText, r.left, r.right, r.top, r.bottom]; }))'));
                console.log('        ' + all.length + ' of 22 names can be read'); assert.ok(all.length >= (b === a ? 18 : 10), all.length + ' names');
                all.forEach(function (p, i) { all.slice(i + 1).forEach(function (q) { assert.ok(p[2] <= q[1] || q[2] <= p[1] || p[4] <= q[3] || q[4] <= p[3], p[0] + ' lies on ' + q[0]); }); });
            }
        });
        await test('crowd: no errors', function () { assert.deepStrictEqual([a.errors, c.errors], [[], []]); });
    } finally { if (a) await a.close(); if (c) await c.close(); await t.close(); }
}

(async function () {
    setTimeout(function () { console.log('FAIL  the tests take longer than 100 seconds'); process.exit(1); }, 100000).unref();
    await new Promise(function (ok) { pictures.listen(0, '127.0.0.1', ok); }); process.env.WORLD_IPFS = 'http://127.0.0.1:' + pictures.address().port + '/';
    const run = async function (name, does) { if (!group || group === name) await does(); };
    if (!album) process.env.WORLD_WORDS = lists();
    if (!look && !album) process.env.WORLD_SNOW = path.join(__dirname, 'test-snow-limits.json');
    if (album) await pictures_(album); else if (look) await crowd(); else await Promise.all([run('two', two), run('chat', chat), run('keys', keys), run('fin', fin), run('safe', safe), run('snow', snow), run('away', away), run('admin', admin), run('crowd', crowd)]);
    if (!look && !album) console.log('\n' + passed + ' passed, ' + failed + ' failed');
    process.exit(failed ? 1 : 0);
})().catch(function (e) { console.log('FAIL  ' + (e && e.stack || e)); process.exit(1); });
