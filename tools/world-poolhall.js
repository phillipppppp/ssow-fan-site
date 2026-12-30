/* ============================================================
   Whale World — draws the Pool Hall in 3/4 top-down view (for
   tools/world-art.js). Its front looks like the pool table of the site,
   under a round roof of green metal.

   hall() gives { base, lit, snow, solids }, see world-lounge.js.
   ============================================================ */

'use strict';

const Paint = require('./world-paint.js'), Parts = require('./world-houses.js').parts, Own = require('./world-signs.js');
const Pic = Paint.Pic, INK = Paint.INK, CLEAR = Paint.CLEAR;
const { wood: WOOD, cream: CREAM, brass: BRASS, stone: STONE, glass: GLASS, glow: GLOW, snow: SNOW } = Paint.RAMPS, { FELT, BOTTLE } = Own;

const HALL = { w: 372, h: 408, left: 20, right: 352, middle: 186, foot: 407, half: 176, rise: 108, back: 98, deep: 116, sign: 187, shop: 143, door: { x: 154, w: 64, h: 104, up: 10 } };
const drop = function (i) { return HALL.rise * (1 - Math.sqrt(Math.max(0, 1 - Math.pow(i / HALL.half, 2)))); };      /* so much lower is the roof i pixels from its middle */

function hall() {
    const { w: W, h: H, left: L, right: R, middle: C, foot: F, half, back } = HALL, p = new Pic(W, H), lit = new Pic(W, H), snow = new Pic(W, H), spring = F - HALL.sign, peak = spring - HALL.rise, tops = [];
    const lies = function (x, y, w, h, o) { tops.push([new Pic(W, H).rect(x, y, w, h, INK), o || { deep: 2, hang: 1 }]); };
    /* ---------- the round roof: sheets of green metal that run away from us ---------- */
    for (let i = -half; i <= half; i++) {
        const x = C + i, turn = Math.asin(i / half), front = Math.round(peak + drop(i)), seam = ((turn + 2) / 0.157) % 1, near = seam * 0.157 * half * Math.cos(turn), t = turn < -1.0 ? 3 : turn < -0.25 ? 5 : turn < 0.2 ? 4 : turn < 0.75 ? 3 : 2;
        for (let y = front - back; y < front; y++) {
            const sheet = Math.floor((turn + 2) / 0.157), cross = (y - front + 400 + (sheet % 2) * 17) % 34;
            p.set(x, y, BOTTLE[near < 1 ? Math.min(6, t + 1) : near < 2 ? t - 1 : cross === 0 ? t - 1 : cross === 1 ? Math.min(6, t + (turn < 0.2 ? 1 : 0)) : Paint.cloud(sheet * 9, y, 13, 3) > 0.7 ? t - 1 : t]);
        }
    }
    /* a long window along the top, for the light on the tables */
    const sky = new Pic(W, H).rect(C - 30, peak - back + 12, 60, 62, GLASS[1]);
    p.rect(C - 36, peak - back + 7, 72, 74, INK).rect(C - 35, peak - back + 8, 70, 72, WOOD[4]).rect(C - 35, peak - back + 8, 70, 1, WOOD[6]).rect(C - 35, peak - back + 8, 1, 72, WOOD[6]).rect(C + 34, peak - back + 8, 1, 72, WOOD[2]).rect(C - 35, peak - back + 76, 70, 4, WOOD[3]);
    p.paste(Own.glassOf(sky), 0, 0);
    [-11, 9].forEach(function (a) { p.rect(C + a, peak - back + 12, 2, 62, WOOD[5]); });
    [32, 53].forEach(function (a) { p.rect(C - 30, peak - back + a, 60, 2, WOOD[5]); });
    Parts.warm(lit, C - 30, peak - back + 12, 60, 62);
    [-11, 9].forEach(function (a) { lit.rect(C + a, peak - back + 12, 2, 62, CLEAR); });
    [32, 53].forEach(function (a) { lit.rect(C - 30, peak - back + a, 60, 2, CLEAR); });

    /* ---------- the gable: the cloth of a pool table in a frame of oak ---------- */
    const arch = new Pic(W, H);
    for (let i = -half; i <= half; i++) for (let y = Math.round(peak + drop(i)); y < spring; y++) arch.set(C + i, y, WOOD[5]);
    const inner = new Pic(W, H), IH = half - 17, IR = HALL.rise - 17;
    for (let i = -IH; i <= IH; i++) for (let y = Math.round(spring - IR * Math.sqrt(1 - i * i / IH / IH)); y < spring; y++) inner.set(C + i, y, FELT[4]);
    arch.each(function (c, x, y) {
        const a = (x + 0.5 - C) / half, b = (spring - y) / HALL.rise, far = Math.hypot(a, b), turn = Math.atan2(b, a), joint = Math.abs((turn / Math.PI * 9) % 1 - 0.5) < 0.012;
        return far > 0.985 ? WOOD[turn > 1.2 ? 7 : 6] : far > 0.955 ? WOOD[3] : joint ? WOOD[2] : WOOD[(turn > 1.0 ? 5 : 4) + (Paint.cloud(turn * 60, far * 90, 5, 8) > 0.68 ? -1 : 0)];
    });
    p.paste(arch.outline(), 0, 0);
    const cloth = inner.copy().each(function (c, x, y) { const n = Paint.speck(x >> 1, y >> 1, 31); const top = !inner.has(x, y - 6) || !inner.has(x - 5, y); return top ? FELT[2] : n > 0.985 ? FELT[5] : FELT[4]; });
    p.paste(cloth.outline(), 0, 0);
    for (let n = 1; n < 12; n++) if (n !== 6) {                    /* the diamonds on the wood */
        const a = n / 12 * Math.PI, x = Math.round(C + Math.cos(a) * (half - 9)), y = Math.round(spring - Math.sin(a) * (HALL.rise - 9));
        p.stamp(x - 2, y - 3, ['..k..', '.kwk.', 'kwwwk', '.kwk.', '..k..'], { k: WOOD[1], w: CREAM[5] });
    }
    /* two cues, the eight ball, and a few others */
    const cue = function (s) { const q = new Pic(W, H); for (let k = 0; k <= 200; k++) { const t = k / 200, x = C + s * (-84 + 168 * t), y = spring - 12 - 66 * t, th = 5 - 3 * t; for (let j = 0; j < th; j++) q.set(Math.round(x), Math.round(y + j), t > 0.975 ? 0x3d79d2 : t > 0.945 ? CREAM[5] : t < 0.3 ? (j < 2 ? 0x8b4e3f : 0x572b2d) : t < 0.33 ? BRASS[4] : j < 1 ? WOOD[7] : WOOD[5]); } p.paste(new Pic(W, H).paste(q, 3, 4).each(function (c, x, y) { return p.get(x, y) === FELT[4] || p.get(x, y) === FELT[5] ? FELT[3] : p.get(x, y); }), 0, 0); p.paste(q.outline(), 0, 0); };
    cue(1); cue(-1);
    [[-122, -14, 0], [-101, -33, 2, true], [101, -33, 1], [122, -14, 4, true], [-72, -14, 5], [72, -14, 6]].forEach(function (b) { p.oval(C + b[0] - 7, spring + b[1] - 1, 20, 10, FELT[2]); Own.ball(p, C + b[0], spring + b[1], 9, b[2], b[3]); });
    const E = [C, spring - 47];
    p.oval(E[0] - 30, E[1] - 24, 72, 66, FELT[2]);
    Own.ball(p, E[0], E[1], 34, 7);
    p.oval(E[0] - 17, E[1] - 19, 32, 32, INK).oval(E[0] - 16, E[1] - 18, 30, 30, CREAM[5]).oval(E[0] - 14, E[1] - 16, 28, 28, CREAM[4]).oval(E[0] - 16, E[1] - 18, 28, 27, CREAM[5]);
    Own.small(p, '8', E[0] - 8, E[1] - 14, Own.BALLS[7][1], 3);
    p.oval(E[0] - 24, E[1] - 25, 8, 6, 0xe9e6f2);

    /* ---------- the sign: a rail of the table ---------- */
    const S = spring;
    p.rect(L - 8, S - 1, R - L + 16, 46, INK).rect(L - 7, S, R - L + 14, 7, WOOD[6]).rect(L - 7, S, R - L + 14, 1, WOOD[4]).rect(L - 7, S + 6, R - L + 14, 1, WOOD[7]);
    p.rect(L - 7, S + 7, R - L + 14, 37, WOOD[4]).rect(L - 7, S + 7, R - L + 14, 1, WOOD[3]).rect(L - 7, S + 42, R - L + 14, 2, WOOD[2]);
    for (let i = 0; i < 50; i++) { const x = L + Math.floor(Paint.speck(i, 1, 4) * (R - L - 16)), y = Paint.speck(i, 2, 4) < 0.5 ? S + 9 : S + 38; p.rect(x, y + Math.floor(Paint.speck(i, 3, 4) * 3), 5 + Math.floor(Paint.speck(i, 4, 4) * 9), 1, WOOD[3]); }
    p.rect(L + 27, S + 12, R - L - 54, 26, INK).rect(L + 28, S + 13, R - L - 56, 24, BOTTLE[2]).rect(L + 28, S + 13, R - L - 56, 2, BOTTLE[1]).rect(L + 28, S + 36, R - L - 56, 1, BOTTLE[3]);
    [L + 10, R - 11].forEach(function (x) { p.oval(x - 11, S + 13, 24, 24, INK).oval(x - 10, S + 14, 22, 22, BRASS[3]).oval(x - 10, S + 14, 20, 19, BRASS[4]).oval(x - 8, S + 16, 18, 18, INK).oval(x - 6, S + 20, 15, 13, 0x3a2f3c); });      /* the pockets */
    const name = 'POOL HALL', gap = 8, from = Math.round(C - Own.wide(name, gap) / 2), word = new Pic(W, H);
    Own.letters(name, gap, function (x, y) { word.set(from + x, S + 17 + y, y < 8 ? CREAM[5] : CREAM[4]); });
    word.each(function (c, x, y) { lit.set(x, y, y < S + 26 ? GLOW[5] : GLOW[4]); return c; });
    lies(L - 7, S, R - L + 14, 7, { deep: 4, hang: 2 });
    p.paste(new Pic(W, H).paste(word, 2, 2).each(function () { return BOTTLE[0]; }), 0, 0).paste(word.copy().outline(FELT[3]), 0, 0);
    [L + 46, L + 62, R - 47, R - 63].forEach(function (x) { p.stamp(x - 3, S + 21, ['...w...', '..www..', '.wwwww.', 'wwwwwww', '.wwwww.', '..www..', '...w...'], { w: BRASS[4] }); });

    /* ---------- downstairs: green tiles, corners of oak ---------- */
    const Y = F - HALL.shop, D = HALL.door, floor = F - D.up, DY = floor - D.h;
    Parts.bricks(p, L, Y, R - L, F - Y, 14, BOTTLE);
    p.tone(L, Y, R - L, 1, 0).each(function (c) { const n = BOTTLE.indexOf(c); return n > 0 ? BOTTLE[n - 1] : c; }, L, Y, R - L, 9);
    p.rect(L - 3, F - 14, R - L + 6, 14, INK).rect(L - 2, F - 13, R - L + 4, 4, STONE[6]).rect(L - 2, F - 13, R - L + 4, 1, STONE[4]).rect(L - 2, F - 9, R - L + 4, 9, STONE[3]).rect(L - 2, F - 9, R - L + 4, 1, STONE[4]).rect(L - 2, F - 1, R - L + 4, 1, STONE[1]);
    for (let x = L + 25, n = 0; x < R; x += 27 + (n++ % 3) * 6) p.rect(x, F - 8, 1, 7, STONE[1]).rect(x + 1, F - 8, 1, 7, STONE[4]);
    [L, R - 14].forEach(function (x) {
        p.rect(x - 1, Y, 16, F - 13 - Y, INK).rect(x, Y, 14, F - 13 - Y, WOOD[4]).rect(x, Y, 2, F - 13 - Y, WOOD[6]).rect(x + 12, Y, 2, F - 13 - Y, WOOD[2]).rect(x + 4, Y + 16, 6, 92, WOOD[3]).rect(x + 4, Y + 16, 1, 92, WOOD[2]).rect(x + 9, Y + 16, 1, 92, WOOD[5]);
        p.rect(x - 2, Y, 18, 9, WOOD[5]).rect(x - 2, Y, 18, 2, WOOD[7]).rect(x - 2, Y + 8, 18, 1, WOOD[2]).rect(x - 1, F - 24, 16, 10, WOOD[5]).rect(x - 1, F - 24, 16, 2, WOOD[7]);
    });

    /* the windows: behind each a pool table under two green lamps */
    [[L + 24, 92], [R - 24 - 92, 92]].forEach(function (win, side) {
        const x = win[0], w = win[1], top = Y + 26, h = 72;
        p.rect(x - 7, top - 7, w + 14, h + 14, INK).rect(x - 6, top - 6, w + 12, h + 12, WOOD[5]).rect(x - 6, top - 6, w + 12, 2, WOOD[7]).rect(x - 6, top - 6, 2, h + 12, WOOD[6]).rect(x + w + 4, top - 6, 2, h + 12, WOOD[3]).rect(x - 1, top - 1, w + 2, h + 2, INK);
        p.rect(x, top, w, h, 0x203a3e);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const d = (i + j) % 61, lamp = Math.min(Math.abs(i - 24), Math.abs(i - 68)), cone = j > 27 && lamp < (j - 22) * 0.62; let c = d > 24 && d < 38 ? 0x263d42 : d === 42 ? 0x39565a : 0x203a3e; if (cone) c = d > 24 && d < 38 ? 0x3f5a4a : 0x34503f; p.set(x + i, top + j, c); lit.set(x + i, top + j, cone ? FELT[lamp < (j - 22) * 0.34 ? 5 : 4] : FELT[j < 26 ? 1 : 2]); }
        const night = p.copy();
        [24, 68].forEach(function (a) { p.rect(x + a, top, 1, 17, INK).poly([[x + a - 4, top + 17], [x + a + 4, top + 17], [x + a + 11, top + 25], [x + a - 11, top + 25]], INK).poly([[x + a - 3, top + 18], [x + a + 3, top + 18], [x + a + 9, top + 24], [x + a - 9, top + 24]], FELT[3]).line(x + a - 3, top + 18, x + a - 9, top + 24, FELT[5]).rect(x + a - 8, top + 25, 17, 2, GLOW[4]); });
        /* the table: we look on its cloth */
        p.poly([[x + 14, top + 42], [x + w - 15, top + 42], [x + w - 5, top + 61], [x + 4, top + 61]], INK).poly([[x + 15, top + 43], [x + w - 16, top + 43], [x + w - 7, top + 60], [x + 6, top + 60]], WOOD[4]).poly([[x + 19, top + 46], [x + w - 20, top + 46], [x + w - 13, top + 57], [x + 12, top + 57]], FELT[4]).rect(x + 5, top + 61, w - 10, 6, WOOD[2]).rect(x + 5, top + 61, w - 10, 1, WOOD[5]).rect(x + 12, top + 67, 6, 5, WOOD[1]).rect(x + w - 18, top + 67, 6, 5, WOOD[1]);
        [[28, 52, 0], [40, 49, 2], [46, 54, 1], [58, 50, 7], [66, 53, 4]].forEach(function (b) { p.rect(x + b[0] + side * 3, top + b[1], 3, 3, Own.BALLS[b[2]][2]).set(x + b[0] + side * 3, top + b[1], 0xffffff).rect(x + b[0] + side * 3, top + b[1] + 3, 3, 1, FELT[2]); });
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (p.get(x + i, top + j) !== night.get(x + i, top + j)) lit.set(x + i, top + j, p.get(x + i, top + j) === FELT[4] ? FELT[6] : p.get(x + i, top + j));      /* the lamps, the tables, the balls */
        lit.rect(x + w / 2 - 2, top, 4, h, CLEAR);
        p.rect(x + w / 2 - 2, top, 4, h, INK).rect(x + w / 2 - 1, top, 2, h, WOOD[5]);
        Parts.ledge(p, x - 9, top + h + 7, w + 18, 4, 3);
        lies(x - 9, top + h + 7, w + 18, 4);
    });
    /* lamps with green shades over the windows, on arms of brass */
    [L + 46, L + 94, R - 95, R - 47].forEach(function (x) {
        p.rect(x - 1, Y + 1, 3, 6, INK).rect(x, Y + 1, 1, 6, BRASS[4]).poly([[x - 4, Y + 7], [x + 4, Y + 7], [x + 11, Y + 15], [x - 11, Y + 15]], INK).poly([[x - 3, Y + 8], [x + 3, Y + 8], [x + 9, Y + 14], [x - 9, Y + 14]], FELT[3]).line(x - 3, Y + 8, x - 9, Y + 14, FELT[6]).line(x - 1, Y + 8, x - 5, Y + 14, FELT[5]).rect(x - 7, Y + 15, 15, 2, GLOW[4]).rect(x - 8, Y + 17, 17, 1, INK);
        lit.rect(x - 7, Y + 15, 15, 2, GLOW[5]);
    });

    /* ---------- the door: oak, with round windows ---------- */
    const X = D.x;
    p.rect(X - 14, Y, D.w + 28, floor - Y, INK);
    [X - 13, X + D.w + 1].forEach(function (x) { p.rect(x, Y + 2, 12, floor - Y - 2, WOOD[5]).rect(x, Y + 2, 2, floor - Y - 2, WOOD[7]).rect(x + 10, Y + 2, 2, floor - Y - 2, WOOD[3]).rect(x + 4, Y + 18, 1, 100, WOOD[3]).rect(x + 7, Y + 18, 1, 100, WOOD[3]); p.stamp(x + 3, Y + 60, ['..k..', '.kwk.', 'kwwwk', '.kwk.', '..k..'], { k: WOOD[1], w: CREAM[5] }).rect(x - 1, floor - 7, 14, 7, WOOD[5]).rect(x - 1, floor - 7, 14, 2, WOOD[7]); });
    p.rect(X - 18, Y - 1, D.w + 36, 11, INK).rect(X - 17, Y, D.w + 34, 4, WOOD[6]).rect(X - 17, Y, D.w + 34, 1, WOOD[4]).rect(X - 17, Y + 4, D.w + 34, 5, WOOD[4]).rect(X - 17, Y + 8, D.w + 34, 1, WOOD[2]);
    p.rect(X, Y + 10, D.w, DY - Y - 10, INK);
    p.paste(Own.glassOf(new Pic(W, H).rect(X + 2, Y + 12, D.w - 4, DY - Y - 14, GLASS[1])), 0, 0);
    Parts.warm(lit, X + 2, Y + 12, D.w - 4, DY - Y - 14);
    [0, 1].forEach(function (s) {
        const x = X + s * 32, a = x + s;
        p.rect(x, DY, 32, D.h, INK).rect(a, DY, 31, D.h, BOTTLE[3]).rect(a, DY, 31, 2, BOTTLE[1]).rect(a, DY, 1, D.h, BOTTLE[s ? 4 : 2]).rect(a + 30, DY, 1, D.h, BOTTLE[1]);
        const eye = new Pic(W, H).oval(a + 6, DY + 14, 19, 19, GLASS[1]);
        p.oval(a + 3, DY + 11, 25, 25, INK).oval(a + 4, DY + 12, 23, 23, BRASS[3]).oval(a + 4, DY + 12, 21, 20, BRASS[4]).oval(a + 5, DY + 13, 21, 21, INK).paste(Own.glassOf(eye), 0, 0);
        eye.each(function (c, i, j) { lit.set(i, j, Math.hypot(i - a - 15, j - DY - 23) < 6 ? GLOW[4] : GLOW[3]); return c; });
        [44, 70].forEach(function (y, n) { const h = n ? 20 : 20; p.rect(a + 5, DY + y, 21, h, BOTTLE[1]).rect(a + 6, DY + y + 1, 20, h - 1, BOTTLE[4]).rect(a + 6, DY + y + 1, 19, h - 2, BOTTLE[2]); });
        p.rect(a + 2, DY + 95, 27, 7, BRASS[2]).rect(a + 2, DY + 95, 27, 1, BRASS[4]).rect(a + 2, DY + 101, 27, 1, BRASS[1]);
        const hx = s ? a + 1 : a + 27; p.rect(hx, DY + 44, 3, 24, INK).rect(hx + 1, DY + 45, 1, 22, WOOD[7]);
    });
    p.rect(X + 31, DY, 2, D.h, INK);
    for (let y = floor; y < H; y++) for (let x = X - 14; x < X + D.w + 14; x++) p.set(x, y, Paint.CLEAR);
    p.outline();

    /* ---------- snow: most of it slid off where the roof is steep ---------- */
    const noise = Paint.cloud, over = function (x) { return 3 + Math.round(noise(x, 0, 9, 93) * 3); };
    const there = function (x, i, front, y) {
        if (y > front + over(x)) return false;
        const steep = Math.abs(i) / half, patch = noise(x, y * 1.3, 28, 91) * 0.6 + noise(x, y * 1.3, 9, 92) * 0.4;
        return patch < 1.12 - Math.pow(steep, 3) * 0.75 || y > front - 5 - noise(x, 0, 12, 94) * 5 && steep < 0.93 || y < front - back + 3 + noise(x, 9, 12, 94) * 5;
    };
    for (let i = -half + 2; i <= half - 2; i++) {
        const x = C + i, front = Math.round(peak + drop(i)), turn = i / half, low = front + over(x), t = turn < 0.15 ? 5 : turn < 0.6 ? 4 : 3;
        for (let y = front - back - 4; y <= low; y++) {
            if (!there(x, i, front, y)) continue;
            snow.set(x, y, SNOW[y === low ? 1 : y > low - 3 ? 2 : !there(x, i, front, y + 1) ? 1 : noise(x, y * 1.5, 14, 95) > 0.62 ? t - 1 : t]);
        }
    }
    /* the long window is warm: nothing stays on it, only on its frame */
    snow.rect(C - 36, peak - back + 7, 72, 74, CLEAR);
    lies(C - 35, peak - back + 8, 70, 4, { deep: 2, hang: 0 });
    tops.forEach(function (s, n) { snow.paste(Paint.blanket(s[0], Object.assign({ seed: 110 + n }, s[1])), 0, 0); });
    lit.each(function (c, x, y) { snow.set(x, y, CLEAR); return c; });
    snow.each(function (c, x, y) { return p.has(x, y) || p.has(x, y + 1) || p.has(x, y + 2) || p.has(x, y + 3) || p.has(x, y + 4) ? c : CLEAR; });
    const up = HALL.sign, box = function (k, a, b) { return ['box', C - k, 0, 2 * k, HALL.deep, a, b]; };
    return { base: p, lit: lit, snow: snow, solids: [['box', L, -D.up, R - L, HALL.deep - D.up, 0, up], ['box', L, 0, X - 27 - L, 14, 0, 0], ['box', X + D.w + 27, 1, R + 2 - X - D.w - 27, 30, 0, up], box(168, up, up + 40), box(140, up + 40, up + 68), box(100, up + 68, up + 90), box(56, up + 90, up + 106)] };
}
module.exports = { hall: hall, HALL: HALL };
