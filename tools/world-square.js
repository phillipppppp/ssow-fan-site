/* ============================================================
   Whale World — draws what lies and stands on the town square, in 3/4
   top-down view (for tools/world-art.js): the ways, the mosaic round the
   fountain, the open floor with the tail of a whale, benches from other
   sides, signs, the bridge, a flower stall, flower beds, pigeons and a
   rowing boat.

   Each thing gives { base, lit, snow, solids }, see world-street.js.
   ============================================================ */

'use strict';

const Paint = require('./world-paint.js'), Own = require('./world-signs.js'), Street = require('./world-street.js');
const Pic = Paint.Pic, INK = Paint.INK, CLEAR = Paint.CLEAR, speck = Paint.speck, chance = Paint.chance;
const { wood: WOOD, cream: CREAM, wine: WINE, brass: BRASS, stone: STONE, iron: IRON, slab: SLAB, glow: GLOW, leaf: LEAF, coral: CORAL, rose: ROSE, teal: TEAL, rope: ROPE, sea: SEA, snow: SNOW } = Paint.RAMPS;

/* snow on every edge that points up, and on the flat tops: areas [x, y, w, h, how deep] or pictures */
function frost(t, tops, white, run) {
    const { w, h } = t.base, edges = Paint.snowOn(t.base, { deep: 2, seed: w, run: run || 7 }), all = white || new Pic(w, h);
    edges.paste(all, 0, 0);
    return Street.winter(t, tops.map(function (a) { return a instanceof Pic ? [a, { deep: 3, hang: 1 }] : [new Pic(w, h).rect(a[0], a[1], a[2], a[3], INK), { deep: a[4] || 3, hang: 1 }]; }), edges);
}

