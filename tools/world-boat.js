/* ============================================================
   Whale World — draws the fishing boat in 3/4 top-down view (for
   tools/world-art.js): we see the side that faces us, and look down on
   its deck and on the roof of its cabin. Light as in world-lounge.js.

   boat() gives { base, lit, snow, solids, moves, ms }: the boat, what
   shines when it gets dark, the snow on it, and the small waves along
   its side. It lies in the water, so it has no shadow on the ground.
   ============================================================ */

'use strict';

const Paint = require('./world-paint.js');

const Pic = Paint.Pic, INK = Paint.INK;
const { wood: WOOD, cream: CREAM, wine: WINE, brass: BRASS, glass: GLASS, glow: GLOW, iron: IRON, coral: CORAL, teal: TEAL, rope: ROPE, sea: SEA } = Paint.RAMPS;

/* In art pixels. water: the row of the water right under the middle of the boat; stern, bow: where its rail begins and ends;
   stem: where its front goes into the water; roof, deck: the top of the cabin, and the free part of the deck */
const BOAT = { w: 252, h: 176, water: 147, stern: 12, bow: 240, stem: 212, roof: { x: 48, y: 68, w: 86, h: 26 }, deck: { x: 132, y: 102, w: 34, h: 30 } };

/* The shape of the boat at column x: half its width seen from above, at its rail and at the water; how high its
   rail is above the water; and in front, where it leans over the water, how high its side begins. */
const along = function (x, end) { return x < 104 ? (x - 104) / 92 : Math.min(1, (x - 104) / (end - 104)); };
const wide = function (x) { const k = along(x, BOAT.bow); return k < 0 ? 26 - 6 * k * k : 26 * (1 - Math.pow(k, 2.6)); };
const wet = function (x) { const k = along(x, BOAT.stem); return k < 0 ? 26 - 8 * k * k : 26 * (1 - Math.pow(k, 2.6)); };
const high = function (x) { const k = along(x, BOAT.bow); return 30 + (k < 0 ? 5 : 22) * k * k; };
const begin = function (x) { return x <= BOAT.stem ? 0 : high(BOAT.bow) * (1 - Math.pow((BOAT.bow - x) / (BOAT.bow - BOAT.stem), 0.7)); };
/* so the rows of its far rail, its near rail and its edge in the water */
const far = function (x) { return Math.round(BOAT.water - wide(x) - high(x)); };
const near = function (x) { return Math.round(BOAT.water + wide(x) - high(x)); };
const low = function (x) { return Math.round(BOAT.water + wet(x) - begin(x)); };

/* Each part below is a picture of its own, from the back to the front, so that snow only lies where nothing stands. */
const layer = function (draw) { const p = new Pic(BOAT.w, BOAT.h); draw(p); return p; };

/* the deck, with the inside of the far side behind it, and the shadow of the cabin on both */
function deck(p) {
    for (let x = BOAT.stern; x <= BOAT.bow; x++) {
        const top = far(x), end = near(x), rise = Math.round((high(x) - 30) * 0.8);
        for (let y = top; y < end; y++) {
            const j = y - top, board = Math.floor((y + rise) / 5), n = Paint.speck(board, Math.floor((x + board * 23) / 46), 61);
            let c = WOOD[(y + rise) % 5 === 0 || (x + board * 23) % 46 === 0 ? 4 : n < 0.25 ? 5 : 6];
            if (j < 3) c = WOOD[6 - j];
            else if (j < 12) c = (x + 4) % 15 < 2 ? WOOD[4] : CREAM[j === 3 ? 1 : j < 6 ? 2 : 3];
            else if (j === 12) c = WOOD[2];
            else if (j < 15 || y >= end - 5) c = WOOD[4];              /* in the shade of the sides */
            p.set(x, y, c);
        }
    }
    p.rect(BOAT.stern, far(BOAT.stern), 5, near(BOAT.stern) - far(BOAT.stern), WOOD[5]).rect(BOAT.stern, far(BOAT.stern), 1, near(BOAT.stern) - far(BOAT.stern), WOOD[6]).rect(BOAT.stern + 4, far(BOAT.stern) + 1, 1, near(BOAT.stern) - far(BOAT.stern), WOOD[2]);
    p.each(function (c, x, y) { return x < 148 - Math.max(0, 112 - y) * 0.6 ? Paint.shift(c, -1) : c; }, 131, 98, 18, 42);
}

