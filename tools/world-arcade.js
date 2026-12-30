/* ============================================================
   Whale World — draws the Whale Arcade in 3/4 top-down view (for
   tools/world-art.js): a plum-coloured picture palace with a tower, the
   King Whale in a ring of bulbs, and rows of machines behind the glass.

   arcade() gives { base, lit, snow, solids, moves, ms }, see
   world-lounge.js. What moves are the bulbs: they take turns.
   ============================================================ */

'use strict';

const Paint = require('./world-paint.js'), Parts = require('./world-houses.js').parts, Own = require('./world-signs.js'), Fountain = require('./world-fountain.js');
const Pic = Paint.Pic, INK = Paint.INK, CLEAR = Paint.CLEAR;
const { cream: CREAM, brass: BRASS, stone: STONE, glass: GLASS, glow: GLOW, wine: WINE, slate: SLATE, iron: IRON } = Paint.RAMPS, { PLUM, PINK, CYAN, BLUE, WHITE, FELT } = Own;

const ARCADE = { w: 380, h: 446, left: 20, right: 360, middle: 190, foot: 445, deep: 116, shop: 146, wall: 262, tower: 58, high: 392, door: { x: 158, w: 64, h: 104, up: 0 } };

/* one machine: 27 x 64; n says which colours and which game */
function machine(p, x, y, n) {
    const R = [PINK, CYAN, BRASS, FELT, BLUE, WINE][n % 6], S = [CYAN, PINK, BLUE, BRASS, PINK, CYAN][n % 6], c = Math.min(3, R.length - 2);
    p.rect(x, y, 27, 66, INK).rect(x + 1, y + 1, 25, 64, R[1]).rect(x + 1, y + 1, 3, 64, R[2]).rect(x + 2, y + 2, 23, 9, R[c]).rect(x + 4, y + 4, 19, 5, R[Math.min(R.length - 1, c + 1)]);
    for (let i = 0; i < 5; i++) p.rect(x + 6 + i * 3, y + 5, 2, 3, R[1]);
    p.rect(x + 3, y + 13, 21, 19, INK).rect(x + 4, y + 14, 19, 17, 0x272145);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) { const v = Paint.speck(i + n * 7, j, 55); if (v > 0.35) p.rect(x + 5 + i * 4 - (i > 3 ? 1 : 0), y + 15 + j * 4, 3, 3, v > 0.8 ? GLOW[4] : v > 0.58 ? S[2] : S[1]); }
    p.poly([[x + 2, y + 34], [x + 24, y + 34], [x + 26, y + 42], [x, y + 42]], INK).poly([[x + 3, y + 35], [x + 23, y + 35], [x + 25, y + 41], [x + 1, y + 41]], IRON[3]).rect(x + 7, y + 34, 1, 4, IRON[5]).rect(x + 6, y + 32, 3, 3, 0xdf4234).rect(x + 14, y + 37, 2, 2, GLOW[4]).rect(x + 18, y + 37, 2, 2, CYAN[3]);
    p.rect(x + 7, y + 48, 13, 11, R[0]).rect(x + 9, y + 51, 3, 4, BRASS[3]).rect(x + 15, y + 51, 3, 4, BRASS[3]);
}