/* ---------- the ground ---------- */
const MOSAIC = [0x8d9c93, 0xa3b0a4, 0xb9c2b2];
/* rings of light stone round a middle, with a band of waves; a, b: half its size, hole: how much of it lies under the fountain */
function plaza() {
    const A = 296, B = 178, p = new Pic(2 * A, 2 * B);
    for (let y = 0; y < 2 * B; y++) for (let x = 0; x < 2 * A; x++) {
        const u = (x + 0.5 - A) / A, v = (y + 0.5 - B) / B, d = Math.hypot(u, v) * 296, turn = Math.atan2(v, u) / 2 / Math.PI + 0.5;
        if (d > 296) continue;
        const slabs = function (d0, d1, n, off) { const s = ((turn * n + off) % 1 + 1) % 1, i = Math.floor(turn * n + off), t = speck(i, d0, 3) < 0.24 ? 2 : 3, w = d0 * 2 * Math.PI / n; return s * w < 1.3 || d - d0 < 1.2 ? SLAB[1] : s * w < 2.6 || d1 - d < 1.4 ? SLAB[t + 1] : (1 - s) * w < 1.2 ? SLAB[t - 1] : speck(x >> 2, y, 4) > 0.985 ? SLAB[t - 1] : SLAB[t]; };
        let c;
        if (d < 206) c = slabs(150, 206, 34, 0); else if (d < 238) c = slabs(206, 238, 44, 0.5);
        else if (d < 241) c = SLAB[0]; else if (d < 279) {
            const k = d - 241, a = turn * 40, w = 8 * Math.sin(a * 2 * Math.PI) + 19, near = k - w, stone = (Math.floor(turn * 520) + Math.floor(d / 3)) % 5 === 0;
            c = near > 0 && near < 7 || near > 13 && near < 16 || near < -11 && near > -14 ? MOSAIC[stone ? 0 : 1] : SLAB[stone ? 3 : 4];
        } else if (d < 282) c = SLAB[0]; else c = slabs(282, 296, 60, 0);
        p.set(x, y, d > 294.6 ? SLAB[1] : c);
    }
    return p;
}
/* the open space: a round floor with the tail of a whale in it */
function floor() {
    const A = 214, B = 128, p = new Pic(2 * A, 2 * B);
    for (let y = 0; y < 2 * B; y++) for (let x = 0; x < 2 * A; x++) {
        const u = (x + 0.5 - A) / A, v = (y + 0.5 - B) / B, d = Math.hypot(u, v) * A, X = x + 0.5 - A, V = (y + 0.5 - B) / 0.6;
        if (d > A) continue;
        const row = Math.floor((y + 400) / 14), i = Math.floor((x + (row % 2) * 17) / 34), t = speck(i, row, 9) < 0.2 ? 2 : 3;
        let c = (y + 400) % 14 === 0 || (x + (row % 2) * 17) % 34 === 0 ? SLAB[1] : (y + 400) % 14 === 1 ? SLAB[t + 1] : SLAB[t];
        const s = Math.abs(X), up = -V + 6;                         /* the tail: two flukes on a stem */
        const top = 62 + 26 * Math.sin(Math.min(1, s / 105) * Math.PI) - (s < 14 ? (14 - s) * 1.6 : 0) - (s > 60 ? (s - 60) * 0.42 : 0), sea = -44 + 5 * Math.cos(X / 9), low = s < 30 ? -82 : 26 + Math.pow(s / 105, 1.5) * 42;
        const tail = s < 105 && up < top && up > low && up > sea && (s >= 40 || up > 26 + s * 0.12 || s < (up > 0 ? 10 + Math.pow(up / 28, 2) * 16 : 10 + Math.pow(-up / 60, 1.4) * 14)), stone = (Math.floor(x / 4) + Math.floor(y / 3) * 3) % 7 === 0;
        /* it dives into three lines of waves */
        const wave = [[-51, 84], [-66, 66], [-81, 44]].some(function (l, k) { return s < l[1] && Math.abs(up - l[0] - 5 * Math.cos(X / 9 + k * 1.6)) < 4.4; });
        if (d < 150 && (tail || wave)) c = MOSAIC[stone ? 0 : 1];
        if (d > 156 && d < 176) { const turn = Math.atan2(v, u) * 180 / Math.PI + 180; c = Math.floor(turn / 5) % 2 ? MOSAIC[stone ? 1 : 2] : SLAB[4]; }
        if (d > 154 && d < 157 || d > 175 && d < 178 || d > A - 1.6) c = SLAB[1];
        p.set(x, y, c);
    }
    return p;
}
/* a path of smooth stones that runs away from us, 84 wide and 128 long; and one from left to right, 128 x 52 */
function pathDown() {
    const p = new Pic(84, 128), r = chance(31);
    for (let y = 0, n = 0; y < 128; y += 16, n++) { let x = 6; const cut = n % 2 ? [22, 26, 24] : [30, 18, 24]; cut.forEach(function (w) { const t = r() < 0.22 ? 2 : 3; p.rect(x, y, w, 16, SLAB[1]).rect(x, y, w - 1, 15, SLAB[t]).rect(x, y, w - 1, 1, SLAB[t + 1]).rect(x, y, 1, 15, SLAB[t + 1]); x += w; }); }
    [0, 78].forEach(function (x) { for (let y = 0; y < 128; y += 32) p.rect(x, y, 6, 32, SLAB[1]).rect(x, y, 5, 31, SLAB[4]).rect(x, y, 1, 31, SLAB[5]); });
    return p;
}
function pathAcross() {
    const p = new Pic(128, 128), r = chance(33);
    for (let row = 0; row < 3; row++) for (let x = 0, n = 0; x < 128; n++) { const w = [30, 34, 32, 32][n % 4], X = x + row * 11, t = r() < 0.22 ? 2 : 3; for (let i = 0; i < w; i++) for (let j = 0; j < 14; j++) p.set((X + i) % 128, 6 + row * 14 + j, i === w - 1 || j === 13 ? SLAB[1] : i === 0 || j === 0 ? SLAB[t + 1] : SLAB[t]); x += w; }
    [0, 48].forEach(function (y) { for (let x = 0; x < 128; x += 32) p.rect(x, y, 32, 6, SLAB[1]).rect(x, y, 31, 5, SLAB[4]).rect(x, y, 31, 1, SLAB[5]); });
    return p;
}
function carpet() {
    const p = new Pic(74, 50); p.rect(0, 0, 74, 50, INK).rect(1, 0, 72, 49, WINE[2]).rect(5, 0, 64, 45, BRASS[2]).rect(7, 0, 60, 43, WINE[3]);
    for (let y = 2; y < 42; y += 4) p.rect(8, y, 58, 1, WINE[2]);
    p.stamp(32, 17, ['.....x.....', '.....x.....', '....xxx....', 'xxxxxxxxxxx', '..xxxxxxx..', '...xxxxx...', '..xxx.xxx..', '..xx...xx..', '.x.......x.'], { x: BRASS[4] });
    return p;
}

