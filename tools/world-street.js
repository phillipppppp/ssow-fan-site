/* ============================================================
   Whale World — what stands in the street, in 3/4 top-down view (for
   tools/world-art.js): the lamp, the bench, crates, barrels, flower
   pots, the board, the garden wall with its gate.

   We look at their front and down on their top: into the pots, on the
   seat of the bench, into the open crate. The light comes from the top
   left.

   Each one gives { base, lit, snow, solids }: the thing, what shines
   when it gets dark, the snow that lies on it, and how much room it
   takes, for its shadow (see "shadows" in world/draw.js).
   ============================================================ */

'use strict';

const Paint = require('./world-paint.js');

const Pic = Paint.Pic, INK = Paint.INK, chance = Paint.chance, foliage = Paint.foliage, blossoms = Paint.blossoms;
const { brick: BRICK, wood: WOOD, cream: CREAM, wine: WINE, brass: BRASS, leaf: LEAF, stone: STONE, glass: GLASS, glow: GLOW, iron: IRON,
    coral: CORAL, rose: ROSE, teal: TEAL, rope: ROPE, snow: SNOW } = Paint.RAMPS;

/* The snow on a thing. Snow lies higher than what it lies on, so everything gets a few more rows on top.
   tops: [[picture of the spots that point up, how the snow lies there: see blanket in world-paint.js], ...]
   white: snow that is drawn already, like on leaves */
const SPARE = 5;
function winter(t, tops, white) {
    const up = function (p) { return new Pic(p.w, p.h + SPARE).paste(p, 0, SPARE); }, snow = new Pic(t.base.w, t.base.h + SPARE);
    if (white) snow.paste(white, 0, SPARE);
    tops.forEach(function (s, n) { snow.paste(Paint.blanket(up(s[0]), Object.assign({ seed: 40 + n }, s[1])), 0, 0); });
    return Object.assign(t, { base: up(t.base), snow: snow }, t.lit ? { lit: up(t.lit) } : {});
}

/* ---------- light ---------- */

