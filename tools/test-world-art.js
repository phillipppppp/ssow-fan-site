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
const Whole = require('../world/whale-whole.js');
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
        const w = P.whale(Number(parts[1]));
        send(200, 'application/octet-stream', Buffer.from(moment.of(Whole.whole(w.art, w.traits), parts[2], parts[3], Number(parts[4]), Number(parts[5]), parts[6] === 'calm')));
        return;
    }
    if (parts[0] === 'body') {                                        /* the same, but only the body, with the parts of it that move by themselves */
        const w = P.whale(Number(parts[1])), all = Whole.whole(w.art, w.traits), body = { set: all.set, layers: all.layers.filter(function (l) { return l.part; }) };
        send(200, 'application/octet-stream', Buffer.from(moment.of(body, parts[2], parts[3], Number(parts[4]), Number(parts[5]))));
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
    setItem: function (k, v) { drawer.set(k, String(v)); },
    removeItem: function (k) { drawer.delete(k); }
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
    /* the same files in the same order as the game */
    const files = fs.readFileSync(path.join(ROOT, 'world', 'index.html'), 'utf8').match(/src="whale-[a-z]+\.js"/g).map(function (s) { return '<script src="/world/' + s.slice(5) + '></script>'; });
    return '<!doctype html><meta charset="utf-8">' + files.join('') + '<script>(' + inBrowser + ')();</script>';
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
        const one = await WhaleArt.official(5969), whale = await WhaleArt.load(5969), set = WhaleWalk.frames(one.art, one.traits);
        seen.standing = unlike(whale, set, 'right', 'idle', 0, 0, 1);
        seen.walkRight = unlike(whale, set, 'right', 'walk', 3, 350, 1);
        seen.walkLeft = unlike(whale, set, 'left', 'walk', 5, 599, 1);
        seen.around = unlike(whale, set, 'left', 'walk', 1, 6 * 100 * 1000 + 100, 1);       /* after 1000 rounds */
        seen.idleLeft = unlike(whale, set, 'left', 'idle', 2, 300, 1);
        seen.big = unlike(whale, set, 'right', 'walk', 2, 200, 2);
        seen.fromPicture = unlike(WhaleArt.from(one.art, one.traits), set, 'left', 'walk', 4, 450, 1);
        seen.sameWhale = (await WhaleArt.load(5969)) === whale;
        seen.unsaved = localStorage.length;
        await WhaleArt.keep(5969);
        seen.saved = localStorage.length;
        const small = await WhaleArt.picture(5969), dots = small.getContext('2d').getImageData(0, 0, 100, 100).data;
        seen.picture = [small.width, small.height, one.art.reduce(function (n, c, i) { return n + ((dots[i * 4] << 16 | dots[i * 4 + 1] << 8 | dots[i * 4 + 2]) !== c || dots[i * 4 + 3] !== 255 ? 1 : 0); }, 0)];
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
        /* the shines: in the light, with the star, and the next ones in turn */
        seen.shines = {};
        for (const id of [2150, 4901, 4903, 104, 1]) {
            const list = seen.shines['#' + id] = [];
            for (const m of [['right', 'idle', 0, 2050, 1], ['left', 'walk', 250, 2150, 1], ['right', 'walk', 450, 2500, 2], ['left', 'idle', 150, 350, 1], ['right', 'walk', 0, 1200, 1], ['left', 'walk', 550, 1700, 2]]) list.push(await off(id, ...m));
        }
        /* propeller, goldfish, lightning, ears and so on */
        seen.moves = {};
        for (const id of [658, 1511, 1145, 742, 3106, 1750, 649, 674, 784, 42, 612, 70]) {
            const list = seen.moves['#' + id] = [];
            for (const m of [['right', 'idle', 0, 650, 1], ['left', 'walk', 250, 1350, 1], ['right', 'walk', 450, 1750, 2], ['left', 'idle', 150, 2450, 1], ['right', 'walk', 0, 2950, 1], ['right', 'idle', 0, 3600 + 650, 1], ['left', 'walk', 250, 3600 + 1650, 1]]) list.push(await off(id, ...m));
        }
        WhaleArt.calm(true);
        seen.calm = [];
        for (const id of [2076, 9789, 2442, 1348, 8429, 973, 658, 742, 3106]) seen.calm.push(await off(id, 'left', 'walk', 100, 1450, 1, true));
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
        /* ears twitch once in 7.2 seconds. The same ears under many numbers: the tenth of a second at which they begin, after at least 3 seconds of rest */
        const ears = await get(784);
        seen.ears = [];
        for (let n = 0; n < 12; n++) {
            const whale = WhaleArt.from(ears.art, ears.traits, n), at = function (k) { return look(whale, 'right', 'idle', 0, 150, 230, 1, k * 100).join(); }, moves = [];
            WhaleArt.calm(true);
            const rest = at(0);
            WhaleArt.calm(false);
            for (let k = 0; k < 72; k++) moves.push(at(k) !== rest);
            seen.ears.push(moves.findIndex(function (on, k) { for (let b = 1; b <= 30; b++) if (moves[(k + 72 - b) % 72]) return false; return on; }));
        }
        /* at night: what shines on its own, the thin line around the body, and the light around it */
        const part = function (name, whale, view, move, ms, now) {
            const canvas = document.createElement('canvas');
            canvas.width = 300; canvas.height = 260;
            whale[name](canvas.getContext('2d'), view, move, ms, 150, 230, 1, now);
            return canvas.getContext('2d').getImageData(0, 0, 300, 260).data;
        };
        /* the glow around a body: [spots right beside it that have next to nothing, the biggest step between two neighbours outside of it,
           the strongest spot further away than it may go, the mean right beside it] */
        const around = function (glow, body, view) {
            const left = view === 'left' ? 94 : 95, top = 230 - 104, W = 300, on = new Uint8Array(78000);
            for (let y = 0; y < 104; y++) for (let x = 0; x < 112; x++) if (body[(y * 112 + x) * 4 + 3] > 127) on[(y + top) * W + x + left] = 1;
            let bare = 0, step = 0, far = 0, sum = 0, many = 0;
            for (let i = 13 * W; i < 78000 - 13 * W; i++) {
                if (on[i]) continue;
                const a = glow[i * 4 + 3];
                if (on[i - 1] || on[i + 1] || on[i - W] || on[i + W]) { many++; sum += a; if (a < 50) bare++; }
                [1, W].forEach(function (d) { if (!on[i + d]) step = Math.max(step, Math.abs(a - glow[(i + d) * 4 + 3])); });
                if (a > 3) { let near = false; for (let y = -12; y <= 12 && !near; y++) for (let x = -12; x <= 12; x++) if (on[i + y * W + x]) { near = true; break; } if (!near) far = Math.max(far, a); }
            }
            return [bare, step, far, Math.round(sum / many)];
        };
        const spots = function (data) { const list = []; for (let i = 0; i < 78000; i++) if (data[i * 4 + 3]) list.push(i); return list; };
        seen.shine = {};
        for (const one of [[2076, 1450], [9789, 1450], [2442, 700], [1348, 700], [8429, 700], [973, 750], [300, 750], [5969, 700], [3106, 750], [4409, 750], [436, 750]]) {
            const w = await get(one[0]), whale = WhaleArt.from(w.art, w.traits);
            seen.shine['#' + one[0]] = ['right', 'left'].map(function (view) {
                const all = look(whale, view, 'walk', 250, 150, 230, 1, one[1]), glow = part('shine', whale, view, 'walk', 250, one[1]), list = spots(glow);
                /* where it is solid it looks just as on the whole whale */
                const wrong = list.filter(function (i) { return glow[i * 4 + 3] === 255 && [0, 1, 2].some(function (k) { return glow[i * 4 + k] !== all[i * 4 + k]; }); });
                return [list.length, wrong.length];
            });
        }
        seen.glint = {};
        for (const id of [2150, 32]) {
            const w = await get(id), whale = WhaleArt.from(w.art, w.traits), now = [], light = [];
            for (let clock = 1850; clock < 2850; clock += 50) { now.push(spots(part('shine', whale, 'left', 'walk', 0, clock)).length); light.push(whale.lights('left', 'walk', 0, 150, 230, clock).length); }
            seen.glint['#' + id] = [now, light];
        }
        seen.glow = [];
        for (const m of [[6494, 'right', 'idle', 150], [6494, 'left', 'walk', 550], [1665, 'right', 'walk', 0], [2442, 'left', 'idle', 0]]) {
            const w = await get(m[0]), fx = WhaleEffects.of(w.art, w.traits), set = WhaleWalk.frames(fx.art, fx.traits), body = set[m[2]][m[1]][Math.floor(m[3] / set[m[2]].ms)];
            seen.glow.push(around(part('glow', WhaleArt.from(w.art, w.traits), m[1], m[2], m[3]), body, m[1]));
        }
        /* a propeller, ears, a wing, bells and the tail of a fish have it around them too */
        seen.glowParts = {};
        for (const id of [658, 784, 42, 612, 649]) {
            const w = await get(id), whale = WhaleArt.from(w.art, w.traits), list = seen.glowParts['#' + id] = [];
            for (const m of [['right', 'idle', 0, 0], ['right', 'idle', 150, 650], ['left', 'walk', 250, 1350], ['right', 'walk', 450, 1650], ['left', 'idle', 450, 2450], ['left', 'walk', 0, 2700]]) {
                const body = new Uint8Array(await (await fetch(['/body', id].concat(m).join('/'))).arrayBuffer());
                list.push(around(part('glow', whale, ...m), body, m[0]));
            }
        }
        seen.needs = {};
        for (const id of [947, 1665, 7046, 2790]) { const w = await get(id); seen.needs['#' + id] = WhaleArt.from(w.art, w.traits).needs; }
        seen.lights = {};
        for (const id of [2076, 9789, 2442, 1348, 8429, 973, 5969, 4409, 3106]) {
            const w = await get(id), whale = WhaleArt.from(w.art, w.traits);
            seen.lights['#' + id] = ['right', 'left'].map(function (view) { return whale.lights(view, 'idle', 0, 150, 230, id === 973 ? 750 : 1450); });
        }
        const pause = await get(2076);
        seen.noShot = WhaleArt.from(pause.art, pause.traits).lights('right', 'idle', 0, 150, 230, 300).length;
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
        const begin = Date.now(), Art = fresh(['good', 'broken']), one = await Art.official(5969);
        same(one.art, P.whale(5969).art, '#5969');
        assert.deepStrictEqual(one.traits, P.whale(5969).traits);
        /* on a very busy computer even the good one takes so long that the next one is asked too, as it should */
        if (Date.now() - begin < 1500) assert.strictEqual(visits.length, 2, 'visits: ' + visits);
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
        await fresh(['good']).keep(6494);
        const Art = fresh(['broken']), one = await Art.official(6494);
        same(one.art, P.whale(6494).art, '#6494');
        assert.deepStrictEqual(one.traits, P.whale(6494).traits);
        assert.strictEqual(visits.length, 0);
    });
    await test('it knows which whale was here last time', haveFull, async function () {
        drawer.clear();
        assert.strictEqual(fresh([]).last(), null);
        await fresh(['good']).keep(6494);
        assert.strictEqual(fresh([]).last(), 6494);
        const other = fresh(['good']);
        await other.load(5969); await other.official(5969);
        assert.strictEqual(fresh([]).last(), 6494, 'looking at other whales changes nothing');
        const key = [...drawer.keys()][0], keep = globalThis.localStorage;
        for (const broken of ['{', 'null', '{}', '{"number":"6494"}', '{"number":12000}']) { drawer.set(key, broken); assert.strictEqual(fresh([]).last(), null, broken); }
        globalThis.localStorage = { getItem: function () { throw new Error('blocked'); } };
        try { assert.strictEqual(fresh([]).last(), null); fresh([]).forget(); } finally { globalThis.localStorage = keep; }
        await fresh(['good']).keep(6494); fresh([]).forget();
        assert.strictEqual(fresh([]).last(), null, 'and it forgets when you sign out');
    });
    await test('a picture is fetched once, however often it is needed', haveFull, async function () {
        drawer.clear();
        const Art = fresh(['good']);
        await Promise.all([Art.official(5969), Art.official(5969), Art.load(5969)]); await Art.keep(5969);
        assert.strictEqual(visits.length, 2, 'visits: ' + visits);
    });
    await test('it knows how high a whale is, with its hat', haveFull && P.have(784) && P.have(1665), async function () {
        const Art = fresh([]);
        for (const id of [784, 1665, 5969, 6494].concat([1348, 5172, 8429, 658, 42].filter(P.have))) {      /* ears, a halo, flames, a hologram, a propeller, wings */
            const w = P.whale(id), frame = Walk.frames(w.art, w.traits).idle.right[0], set = Walk.frames(w.art, w.traits);
            let top = 0;
            while (!Array.from({ length: set.w }, function (_, x) { return frame[(top * set.w + x) * 4 + 3]; }).some(Boolean)) top++;
            assert.strictEqual(Art.from(w.art, w.traits).high, set.feet.y - top, '#' + id);
        }
        assert.deepStrictEqual([784, 5969].map(function (id) { return Art.from(P.whale(id).art, P.whale(id).traits).high; }), [100, 89], 'bunny ears, and a bare head');
        assert.ok(Art.guest().high > 70 && Art.guest().high < 90, 'the guest: ' + Art.guest().high);
    });
    await test('only one whale is saved, and it stays small', haveFull, async function () {
        drawer.clear();
        const Art = fresh(['good']);
        await Art.keep(6494);
        await Art.keep(5969);
        assert.strictEqual(drawer.size, 1);
        assert.ok([...drawer.values()][0].length < 15000, [...drawer.values()][0].length + ' characters');
    });
    await test('damaged or blocked storage is no problem', haveFull, async function () {
        await fresh(['good']).keep(5969);
        const key = [...drawer.keys()][0], keep = globalThis.localStorage;
        for (const broken of ['{', 'null', '{"number":5969}', drawer.get(key).slice(0, 5000)]) {
            drawer.set(key, broken);
            same((await fresh(['good']).official(5969)).art, P.whale(5969).art, '#5969');
        }
        globalThis.localStorage = { getItem: function () { throw new Error('blocked'); }, setItem: function () { throw new Error('blocked'); } };
        try { const Art = fresh(['good']); await Art.keep(5969); same((await Art.official(5969)).art, P.whale(5969).art, '#5969'); }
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
        test('#5969 ' + one[1] + ': every pixel in its place, feet on the spot', shown, function () { assert.strictEqual(seen[one[0]], 0); });
    });
    await test('asking for the same whale twice gives the same one, and it is saved when you walk with it', shown, function () {
        assert.strictEqual(seen.sameWhale, true);
        assert.deepStrictEqual([seen.unsaved, seen.saved], [0, 1]);
    });
    await test('its official picture, small and exact, to choose from', shown, function () { assert.deepStrictEqual(seen.picture, [100, 100, 0]); });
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
    const shiny = shown && [2150, 4901, 4903, 104, 1, 32].every(P.have);
    for (const id of ['#2150', '#4901', '#4903', '#104', '#1']) {
        await test(id + ' shines: every pixel in its place, both ways, also twice as big', shiny, function () { assert.deepStrictEqual(seen.shines[id], [0, 0, 0, 0, 0, 0]); });
    }
    const moving = shown && [658, 1511, 1145, 742, 3106, 1750, 649, 674, 784, 42, 612, 70, 436, 4409].every(P.have);
    for (const one of ['#658 Spinner', '#1511 Fish Bowl', '#1145 Lightning', '#742 Trippy', '#3106 Mega Bot', '#1750 Cyborg', '#649 Third Eye and Fish', '#674 Sad', '#784 Bunny Ears', '#42 Winged Helmet', '#612 Jesters Hat and Astronaut', '#70 King of the Sea']) {
        await test(one + ': every pixel in its place, standing and walking, both ways, also twice as big', moving, function () { assert.deepStrictEqual(seen.moves[one.split(' ')[0]], [0, 0, 0, 0, 0, 0, 0]); });
    }
    await test('at night only the star of a shine shows, and it lights nothing', shiny, function () {
        ['#2150', '#32'].forEach(function (id) {
            const spots = seen.glint[id][0];
            assert.ok(Math.max(...spots) >= 5 && Math.max(...spots) <= 9, id + ': ' + spots);
            assert.ok(spots.filter(function (n) { return n; }).length <= 10, id + ': ' + spots);
            assert.ok(seen.glint[id][1].every(function (n) { return n === 0; }), id + ' lights the ground');
        });
    });
    await test('the page can ask for less motion, or not', drawn, function () {
        assert.deepStrictEqual(seen.calm, [0, 0, 0, 0, 0, 0, 0, 0, 0]);
        assert.strictEqual(seen.notCalm, 0);
    });
    await test('whales with the same trait do not move in sync', drawn, function () { assert.ok(seen.together >= 7, seen.together + ' different moments of the laser, of 9'); });
    await test('a whale keeps its own time, and repeats after 3.6 seconds', drawn, function () { assert.strictEqual(seen.ownTime, true); });
    await test('ears that twitch once in 7.2 seconds do not all twitch in the same half of it', drawn && P.have(784), function () {
        const early = seen.ears.filter(function (k) { return k >= 0 && k < 36; }).length, late = seen.ears.filter(function (k) { return k >= 36; }).length;
        assert.ok(early >= 4 && late >= 4 && early + late === 12, 'they begin at ' + seen.ears.join(', '));
    });
    /* ---------- at night ---------- */
    const dark = drawn && P.have(1665), number = function (id) { return seen.shine['#' + id]; };
    await test('what shines at night looks as on the whale, on both sides', dark, function () {
        [2076, 9789, 2442, 1348, 8429, 973, 300].forEach(function (id) {
            number(id).forEach(function (side) { assert.ok(side[0] > 0, '#' + id + ' does not shine'); assert.strictEqual(side[1], 0, '#' + id + ': ' + side[1] + ' spots look different'); });
            assert.strictEqual(number(id)[0][0], number(id)[1][0], '#' + id + ' shines differently to the left');
        });
        assert.ok(number(2442)[0][0] > 100 && number(2076)[0][0] > 150 && number(1348)[0][0] > 60, JSON.stringify(seen.shine));
    });
    await test('smoke and the whale itself do not shine', dark, function () {
        assert.ok(number(300)[0][0] <= 4, 'the pipe: ' + number(300)[0][0] + ' spots');
        assert.ok(number(973)[0][0] <= 25, 'the cigar: ' + number(973)[0][0] + ' spots');
        assert.deepStrictEqual(number(5969), [[0, 0], [0, 0]]);
    });
    await test('the lights of a Mega Bot, an Astronaut and a Cyborg show at night; only the Cyborg lights up the ground a little', moving && dark, function () {
        [3106, 4409, 436].forEach(function (id) { number(id).forEach(function (side) { assert.ok(side[0] >= 5, '#' + id + ': ' + side[0] + ' spots'); assert.strictEqual(side[1], 0, '#' + id + ': ' + side[1] + ' spots look different'); }); });
        assert.deepStrictEqual(seen.lights['#3106'], [[], []]);
        seen.lights['#4409'].forEach(function (side) { assert.strictEqual(side.length, 1); assert.ok(side[0].colour[0] === 255 && side[0].colour[1] < 130 && side[0].r < 40, JSON.stringify(side)); });
    });
    await test('the glow is all around the body, soft everywhere, and it ends close by', dark, function () {
        seen.glow.forEach(function (g) { assert.ok(g[0] <= 15 && g[1] < 60 && g[2] <= 3 && g[3] > 110, JSON.stringify(seen.glow)); });
    });
    await test('and also around a propeller, ears, a wing, bells and a fish tail', moving, function () {
        Object.keys(seen.glowParts).forEach(function (id) { seen.glowParts[id].forEach(function (g) { assert.ok(g[0] <= 12 && g[1] < 60, id + ' ' + JSON.stringify(seen.glowParts[id])); }); });
    });
    await test('a black whale needs all of the glow, one in the middle some of it, a white one next to nothing', dark && [947, 7046, 2790].every(P.have), function () {
        const n = seen.needs; assert.ok(n['#947'] > 0.95 && n['#1665'] > 0.9 && n['#7046'] > 0.2 && n['#7046'] < 0.6 && n['#2790'] < 0.1 && n['#2790'] > 0, JSON.stringify(n));
    });
    await test('fire, halos, lasers and holograms light up what is around them, in their own colour', dark, function () {
        const first = function (id, side) { return seen.lights['#' + id][side || 0]; }, tint = function (id) { return first(id)[0].colour; };
        [2076, 9789, 2442, 1348, 8429, 973].forEach(function (id) {
            [0, 1].forEach(function (side) {
                assert.ok(first(id, side).length >= 1 && first(id, side).length <= 5, '#' + id + ': ' + first(id, side).length + ' lights');
                first(id, side).forEach(function (l) {
                    assert.ok(l.strength > 0 && l.strength <= 1 && l.r > 8 && l.r < 90, '#' + id + ': ' + JSON.stringify(l));
                    assert.ok(l.y < 230 - 45 && l.y > 230 - 110 && Math.abs(l.x - 150) < 60, '#' + id + ' not near the head: ' + JSON.stringify(l));
                });
            });
            /* mirrored around the middle of the feet */
            first(id).forEach(function (l, i) { const m = first(id, 1)[i]; assert.ok(Math.abs(l.x + m.x - 300) <= 1.01 && Math.abs(l.y - m.y) < 0.01, '#' + id + ' is not mirrored'); });
        });
        assert.ok(tint(2442)[0] === 255 && tint(2442)[1] > 130 && tint(2442)[1] < 215 && tint(2442)[2] < 90, 'fire is orange: ' + tint(2442));
        assert.ok(tint(2076)[0] === 255 && tint(2076)[1] < 130 && tint(2076)[2] < 90, 'a red laser is red: ' + tint(2076));
        assert.ok(tint(9789)[1] > tint(9789)[0] && tint(9789)[1] > tint(9789)[2], 'a green laser is green: ' + tint(9789));
        assert.ok(tint(8429)[2] > tint(8429)[0], 'a hologram is blue: ' + tint(8429));
        assert.ok(tint(1348)[0] > 200 && tint(1348)[1] > 150 && tint(1348)[2] < 150, 'a halo is golden: ' + tint(1348));
        const beam = first(2076).map(function (l) { return l.x; });
        assert.ok(Math.max(...beam) - Math.min(...beam) > 25, 'the light of a laser follows the beam: ' + beam);
        assert.deepStrictEqual(first(5969), []);
        assert.strictEqual(seen.noShot, 0, 'no light between two shots');
    });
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