/* ---------- to sit on: seen from behind, and from the side ---------- */
function benchBack() {
    const W = 98, H = 56, p = new Pic(W, H);
    p.rect(4, 14, 90, 9, INK).rect(5, 15, 88, 7, WOOD[6]).rect(5, 15, 88, 1, WOOD[4]);      /* a bit of the seat behind the back */
    [2, 88].forEach(function (x) { p.rect(x, 6, 8, 20, INK).rect(x + 1, 7, 6, 18, IRON[3]).rect(x + 1, 7, 2, 18, IRON[5]); });
    [[16, 11], [28, 6], [35, 6]].forEach(function (b, n) { p.rect(5, b[0] - 1, 88, b[1] + 2, INK).rect(6, b[0], 86, b[1], WOOD[3]).rect(6, b[0], 86, 1, WOOD[4]).rect(6, b[0] + b[1] - 1, 86, 1, WOOD[1]); if (!n) p.rect(6, b[0], 86, 3, WOOD[6]).rect(6, b[0], 86, 1, WOOD[7]); });
    [14, 78].forEach(function (x) { p.rect(x, 18, 6, 36, INK).rect(x + 1, 19, 4, 34, IRON[2]).rect(x + 1, 19, 1, 34, IRON[4]).rect(x - 1, 51, 8, 4, INK).rect(x, 52, 6, 2, IRON[3]); });
    return frost({ base: p.outline(), solids: [['box', 5, -1, 88, 24, 8, 14], ['box', 6, -1, 86, 4, 6, 38]] }, [[6, 11, 86, 3], [6, 15, 86, 2]]);
}
function benchSide() {                                              /* its back on the left: it looks to the right */
    const W = 46, H = 92, p = new Pic(W, H);
    p.rect(12, 24, 30, 58, INK).rect(13, 25, 28, 50, WOOD[1]);
    [13, 20, 27, 34].forEach(function (x, n) { p.rect(x, 25, 6, 50, WOOD[6]).rect(x, 25, 1, 50, n ? WOOD[7] : WOOD[4]); });
    p.rect(13, 75, 28, 5, WOOD[3]).rect(13, 75, 28, 1, WOOD[7]);
    p.rect(6, 2, 8, 80, INK).rect(7, 3, 6, 52, WOOD[6]).rect(7, 3, 2, 52, WOOD[7]).rect(12, 3, 1, 52, WOOD[4]).rect(7, 55, 6, 26, WOOD[3]).rect(7, 55, 6, 1, WOOD[5]).rect(7, 64, 6, 1, WOOD[1]).rect(7, 72, 6, 1, WOOD[1]);
    [[12, 16], [12, 62]].forEach(function (a) { p.rect(a[0], a[1], 30, 7, INK).rect(a[0] + 1, a[1] + 1, 28, 3, IRON[4]).rect(a[0] + 1, a[1] + 1, 28, 1, IRON[5]).rect(a[0] + 1, a[1] + 4, 28, 2, IRON[2]); });
    [9, 36].forEach(function (x) { p.rect(x - 1, 78, 6, 13, INK).rect(x, 78, 4, 12, IRON[2]).rect(x, 78, 1, 12, IRON[4]); });
    return frost({ base: p.outline(), solids: [['box', 12, -8, 30, 56, 8, 14], ['box', 6, -8, 8, 56, 6, 38]] }, [[14, 25, 27, 48, 2], [7, 3, 6, 52, 3]]);
}
function mirrored(t) { const w = t.base.w, turn = function (p) { return new Pic(w, p.h).paste(p, 0, 0, true); }; return { base: turn(t.base), snow: turn(t.snow), solids: t.solids.map(function (s) { return [s[0], w - s[1] - s[3], s[2], s[3], s[4], s[5], s[6]]; }) }; }