function lamp() {
    const W = 44, H = 146, p = new Pic(W, H), lit = new Pic(W, H), C = 22;
    /* the round foot: two steps, each with a top you can see */
    const disc = function (w, d, y, high, t) {                      /* w wide, d deep, its top at y */
        const x = C - w / 2, side = new Pic(W, H).oval(x, y + high, w, d, IRON[t]).rect(x, y + Math.round(d / 2), w, high, IRON[t]);
        side.each(function (c, X) { const k = (X - x) / w; return IRON[k < 0.2 ? t + 1 : k > 0.72 ? t - 1 : t]; });
        p.paste(side.outline(), 0, 0).oval(x, y, w, d, IRON[t + 1]).oval(x + 1, y, w - 6, d - 3, IRON[t + 2]);
    };
    disc(28, 14, 126, 5, 2);
    disc(18, 9, 118, 9, 2);
    p.rect(C - 4, 104, 8, 18, IRON[2]).rect(C - 4, 104, 2, 18, IRON[4]).rect(C + 2, 104, 2, 18, IRON[1]).rect(C - 5, 103, 1, 18, INK).rect(C + 4, 103, 1, 18, INK).rect(C - 3, 122, 6, 1, IRON[1]);
    /* the pole and its rings */
    p.rect(C - 2, 52, 4, 54, IRON[2]).rect(C - 2, 52, 1, 54, IRON[4]).rect(C + 1, 52, 1, 54, IRON[1]).rect(C - 3, 52, 1, 52, INK).rect(C + 2, 52, 1, 52, INK);
    [102, 78, 55].forEach(function (y) { p.oval(C - 6, y - 1, 12, 8, INK).oval(C - 5, y + 1, 10, 5, BRASS[1]).oval(C - 5, y, 10, 4, BRASS[3]).rect(C - 3, y, 5, 1, BRASS[5]); });
    /* the arms with their curls */
    p.rect(C - 11, 53, 22, 4, INK).rect(C - 10, 54, 20, 2, IRON[3]).rect(C - 10, 54, 20, 1, IRON[4]);
    [-1, 1].forEach(function (s) { p.line(C + s * 11, 54, C + s * 13, 51, INK).line(C + s * 11, 53, C + s * 12, 50, IRON[4]).set(C + s * 13, 49, IRON[3]).set(C + s * 11, 49, IRON[4]); });
    /* the lantern: glass in front, and a roof with four sides */
    p.poly([[C - 12, 25], [C + 11, 25], [C + 7, 50], [C - 8, 50]], INK).rect(C - 7, 47, 14, 6, INK).rect(C - 6, 48, 12, 4, IRON[3]).rect(C - 6, 48, 12, 1, IRON[5]);
    const glass = new Pic(W, H).poly([[C - 11, 25], [C + 10, 25], [C + 6, 47], [C - 7, 47]], GLASS[3]);
    glass.each(function (c, x, y) { return y < 29 ? GLASS[1] : x + y < 46 ? GLASS[4] : x > C + 5 ? GLASS[2] : c; });
    p.paste(glass, 0, 0);
    glass.each(function (c, x, y) { lit.set(x, y, Math.abs(x - C + 0.5) < 4 && y > 30 && y < 45 ? GLOW[5] : Math.abs(x - C + 0.5) < 7 ? GLOW[4] : GLOW[3]); return c; });
    [[C - 5, C - 4], [C + 4, C + 3]].forEach(function (b) { p.line(b[0], 25, b[1], 47, IRON[1]); for (let y = 25; y < 48; y++) lit.set(Math.round(b[0] + (b[1] - b[0]) * (y - 25) / 22), y, Paint.CLEAR); });
    p.rect(C - 2, 36, 4, 9, CREAM[4]).rect(C - 1, 34, 2, 2, CREAM[5]);
    const x0 = C - 17, x1 = C + 16, near = 25, far = 12, peak = [C, 6];
    p.poly([[x0 - 1, near + 1], [x1 + 1, near + 1], [x1 + 1, far - 1], [peak[0] + 1, peak[1] - 1], [peak[0] - 1, peak[1] - 1], [x0 - 1, far - 1]], INK);
    p.poly([[x0, far], [x1, far], peak], IRON[3]).poly([[x0, near], [x0, far], peak], IRON[4]).poly([[x1, near], [x1, far], peak], IRON[1]).poly([[x0, near], [x1, near], peak], IRON[2]);
    p.line(x0, near, peak[0], peak[1], IRON[5]).line(x1, near, peak[0], peak[1], IRON[3]).line(x0, far, peak[0], peak[1], IRON[4]).line(x1, far, peak[0], peak[1], IRON[1]);
    p.rect(x0, near - 1, x1 - x0 + 1, 2, BRASS[2]).rect(x0, near - 1, 24, 1, BRASS[4]).rect(x0, near + 1, x1 - x0 + 1, 1, INK);
    p.oval(C - 5, 0, 10, 10, INK).oval(C - 4, 1, 8, 8, BRASS[3]).oval(C - 3, 1, 5, 4, BRASS[5]);
    p.outline();
    /* snow on all four sides of the roof; a dark edge stays free in front */
    const white = new Pic(W, H);
    for (let y = peak[1]; y < near; y++) for (let x = x0; x <= x1; x++) {
        const up = y < far ? (far - y) / (far - peak[1]) : 0, k = (near - y) / (near - peak[1]), a = x0 + (C - x0) * k, b = x1 - (x1 - C) * k;
        if (x < x0 + (C - x0) * up || x > x1 - (x1 - C) * up) continue;
        const last = near - 5 + Math.round(Paint.cloud(x, 0, 5, 9) * 3);
        if (y > last) continue;
        white.set(x, y, y === last ? SNOW[1] : y === last - 1 ? SNOW[2] : x < a ? SNOW[5] : x > b ? SNOW[2] : Math.abs(x - a) < 1.5 ? SNOW[5] : SNOW[4]);
    }
    white.oval(C - 4, 0, 8, 6, SNOW[4]).oval(C - 4, 0, 6, 4, SNOW[5]).rect(C - 4, 5, 8, 1, Paint.CLEAR).rect(C - 10, 53, 7, 1, SNOW[4]).rect(C + 3, 53, 7, 1, SNOW[3]);
    const foot = new Pic(W, H).oval(8, 126, 28, 14, INK), step = new Pic(W, H).oval(13, 118, 18, 9, INK);
    step.each(function (c, x, y) { foot.set(x, y, Paint.CLEAR); return x >= C - 5 && x < C + 5 ? Paint.CLEAR : c; });
    for (let y = 126; y < 137; y++) foot.rect(12, y, 20, 1, Paint.CLEAR);
    return winter({ base: p, lit: lit, solids: [['oval', 8, 0, 28, 14, 0, 14], ['box', 20, -5, 4, 4, 0, 96], ['box', 7, 1, 30, 14, 92, 122]] }, [[foot, { deep: 2, hang: 1 }], [step, { deep: 1, hang: 0 }]], white);
}

/* ---------- to sit on ---------- */

