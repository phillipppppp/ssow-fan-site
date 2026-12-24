/* ============================================================
   Whale World — tests for world/whale-art.js: from a whale number
   to a whale on the screen.

       node tools/test-world-art.js

   Nothing here goes to the internet. A small server on this computer
   plays the free IPFS servers: one that answers, a slow one, a broken
   one. The drawing is tested in a real browser (Edge), without a window.

   The pictures come from tools/world-pictures.js and stay in
   originals/ (git-ignored). Tests whose pictures aren't on this
   computer are skipped, and say so.
   ============================================================ */

'use strict';

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { spawn } = require('child_process');
const P = require('./world-pictures.js');
const Walk = require('../world/whale-walk.js');
const Effects = require('../world/whale-effects.js');
const moment = require('./world-moment.js');

const ROOT = path.join(__dirname, '..');
const FULL = path.join(P.DIR, 'full');      /* two official files as they are on IPFS: 1000 x 1000 */
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);

let passed = 0, failed = 0, skipped = 0;
async function test(name, ready, run) {
    if (!ready) { skipped++; console.log('skip  ' + name); return; }
    try { await run(); passed++; console.log('ok    ' + name); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e && e.message || e).split('\n').slice(0, 6).join('\n        ')); }
}

/* ---------- the pretend IPFS servers ----------
   /good/... answers, /slow/... never does, /broken/... fails and
   /page/... sends a web page instead of a whale. Every visit is counted. */
const visits = [];
let onResult = null;
const types = { '.js': 'text/javascript', '.html': 'text/html', '.png': 'image/png' };