/* ---------- signs ---------- */
function plate(p, x, y, w, h) { p.rect(x - 1, y - 1, w + 2, h + 5, INK).rect(x, y, w, 3, WOOD[6]).rect(x, y, w, 1, WOOD[5]).rect(x, y + 3, w, h, WOOD[4]).rect(x, y + h + 2, w, 1, WOOD[2]).rect(x + 3, y + 6, w - 6, h - 6, INK).rect(x + 4, y + 7, w - 8, h - 8, CREAM[5]).rect(x + 4, y + 7, w - 8, 1, CREAM[3]); }
function soon(p, x, y, w, name) { plate(p, x, y, w, 34); Own.small(p, name, x + Math.round((w - Own.smallWide(name)) / 2), y + 10, WINE[2]); Own.small(p, 'COMING SOON', x + Math.round((w - Own.smallWide('COMING SOON')) / 2), y + 21, WOOD[1]); }
function signGate() {
    const p = new Pic(92, 66);
    [16, 70].forEach(function (x) { p.rect(x - 1, 34, 7, 31, INK).rect(x, 34, 5, 30, WOOD[3]).rect(x, 34, 1, 30, WOOD[5]).rect(x + 4, 34, 1, 30, WOOD[2]); });
    soon(p, 4, 3, 84, 'APARTMENTS');
    return frost({ base: p.outline(), solids: [['box', 15, -1, 7, 4, 0, 26], ['box', 69, -1, 7, 4, 0, 26], ['box', 4, -1, 84, 4, 26, 62]] }, [[4, 3, 84, 3]]);
}
function barrier() {
    const W = 104, p = new Pic(W, 84), lit = new Pic(W, 84);
    [5, 91].forEach(function (x) { p.rect(x - 1, 30, 10, 52, INK).rect(x, 31, 8, 50, IRON[3]).rect(x, 31, 2, 50, IRON[5]).rect(x + 6, 31, 2, 50, IRON[2]).rect(x - 3, 78, 14, 5, INK).rect(x - 2, 79, 12, 3, IRON[3]); });
    [44, 62].forEach(function (y) { p.rect(1, y - 1, W - 2, 13, INK); for (let i = 0; i < W - 4; i++) for (let j = 0; j < 11; j++) { const red = Math.floor((i + j + 6) / 12) % 2, R = red ? CORAL : CREAM; p.set(2 + i, y + j, j < 2 ? R[red ? 3 : 5] : j > 8 ? R[red ? 1 : 3] : R[red ? 2 : 4]); } });
    soon(p, 10, 2, 84, 'HARBOUR');
    [3, 93].forEach(function (x) { p.rect(x - 1, 34, 10, 9, INK).rect(x, 35, 8, 7, GLOW[2]).rect(x + 1, 36, 3, 3, GLOW[4]).rect(x, 42, 8, 1, IRON[1]); lit.rect(x, 35, 8, 7, GLOW[3]).rect(x + 2, 36, 4, 4, GLOW[5]); });      /* a lamp at each side */
    return frost({ base: p.outline(), lit: lit, solids: [['box', 2, -1, W - 4, 4, 0, 40], ['box', 10, -1, 84, 4, 40, 80]] }, [[10, 2, 84, 3], [12, 44, W - 24, 2, 2]]);
}
function signpost() {
    const W = 124, H = 124, p = new Pic(W, H), C = 62;
    p.oval(C - 11, H - 14, 24, 13, INK).oval(C - 10, H - 13, 22, 11, STONE[4]).rect(C - 3, 8, 8, H - 14, INK).rect(C - 2, 8, 6, H - 15, WOOD[4]).rect(C - 2, 8, 2, H - 15, WOOD[6]).rect(C + 3, 8, 1, H - 15, WOOD[2]);
    p.oval(C - 5, 1, 12, 12, INK).oval(C - 4, 2, 10, 10, BRASS[3]).oval(C - 4, 2, 6, 5, BRASS[5]);
    [['ARCADE', -1, 16, WINE], ['CIGARS', -1, 34, TEAL], ['POOL', 1, 52, WINE], ['HARBOUR', -1, 70, TEAL]].forEach(function (a) {
        const w = Own.smallWide(a[0]) + 16, y = a[2], x = a[1] > 0 ? C - 8 : C + 10 - w, tip = a[1] > 0 ? x + w : x - 1, R = a[3];
        const q = new Pic(W, H).rect(x, y, w, 14, R[2]);
        for (let j = 0; j < 14; j++) { const n = 7 - Math.abs(j - 6.5); for (let i = 0; i < n; i++) q.set(tip + a[1] * i, y + j, R[2]); }
        q.each(function (c, X, Y) { return Y === y ? R[4] : Y === y + 1 ? R[3] : Y === y + 13 ? R[1] : c; });
        p.paste(q.outline(), 0, 0); Own.small(p, a[0], x + 8 + (a[1] > 0 ? 1 : -1), y + 4, CREAM[5]);
    });
    return frost({ base: p.outline(), solids: [['box', C - 3, -4, 7, 5, 0, 116], ['box', C - 40, -4, 80, 3, 40, 106]] }, [], null, 5);
}
function notice() {                                                 /* the notice board, with a little roof */
    const W = 104, H = 104, p = new Pic(W, H), r = chance(6);
    [12, 84].forEach(function (x) { p.rect(x - 1, 30, 9, 73, INK).rect(x, 30, 7, 72, WOOD[3]).rect(x, 30, 2, 72, WOOD[5]).rect(x + 5, 30, 2, 72, WOOD[2]); });
    p.rect(9, 28, 86, 54, INK).rect(10, 29, 84, 52, WOOD[5]).rect(10, 79, 84, 2, WOOD[3]).rect(14, 33, 76, 44, WOOD[1]).rect(15, 34, 74, 42, ROPE[2]);
    for (let i = 0; i < 260; i++) p.set(15 + Math.floor(r() * 74), 34 + Math.floor(r() * 42), ROPE[r() < 0.5 ? 1 : 3]);
    [[19, 38, 17, 21, 5, WINE], [40, 37, 25, 16, 4, TEAL], [69, 39, 16, 20, 5, CORAL], [42, 57, 20, 15, 5, TEAL], [23, 63, 14, 10, 4, CORAL], [67, 63, 18, 10, 4, WINE]].forEach(function (n) { p.rect(n[0] + 1, n[1] + 1, n[2], n[3], WOOD[1]).rect(n[0], n[1], n[2], n[3], CREAM[n[4]]).rect(n[0] + 2, n[1] + 3, n[2] - 4, 2, n[5][2]); for (let y = n[1] + 7; y < n[1] + n[3] - 2; y += 3) p.rect(n[0] + 2, y, n[2] - 4 - (y % 2) * 3, 1, CREAM[1]); p.rect(n[0] + (n[2] >> 1), n[1] - 1, 2, 2, CORAL[2]); });
    for (let j = 0; j < 26; j++) { const e = Math.round(j * 0.2); p.rect(6 - e, 2 + j, 92 + 2 * e, 1, j % 8 === 7 ? TEAL[1] : j === 0 ? TEAL[5] : TEAL[j < 14 ? 3 : 2]); if (j % 8 !== 7) for (let x = 6 - e + (Math.floor(j / 8) % 2 ? 6 : 0); x < 98 + e; x += 12) p.set(x, 2 + j, TEAL[1]); }
    p.rect(1, 28, 102, 4, INK).rect(2, 28, 100, 3, WOOD[4]).rect(2, 28, 100, 1, WOOD[6]);
    return frost({ base: p.outline(), solids: [['box', 12, -1, 7, 5, 0, 24], ['box', 84, -1, 7, 5, 0, 24], ['box', 9, -1, 86, 5, 24, 74], ['box', 2, 3, 100, 18, 72, 90]] }, [[4, 3, 96, 22, 4]]);
}

