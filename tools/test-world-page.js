/* ============================================================
   Whale World — tests for the page itself, world/index.html.

       node tools/test-world-page.js
       node tools/test-world-page.js phone     only the tests with that word in their name

   Opens the page in a real browser (Edge) without a window, presses
   keys, puts a finger on the joystick and looks at the picture.
   Nothing goes to the internet: the page comes from a small server on
   this computer, and what it asks from outside is answered here.

   The whales come from tools/world-pictures.js and stay in originals/
   (git-ignored). Tests that need them are skipped without them.
   ============================================================ */

'use strict';

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const P = require('./world-pictures.js');
const Paint = require('./world-paint.js');
const Map_ = require('../world/map.js');
const Art = require('../world/art/town.js');

const ROOT = path.join(__dirname, '..');
const FULL = path.join(P.DIR, 'full');
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
const only = process.argv[2];
const sleep = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };

let passed = 0, failed = 0, skipped = 0;
async function test(name, ready, run) {
    if (only && !name.includes(only)) return;
    if (!ready) { skipped++; console.log('skip  ' + name); return; }
    try { await run(); passed++; console.log('ok    ' + name); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e && e.message || e).split('\n').slice(0, 6).join('\n        ')); }
}

/* ---------- the page ---------- */

const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer(function (req, res) {
    const file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'text/plain' });
    res.end(fs.readFileSync(file));
});
let base = '', AWAY = '';                /* AWAY: the same server under a name like that of a real site */

/* what the page asks from outside: whales 5969 and 6494 are there, nothing else is */
function outside(url) {
    const parts = new URL(url).pathname.split('/').filter(Boolean), last = parts[parts.length - 1];
    if (!url.includes('ipfs')) return { code: 200, type: 'text/css', body: '' };                  /* the fonts */
    if (last.startsWith('picture-of-')) return { code: 200, type: 'image/png', body: fs.readFileSync(path.join(FULL, last.slice(11) + '.png')) };
    const file = path.join(FULL, last + '.json');
    if (!fs.existsSync(file)) return { code: 404, type: 'text/plain', body: 'no such whale' };
    return { code: 200, type: 'application/json', body: JSON.stringify(Object.assign(JSON.parse(fs.readFileSync(file, 'utf8')), { image: 'ipfs://picture-of-' + last })) };
}

/* ---------- a browser without a window ----------
   o: { w, h, dpr, phone, calm, flags } */
async function open(o) {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'whale-page-')), portFile = path.join(home, 'DevToolsActivePort');
    const edge = spawn(EDGE, ['--headless=new', '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--user-data-dir=' + home].concat(o.flags || [], 'about:blank'), { stdio: 'ignore' });
    for (let i = 0; i < 150 && !fs.existsSync(portFile); i++) await sleep(60);
    await sleep(60);
    const port = Number(fs.readFileSync(portFile, 'utf8').split('\n')[0]);
    const page = (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find(function (p) { return p.type === 'page'; });
    const ws = new WebSocket(page.webSocketDebuggerUrl), waiting = new Map(), errors = [], asked = [];
    await new Promise(function (ok, no) { ws.onopen = ok; ws.onerror = no; });
    let id = 0, loaded = null, gone = false;
    const send = function (method, params) {
        return new Promise(function (ok, no) {
            if (gone) { no(new Error('the browser is gone')); return; }
            waiting.set(++id, { ok: ok, no: no });
            ws.send(JSON.stringify({ id: id, method: method, params: params || {} }));
        });
    };
    /* a browser that is closed answers nothing any more: don't wait for it */
    ws.onclose = function () { gone = true; waiting.forEach(function (w) { w.no(new Error('the browser is gone')); }); waiting.clear(); };
    ws.onmessage = function (m) {
        const d = JSON.parse(m.data);
        if (d.id) { const w = waiting.get(d.id); waiting.delete(d.id); if (d.error) w.no(new Error(JSON.stringify(d.error))); else w.ok(d.result); return; }
        if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception && d.params.exceptionDetails.exception.description || d.params.exceptionDetails.text);
        if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(d.params.type)) errors.push(d.params.args.map(function (a) { return a.value || a.description; }).join(' '));
        if (d.method === 'Page.loadEventFired' && loaded) loaded();
        if (d.method === 'Fetch.requestPaused') {
            const url = d.params.request.url;
            if (url.startsWith(base) || url.startsWith(AWAY) || url.startsWith('data:')) { send('Fetch.continueRequest', { requestId: d.params.requestId }).catch(function () {}); return; }
            asked.push(url);
            const a = outside(url);
            send('Fetch.fulfillRequest', {
                requestId: d.params.requestId, responseCode: a.code, body: Buffer.from(a.body).toString('base64'),
                responseHeaders: [{ name: 'Content-Type', value: a.type }, { name: 'Access-Control-Allow-Origin', value: '*' }]
            }).catch(function () {});
        }
    };
    for (const what of ['Page.enable', 'Runtime.enable']) await send(what);
    await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    await send('Emulation.setDeviceMetricsOverride', { width: o.w, height: o.h, deviceScaleFactor: o.dpr || 1, mobile: !!o.phone });
    if (o.phone) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    if (o.calm) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    const CODES = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Enter: 13 };
    const key = function (type, code) {
        const letter = code.startsWith('Key') ? code[3].toLowerCase() : code;
        return send('Input.dispatchKeyEvent', { type: type, code: code, key: letter, windowsVirtualKeyCode: CODES[code] || code.charCodeAt(3) });
    };
    const b = {
        errors: errors, asked: asked, send: send,
        eval: async function (js) {
            const r = await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true });
            if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text);
            return r.result.value;
        },
        /* opens the game, on a summer day at noon: what tests the time sets its own; own: leave the clock of the page as it is */
        go: async function (address, own) {
            const done = new Promise(function (ok) { loaded = ok; });
            await send('Page.navigate', { url: (address || base) + 'world/' });
            await done;
            await b.eval('World.ready.then(function () {})');
            if (!own) await b.when(12, 0);
            await sleep(120);
        },
        /* the clock of the player; the date: a day in June, or [year, month, day] with January as 0 */
        when: async function (hour, minute, date, second, ms) { const d = (date || [2026, 5, 15]).concat(hour, minute || 0, second || 0, ms || 0); await b.eval('World.time = function () { return new Date(' + d.join() + '); };0'); await b.settle(); },
        snow: async function (yes) { await b.eval('World.snow = ' + yes + ';0'); await b.settle(); },
        size: function (w, h, dpr, phone) { return send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: !!phone }); },
        /* waits until the page has painted a few new pictures, however busy the computer is */
        settle: function () { return b.eval('new Promise(function (ok) { let n = 0; (function next() { if (++n > 5) ok(); else requestAnimationFrame(next); })(); })'); },
        press: async function (code, ms) { await key('keyDown', code); await sleep(ms); await key('keyUp', code); await b.settle(); },
        down: function (code) { return key('keyDown', code); },
        up: function (code) { return key('keyUp', code); },
        type: function (text) { return send('Input.insertText', { text: text }); },
        wheel: async function (delta, x, y, ctrl) { await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: x || 640, y: y || 400, deltaX: 0, deltaY: delta, modifiers: ctrl ? 2 : 0 }); await b.still(); },
        /* waits until the zoom has arrived */
        still: function () { return b.eval('new Promise(function (ok) { let was = -1, n = 0; (function next() { const p = World.scene.zoom; if ((p === was && ++n > 4)) { ok(); return; } if (p !== was) n = 0; was = p; requestAnimationFrame(next); })(); })'); },
        /* one of the three views, without a glide */
        view: async function (name) { for (let i = 0; i < 3 && await b.eval('World.zoom.level()') !== name; i++) { await b.eval('World.zoom.next();0'); } await b.still(); assert.strictEqual(await b.eval('World.zoom.level()'), name); },
        /* the screen as pixels, exactly as you see it */
        screen: async function () { return Paint.fromPng(Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); },
        click: async function (selector) {
            const at = JSON.parse(await b.eval('(function (r) { return JSON.stringify([r.left + r.width / 2, r.top + r.height / 2]); })(document.querySelector(' + JSON.stringify(selector) + ').getBoundingClientRect())'));
            for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type: type, x: at[0], y: at[1], button: 'left', clickCount: 1 });
            await b.settle();
        },
        touch: function (type, x, y) { return send('Input.dispatchTouchEvent', { type: type, touchPoints: type === 'touchEnd' ? [] : [{ x: x, y: y }] }); },
        /* several fingers at once: [[x, y], ...]; an empty list lets go */
        fingers: function (type, list) { return send('Input.dispatchTouchEvent', { type: type, touchPoints: list.map(function (p, i) { return { x: p[0], y: p[1], id: i }; }) }); },
        me: async function () { return JSON.parse(await b.eval('JSON.stringify({ x: World.me.x, y: World.me.y, up: World.me.up, move: World.me.move, way: World.me.way, view: World.me.view })')); },
        put: async function (x, y) { await b.eval('World.me.x = ' + x + '; World.me.y = ' + y + '; 0'); await b.settle(); },
        close: async function () { try { await send('Browser.close'); } catch (e) { /* gone already */ } edge.kill(); setTimeout(function () { try { fs.rmSync(home, { recursive: true, force: true }); } catch (e) { /* Windows cleans its temp folder */ } }, 1200).unref(); }
    };
    return b;
}