function answer(req, res) {
    const url = new URL(req.url, 'http://x');
    const parts = url.pathname.split('/').filter(Boolean);
    const send = function (code, type, body) { res.writeHead(code, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*' }); res.end(body); };
    if (parts[0] === 'result') {
        let body = '';
        req.on('data', function (d) { body += d; });
        req.on('end', function () { send(200, 'text/plain', 'ok'); if (onResult) onResult(JSON.parse(body)); });
        return;
    }
    if (parts[0] === 'whale') {                                       /* /whale/<number>: a saved picture and its traits */
        const w = P.whale(Number(parts[1]));
        send(200, 'application/json', JSON.stringify({ art: Array.from(w.art), traits: w.traits }));
        return;
    }
    if (parts[0] === 'moment') {                                      /* /moment/<number>/<view>/<move>/<ms>/<clock>/<calm>: how it has to look */
        const w = P.whale(Number(parts[1])), fx = Effects.of(w.art, w.traits), set = Walk.frames(fx.art, fx.traits);
        send(200, 'application/octet-stream', Buffer.from(moment.of({ set: set, layers: fx.layers }, parts[2], parts[3], Number(parts[4]), Number(parts[5]), parts[6] === 'calm')));
        return;
    }
    if (parts[0] === 'test-page') { send(200, 'text/html', browserPage()); return; }
    if (parts[0] === 'world') {
        const file = path.join(ROOT, 'world', path.basename(url.pathname));
        if (fs.existsSync(file)) send(200, types[path.extname(file)] || 'text/plain', fs.readFileSync(file)); else send(404, 'text/plain', 'no such file');
        return;
    }
    if (!['good', 'slow', 'broken', 'page'].includes(parts[0])) { send(404, 'text/plain', 'not here'); return; }      /* browsers ask for an icon */
    visits.push(url.pathname);
    if (parts[0] === 'slow') return;
    if (parts[0] === 'broken') { send(500, 'text/plain', 'oops'); return; }
    if (parts[0] === 'page') { send(200, 'text/html', '<html>Please wait</html>'); return; }
    if (parts.length === 3) {                                         /* /good/<collection>/<number> */
        const file = path.join(FULL, parts[2] + '.json');
        if (!fs.existsSync(file)) { send(404, 'text/plain', 'no such whale'); return; }
        const about = JSON.parse(fs.readFileSync(file, 'utf8'));
        about.image = 'ipfs://picture-of-' + parts[2];
        send(200, 'application/json', JSON.stringify(about));
        return;
    }
    send(200, 'image/png', fs.readFileSync(path.join(FULL, parts[1].replace('picture-of-', '') + '.png')));      /* /good/picture-of-<number> */
}

/* a fresh copy of the loader, as after opening the page again */
function fresh(servers) {
    const file = path.join(ROOT, 'world', 'whale-art.js');
    delete require.cache[require.resolve(file)];
    const Art = require(file);
    Art.SERVERS.length = 0;
    servers.forEach(function (name) { Art.SERVERS.push(base + name + '/'); });
    visits.length = 0;
    return Art;
}
let base = '';

/* what a browser has and Node doesn't: a place to save text */
const drawer = new Map();
globalThis.localStorage = {
    getItem: function (k) { return drawer.has(k) ? drawer.get(k) : null; },
    setItem: function (k, v) { drawer.set(k, String(v)); }
};

/* a picture as a PNG file of 1000 x 1000, every row with the filter you ask for (PNG has five) */
function pngWithFilters(art, filterOf) {
    const w = 1000, step = 3, line = w * step, rows = Buffer.alloc((line + 1) * w), flat = Buffer.alloc(line * w);
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) flat.writeUIntBE(art[((y / 10) | 0) * 100 + ((x / 10) | 0)], y * line + x * step, 3);
    for (let y = 0; y < w; y++) {
        const filter = filterOf(y), at = y * (line + 1);
        rows[at] = filter;
        for (let i = 0; i < line; i++) {
            const a = i >= step ? flat[y * line + i - step] : 0, b = y ? flat[(y - 1) * line + i] : 0, c = y && i >= step ? flat[(y - 1) * line + i - step] : 0;
            const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
            const guess = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
            rows[at + 1 + i] = flat[y * line + i] - guess;
        }
    }
    const chunk = function (name, data) {
        const out = Buffer.alloc(data.length + 12);
        out.writeUInt32BE(data.length, 0); out.write(name, 4, 'latin1'); data.copy(out, 8);
        return out;      /* the check sum stays 0: nobody reads it */
    };
    const head = Buffer.alloc(13);
    head.writeUInt32BE(w, 0); head.writeUInt32BE(w, 4); head[8] = 8; head[9] = 2;
    const data = zlib.deflateSync(rows);
    return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', data.subarray(0, 500)), chunk('IDAT', data.subarray(500)), chunk('IEND', Buffer.alloc(0))]);
}

function same(got, want, what) {
    assert.strictEqual(got.length, want.length, what + ': size');
    for (let i = 0; i < want.length; i++) if (got[i] !== want[i]) assert.fail(what + ': spot ' + i % 100 + ',' + ((i / 100) | 0) + ' is ' + got[i].toString(16) + ', expected ' + want[i].toString(16));
}

/* ---------- in the browser ---------- */

function browserPage() {
    return '<!doctype html><meta charset="utf-8"><script src="/world/whale-parts.js"></script><script src="/world/whale-poses.js"></script><script src="/world/whale-walk.js"></script><script src="/world/whale-behind.js"></script><script src="/world/whale-effects.js"></script><script src="/world/whale-art.js"></script><script>(' + inBrowser + ')();</script>';
}

/* runs in the page; sends back what it saw */
function inBrowser() {
    const seen = {};
    const look = function (whale, view, move, ms, x, y, scale, now) {
        const canvas = document.createElement('canvas');
        canvas.width = 300; canvas.height = 260;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        whale.draw(ctx, view, move, ms, x, y, scale, now);
        return ctx.getImageData(0, 0, 300, 260).data;
    };
    /* spots that differ from the finished frame, when it stands with its feet at x, y */
    const unlike = function (whale, set, view, move, n, ms, scale) {
        const x = 150, y = 230, got = look(whale, view, move, ms, x, y, scale), frame = set[move][view][n];
        const middle = view === 'left' ? set.w - 1 - set.feet.x : set.feet.x;
        let off = 0;
        for (let py = 0; py < 260; py++) {
            for (let px = 0; px < 300; px++) {
                const fx = Math.floor((px - x) / scale + 0.5) + middle, fy = Math.floor((py - y) / scale) + set.feet.y;
                const inside = fx >= 0 && fy >= 0 && fx < set.w && fy < set.h, i = (py * 300 + px) * 4, j = (fy * set.w + fx) * 4;
                const a = inside ? frame[j + 3] : 0;
                if (Math.abs(got[i + 3] - a) > 1) { off++; continue; }
                if (a === 255 && (got[i] !== frame[j] || got[i + 1] !== frame[j + 1] || got[i + 2] !== frame[j + 2])) off++;
            }
        }
        return off;
    };
    (async function () {
        WhaleArt.SERVERS.length = 0;
        WhaleArt.SERVERS.push(location.origin + '/broken/', location.origin + '/good/');
        const one = await WhaleArt.official(6494), whale = await WhaleArt.load(6494), set = WhaleWalk.frames(one.art, one.traits);
        seen.standing = unlike(whale, set, 'right', 'idle', 0, 0, 1);
        seen.walkRight = unlike(whale, set, 'right', 'walk', 3, 350, 1);
        seen.walkLeft = unlike(whale, set, 'left', 'walk', 5, 599, 1);
        seen.around = unlike(whale, set, 'left', 'walk', 1, 6 * 100 * 1000 + 100, 1);       /* after 1000 rounds */
        seen.idleLeft = unlike(whale, set, 'left', 'idle', 2, 300, 1);
        seen.big = unlike(whale, set, 'right', 'walk', 2, 200, 2);
        seen.fromPicture = unlike(WhaleArt.from(one.art, one.traits), set, 'left', 'walk', 4, 450, 1);
        seen.sameWhale = (await WhaleArt.load(6494)) === whale;
        seen.saved = localStorage.length;
        const guest = WhaleArt.guest(), pixels = look(guest, 'right', 'idle', 0, 150, 230, 1);
        const rows = [], colours = new Set();
        for (let i = 0; i < pixels.length; i += 4) if (pixels[i + 3]) { rows.push(Math.floor(i / 4 / 300)); colours.add(pixels[i] << 16 | pixels[i + 1] << 8 | pixels[i + 2]); }
        seen.guest = { spots: rows.length, top: Math.min(...rows), bottom: Math.max(...rows), colours: colours.size };
        const step = look(guest, 'left', 'walk', 100, 150, 230, 1), still = look(guest, 'left', 'idle', 0, 150, 230, 1);
        seen.guestWalks = step.some(function (v, i) { return v !== still[i]; });

        /* What moves besides the walk: every pixel as worked out without a browser. Where something see-through is mixed in,
           a browser rounds in its own way: a step or two of 255 is fine, and more for the colour of what is hardly there. */
        const picture = {};
        const get = async function (id) { return picture[id] = picture[id] || await (await fetch('/whale/' + id)).json(); };
        const off = async function (id, view, move, ms, clock, scale, calm) {
            const w = await get(id), whale = WhaleArt.from(w.art, w.traits), x = 150, y = 230;
            const want = new Uint8Array(await (await fetch(['/moment', id, view, move, ms, clock, calm ? 'calm' : 'full'].join('/'))).arrayBuffer());
            const got = look(whale, view, move, ms, x, y, scale, clock), W = 112, middle = view === 'left' ? W - 1 - 55 : 55;
            let n = 0;
            for (let py = 0; py < 260; py++) for (let px = 0; px < 300; px++) {
                const fx = Math.floor((px - x) / scale + 0.5) + middle, fy = Math.floor((py - y) / scale) + 104;
                const i = (py * 300 + px) * 4, j = fx >= 0 && fy >= 0 && fx < W && fy < 104 ? (fy * W + fx) * 4 : -1, a = j < 0 ? 0 : want[j + 3];
                const near = a === 255 ? 2 : 4 + 255 / Math.max(1, a);
                if (Math.abs(got[i + 3] - a) > 2 || (a && [0, 1, 2].some(function (k) { return Math.abs(got[i + k] - want[j + k]) > near; }))) n++;
            }
            return n;
        };
        seen.effects = {};
        for (const one of [[2076, 'laser, full'], [9789, 'green lasers'], [2442, 'fire'], [1348, 'halo'], [8429, 'hologram'], [973, 'cigar'], [300, 'pipe'], [8766, 'three at once']]) {
            const list = seen.effects['#' + one[0] + ' ' + one[1]] = [];
            for (const m of [['right', 'idle', 0, 1450, 1], ['right', 'walk', 250, 1450, 1], ['left', 'idle', 450, 200, 1], ['left', 'walk', 550, 3400, 2], ['right', 'walk', 0, 36000 + 1450, 2]]) list.push(await off(one[0], ...m));
        }
        WhaleArt.calm(true);
        seen.calm = [];
        for (const id of [2076, 9789, 2442, 1348, 8429, 973]) seen.calm.push(await off(id, 'left', 'walk', 100, 1450, 1, true));
        WhaleArt.calm(false);
        seen.notCalm = await off(2442, 'right', 'idle', 0, 700, 1, false);
        WhaleArt.calm();
        seen.asDevice = await off(2442, 'right', 'idle', 0, 700, 1, matchMedia('(prefers-reduced-motion: reduce)').matches);
        seen.wish = matchMedia('(prefers-reduced-motion: reduce)').matches;
        WhaleArt.calm(false);

        /* the same picture under many numbers, all at the same moment */
        const red = await get(2076), looks = new Set();
        for (let n = 0; n < 36; n++) looks.add(look(WhaleArt.from(red.art, red.traits, n), 'right', 'idle', 0, 150, 230, 1, 5000).join());
        seen.together = looks.size;
        const first = look(WhaleArt.from(red.art, red.traits, 7), 'right', 'idle', 0, 150, 230, 1, 1450).join();
        seen.ownTime = [1450 + 3600, 1450 + 7200].every(function (now) { return look(WhaleArt.from(red.art, red.traits, 7), 'right', 'idle', 0, 150, 230, 1, now).join() === first; });
        /* without a time it moves by itself */
        const fire = await get(2442), self = WhaleArt.from(fire.art, fire.traits), before = look(self, 'right', 'idle', 0, 150, 230, 1).join();
        await new Promise(function (ok) { setTimeout(ok, 450); });
        seen.byItself = look(self, 'right', 'idle', 0, 150, 230, 1).join() !== before;
    })().catch(function (e) { seen.error = String(e && e.stack || e); }).then(function () {
        return fetch('/result', { method: 'POST', body: JSON.stringify(seen) });
    });
}

/* flags: more settings for the browser */
function openBrowser(flags) {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'whale-art-'));
    return new Promise(function (done, fail) {
        const edge = spawn(EDGE, ['--headless', '--disable-gpu', '--no-first-run', '--user-data-dir=' + home].concat(flags || [], base + 'test-page'), { stdio: 'ignore' });
        const timer = setTimeout(function () { edge.kill(); fail(new Error('the browser did not answer in 40 seconds')); }, 40000);
        onResult = function (seen) { clearTimeout(timer); edge.kill(); done(seen); };
    }).finally(function () { setTimeout(function () { try { fs.rmSync(home, { recursive: true, force: true }); } catch (e) { /* still in use: Windows cleans its temp folder */ } }, 1500).unref(); });
}