function bench() {
    const W = 98, H = 62, p = new Pic(W, H), r = chance(4);
    const grain = function (x, y, w, n, t) { for (let i = 0; i < n; i++) p.rect(x + Math.floor(r() * (w - 9)), y, 3 + Math.floor(r() * 6), 1, WOOD[t]); };
    /* the back: three boards, the top edge of the upper one shows */
    [13, 80].forEach(function (x) { p.rect(x - 1, 4, 7, 27, INK).rect(x, 4, 5, 26, IRON[2]).rect(x, 4, 1, 26, IRON[4]); });
    [[2, 9], [13, 5], [20, 5]].forEach(function (b, n) {
        p.rect(6, b[0] - 1, 86, b[1] + 2, INK);
        p.rect(7, b[0], 84, b[1], WOOD[3]).rect(7, b[0], 84, 1, WOOD[5]).rect(7, b[0] + b[1] - 1, 84, 1, WOOD[1]);
        if (!n) p.rect(7, b[0], 84, 3, WOOD[6]).rect(7, b[0], 84, 1, WOOD[7]).rect(7, b[0] + 3, 84, 1, WOOD[4]);
        grain(9, b[0] + (n ? 2 : 6), 80, 5, 2);
    });
    /* the seat, seen from above: four boards, and the edge in front */
    p.rect(4, 29, 90, 25, INK).rect(5, 30, 88, 18, WOOD[1]);
    [30, 35, 40, 45].forEach(function (y, n) { const high = n === 3 ? 5 : 4; p.rect(5, y, 88, high, WOOD[6]).rect(5, y, 88, 1, n ? WOOD[7] : WOOD[4]).rect(91, y, 2, high, WOOD[5]); grain(8, y + 2, 82, 5, 5); });
    p.rect(5, 49, 88, 1, WOOD[7]).rect(5, 50, 88, 3, WOOD[3]).rect(5, 53, 88, 1, WOOD[1]);
    /* the arms of iron come towards us; the feet */
    [2, 88].forEach(function (x) {
        p.rect(x + 1, 46, 6, 14, INK).rect(x + 2, 46, 4, 13, IRON[2]).rect(x + 2, 46, 1, 13, IRON[4]).rect(x - 1, 57, 10, 4, INK).rect(x, 58, 8, 2, IRON[3]).rect(x, 58, 8, 1, IRON[4]);
        p.rect(x, 19, 8, 27, INK).rect(x + 1, 20, 6, 25, IRON[3]).rect(x + 1, 20, 2, 25, IRON[5]).rect(x + 6, 20, 1, 25, IRON[2]).oval(x, 40, 8, 8, INK).oval(x + 1, 41, 6, 6, IRON[4]).rect(x + 2, 42, 2, 1, IRON[5]);
    });
    p.outline();
    /* snow on the back, the arms and the seat, except where somebody has just been sitting */
    const top = function (x, y, w, h) { return new Pic(W, H).rect(x, y, w, h, INK); }, seat = top(10, 30, 78, 20);
    for (let y = 30; y < 50; y++) { const a = 41 + Math.round(4 * Paint.cloud(0, y, 6, 3)) - (y > 44 ? 2 : 0), b = 70 + Math.round(4 * Paint.cloud(9, y, 6, 4)); seat.rect(a, y, b - a, 1, Paint.CLEAR); }
    return winter({ base: p, solids: [['box', 4, -2, 90, 24, 8, 14], ['box', 6, -24, 86, 4, 8, 42], ['box', 2, -1, 8, 24, 0, 26], ['box', 88, -1, 8, 24, 0, 26]] },
        [[top(7, 2, 84, 3), { deep: 3, hang: 1 }], [seat, { deep: 3 }], [top(3, 20, 6, 24), { deep: 1, hang: 0 }], [top(89, 20, 6, 24), { deep: 1, hang: 0 }]]);
}

/* ---------- crates and barrels ---------- */

const ANCHOR = ['...xxx...', '...x.x...', '...xxx...', '.xxxxxxx.', '....x....', '....x....', 'x...x...x', 'xx..x..xx', '.xxxxxxx.', '...xxx...'];
const LEAVES = ['.....xx....', '...xxxxx...', '..xx.xxxx..', '.xxxx.xxxx.', 'xx.xxx.xxxx', 'xxxx.xx.xxx', '.xxxxx.xxx.', '...xxxxxx..', '.....xx....', '.....x.....'];

