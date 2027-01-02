/* ============================================================
   Whale World — tests of the bar with your items (world/items.js).

       node tools/test-world-items.js

   In Edge without a window, with the page from this computer.
   ============================================================ */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const B = require('./world-browser.js');

const WORLD = path.join(__dirname, '..', 'world');
/* Upper left, right below the button with your name: this corner stays free */
const CORNER = { left: 10, top: 66, right: 160, bottom: 126 };
/* On a phone the lower right, beside the joystick and above the bar: so much stays free for the thumb */
const THUMB = 72;
const SCREENS = [['phone', 390, 760, 3, true], ['phone in Safari', 390, 664, 3, true], ['small phone', 360, 560, 2, true], ['smallest phone', 320, 568, 2, true], ['big phone', 430, 860, 3, true],
    ['phone on its side', 844, 330, 3, true], ['small phone on its side', 667, 320, 2, true], ['tablet', 768, 1024, 2, true],
    ['laptop', 1280, 720, 1, false], ['small laptop', 1024, 640, 1, false], ['narrow window', 600, 700, 1, false], ['big screen', 1920, 950, 1, false]];

let passed = 0, failed = 0;
async function test(name, does) { try { await does(); passed++; console.log('ok    ' + name); } catch (e) { failed++; console.log('FAIL  ' + name + '\n      ' + (e.stack || e)); } }

async function town(w, h, dpr, phone) {
    const b = await B.open({ w: w, h: h, dpr: dpr || 1, phone: phone });
    await b.go();
    await b.eval('new Promise(function (ok, no) { let n = 0; (function look() { if (World.items) ok(0); else if (++n > 200) no(new Error("no bar")); else setTimeout(look, 25); })(); })');
    if (phone) await b.eval('document.body.classList.add("has-touch");0');
    return b;
}
const chosen = function (b) { return b.eval('World.items.chosen()'); };
/* where the parts of the page are */
const PARTS = { name: '#who', talk: '#talk', settings: '#mixer', stick: '#stick', zoom: '#zoom', items: '.Items', chat: '#chat', seen: '#seen', hint: '#hint' };
async function places(b) {
    return JSON.parse(await b.eval('JSON.stringify(Object.fromEntries(Object.entries(' + JSON.stringify(PARTS) + ').map(function (p) { const e = document.querySelector(p[1]), r = e && e.getBoundingClientRect(); return [p[0], r && r.width && getComputedStyle(e).visibility !== "hidden" ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null]; })))'));
}
const over = function (a, b) { return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; };