(async function () {
    const server = http.createServer(answer);
    await new Promise(function (ok) { server.listen(0, '127.0.0.1', ok); });
    base = 'http://127.0.0.1:' + server.address().port + '/';
    const haveFull = [5969, 6494].every(function (id) { return P.have(id) && fs.existsSync(path.join(FULL, id + '.png')); });

    /* ---------- reading the picture file ---------- */
    for (const id of [5969, 6494]) {
        await test('#' + id + ' the official file is read exactly', haveFull, async function () {
            same(await fresh([]).decode(fs.readFileSync(path.join(FULL, id + '.png'))), P.whale(id).art, '#' + id);
        });
    }
    await test('all five ways a PNG can store a row are read', P.have(742), async function () {
        const art = P.whale(742).art;
        same(await fresh([]).decode(pngWithFilters(art, function (y) { return y % 5; })), art, '#742');
    });
    await test('something that is not a whale picture is refused', true, async function () {
        const Art = fresh([]), wrongSize = P.writePng(30, 20, new Uint8Array(30 * 20 * 4));
        await assert.rejects(async function () { await Art.decode(Buffer.from('<html>Please wait</html>')); });
        await assert.rejects(async function () { await Art.decode(wrongSize); });
    });

    /* ---------- finding a whale ---------- */
    await test('a whale comes from the first server that works', haveFull, async function () {
        drawer.clear();
        const Art = fresh(['good', 'broken']), one = await Art.official(5969);
        same(one.art, P.whale(5969).art, '#5969');
        assert.deepStrictEqual(one.traits, P.whale(5969).traits);
        assert.strictEqual(visits.length, 2, 'visits: ' + visits);
    });
    await test('a server that is down or sends something else is skipped', haveFull, async function () {
        drawer.clear();
        const one = await fresh(['broken', 'page', 'good']).official(5969);
        same(one.art, P.whale(5969).art, '#5969');
    });
    await test('a slow server does not hold up the whale', haveFull, async function () {
        drawer.clear();
        const begin = Date.now(), one = await fresh(['slow', 'good']).official(5969);
        same(one.art, P.whale(5969).art, '#5969');
        assert.ok(Date.now() - begin < 6000, 'took ' + (Date.now() - begin) + ' ms');
    });
    await test('when no server works it says so, and trying again later works', haveFull, async function () {
        drawer.clear();
        const Art = fresh(['broken', 'page']);
        await assert.rejects(Art.load(5969));
        Art.SERVERS.push(base + 'good/');
        await Art.load(5969);
    });
    await test('numbers that are no whale are refused without asking anyone', true, async function () {
        const Art = fresh(['good']);
        for (const wrong of [-1, 10000, 1.5, NaN, '12', undefined]) await assert.rejects(Art.load(wrong), String(wrong));
        assert.strictEqual(visits.length, 0);
    });
    await test('your whale is saved: next time it is there without any server', haveFull, async function () {
        drawer.clear();
        await fresh(['good']).official(6494);
        const Art = fresh(['broken']), one = await Art.official(6494);
        same(one.art, P.whale(6494).art, '#6494');
        assert.deepStrictEqual(one.traits, P.whale(6494).traits);
        assert.strictEqual(visits.length, 0);
    });
    await test('only one whale is saved, and it stays small', haveFull, async function () {
        drawer.clear();
        const Art = fresh(['good']);
        await Art.official(6494);
        await Art.official(5969);
        assert.strictEqual(drawer.size, 1);
        assert.ok([...drawer.values()][0].length < 15000, [...drawer.values()][0].length + ' characters');
    });
    await test('damaged or blocked storage is no problem', haveFull, async function () {
        await fresh(['good']).official(5969);
        const key = [...drawer.keys()][0], keep = globalThis.localStorage;
        for (const broken of ['{', 'null', '{"number":5969}', drawer.get(key).slice(0, 5000)]) {
            drawer.set(key, broken);
            same((await fresh(['good']).official(5969)).art, P.whale(5969).art, '#5969');
        }
        globalThis.localStorage = { getItem: function () { throw new Error('blocked'); }, setItem: function () { throw new Error('blocked'); } };
        try { same((await fresh(['good']).official(5969)).art, P.whale(5969).art, '#5969'); }
        finally { globalThis.localStorage = keep; }
    });

    /* ---------- which way it looks ---------- */
    await test('walking up or down keeps the side it was looking to, until there is art for it', haveFull, async function () {
        const whale = await fresh(['good']).load(5969);
        assert.strictEqual(whale.turn('left', 'right'), 'left');
        assert.strictEqual(whale.turn('right', 'left'), 'right');
        assert.strictEqual(whale.turn('up', 'left'), 'left');
        assert.strictEqual(whale.turn('down', 'right'), 'right');
    });

    /* ---------- on the screen ---------- */
    let seen = null;
    const browser = haveFull && !!EDGE;
    await test('the browser can load and draw whales', browser, async function () {
        seen = await openBrowser();
        assert.strictEqual(seen.error, undefined);
    });
    const shown = browser && !!seen && !seen.error;
    [['standing', 'standing, looking right'], ['walkRight', 'walking right'], ['walkLeft', 'walking left'], ['idleLeft', 'standing, looking left'],
        ['around', 'walking on and on'], ['big', 'twice as big'], ['fromPicture', 'made from a picture you already have']].forEach(function (one) {
        test('#6494 ' + one[1] + ': every pixel in its place, feet on the spot', shown, function () { assert.strictEqual(seen[one[0]], 0); });
    });
    await test('asking for the same whale twice gives the same one, saved once', shown, function () {
        assert.strictEqual(seen.sameWhale, true);
        assert.strictEqual(seen.saved, 1);
    });
    await test('the guest whale is there at once: whale-sized, on its feet, in a few plain colours, and it walks', shown, function () {
        assert.ok(seen.guest.spots > 2500 && seen.guest.spots < 3200, seen.guest.spots + ' spots');
        assert.strictEqual(seen.guest.bottom, 229);
        assert.ok(seen.guest.top > 140 && seen.guest.top < 160, 'top at ' + seen.guest.top);
        assert.ok(seen.guest.colours <= 6, seen.guest.colours + ' colours');
        assert.strictEqual(seen.guestWalks, true);
    });

    /* ---------- what moves besides the walk ---------- */
    const FX = [2076, 9789, 2442, 1348, 8429, 973, 300, 8766], drawn = shown && FX.every(P.have);
    for (const name of ['#2076 laser, full', '#9789 green lasers', '#2442 fire', '#1348 halo', '#8429 hologram', '#973 cigar', '#300 pipe', '#8766 three at once']) {
        await test(name + ': every pixel in its place, standing and walking, both ways, also twice as big', drawn, function () { assert.deepStrictEqual(seen.effects[name], [0, 0, 0, 0, 0]); });
    }
    await test('the page can ask for less motion, or not', drawn, function () {
        assert.deepStrictEqual(seen.calm, [0, 0, 0, 0, 0, 0]);
        assert.strictEqual(seen.notCalm, 0);
    });
    await test('whales with the same trait do not move in sync', drawn, function () { assert.ok(seen.together >= 7, seen.together + ' different moments of the laser, of 9'); });
    await test('a whale keeps its own time, and repeats after 3.6 seconds', drawn, function () { assert.strictEqual(seen.ownTime, true); });
    await test('it moves by itself when the game gives no time', drawn, function () { assert.strictEqual(seen.byItself, true); });
    await test('a device that asks for less motion gets it', drawn, async function () {
        assert.strictEqual(seen.wish, false);
        assert.strictEqual(seen.asDevice, 0);
        const quiet = await openBrowser(['--force-prefers-reduced-motion']);
        assert.strictEqual(quiet.error, undefined);
        assert.strictEqual(quiet.wish, true);
        assert.strictEqual(quiet.asDevice, 0);
    });

    console.log(passed + ' passed, ' + failed + ' failed, ' + skipped + ' skipped');
    process.exitCode = failed ? 1 : 0;
    server.closeAllConnections();
    server.close();
})();