/* spots on the map: the middle of the door and the row where the lounge stands, and a free spot on the street */
const DOOR = Map_.doors[0].sign.x, FOOT = Map_.doors[0].y, STREET = { x: DOOR + 27, y: FOOT + 100 };
const LETTERS = FOOT - 148;              /* here end the letters on the sign of the lounge */
const HIGH = 102;                        /* so high is a whale with the tallest hat */
const LETTERING = [['Cigar Lounge', 170, 148], ['Whale Arcade', 142, 114], ['Pool Hall', 176, 150]];      /* between which rows above the foot of each house its name is written */
const RING = 2;                          /* the dark edge around the sign at the door: outside its box, in CSS pixels */

/* one moment of the town as numbers, without the clock running: scene settings in, pixels out */
const FREEZE = 'window.shot = function (set, x0, y0, w, h) { const keep = Object.assign({}, World.scene), me = Object.assign({}, World.me); Object.assign(World.me, { move: "idle", ms: 0 }, set.me); Object.assign(World.scene, { now: 6000 }, set, { me: World.me }); '
    + 'let cam; for (let i = 0; i < 14; i++) { World.scene.now += 40; cam = World.view.paint(World.scene); } '
    + 'const d = document.getElementById("town").getContext("2d").getImageData(x0 - cam.x, y0 - cam.y, w, h).data; Object.assign(World.me, me); Object.assign(World.scene, keep); return Array.from(d); };0';