/* the king of the game: a blue whale with a crown */
function king(W, H, x, y, s) {
    const p = new Pic(W, H), w = Fountain.whale(p, x, y, s, false, 9, BLUE, WHITE);
    p.paste(w.pic, 0, 0);
    const a = Math.round(w.X(64)), b = Math.round(w.Y(22));
    p.stamp(a - 15, b - 21, [
        '.kk...........kkk...........kk.',
        'kYYk.........kYYYk.........kYYk',
        'kYYk.........kYrYk.........kYYk',
        '.kyk........kkYYYkk........kyk.',
        '.kYyk......kYYyyyYYk......kyyk.',
        '.kYyyk....kYYyyyyyyYk....kyyyk.',
        '.kYyyyk..kYYyyyyyyyyyk..kyyygk.',
        '.kYyyyykkYYyyyyyyyyyyykkyyyygk.',
        '.kYyyyyyYYyyyyyyyyyyyyyyyyyggk.',
        '.kYyyyyyYyyyyyyyyyyyyyyyyyyggk.',
        '.kYyycyyyyyyyyrryyyyyyyyycyygk.',
        '.kYycCcyyyyyyrRRryyyyyyycCcygk.',
        '.kYyycyyyyyyyyrryyyyyyyyycyygk.',
        '.kgyyyyyyyyyyyyyyyyyyyyyyyyggk.',
        '.kGGGGGGGGGGGGGGGGGGGGGGGGGGGk.',
        '..kkGGGGGGGGGGGGGGGGGGGGGGGkk..',
        '....kkkkkkkkkkkkkkkkkkkkkkk....'
    ], { k: INK, Y: BRASS[5], y: BRASS[4], g: BRASS[3], G: BRASS[2], r: WINE[3], R: 0xff8a72, c: CYAN[1], C: CYAN[4] });
    return p;
}