/* front: how high, deep: how many rows of the top we see; open: without a lid, full of cigars */
function crate(p, x, foot, w, front, deep, mark, open) {
    const Y = foot - front, T = Y - deep, r = chance(x * 7 + w);
    p.rect(x, T - 1, w, front + deep + 2, INK);
    const X = x + 1, V = w - 2;
    if (open) {
        p.rect(X, T, V, deep, WOOD[5]).rect(X, T, V, 1, WOOD[6]).rect(X, T, 1, deep, WOOD[6]).rect(X, T + deep - 3, V, 3, WOOD[6]).rect(X + V - 3, T + 1, 3, deep - 4, WOOD[4]);
        p.rect(X + 3, T + 3, V - 6, deep - 6, INK).rect(X + 4, T + 4, V - 8, 5, WOOD[2]).rect(X + 4, T + 4, V - 8, 1, WOOD[1]);      /* the inner side at the back */
        for (let j = T + 8; j < T + deep - 3; j++) for (let i = X + 4; i < X + V - 4; i++) { const n = r(); p.set(i, j, n < 0.3 ? ROPE[1] : n < 0.8 ? ROPE[2] : ROPE[3]); }
        for (let i = X + 5; i < X + V - 7; i += 5) {                 /* each one with a golden band */
            const b = T + 5 + Math.floor(r() * 3), long = deep - 9 - (b - T - 5);
            p.rect(i - 1, b, 6, long + 1, INK).rect(i, b, 4, long, WOOD[3]).rect(i, b, 1, long, WOOD[5]).rect(i + 1, b, 1, long, WOOD[4]).rect(i + 3, b, 1, long, WOOD[1]).rect(i, b - 1, 4, 1, INK).set(i, b, WOOD[2]).set(i + 3, b, WOOD[1]);
            p.rect(i, b + long - 8, 4, 4, BRASS[3]).rect(i, b + long - 7, 4, 2, WINE[3]).rect(i, b + long - 8, 1, 4, BRASS[5]).set(i, b + long - 7, WINE[4]).set(i, b + long - 6, WINE[4]).rect(i + 3, b + long - 8, 1, 4, BRASS[2]);
        }
    } else {
        const plank = deep / 4;
        for (let n = 0; n < 4; n++) { const a = T + Math.round(n * plank), b = T + Math.round((n + 1) * plank); p.rect(X, a, V, b - a, WOOD[5]).rect(X, a, V, 1, WOOD[6]).rect(X, b - 1, V, 1, WOOD[3]); for (let i = 0; i < 2; i++) p.rect(X + 7 + Math.floor(r() * (V - 20)), a + 2, 4 + Math.floor(r() * 6), 1, WOOD[4]); }
        [X + 2, X + V - 8].forEach(function (a) { p.rect(a - 1, T, 8, deep, WOOD[3]).rect(a, T, 6, deep, WOOD[6]).rect(a, T, 1, deep, WOOD[7]).rect(a + 5, T, 1, deep, WOOD[4]); [T + 2, T + deep - 4].forEach(function (b) { p.set(a + 2, b, IRON[1]); }); });
    }
    /* the front */
    p.rect(X, Y, V, 1, INK);
    const F = Y + 1, H = front - 1;
    p.rect(X, F, V, H, WOOD[3]);
    for (let j = F + 6; j < F + H; j += 6) p.rect(X, j, V, 1, WOOD[1]);
    for (let j = 0; j < H - 8; j++) { const i = Math.round(j * (V - 14) / (H - 9)); p.rect(X + 4 + i, F + 4 + j, 6, 1, WOOD[4]).set(X + 4 + i, F + 4 + j, WOOD[5]).set(X + 10 + i, F + 4 + j, WOOD[1]); }
    p.rect(X, F, V, 5, WOOD[4]).rect(X, F, V, 1, WOOD[5]).rect(X, F + 5, V, 1, WOOD[1]).rect(X, F + H - 5, V, 5, WOOD[4]).rect(X, F + H - 6, V, 1, WOOD[1]).rect(X, F + H - 1, V, 1, WOOD[2]);
    p.rect(X, F, 5, H, WOOD[4]).rect(X, F, 1, H, WOOD[5]).rect(X + 5, F + 5, 1, H - 11, WOOD[1]).rect(X + V - 5, F, 5, H, WOOD[4]).rect(X + V - 6, F + 5, 1, H - 11, WOOD[1]).rect(X + V - 1, F, 1, H, WOOD[2]);
    [[2, 2], [V - 3, 2], [2, H - 3], [V - 3, H - 3]].forEach(function (n) { p.set(X + n[0], F + n[1], IRON[2]); });
    if (mark) p.stamp(X + Math.floor((V - mark[0].length) / 2), F + Math.floor((H - mark.length) / 2), mark, { x: WOOD[0] });
}

function crates() {
    const p = new Pic(100, 112), F = 110;
    crate(p, 3, F - 14, 46, 32, 26, null);
    /* the upper one throws a shadow on the lid below it */
    p.tone(38, F - 14 - 58, 10, 26, -1);
    crate(p, 6, F - 14 - 38, 38, 28, 22, ANCHOR);
    crate(p, 52, F, 44, 32, 28, LEAVES, true);
    p.outline();
    const low = new Pic(100, 112).rect(4, 38, 44, 26, INK).rect(6, 0, 38, 59, Paint.CLEAR), top = function (x, y, w, h) { return new Pic(100, 112).rect(x, y, w, h, INK); };
    return winter({ base: p, solids: [['box', 3, -15, 46, 27, 0, 32], ['box', 6, -20, 38, 22, 32, 62], ['box', 52, -1, 44, 28, 0, 32]] }, [[low, { deep: 3 }], [top(7, 8, 36, 22), { deep: 4 }], [top(53, 50, 42, 28), { deep: 4 }]]);
}