(async function () {
    await new Promise(function (ok) { server.listen(0, '127.0.0.1', ok); });
    base = 'http://127.0.0.1:' + server.address().port + '/';
    AWAY = base.replace('127.0.0.1', 'whales.example');
    const browser = !!EDGE, haveFull = browser && [5969, 6494].every(function (id) { return P.have(id) && fs.existsSync(path.join(FULL, id + '.png')); }), black = browser && P.have(1665);

    /* everything on a computer with one browser, everything on a phone with another, at the same time */
    async function computer() {
        const b = await open({ w: 1280, h: 720, dpr: 1 });
        try { await b.go(); await onComputer(b); } finally { await b.close(); }
    }
    async function phone() {
        const b = await open({ w: 390, h: 700, dpr: 3, phone: true, calm: true });
        try { await b.go(); await onPhone(b); } finally { await b.close(); }
    }

    async function onComputer(b) {
        await test('the page opens without a single error', browser, async function () { await sleep(400); assert.deepStrictEqual(b.errors, []); });
        await test('the whale stands in front of the fountain and waits', browser, async function () {
            const me = await b.me();
            assert.deepStrictEqual([me.x, me.y, me.move], [Map_.start.x, Map_.start.y, 'idle']);
        });
        await test('the arrow keys walk, and it stops when you let go', browser, async function () {
            await b.put(STREET.x, STREET.y);
            await b.down('ArrowRight'); await sleep(500);
            const on = await b.me();
            await b.up('ArrowRight'); await b.settle();
            const off = await b.me();
            await sleep(150);
            const still = await b.me();
            assert.ok(on.x > STREET.x + 25 && on.x < STREET.x + 90, 'after half a second at ' + on.x + ', from ' + STREET.x);
            assert.deepStrictEqual([on.move, on.view, off.move], ['walk', 'right', 'idle']);
            assert.strictEqual(still.x, off.x);
        });
        await test('left shows its other side, up and down keep the side it had', browser, async function () {
            await b.put(STREET.x, STREET.y);
            await b.down('KeyA'); await sleep(120); await b.settle(); const left = await b.me(); await b.up('KeyA');
            await b.down('ArrowUp'); await sleep(120); await b.settle(); const up = await b.me(); await b.up('ArrowUp');
            assert.ok(left.x < STREET.x && up.y < STREET.y);
            assert.deepStrictEqual([left.view, up.view, up.way], ['left', 'left', 'up']);
        });
        await test('when you leave the window it does not walk on by itself', browser, async function () {
            await b.put(STREET.x, STREET.y);
            await b.down('ArrowLeft'); await sleep(100);
            await b.eval('window.dispatchEvent(new Event("blur"));0'); await b.settle();
            const a = await b.me(); await sleep(150);
            assert.strictEqual((await b.me()).x, a.x);
            await b.up('ArrowLeft');
        });
        await test('walking up to the door shows its name, walking away hides it', browser, async function () {
            await b.put(DOOR, FOOT + 48);
            const sign = function () { return b.eval('(function (d) { const r = d.getBoundingClientRect(); return d.hidden ? "" : d.textContent.trim() + "|" + Math.round(r.left + r.width / 2) + "|" + Math.round(r.bottom) + "|" + Math.round(r.top); })(document.getElementById("door"))'); };
            assert.strictEqual(await sign(), '');
            await b.press('ArrowUp', 1300);
            const seen = (await sign()).split('|'), me = await b.me();
            assert.strictEqual(seen[0], 'Enter Cigar Lounge');
            /* above the door, in the middle, and not over the whale */
            const at = JSON.parse(await b.eval('JSON.stringify((function (c) { return { x: (' + DOOR + ' - c.x) * World.view.size.css, head: (' + (me.y - me.up - HIGH) + ' - c.y) * World.view.size.css, letters: (' + LETTERS + ' - c.y) * World.view.size.css }; })(World.view.paint(World.scene)))'));
            assert.ok(Math.abs(Number(seen[1]) - at.x) < 3, 'sign at ' + seen[1] + ', door at ' + at.x);
            assert.ok(Number(seen[2]) + RING <= at.head + 1, 'the sign ends at ' + seen[2] + ', a tall hat begins at ' + at.head);
            assert.ok(Number(seen[3]) - RING >= at.letters, 'it begins at ' + seen[3] + ' and hides the name of the lounge, which ends at ' + at.letters);
            await b.press('ArrowDown', 700);
            assert.strictEqual(await sign(), '');
        });
        await test('the light and the snow follow the time and the date where the player is', browser, async function () {
            const state = function () { return b.eval('(function (l) { return (l.k === 0 ? l.from : l.k === 1 ? l.to : l.from + ">" + l.to) + (World.scene.snow ? " snow" : ""); })(World.scene.look)'); };
            for (const t of [[5, 30, 'dawn'], [6, 5, 'sunrise'], [6, 40, 'sunrise>day'], [12, 0, 'day'], [17, 30, 'day>sunset'], [18, 5, 'sunset'], [18, 40, 'sunset>night'], [23, 59, 'night'], [0, 0, 'night'], [4, 59, 'night']]) { await b.when(t[0], t[1]); assert.strictEqual(await state(), t[2], t[0] + ':' + t[1]); }
            await b.when(12, 0, [2026, 11, 26]); assert.strictEqual(await state(), 'day snow');
            await b.when(22, 0, [2027, 0, 31]); assert.strictEqual(await state(), 'night snow');
            await b.when(12, 0, [2027, 1, 1]); assert.strictEqual(await state(), 'day');
            /* and without a test clock it is the time of this computer */
            const same = await b.eval('(async function () { const now = new Date(); World.time = World.now; await new Promise(function (ok) { setTimeout(ok, 200); }); const want = WorldSky.light(now), have = World.scene.look; return want.from === have.from && Math.abs(want.k - have.k) < 0.01 && World.scene.snow === WorldSky.snow(now); })()');
            assert.strictEqual(same, true);
            await b.when(12, 0);
        });
        await test('dawn is violet and dim, sunrise is soft pink, and the light has no jump on the way to the day', browser, async function () {
            const where = [DOOR + 32, FOOT + 84, 56, 32], look = async function (hour, minute) { await b.when(hour, minute); return JSON.parse(await b.eval('(function (l) { return JSON.stringify(Array.from(shot({ look: l, snow: true, now: 6000, me: { x: ' + (DOOR - 30) + ', y: ' + (FOOT + 100) + ' } }, ' + where.join() + '))); })(World.scene.look)')).reduce(function (sum, v, i) { if (i % 4 < 3) sum[i % 4] += v / (56 * 32); return sum; }, [0, 0, 0]).map(Math.round); };
            await b.eval(FREEZE);
            const night = await look(4, 0), dawn = await look(5, 30), pink = await look(6, 5), day = await look(12, 0), all = [];
            assert.ok(dawn[2] > dawn[0] && dawn[0] > dawn[1] && dawn[0] > night[0] + 25 && dawn[0] < pink[0] - 40, 'dawn ' + dawn + ', night ' + night);
            assert.ok(pink[0] > pink[1] + 18 && pink[2] > pink[1] && pink[0] > 215, 'sunrise ' + pink);
            assert.ok(day[1] > pink[1] + 20, 'day ' + day);
            for (let m = 0; m <= 45; m++) all.push(await look(6, 15 + m));
            for (let i = 1; i < all.length; i++) all[i].forEach(function (v, k) { assert.ok(Math.abs(v - all[i - 1][k]) <= 4, 'a jump from ' + all[i - 1] + ' to ' + all[i]); });
            await b.when(12, 0);
        });
        await test('the test panel: every time of the day, a day in a minute, and snow', browser, async function () {
            await b.click('#test'); assert.strictEqual(await b.eval('document.getElementById("test-panel").hidden'), false);
            const press = async function (text) { await b.eval('(function (x) { if (!x) throw new Error("no button ' + text + '"); x.click(); })(Array.from(document.querySelectorAll("#test-panel button")).find(function (x) { return x.textContent.trim() === "' + text + '"; }))'); await b.settle(); };
            const from = function () { return b.eval('World.scene.look.from'); };
            for (const t of [['Dawn', 'dawn'], ['Sunrise', 'sunrise'], ['Day', 'day'], ['Sunset', 'sunset'], ['Night', 'night']]) { await press(t[0]); assert.strictEqual(await from(), t[1]); }
            await press('Snow on'); assert.strictEqual(await b.eval('World.scene.snow'), true);
            await press('Snow off'); assert.strictEqual(await b.eval('World.scene.snow'), false);
            await press('Snow by date'); assert.strictEqual(await b.eval('World.scene.snow === WorldSky.snow(World.time())'), true);
            await press('A day in a minute');
            const seen = new Set(), clock = [];
            for (let i = 0; i < 12; i++) { seen.add(await from()); clock.push(await b.eval('World.scene.clock.hour * 60 + World.scene.clock.minute')); await sleep(400); }
            assert.ok(['night', 'dawn', 'sunrise'].every(function (n) { return seen.has(n); }), Array.from(seen).join());
            const past = (clock[11] - clock[0] + 1440) % 1440; assert.ok(past > 80 && past < 240, 'in 4.4 seconds ' + past + ' minutes went by');
            await press('Real time'); assert.strictEqual(await b.eval('Math.abs(World.time() - new Date()) < 1000'), true);
            await b.click('#test'); assert.strictEqual(await b.eval('document.getElementById("test-panel").hidden'), true);
            await b.down('ArrowRight'); await b.settle(); assert.strictEqual((await b.me()).move, 'walk', 'the keys still walk after a click'); await b.up('ArrowRight');
            await b.when(12, 0); await b.snow(null);
        });
        await b.eval(FREEZE);
        const bright = async function (set, x, y, w, h) { const d = await b.eval('shot(' + JSON.stringify(set) + ',' + [x, y, w, h].join() + ')'); let sum = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += d[i + k]; return sum.map(function (v) { return Math.round(v / (d.length / 4)); }); };
        const total = function (c) { return (c[0] + c[1] + c[2]) / 3; };
        await test('night is dark, sunset is warm, snow is white', browser, async function () {
            const where = [DOOR + 32, FOOT + 84, 56, 32], at = { me: { x: DOOR - 30, y: FOOT + 100 } };
            const day = await bright(Object.assign({ look: 'day', snow: false }, at), ...where), sunset = await bright(Object.assign({ look: 'sunset', snow: false }, at), ...where);
            const night = await bright(Object.assign({ look: 'night', snow: false }, at), ...where), snow = await bright(Object.assign({ look: 'day', snow: true }, at), ...where);
            assert.ok(total(night) < total(day) * 0.6 && night[2] > night[0], 'night ' + night + ', day ' + day);
            assert.ok(sunset[0] - sunset[2] > day[0] - day[2] + 10 && total(sunset) > total(night) + 20, 'sunset ' + sunset + ', day ' + day);
            assert.ok(total(snow) > 235, 'snow ' + snow);
        });
        await test('you see the snow fall: on the white ground, and in the dark', browser, async function () {
            /* two moments right after each other, nothing else moves here: what differs are the flakes */
            for (const look of ['day', 'night']) {
                const at = function (now) { return b.eval('shot(' + JSON.stringify({ look: look, snow: true, now: now, me: { x: DOOR, y: FOOT + 72 } }) + ',' + [DOOR - 160, FOOT + 82, 200, 90] + ')'); };
                const p = await at(6000), q = await at(6300);
                let n = 0;
                for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) > 30) n++;
                assert.ok(n > 60, look + ': only ' + n + ' pixels of 18000 change');
            }
        });
        await test('at night the windows, the sign and the lamps are as bright as by day or brighter', browser, async function () {
            const lamp = Map_.things.find(function (t) { return t.art === 'lamp' && t.y > FOOT && t.x > DOOR && t.x < DOOR + 300; });
            for (const spot of [[lamp.x + 17, lamp.y - 118, 10, 12, 'lamp'], [DOOR - 194, FOOT - 105, 40, 30, 'window'], [DOOR - 144, FOOT - 166, 60, 16, 'sign']]) {
                const at = { snow: false, me: { x: DOOR, y: FOOT + 72 } }, day = await bright(Object.assign({ look: 'day' }, at), ...spot.slice(0, 4)), night = await bright(Object.assign({ look: 'night' }, at), ...spot.slice(0, 4));
                assert.ok(total(night) > total(day) * 0.9 && night[0] > night[2], spot[4] + ': day ' + day + ', night ' + night);
            }
        });
        const use = function (id) { const w = P.whale(id); return 'World.me.whale = WhaleArt.from(Uint32Array.from(' + JSON.stringify(Array.from(w.art)) + '), ' + JSON.stringify(w.traits) + ', ' + id + ');0'; };
        await test('at night a black whale is easy to see, wherever it stands', black, async function () {
            await b.eval(use(1665));
            /* in front of the lounge, on the street, by the water, on the way to the gate, in the garden, beside the fountain, on the open floor, before the arcade and the pool hall, on the steps */
            for (const at of [[DOOR, FOOT + 72, 0], [STREET.x, STREET.y, 0], [250, 1110, 0], [930, 380, 0], [1640, 440, 0], [1130, 940, 0], [394, 920, 0], [1230, 640, 0], [1686, 1062, 0], [DOOR, FOOT + 8, 10]]) {
                assert.ok(Map_.free(at[0], at[1]), 'nobody can stand at ' + at);
                /* its edge: the pale line against the black body right beside it */
                const d = await b.eval('shot(' + JSON.stringify({ look: 'night', snow: false, me: { x: at[0], y: at[1], up: at[2] } }) + ',' + [at[0] - 30, at[1] - at[2] - 84, 60, 80].join() + ')');
                let jumps = 0;
                for (let y = 0; y < 80; y++) { let most = 0; for (let x = 1; x < 60; x++) { const i = (y * 60 + x) * 4; most = Math.max(most, Math.abs(d[i] + d[i + 1] + d[i + 2] - d[i - 4] - d[i - 3] - d[i - 2]) / 3); } if (most > 55) jumps++; }
                assert.ok(jumps > 72, 'at ' + at + ' only ' + jumps + ' of 80 rows show a clear edge');
            }
        });
        await test('a flame, a halo and a laser light up the ground around the whale at night', browser && P.have(2442) && P.have(1348), async function () {
            const at = { look: 'night', snow: false, me: STREET }, where = [STREET.x - 35, STREET.y + 2, 70, 14];
            await b.eval('World.me.whale = WhaleArt.guest();0');
            const plain = await bright(at, ...where);
            await b.eval(use(2442)); const fire = await bright(at, ...where);
            await b.eval(use(1348)); const halo = await bright(at, ...where);
            assert.ok(fire[0] > plain[0] + 12, 'fire ' + fire + ', without ' + plain);
            assert.ok(halo[0] > plain[0] + 8 && halo[1] > plain[1], 'halo ' + halo + ', without ' + plain);
        });
        await test('it goes behind a lamp and in front of it', browser, async function () {
            await b.eval('World.me.whale = WhaleArt.guest();0');
            const lamp = Map_.things.filter(function (t) { return t.art === 'lamp'; }).pop(), pole = [lamp.x + 22, lamp.y - 50, 1, 1], x = lamp.x + 22;
            const far = await bright({ look: 'day', snow: false, me: { x: x - 90, y: lamp.y - 20 } }, ...pole), behind = await bright({ look: 'day', snow: false, me: { x: x, y: lamp.y - 12 } }, ...pole), front = await bright({ look: 'day', snow: false, me: { x: x, y: lamp.y + 8 } }, ...pole);
            assert.deepStrictEqual(behind, far, 'the pole is not in front');
            assert.notDeepStrictEqual(front, far, 'the whale is not in front');
        });
        await test('at night too: what stands in front hides the light behind it', black, async function () {
            await b.eval(use(1665));
            /* the head of a black whale before the lit glass of the door; the pole of a lamp before the pale edge of a whale */
            const glass = [DOOR - 14, FOOT - 80, 6, 8], door = await bright({ look: 'night', snow: false, me: { x: DOOR + 88, y: FOOT + 60 } }, ...glass), hidden = await bright({ look: 'night', snow: false, me: { x: DOOR, y: FOOT + 8, up: 10 } }, ...glass);
            assert.ok(total(door) > 130, 'the door is not lit: ' + door);
            assert.ok(total(hidden) < 60, 'the light of the door shines through the whale: ' + hidden);
            const lamp = Map_.things.filter(function (t) { return t.art === 'lamp'; }).pop(), pole = [lamp.x + 21, lamp.y - 60, 2, 20], x = lamp.x + 22;
            await b.eval('World.me.whale = WhaleArt.guest();0');
            const behind = await bright({ look: 'night', snow: false, me: { x: x, y: lamp.y - 12 } }, ...pole), alone = await bright({ look: 'night', snow: false, me: { x: x - 90, y: lamp.y - 12 } }, ...pole);
            assert.ok(Math.abs(total(behind) - total(alone)) < 12, 'the whale shines through the pole: ' + behind + ', without it ' + alone);
        });
        await test('behind the statue you still find your whale: the statue gets half see-through', browser, async function () {
            const cup = Map_.things.find(function (t) { return t.art === 'teacup'; }), spot = [cup.x + 60, cup.y - 100, 6, 6], x = cup.x + 60;
            const far = await bright({ look: 'day', snow: false, me: { x: x - 120, y: cup.y } }, ...spot), behind = await bright({ look: 'day', snow: false, me: { x: x, y: cup.y - 70 } }, ...spot), after = await bright({ look: 'day', snow: false, me: { x: x - 120, y: cup.y } }, ...spot);
            assert.notDeepStrictEqual(behind, far);
            assert.deepStrictEqual(after, far, 'it stays see-through');
        });
        await test('behind the lounge too, and at night its lit windows get see-through as well', browser, async function () {
            const roof = [DOOR - 60, FOOT - 250, 20, 10], window = [DOOR - 6, FOOT - 212, 12, 10], behind = { x: DOOR - 50, y: FOOT - 120 }, away = { x: DOOR + 180, y: FOOT - 120 };
            const day = { look: 'day', snow: false }, night = { look: 'night', snow: false };
            const roofAway = await bright(Object.assign({ me: away }, day), ...roof), roofBehind = await bright(Object.assign({ me: behind }, day), ...roof);
            assert.ok(Math.abs(total(roofAway) - total(roofBehind)) > 15, 'the roof hides the whale: ' + roofBehind + ', without it ' + roofAway);
            const lit = await bright(Object.assign({ me: away }, night), ...window), half = await bright(Object.assign({ me: behind }, night), ...window), again = await bright(Object.assign({ me: away }, night), ...window);
            assert.ok(total(lit) > 140, 'the window is not lit: ' + lit);
            assert.ok(total(half) < total(lit) - 25, 'the window stays as bright as before: ' + half + ', before ' + lit);
            assert.deepStrictEqual(again, lit, 'it stays see-through');
            /* and in winter the string of lights that hangs on it: how many spots between two windows have a strong colour? */
            const bulbs = async function (me) { const d = await b.eval('shot(' + JSON.stringify({ look: 'night', snow: true, me: me }) + ',' + [DOOR - 88, FOOT - 229, 56, 26].join() + ')'); let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 130) n++; return n; };
            const solid = await bulbs(away), faint = await bulbs({ x: DOOR + 60, y: FOOT - 120 });
            assert.ok(solid > 60, 'the lights do not shine: ' + solid);
            assert.ok(faint < solid * 0.4, 'the lights stay solid: ' + faint + ' strong spots, before ' + solid);
        });
        await test('the lounge throws a shadow on the lane, a longer one at sunset, and nothing on its left', browser, async function () {
            /* the cobbles repeat every 128 rows: the same stones, once in the shadow and once in the sun */
            const me = { x: DOOR + 60, y: FOOT - 118 }, darker = async function (look, x, w) { const at = { look: look, snow: false, me: me }; return total(await bright(at, x, FOOT - 130, w, 26)) / total(await bright(at, x, FOOT - 130 - 128, w, 26)); };
            const day = await darker('day', DOOR + 150, 60), edge = await darker('day', DOOR + 234, 8), late = await darker('sunset', DOOR + 234, 8);
            assert.ok(day < 0.82 && day > 0.6, 'by day it is ' + day + ' as bright');
            assert.ok(edge > 0.95, 'so far to the right there should be no shadow by day: ' + edge);
            assert.ok(late < 0.86, 'at sunset it should reach that far: ' + late);
        });
        await test('on the steps a whale stands higher', browser, async function () {
            await b.put(DOOR, FOOT + 14); await sleep(400);
            assert.strictEqual((await b.me()).up, 10);
            await b.put(STREET.x, STREET.y); await sleep(400);
            assert.strictEqual((await b.me()).up, 0);
            /* the front of the steps, right below its feet, is free: no blue of the whale there */
            const front = async function (up) { const c = await bright({ look: 'day', snow: false, me: { x: DOOR, y: FOOT + 14, up: up } }, DOOR - 14, FOOT + 7, 28, 6); return c[2] - c[0]; };
            const low = await front(0), high = await front(10);
            assert.ok(low > 30 && high < 0, 'its feet are not on the steps: blue ' + high + ', without going up ' + low);
        });
        await test('all three doors say their name, and the names on the houses stay readable', browser, async function () {
            /* [name, the rows of its letters above the foot of the house] */
            for (const d of LETTERING) {
                const door = Map_.doors.find(function (o) { return o.name === d[0]; });
                await b.put(door.sign.x, door.y + 9);
                const r = JSON.parse(await b.eval('(function (r, c, s) { return JSON.stringify([document.getElementById("door").textContent, r.left + r.width / 2, r.top, r.bottom].concat([' + door.sign.x + ' - c.x, ' + (door.y - d[1]) + ' - c.y, ' + (door.y - d[2]) + ' - c.y].map(function (v) { return v * s; }))); })(document.getElementById("door").getBoundingClientRect(), World.view.paint(World.scene), World.view.size.css)'));
                assert.strictEqual(r[0], 'Enter ' + d[0]);
                assert.ok(Math.abs(r[1] - r[4]) < 3, d[0] + ': the sign is at ' + r[1] + ', the door at ' + r[4]);
                assert.ok(r[3] + RING <= r[5] + 1 || r[2] - RING >= r[6] - 1, d[0] + ': the sign from ' + r[2] + ' to ' + r[3] + ' hides the letters from ' + r[5] + ' to ' + r[6]);
            }
            await b.put(STREET.x, STREET.y);
        });
        await test('the big clock shows the real time where the player is', browser, async function () {
            await b.eval('World.time = World.now;0'); await b.settle();
            const now = await b.eval('(function (d) { return JSON.stringify([World.scene.clock, d.getHours(), d.getMinutes()]); })(new Date())').then(JSON.parse);
            assert.ok(Math.abs(now[0].hour * 60 + now[0].minute - now[1] * 60 - now[2]) <= 1, JSON.stringify(now));
            await b.when(15, 45, [2027, 0, 1]);
            assert.deepStrictEqual(JSON.parse(await b.eval('JSON.stringify(World.scene.clock)')), { hour: 15, minute: 45 });
            await b.when(12, 0);
            /* at three the short hand lies on the right, at nine on the left: by day dark on the pale face, and at night too */
            const c = Art.clocks.neighbour, house = Map_.things.find(function (t) { return t.art === 'neighbour'; }), x = house.x + c[0], y = house.y - Art.size.neighbour[1] + c[1];
            for (const look of ['day', 'night']) {
                const side = async function (hour, dx) { return total(await bright({ look: look, snow: false, clock: { hour: hour, minute: 0 }, me: { x: 420, y: 590 } }, x + dx, y - 1, 3, 2)); };
                const there = [await side(3, 6), await side(9, -8)], empty = [await side(3, -8), await side(9, 6)];
                assert.ok(there.every(function (v) { return v < 70; }) && empty.every(function (v) { return v > 180; }), look + ': hands ' + there + ', beside them ' + empty);
            }
        });
        await test('pigeons fly off when your whale walks up to them', browser, async function () {
            const n = Map_.birds.findIndex(function (d) { return d.kind === 'dove' && d.x < 600; }), at = Map_.birds[n], bird = function () { return b.eval('JSON.stringify(World.scene.birds[' + n + '])').then(JSON.parse); };
            await b.put(at.x - 130, at.y + 20); assert.strictEqual((await bird()).state, 'sit');
            const picture = { look: 'day', snow: false, me: { x: at.x - 130, y: at.y + 20 } }, spot = [at.x - 8, at.y - 10, 16, 10], sits = await bright(picture, ...spot);
            await b.press('ArrowRight', 1000); await sleep(500);
            const now = await bird(); assert.ok(now.state === 'off' && now.high > 10 && now.x > at.x, JSON.stringify(now));
            assert.ok(total(await bright(picture, ...spot)) > total(sits) + 5, 'it is still drawn on its old spot');
            await b.put(STREET.x, STREET.y);
        });
        await test('walking in the snow leaves footprints, on the stones it does not', browser, async function () {
            const from = { x: 230, y: 1090 }, where = [from.x, from.y - 8, 100, 14];
            await b.snow(true); await b.put(from.x, from.y);
            const away = { me: { x: 430, y: 1100 } }, clean = await bright(away, ...where);
            await b.press('ArrowRight', 1100);
            const count = await b.eval('World.scene.prints.list.length'), steps = await bright(away, ...where);
            assert.ok(count >= 4, count + ' prints');
            assert.ok(total(steps) < total(clean) - 1.5, 'you cannot see them: ' + steps + ', before ' + clean);
            await b.snow(null); await b.eval('World.scene.prints.list.length = 0'); await b.press('ArrowLeft', 500);
            assert.strictEqual(await b.eval('World.scene.prints.list.length'), 0);
        });
        await test('your own whale comes by its number', haveFull, async function () {
            await b.click('#who');
            assert.strictEqual(await b.eval('document.getElementById("pick").hidden + " " + document.activeElement.id + " " + document.getElementById("who").getAttribute("aria-expanded")'), 'false number true');
            await b.eval('document.getElementById("number").value = "";0');
            await b.type('6494');
            const before = await b.me(); await b.press('ArrowLeft', 200); assert.strictEqual((await b.me()).x, before.x, 'arrows in the number field must not walk');
            await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
            await b.eval('new Promise(function (ok) { let n = 0; (function look() { if (World.number === 6494 || ++n > 80) ok(); else setTimeout(look, 50); })(); })');
            assert.strictEqual(await b.eval('World.number + " " + document.getElementById("who").textContent.trim() + " " + document.getElementById("pick").hidden'), '6494 Whale #6494 true');
            await b.down('ArrowRight'); await b.settle(); assert.strictEqual((await b.me()).move, 'walk', 'you can walk right away'); await b.up('ArrowRight');
        });
        await test('a number that is no whale, or that does not arrive, gets a clear answer', haveFull, async function () {
            const ask = async function (text) { await b.eval('(function () { document.getElementById("pick").hidden = false; document.getElementById("number").value = "' + text + '"; document.getElementById("pick").requestSubmit(); })()'); await sleep(500); return b.eval('document.getElementById("note").textContent.trim()'); };
            assert.match(await ask('99999'), /0 to 9999/);
            assert.match(await ask(''), /0 to 9999/);
            await b.eval('WhaleArt.SERVERS.splice(1);0');
            assert.match(await ask('77'), /#77/);
            assert.strictEqual(await b.eval('World.number'), 6494, 'the old whale stays');
        });
        await test('next time your whale is there again', haveFull, async function () {
            await b.go(); await sleep(500);
            assert.strictEqual(await b.eval('World.number + " " + document.getElementById("who").textContent.trim()'), '6494 Whale #6494');
        });
        await test('the joystick stays away on a computer with a mouse', browser, async function () { assert.strictEqual(await b.eval('getComputedStyle(document.getElementById("stick")).display'), 'none'); });
        await test('on every window size the town fills it and all buttons fit', browser, async function () {
            for (const s of [[1920, 950, 1], [1536, 730, 1.25], [1024, 600, 1], [2560, 1300, 1], [700, 500, 1.5]]) { await b.size(s[0], s[1], s[2]); await sleep(150); await fits(b, s.join('x')); }
            await b.size(1280, 720, 1);
        });
        /* ---------- zoom ---------- */
        const pixel = function () { return b.eval('World.view.size.pixel + (World.scene.zoom === World.view.size.pixel ? "" : " moving")'); };
        await test('zoom: Z goes to the next view and round again, the wheel and the buttons go in and out', browser, async function () {
            await b.put(STREET.x, STREET.y);
            assert.strictEqual(await pixel(), '2');
            for (const p of ['1', '4', '2']) { await b.press('KeyZ', 30); await b.still(); assert.strictEqual(await pixel(), p); }
            await b.wheel(100); assert.strictEqual(await pixel(), '1'); await sleep(200);
            await b.wheel(-100); assert.strictEqual(await pixel(), '2'); await sleep(200);
            await b.wheel(-100); assert.strictEqual(await pixel(), '4');
            const off = function () { return b.eval('["closer", "further"].map(function (id) { return document.getElementById(id).disabled; }).join()'); };
            assert.strictEqual(await off(), 'true,false', 'closer than close: that button rests');
            await b.click('#further'); await b.still(); assert.strictEqual(await pixel() + ' ' + await off(), '2 false,false');
            await b.click('#further'); await b.still(); assert.strictEqual(await pixel() + ' ' + await off(), '1 false,true');
            await b.click('#closer'); await b.still(); assert.strictEqual(await pixel(), '2');
            await b.press('KeyZ', 30); await b.still(); assert.strictEqual(await pixel(), '1', 'Z still works after a click on a button');
            await b.down('ArrowRight'); await b.settle(); assert.strictEqual((await b.me()).move, 'walk', 'and so do the arrow keys'); await b.up('ArrowRight');
            await b.view('normal');
        });
        await test('zoom: two fingers on a touchpad (Ctrl and the wheel) zoom the game and not the page', browser, async function () {
            const before = await b.eval('window.devicePixelRatio + " " + window.innerWidth');
            await b.wheel(-100, 640, 400, true); assert.strictEqual(await pixel(), '4');
            assert.strictEqual(await b.eval('window.devicePixelRatio + " " + window.innerWidth + " " + window.visualViewport.scale'), before + ' 1');
            await b.view('normal');
        });
        await test('zoom: Z does nothing while you type', browser, async function () {
            await b.click('#who'); assert.strictEqual(await b.eval('document.activeElement.id'), 'number');
            await b.press('KeyZ', 30); await b.still(); assert.strictEqual(await pixel(), '2');
            await b.eval('(function () { const t = document.createElement("textarea"); t.id = "chat"; document.body.appendChild(t); t.focus(); })()');
            await b.press('KeyZ', 30); await b.still(); assert.strictEqual(await pixel(), '2', 'a chat field');
            await b.eval('document.getElementById("chat").remove(); document.getElementById("pick").hidden = true;0');
        });
        await test('zoom: the glide is smooth and your whale keeps its place on the screen', browser, async function () {
            await b.put(930, 700);
            const seen = JSON.parse(await b.eval('new Promise(function (ok) { const all = []; World.zoom.by(1); (function next() { const s = World.view.size, c = World.view.cam; all.push([World.scene.zoom, s.left + (World.me.x - c.x) * s.css, s.top + (World.me.y - c.y) * s.css]); if (all.length > 60 || (all.length > 3 && World.scene.zoom === 4)) ok(JSON.stringify(all)); else requestAnimationFrame(next); })(); })'));
            assert.ok(seen.length > 8, 'only ' + seen.length + ' pictures');
            seen.forEach(function (s) { assert.ok(Math.abs(s[1] - 640) <= 3 && Math.abs(s[2] - seen[0][2]) <= 4, 'the whale jumps: ' + s + ', at first ' + seen[0]); });
            await b.view('normal');
        });
        await test('zoom: every pixel stays sharp and equally big, in all three views', browser, async function () {
            await b.put(1230, 700);
            for (const v of [['far', 1], ['normal', 2], ['close', 4]]) {
                await b.view(v[0]);
                const p = await b.screen(), n = v[1]; let mixed = 0;
                /* blocks of n x n screen pixels in the middle of the picture, away from the buttons: one colour each */
                for (let y = 120; y < 560; y += n) for (let x = 200; x < 1000; x += n) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (p.get(x + i, y + j) !== p.get(x, y)) mixed++;
                const seen = await b.eval('(function (c) { const r = c.getBoundingClientRect(); return [r.left, r.top, r.width / c.width, r.height / c.height].join(); })(document.getElementById("town"))');
                assert.strictEqual(seen, '0,0,' + n + ',' + n);
                assert.strictEqual(mixed, 0, v[0] + ': ' + mixed + ' pixels are not like the rest of their block');
            }
            await b.view('normal');
        });
        await test('zoom: signs and buttons keep their size, and at every door the sign hides neither the letters nor the whale', browser, async function () {
            const sizes = new Set();
            for (const v of ['far', 'normal', 'close']) {
                await b.view(v);
                for (const d of LETTERING) {
                    const door = Map_.doors.find(function (o) { return o.name === d[0]; });
                    await b.put(door.sign.x, door.y + 9); await sleep(260);
                    const r = JSON.parse(await b.eval('(function (r, s, c) { const at = function (y) { return s.top + (y - c.y) * s.css; }; return JSON.stringify({ size: [document.getElementById("door"), document.getElementById("closer"), document.getElementById("who")].map(function (e) { return e.offsetWidth + "x" + e.offsetHeight; }).slice(1).join(), high: r.height, top: r.top, bottom: r.bottom, middle: r.left + r.width / 2, door: s.left + (' + door.sign.x + ' - c.x) * s.css, a: at(' + (door.y - d[1]) + '), b: at(' + (door.y - d[2]) + '), hat: at(World.me.y - World.me.up - ' + HIGH + ') }); })(document.getElementById("door").getBoundingClientRect(), World.view.size, World.view.cam)'));
                    sizes.add(r.size + ' ' + r.high);
                    const what = v + ', ' + d[0] + ': ' + JSON.stringify(r);
                    assert.ok(Math.abs(r.middle - r.door) < 3, what);
                    assert.ok(r.top >= 0, 'above the screen: ' + what);
                    assert.ok(Math.min(r.bottom + RING, r.b) - Math.max(r.top - RING, r.a) <= 2, 'on the letters: ' + what);
                    assert.ok(r.bottom + RING <= r.hat + 1, 'on the whale: ' + what);
                }
            }
            assert.strictEqual(sizes.size, 1, Array.from(sizes).join(' | '));
            await b.view('normal'); await b.put(STREET.x, STREET.y);
        });
        await test('zoom: the ground of the far view is ready before you zoom out, and no piece of it is painted twice', browser, async function () {
            await b.size(1536, 730, 1.25); await b.view('normal'); await b.put(930, 1032);
            /* every piece of the ground is a canvas of its own: count the new ones */
            await b.eval('window.made = 0; (function (real) { document.createElement = function (name) { if (name === "canvas") made++; return real.call(document, name); }; })(document.createElement);0');
            /* waits until 40 pictures in a row needed nothing new */
            const quiet = function () { return b.eval('new Promise(function (ok, no) { let was = made, n = 0, all = 0; (function next() { if (++all > 1500) { no(new Error("it goes on painting: " + made)); return; } if (made === was) n++; else { was = made; n = 0; } if (n > 40) ok(made); else requestAnimationFrame(next); })(); })'); };
            await quiet(); await b.eval('made = 0;0');
            await b.view('far'); await b.settle();
            const zoomed = await b.eval('made');
            for (const at of [[60, 700], [1800, 1100], [930, 300], [930, 1032]]) await b.put(at[0], at[1]);
            const walked = await b.eval('made');
            assert.ok(zoomed <= 2 && walked <= 6, zoomed + ' new pictures after zooming out, ' + walked + ' after a walk');
            await b.size(1280, 720, 1); await b.view('normal'); await b.put(STREET.x, STREET.y);
        });
        await test('zoom: next time the view is the same', browser, async function () {
            await b.view('far'); await b.press('KeyZ', 30); await b.still(); assert.strictEqual(await b.eval('World.zoom.level()'), 'close');
            await b.go(); await b.settle();
            assert.strictEqual(await b.eval('World.zoom.level() + " " + World.view.size.pixel'), 'close 4');
            await b.view('normal'); await b.click('#further'); await b.still(); await b.click('#closer'); await b.still();
            await b.go(); assert.strictEqual(await b.eval('World.zoom.level()'), 'normal');
        });
        await test('the page asks nothing from outside but the fonts and the whale', browser, async function () {
            b.asked.forEach(function (url) { assert.match(url, /^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|ipfs\.filebase\.io|ipfs2\.seadn\.io|gateway\.pinata\.cloud)\//); });
        });
        await test('and all that time there was no error', browser, async function () { assert.deepStrictEqual(b.errors, []); });
    }

    /* the town covers the window, nothing scrolls, and the buttons are inside and beside each other (they may share an outline) */
    async function fits(b, what) {
        const r = JSON.parse(await b.eval('(function () { const box = function (e) { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }; const shown = function (e) { return getComputedStyle(e).display !== "none" && !e.hidden; };'
            + 'return JSON.stringify({ w: innerWidth, h: innerHeight, scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight], town: box(document.getElementById("town")), all: Array.from(document.querySelectorAll(".Bar button, .Stick, .Zoom button")).filter(function (e) { return shown(e) && e.getClientRects().length; }).map(function (e) { return [e.textContent.trim() || "joystick"].concat(box(e)); }) }); })()'));
        assert.ok(r.town[0] === 0 && r.town[1] === 0 && r.town[2] >= r.w - 0.5 && r.town[3] >= r.h - 0.5, what + ': the town is ' + r.town);
        assert.ok(r.scroll[0] <= r.w && r.scroll[1] <= r.h, what + ' scrolls: ' + r.scroll);
        r.all.forEach(function (a, i) {
            assert.ok(a[1] >= 0 && a[2] >= 0 && a[3] <= r.w && a[4] <= r.h, what + ': ' + a[0] + ' is outside, ' + a.slice(1));
            r.all.slice(i + 1).forEach(function (c) { assert.ok(a[3] <= c[1] + 2.5 || c[3] <= a[1] + 2.5 || a[4] <= c[2] + 2.5 || c[4] <= a[2] + 2.5, what + ': ' + a[0] + ' and ' + c[0] + ' overlap'); });
        });
        return r;
    }

    async function onPhone(b) {
        await test('phone: the page opens, with a joystick', browser, async function () {
            await sleep(300);
            assert.deepStrictEqual(b.errors, []);
            assert.notStrictEqual(await b.eval('getComputedStyle(document.getElementById("stick")).display'), 'none');
        });
        const middle = async function () { return JSON.parse(await b.eval('(function (r) { return JSON.stringify([r.left + r.width / 2, r.top + r.height / 2, r.width]); })(document.getElementById("stick").getBoundingClientRect())')); };
        await test('phone: a finger on the joystick walks that way, and stops when you let go', browser, async function () {
            await b.put(STREET.x, STREET.y);
            const m = await middle();
            await b.touch('touchStart', m[0], m[1]); await b.touch('touchMove', m[0] + 48, m[1]); await sleep(500);
            const on = await b.me();
            await b.touch('touchEnd'); await b.settle();
            const off = await b.me(); await sleep(150);
            assert.ok(on.x > STREET.x + 25 && on.x < STREET.x + 90 && Math.abs(on.y - STREET.y) < 1 && on.move === 'walk', JSON.stringify(on));
            assert.strictEqual(off.move, 'idle');
            assert.strictEqual((await b.me()).x, off.x);
        });
        await test('phone: pushed a little it walks slower, and the finger may leave the joystick', browser, async function () {
            await b.put(STREET.x, STREET.y);
            const m = await middle();
            await b.touch('touchStart', m[0], m[1]); await b.touch('touchMove', m[0], m[1] + 24); await sleep(500);
            const slow = await b.me();
            await b.touch('touchMove', m[0] + 200, m[1] - 100); await sleep(300);
            const far = await b.me();
            await b.touch('touchEnd');
            assert.ok(slow.y > STREET.y + 6 && slow.y < STREET.y + 40, 'slow: ' + slow.y + ', from ' + STREET.y);
            assert.ok(far.x > slow.x + 15, 'the finger left and it stopped');
        });
        await test('phone: the sign at the door leaves the name of the lounge free', browser, async function () {
            await b.put(DOOR, FOOT + 8); await sleep(400);
            const me = await b.me(), at = JSON.parse(await b.eval('(function (r, c) { return JSON.stringify([r.top, (' + LETTERS + ' - c.y) * World.view.size.css, r.bottom, (' + (me.y - me.up - HIGH) + ' - c.y) * World.view.size.css]); })(document.getElementById("door").getBoundingClientRect(), World.view.paint(World.scene))'));
            assert.ok(at[0] - RING >= at[1], 'the sign begins at ' + (at[0] - RING) + ', the letters of the lounge end at ' + at[1]);
            assert.ok(at[2] + RING <= at[3] + 1, 'the sign ends at ' + at[2] + ', a tall hat begins at ' + at[3]);
        });
        await test('phone: the buttons work with a finger', browser, async function () {
            const at = JSON.parse(await b.eval('(function (r) { return JSON.stringify([r.left + r.width / 2, r.top + r.height / 2]); })(document.getElementById("who").getBoundingClientRect())'));
            for (const open of [true, false]) { await b.touch('touchStart', at[0], at[1]); await b.touch('touchEnd'); await b.settle(); assert.strictEqual(await b.eval('!document.getElementById("pick").hidden'), open); }
        });
        await test('phone: a tap opens the door, and the sign is big enough for a finger', browser, async function () {
            await b.put(DOOR, FOOT + 9); await sleep(400);
            /* so far around its middle a finger still hits it */
            const hit = await b.eval('(function (r) { const x = r.left + r.width / 2, y = r.top + r.height / 2; return [[0, 0], [0, -21], [0, 21], [-60, 0], [60, 0]].every(function (d) { const e = document.elementFromPoint(x + d[0], y + d[1]); return e && e.id === "enter"; }); })(document.getElementById("door").getBoundingClientRect())');
            assert.strictEqual(hit, true, 'the area for a finger is lower than 42');
            assert.strictEqual(await b.eval('document.getElementById("enter").href.split("/").pop()'), 'poker.html');
            await b.eval('document.getElementById("enter").addEventListener("click", function (e) { window.tapped = true; e.preventDefault(); }, { once: true });0');
            const at = JSON.parse(await b.eval('(function (r) { return JSON.stringify([r.left + r.width / 2, r.top + r.height / 2]); })(document.getElementById("door").getBoundingClientRect())'));
            await b.touch('touchStart', at[0], at[1]); await b.touch('touchEnd'); await b.settle(); assert.strictEqual(await b.eval('window.tapped'), true);
            await b.put(STREET.x, STREET.y);
        });
        await test('phone: less motion is respected', browser, async function () { assert.strictEqual(await b.eval('World.scene.calm'), true); });
        await test('phone: all buttons are big enough for a finger, on every phone and on its side', browser, async function () {
            for (const s of [[390, 700, 3], [360, 560, 2], [412, 780, 2.625], [430, 800, 3], [320, 480, 2], [844, 330, 3], [667, 300, 2]]) {
                await b.size(s[0], s[1], s[2], true); await sleep(150);
                const r = await fits(b, s.join('x'));
                r.all.forEach(function (a) { assert.ok(a[4] - a[2] >= 40 && a[3] - a[1] >= 40, s.join('x') + ': ' + a[0] + ' is ' + Math.round(a[3] - a[1]) + 'x' + Math.round(a[4] - a[2])); });
            }
        });
        await test('phone: two fingers zoom the game, not the page', browser, async function () {
            await b.size(390, 664, 3, true); await sleep(200); await b.view('normal');
            const around = function (far) { return [[195 - far, 250], [195 + far, 250]]; }, size = function () { return b.eval('World.view.size.css.toFixed(2) + " " + window.visualViewport.scale + " " + window.innerWidth'); };
            assert.strictEqual(await size(), '1.00 1 390');
            await b.fingers('touchStart', around(50)); await b.fingers('touchMove', around(55)); await b.fingers('touchMove', around(65)); await b.settle();
            assert.strictEqual(await size(), '1.30 1 390', 'it follows the fingers');
            await b.fingers('touchEnd', []); await b.still();
            assert.strictEqual(await size(), '1.67 1 390'); assert.strictEqual(await b.eval('World.zoom.level()'), 'close');
            await b.fingers('touchStart', around(150)); for (const far of [120, 80, 50, 30]) await b.fingers('touchMove', around(far)); await b.fingers('touchEnd', []); await b.still();
            assert.strictEqual(await size(), '0.67 1 390'); assert.strictEqual(await b.eval('World.zoom.level()'), 'far');
            /* also when the fingers are on a button */
            await b.eval('document.getElementById("who").style.cssText = "position:fixed;left:20px;top:200px;width:350px;height:200px";0');
            await b.fingers('touchStart', around(40)); for (const far of [60, 90, 130]) await b.fingers('touchMove', around(far)); await b.fingers('touchEnd', []); await sleep(100);
            assert.strictEqual(await b.eval('window.visualViewport.scale'), 1, 'the page got bigger');
            await b.eval('document.getElementById("who").style.cssText = ""; document.getElementById("pick").hidden = true;0');
            await b.view('normal');
        });
        await test('phone: one finger on the joystick and one on the town is no zoom', browser, async function () {
            const m = await middle();
            await b.fingers('touchStart', [[m[0] + 40, m[1]]]); await b.fingers('touchStart', [[m[0] + 40, m[1]], [250, 200]]); await b.fingers('touchMove', [[m[0] + 48, m[1]], [330, 120]]); await b.settle();
            assert.strictEqual(await b.eval('World.scene.zoom'), 3); assert.strictEqual((await b.me()).move, 'walk');
            await b.fingers('touchEnd', []); await b.settle();
        });
        await test('phone: + and - are big enough, and never on the joystick, on the whale or on the sign at a door', browser, async function () {
            for (const s of [[390, 664, 3], [360, 560, 2], [360, 700, 2], [430, 800, 3], [844, 330, 3], [667, 300, 2]]) {
                await b.size(s[0], s[1], s[2], true); await sleep(120);
                for (const v of ['far', 'normal', 'close']) {
                    await b.view(v);
                    /* in both lower corners of the square, on the right side, and at the three doors */
                    for (const at of [[1890, 1148], [30, 1148], [1890, 640], [1690, 1148]].concat(Map_.doors.map(function (d) { return [d.sign.x, d.y + 9]; }))) {
                        await b.put(at[0], at[1]);
                        const r = JSON.parse(await b.eval('(function () { const box = function (e) { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }, s = World.view.size, c = World.view.cam, x = s.left + (World.me.x - c.x) * s.css, y = s.top + (World.me.y - World.me.up - c.y) * s.css; return JSON.stringify({ all: ["closer", "further"].map(function (id) { return box(document.getElementById(id)); }), not: { joystick: box(document.getElementById("stick")), whale: [x - 23 * s.css, y - 86 * s.css, x + 23 * s.css, y], sign: document.getElementById("door").hidden ? [0, 0, 0, 0] : box(document.getElementById("door")) } }); })()'));
                        r.all.forEach(function (a) {
                            assert.ok(a[2] - a[0] >= 44 && a[3] - a[1] >= 44, 'only ' + (a[2] - a[0]) + ' x ' + (a[3] - a[1]));
                            Object.keys(r.not).forEach(function (k) { const c = r.not[k]; assert.ok(a[2] <= c[0] || c[2] <= a[0] || a[3] <= c[1] || c[3] <= a[1], s.join('x') + ' ' + v + ' at ' + at + ': a button at ' + a.map(Math.round) + ' is on the ' + k + ' at ' + c.map(Math.round)); });
                        });
                    }
                }
            }
            await b.size(390, 700, 3, true); await sleep(120); await b.view('normal'); await b.put(STREET.x, STREET.y);
        });
        await test('phone: no errors', browser, async function () { assert.deepStrictEqual(b.errors, []); });
    }

    /* as visitors get it: under a name that is not of a home network */
    async function onSite() {
        const b = await open({ w: 1280, h: 720, dpr: 1, flags: ['--host-resolver-rules=MAP whales.example 127.0.0.1'] });
        try {
            await b.go(AWAY);
            await test('visitors of the real site get no test panel, and their browser does not even ask for it', browser, async function () {
                assert.strictEqual(await b.eval('location.hostname'), 'whales.example'); await sleep(300);
                assert.strictEqual(await b.eval('!!document.getElementById("test") + " " + performance.getEntriesByType("resource").some(function (r) { return /try\\.js/.test(r.name); })'), 'false false');
                assert.deepStrictEqual(b.errors, []);
            });
        } finally { await b.close(); }
    }

    /* The doors open real pages of the site. They ask the internet for a lot, and all of it is answered here: nothing leaves this computer. */
    async function throughDoors() {
        const b = await open({ w: 1280, h: 720, dpr: 1 });
        const where = async function (name) { for (let i = 0; i < 100; i++) { if ((await b.eval('location.pathname').catch(function () { return ''; })) === name) return; await sleep(50); } throw new Error('not on ' + name + ' but on ' + await b.eval('location.pathname')); };
        const back = async function () { await b.eval('history.back();0'); await where('/world/'); await b.eval('World.ready.then(function () {})'); await b.settle(); };
        const enter = function () { return b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }); };
        const spot = function (d) { return { x: d.back.x, y: d.back.y }; };
        const sign = function () { return b.eval('document.getElementById("door").hidden ? "" : document.getElementById("door").textContent.trim()'); };
        try {
            await b.go();
            await test('doors: Enter opens the real game, and when you come back you stand at the same door', browser, async function () {
                for (const d of Map_.doors) {
                    await b.put(d.back.x, d.back.y); assert.strictEqual(await sign(), 'Enter ' + d.name);
                    await enter(); await where('/' + d.page); await back();
                    let me = await b.me(); assert.deepStrictEqual({ x: me.x, y: me.y }, spot(d), d.name); assert.strictEqual(await sign(), 'Enter ' + d.name);
                    /* also when the browser has to load the game again */
                    await b.go(); me = await b.me(); assert.deepStrictEqual({ x: me.x, y: me.y }, spot(d), d.name + ' after loading again'); assert.strictEqual(me.up, Map_.up(d.back.x, d.back.y));
                }
            });
            await test('doors: a click on the sign opens it too, and the keys do not walk on by themselves afterwards', browser, async function () {
                const d = Map_.doors[2]; await b.put(d.back.x, d.back.y);
                await b.down('ArrowDown'); await b.eval('World.me.x = ' + d.back.x + '; World.me.y = ' + d.back.y + ';0');
                await b.click('#enter').catch(function () {}); await where('/' + d.page); await b.up('ArrowDown'); await back();
                const a = await b.me(); await sleep(250); assert.deepStrictEqual(await b.me().then(function (m) { return [m.x, m.y, m.move]; }), [a.x, a.y, 'idle']);
            });
            await test('doors: walk away, and next time you start in front of the fountain again', browser, async function () {
                await b.go(); assert.strictEqual((await b.me()).x, Map_.doors[2].back.x);
                await b.press('ArrowDown', 700); assert.strictEqual(await sign(), '');
                await b.go(); const me = await b.me(); assert.deepStrictEqual([me.x, me.y], [Map_.start.x, Map_.start.y]);
            });
            await test('doors: Enter away from a door, in the number field or on a button opens nothing, but after a click on a button it does', browser, async function () {
                const d = Map_.doors[0];
                await enter(); await b.settle(); assert.strictEqual(await b.eval('location.pathname'), '/world/');
                await b.put(d.back.x, d.back.y); await b.click('#who'); await b.eval('document.getElementById("number").value = "";0');
                await enter(); await sleep(200); assert.strictEqual(await b.eval('location.pathname'), '/world/', 'while typing a number');
                await b.eval('document.getElementById("pick").hidden = true; document.getElementById("closer").focus();0');
                await enter(); await sleep(200); assert.strictEqual(await b.eval('location.pathname'), '/world/', 'with the keyboard on the + button');
                await b.view('normal'); await b.click('#closer'); await b.still(); await enter(); await where('/' + d.page);
            });
        } finally { await b.close(); }
    }

    /* New Year. eve: a time on 31 December, day: one on 1 January */
    async function newYear() {
        const b = await open({ w: 1280, h: 720, dpr: 1 });
        const eve = function (h, m, s, ms) { return b.when(h, m, [2026, 11, 31], s, ms); }, day = function (h, m, s, ms) { return b.when(h, m, [2027, 0, 1], s, ms); };
        const dressed = async function () { for (let i = 0; i < 100; i++) { if (await b.eval('!!World.scene.party && World.town !== WorldMap')) return; await sleep(30); } throw new Error('no party after 3 seconds'); };
        const shows = async function () { return JSON.parse(await b.eval('JSON.stringify(["count", "wish"].map(function (id) { const e = document.getElementById(id); return e.hidden ? "" : e.textContent; }))')); };
        const fetched = function () { return b.eval('performance.getEntriesByType("resource").some(function (r) { return /party\\.png/.test(r.name); })'); };
        const S = { x: Map_.open.x, y: Map_.open.y - 58 };           /* the foot of the 2027, in the middle */
        try {
            await b.go(); await b.eval(FREEZE);
            await test('new year: on every other day there is nothing of it, and nothing of it is fetched', browser, async function () {
                assert.strictEqual(await fetched(), false); assert.strictEqual(await b.eval('World.scene.party'), null); assert.strictEqual(await b.eval('World.town === WorldMap'), true);
                assert.deepStrictEqual(await shows(), ['', '']);
            });
            await test('new year: on the evening of 31 December 2027 stands on the round floor and shines, and you walk round it', browser, async function () {
                await b.put(S.x, S.y - 4);
                const light = 'shot({ look: "night", snow: true, me: { x: ' + S.x + ', y: ' + (S.y + 60) + ' } }, ' + (S.x - 160) + ', ' + (S.y - 110) + ', 320, 100).reduce(function (n, v, i, d) { return n + (i % 4 === 0 && v > 200 && d[i + 1] > 120 ? 1 : 0); }, 0)';
                const before = await b.eval(light);
                await eve(20, 0); await dressed(); await b.settle();
                const me = await b.me();
                assert.ok(me.y > S.y + 1 && me.y < S.y + 30 && Math.abs(me.x - S.x) < 2, 'who stood there is now at ' + me.x + ',' + me.y);
                assert.ok(await b.eval(light) > before + 4000, 'only ' + (await b.eval(light) - before) + ' bright spots more');
                await b.press('ArrowUp', 500);
                assert.ok((await b.me()).y > S.y, 'it walks through the numbers');
                await b.put(S.x, S.y + 100); await b.press('ArrowDown', 300); assert.ok((await b.me()).y > S.y + 115, 'it cannot walk away');
            });
            await test('new year: the countdown runs from 10 to 1, and at midnight comes the wish', browser, async function () {
                await eve(23, 59, 49, 900); assert.deepStrictEqual(await shows(), ['', '']);
                for (const n of [10, 9, 5, 2, 1]) { await eve(23, 59, 60 - n, 300); assert.deepStrictEqual(await shows(), [String(n), '']); }
                await day(0, 0, 0, 40); assert.deepStrictEqual(await shows(), ['', 'Happy New Year 2027!']);
                await day(0, 0, 9); assert.deepStrictEqual(await shows(), ['', 'Happy New Year 2027!']);
                await day(0, 0, 30); assert.deepStrictEqual(await shows(), ['', '']);
            });
            await test('new year: neither the countdown nor the wish hides your whale or a button, on every screen and in every view', browser, async function () {
                for (const s of [[1280, 720, 1], [1920, 950, 1], [390, 664, 3], [360, 560, 2], [430, 800, 3], [844, 330, 3], [667, 300, 2]]) {
                    await b.size(s[0], s[1], s[2], s[0] < 900); await b.eval('document.body.classList.toggle("has-touch", ' + (s[0] < 900) + ');0'); await b.put(Map_.start.x, Map_.start.y);
                    for (const v of ['far', 'normal', 'close']) {
                        await b.view(v);
                        for (const t of [[() => eve(23, 59, 50, 500), 'count'], [() => day(0, 0, 3), 'wish']]) {
                            await t[0](); await sleep(260);
                            const r = JSON.parse(await b.eval('(function () { const s = World.view.size, c = World.view.cam, e = document.getElementById("' + t[1] + '"), g = document.createRange(); g.selectNodeContents(e); const box = function (r) { return [r.left, r.top, r.right, r.bottom].map(Math.round); }, wide = g.getBoundingClientRect(), high = e.getBoundingClientRect(); return JSON.stringify({ at: box({ left: wide.left, right: wide.right, top: high.top, bottom: high.bottom }), whale: Math.round(s.left + (World.me.x - c.x) * s.css), half: 24 * s.css, head: Math.round(s.top + (World.me.y - 86 - c.y) * s.css), size: parseFloat(getComputedStyle(e).fontSize), others: ["who", "test", "closer", "further", "stick"].filter(function (id) { return document.getElementById(id); }).map(function (id) { return [id].concat(box(document.getElementById(id).getBoundingClientRect())); }) }); })()'));
                            const what = s.join('x') + ' ' + v + ' ' + t[1] + ' ' + JSON.stringify(r.at);
                            assert.ok(r.at[0] >= 0 && r.at[2] <= s[0] && r.at[1] >= 0, what + ' is not on the screen');
                            assert.ok(r.at[3] <= r.head + 4 || r.at[2] <= r.whale - r.half || r.at[0] >= r.whale + r.half, what + ' lies on the whale, whose head begins at ' + r.head);
                            r.others.forEach(function (o) { assert.ok(r.at[2] <= o[1] || o[3] <= r.at[0] || r.at[3] <= o[2] || o[4] <= r.at[1], what + ' lies on ' + o); });
                            assert.ok(r.size >= (t[1] === 'count' ? 56 : 26), what + ' is only ' + r.size + ' high');
                        }
                    }
                }
                await b.size(1280, 720, 1); await b.eval('document.body.classList.remove("has-touch");0'); await b.view('normal');
            });
            await test('new year: after midnight there are fireworks over the square, before it there are none', browser, async function () {
                /* what is different on the picture when the party has got to that moment */
                const other = function (ms) { return b.eval('(function () { const at = { look: "night", snow: false, me: { x: 930, y: 1032 } }, a = shot(Object.assign({ party: null }, at), 700, 700, 460, 380), c = shot(Object.assign({ party: { ms: ' + ms + ' } }, at), 700, 700, 460, 380); let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - c[i]) + Math.abs(a[i + 1] - c[i + 1]) + Math.abs(a[i + 2] - c[i + 2]) > 150) n++; return n; })()'); };
                assert.strictEqual(await other(-3000), 0);
                let most = 0;
                for (let ms = 20000; ms < 26000; ms += 500) most = Math.max(most, await other(ms));
                assert.ok(most > 120, 'only ' + most + ' spots');
            });
            await test('new year: on 2 January everything is as before', browser, async function () {
                await b.when(0, 1, [2027, 0, 2]); await b.settle();
                assert.strictEqual(await b.eval('World.scene.party'), null); assert.strictEqual(await b.eval('World.town === WorldMap'), true);
                await b.put(S.x, S.y + 30); await b.press('ArrowUp', 700); assert.ok((await b.me()).y < S.y - 12, 'something invisible is still there');
            });
            await test('new year: the test panel has a button for every moment of it', browser, async function () {
                await b.click('#test');
                const press = async function (name) { await b.eval('[...document.querySelectorAll("#test-panel button")].find(function (x) { return x.textContent === ' + JSON.stringify(name) + '; }).click();0'); await b.settle(); return b.eval('World.time().getDate() + "." + (World.time().getMonth() + 1) + ". " + World.time().getHours() + ":" + World.time().getMinutes() + ":" + World.time().getSeconds()'); };
                assert.match(await press('31 Dec, evening'), /^31\.12\. 20:/);
                assert.match(await press('15 seconds to midnight'), /^31\.12\. 23:59:4[56]/); await dressed();
                assert.match(await press('Just after midnight'), /^1\.1\. 0:0:/); assert.strictEqual((await shows())[1], 'Happy New Year 2027!');
                assert.match(await press('1 Jan, evening'), /^1\.1\. (18|19|20|21|22):/);
                assert.strictEqual(await b.eval('[...document.querySelectorAll("#test-panel button[aria-pressed=true]")].map(function (x) { return x.textContent; }).join()'), '1 Jan, evening,Snow by date,Only me');
                await press('Real time'); assert.strictEqual(await b.eval('World.time === World.now'), true);
                await b.click('#test');
            });
            await test('new year: who opens the page that evening sees the lights from the first picture on', browser, async function () {
                const s = await b.send('Page.addScriptToEvaluateOnNewDocument', { source: '(function () { const Real = Date, more = new Real(2026, 11, 31, 21, 0).getTime() - Real.now(); window.Date = class extends Real { constructor() { if (arguments.length) super(...arguments); else super(Real.now() + more); } static now() { return Real.now() + more; } }; })();' });
                await b.go(base, true);
                assert.strictEqual(await b.eval('!!World.scene.party && World.town !== WorldMap'), true); assert.strictEqual(await fetched(), true);
                await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: s.identifier });
            });
            await test('new year: when its picture does not arrive the game goes on, with the countdown', browser, async function () {
                await b.send('Network.enable'); await b.send('Network.setCacheDisabled', { cacheDisabled: true }); await b.send('Network.setBlockedURLs', { urls: ['*party.png*'] });
                await b.go(); await eve(23, 59, 57, 500); await sleep(300);
                assert.deepStrictEqual(await shows(), ['3', '']); assert.strictEqual(await b.eval('World.town === WorldMap'), true);
                await b.put(STREET.x, STREET.y); await b.press('ArrowRight', 200); assert.ok((await b.me()).x > STREET.x + 5);
                await b.send('Network.setBlockedURLs', { urls: [] });
            });
            await test('new year: no errors', browser, async function () { assert.deepStrictEqual(b.errors, []); });
        } finally { await b.close(); }
    }

    setTimeout(function () { console.log('FAIL  the tests take longer than 100 seconds'); process.exit(1); }, 100000).unref();
    if (browser) await Promise.all([computer(), phone(), onSite(), throughDoors(), newYear()]);
    console.log('\n' + passed + ' passed, ' + failed + ' failed' + (skipped ? ', ' + skipped + ' skipped' : ''));
    server.close();
    setTimeout(function () { process.exit(failed ? 1 : 0); }, 1400);
})();