/* the side that faces us, with its rail */
function side(p) {
    for (let x = BOAT.stern; x <= BOAT.bow; x++) {
        const top = near(x), end = low(x);
        for (let y = top; y < end; y++) {
            if (x < BOAT.stern + (y - top) * 0.18) continue;
            const deep = y - top, up = begin(x) + (end - y) / (end - top) * (high(x) - begin(x)), k = (deep - 5) % 8;          /* up: how high above the water */
            let c = deep < 4 ? CREAM[4] : deep === 4 ? CREAM[2] : TEAL[k === 7 ? 2 : k === 0 ? 4 : 3];
            if (x > 196 && deep > 4) c = Paint.shift(c, -1);
            if (up < 9) c = up > 7.6 ? CREAM[4] : WINE[up > 5.5 ? 3 : 2];
            p.set(x, y, c);
        }
        p.set(x, top - 3, WOOD[6]).set(x, top - 2, WOOD[5]).set(x, top - 1, WOOD[2]);
    }
    /* the name */
    p.stamp(182, 135, ['.xx..xx..x..x...x', 'x...x...x.x.x...x', '.x...x..x.x.x.x.x', '..x...x.x.x.x.x.x', 'xx..xx...x...x.x.'], { x: CREAM[5] });
    /* old tyres and floats hang from the rail */
    [40, 116].forEach(function (x) { const y = near(x) + 7; p.rect(x + 5, y - 10, 1, 11, ROPE[1]).oval(x, y, 13, 14, INK).oval(x + 1, y + 1, 11, 12, IRON[2]).oval(x + 1, y + 1, 8, 6, IRON[3]).oval(x + 4, y + 4, 5, 6, INK); });
    [[78, CORAL[2], CORAL[3]], [146, CREAM[4], CREAM[5]], [156, CORAL[2], CORAL[3]]].forEach(function (f) { const y = near(f[0]) + 6; p.rect(f[0] + 3, y - 9, 1, 10, ROPE[1]).oval(f[0], y, 8, 11, INK).oval(f[0] + 1, y + 1, 6, 9, f[1]).rect(f[0] + 2, y + 2, 2, 3, f[2]); });
}

/* the cabin: its front, and the top of its roof with the shadow of the pipe */
function cabin(p, lit) {
    const pane = function (x, y, w, h) {
        p.rect(x - 3, y - 3, w + 6, h + 6, INK).rect(x - 2, y - 2, w + 4, h + 4, WOOD[4]).rect(x - 2, y - 2, w + 4, 1, WOOD[6]).rect(x, y, w, h, GLASS[1]);
        for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) { if ((i + j) % 13 > 7 && (i + j) % 13 < 11) p.set(x + i, y + j, GLASS[3]); lit.set(x + i, y + j, GLOW[Math.hypot(i - w / 2, j - 5) < 5 ? 4 : 3]); }
    };
    p.rect(51, 96, 80, 48, INK).rect(52, 96, 78, 48, CREAM[4]).rect(124, 96, 6, 48, CREAM[3]).rect(52, 96, 78, 8, CREAM[2]);
    for (let y = 109; y < 144; y += 7) p.rect(52, y, 78, 1, CREAM[3]);
    pane(62, 109, 12, 14);
    pane(84, 109, 12, 14);
    p.rect(105, 106, 18, 38, INK).rect(106, 107, 16, 37, WOOD[3]).rect(106, 107, 16, 1, WOOD[5]).rect(106, 107, 1, 37, WOOD[4]).rect(111, 107, 1, 37, WOOD[2]).rect(116, 107, 1, 37, WOOD[2]).rect(118, 125, 2, 3, BRASS[4]);
    p.rect(45, 65, 92, 36, INK).rect(46, 66, 90, 30, WINE[3]).rect(46, 66, 90, 1, WINE[5]).rect(46, 66, 1, 30, WINE[5]).rect(47, 67, 88, 1, WINE[4]).rect(135, 67, 1, 29, WINE[2]).rect(46, 95, 90, 1, WINE[4]).rect(46, 96, 90, 4, WINE[2]).rect(46, 99, 90, 1, WINE[1]);
    [73, 80, 87].forEach(function (y) { p.rect(48, y, 86, 1, WINE[2]); });
    p.each(function (c, x, y) { return Math.abs(y - 80 + (x - 72) * 0.2) < 4 ? Paint.shift(c, -1) : c; }, 72, 70, 13, 14);
}