function box() {
    const p = new Pic(44, 58);
    crate(p, 2, 56, 40, 30, 24, ANCHOR);
    p.outline();
    return winter({ base: p, solids: [['box', 2, -1, 40, 24, 0, 30]] }, [[new Pic(44, 58).rect(3, 2, 38, 24, INK), { deep: 4 }]]);
}

/* a barrel, 32 x 58: we look on its lid, and the hoops bend round it */
function keg(p, x, y) {
    const side = new Pic(p.w, p.h);
    for (let j = 0; j < 38; j++) {
        const wd = Math.round(12.5 + 3 * Math.sin(Math.PI * j / 37)), hoop = [7, 8, 9, 27, 28, 29].indexOf(j);
        for (let i = -wd; i <= wd; i++) {
            const k = i / wd, tone = k < -0.7 ? 3 : k < -0.15 ? 4 : k < 0.45 ? 3 : 2, at = y + 8 + j + Math.round(6 * Math.sqrt(1 - k * k));
            side.rect(x + 16 + i, at, 1, 2, hoop >= 0 ? (hoop % 3 === 2 ? IRON[1] : k < -0.4 ? IRON[4] : k < 0.5 ? IRON[3] : IRON[2]) : (i + 42) % 6 === 0 ? WOOD[tone - 1] : WOOD[tone]);
        }
    }
    p.paste(side.outline(), 0, 0);
    p.oval(x + 3, y, 27, 16, INK).oval(x + 4, y + 1, 25, 14, WOOD[4]).oval(x + 4, y + 1, 23, 12, WOOD[6]).oval(x + 6, y + 3, 21, 10, WOOD[3]);
    const lid = new Pic(p.w, p.h).oval(x + 6, y + 4, 21, 9, WOOD[5]);
    p.paste(lid.each(function (c, X, Y) { return (Y - y) % 3 === 0 ? WOOD[4] : c; }), 0, 0);
}
const lidOf = function (w, h, x, y) { return new Pic(w, h).oval(x + 4, y + 1, 25, 14, INK); };
const KEG = function (x, foot) { return [['oval', x + 3, foot, 26, 15, 0, 38], ['oval', x + 2, foot + 1, 29, 16, 12, 28]]; };
function barrel() {
    const p = new Pic(36, 60);
    keg(p, 2, 2);
    return winter({ base: p.outline(), solids: KEG(2, -1) }, [[lidOf(36, 60, 2, 2), { deep: 3, hang: 1 }]]);
}
function barrels() {
    const p = new Pic(70, 76);
    keg(p, 34, 2); keg(p, 3, 18);
    return winter({ base: p.outline(), solids: KEG(3, -1).concat(KEG(34, -17)) }, [[lidOf(70, 76, 34, 2), { deep: 3, hang: 1 }], [lidOf(70, 76, 3, 18), { deep: 3, hang: 1 }]]);
}

/* ---------- plants ---------- */

/* A round pot of clay, `w` wide and `h` high, its middle on x: we look down on the earth in it. Gives the row of that earth. */
const rimOf = function (p, x, foot, w, h) { const d = Math.round(w * 0.5); return new Pic(p.w, p.h).oval(x - w / 2, foot - h - Math.round(d / 2) + 1, w, d, INK); };
function pot(p, x, foot, w, h, R) {
    const d = Math.round(w * 0.5), rim = foot - h - Math.round(d / 2) + 1, low = 2 * Math.round(w * 0.36), ld = Math.round(low * 0.5), W = p.w, H = p.h, side = new Pic(W, H);
    for (let y = rim + Math.round(d / 2); y <= foot - Math.round(ld / 2); y++) { const k = (y - rim - d / 2) / (foot - ld / 2 - rim - d / 2), half = Math.round((w * 0.46) * (1 - k) + low / 2 * k); side.rect(x - half, y, 2 * half, 1, R[3]); }
    side.oval(x - low / 2, foot - ld, low, ld, R[3]);
    side.each(function (c, X, Y) { const k = (X + 0.5 - x) / (w * 0.42); return k < -0.6 ? R[5] : k < 0 ? R[4] : k < 0.55 ? R[3] : R[2]; });
    p.paste(side.outline(), 0, 0);
    p.oval(x - w / 2 - 1, rim - 1 + 3, w + 2, d + 2, INK).oval(x - w / 2 - 1, rim - 1, w + 2, d + 2, INK).rect(x - w / 2 - 1, rim + Math.round(d / 2), w + 2, 3, INK);
    const ring = new Pic(W, H).oval(x - w / 2, rim + 3, w, d, R[4]).rect(x - w / 2, rim + Math.round(d / 2), w, 3, R[4]);
    ring.each(function (c, X) { const k = (X + 0.5 - x) / (w / 2); return k < -0.4 ? R[5] : k < 0.35 ? R[4] : R[3]; });
    p.paste(ring, 0, 0).oval(x - w / 2, rim, w, d, R[5]).oval(x - w / 2, rim, w - 3, d - 1, R[Math.min(6, R.length - 1)]).oval(x - w / 2 + 3, rim + 2, w - 6, d - 4, R[1]).oval(x - w / 2 + 3, rim + 4, w - 6, d - 6, WOOD[0]);
    return rim + Math.round(d / 2) + 1;
}

