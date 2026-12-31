/* ============================================================
   Whale World — draws what the square wears for New Year (for
   tools/world-art.js): the big 2027 of gold with bulbs in it, and
   strings of coloured lights on trees, houses, the stall, the boat and
   the quay.

   Every string is a picture as big as the thing it hangs on, so that it
   can lie right on top of it. All of them twinkle in three pictures: in
   each one another third of the bulbs is brighter.

   Each gives { base, moves, ms, swap }, 2027 also { lit, snow, solids }.
   ============================================================ */

'use strict';

const Paint = require('./world-paint.js'), Own = require('./world-signs.js'), Things = require('./world-things.js'), Street = require('./world-street.js'), Square = require('./world-square.js');
const Timber = require('./world-neighbour.js').HOUSE, Hall = require('./world-poolhall.js').HALL, Boat = require('./world-boat.js').BOAT, Fountain = require('./world-fountain.js');
const Pic = Paint.Pic, INK = Paint.INK, CLEAR = Paint.CLEAR;
const { brass: BRASS, wine: WINE, wood: WOOD, glow: GLOW, pine: PINE } = Paint.RAMPS;

const TURNS = 3, SLOW = 700;             /* pictures, and ms for each one */

/* ---------- bulbs ----------
   The colours of the owner's string of lights on the lounge: each from its shade to where it shines most. */
const BULBS = [[0xa83440, 0xdd4b4b, 0xff8a7c, 0xffd9cc], [0x2e8461, 0x51ba8f, 0x8ce8bc, 0xdcffec], [0x4657b8, 0x7386f6, 0xaebcff, 0xe9edff], [0xc99a22, 0xf5d94c, 0xfff48f, 0xfffce0]];

const CABLE = Paint.RAMPS.leaf[1];       /* the string is dark green */

/* a bulb that hangs on x, y: 4 wide and 5 high with its cap */
function bulb(p, x, y, n, on) {
    const B = BULBS[(n % BULBS.length + BULBS.length) % BULBS.length], k = on ? 1 : 0;
    p.stamp(x - 1, y, ['.kk.', '.lm.', 'lmmd', 'lmmd', '.md.'], { k: CABLE, l: B[2 + k], m: B[1 + k], d: B[k] });
}

/* the three pictures of something with bulbs: fn(picture, is(n): does bulb n shine brighter in it?) */
function twinkling(w, h, fn) {
    const all = Array.from({ length: TURNS }, function (_, t) { const p = new Pic(w, h); fn(p, function (n) { return n % TURNS === t; }); return p; });
    return { base: all[0], moves: all.slice(1), ms: SLOW, swap: true };
}

/* Bulbs on a line of points, `gap` pixels apart, with the string between them; fits(x, y): only where this is so.
   first: the number of the first bulb. Gives the number of the next one. */
function string(p, points, gap, first, on, o) {
    o = o || {};
    const spots = [];
    for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
        for (let k = 0; k < n; k++) spots.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, Math.hypot(b[0] - a[0], b[1] - a[1]) / n]);
    }
    const fits = function (s) { return !o.fits || o.fits(Math.round(s[0]), Math.round(s[1])); };
    if (o.cable !== null) spots.forEach(function (s) { if (fits(s)) p.set(Math.round(s[0]), Math.round(s[1]), o.cable === undefined ? CABLE : o.cable); });
    let left = o.start === undefined ? gap / 2 : o.start, n = first;
    spots.forEach(function (s) { left -= s[2]; if (left > 0) return; left += gap; if (fits(s)) bulb(p, Math.round(s[0]), Math.round(s[1]) + (o.cable === null ? 0 : 1), n, on(n)); n++; });
    return n;
}

/* a line that hangs down between two spots */
function sag(x0, y0, x1, y1, deep) { return Array.from({ length: 25 }, function (_, i) { const u = i / 24; return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + deep * 4 * u * (1 - u)]; }); }

/* ---------- on trees: strings that go round, so that they hang down in front ---------- */