/* ---------- a stall with flowers ---------- */
function stall() {
    const W = 150, H = 136, p = new Pic(W, H), r = chance(12);
    [10, 135].forEach(function (x) { p.rect(x - 1, 40, 7, 94, INK).rect(x, 40, 5, 93, WOOD[4]).rect(x, 40, 1, 93, WOOD[6]).rect(x + 4, 40, 1, 93, WOOD[2]); });
    p.rect(16, 50, 119, 40, 0x3d2a2c);
    p.rect(9, 84, 132, 48, INK).rect(10, 85, 130, 18, WOOD[5]).rect(10, 85, 130, 1, WOOD[3]).rect(10, 101, 130, 2, WOOD[7]).rect(10, 103, 130, 28, WOOD[3]);
    for (let x = 10; x < 140; x += 13) p.rect(x, 103, 1, 28, WOOD[1]).rect(x + 1, 103, 1, 28, WOOD[4]);
    Own.small(p, 'FLOWERS', 54, 113, CREAM[5]);
    const bunch = function (x, y, B, seed) {
        const q = new Pic(W, H); Paint.foliage(q, [[x, y - 11, 10, 8]], seed, LEAF, { rough: 0.5, base: 2.8 }); q.outline(LEAF[0]);
        for (let i = 0; i < 9; i++) { const a = x - 8 + Math.floor(r() * 15), b = y - 19 + Math.floor(r() * 12); q.stamp(a, b, ['.aa.', 'aaba', 'abba', '.bb.'], { a: B[B.length - 2], b: B[B.length - 3] }); }
        p.rect(x - 7, y - 6, 14, 14, INK).rect(x - 6, y - 5, 12, 12, IRON[4]).rect(x - 6, y - 5, 3, 12, IRON[5]).rect(x + 4, y - 5, 2, 12, IRON[2]).rect(x - 6, y + 1, 12, 1, IRON[2]).paste(q, 0, 0);
    };
    [[25, CORAL], [45, ROSE], [65, BRASS], [85, CORAL], [105, SNOW], [125, ROSE]].forEach(function (b, i) { bunch(b[0], 91, b[1], 60 + i); });
    /* the cloth on top: we look on it */
    const roof = new Pic(W, H);
    for (let j = 0; j < 40; j++) { const e = Math.round(4 * (1 - j / 39)); for (let i = e; i < W - 4 - e; i++) { const n = Math.floor((i - e) / (W - 4 - 2 * e) * 13), R = n % 2 ? CREAM : ROSE; roof.set(2 + i, 4 + j, R[j < 3 ? 2 : j < 18 ? 3 - (n % 2 ? 0 : 1) : 3 + (n % 2)]); } }
    for (let i = 0; i < W - 4; i++) { const n = Math.floor(i / (W - 4) * 13), k = i % 11.23, R = n % 2 ? CREAM : ROSE, deep = k < 1.5 || k > 9.7 ? 6 : 9; for (let j = 0; j < deep; j++) roof.set(2 + i, 44 + j, R[n % 2 ? 3 : 1]); }
    p.paste(roof.outline(), 0, 0);
    p.tone(16, 54, 119, 8, -1);
    return frost({ base: p.outline(), solids: [['box', 9, -3, 132, 28, 0, 46], ['box', 3, 0, 144, 46, 84, 92]] }, [[6, 5, 138, 36, 4]]);
}