/* a round bush on a thin stem */
function topiary() {
    const W = 46, H = 84, p = new Pic(W, H), C = 23, earth = pot(p, C, H - 3, 30, 22, BRICK), green = new Pic(W, H), ball = new Pic(W, H).oval(5, 4, 36, 36, INK);
    p.rect(C - 3, 34, 6, earth - 34 + 1, INK).rect(C - 2, 34, 4, earth - 34, WOOD[3]).rect(C - 2, 34, 1, earth - 34, WOOD[5]).rect(C + 1, 34, 1, earth - 34, WOOD[2]);
    const white = new Pic(W, H);
    foliage(green, [[23, 22, 23, 22]], 31, LEAF, { rough: 0.1, base: 2.9, snow: white });
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!ball.has(x, y) && !(ball.has(x, y - 1) && x % 5 < 3 && y > 30)) { green.set(x, y, Paint.CLEAR); white.set(x, y, Paint.CLEAR); }
    p.paste(green.outline(LEAF[0]), 0, 0).outline();
    return winter({ base: p, solids: [['oval', 11, -1, 24, 12, 0, 26], ['oval', 5, 6, 36, 20, 42, 74]] }, [[rimOf(p, C, H - 3, 30, 22).rect(C - 3, 0, 6, earth + 1, Paint.CLEAR), { deep: 2, hang: 1 }]], white);
}

/* a pot full of flowers: w wide, h high; R: the pot, blooms: ramps for the flowers */
function flowers(w, h, R, blooms, seed) {
    const W = w + 20, H = h + Math.round(w * 1.2) + 8, p = new Pic(W, H), C = W / 2, foot = H - 3, earth = pot(p, C, foot, w, h, R), green = new Pic(W, H), white = new Pic(W, H), rim = rimOf(p, C, foot, w, h);
    foliage(green, [[C - w * 0.26, earth - w * 0.3, w * 0.34, w * 0.24], [C + w * 0.26, earth - w * 0.3, w * 0.34, w * 0.24], [C, earth - w * 0.5, w * 0.38, w * 0.28], [C - w * 0.02, earth - w * 0.2, w * 0.36, w * 0.2]], seed, LEAF, { rough: 0.35, base: 2.8, snow: white });
    green.outline(LEAF[0]);
    green.each(function (c, x, y) { rim.set(x, y, Paint.CLEAR); return c; });
    blooms.forEach(function (B, n) { blossoms(green, 2, 0, W - 5, earth + 2, Math.round(w / 3.4), B, seed + n * 3); });
    p.paste(green, 0, 0).outline();
    return winter({ base: p, solids: [['oval', C - w / 2 + 2, -1, w - 4, Math.round(w * 0.42), 0, h + 6], ['oval', C - w / 2, 0, w, Math.round(w * 0.5), h, h + Math.round(w * 0.4)]] }, [[rim, { deep: 2, hang: 1 }]], white);
}

/* ---------- the board with chalk letters ---------- */