/* on its roof: the pipe, we look into it from above, and a lifebuoy */
function aloft(p) {
    p.oval(60, 76, 14, 8, INK).rect(61, 57, 12, 24, INK).rect(62, 57, 10, 24, IRON[3]).rect(62, 57, 3, 24, IRON[4]).rect(69, 57, 3, 24, IRON[2]).oval(61, 77, 12, 6, IRON[2]).rect(62, 77, 10, 2, IRON[3]);
    p.oval(59, 52, 16, 10, INK).oval(60, 53, 14, 8, IRON[4]).oval(62, 54, 10, 6, IRON[0]);
    p.oval(90, 72, 24, 17, INK).oval(91, 73, 22, 14, CREAM[5]).rect(100, 73, 5, 14, CORAL[2]).rect(91, 78, 4, 4, CORAL[2]).rect(109, 78, 4, 4, CORAL[2]).oval(97, 77, 10, 6, INK).oval(98, 78, 8, 5, WINE[2]);
}

/* what lies on the deck: a rope, and a box of fish on ice */
function cargo(p) {
    p.oval(20, 111, 27, 17, INK).oval(21, 112, 25, 14, ROPE[1]).oval(21, 111, 25, 14, ROPE[3]).oval(24, 113, 19, 10, ROPE[1]).oval(24, 112, 19, 10, ROPE[3]).oval(28, 114, 11, 6, ROPE[1]).oval(29, 115, 9, 4, WOOD[3]);
    p.rect(168, 104, 38, 26, INK).rect(169, 105, 36, 12, WOOD[4]).rect(169, 105, 36, 1, WOOD[6]).rect(171, 107, 32, 9, GLASS[4]);
    for (let i = 0; i < 32; i++) for (let j = 0; j < 9; j++) if (Paint.speck(i >> 1, j >> 1, 77) > 0.55) p.set(171 + i, 107 + j, GLASS[5]);
    [[172, 98], [182, 96], [192, 99]].forEach(function (f) { p.stamp(f[0], f[1], ['x....x....', 'xx..xx....', '.xxxx.....', '..xx......', '..xxx.....', '..yxx.....', '..yxxx....', '..yyxx....', '..yyxx....', '..yyxx....', '..yyxx....', '...yyx....', '...yyx....'], { x: GLASS[4], y: GLASS[3] }); });
    p.rect(169, 116, 36, 13, WOOD[4]).rect(169, 116, 36, 1, WOOD[6]).rect(169, 122, 36, 1, WOOD[2]).rect(200, 117, 5, 12, WOOD[3]);
}

