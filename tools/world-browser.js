/* ============================================================
   Whale World — a browser without a window, for the tests of the page.

       const B = require('./world-browser.js');
       await B.serve();                              the page, from a small server on this computer
       const b = await B.open({ w: 1280, h: 720 });  Edge; b.go(), b.press('ArrowUp', 300), b.click('#who') ...

   Nothing goes to the internet: what the page asks from outside is
   answered here, and written down in b.asked.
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

const ROOT = path.join(__dirname, '..');
const FULL = path.join(P.DIR, 'full');
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
const sleep = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };

/* ---------- the page ---------- */

const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer(function (req, res) {
    const file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    const answer = function () { res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'text/plain' }); res.end(fs.readFileSync(file)); };
    if (site.late && !req.url.startsWith('/world/')) setTimeout(answer, site.late); else answer();
});
/* where the page is: base, on this computer; away: the same server under a name like that of a real site.
   late: so many ms everything outside of world/ takes, like the games behind the doors on a slow connection */
const site = { base: '', away: '', late: 0 };

/* what the page asks from outside: whales 5969 and 6494 are there, nothing else is. A test with more whales has its own
   answer in site.outside. */
function outside(url) {
    const other = site.outside && site.outside(url);
    if (other) return other;
    const parts = new URL(url).pathname.split('/').filter(Boolean), last = parts[parts.length - 1];
    if (!url.includes('ipfs')) return P.font(url) || { code: 200, type: 'text/css', body: '' };    /* the letters of the site, see world-pictures.js */
    if (last.startsWith('picture-of-')) return { code: 200, type: 'image/png', body: fs.readFileSync(path.join(FULL, last.slice(11) + '.png')) };
    const file = path.join(FULL, last + '.json');
    if (!fs.existsSync(file)) return { code: 404, type: 'text/plain', body: 'no such whale' };
    return { code: 200, type: 'application/json', body: JSON.stringify(Object.assign(JSON.parse(fs.readFileSync(file, 'utf8')), { image: 'ipfs://picture-of-' + last })) };
}

/* ---------- a browser without a window ----------
   o: { w, h, dpr, phone, calm, flags, own: the address of another server than ours } */
async function open(o) {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'whale-page-')), portFile = path.join(home, 'DevToolsActivePort');
    const edge = spawn(EDGE, ['--headless=new', '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-audio-output', '--user-data-dir=' + home].concat(o.flags || [], 'about:blank'), { stdio: 'ignore' });
    for (let i = 0; i < 150 && !fs.existsSync(portFile); i++) await sleep(60);
    await sleep(60);
    const port = Number(fs.readFileSync(portFile, 'utf8').split('\n')[0]);
    const page = (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find(function (p) { return p.type === 'page'; });
    const ws = new WebSocket(page.webSocketDebuggerUrl), waiting = new Map(), errors = [], asked = [];
    await new Promise(function (ok, no) { ws.onopen = ok; ws.onerror = no; });
    const own = o.own ? [o.own] : [site.base, site.away];           /* these addresses really open, everything else is answered here */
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
            if (own.some(function (o) { return o && url.startsWith(o); }) || /^(data|blob):/.test(url)) { send('Fetch.continueRequest', { requestId: d.params.requestId }).catch(function () {}); return; }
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
        return send('Input.dispatchKeyEvent', { type: type, code: code, key: letter, windowsVirtualKeyCode: CODES[code] || code.charCodeAt(3), text: code === 'Enter' && type === 'keyDown' ? '\r' : undefined });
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
            await send('Page.navigate', { url: (address || site.base) + 'world/' });
            await done;
            await b.walkIn();
            if (!own) await b.when(12, 0);
            await sleep(120);
        },
        /* past the entrance, by the side door of the test panel, and waits until the camera has arrived. The entrance has tests of its own. */
        walkIn: async function (number) {
            await b.eval('new Promise(function (ok) { (function look() { if (window.World && World.visit) World.ready.then(ok); else setTimeout(look, 20); })(); })');
            await b.eval('(World.scene.me ? Promise.resolve() : World.visit(' + (number === undefined ? null : number) + ')).then(function () { return new Promise(function (ok) { (function look() { if (World.scene.eye) requestAnimationFrame(look); else ok(); })(); }); }).then(function () {})');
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
        /* the font in which something is really drawn; one that is not from the site itself comes with "(backup)" */
        letters: async function (selector) {
            await b.eval('document.fonts.ready.then(function () {})');
            await send('DOM.enable'); await send('CSS.enable');
            const page = await send('DOM.getDocument', { depth: 0 }), found = await send('DOM.querySelector', { nodeId: page.root.nodeId, selector: selector });
            return (await send('CSS.getPlatformFontsForNode', { nodeId: found.nodeId })).fonts.map(function (f) { return f.familyName + (f.isCustomFont ? '' : ' (backup)'); }).join(', ');
        },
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
        pid: edge.pid, port: port,
        close: async function () { try { await send('Browser.close'); } catch (e) { /* gone already */ } edge.kill(); setTimeout(function () { try { fs.rmSync(home, { recursive: true, force: true }); } catch (e) { /* Windows cleans its temp folder */ } }, 1200).unref(); }
    };
    return b;
}

/* starts the small server */
async function serve() {
    await new Promise(function (ok) { server.listen(0, '127.0.0.1', ok); });
    site.base = 'http://127.0.0.1:' + server.address().port + '/';
    site.away = site.base.replace('127.0.0.1', 'whales.example');
}

module.exports = { EDGE: EDGE, FULL: FULL, site: site, sleep: sleep, serve: serve, stop: function () { server.close(); }, open: open };