/* arcs: [y on the left, y on the right, how far it hangs down]; it begins and ends at the edge of the tree */
function around(tree, arcs, gap, extra) {
    const w = tree.w, h = tree.h, inside = function (x, y) { return [[-2, 1], [3, 1], [-2, 5], [3, 5], [0, -1], [0, 6]].every(function (d) { return tree.has(x + d[0], y + d[1]); }); };
    return twinkling(w, h, function (p, on) {
        let n = 0;
        arcs.forEach(function (a, i) { n = string(p, sag(1, a[0], w - 2, a[1], a[2]), gap, n + 2 * i, on, { fits: inside, cable: PINE[1] }); });
        if (extra) extra(p, on);
    });
}
function treeLights() { return around(Things.tree().base, [[30, 38, 12], [54, 62, 14], [78, 84, 16]], 11); }
const STAR = ['....a....', '....a....', '...aba...', 'aaabbbaaa', '.abbbbba.', '..abbba..', '..abbba..', '.aab.baa.', '.a.....a.'];
function pineLights() {
    return around(Things.pine().base, [[40, 46, 5], [62, 70, 7], [86, 94, 8], [110, 118, 9], [134, 142, 9]], 10, function (p, on) {
        const star = new Pic(p.w, p.h).stamp(46, 1, STAR, { a: on(0) ? GLOW[4] : GLOW[3], b: on(0) ? 0xffffff : GLOW[5] });
        p.paste(star.outline(BRASS[1]), 0, 0).paste(star, 0, 0);
    });
}
function topiaryLights() { return around(Street.topiary().base, [[16, 20, 5], [27, 31, 6]], 9); }

/* ---------- on the fountain: in bows, down from the edge of the basin that you see ---------- */

function fountainLights() {
    const B = Fountain.F, STEP = 14, points = [];                /* its picture ends below the water in the air: B.cut */
    for (let a = 6; a <= 174; a += 0.5) {
        const u = (a - 6) % STEP / STEP, turn = a * Math.PI / 180;
        points.push([B.cx - Math.cos(turn) * (B.rx - 1), B.cy - B.high - B.cut + Math.sin(turn) * (B.ry + 1) + 3 + 5 * 4 * u * (1 - u)]);
    }
    return twinkling(B.w, B.h - B.cut, function (p, on) { string(p, points, 9.6, 0, on, { start: 4 }); });
}

/* ---------- on houses ---------- */

/* under both edges of the roof, down from its top */
function gableLights() {
    const G = Timber, side = function (s) { return [4, 80].map(function (i) { return [G.middle + s * i, G.peak + i / 0.76 + 12]; }); };
    return twinkling(G.w, G.h, function (p, on) { [-1, 1].forEach(function (s) { string(p, side(s), 11, s < 0 ? 0 : 2, on, { cable: null, start: 8 }); }); });
}

/* round the edge of the arch */
function archLights() {
    const G = Hall, spring = G.foot - G.sign, points = Array.from({ length: 121 }, function (_, i) { const a = Math.PI * (0.045 + 0.91 * i / 120); return [G.middle - Math.cos(a) * (G.half - 4), spring - Math.sin(a) * (G.rise - 1)]; });
    return twinkling(G.w, G.h, function (p, on) { string(p, points, 11, 0, on, { cable: null, start: 5 }); });
}

/* under the awning of the flower stall, between its flaps */
function stallLights() {
    const t = Square.stall().base;
    return twinkling(t.w, t.h, function (p, on) { for (let n = 0; n < 13; n++) bulb(p, 2 + Math.round((n + 1) * 11.23) - 1, 55, n, on(n)); });
}

/* on the ropes of the boat: from the top of the mast to both ends */
function boatLights() {
    return twinkling(Boat.w, Boat.h, function (p, on) {
        const n = string(p, [[150, 25], [Boat.stern + 3, 108]], 10, 0, on, { cable: null, start: 9 });
        string(p, [[153, 21], [Boat.bow - 2, 95]], 10, n, on, { cable: null, start: 9 });
    });
}

/* ---------- free ones ---------- */

/* two bows between hooks, for a wall: side by side they go on and on */
const BOW = 71;
function swags() {
    return twinkling(2 * BOW, 24, function (p, on) {
        let n = 0;
        [0, 1].forEach(function (i) { n = string(p, sag(i * BOW, 2, (i + 1) * BOW, 2, 13), 9.6, n, on, { start: 4 }); p.rect(i * BOW, 0, 2, 4, BRASS[0]).set(i * BOW, 1, BRASS[3]); });
    });
}

/* high over the lane, from the roof of the lounge to the arcade */
function laneLights() { return twinkling(184, 50, function (p, on) { string(p, sag(1, 16, 182, 1, 24), 9.6, 0, on, { start: 5 }); }); }

/* ---------- 2027 ----------
   Numbers as big as a whale with a hat, like on the front of an old cinema: an edge of gold round a red face with bulbs.
   They stand on a low stage. Everything is seen a bit from above, so every edge that points up has a top. */

const YEAR = '2027', DIGIT = { w: 72, h: 96, gap: 10, stroke: 21, top: 7 }, STAGE = { w: 340, front: 14, deep: 13 };

