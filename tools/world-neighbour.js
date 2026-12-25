/* ============================================================
   Whale World — draws the house next to the lounge in 3/4 top-down
   view (for tools/world-art.js): an old house with a boat shed, and a
   big clock in its gable. Its hands are not in the picture: draw.js puts
   them on it, so that they show the real time.

   Its gable faces us, so its roof runs away from us: we look down on
   both sides of it. Light and shadows as in world-lounge.js.

   neighbour() gives { base, lit, snow, solids }, see world-lounge.js.
   ============================================================ */

'use strict';

const Paint = require('./world-paint.js');
const Parts = require('./world-houses.js').parts;

const Pic = Paint.Pic, INK = Paint.INK;
const { brick: BRICK, wood: WOOD, cream: CREAM, wine: WINE, slate: SLATE, brass: BRASS, stone: STONE, glass: GLASS, glow: GLOW, rose: ROSE, snow: SNOW } = Paint.RAMPS;

/* In art pixels. The wall runs from left to right; peak: the row where the top of the roof ends in front;
   half: how far the roof reaches to both sides of its middle; back: so many rows of it lie behind each other;
   clock: its middle, so high above the foot, half its size, and how long its hands are */
const HOUSE = { w: 206, h: 415, left: 18, right: 188, middle: 103, foot: 414, peak: 113, half: 94, back: 104, deep: 96, clock: { x: 103, up: 208, r: 29, hour: 13, minute: 21 } };
const down = function (i) { return Math.round(i / 0.76); };             /* so much lower is the roof `i` pixels from its middle */

/* fn(x, how far from the middle, -1 for the left side or 1 for the right one, the row of its front edge) for every column of the roof */
function columns(fn) { const G = HOUSE; for (let i = 0; i <= G.half; i++) [-1, 1].forEach(function (s) { if (i || s < 0) fn(G.middle + s * i, i, s, G.peak + down(i)); }); }

/* both sides of the roof: rows of tiles from the top to the edge, the left ones in the light */
function roof(p) {
    const G = HOUSE, C = G.middle;
    columns(function (x, i, s, front) {
        const row = Math.floor(i / 7), k = i % 7, light = s < 0 ? 4 : 2;
        for (let y = front - G.back; y < front; y++) {
            const v = y - down(i) + 600 + (row % 2) * 6, n = Paint.speck(row, Math.floor(v / 12), s < 0 ? 91 : 92), t = light + (n < 0.2 ? -1 : n > 0.8 ? 1 : 0);
            p.set(x, y, BRICK[k === 6 ? light - 2 : k === 5 && s < 0 ? t - 1 : v % 12 === 0 ? t - 1 : k === 0 ? t + 1 : t]);
        }
    });
    /* the gutters at both sides */
    const low = G.peak + down(G.half);
    p.rect(C - G.half - 3, low - G.back, 4, G.back + 7, WOOD[4]).rect(C - G.half - 3, low - G.back, 1, G.back + 7, WOOD[6]).rect(C - G.half, low - G.back, 1, G.back, WOOD[1]);
    p.rect(C + G.half, low - G.back, 4, G.back + 7, WOOD[3]).rect(C + G.half, low - G.back, 1, G.back, WOOD[1]).rect(C + G.half + 3, low - G.back, 1, G.back + 7, WOOD[2]);
    /* round tiles along the top */
    for (let y = G.peak - G.back - 1; y < G.peak + 2; y++) [6, 6, 5, 4, 3, 2, 1].forEach(function (t, n) { p.set(C - 3 + n, y, BRICK[(G.peak - y + 200) % 11 === 0 ? Math.max(1, t - 2) : t]); });
}

/* the front edge of the roof: the ends of the tiles, and a board below them */
function verge(p) {
    const G = HOUSE, C = G.middle;
    columns(function (x, i, s, front) {
        const tile = i % 7, R = s < 0 ? 0 : -1;
        [6, 5, 4, 3].forEach(function (t, j) { p.set(x, front + j, BRICK[tile === 6 ? 1 : t + R]); });
        p.set(x, front + 4, INK).set(x, front + 5, WOOD[6 + 2 * R]);
        for (let j = 6; j < 10; j++) p.set(x, front + j, WOOD[4 + R]);
        p.set(x, front + 10, WOOD[2 + R]).set(x, front + 11, INK);
    });
    p.oval(C - 5, G.peak - 4, 11, 11, INK).oval(C - 4, G.peak - 3, 9, 9, BRICK[4]).oval(C - 4, G.peak - 3, 7, 6, BRICK[6]).oval(C - 2, G.peak - 1, 5, 5, BRICK[2]);
}