const SMALL = {      /* letters of 3 x 5 */
    O: ['xxx', 'x.x', 'x.x', 'x.x', 'xxx'], P: ['xxx', 'x.x', 'xxx', 'x..', 'x..'], E: ['xxx', 'x..', 'xx.', 'x..', 'xxx'], N: ['x.x', 'xxx', 'xxx', 'x.x', 'x.x']
};
function board() {
    const W = 46, H = 58, p = new Pic(W, H);
    /* the board behind it leans the other way: only its upper edge shows */
    p.rect(8, 1, 30, 5, INK).rect(9, 2, 28, 3, WOOD[3]).rect(9, 2, 28, 1, WOOD[5]);
    /* the front leans back, so we look on it from above: wider at the foot */
    const edge = function (y) { return Math.round((y - 6) * 0.07); };
    for (let y = 5; y < 50; y++) p.rect(6 - edge(y), y, 34 + 2 * edge(y), 1, INK);
    for (let y = 6; y < 49; y++) p.rect(7 - edge(y), y, 32 + 2 * edge(y), 1, y < 9 ? WOOD[6] : y > 45 ? WOOD[3] : WOOD[4]).set(7 - edge(y), y, WOOD[6]).set(38 + edge(y), y, WOOD[2]).set(37 + edge(y), y, WOOD[3]);
    p.rect(7, 6, 32, 1, WOOD[7]).rect(5, 47, 36, 1, WOOD[2]);
    p.rect(10, 11, 26, 34, INK).rect(11, 12, 24, 32, IRON[1]);
    'OPEN'.split('').forEach(function (s, i) { p.stamp(15 + i * 4, 15, SMALL[s], { x: CREAM[5] }); });
    p.stamp(14, 24, ['....w...w.......', '.....w...w......', '....w...w.......', '................', '.xxxxxxxxx......', '.x.......xxx....', '.x.......x.x....', '.x.......xxx....', '..x.....x.......', '...xxxxx........', '................', 'yyyyyyyyyyyyoo..'], { w: IRON[4], x: CREAM[4], y: BRASS[3], o: CORAL[3] });
    p.rect(13, 41, 8, 1, IRON[3]);
    [[4, 1], [38, 1]].forEach(function (a) { p.rect(a[0], 49, 4, 6, INK).rect(a[0] + 1, 49, 2, 5, WOOD[3]).set(a[0] + 1, 49, WOOD[5]); });
    p.outline();
    return winter({ base: p, solids: [['box', 5, -3, 36, 3, 4, 12], ['box', 6, -6, 34, 4, 12, 28], ['box', 7, -9, 32, 4, 28, 48], ['box', 5, -16, 36, 3, 4, 14], ['box', 6, -12, 34, 4, 14, 40]] },
        [[new Pic(W, H).rect(9, 2, 28, 7, INK).rect(7, 5, 32, 4, INK), { deep: 3, hang: 1 }]]);
}

/* ---------- the garden wall ---------- */

function speckAt(x, y) { return Paint.speck(x, y, 71); }

/* `w` wide; the flat stones on top are 12 rows deep. It can go on every 96 pixels. */
function wall(w) {
    const h = 56, p = new Pic(w, h), r = chance(50);
    p.rect(0, 16, w, h - 18, STONE[1]);
    for (let y = 18, n = 0; y < h - 3; y += 8, n++) for (let x = n % 2 ? -8 : 0; x < w;) {
        const wd = [11, 14, 17, 13, 16, 9][Math.floor(speckAt(x + 200, n) * 6)], t = 3 + (speckAt(x, n + 9) < 0.25 ? -1 : speckAt(x, n + 5) < 0.3 ? 1 : 0);
        p.rect(x, y, wd - 1, 7, STONE[t]).rect(x + 1, y, wd - 3, 1, STONE[t + 1]).rect(x, y + 6, wd - 1, 1, STONE[t - 1]).rect(x + wd - 2, y + 1, 1, 5, STONE[t - 1]);
        [[x, y], [x + wd - 2, y], [x, y + 6], [x + wd - 2, y + 6]].forEach(function (c) { p.set(c[0], c[1], STONE[1]); });
        x += wd;
    }
    p.rect(0, 0, w, 18, INK).rect(0, 1, w, 12, STONE[5]).rect(0, 1, w, 1, STONE[4]).rect(0, 11, w, 2, STONE[6]).rect(0, 13, w, 4, STONE[3]).rect(0, 13, w, 1, STONE[4]);
    for (let x = 0; x < w; x += 24) {
        p.rect(x + 23, 1, 1, 16, STONE[2]).rect(x, 2, 1, 11, STONE[6]);
        for (let i = 0; i < 3; i++) p.rect(x + 3 + Math.floor(speckAt(x, 4 + i) * 13), 3 + i * 3, 3 + Math.floor(speckAt(x, 9 + i) * 4), 1, STONE[4]);
    }
    p.tone(0, 18, w, 2, -1).rect(0, h - 2, w, 1, STONE[0]).rect(0, h - 1, w, 1, INK);
    for (let i = 0; i < w / 22; i++) { const x = Math.floor(r() * w), y = 20 + Math.floor(r() * 26); p.rect(x, y, 5 + Math.floor(r() * 6), 1, LEAF[2]).rect(x + 1, y + 1, 3 + Math.floor(r() * 3), 1, LEAF[3]); }
    return winter({ base: p, solids: [['box', 0, 0, w, 13, 0, 42]] }, [[new Pic(w, h).rect(0, 1, w, 12, INK), { deep: 4, open: true, every: 96 }]]);
}