/* the middle of the stroke of each number, [x, y] in its box */
const arc = function (cx, cy, rx, ry, from, to, n) { return Array.from({ length: n + 1 }, function (_, i) { const a = (from + (to - from) * i / n) * Math.PI / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; }); };
const LINES = {
    '2': [arc(36, 34, 24, 23, 190, 385, 24).concat([[50, 52], [14, 85]]), [[11, 85], [61, 85]]],
    '0': [arc(36, 48, 25, 37, 0, 360, 48)],
    '7': [[[11, 11], [61, 11]], [[59, 13], [47, 38], [36, 62], [31, 85]]]
};
/* ends that are cut off straight, and corners that are not round: [left, top, width, height] */
const CORNERS = { '2': [[1, 75, 71, 21]], '0': [], '7': [[1, 1, 71, 21], [21, 84, 21, 12]] };

/* how far each spot is from the middle of the stroke */
function distance(s, x, y) {
    let least = Infinity;
    LINES[s].forEach(function (line) {
        for (let i = 1; i < line.length; i++) {
            const a = line[i - 1], b = line[i], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
            least = Math.min(least, Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy));
        }
    });
    return least;
}
function digit(s) {
    const D = DIGIT, p = new Pic(D.w, D.h);
    for (let y = 0; y < D.h; y++) for (let x = 0; x < D.w; x++) if (distance(s, x + 0.5, y + 0.5) <= D.stroke / 2 || CORNERS[s].some(function (c) { return x >= c[0] && x < c[0] + c[2] && y >= c[1] && y < c[1] + c[3]; })) p.set(x, y, INK);
    return p;
}

/* so many pixels from its edge a spot of a shape is, up to 9 */
function inset(shape) {
    const out = new Uint8Array(shape.w * shape.h);
    let now = shape.copy();
    for (let n = 1; n <= 9; n++) {
        const next = now.copy();
        for (let y = 0; y < shape.h; y++) for (let x = 0; x < shape.w; x++) {
            if (!now.has(x, y)) continue;
            out[y * shape.w + x] = n;
            if (!now.has(x - 1, y) || !now.has(x + 1, y) || !now.has(x, y - 1) || !now.has(x, y + 1)) next.set(x, y, CLEAR);
        }
        now = next;
    }
    return function (x, y) { return x < 0 || y < 0 || x >= shape.w || y >= shape.h ? 0 : out[y * shape.w + x]; };
}

