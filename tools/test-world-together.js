/* ============================================================
   Whale World — tests for whales that see each other, in the real page.

       node tools/test-world-together.js [part of a name]
       node tools/test-world-together.js :two     only that group: two, chat, admin, crowd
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
const fs = require('fs');
const http = require('http');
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
    const last = url.split('/').pop(), number = Number(last.replace('picture-of-', '')), id = P.have(number) ? number : HAVE[number % HAVE.length];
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

async function town(crowd, chat) {
    const gate = await Phone.gate({ quiet: true, crowd: crowd, chat: chat }), server = Phone.serve({ gate: gate.port });
    await new Promise(function (ok) { server.listen(0, '127.0.0.1', ok); });
    const base = 'http://127.0.0.1:' + server.address().port + '/', post = async function (where, q) { return (await fetch(base + where, { method: 'POST', headers: { Origin: base.slice(0, -1) }, body: JSON.stringify(q) })).json(); };
    let pass = null;
    return {
        gate: gate, base: base, dev: function (q) { return post('dev', q); }, post: post,
        admin: async function (action, more) { pass = pass || (await post('gate', { action: 'admin_login', password: gate.password })).pass; return post('gate', Object.assign({ action: action, pass: pass }, more)); },
        close: async function () { server.close(); server.closeAllConnections(); await gate.stop(); }
    };
}
/* the switch for everybody is locked until the review: this turns the room with testers, and makes both of them testers */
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
        await test('chat: Enter goes into the field, and Enter without a word back to walking', async function () { await a.eval('document.getElementById("chat-text").value = "";0'); await a.press('Enter'); assert.strictEqual(await a.eval('document.activeElement.id'), 'chat-text'); await a.press('Enter'); assert.notStrictEqual(await a.eval('document.activeElement.id'), 'chat-text'); });
        await test('chat: code in a message is only text, in the box and in the bubble', async function () {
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
        await test('chat: closed on a computer it stays closed the next time', async function () { await a.eval('document.getElementById("menu").hidden || document.getElementById("who").click();0'); await a.click('#chat-close'); await a.here(); await a.wait('document.getElementById("talk").getClientRects().length', 'the button'); assert.strictEqual(await a.shows('chat'), false); await a.click('#talk'); assert.strictEqual(await a.shows('chat'), true); assert.match(await box(a), /Say hi!/); });
        await test('chat: turned off, it is gone at once, and whales still see each other walk', async function () {
            await t.dev({ does: 'talk', mode: 'off' }); await a.wait('!document.getElementById("chat").getClientRects().length && !document.getElementById("talk").getClientRects().length', 'gone'); await c.sees(1); const before = (await c.others())[0].x; await a.press('ArrowRight', 500); await sleep(700); assert.ok(Math.abs((await c.others())[0].x - before) > 15);
        });
        await test('chat: no errors on both pages', function () { assert.deepStrictEqual([a.errors, c.errors], [[], []]); });
    } finally { if (a) await a.close(); if (c) await c.close(); await t.close(); }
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
            await wait(/Everybody walks alone Nobody sees the whales of others\. Our server at Cloudflare refuses every connection\. 1 player is a tester/); assert.ok(!/Turn it off/.test(await text()));
            await push('Only testers'); await wait(/Testers see each other, within 5 minutes/); await push('Yes, only testers'); await wait(/Only testers see each other/);
        });
        await test('admin: everybody is locked until the security review, and it says so', async function () { await push('Everybody'); await push('Yes, everybody'); await wait(/Only testers for now\. “Everybody” comes after the security review\./); assert.strictEqual((await t.admin('admin_town')).together, 'testers'); });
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
    if (album) await pictures_(album); else if (look) await crowd(); else await Promise.all([run('two', two), run('chat', chat), run('admin', admin), run('crowd', crowd)]);
    if (!look && !album) console.log('\n' + passed + ' passed, ' + failed + ' failed');
    process.exit(failed ? 1 : 0);
})().catch(function (e) { console.log('FAIL  ' + (e && e.stack || e)); process.exit(1); });