/* the mast with its beam, its ropes, its lamp and the flag */
function mast(p, lit) {
    p.oval(147, 125, 13, 8, INK).oval(148, 125, 11, 6, WOOD[5]);
    p.rect(151, 17, 5, 113, INK).rect(152, 17, 3, 112, WOOD[4]).rect(152, 17, 1, 112, WOOD[6]).rect(154, 17, 1, 112, WOOD[2]);
    p.line(150, 88, 88, 42, INK).line(150, 89, 88, 43, WOOD[4]).line(150, 90, 88, 44, INK);
    p.line(153, 21, BOAT.bow - 2, 95, ROPE[1]).line(152, 21, 88, 41, ROPE[1]).line(150, 25, BOAT.stern + 3, 108, ROPE[0]);
    p.rect(147, 38, 13, 5, INK).rect(148, 39, 11, 3, WOOD[3]).rect(148, 39, 11, 1, WOOD[5]);
    p.rect(149, 43, 9, 11, INK).rect(150, 44, 7, 9, GLASS[3]).rect(150, 44, 3, 5, GLASS[4]);
    lit.rect(150, 44, 7, 9, GLOW[4]).rect(152, 46, 3, 5, GLOW[5]);
    for (let x = 0; x < 30; x++) { const y = 11 + Math.round(Math.sin(x / 5) * 1.6); p.rect(156 + x, y, 1, 18, CORAL[2]).set(156 + x, y, CORAL[3]).set(156 + x, y + 17, CORAL[1]); }
    p.stamp(163, 14, ['xxx.......xxx', 'xxxxx...xxxxx', '.xxxxx.xxxxx.', '..xxxxxxxxx..', '....xxxxx....', '.....xxx.....', '.....xxx.....', '......xxx....', '......xxxx...'], { x: CREAM[5] });
}

function boat() {
    const W = BOAT.w, H = BOAT.h, p = new Pic(W, H), lit = new Pic(W, H), snow = new Pic(W, H);
    const load = layer(cargo), house = layer(function (q) { cabin(q, lit); }), above = layer(aloft), hull = layer(side), rig = layer(function (q) { mast(q, lit); });
    [layer(deck), load, house, above, hull, rig].forEach(function (q) { p.paste(q, 0, 0); });
    p.outline();

    /* Snow on what points up: the deck, the far rail, the roof, the near rail. What stands in front of it stays free of it. */
    const cover = function (seed, deep, hang, front, fits) {
        const top = new Pic(W, H);
        for (let y = 0; y < H; y++) for (let x = BOAT.stern; x < BOAT.bow; x++) if (fits(x, y)) top.set(x, y, INK);
        const white = Paint.blanket(top, { deep: deep, hang: hang, seed: seed });
        front.forEach(function (q) { q.each(function (c, x, y) { white.set(x, y, Paint.CLEAR); return c; }); });
        snow.paste(white, 0, 0);
    };
    cover(51, 2, 1, [load, house, above, hull, rig], function (x, y) { return x > BOAT.stern + 4 && y > far(x) + 12 && y < near(x) - 3 && Paint.cloud(x, y * 2, 13, 5) < 0.7; });
    cover(52, 3, 2, [load, house, above, hull, rig], function (x, y) { return y >= far(x) && y < far(x) + 2; });
    cover(53, 3, 2, [above, rig], function (x, y) { return x > 45 && x < 136 && y > 65 && y < 96; });
    cover(54, 2, 1, [rig], function (x, y) { return y >= near(x) - 3 && y < near(x) - 1; });

    /* small waves along its side: four pictures in a loop */
    const left = BOAT.stern + 5, right = BOAT.stem + 1;
    const waves = [0, 1, 2, 3].map(function (n) {
        const q = new Pic(W, H), turn = n * Math.PI / 2;
        for (let x = left; x <= right; x++) {
            const y = low(x), end = Math.min(x - left, right - x), a = Math.sin(x * 0.31 + turn) + 0.6 * Math.sin(x * 0.13 - turn), b = Math.sin(x * 0.23 - turn + 1);
            q.set(x, y, end < 6 || a > 0.75 ? SEA[6] : a > 0.35 ? SEA[5] : SEA[1]);
            if (end > 1) q.set(x, y + 1, end < 5 || b > 0.8 ? SEA[5] : b > 0.55 ? SEA[4] : SEA[1]);
            if (end > 7 && (x * 7 + 3) % 23 > 6) q.set(x, y + 2, SEA[2]);
        }
        return q;
    });
    p.paste(waves[0], 0, 0);
    return { base: p, lit: lit, snow: snow, solids: [], moves: waves.slice(1), ms: 260 };
}

module.exports = { boat: boat, BOAT: BOAT };