function year() {
    const D = DIGIT, S = STAGE, W = S.w, H = 6 + D.top + D.h + S.deep - 5 + S.front, foot = H - 1, floor = foot - S.front - 5;       /* floor: the row where the numbers stand */
    const wide = YEAR.length * (D.w + D.gap) - D.gap, X = Math.round((W - wide) / 2), Y = floor - D.h;
    const p = new Pic(W, H), lit = new Pic(W, H), spots = [];

    /* the stage: its top, its front with a wish on it */
    p.rect(0, foot - S.front - S.deep, W, S.front + S.deep + 1, INK).rect(1, foot - S.front - S.deep + 1, W - 2, S.deep - 1, WINE[4]).rect(1, foot - S.front - S.deep + 1, W - 2, 1, WINE[5]);
    for (let x = 14; x < W; x += 28) p.rect(x, foot - S.front - S.deep + 1, 1, S.deep - 1, WINE[3]);
    p.rect(1, foot - S.front, W - 2, S.front, WINE[2]).rect(1, foot - S.front, W - 2, 2, BRASS[4]).rect(1, foot - S.front + 2, W - 2, 1, BRASS[2]).rect(1, foot - 1, W - 2, 1, WINE[1]);
    const wish = 'HAPPY NEW YEAR', at = Math.round((W - Own.smallWide(wish)) / 2);
    Own.small(p, wish, at, foot - S.front + 5, BRASS[5]);
    Own.small(lit, wish, at, foot - S.front + 5, GLOW[4]);
    for (let x = 12; x < W - 8; x += 12) if (x < at - 10 || x > W - at + 6) spots.push([x, foot - S.front + 7]);
    lit.rect(1, foot - S.front, W - 2, 2, GLOW[3]);

    YEAR.split('').forEach(function (s, i) {
        const shape = digit(s), deep = inset(shape), x0 = X + i * (D.w + D.gap), q = new Pic(W, H);
        /* the shadow of the numbers on the stage */
        for (let k = 1; k < 7; k++) for (let x = 0; x < D.w; x++) if (shape.has(x, D.h - 1) && p.has(x0 + x + k, floor - k)) p.set(x0 + x + k, floor - k, WINE[3]);
        /* its tops: the same shape, further up */
        for (let k = D.top; k >= 1; k--) for (let y = 0; y < D.h; y++) for (let x = 0; x < D.w; x++) if (shape.has(x, y)) { q.set(x0 + x, Y + y - k, k === D.top ? BRASS[5] : BRASS[4]); lit.set(x0 + x, Y + y - k, k === D.top ? GLOW[5] : GLOW[4]); }
        for (let y = 0; y < D.h; y++) for (let x = 0; x < D.w; x++) {
            const d = deep(x, y);
            if (!d) continue;
            const low = !shape.has(x, y + 1) || !shape.has(x, y + 2) || !shape.has(x + 1, y), high = !shape.has(x, y - 1) || !shape.has(x - 1, y);
            const at = y + ((x + y) % 2 ? 2 : 0) + (x >> 1 & 1), tone = at < 36 ? 0 : at < 70 ? 1 : 2;      /* darker towards the ground; where two tones meet they mix */
            const face = d >= 5, c = face ? WINE[d === 5 && (deep(x, y - 1) < 5 || deep(x - 1, y) < 5) ? 1 : 4 - tone] : d === 4 ? BRASS[1] : high ? BRASS[5] : low ? BRASS[2] : BRASS[d === 1 ? 4 : 3];
            q.set(x0 + x, Y + y, c);
            if (face) lit.set(x0 + x, Y + y, d === 5 ? GLOW[1] : GLOW[tone < 2 ? 2 : 1]); else if (d < 4) lit.set(x0 + x, Y + y, high ? GLOW[5] : low ? GLOW[2] : GLOW[d === 1 ? 4 : 3]); else lit.set(x0 + x, Y + y, GLOW[0]);
        }
        q.outline();
        p.paste(q, 0, 0);
        /* a bulb every 10 pixels along the middle of the stroke */
        const line = LINES[s].flat(), points = [];
        let left = 0;
        for (let k = 1; k < line.length; k++) {
            const a = line[k - 1], b = line[k], far = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(far * 2);
            for (let j = 0; j < n; j++) { left -= far / n; if (left <= 0) { const u = [a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]; if (points.every(function (o) { return Math.hypot(o[0] - u[0], o[1] - u[1]) >= 8; })) { points.push(u); left += 10; } else left += 1; } }
        }
        points.forEach(function (u) { spots.push([x0 + Math.round(u[0]) - 1, Y + Math.round(u[1]) - 1]); });
    });

    const bulbs = function (to, on) { spots.forEach(function (s, n) { to.rect(s[0] - 1, s[1] - 1, 4, 4, on(n) ? GLOW[4] : BRASS[2]).rect(s[0], s[1], 2, 2, on(n) ? 0xffffff : GLOW[5]); }); };
    const turns = Array.from({ length: TURNS }, function (_, t) { const q = new Pic(W, H); bulbs(q, function (n) { return n % TURNS === t; }); return q; });
    p.paste(turns[0], 0, 0);
    lit.paste(turns[0], 0, 0);
    /* snow at the back of the stage; on the warm numbers it melts */
    const snow = Paint.blanket(new Pic(W, H).rect(2, foot - S.front - S.deep + 1, W - 4, 4, INK), { deep: 2, hang: 1, seed: 72 }).each(function (c, x, y) { return lit.has(x, y) || ![WINE[4], WINE[5], INK].includes(p.get(x, y)) ? CLEAR : c; });
    return { base: p, lit: lit, snow: snow, moves: turns.slice(1), ms: SLOW, solids: [['box', 0, 0, W, S.deep + 5, 0, S.front]].concat(YEAR.split('').map(function (s, i) { return ['box', X + i * (D.w + D.gap) + 4, -6, D.w - 8, 8, 16, S.front + D.h]; })) };
}

/* everything of the party: { name: { base, lit, snow, moves, ms, swap, solids } } */
function party() {
    return { year: year(), treeLights: treeLights(), pineLights: pineLights(), topiaryLights: topiaryLights(), fountainLights: fountainLights(), gableLights: gableLights(), archLights: archLights(), stallLights: stallLights(), boatLights: boatLights(), swags: swags(), laneLights: laneLights() };
}
/* what moves in the wind with its tree */
const LIKE = { treeLights: 'tree', pineLights: 'pine' };

module.exports = { party: party, LIKE: LIKE, BULBS: BULBS };

/* to look at: node tools/world-party.js <folder> */
if (require.main === module) {
    const fs = require('fs'), path = require('path'), all = party();
    fs.mkdirSync(process.argv[2], { recursive: true });
    Object.keys(all).forEach(function (name) { ['base', 'lit', 'snow'].forEach(function (k) { if (all[name][k]) fs.writeFileSync(path.join(process.argv[2], name + '-' + k + '.png'), Paint.toPng(all[name][k])); }); });
}