/* a round bed of flowers with an edge of stone */
function bed(seed, blooms) {
    const W = 116, H = 78, p = new Pic(W, H), white = new Pic(W, H), cx = 58, cy = 42;
    p.oval(1, cy - 24 + 8, 114, 50, INK).rect(1, cy, 114, 9, INK);
    const side = new Pic(W, H).oval(2, cy - 23 + 7, 112, 48, STONE[3]).rect(2, cy, 112, 8, STONE[3]);
    side.each(function (c, x) { const k = (x - cx) / 56; return STONE[(k < -0.4 ? 4 : k < 0.4 ? 3 : 2) - ((x + 4) % 19 === 0 ? 1 : 0)]; });
    p.paste(side, 0, 0).oval(2, cy - 24, 112, 48, STONE[6]).oval(3, cy - 23, 109, 46, STONE[5]).oval(9, cy - 20, 98, 40, INK).oval(10, cy - 19, 96, 38, WOOD[0]);
    const g = new Pic(W, H);
    Paint.foliage(g, [[30, 38, 20, 12], [86, 38, 20, 12], [58, 28, 30, 15], [44, 47, 26, 11], [74, 47, 24, 11]], seed, LEAF, { rough: 0.35, base: 2.7, snow: white });
    g.outline(LEAF[0]);
    const r = chance(seed), rim = new Pic(W, H).oval(3, cy - 23, 110, 46, INK).oval(8, cy - 21, 100, 42, CLEAR);
    g.each(function (c, x, y) { rim.set(x, y, CLEAR); return c; });
    for (let n = 0, k = 0; n < 34 && k < 900; k++) { const x = 12 + Math.floor(r() * 90), y = 14 + Math.floor(r() * 42), B = blooms[n % blooms.length]; if (![[-1, 0], [4, 0], [0, 4], [3, 4]].every(function (d) { return g.has(x + d[0], y + d[1]); })) continue; g.stamp(x, y, ['.aa.', 'abba', 'abca', '.cc.'], { a: B[B.length - 2], b: B[B.length - 1], c: B[B.length - 3] }); n++; }
    p.paste(g, 0, 0);
    return Street.winter({ base: p.outline(), solids: [['oval', 2, -1, 112, 48, 0, 10], ['oval', 14, -4, 88, 36, 10, 24]] }, [[rim, { deep: 2, hang: 1 }]], white);
}

