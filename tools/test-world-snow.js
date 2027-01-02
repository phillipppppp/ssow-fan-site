// Tests for the snowballs on the page (world/snow.js): picking up, throwing, what the room says, phones.
//   node tools/test-world-snow.js [part of a name]
'use strict';

const assert = require('assert');
const B = require('./world-browser.js');
const Map_ = require('../world/map.js');

const only = process.argv[2], sleep = B.sleep;
let passed = 0, failed = 0;
async function test(name, run) {
    if (only && !name.includes(only)) return;
    try { await run(); passed++; console.log('ok    ' + name); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e && e.message || e).split('\n').slice(0, 6).join('\n        ')); }
}
/* a white spot with free, white ground around it, and one that is shovelled */
const fine = function (x, y) { return [[0, 0], [30, 0], [-30, 0], [0, 10]].every(function (d) { return Map_.snowy(x + d[0], y + d[1]) && Map_.free(x + d[0], y + d[1]); }); };
const WHITE = { x: 480, y: 640 }; while (!fine(WHITE.x, WHITE.y)) WHITE.x += 4;
const S = Map_.start;

(async function () {
    await B.serve();
    const state = async function (b) { return JSON.parse(await b.eval('JSON.stringify(Object.assign(World.snowballs.state(), { slot: document.querySelector(".Slot").getAttribute("aria-label"), hand: World.items.chosen(), note: document.getElementById("snow-note").hidden ? "" : document.getElementById("snow-note").textContent, way: World.me.way, x: World.me.x, y: World.me.y }))')); };
    /* first: before the room has said that there are snowballs */
    const ready = async function (b, first) { await b.eval('new Promise(function (ok) { (function look() { if (World.snowballs) ok(); else setTimeout(look, 20); })(); })'); if (!first) await b.eval('World.snowballs.may(true, 0, false); 0'); await b.when(12, 0, [2026, 11, 20]); await b.put(WHITE.x, WHITE.y); };
    /* where a spot of the town is on the screen */
    const at = async function (b, x, y) { return JSON.parse(await b.eval('(function () { const s = World.view.size, c = World.view.cam; return JSON.stringify([s.left + (' + x + ' - c.x) * s.css, s.top + (' + y + ' - c.y) * s.css]); })()')); };
    const click = async function (b, x, y) { const p = await at(b, x, y); for (const type of ['mousePressed', 'mouseReleased']) await b.send('Input.dispatchMouseEvent', { type: type, x: p[0], y: p[1], button: 'left', clickCount: 1 }); await b.settle(); };
    const tap = async function (b, x, y) { const p = await at(b, x, y); await b.touch('touchStart', p[0], p[1]); await sleep(40); await b.touch('touchEnd'); await b.settle(); };
    const have = function (b, n) { return b.eval('World.snowballs.may(true, ' + n + ', false); if (World.items.chosen() !== 0) World.items.choose(0); 0'); };
    /* pretend there is a line, and write down what goes out */
    const line = function (b) { return b.eval('window.sent = []; World.others.line = function () { return true; }; World.others.scoop = function (y) { sent.push(["scoop", y]); return true; }; World.others.toss = function (x, y) { sent.push(["toss", Math.round(x), Math.round(y)]); return true; }; 0'); };

    const b = await B.open({ w: 1280, h: 720 });
    try {
        await b.go(null, true); await ready(b, true);
        await test('off: without a word of the room there are no snowballs, also without a line; after its yes they stay when the line breaks, until you leave', async function () {
            const nothing = async function (why) { await b.press('KeyE', 150); await b.settle(); const s = await state(b); assert.deepStrictEqual([s.balls, s.picks, s.held, s.note], [0, false, null, ''], why); assert.deepStrictEqual(JSON.parse(await b.eval('JSON.stringify([World.others.line(), World.snowballs.setting(), document.getElementById("scoop").hidden, Array.from(document.querySelectorAll(".Keys > div")).some(function (e) { return !e.hidden && /snow/i.test(e.textContent); })])')), [false, null, true, false], why); };
            await nothing('alone'); await b.eval('World.snowballs.may(false, 0, false); 0'); await nothing('the room said no');
            await b.eval('World.snowballs.may(true, 0, false); 0'); await b.press('KeyE', 150); assert.strictEqual((await state(b)).balls, 5); assert.strictEqual(await b.eval('document.getElementById("scoop").hidden || !Array.from(document.querySelectorAll(".Keys > div")).some(function (e) { return !e.hidden && /snow/i.test(e.textContent); })'), false);
            await b.eval('World.snowballs.leave(); 0'); await nothing('after leaving'); await b.eval('World.snowballs.may(true, 0, false); 0'); await sleep(700);
        });
        await test('laptop: E picks up 5, holding goes on, letting go ends it, and the balls are in your hand', async function () {
            await b.down('KeyE'); await sleep(250); let s = await state(b); assert.strictEqual(s.balls, 5); assert.strictEqual(s.slot, 'Slot 1: 5 snowballs'); assert.strictEqual(s.hand, 0); assert.strictEqual(s.picks, true);
            await sleep(1300); await b.up('KeyE'); await b.settle(); s = await state(b); assert.ok(s.balls >= 10 && s.balls <= 20 && s.balls % 5 === 0, 'balls: ' + s.balls); assert.strictEqual(s.picks, false); assert.strictEqual(s.note, 'Click where you want to throw.');
            const n = s.balls; await sleep(800); assert.strictEqual((await state(b)).balls, n);
        });
        await test('laptop: a click throws one there, the whale turns, the ball flies and bursts, and the next one takes a moment', async function () {
            await have(b, 10); await click(b, WHITE.x - 90, WHITE.y); let s = await state(b); assert.strictEqual(s.balls, 9); assert.strictEqual(s.way, 'left'); assert.strictEqual(s.flying, 1);
            { const p = await at(b, WHITE.x + 90, WHITE.y), q = await b.eval('(function () { const n = World.snowballs.state().balls, e = function (t) { return new PointerEvent("pointerdown", { clientX: ' + p[0] + ', clientY: ' + p[1] + ', bubbles: true, pointerType: "mouse", button: 0 }); }; document.getElementById("town").dispatchEvent(e()); document.getElementById("town").dispatchEvent(e()); return n - World.snowballs.state().balls; })()'); assert.ok(q <= 1, 'two at the same moment'); }
            await have(b, 9);
            await b.eval('new Promise(function (ok) { (function look() { const s = World.snowballs.state(); if (!s.flying && s.puffs) ok(); else setTimeout(look, 5); })(); })'); await sleep(900); assert.strictEqual((await state(b)).puffs, 0);
            await click(b, WHITE.x + 90, WHITE.y); s = await state(b); assert.strictEqual(s.balls, 8); assert.strictEqual(s.way, 'right');
        });
        await test('laptop: nothing is thrown with an empty hand, while typing, or by the click that closes a menu', async function () {
            await sleep(1100); await have(b, 10); await b.press('Digit1', 20).catch(function () {}); await b.eval('if (World.items.chosen() !== null) World.items.choose(0); 0'); await click(b, WHITE.x + 60, WHITE.y); assert.strictEqual((await state(b)).balls, 10);
            await b.eval('World.items.choose(0); 0'); await b.click('#mixer'); await click(b, WHITE.x + 60, WHITE.y + 20); assert.strictEqual((await state(b)).balls, 10, 'the menu was open'); await click(b, WHITE.x + 60, WHITE.y + 20); assert.strictEqual((await state(b)).balls, 9);
        });
        await test('laptop: who taps E very fast gets no more than by holding, and never so many messages that the room closes the line', async function () {
            await b.put(WHITE.x, WHITE.y); await sleep(700); await have(b, 0); await line(b); const from = Date.now();
            for (let i = 0; i < 16; i++) { await b.press('KeyE', 60); await sleep(50); } await b.settle(); const took = Date.now() - from, sent = JSON.parse(await b.eval('JSON.stringify(sent)')), on = sent.filter(function (m) { return m[1] === true; }).length;
            assert.ok(on >= 2 && on <= took / 600 + 1 && sent.length === on * 2, sent.length + ' messages in ' + took + ' ms'); const n = (await state(b)).balls; assert.ok(n >= on * 5 && n <= 5 * (took / 600 + 1), n + ' balls, ' + on + ' starts in ' + took + ' ms');      /* on a busy computer one tap can last long enough for two handfuls */
        });
        await test('laptop: a page with the sounds from before still throws, only without a sound', async function () {
            await sleep(1100); await have(b, 10); await line(b); await b.eval('window.at = World.sound.at; delete World.sound.at; 0'); await click(b, WHITE.x + 60, WHITE.y); await sleep(900);
            assert.strictEqual(JSON.parse(await b.eval('JSON.stringify(sent)')).filter(function (m) { return m[0] === 'toss'; }).length, 1); assert.strictEqual((await state(b)).balls, 9); await b.eval('World.sound.at = window.at; 0'); assert.deepStrictEqual(b.errors, []); await sleep(300);
        });
        await test('laptop: no snow on the shovelled floor, none while walking, 99 is the most, and no balls means no throw', async function () {
            await have(b, 0); await b.put(S.x, S.y); await b.press('KeyE', 200); let s = await state(b); assert.strictEqual(s.balls, 0); assert.match(s.note, /No snow here/);
            await b.put(WHITE.x, WHITE.y); await b.down('ArrowRight'); await sleep(100); await b.down('KeyE'); await sleep(100); assert.strictEqual((await state(b)).balls, 0); await b.up('KeyE'); await b.up('ArrowRight'); await b.settle(); await b.put(WHITE.x, WHITE.y);
            /* the next handful comes only a moment after the one before */
            await sleep(700); await have(b, 97); await b.press('KeyE', 200); s = await state(b); assert.strictEqual(s.balls, 99); assert.match(s.note, /99 is the most/);
            await have(b, 0); await sleep(900); await click(b, WHITE.x + 60, WHITE.y); s = await state(b); assert.strictEqual(s.flying, 0); assert.match(s.note, /Hold E/);
        });
        await test('laptop: in summer there is nothing to pick up', async function () {
            await b.when(12, 0); await b.settle(); await have(b, 0); await b.press('KeyE', 200); assert.strictEqual((await state(b)).balls, 0); await b.when(12, 0, [2026, 11, 20]); await b.settle();
        });
        await test('the room: with a line you may only play when it says so, its number counts, and it can stop you', async function () {
            await b.eval('World.snowballs.leave(); 0'); await line(b); await b.put(WHITE.x, WHITE.y); await b.press('KeyE', 150); assert.strictEqual((await state(b)).balls, 0); assert.strictEqual(await b.eval('JSON.stringify(sent)'), '[]');
            await b.eval('World.snowballs.may(true, 7, false); 0'); assert.strictEqual((await state(b)).balls, 7); await b.down('KeyE'); await sleep(150); await b.eval('World.snowballs.may(true, 12, true); 0'); assert.strictEqual((await state(b)).picks, true);
            await b.eval('World.snowballs.may(true, 7, false); 0'); await sleep(700); let s = await state(b); assert.strictEqual(s.picks, false); assert.strictEqual(s.balls, 7); await b.up('KeyE');
            await b.eval('if (World.items.chosen() !== 0) World.items.choose(0); 0'); await click(b, WHITE.x + 270, WHITE.y); s = JSON.parse(await b.eval('JSON.stringify(sent)')); assert.deepStrictEqual(s[0], ['scoop', true]); assert.strictEqual(s.at(-1)[0], 'toss'); assert.ok(Math.abs(s.at(-1)[1] - WHITE.x - 220) <= 1, 'only as far as anybody can throw: ' + s.at(-1));
            await b.eval('World.snowballs.may(false, 0, false); 0'); assert.strictEqual((await state(b)).slot, 'Slot 1: empty');
        });
        await test('the others: you see their ball fly, but not of somebody you muted', async function () {
            await sleep(600); await b.eval('World.other = { x: ' + (WHITE.x - 60) + ', y: ' + WHITE.y + ', up: 0, tag: { name: "Coco" } }; World.snowballs.threw(World.other, ' + WHITE.x + ', ' + WHITE.y + '); 0'); assert.strictEqual((await state(b)).flying, 1); await sleep(900);
            await b.eval('World.chat.may("write"); World.chat.open(true); World.chat.said({ number: "a1", name: "Coco", badge: false, text: "hi", mine: false }); document.querySelector("button.Chat-name").click(); Array.from(document.querySelectorAll("#chat button")).find(function (e) { return e.textContent === "Mute Coco"; }).click(); World.chat.open(false); 0');
            assert.strictEqual(await b.eval('World.chat.mutes("Coco")'), true); await b.eval('World.snowballs.threw(World.other, ' + WHITE.x + ', ' + WHITE.y + '); 0'); assert.strictEqual((await state(b)).flying, 0, 'a muted one');
        });
        await test('a hidden tab: balls and hits of the others don’t pile up there, and none comes late when you are back', async function () {
            await b.eval('Object.defineProperty(document, "hidden", { configurable: true, get: function () { return true; } }); World.far = { x: ' + (WHITE.x - 60) + ', y: ' + WHITE.y + ', up: 0, tag: { name: "Luna" } }; for (let i = 0; i < 50; i++) { World.snowballs.threw(World.far, ' + WHITE.x + ', ' + WHITE.y + '); World.snowballs.struck(World.me, 0, ' + WHITE.x + ', ' + WHITE.y + ', null); } 0');
            let s = await state(b); assert.deepStrictEqual([s.flying, s.puffs, s.hits.length], [0, 0, 0]); await b.eval('delete document.hidden; 0'); await b.settle(); s = await state(b); assert.deepStrictEqual([s.flying, s.puffs, s.hits.length], [0, 0, 0]);
            await b.eval('World.snowballs.threw(World.far, ' + WHITE.x + ', ' + WHITE.y + '); 0'); assert.strictEqual((await state(b)).flying, 1); await sleep(900);
        });
        await test('hits: the word pops up over the name and is gone in under a second, the whale shakes, and it waits for the ball that is still in the air', async function () {
            await b.eval('World.other = Object.assign({}, World.me, { x: ' + (WHITE.x + 60) + ', y: ' + WHITE.y + ', tag: { name: "Luna" }, says: null }); World.scene.whales.push(World.other); World.me.tag = { name: "Me" }; 0'); await b.settle();
            await b.eval('World.snowballs.threw(World.me, ' + (WHITE.x + 60) + ', ' + (WHITE.y - 30) + '); World.snowballs.struck(World.other, 0, ' + (WHITE.x + 60) + ', ' + (WHITE.y - 30) + ', World.me); 0'); assert.deepStrictEqual((await state(b)).hits, [], 'the ball is still flying');
            const r = JSON.parse(await b.eval('new Promise(function (ok) { const at = performance.now(), seen = []; let from = 0; (function look() { const s = World.snowballs.state(), t = performance.now(); if (s.hits.length) { from = from || t; seen.push(s.hits[0]); } else if (from || t - at > 3000) { ok(JSON.stringify({ shook: World.other.shook > 0, word: seen[0], ms: t - from })); return; } setTimeout(look, 5); })(); })')); assert.strictEqual(r.word, 'HIT!'); assert.strictEqual(r.shook, true); assert.ok(r.ms > 700 && r.ms < 1000, 'so long: ' + r.ms);
        });
        await test('hits: the word is never on a name or a bubble, in all three views', async function () {
            for (const v of ['far', 'normal', 'close']) for (const says of [false, true]) {
                await b.view(v); await b.eval('World.other.says = ' + (says ? '{ text: "What a nice snowy day this is", until: performance.now() + 5000 }' : 'null') + '; 0'); await sleep(120);
                const r = JSON.parse(await b.eval('new Promise(function (ok) { const c = document.getElementById("town").getContext("2d"), real = CanvasRenderingContext2D.prototype.drawImage; CanvasRenderingContext2D.prototype.drawImage = function (p, x, y) { if (p === WorldSnow.word(4)) { CanvasRenderingContext2D.prototype.drawImage = real; const s = World.view.size; ok(JSON.stringify({ word: [s.left + x * s.css, s.top + y * s.css, s.left + (x + p.width) * s.css, s.top + (y + p.height) * s.css], tags: Array.from(document.querySelectorAll("#tags .Tag, #tags .Bubble")).filter(function (e) { return e.offsetWidth; }).map(function (e) { const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom, e.textContent]; }) })); } return real.apply(this, arguments); }; World.snowballs.struck(World.other, 4, World.other.x, World.other.y - 30, null); })'));
                const his = r.tags.filter(function (q) { return q[4] === 'Luna' || q[4].startsWith('What'); }); assert.strictEqual(his.length, says ? 2 : 1); his.forEach(function (q) { assert.ok(r.word[3] <= q[1] + 0.5 || r.word[0] >= q[2] || r.word[2] <= q[0], v + ' ' + JSON.stringify([r.word, q])); }); await sleep(950);
            }
            await b.view('normal'); await b.eval('World.other.says = null; 0');
        });
        await test('hits: a word has no black and no white edge, only a darker shade of its own colour', async function () {
            const r = JSON.parse(await b.eval('JSON.stringify(WorldSnow.WORDS.map(function (w, n) { const p = WorldSnow.word(n), d = p.getContext("2d").getImageData(0, 0, p.width, p.height).data, all = new Set(); for (let i = 0; i < d.length; i += 4) if (d[i + 3]) all.add([d[i], d[i + 1], d[i + 2]].join()); return [w[0], Array.from(all)]; }))'));
            assert.deepStrictEqual(r.map(function (w) { return w[0]; }), ['HIT!', 'SPLAT!', 'BONK!', 'POOF!', 'WHALE SHOT!']); r.forEach(function (w) { assert.strictEqual(w[1].length, 3); w[1].forEach(function (c) { const p = c.split(',').map(Number); assert.ok(Math.max.apply(null, p) > 90 && Math.min.apply(null, p) < 225, w[0] + ' ' + c); }); });
        });
        await test('hits: nothing to see from somebody you muted, and with less motion no shake and a word that stays in its place', async function () {
            await b.eval('World.snowballs.struck(World.me, 1, World.me.x, World.me.y - 30, { tag: { name: "Coco" } }); 0'); assert.deepStrictEqual((await state(b)).hits, []);
            await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); await b.settle(); await b.eval('World.me.shook = 0; World.snowballs.struck(World.me, 1, World.me.x, World.me.y - 30, null); 0'); const ys = JSON.parse(await b.eval('new Promise(function (ok) { const real = CanvasRenderingContext2D.prototype.drawImage, ys = []; CanvasRenderingContext2D.prototype.drawImage = function (p, x, y) { if (p === WorldSnow.word(1)) ys.push(y); return real.apply(this, arguments); }; setTimeout(function () { CanvasRenderingContext2D.prototype.drawImage = real; ok(JSON.stringify(ys)); }, 700); })'));
            assert.strictEqual(await b.eval('World.me.shook'), 0); assert.ok(ys.length > 5); assert.strictEqual(new Set(ys).size, 1); await b.send('Emulation.setEmulatedMedia', { features: [] }); await b.settle(); await b.eval('World.scene.whales.splice(World.scene.whales.indexOf(World.other), 1); 0');
        });
        await test('the setting: off means no throw and a friendly line, on again means a while without a throw, as long as the room says, the room is told, and the browser remembers', async function () {
            await b.eval('sent.length = 0; World.others.hits = function (y) { sent.push(["hits", y]); World.snowballs.may(true, 20, false, 7, y); return true; }; World.snowballs.may(true, 20, false, 0, true); if (World.items.chosen() !== 0) World.items.choose(0); 0'); await b.click('#who'); assert.match(await b.eval('document.getElementById("menu").innerText'), /Snowballs can hit me/); assert.strictEqual(await b.eval('document.getElementById("snow-hits").checked'), true);
            await b.click('#snow-hits'); let s = await state(b); assert.strictEqual(s.open, false); assert.match(s.note, /^Snowballs can’t hit you right now, so you can’t throw any either\./); assert.strictEqual(await b.eval('localStorage.getItem("ssow-world:snow-hits")'), 'no'); await b.click('#who');
            await b.eval('document.getElementById("snow-note").hidden = true; 0'); await click(b, WHITE.x + 60, WHITE.y); s = await state(b); assert.strictEqual(s.balls, 20); assert.match(s.note, /can’t throw any either/);
            await b.click('#who'); await b.click('#snow-hits'); await b.click('#who'); await click(b, WHITE.x + 60, WHITE.y); s = await state(b); assert.strictEqual(s.balls, 20); assert.match(s.note, /^You can throw in (7|6|5) seconds\.$/); assert.deepStrictEqual(JSON.parse(await b.eval('JSON.stringify(sent)')), [['hits', false], ['hits', true]]);
            await b.eval('World.others.hits = function (y) { sent.push(["hits", y]); return true; }; World.snowballs.may(true, 20, false, 0, false); 0'); assert.deepStrictEqual(JSON.parse(await b.eval('JSON.stringify(sent.at(-1))')), ['hits', true], 'the room had something else in mind'); await click(b, WHITE.x + 60, WHITE.y); assert.strictEqual((await state(b)).balls, 19, 'the room says you may');
        });
        await test('pace: so many quick throws, then slow ones; “Brr” comes once and only for a moment, without a number; rest brings the quick ones back', async function () {
            /* the numbers come from the room: made-up ones */
            await b.eval('World.snowballs.may(true, 99, false, 0, true, [4, 200, 450, 300]); if (World.items.chosen() !== 0) World.items.choose(0); window.flew = []; window.notes = []; window.clicks = function (ms) { const c = document.getElementById("town"), from = performance.now(); let have = World.snowballs.state().balls, was = ""; flew.length = notes.length = 0; return new Promise(function (ok) { (function one() { const now = World.scene.now, e = document.getElementById("snow-note"), text = e.hidden ? "" : e.textContent; c.dispatchEvent(new PointerEvent("pointerdown", { clientX: innerWidth / 2 + 90, clientY: innerHeight / 2, bubbles: true, pointerType: "mouse", button: 0 })); const n = World.snowballs.state().balls; if (n < have) flew.push(now); have = n; if (text !== was) notes.push([text, now]); was = text; if (performance.now() - from < ms) requestAnimationFrame(one); else ok(); })(); }); }; 0'); await sleep(900);
            await b.eval('clicks(4200)'); let r = JSON.parse(await b.eval('JSON.stringify({ flew: flew, notes: notes })')); const gaps = r.flew.slice(1).map(function (t, i) { return t - r.flew[i]; });
            assert.ok(gaps.slice(0, 3).every(function (g) { return g >= 199 && g < 400; }) && gaps.slice(3).every(function (g) { return g >= 449; }), gaps.join()); assert.ok(gaps.length >= 7, gaps.join());
            const brr = r.notes.filter(function (n) { return n[0]; }); assert.deepStrictEqual(brr.map(function (n) { return n[0]; }), ['Brr, cold flippers!']); const end = r.notes.find(function (n) { return !n[0] && n[1] > brr[0][1]; }); assert.ok(end && end[1] - brr[0][1] < 1700 && end[1] - brr[0][1] > 900, JSON.stringify(r.notes));
            await sleep(1800); await b.eval('clicks(900)'); r = JSON.parse(await b.eval('JSON.stringify(flew)')); assert.ok(r.length >= 4 && r[3] - r[0] < 1100, 'after a rest: ' + r.join());
        });
        await test('sounds: each has its own, they follow the settings, and nothing sounds while all is muted or far away', async function () {
            const names = JSON.parse(await b.eval('JSON.stringify(Object.keys(WorldSnow.sounds).map(function (n) { const d = WorldSnow.sounds[n]; let most = 0, bad = 0; d.forEach(function (v) { most = Math.max(most, Math.abs(v)); if (!Number.isFinite(v)) bad++; }); return [n, d.length / WorldSoundMake.RATE, most, bad, Math.abs(d[d.length - 1])]; }))'));
            assert.deepStrictEqual(names.map(function (n) { return n[0]; }).sort(), ['hit', 'land', 'scoop', 'shot', 'throw']); names.forEach(function (n) { assert.ok(n[1] < 1.2 && n[2] > 0.3 && n[2] < 0.8 && !n[3] && n[4] < 0.01, n.join()); });
            await b.eval('World.sound.set({ mute: false, sounds: 0.7 }); 0'); await b.click('#zoom').catch(function () {}); await sleep(400); const on = await b.eval('(World.sound.inside().ctx || {}).state');
            assert.strictEqual(on, 'running'); await b.eval('window.heard = []; (function (d) { const real = d.hit; d.hit = function (name, t, set, to) { if (name.startsWith("snow-")) heard.push([name, Math.round(set.v * 1000) / 1000, Math.round(set.side * 100) / 100, to]); return real.apply(d, arguments); }; })(World.sound.inside().desk); 0');
            const heard = async function (js) { await b.eval('heard.length = 0; ' + js + '; 0'); await sleep(700); return JSON.parse(await b.eval('JSON.stringify(heard)')); };
            await b.eval('World.near = Object.assign({}, World.me, { x: World.me.x + 100, tag: { name: "Luna" }, says: null }); 0');
            let h = await heard('World.snowballs.threw(World.near, World.me.x + 160, World.me.y)'); assert.deepStrictEqual(h.map(function (x) { return x[0]; }), ['snow-throw', 'snow-land']); h.forEach(function (x) { assert.ok(x[1] > 0.05 && x[1] < 0.4 && x[2] > 0 && x[3] === 'near', x.join()); });
            h = await heard('World.snowballs.struck(World.me, 0, World.me.x, World.me.y - 30, null)'); assert.strictEqual(h[0][0], 'snow-hit'); h = await heard('World.snowballs.struck(World.me, 4, World.me.x, World.me.y - 30, null)'); assert.strictEqual(h[0][0], 'snow-shot');
            assert.deepStrictEqual(await heard('World.snowballs.threw(Object.assign({}, World.near, { x: World.me.x + 900 }), World.me.x + 950, World.me.y)'), [], 'far away'); assert.deepStrictEqual(await heard('World.snowballs.threw(Object.assign({}, World.near, { tag: { name: "Coco" } }), World.me.x, World.me.y)'), [], 'muted by you');
            await b.eval('World.sound.set({ mute: true }); 0'); await sleep(200); assert.deepStrictEqual(await heard('World.snowballs.struck(World.me, 0, World.me.x, World.me.y - 30, null)'), [], 'all sound is muted'); await b.eval('World.sound.set({ mute: false, sounds: 0 }); 0'); let low = 1; for (let i = 0; i < 40 && low >= 0.001; i++) { await sleep(50); low = await b.eval('World.sound.inside().desk.buses.sounds.gain.value'); } assert.ok(low < 0.001, 'the slider is at the bottom: ' + low);
        });
        await test('no errors on the page', async function () { assert.deepStrictEqual(b.errors, []); });
    } finally { await b.close(); }

    const p = await B.open({ w: 390, h: 664, dpr: 2, phone: true });
    try {
        await p.go(null, true); await ready(p);
        await test('phone: the round button stands lower right, big enough, on nothing else, upright and sideways', async function () {
            for (const s of [[390, 664], [320, 568], [844, 330], [667, 300]]) {
                await p.size(s[0], s[1], 2, true); await p.settle();
                const r = JSON.parse(await p.eval('(function () { const r = function (e) { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }; return JSON.stringify({ me: r(document.getElementById("scoop")), others: ["#zoom", "#stick", ".Items", "#talk", "#mixer"].map(function (q) { return document.querySelector(q); }).filter(function (e) { return e && e.offsetWidth; }).map(r) }); })()'));
                assert.ok(r.me[2] - r.me[0] === 72 && r.me[2] <= s[0] && r.me[3] <= s[1], JSON.stringify(r)); r.others.forEach(function (o) { assert.ok(o[2] <= r.me[0] || r.me[2] <= o[0] || o[3] <= r.me[1] || r.me[3] <= o[1], s + ' lies on ' + o + ' ' + r.me); });
            }
            await p.size(390, 664, 2, true); await p.settle();
        });
        await test('phone: holding the button picks up, a tap throws, also while the joystick is held; two fingers and a long press do not', async function () {
            const c = JSON.parse(await p.eval('(function (r) { return JSON.stringify([r.left + 36, r.top + 36]); })(document.getElementById("scoop").getBoundingClientRect())'));
            await p.touch('touchStart', c[0], c[1]); await sleep(900); await p.touch('touchEnd'); await p.settle(); let s = await state(p); assert.ok(s.balls === 10 || s.balls === 15 || s.balls === 5, 'balls ' + s.balls); assert.strictEqual(s.picks, false); assert.strictEqual(s.note, 'Tap where you want to throw.'); const n = s.balls;
            await tap(p, WHITE.x + 40, WHITE.y - 60); s = await state(p); assert.strictEqual(s.balls, n - 1); await sleep(1100);
            /* one finger rests on the joystick, another one taps */
            const j = JSON.parse(await p.eval('(function (r) { return JSON.stringify([r.left + r.width / 2, r.top + r.height / 2]); })(document.getElementById("stick").getBoundingClientRect())')), q = await at(p, WHITE.x + 40, WHITE.y - 60);
            await p.fingers('touchStart', [j]); await p.fingers('touchStart', [j, q]); await sleep(40); await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: q[0], y: q[1], id: 1 }] }); await p.settle(); assert.strictEqual((await state(p)).balls, n - 2, 'with the joystick'); await p.fingers('touchEnd', []); await sleep(1100);
            const a = await at(p, WHITE.x + 40, WHITE.y - 60); await p.fingers('touchStart', [a]); await p.fingers('touchStart', [a, [a[0] - 80, a[1]]]); await p.fingers('touchEnd', []); await p.settle(); assert.strictEqual((await state(p)).balls, n - 2, 'two fingers');
            await p.touch('touchStart', a[0], a[1]); await sleep(500); await p.touch('touchEnd'); await p.settle(); assert.strictEqual((await state(p)).balls, n - 2, 'a long press');
        });
        await test('phone: the button and the joystick are away while the chat is open', async function () {
            const seen = function () { return p.eval('["scoop", "stick"].map(function (id) { return getComputedStyle(document.getElementById(id)).visibility; }).join()'); };
            assert.strictEqual(await seen(), 'visible,visible'); await p.eval('World.chat.may("write"); World.chat.open(true); 0'); await p.settle(); assert.strictEqual(await seen(), 'hidden,hidden');
            const n = (await state(p)).balls; await p.touch('touchStart', 195, 150); await sleep(40); await p.touch('touchEnd'); await p.settle(); assert.strictEqual((await state(p)).balls, n, 'the tap that closes the chat is no throw'); assert.strictEqual(await seen(), 'visible,visible');
        });
        await test('no errors on the phone', async function () { assert.deepStrictEqual(p.errors, []); });
    } finally { await p.close(); }
    B.stop();
    console.log('\n' + passed + ' passed, ' + failed + ' failed');
    process.exit(failed ? 1 : 0);
})();