/* the post at the end of a wall, with a ball on top */
function post() {
    const W = 36, H = 86, p = new Pic(W, H);
    p.rect(5, 26, 26, 57, STONE[3]).rect(5, 26, 3, 57, STONE[4]).rect(27, 26, 4, 57, STONE[2]);
    for (let y = 34, n = 0; y < 78; y += 9, n++) p.rect(5, y, 26, 1, STONE[1]).rect(n % 2 ? 13 : 21, y + 1, 1, Math.min(8, 77 - y), STONE[1]).rect(6, y + 1, 20, 1, STONE[4]);
    p.tone(5, 26, 26, 5, -1);
    /* the flat stone on top: 15 rows of it, and its edge */
    p.rect(1, 9, 34, 20, INK).rect(2, 10, 32, 14, STONE[5]).rect(2, 10, 32, 1, STONE[4]).rect(2, 10, 2, 14, STONE[6]).rect(2, 22, 32, 2, STONE[6]).rect(32, 10, 2, 14, STONE[4]).rect(2, 24, 32, 4, STONE[3]).rect(2, 24, 32, 1, STONE[4]).rect(2, 27, 32, 1, STONE[2]);
    p.oval(14, 13, 16, 8, STONE[3]).oval(9, 0, 18, 19, INK).oval(10, 1, 16, 17, STONE[3]).oval(10, 1, 13, 13, STONE[4]).oval(11, 2, 9, 8, STONE[5]).oval(13, 3, 4, 3, STONE[6]);
    p.rect(3, 77, 30, 7, INK).rect(4, 78, 28, 2, STONE[5]).rect(4, 80, 28, 3, STONE[3]);
    p.outline();
    return winter({ base: p, solids: [['box', 4, -1, 28, 15, 0, 56], ['oval', 9, -3, 18, 10, 56, 74]] },
        [[new Pic(W, H).rect(2, 10, 32, 14, INK).oval(9, 0, 18, 19, Paint.CLEAR), { deep: 3, hang: 1 }], [new Pic(W, H).oval(11, 2, 14, 7, INK), { deep: 2, hang: 1 }]]);
}

/* the gate of iron: two wings, each with a rail on top that bends down to the middle */
function gate() {
    const w = 88, h = 74, p = new Pic(w, h), tops = new Pic(w, h);
    for (let wing = 0; wing < 2; wing++) {
        const x0 = wing ? 45 : 1, x1 = wing ? 86 : 42;
        const topAt = function (x) { const k = wing ? (x - x0) / 41 : (x1 - x) / 41; return Math.round(12 + 13 * k * k); };
        for (let x = x0; x <= x1; x++) { p.rect(x, topAt(x), 1, 2, IRON[4]).rect(x, topAt(x) + 2, 1, 2, IRON[2]); tops.rect(x, topAt(x), 1, 2, INK); }
        for (let x = x0 + 2; x < x1; x += 6) p.rect(x, topAt(x) - 5, 2, h - topAt(x) + 3, IRON[2]).rect(x, topAt(x) - 5, 1, h - topAt(x) + 3, IRON[4]).rect(x, topAt(x) - 6, 2, 2, BRASS[3]).set(x, topAt(x) - 7, BRASS[4]);
        [40, 65].forEach(function (y) { p.rect(x0, y, 42, 5, IRON[2]).rect(x0, y, 42, 2, IRON[4]).rect(x0, y + 4, 42, 1, IRON[1]); });
        tops.rect(x0, 40, wing ? 42 : 39, 2, INK);
        for (let x = x0 + 4; x < x1 - 5; x += 12) p.stamp(x, 46, ['.xxx..', 'x...x.', 'x.x.x.', 'x.xx..', '.x...x', '..xxx.'], { x: IRON[3] });
    }
    p.rect(39, 35, 10, 13, INK).rect(40, 36, 8, 11, BRASS[2]).rect(40, 36, 8, 2, BRASS[4]).rect(43, 41, 2, 4, INK);
    tops.rect(39, 30, 10, 18, Paint.CLEAR);
    p.outline();
    return winter({ base: p, solids: [['box', 0, -1, w, 3, 0, 56]] }, [[tops, { deep: 2, hang: 0 }]]);
}

module.exports = {
    winter: winter, lamp: lamp, bench: bench, crates: crates, box: box, barrel: barrel, barrels: barrels, topiary: topiary, board: board, wall: wall, post: post, gate: gate,
    pots: { coral: function () { return flowers(34, 20, BRICK, [CORAL, ROSE], 5); }, blue: function () { return flowers(26, 15, TEAL, [[SNOW[0], SNOW[0], SNOW[0], SNOW[2], SNOW[4]]], 12); }, rose: function () { return flowers(22, 13, BRICK, [ROSE], 27); } }
};