/* ---------- posts with a rope of velvet ---------- */
function ropes() {
    const W = 14, H = 74, p = new Pic(W, H);
    [16, 70].forEach(function (y) { p.oval(1, y - 5, 12, 8, INK).oval(2, y - 4, 10, 6, BRASS[2]).oval(2, y - 4, 8, 4, BRASS[4]); });
    for (let t = 0; t <= 54; t++) { const y = -14 + t + 16 + Math.round(7 * Math.sin(t / 54 * Math.PI)); p.rect(5, y, 4, 2, WINE[3]).set(5, y, WINE[5]).set(4, y, INK).set(9, y, INK); }
    [[16, 0], [70, 54]].forEach(function (a) { p.rect(4, a[1] + 2, 6, a[0] - a[1] - 3, INK).rect(5, a[1] + 2, 4, a[0] - a[1] - 3, BRASS[3]).rect(5, a[1] + 2, 1, a[0] - a[1] - 3, BRASS[5]).rect(8, a[1] + 2, 1, a[0] - a[1] - 3, BRASS[1]).oval(3, a[1] - 1, 8, 7, INK).oval(4, a[1], 6, 5, BRASS[4]); });
    return frost({ base: p, solids: [['box', 4, 0, 6, 4, 0, 18], ['box', 5, -4, 4, 50, 5, 8], ['box', 4, -54, 6, 4, 0, 18]] }, [], null, 3);
}

/* ---------- the bridge: it runs towards us, over the water ---------- */
function bridge(long) {
    const W = 178, X = 14, w = 128, p = new Pic(W, long);
    for (let y = 62; y < long; y++) for (let x = X + w; x < W; x++) if (x < X + w + 26 - (y < 76 ? 76 - y : 0)) p.set(x, y, Paint.faded(0x143548, 95));      /* its shadow on the water */
    for (let row = 0, y = 0; y < long; y += 15, row++) for (let x = X + 16 - (row % 2 ? 14 : 0), n = 0; x < X + w - 16; n++) { const wd = 28, a = Math.max(X + 16, x), b = Math.min(X + w - 16, x + wd), t = speck(n, row, 19) < 0.25 ? 2 : 3; p.rect(a, y, b - a, 15, SLAB[1]).rect(a, y, b - a - 1, 14, SLAB[t]).rect(a, y, b - a - 1, 1, SLAB[t + 1]); x += wd; }
    p.each(function (c, x) { return x >= X + 16 && x < X + 30 && Paint.known(c) ? Paint.shift(c, -1) : c; });
    [X, X + w - 16].forEach(function (x) {
        p.rect(x - 1, 0, 18, long, INK);
        for (let y = 0; y < long; y += 32) p.rect(x, y, 16, 32, STONE[2]).rect(x, y, 16, 31, STONE[5]).rect(x, y, 2, 31, STONE[6]).rect(x + 13, y, 3, 31, STONE[4]).rect(x, y, 16, 1, STONE[6]);
    });
    /* nobody walks here yet: the snow lies on all of it */
    const snow = Paint.blanket(new Pic(W, long).rect(X, 0, 16, long, INK).rect(X + w - 16, 0, 16, long, INK), { deep: 3, hang: 0, seed: 71, open: false }), field = new Pic(W, long);
    for (let y = 0; y < long; y++) for (let x = X + 16; x < X + w - 16; x++) { const v = Paint.cloud(x, y * 2, 16, 73); if (y > 44 + v * 9) field.set(x, y, SNOW[v > 0.62 ? 5 : v < 0.22 ? 3 : 4]); }
    field.each(function (c, x, y) { return x < X + 19 || y > 0 && !field.has(x, y - 1) ? SNOW[2] : c; });
    return { base: p, snow: field.paste(snow, 0, 0), solids: [] };
}