(async function () {
    await B.serve();
    const keys = async function () {
        const b = await town(1280, 720);
        await test('six slots and a bag, and nothing in your hand', async function () {
            assert.strictEqual(await b.eval('document.querySelectorAll(".Items .Slot").length'), 6);
            assert.strictEqual(await b.eval('document.querySelectorAll(".Items #bag").length'), 1);
            assert.strictEqual(await chosen(b), null);
        });
        await test('the keys 1 to 6 choose a slot, the same key again empties your hand', async function () {
            for (let n = 1; n <= 6; n++) { await b.press('Digit' + n, 20); assert.strictEqual(await chosen(b), n - 1); assert.strictEqual(await b.eval('document.querySelectorAll(".Slot[aria-pressed=true]").length'), 1); }
            await b.press('Digit6', 20);
            assert.strictEqual(await chosen(b), null);
            await b.press('Digit7', 20); await b.press('Digit0', 20);
            assert.strictEqual(await chosen(b), null);
        });
        await test('a click does the same, and gives the keys back to the game', async function () {
            await b.click('.Slot:nth-of-type(3)');
            assert.strictEqual(await chosen(b), 2);
            assert.strictEqual(await b.eval('document.activeElement.tagName'), 'BODY');
            await b.click('.Slot:nth-of-type(3)');
            assert.strictEqual(await chosen(b), null);
        });
        await test('B and the button say that the backpack is coming, for a moment, and the keys go on', async function () {
            const note = function () { return b.eval('(function (e) { return e && !e.hidden && getComputedStyle(e).display !== "none" ? e.textContent : ""; })(document.getElementById("snow-note"))'); }, away = function () { return b.eval('new Promise(function (ok) { (function look() { if (document.getElementById("snow-note").hidden) ok(0); else setTimeout(look, 50); })(); })'); };
            await b.eval('new Promise(function (ok) { (function look() { if (World.snowballs) ok(0); else setTimeout(look, 20); })(); })'); assert.strictEqual(await note(), '');
            await b.press('KeyB', 20); assert.strictEqual(await note(), 'Backpack coming soon'); await away(); await b.click('#bag'); assert.strictEqual(await note(), 'Backpack coming soon'); assert.strictEqual(await b.eval('document.activeElement.tagName'), 'BODY'); await away();
            assert.strictEqual(await b.eval('document.getElementById("bag").hasAttribute("aria-expanded")'), false, 'nothing opens yet');
        });
        await test('while you type, 1 to 6 and B only write', async function () {
            await b.eval('World.chat.may("write"); World.chat.type(); 0');
            await b.press('Digit2', 20); await b.press('KeyB', 20);
            assert.strictEqual(await chosen(b), null);
            assert.strictEqual(await b.eval('document.getElementById("snow-note").hidden'), true);
            await b.eval('document.activeElement.blur();0');
        });
        await test('with Ctrl, Alt or the Windows key they belong to the browser', async function () {
            for (const k of ['ctrlKey', 'altKey', 'metaKey']) await b.eval('window.dispatchEvent(new KeyboardEvent("keydown", { key: "1", code: "Digit1", ' + k + ': true }));0');
            assert.strictEqual(await chosen(b), null);
        });
        await test('on a French keyboard the same six keys work, without Shift', async function () {
            await b.eval('window.dispatchEvent(new KeyboardEvent("keydown", { key: "é", code: "Digit2" }));0');
            assert.strictEqual(await chosen(b), 1);
            await b.press('Digit2', 20);
        });
        await test('behind a card of the entrance the keys do nothing', async function () {
            await b.eval('document.getElementById("gate").hidden = false;0');
            await b.press('Digit1', 20); await b.press('KeyB', 20);
            assert.strictEqual(await chosen(b), null);
            await b.eval('document.getElementById("gate").hidden = true;0');
        });
        await test('a slot shows how many there are, from 2 to 99, never more', async function () {
            const says = async function (n) { await b.eval('World.items.show(0, { kind: "snowball", count: ' + n + ' });0'); return b.eval('document.querySelector(".Slot").innerText.replace(/\\s/g, "").slice(1)'); };
            assert.strictEqual(await says(1), '');
            assert.strictEqual(await says(2), '2');
            assert.strictEqual(await says(99), '99');
            for (const bad of [100, 0, -1, 1.5]) await assert.rejects(says(bad));
            assert.strictEqual(await b.eval('document.querySelector(".Slot").getAttribute("aria-label")'), 'Slot 1: 99 snowballs');
            await b.eval('World.items.show(0, null);0');
            assert.strictEqual(await b.eval('document.querySelector(".Slot").getAttribute("aria-label")'), 'Slot 1: empty');
            assert.strictEqual(await b.eval('document.querySelectorAll(".Slot canvas").length'), 0);
        });
        await test('the list of keys in the settings knows them', async function () {
            const text = await b.eval('document.querySelector(".Keys").textContent');
            assert(/Items1–6|Items1to6/.test(text) && /BackpackB/.test(text), text);
        });
        await test('no errors', async function () { assert.deepStrictEqual(b.errors, []); });
        await b.close();
    };

    const screens = async function (list) {
        for (const [name, w, h, dpr, phone] of list) {
            const b = await town(w, h, dpr, phone);
            await test(name + ' (' + w + ' x ' + h + '): nothing lies over anything, and the corner below your name is free', async function () {
                await b.eval('World.chat.may("write"); World.chat.open(false, true); document.getElementById("who-name").textContent = "Wwwwwwww Wwwwwww"; document.getElementById("seen").hidden = false; document.getElementById("hint").hidden = false;0');
                for (const open of phone ? [false] : [false, true]) {
                    await b.eval('World.chat.open(' + open + ', true);0'); await b.settle();
                    const p = await places(b), all = Object.entries(p).filter(function (e) { return e[1]; }).concat([['the free corner', CORNER]]);
                    if (phone) all.push(['the place for the thumb', { left: w - 14 - THUMB, right: w - 14, top: p.stick.bottom - THUMB, bottom: p.stick.bottom }]);
                    for (const need of ['name', 'settings', 'zoom', 'items', 'seen'].concat(phone ? ['stick', 'talk'] : ['hint', open ? 'chat' : 'talk'])) assert(p[need], need + ' is not there');
                    assert(!open || !p.talk, 'the open chat has its own button to close it');
                    for (const [n, r] of all) assert(r.left >= 0 && r.top >= 0 && r.right <= w && r.bottom <= h, n + ' is outside: ' + JSON.stringify(r));
                    all.forEach(function (a, i) { all.slice(i + 1).forEach(function (c) { assert(!over(a[1], c[1]), a[0] + ' and ' + c[0] + ' lie over each other: ' + JSON.stringify([a[1], c[1]])); }); });
                }
                await b.eval('World.chat.open(false, true);0'); await b.settle();
            });
            await test(name + ': chat, zoom and settings are small to look at, but at least 44 pixels to hit, also at their edge', async function () {
                const list = JSON.parse(await b.eval('JSON.stringify(["talk", "zoom", "mixer"].map(function (id) { const e = document.getElementById(id), r = e.getBoundingClientRect(), c = getComputedStyle(e, "::before"), hit = [[0.5, 0.03], [0.03, 0.5], [0.97, 0.5], [0.5, 0.97]].every(function (p) { const at = document.elementFromPoint(r.left + r.width * p[0], r.top + r.height * p[1]); return e === at || e.contains(at); }); return { id: id, w: r.width, h: r.height, seen: r.width - 2 * parseFloat(c.top), hit: hit }; }))'));
                list.forEach(function (o) { assert(o.w >= 44 && o.h >= 44 && o.seen <= 40 && o.seen >= 32 && o.hit, JSON.stringify(o)); });
            });
            await test(name + ': the chat button is ' + (phone ? 'above the joystick, with some air' : 'in the lower left, where the chat opens') + ', and only the settings are in the upper right', async function () {
                const p = await places(b);
                if (phone) assert(p.stick.top - p.talk.bottom >= 12 && p.stick.top - p.talk.bottom <= 30 && p.talk.left < 30, JSON.stringify([p.talk, p.stick]));
                else assert(p.talk.left < 20 && h - p.talk.bottom < 90, JSON.stringify(p.talk));
                assert.deepStrictEqual(JSON.parse(await b.eval('JSON.stringify(Array.from(document.querySelectorAll("button")).filter(function (e) { const r = e.getBoundingClientRect(); return r.width && r.left > innerWidth / 2 && r.bottom < 66 && !e.closest(".Seen") && e.id !== "test"; }).map(function (e) { return e.id; }))')), ['mixer']);
            });
            await test(name + ': the name button is as small as the round ones, easy to hit, and the longest name fits', async function () {
                const r = JSON.parse(await b.eval('(function () { const e = document.getElementById("who"), n = document.getElementById("who-name"), r = e.getBoundingClientRect(), c = getComputedStyle(e, "::before"), z = document.getElementById("mixer"), y = getComputedStyle(z, "::before"); return JSON.stringify({ h: r.height, w: r.width, seen: r.height - 2 * parseFloat(c.top), round: z.getBoundingClientRect().height - 2 * parseFloat(y.top), cut: n.scrollWidth > n.clientWidth, middle: r.top + r.height / 2 - z.getBoundingClientRect().top - z.getBoundingClientRect().height / 2 }); })()'));
                assert(r.h >= 44 && r.w >= 44 && r.seen === r.round && !r.cut && Math.abs(r.middle) < 1, JSON.stringify(r));
            });
            if (phone) await test(name + ': while the chat is open the joystick is away, and it comes back', async function () {
                const there = function () { return b.eval('getComputedStyle(document.getElementById("stick")).visibility'); };
                assert.strictEqual(await there(), 'visible');
                await b.eval('World.chat.open(true, true);0'); assert.strictEqual(await there(), 'hidden');
                await b.eval('World.chat.open(false, true);0'); assert.strictEqual(await there(), 'visible');
            });
            await test(name + ': the open settings lie over everything else', async function () {
                await b.eval('document.getElementById("test").style.display = "none"; document.getElementById("mixer").click();0'); await b.settle();
                assert.strictEqual(await b.eval('(function () { const m = document.getElementById("mixer-menu"), r = m.getBoundingClientRect(); for (let y = 6; y < r.height - 6; y += 12) for (let x = 6; x < r.width - 6; x += 12) if (!m.contains(document.elementFromPoint(r.left + x, r.top + y))) return document.elementFromPoint(r.left + x, r.top + y).outerHTML.slice(0, 80); return r.bottom <= innerHeight && r.left >= 0 ? "" : "outside"; })()'), '');
                await b.eval('document.getElementById("mixer").click(); document.getElementById("test").style.display = "";0');
            });
            if (phone) await test(name + ': every slot is big enough for a finger', async function () {
                const least = await b.eval('Math.min.apply(null, Array.from(document.querySelectorAll(".Items button"), function (e) { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); }))');
                assert(least >= (w < 340 ? 42 : 44), least + ' pixels');
            });
            await test(name + ': your whale stands free of the bar', async function () {
                const at = JSON.parse(await b.eval('(function () { const s = World.view.size, c = World.view.cam; return JSON.stringify([s.left + (World.me.x - c.x) * s.css, s.top + (World.me.y - c.y) * s.css]); })()')), p = await places(b);
                assert(at[1] < p.items.top, 'its feet are at ' + at[1] + ', the bar begins at ' + p.items.top);
            });
            await b.close();
        }
    };

    const alone = async function () {
        await test('when the bar does not arrive, the town goes on as before', async function () {
            const file = path.join(WORLD, 'items.js'), text = fs.readFileSync(file, 'utf8'), b = await B.open({ w: 390, h: 664, dpr: 2, phone: true });
            await b.send('Network.enable'); await b.send('Network.setBlockedURLs', { urls: ['*items.js*'] });
            await b.go(); await B.sleep(600);
            assert(text.length > 0);
            assert.strictEqual(await b.eval('!World.items && !document.querySelector(".Items") && !document.body.classList.contains("has-items")'), true);
            const was = await b.me(); await b.press('ArrowRight', 300); assert((await b.me()).x > was.x + 5);
            assert.deepStrictEqual(b.errors, []);
            await b.close();
        });
        await test('a browser that still has the page from before, without the zoom button: the town starts all the same', async function () {
            const b = await B.open({ w: 1280, h: 720 });
            await b.send('Page.addScriptToEvaluateOnNewDocument', { source: 'new MutationObserver(function () { const z = document.getElementById("zoom"); if (z) { z.remove(); window.away = true; } }).observe(document, { childList: true, subtree: true });' });
            await b.go(); await B.sleep(400); assert.strictEqual(await b.eval('window.away && !document.getElementById("zoom") && !!World.items'), true);
            const was = await b.me(), css = await b.eval('World.view.size.css'); await b.press('ArrowRight', 300); assert((await b.me()).x > was.x + 5);
            await b.press('KeyZ', 30); await b.still(); assert.notStrictEqual(await b.eval('World.view.size.css'), css, 'Z still zooms'); assert.deepStrictEqual(b.errors, []); await b.close();
        });
        await test('what comes later is small', async function () {
            const size = ['items.js', 'items.css'].reduce(function (s, f) { return s + fs.statSync(path.join(WORLD, f)).size; }, 0);
            assert(size < 40000, size + ' bytes');
        });
    };

    await Promise.all([keys(), screens(SCREENS.filter(function (s, i) { return i % 2 === 0; })), screens(SCREENS.filter(function (s, i) { return i % 2; })), alone()]);
    console.log('\n' + passed + ' passed, ' + failed + ' failed');
    B.stop();
    process.exit(failed ? 1 : 0);
})();