function neighbour() {
    const G = HOUSE, W = G.w, H = G.h, B = G.foot, L = G.left, R = G.right, C = G.middle, Z = B - 305, p = new Pic(W, H), lit = new Pic(W, H), snow = new Pic(W, H), tops = [];
    p.white = new Pic(W, H);
    const lies = function (x, y, w, h, o) { tops.push([new Pic(W, H).rect(x, y, w, h, INK), o || { deep: 2, hang: 1 }]); };
    const beam = function (x, y, w, h) {
        p.rect(x, y, w, h, WOOD[2]);
        if (w > h) p.rect(x, y, w, 1, WOOD[4]).rect(x, y + h - 1, w, 1, WOOD[1]); else p.rect(x, y, 1, h, WOOD[4]).rect(x + w - 1, y, 1, h, WOOD[1]);
    };
    const slope = function (y) { return Math.round((y - 12) * 0.76); };       /* half the width of the gable, y rows below Z */

    roof(p);

    /* ---------- the front wall: plaster in a frame of beams ---------- */
    p.rect(L, Z + 124, R - L, B - Z - 124, CREAM[4]);
    for (let y = 14; y < 134; y++) p.rect(Math.max(L, C - slope(y)), Z + y, Math.min(R - L, 2 * slope(y) + 1), 1, CREAM[4]);
    for (let y = 14; y < 206; y++) for (let x = L; x < R; x++) if (p.get(x, Z + y) === CREAM[4]) { const v = Paint.cloud(x, y, 11, 80); if (v > 0.86) p.set(x, Z + y, CREAM[5]); else if (v < 0.08 || x > R - 6) p.set(x, Z + y, CREAM[3]); }
    [70, 126, 206].forEach(function (y) { const half = y < 124 ? slope(y) : (R - L) / 2; beam(Math.max(L, C - half), Z + y, Math.min(R - L, 2 * half + 1), 6); });
    [[C - 3, 14, 56], [C - 33, 76, 50], [C + 28, 76, 50], [L, 132, 74], [R - 6, 132, 74], [C - 3, 132, 74]].forEach(function (b) { beam(b[0], Z + b[1], 6, b[2]); });
    [[L + 6, 206, L + 26, 132], [R - 7, 206, R - 27, 132]].forEach(function (d) { for (let k = 0; k < 6; k++) p.line(d[0] + k, Z + d[1] - 1, d[2] + k, Z + d[3], k === 0 ? WOOD[4] : k === 5 ? WOOD[1] : WOOD[2]); });
    /* the clock in the gable: a ring of brass, a pale face, and a mark for every hour */
    const K = G.clock, cy = B - K.up, disc = function (q, r, c) { return q.oval(C - r, cy - r, 2 * r + 1, 2 * r + 1, c); };
    disc(p, K.r + 1, INK);
    disc(p, K.r, BRASS[3]).each(function (c, x, y) { return c !== BRASS[3] ? c : BRASS[x - C + y - cy < -20 ? 4 : x - C + y - cy > 22 ? 1 : 2]; }, C - K.r, cy - K.r, 2 * K.r + 1, 2 * K.r + 1);
    disc(p, K.r - 4, INK); disc(p, K.r - 5, CREAM[5]);
    disc(new Pic(W, H), K.r - 5, INK).each(function (c, x, y) { lit.set(x, y, Math.hypot(x - C, y - cy) < 13 ? GLOW[5] : GLOW[4]); return c; });
    for (let h = 0; h < 12; h++) {
        const u = Math.sin(h * Math.PI / 6), v = -Math.cos(h * Math.PI / 6), big = h % 3 === 0;
        for (let r = big ? K.r - 11 : K.r - 9; r <= K.r - 7; r += 0.5) for (let i = 0; i < (big ? 3 : 1); i++) {
            const x = Math.round(C + u * r) + (big && v ? i - 1 : 0), y = Math.round(cy + v * r) + (big && !Math.round(v) ? i - 1 : 0);
            p.set(x, y, WOOD[1]); lit.set(x, y, Paint.CLEAR);
        }
    }
    /* the windows upstairs */
    [[52, false], [146, true]].forEach(function (one, n) {
        const x = one[0] - 13, y = Z + 143;
        Parts.sash(p, lit, x, y, 28, 38, 2, 3, CREAM);
        Parts.curtains(p, lit, x + 2, y + 2, 24, 34, 6);
        [x - 12, x + 30].forEach(function (s) {
            p.rect(s - 1, y - 1, 12, 40, INK).rect(s, y, 10, 38, WINE[2]).rect(s, y, 10, 2, WINE[5]).rect(s, y + 2, 1, 36, WINE[3]).rect(s + 9, y, 1, 38, WINE[1]);
            p.rect(s + 2, y + 5, 6, 13, WINE[1]).rect(s + 3, y + 6, 5, 12, WINE[3]).rect(s + 2, y + 22, 6, 13, WINE[1]).rect(s + 3, y + 23, 5, 12, WINE[3]);
            lies(s, y, 10, 2, { deep: 1, hang: 0 });
        });
        Parts.ledge(p, x - 3, y - 6, 34, 2, 3);
        lies(x - 3, y - 6, 34, 2);
        if (one[1]) Parts.flowerBox(p, lit, x - 4, y + 34, 36, 30 + n, ROSE);
        else { Parts.ledge(p, x - 3, y + 39, 34, 3, 2); lies(x - 3, y + 39, 34, 3); }
    });
    /* the shadow of the roof on the wall */
    [-1, 1].forEach(function (s) { const a = G.peak + 12, b = a + down(86); Parts.shaded(p, [[C, a], [C + s * 86, b], [C + s * 86, b + 9], [C, a + 9]]); });

    /* ---------- downstairs: stone, a bit further back than the floor above it ---------- */
    p.rect(L, Z + 212, R - L, B - Z - 212, STONE[1]);
    for (let y = Z + 213, n = 0; y < B - 2; y += 10, n++) for (let x = L - (n % 2 ? 9 : 0); x < R;) {
        const wd = 14 + Math.floor(Paint.speck(x, n, 5) * 10), t = 3 + (Paint.speck(x, n, 6) < 0.25 ? -1 : Paint.speck(x, n, 7) < 0.3 ? 1 : 0), a = Math.max(L, x), b = Math.min(R, x + wd - 1);
        if (b > a) p.rect(a, y, b - a, 9, STONE[t]).rect(a, y, b - a, 1, STONE[t + 1]).rect(a, y + 8, b - a, 1, STONE[t - 1]);
        x += wd;
    }
    /* the big doors of the shed */
    const arch = new Pic(W, H).oval(30, Z + 220, 86, 60, SLATE[2]).rect(30, Z + 250, 86, B - Z - 250, SLATE[2]);
    p.paste(arch.copy().outline(STONE[5]).outline(STONE[5]).outline(STONE[4]).outline(STONE[1]), 0, 0);
    arch.each(function (c, x) { const i = (x - 30) % 9; return i === 0 ? SLATE[1] : i === 1 ? SLATE[4] : SLATE[3]; });
    p.paste(arch.outline(), 0, 0).rect(72, Z + 221, 2, B - Z - 221, INK);
    [242, 284].forEach(function (y) { p.rect(32, Z + y, 38, 5, INK).rect(33, Z + y + 1, 36, 3, STONE[1]).rect(33, Z + y + 1, 36, 1, STONE[3]).rect(76, Z + y, 38, 5, INK).rect(77, Z + y + 1, 36, 3, STONE[1]).rect(77, Z + y + 1, 36, 1, STONE[3]); });
    p.rect(66, Z + 264, 3, 8, BRASS[3]).rect(77, Z + 264, 3, 8, BRASS[3]);
    /* a small window */
    Parts.sash(p, lit, 134, Z + 228, 38, 36, 2, 2, WOOD);
    Parts.ledge(p, 131, Z + 265, 44, 3, 3);
    lies(131, Z + 265, 44, 3);
    p.tone(L, Z + 212, R - L, 5, -1).tone(L, Z + 217, R - L, 3, -1);
    for (let y = Z + 212; y < Z + 220; y++) for (let x = L; x < R; x++) lit.set(x, y, Paint.CLEAR);

    verge(p);
    p.outline();

    /* ---------- snow ---------- */
    tops.forEach(function (t, n) { snow.paste(Paint.blanket(t[0], Object.assign({ seed: 90 + n }, t[1])), 0, 0); });
    snow.paste(p.white, 0, 0);
    const noise = Paint.cloud, over = function (x) { return 4 + Math.round(noise(x, 0, 9, 83) * 3); };
    const there = function (x, i, front, y) {
        if (y > front + over(x)) return false;
        return y > front - 9 - noise(x, 0, 12, 84) * 6 || y < front - G.back + 3 + noise(x, 9, 12, 84) * 5 || i > G.half - 7 - noise(0, y, 12, 85) * 6 || i < 9 || noise(x, y * 1.3, 26, 81) * 0.6 + noise(x, y * 1.3, 9, 82) * 0.4 < 1.04 - i / G.half * 0.6;
    };
    columns(function (x, i, s, front) {
        const t = s < 0 ? [5, 4] : [2, 3], low = front + over(x);
        for (let y = front - G.back - (i < 5 ? 6 : 4); y <= low; y++) {
            if (!there(x, i, front, y)) continue;
            snow.set(x, y, SNOW[y > front - 1 ? (y === low ? 1 : y > low - 3 ? 2 : s < 0 ? 4 : 3) : !there(x, i, front, y + 1) ? 1 : i < 3 && s < 0 ? 5 : i % 7 === 6 && noise(x, y * 0.7, 12, 86) > 0.6 ? t[0] - 1 : noise(x, y * 1.5, 14, 87) > 0.62 ? t[1] : t[0]]);
        }
    });
    const side = G.peak + down(G.half);
    [C - G.half - 3, C + G.half + 1].forEach(function (x, n) { for (let y = side - G.back - 4; y < side + 5; y++) for (let i = 0; i < 3; i++) snow.set(x + i, y, SNOW[y > side + 3 ? 1 : n ? 2 : i ? 4 : 5]); });
    return { base: p, lit: lit, snow: snow, solids: [['box', L - 1, 1, R - L + 2, G.deep, 0, 178], ['box', L + 20, 0, R - L - 40, G.deep, 178, 206], ['box', L + 44, 0, R - L - 88, G.deep, 206, 238], ['box', C - 14, 0, 28, G.deep, 238, 276]] };
}

module.exports = { neighbour: neighbour, HOUSE: HOUSE };