/* ---------- pigeons, a rowing boat ---------- */
const DOVE = { k: 0x474c63, g: 0x8a93a8, G: 0x69718a, l: 0xb4bccd, n: 0x4f8f86, o: 0xe07a5a, w: 0xe6eaf2, d: 0x474c63 };
function pigeons() {
    const s = function (rows) { return { base: new Pic(rows[0].length, rows.length).stamp(0, 0, rows, DOVE) }; };
    return {
        dove: s(['..kkk...........', '.kgggk..........', 'okgkgk..........', '.kgnnkkkkk......', '..knngllllkkk...', '..kggglllGGGdkk.', '...kgggggGGGdddk', '....kkgggggkkkk.', '......kkkkk.....', '......o..o......']),
        dovePeck: s(['......kkkkk.....', '....kklllllkkk..', '...kggllllGGGdkk', '..kggggggGGGGddk', '.kgnnggggggkkkk.', '.kgnkkkkkkk.....', 'kgkgko..o.......', 'okkk............']),
        doveUp: s(['.......kk.........kk..', '......kllk.......klk..', '......klglk....kklgk..', '.......klggk..klgGk...', '..kkk...kGggkkgGGk....', '.kgggk...kGggggGk.....', 'okgkggkkkkgggggkkkk...', '.kkgnnggggggggGGdddkk.', '...kknnggggggkkkkkkk..', '.....kkkkkkkk.........']),
        doveDown: s(['..kkk.................', '.kgggk...........kkkk.', 'okgkggkkkkkkkkkkkdddk.', '.kkgnnggggggggggGGdk..', '...kknngggggggkkkkk...', '.....kkGGggGGk........', '......kGgGGk..........', '.....kGgGk............', '....kdddk.............', '.....kkk..............'])
    };
}
function rowboat() {
    const W = 124, H = 60, p = new Pic(W, H);
    const hull = new Pic(W, H).oval(3, 14, 116, 44, WINE[2]).rect(0, 0, W, 24, CLEAR).oval(3, 5, 116, 38, WINE[2]);
    hull.each(function (c, x, y) { return y > 48 ? WINE[1] : x < 40 ? WINE[3] : c; });
    p.paste(hull.outline(), 0, 0).oval(3, 4, 116, 38, WOOD[6]).oval(5, 5, 113, 36, WOOD[5]).oval(9, 8, 104, 30, INK).oval(10, 9, 102, 28, WOOD[2]);
    const inside = new Pic(W, H).oval(12, 15, 98, 21, WOOD[4]);
    p.paste(inside.each(function (c, x, y) { return y % 5 === 0 ? WOOD[2] : c; }), 0, 0);
    [34, 72].forEach(function (x) { const q = new Pic(W, H).rect(x, 8, 14, 30, WOOD[6]).rect(x, 8, 2, 30, WOOD[7]).rect(x + 12, 8, 2, 30, WOOD[4]); q.outline(); p.paste(q, 0, 0); });
    p.line(18, 6, 96, 35, INK).line(18, 7, 96, 36, WOOD[7]).line(18, 8, 96, 37, WOOD[5]).line(18, 9, 96, 38, INK).oval(90, 31, 20, 9, INK).oval(91, 32, 18, 7, WOOD[7]);
    /* small waves along its side, like at the big boat */
    const waves = [0, 1, 2, 3].map(function (n) {
        const q = new Pic(W, H), turn = n * Math.PI / 2;
        for (let x = 8; x < 116; x++) { const k = (x - 61) / 58, y = Math.round(36 + 21 * Math.sqrt(Math.max(0, 1 - k * k))), v = Math.sin(x * 0.42 + turn) + 0.5 * Math.sin(x * 0.17 - turn); q.set(x, y, SEA[v > 0.1 ? 6 : 5]).set(x, y + 1, SEA[v > 0.6 ? 5 : 2]); }
        return q;
    });
    p.paste(waves[0], 0, 0);
    const t = frost({ base: p, solids: [], moves: waves.slice(1), ms: 260 }, [[34, 8, 14, 28], [72, 8, 14, 28]], null, 6);
    t.moves = t.moves.map(function (m) { return new Pic(W, t.base.h).paste(m, 0, t.base.h - H); });
    return t;
}

module.exports = {
    plaza: plaza, floor: floor, pathDown: pathDown, pathAcross: pathAcross, carpet: carpet, benchBack: benchBack, benchSide: benchSide, benchSideB: function () { return mirrored(benchSide()); }, signGate: signGate, barrier: barrier,
    signpost: signpost, notice: notice, stall: stall, bedA: function () { return bed(71, [ROSE, SNOW]); }, bedB: function () { return bed(75, [CORAL, BRASS]); }, ropes: ropes, bridge: bridge, pigeons: pigeons, rowboat: rowboat
};