function arcade() {
    const { w: W, h: H, left: L, right: R, middle: C, foot: F, tower: T } = ARCADE, p = new Pic(W, H), lit = new Pic(W, H), Y = F - ARCADE.shop, top = F - ARCADE.wall, back = top - 92, bulbs = [];
    const bulb = function (x, y) { bulbs.push([x, y]); Own.bulb(p, x, y); }, shines = function (x, y, w, h) { Own.shines(lit, p, x, y, w, h); };
    const tile = function (x, y, w, h, seed) {                     /* glazed tiles standing upright */
        for (let j = 0, r = 0; j < h; j += 12, r++) for (let i = 0; i < w; i += 6) { const v = Paint.speck(x + i, r, seed), t = v < 0.14 ? 2 : v > 0.86 ? 4 : 3, a = Math.min(5, w - i), b = Math.min(11, h - j); p.rect(x + i, y + j, Math.min(6, w - i), Math.min(12, h - j), PLUM[1]).rect(x + i, y + j, a, b, PLUM[t]).rect(x + i, y + j, a, 1, PLUM[t + 1]).rect(x + i, y + j, 1, b, PLUM[t + 1]); }
    };

    /* ---------- the flat roof, with a low wall around it ---------- */
    p.rect(L - 5, back - 9, R - L + 10, top - back + 18, INK).rect(L - 4, back - 8, R - L + 8, top - back + 14, CREAM[4]).rect(L - 4, back - 8, R - L + 8, 1, CREAM[3]).rect(L - 4, back - 8, 1, top - back + 14, CREAM[5]).rect(R + 2, back - 8, 2, top - back + 14, CREAM[2]);
    p.rect(L + 3, back - 1, R - L - 6, top - back - 1, INK).rect(L + 4, back, R - L - 8, 12, PLUM[1]).rect(L + 4, back + 12, R - L - 8, top - back - 15, SLATE[3]);
    for (let y = back + 13; y < top - 4; y++) for (let x = L + 4; x < R - 4; x++) { const n = Paint.speck(x >> 1, y >> 1, 21); if (n > 0.93) p.set(x, y, SLATE[4]); else if (n < 0.06) p.set(x, y, SLATE[2]); }
    for (let x = L + 58; x < R - 10; x += 62) p.rect(x, back + 12, 1, top - back - 15, SLATE[2]).rect(x + 1, back + 12, 1, top - back - 15, SLATE[4]);
    p.rect(L + 4, back + 12, R - L - 8, 5, SLATE[1]).rect(L + 4, back + 12, 5, top - back - 15, SLATE[2]);
    /* a skylight on the left, a fan on the right */
    p.rect(L + 26, back + 26, 74, 46, INK).rect(L + 27, back + 27, 72, 36, IRON[4]).rect(L + 27, back + 27, 72, 1, IRON[5]).rect(L + 27, back + 63, 72, 8, IRON[2]).rect(L + 27, back + 63, 72, 1, IRON[4]).paste(Own.glassOf(new Pic(W, H).rect(L + 30, back + 30, 66, 30, GLASS[1])), 0, 0).rect(L + 51, back + 30, 2, 30, IRON[4]).rect(L + 73, back + 30, 2, 30, IRON[4]);
    p.rect(R - 82, back + 24, 52, 50, INK).rect(R - 81, back + 25, 50, 30, IRON[5]).rect(R - 81, back + 25, 50, 1, STONE[6]).rect(R - 81, back + 55, 50, 18, IRON[3]).rect(R - 81, back + 55, 50, 1, IRON[4]).oval(R - 72, back + 28, 32, 24, INK).oval(R - 71, back + 29, 30, 22, IRON[1]);
    for (let a = 0; a < 6; a++) { const t = a / 6 * 2 * Math.PI; for (let k = 3; k < 13; k++) p.rect(Math.round(R - 57 + Math.cos(t + k * 0.04) * k), Math.round(back + 39 + Math.sin(t + k * 0.04) * k * 0.72), 2, 2, IRON[3]); }
    p.oval(R - 60, back + 36, 8, 6, IRON[5]);
    for (let x = R - 77; x < R - 34; x += 6) p.rect(x, back + 59, 3, 11, IRON[1]);

    /* ---------- upstairs: plum tiles with bands of cream ---------- */
    p.rect(L - 1, top, R - L + 2, Y - top, INK);
    tile(L, top, R - L, Y - top, 5);
    p.each(function (c, x) { return x > R - 8 && Paint.known(c) === false && PLUM.indexOf(c) > 0 ? PLUM[PLUM.indexOf(c) - 1] : c; }, L, top, R - L, Y - top);
    p.rect(L - 4, top, R - L + 8, 5, CREAM[4]).rect(L - 4, top, R - L + 8, 1, CREAM[5]).rect(L - 4, top + 4, R - L + 8, 1, CREAM[2]).rect(L - 4, top + 5, R - L + 8, 1, INK).rect(L, top + 6, R - L, 3, PLUM[1]);
    [[top + 14, PINK], [top + 74, CYAN]].forEach(function (b) { p.rect(L, b[0], R - L, 7, INK).rect(L, b[0] + 1, R - L, 5, CREAM[4]).rect(L, b[0] + 1, R - L, 1, CREAM[5]).rect(L, b[0] + 3, R - L, 2, b[1][2]); shines(L, b[0] + 2, R - L, 4); });
    /* the tiles of the game: 2, 0, 4, 8, each with the colour of its lines */
    [[L + 12, '2', 0xadd4db, 0x7faeb8, 0x3f6b78], [L + 60, '0', 0xe28537, 0xb8611f, 0x7a3a12], [R - 101, '4', 0x83c7b3, 0x589f8a, 0x2c6355], [R - 53, '8', 0xf4b740, 0xc98a20, 0x7d5212]].forEach(function (t) {
        const x = t[0], y = top + 26;
        p.rect(x + 2, y + 3, 42, 42, PLUM[1]).rect(x, y, 42, 42, t[4]).rect(x + 1, y + 1, 40, 40, t[3]).rect(x + 1, y + 1, 38, 38, t[2]).rect(x + 1, y + 1, 40, 2, 0xfff3d6).rect(x + 1, y + 1, 2, 40, 0xfff3d6);
        Own.small(p, t[1], x + 14, y + 9, t[4], 3); Own.small(p, t[1], x + 13, y + 8, CREAM[5], 3);
        shines(x + 1, y + 1, 40, 40);
    });

    /* ---------- the tower in the middle, with the king in a ring of bulbs ---------- */
    const high = F - ARCADE.high, face = new Pic(W, H);
    [[T, 34], [T - 9, 20], [T - 20, 8], [T - 33, 0]].forEach(function (s) { face.rect(C - s[0], high + s[1], 2 * s[0], Y - high - s[1], PLUM[3]); });
    const lid = face.copy(), roofOf = new Pic(W, H);               /* we see a bit of the top of each step */
    lid.each(function (c, x, y) { if (!lid.has(x, y - 1)) for (let j = 1; j <= 7; j++) roofOf.set(x, y - j, j === 7 ? CREAM[3] : CREAM[4]); return c; });
    p.paste(roofOf.outline(), 0, 0).paste(face.copy().outline(), 0, 0);
    face.each(function (c, x, y) {
        const edge = !face.has(x - 5, y) || !face.has(x + 5, y) || !face.has(x, y - 5), rim = !face.has(x - 1, y) || !face.has(x, y - 1), i = Math.abs(x - C + 0.5);
        return edge ? (rim ? CREAM[5] : !face.has(x + 1, y) ? CREAM[2] : CREAM[4]) : !face.has(x - 6, y) || !face.has(x + 6, y) || !face.has(x, y - 6) ? INK : PLUM[Math.floor(i / 6) % 2 ? 3 : 2];
    });
    p.paste(face, 0, 0);
    face.each(function (c, x, y) { lit.set(x, y, CLEAR); return c; });
    for (let y = top + 6; y < Y - 26; y += 11) { bulb(C - T + 1, y); bulb(C + T - 3, y); }
    const ring = [C, high + 112];
    p.oval(ring[0] - 54, ring[1] - 54, 108, 108, INK).oval(ring[0] - 53, ring[1] - 53, 106, 106, BRASS[3]).oval(ring[0] - 53, ring[1] - 53, 103, 103, BRASS[4]).oval(ring[0] - 45, ring[1] - 45, 90, 90, INK);
    const sun = new Pic(W, H).oval(ring[0] - 44, ring[1] - 44, 88, 88, GLOW[3]);
    sun.each(function (c, x, y) { const a = Math.atan2(y + 0.5 - ring[1], x + 0.5 - ring[0]) / Math.PI * 9; return Math.floor(a + 20) % 2 ? GLOW[4] : GLOW[3]; });
    p.paste(sun, 0, 0);
    for (let n = 0; n < 22; n++) { const a = n / 22 * 2 * Math.PI; bulb(Math.round(ring[0] - 1 + Math.cos(a) * 49), Math.round(ring[1] - 1 + Math.sin(a) * 49)); }
    sun.each(function (c, x, y) { lit.set(x, y, c); return c; });
    const own = king(W, H, C - 50, high + 89, 0.47);
    p.paste(own, 0, 0); lit.paste(own, 0, 0);

    /* ---------- the marquee comes out over the entrance: its top, then its front ---------- */
    const M = Y - 24, ML = L - 12, MW = R - L + 24;
    p.rect(ML - 1, M - 1, MW + 2, 66, INK).rect(ML, M, MW, 20, PLUM[4]).rect(ML, M, MW, 2, PLUM[1]).rect(ML, M + 2, MW, 1, PLUM[3]).rect(ML, M + 2, 2, 18, PLUM[5]).rect(ML + MW - 2, M, 2, 20, PLUM[2]).rect(ML, M + 18, MW, 2, PLUM[6]);
    p.rect(C - T - 1, M, 2 * T + 6, 9, PLUM[2]);
    p.rect(ML, M + 20, MW, 44, BRASS[2]).rect(ML, M + 20, MW, 1, BRASS[4]).rect(ML, M + 63, MW, 1, BRASS[0]).rect(ML + 9, M + 28, MW - 18, 28, INK).rect(ML + 10, M + 29, MW - 20, 26, CREAM[5]).rect(ML + 10, M + 29, MW - 20, 2, CREAM[3]).rect(ML + 10, M + 54, MW - 20, 1, CREAM[4]);
    for (let x = ML + 5; x < ML + MW - 4; x += 11) { bulb(x, M + 23); bulb(x, M + 59); }
    for (let y = M + 34; y < M + 56; y += 10) { bulb(ML + 4, y); bulb(ML + MW - 6, y); }
    const name = 'WHALE ARCADE', gap = 6, from = Math.round(C - Own.wide(name, gap) / 2), word = new Pic(W, H);
    Own.letters(name, gap, function (x, y) { word.set(from + x, M + 34 + y, y < 8 ? PLUM[3] : PLUM[2]); });
    p.paste(new Pic(W, H).paste(word, 1, 1).each(function () { return PINK[3]; }), 0, 0).paste(word, 0, 0);
    [ML + 30, ML + 48, ML + MW - 48, ML + MW - 30].forEach(function (x, i) { p.stamp(x - 5, M + 37, ['.....x.....', '.....x.....', '....xxx....', 'xxxxxxxxxxx', '..xxxxxxx..', '...xxxxx...', '..xxx.xxx..', '..xx...xx..', '.x.......x.'], { x: i % 3 ? CYAN[1] : PINK[2] }); });
    shines(ML + 10, M + 29, MW - 20, 26);

    /* ---------- downstairs: two windows full of machines, and the doors ---------- */
    const S = M + 65, D = ARCADE.door, DY = F - D.h;
    p.rect(L, S, R - L, F - S, PLUM[1]);
    tile(L, S, R - L, F - S - 12, 6);
    p.each(function (c) { const n = PLUM.indexOf(c); return n > 0 ? PLUM[n - 1] : c; }, L, S, R - L, 14);
    p.rect(L - 3, F - 12, R - L + 6, 12, INK).rect(L - 2, F - 11, R - L + 4, 3, CREAM[4]).rect(L - 2, F - 8, R - L + 4, 8, PLUM[1]).rect(L - 2, F - 8, R - L + 4, 1, PLUM[2]);
    [[L + 9, 112, 0], [R - 121, 112, 4]].forEach(function (win) {
        const x = win[0], w = win[1], y = S + 9, h = 78;
        p.rect(x - 5, y - 5, w + 10, h + 10, INK).rect(x - 4, y - 4, w + 8, h + 8, BRASS[3]).rect(x - 4, y - 4, w + 8, 1, BRASS[5]).rect(x - 4, y - 4, 1, h + 8, BRASS[5]).rect(x + w + 3, y - 4, 1, h + 8, BRASS[1]).rect(x - 1, y - 1, w + 2, h + 2, INK).rect(x, y, w, h, 0x2c1c42);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const d = (i + j) % 67; if (d > 22 && d < 37 || d === 41) p.set(x + i, y + j, 0x34224a); }
        p.rect(x, y + 66, w, 12, 0x3d2a52);
        for (let i = 0; i < w; i += 12) p.rect(x + i, y + 66 + (i % 24 ? 6 : 0), Math.min(12, w - i), 6, 0x4f3868);
        for (let n = 0; n < 4; n++) machine(p, x + n * 28 + (n > 1 ? 1 : 0), y + 8, win[2] + n);
        shines(x, y, w, h);
        p.rect(x + 55, y, 3, h, INK).rect(x + 56, y, 1, h, BRASS[4]);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const d = (i + j) % 67; if (d === 23 || d === 24 || d === 28) { const c = p.get(x + i, y + j); if ((i * 7 + j) % 3) p.set(x + i, y + j, c === INK ? c : 0x8f86b8); } }
        lit.rect(x + 55, y, 3, h, CLEAR);
    });
    const X = D.x;
    p.rect(X - 11, S, D.w + 22, F - S, INK).rect(X - 10, S, 9, F - S, CREAM[4]).rect(X - 10, S, 2, F - S, CREAM[5]).rect(X - 3, S, 2, F - S, CREAM[2]).rect(X + D.w + 1, S, 9, F - S, CREAM[4]).rect(X + D.w + 1, S, 2, F - S, CREAM[5]).rect(X + D.w + 8, S, 2, F - S, CREAM[2]);
    [X - 10, X + D.w + 1].forEach(function (x) { for (let y = S + 8, n = 0; y < F - 6; y += 13, n++) { p.rect(x, y, 9, 4, n % 2 ? CYAN[2] : PINK[2]); shines(x, y, 9, 4); } });
    [0, 1].forEach(function (s) {
        const x = X + s * 32, a = x + s;
        p.rect(x, DY, 32, D.h, INK).rect(a, DY, 31, D.h, PINK[1]).rect(a, DY, 31, 2, PINK[0]).rect(a, DY + 2, 1, D.h - 2, PINK[s ? 2 : 1]);
        p.rect(a + 5, DY + 8, 21, 70, INK).paste(Own.glassOf(new Pic(W, H).rect(a + 6, DY + 9, 19, 68, GLASS[1])), 0, 0);
        Parts.warm(lit, a + 6, DY + 9, 19, 68, 10, 20);
        const hx = s ? a + 1 : a + 26; p.rect(hx, DY + 40, 4, 24, INK).rect(hx + 1, DY + 41, 2, 22, BRASS[4]);
        p.rect(a + 2, DY + 86, 27, 14, BRASS[2]).rect(a + 2, DY + 86, 27, 1, BRASS[4]).stamp(a + 10, DY + 89, ['....x....', '...xxx...', 'xxxxxxxxx', '..xxxxx..', '..xx.xx..', '.x.....x.'], { x: BRASS[5] });
    });
    p.rect(X + 31, DY, 2, D.h, INK);
    if (DY > S) p.rect(X, S, D.w, DY - S, INK);
    p.outline();
    for (let y = DY + 40; y < DY + 64; y++) for (let x = X; x < X + D.w; x++) if (p.get(x, y) === INK || p.get(x, y) === BRASS[4]) lit.set(x, y, CLEAR);      /* the handles */

    /* ---------- the bulbs take turns: every second one is bright ---------- */
    const next = new Pic(W, H);
    bulbs.forEach(function (b, n) {
        if (p.get(b[0], b[1]) !== GLOW[5] || p.get(b[0] + 1, b[1] + 1) !== GLOW[4]) return;       /* the king is in front of it */
        [[p, 0], [lit, 0], [next, 1]].forEach(function (q) { const on = (n + q[1]) % 2 === 0; q[0].rect(b[0], b[1], 2, 2, on ? GLOW[5] : BRASS[3]).set(b[0] + 1, b[1] + 1, on ? GLOW[4] : BRASS[2]); });
    });

    /* ---------- snow: on the roof, the low wall around it, the steps of the tower and the marquee ---------- */
    const snow = new Pic(W, H), lies = function (q, o) { snow.paste(Paint.blanket(q, o), 0, 0); }, area = function (x, y, w, h) { return new Pic(W, H).rect(x, y, w, h, INK); };
    lies(area(L + 4, back + 9, R - L - 8, top - back - 13).rect(L + 22, back + 22, 82, 54, CLEAR).rect(R - 86, back + 34, 60, 44, CLEAR), { deep: 4, hang: 0, seed: 121 });
    lies(area(L + 26, back + 26, 74, 4), { deep: 2, hang: 0, seed: 122 });
    lies(area(R - 82, back + 24, 52, 5), { deep: 3, hang: 1, seed: 123 });
    lies(area(L - 4, back - 8, R - L + 8, 7).rect(L - 4, back - 1, 7, top - back - 3, INK).rect(R - 3, back - 1, 7, top - back - 3, INK), { deep: 3, hang: 1, seed: 124 });
    lies(area(L - 4, top - 4, R - L + 8, 8), { deep: 2, hang: 1, seed: 125 });
    lid.each(function (c, x, y) { snow.set(x, y, CLEAR); return c; });
    lies(roofOf.each(function (c, x, y) { return lid.has(x, y) ? CLEAR : c; }), { deep: 4, hang: 2, seed: 126 });
    lies(area(ML, M + 2, MW, 17).rect(C - T - 1, M, 2 * T + 6, 8, CLEAR), { deep: 4, hang: 2, seed: 127 });
    lit.each(function (c, x, y) { snow.set(x, y, CLEAR); return c; });
    const box = function (a, w, from, to, deep) { return ['box', a, 0, w, deep || ARCADE.deep, from, to]; };
    return { base: p, lit: lit, snow: snow, moves: [next], ms: 640, solids: [box(L, R - L, 0, ARCADE.wall), box(ML + 30, MW - 30, ARCADE.shop - 40, ARCADE.shop - 4, 150), box(C - T, 2 * T, ARCADE.wall, ARCADE.high - 20, 14)] };
}
module.exports = { arcade: arcade, king: king, ARCADE: ARCADE, machine: machine };
