/* ============================================================
   Whale World — draws what stands around in the town (for
   tools/world-art.js): lamps, benches, crates, plants, trees, the
   garden wall, the boat.

   Each one gives back { base, lit, snow }: the thing, what shines when
   it gets dark, and the snow that lies on it. The light comes from the
   top left, so that side is the lightest.
   ============================================================ */

'use strict';

const Paint = require('./world-paint.js');

const Pic = Paint.Pic, INK = Paint.INK, chance = Paint.chance, foliage = Paint.foliage, blossoms = Paint.blossoms;
const { brick: BRICK, wood: WOOD, cream: CREAM, wine: WINE, slate: SLATE, brass: BRASS, leaf: LEAF, pine: PINE, stone: STONE,
    glass: GLASS, glow: GLOW, iron: IRON, coral: CORAL, rose: ROSE, teal: TEAL, rope: ROPE, snow: SNOW, sea: SEA } = Paint.RAMPS;

/* A thing with snow on every edge that points up, and some more room above it for that snow.
   `under`: snow that lies on leaves or on flat tops; `bare`: the thing without what stays free
   of snow, like ropes. */
const SPARE = 5;
function snowy(p, seed, deep, more, under, bare) {
    const higher = function (q) { return new Pic(q.w, q.h + SPARE).paste(q, 0, SPARE); }, all = { base: higher(p) }, snow = new Pic(p.w, p.h + SPARE);
    if (under) snow.paste(under, 0, SPARE);
    all.snow = snow.paste(Paint.snowOn(bare ? higher(bare) : all.base, { deep: deep || 3, seed: seed }), 0, 0);
    if (more && more.lit) all.lit = higher(more.lit);
    return all;
}

/* ---------- the owner's teacup, on a round stone foot ---------- */

/* `frames`: the moving picture of the cup. Only the tea moves, so the other pictures hold just that part. */
function teacup(frames) {
    const cup = frames[0].pic, W = 132, H = 166, p = new Pic(W, H), cx = 60, top = 132;       /* the cup stands with its middle on cx */
    p.oval(cx - 56, top - 4, 112, 34, INK).rect(cx - 56, top - 10, 112, 24, INK).oval(cx - 55, top - 3, 110, 32, STONE[2]).rect(cx - 55, top - 10, 110, 23, STONE[2]);
    for (let x = cx - 55; x < cx + 55; x++) for (let y = top - 6; y < H; y++) {
        if (p.get(x, y) !== STONE[2]) continue;
        const k = (x - cx) / 55, tone = k < -0.5 ? 4 : k < 0.35 ? 3 : 2, bend = Math.round(15 * Math.sqrt(1 - k * k)), row = y - bend - top + 6;
        const joint = row === 8 || (Math.round(Math.asin(k) * 9 + (row > 8 ? 0.5 : 0) + 40) !== Math.round(Math.asin(Math.max(-1, k - 1 / 55)) * 9 + (row > 8 ? 0.5 : 0) + 40));
        p.set(x, y, STONE[joint ? 1 : tone]);
    }
    p.oval(cx - 58, top - 25, 116, 32, INK).oval(cx - 57, top - 24, 114, 30, STONE[4]).oval(cx - 53, top - 23, 106, 26, STONE[5]).oval(cx - 34, top - 19, 72, 18, STONE[3]);
    p.paste(cup, cx - 41, top - 8 - cup.h);
    p.outline();
    const rim = new Pic(W, H), moves = [];
    /* the tea, wherever it differs from the first picture */
    let x0 = 999, x1 = 0, y0 = 999, y1 = 0;
    frames.forEach(function (f) { f.pic.px.forEach(function (c, i) { if (c !== cup.px[i]) { x0 = Math.min(x0, i % cup.w); x1 = Math.max(x1, i % cup.w); y0 = Math.min(y0, Math.floor(i / cup.w)); y1 = Math.max(y1, Math.floor(i / cup.w)); } }); });
    frames.slice(1).forEach(function (f) {
        const m = new Pic(W, H);
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = f.pic.get(x, y); if (!Paint.isClear(c)) m.set(cx - 41 + x, top - 8 - cup.h + y, c); }
        moves.push(m);
    });
    /* a little snow: on the foot, the hat and the handle, not on the whale */
    const foot = new Pic(W, H).oval(cx - 57, top - 24, 114, 30, SNOW[4]);
    foot.each(function (c, x, y) { return (x - cx) * (x - cx) / 1500 + (y - top + 11) * (y - top + 11) / 90 < 1 ? Paint.CLEAR : y > top - 4 && !((x - cx) * (x - cx) / 2900 + (y - top + 9) * (y - top + 9) / 190 < 1) ? SNOW[2] : Paint.cloud(x, y * 2, 9, 5) > 0.66 ? SNOW[5] : c; });
    const cupOnly = new Pic(W, H).paste(cup, cx - 41, top - 8 - cup.h), snow = rim.paste(Paint.snowOn(cupOnly, { deep: 2, seed: 36, run: 6 }), 0, 0);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (y > top - 100 && x < cx + 40) snow.set(x, y, Paint.CLEAR);
    cupOnly.each(function (c, x, y) { if (y < top - 11 || Math.abs(x - cx) < 36) foot.set(x, y, Paint.CLEAR); return c; });
    return { base: p, snow: foot.paste(snow, 0, 0), moves: moves, ms: frames[0].ms };
}

/* ---------- the owner's strings of lights ----------
   `joined`: the string and its mirror image, so that one ends where the next begins. */
function lights(frames, times) {
    const one = frames[0].pic, all = frames.map(function (f) {
        const p = new Pic(one.w * times, one.h);
        for (let i = 0; i < times; i++) p.paste(f.pic, i * one.w, 0, i % 2 === 1);
        return p;
    });
    return { base: all[0], moves: all.slice(1), ms: frames[0].ms, glows: true };
}

/* snow on a flat top that you look down on: [x, y, w, h] each */
function onTop(p, tops, seed) {
    const snow = new Pic(p.w, p.h);
    tops.forEach(function (t, n) {
        for (let y = 0; y < t[3]; y++) for (let x = 0; x < t[2]; x++) {
            const edge = Math.min(x, t[2] - 1 - x), front = t[3] - 1 - y, wave = Math.round(Paint.cloud(t[0] + x, n * 40, 7, seed) * 3);
            if (front < wave - 1 || edge < (front < 2 ? 1 : 0)) continue;
            snow.set(t[0] + x, t[1] + y, front <= wave - 1 ? SNOW[2] : front === wave ? SNOW[3] : SNOW[4]);
        }
    });
    return snow;
}

/* ---------- light ---------- */

function lamp() {
    const p = new Pic(40, 136), lit = new Pic(40, 136);
    /* the foot */
    p.rect(10, 128, 20, 6, IRON[2]).rect(10, 128, 20, 1, IRON[4]).rect(10, 133, 20, 1, IRON[1]).rect(28, 129, 2, 4, IRON[1]);
    p.rect(13, 118, 14, 10, IRON[2]).rect(13, 118, 14, 1, IRON[4]).rect(13, 119, 2, 9, IRON[3]).rect(24, 119, 3, 9, IRON[1]);
    p.rect(16, 108, 8, 10, IRON[2]).rect(16, 108, 2, 10, IRON[3]).rect(22, 108, 2, 10, IRON[1]);
    /* the pole and its rings */
    p.rect(18, 48, 4, 60, IRON[2]).rect(18, 48, 1, 60, IRON[4]).rect(21, 48, 1, 60, IRON[1]);
    [106, 80, 54].forEach(function (y) { p.rect(16, y, 8, 3, BRASS[2]).rect(16, y, 6, 1, BRASS[4]).rect(16, y + 2, 8, 1, BRASS[1]); });
    /* the arms with their curls */
    p.rect(9, 51, 22, 2, IRON[2]).rect(9, 51, 22, 1, IRON[3]);
    [[7, 1], [32, -1]].forEach(function (c) { p.rect(c[0], 46, 1, 5, IRON[3]).set(c[0] + c[1], 51, IRON[2]).rect(Math.min(c[0] + c[1], c[0] + 2 * c[1]), 45, 2, 1, IRON[3]).rect(c[0] + 3 * c[1], 46, 1, 2, IRON[2]).set(c[0] + 2 * c[1], 48, IRON[2]); });
    /* the lantern */
    p.poly([[13, 44], [26, 44], [22, 48], [17, 48]], IRON[2]).rect(13, 43, 14, 2, IRON[3]);
    p.poly([[7, 19], [32, 19], [27, 43], [12, 43]], IRON[1]);
    const glass = new Pic(40, 136).poly([[9, 20], [30, 20], [26, 41], [13, 41]], GLASS[3]);
    glass.each(function (c, x, y) { return x + y < 38 ? GLASS[4] : x > 25 ? GLASS[2] : c; });
    p.paste(glass, 0, 0);
    glass.each(function (c, x, y) { lit.set(x, y, Math.abs(x - 19.5) < 5 && y > 24 && y < 38 ? GLOW[5] : Math.abs(x - 19.5) < 8 ? GLOW[4] : GLOW[3]); return c; });
    [[14, 15.5], [25, 23.5]].forEach(function (b) { for (let y = 20; y < 42; y++) { const x = Math.round(b[0] + (b[1] - b[0]) * (y - 20) / 21); p.set(x, y, IRON[1]); lit.set(x, y, Paint.CLEAR); } });
    p.rect(17, 31, 6, 9, CREAM[4]).rect(18, 29, 4, 2, CREAM[5]);
    p.poly([[4, 18], [35, 18], [26, 9], [13, 9]], IRON[2]).poly([[4, 18], [16, 18], [16, 9], [13, 9]], IRON[3]).rect(4, 17, 32, 2, BRASS[2]).rect(4, 17, 24, 1, BRASS[4]);
    p.rect(15, 6, 10, 3, IRON[2]).rect(15, 6, 5, 1, IRON[4]).rect(18, 2, 4, 4, BRASS[3]).rect(18, 2, 2, 2, BRASS[5]);
    p.outline();
    return snowy(p, 3, 3, { lit: lit });
}

/* ---------- to sit on ---------- */

function bench() {
    const p = new Pic(92, 58);
    const slat = function (x, y, w, h, t) { p.rect(x, y, w, h, WOOD[t]).rect(x, y, w, 1, WOOD[t + 1]).rect(x, y + h - 1, w, 1, WOOD[t - 2]); };
    [[9, 4], [79, 4]].forEach(function (a) { p.rect(a[0], 5, a[1], 48, IRON[2]).rect(a[0], 5, 1, 48, IRON[3]); });
    [7, 14, 21].forEach(function (y) { slat(5, y, 82, 6, 4); });
    p.rect(5, 27, 82, 4, WOOD[1]);
    slat(4, 31, 84, 4, 5); slat(4, 35, 84, 4, 5); slat(3, 39, 86, 5, 4);
    const r = chance(4);
    for (let i = 0; i < 26; i++) { const x = 8 + Math.floor(r() * 70), y = [9, 16, 23, 32, 36, 41][Math.floor(r() * 6)]; p.rect(x, y, 3 + Math.floor(r() * 6), 1, WOOD[3]); }
    [[7, 7], [78, 7]].forEach(function (a) {                        /* arms and feet of iron */
        p.rect(a[0], 25, a[1], 3, IRON[3]).rect(a[0], 25, a[1], 1, IRON[5]).rect(a[0] + (a[0] < 40 ? 0 : a[1] - 3), 28, 3, 11, IRON[2]);
        p.rect(a[0] + 1, 44, 4, 11, IRON[2]).rect(a[0] + 1, 44, 1, 11, IRON[4]).rect(a[0] - 1, 53, 8, 2, IRON[2]);
    });
    p.outline();
    return snowy(p, 8, 3, {}, onTop(p, [[5, 31, 34, 11], [46, 31, 41, 12]], 8));
}

/* ---------- crates and barrels ---------- */

function crate(p, x, y, w, h, mark) {
    const t = 10;
    p.rect(x, y, w, h, INK).rect(x + 1, y + 1, w - 2, t - 1, WOOD[5]).rect(x + 1, y + 1, w - 2, 1, WOOD[6]);
    p.rect(x + 1, y + 4, w - 2, 1, WOOD[4]).rect(x + 1, y + 7, w - 2, 1, WOOD[4]).rect(x + 1, y + t, w - 2, 1, WOOD[1]);
    p.rect(x + 1, y + t + 1, w - 2, h - t - 2, WOOD[3]);
    const X = x + 1, Y = y + t + 1, W = w - 2, H = h - t - 2;
    for (let j = Y + 6; j < Y + H; j += 7) p.rect(X, j, W, 1, WOOD[1]);
    for (let j = 0; j < H - 8; j++) {                               /* the slanting board */
        const i = Math.round(j * (W - 14) / (H - 9));
        p.rect(X + 4 + i, Y + 4 + j, 6, 1, WOOD[4]).set(X + 4 + i, Y + 4 + j, WOOD[5]).set(X + 10 + i, Y + 4 + j, WOOD[1]);
    }
    p.rect(X, Y, W, 5, WOOD[4]).rect(X, Y, W, 1, WOOD[6]).rect(X, Y + 5, W, 1, WOOD[1]).rect(X, Y + H - 5, W, 5, WOOD[4]).rect(X, Y + H - 6, W, 1, WOOD[1]).rect(X, Y + H - 1, W, 1, WOOD[2]).rect(X, Y + H - 5, W, 1, WOOD[5]);
    p.rect(X, Y, 5, H, WOOD[4]).rect(X, Y, 1, H, WOOD[5]).rect(X + 5, Y + 5, 1, H - 11, WOOD[1]).rect(X + W - 5, Y, 5, H, WOOD[4]).rect(X + W - 6, Y + 5, 1, H - 11, WOOD[1]).rect(X + W - 1, Y, 1, H, WOOD[2]);
    [[2, 2], [W - 3, 2], [2, H - 3], [W - 3, H - 3]].forEach(function (n) { p.set(X + n[0], Y + n[1], IRON[2]); });
    if (mark) p.stamp(X + Math.floor((W - mark[0].length) / 2), Y + Math.floor((H - mark.length) / 2), mark, { x: WOOD[0] });
}

const ANCHOR = ['...xxx...', '...x.x...', '...xxx...', '.xxxxxxx.', '....x....', '....x....', 'x...x...x', 'xx..x..xx', '.xxxxxxx.', '...xxx...'];
const FISH = ['...xxxx....x', '.xxxxxxx..xx', 'xx.xxxxxxxxx', 'xxxxxxxxxxxx', '.xxxxxxx..xx', '...xxxx....x'];

function crates() {
    const p = new Pic(92, 88);
    crate(p, 45, 45, 42, 40, ANCHOR);
    crate(p, 3, 41, 44, 44);
    crate(p, 20, 7, 40, 40, FISH);
    return snowy(p, 12, 4, {}, onTop(p, [[4, 42, 15, 9], [61, 46, 25, 9], [21, 8, 38, 9]], 12));
}
function box() { const p = new Pic(42, 46); crate(p, 2, 6, 38, 38, ANCHOR); return snowy(p, 13, 3, {}, onTop(p, [[3, 7, 36, 9]], 13)); }

function keg(p, x, y) {                                             /* 32 x 44 */
    for (let j = 0; j < 38; j++) {
        const wd = Math.round(12.5 + 3 * Math.sin(Math.PI * j / 37));
        for (let i = -wd; i <= wd; i++) {
            const k = i / wd, tone = k < -0.75 ? 3 : k < -0.2 ? 4 : k < 0.45 ? 3 : 2;
            p.set(x + 16 + i, y + 5 + j, Math.abs(i) === wd ? INK : (i + 40) % 6 === 0 ? WOOD[tone - 1] : WOOD[tone]);
        }
        const hoop = [8, 9, 10, 27, 28, 29].indexOf(j);
        if (hoop >= 0) for (let i = 1 - wd; i < wd; i++) p.set(x + 16 + i, y + 5 + j, hoop % 3 === 2 ? IRON[1] : i < -wd * 0.4 ? IRON[4] : i < wd * 0.5 ? IRON[3] : IRON[2]);
    }
    p.oval(x + 4, y + 37, 25, 7, INK).oval(x + 5, y + 36, 23, 6, WOOD[2]);
    p.oval(x + 3, y, 27, 11, INK).oval(x + 4, y + 1, 25, 9, WOOD[5]).oval(x + 6, y + 2, 21, 7, WOOD[4]);
    p.rect(x + 9, y + 4, 15, 1, WOOD[3]).rect(x + 8, y + 6, 17, 1, WOOD[3]);
}
function lid(p, x, y) { return new Pic(p.w, p.h).oval(x + 4, y + 1, 25, 9, SNOW[3]).oval(x + 4, y, 25, 8, SNOW[4]).oval(x + 7, y + 1, 15, 4, SNOW[5]); }
function barrel() { const p = new Pic(36, 50); keg(p, 2, 5); return snowy(p, 15, 2, {}, lid(p, 2, 5)); }
function barrels() { const p = new Pic(68, 62); keg(p, 30, 5); keg(p, 2, 15); return snowy(p, 16, 2, {}, lid(p, 30, 5).paste(lid(p, 2, 15), 0, 0)); }

/* ---------- plants ---------- */

function pot(p, x, y, w, h, R) {
    p.poly([[x, y + 5], [x + w - 1, y + 5], [x + w - 4, y + h - 1], [x + 3, y + h - 1]], INK).poly([[x + 1, y + 5], [x + w - 2, y + 5], [x + w - 5, y + h - 2], [x + 4, y + h - 2]], R[3]);
    for (let j = 6; j < h - 1; j++) { const k = Math.round(3 * j / h); p.rect(x + 1 + k, y + j, 3, 1, R[4]).rect(x + w - 6 - k, y + j, 4, 1, R[2]); }
    p.rect(x - 2, y, w + 4, 6, INK).rect(x - 1, y + 1, w + 2, 4, R[4]).rect(x - 1, y + 1, w + 2, 1, R[5]).rect(x - 1, y + 4, w + 2, 1, R[2]).rect(x + w - 5, y + 1, 6, 3, R[3]);
}

function topiary() {
    const p = new Pic(44, 76), green = new Pic(44, 76), white = new Pic(44, 76), ball = new Pic(44, 76).oval(4, 5, 36, 35, INK);
    pot(p, 9, 49, 26, 25, BRICK);
    p.rect(20, 38, 4, 12, WOOD[2]).rect(20, 38, 1, 12, WOOD[4]);
    foliage(green, [[22, 22, 23, 22]], 31, LEAF, { rough: 0.1, snow: white });
    for (let y = 0; y < 76; y++) for (let x = 0; x < 44; x++) if (!ball.has(x, y) && !(ball.has(x, y - 1) && x % 5 < 3 && y > 30)) { green.set(x, y, Paint.CLEAR); white.set(x, y, Paint.CLEAR); }
    p.paste(green.outline(LEAF[0]), 0, 0);
    p.outline();
    return snowy(p, 21, 4, {}, white);
}

function flowers() {
    const p = new Pic(56, 44), green = new Pic(56, 44);
    p.poly([[7, 22], [48, 22], [44, 41], [11, 41]], INK).poly([[8, 22], [47, 22], [43, 40], [12, 40]], WOOD[3]);
    for (let x = 12; x < 46; x += 6) p.line(x, 23, Math.round(28 + (x - 28) * 0.88), 40, WOOD[2]);
    p.rect(8, 27, 40, 3, IRON[3]).rect(8, 27, 16, 1, IRON[5]).rect(8, 29, 40, 1, IRON[1]).rect(7, 27, 1, 3, INK).rect(47, 27, 1, 3, INK);
    const white = new Pic(56, 44);
    foliage(green, [[14, 17, 11, 8], [42, 17, 11, 8], [28, 13, 14, 10], [20, 20, 10, 6], [37, 20, 10, 6]], 5, LEAF, { rough: 0.4, snow: white });
    green.outline(LEAF[0]);
    blossoms(green, 6, 4, 44, 20, 9, CORAL, 3);
    blossoms(green, 6, 4, 44, 20, 7, ROSE, 9);
    p.paste(green, 0, 0);
    p.outline();
    return snowy(p, 22, 3, {}, white);
}

function bush() {
    const p = new Pic(84, 48), white = new Pic(84, 48);
    foliage(p, [[20, 28, 18, 16], [64, 28, 18, 16], [42, 23, 22, 19], [28, 34, 17, 11], [55, 35, 18, 10]], 61, LEAF, { rough: 0.3, snow: white });
    p.rect(0, 45, 84, 3, Paint.CLEAR);
    p.outline(LEAF[0]).outline();
    return snowy(p, 23, 4, {}, white);
}

function tree() {
    const p = new Pic(140, 168), crown = new Pic(140, 168), white = new Pic(140, 168);
    /* the trunk, with roots */
    p.poly([[62, 96], [78, 96], [80, 164], [58, 164]], INK).poly([[63, 96], [77, 96], [79, 163], [60, 163]], WOOD[2]).poly([[63, 96], [68, 96], [66, 163], [60, 163]], WOOD[3]);
    p.poly([[58, 150], [58, 165], [48, 165]], WOOD[2]).poly([[80, 150], [92, 165], [80, 165]], WOOD[1]).poly([[66, 158], [73, 166], [62, 166]], WOOD[3]);
    for (let y = 100; y < 160; y += 7) p.rect(66 + (y % 3), y, 1, 5, WOOD[1]).rect(72 - (y % 2), y + 3, 1, 5, WOOD[1]);
    foliage(crown, [[70, 42, 44, 36], [30, 66, 28, 26], [112, 66, 26, 25], [52, 34, 30, 26], [92, 38, 30, 27], [42, 88, 30, 20], [98, 90, 30, 19], [70, 72, 36, 30]], 90, LEAF, { rough: 0.3, snow: white });
    p.paste(crown.outline(LEAF[0]), 0, 0);
    p.outline();
    return snowy(p, 24, 4, {}, white);
}

function pine() {
    const p = new Pic(100, 176), green = new Pic(100, 176), white = new Pic(100, 176);
    p.rect(44, 146, 12, 26, INK).rect(45, 146, 10, 25, WOOD[2]).rect(45, 146, 3, 25, WOOD[4]).rect(52, 146, 3, 25, WOOD[1]);
    const r = chance(18);
    for (let n = 5; n >= 0; n--) {                                  /* the branches, the lowest first */
        const top = 6 + n * 22, wide = 14 + n * 6.4, low = top + 40;
        for (let y = top; y <= low; y++) {
            const k = (y - top) / 40, half = wide * Math.pow(k, 0.85) + 1;
            for (let x = Math.round(50 - half); x <= Math.round(50 + half); x++) {
                const a = (x - 50) / half, fringe = (x * 7 + n * 5) % 9;
                if (y > low - 3 - Math.abs(a) * 5 && fringe > 3 + (low - y)) continue;
                const v = Paint.speck(x >> 1, (y + (x & 2)) >> 2, 40 + n);
                const t = 3.1 - a * 1.1 - k * 1.1 + (v - 0.5) * 1.7;
                green.set(x, y, PINE[Math.max(1, Math.min(5, Math.round(t)))]);
                const lies = Paint.cloud(x, y * 1.6 + n * 31, 9, 44) - Math.abs(k - 0.62) * 1.1 - a * 0.12;
                white.set(x, y, k > 0.18 && lies > 0.36 ? (lies > 0.5 ? SNOW[5] : lies > 0.42 ? SNOW[4] : SNOW[3]) : Paint.CLEAR);
            }
        }
        for (let i = 0; i < 9 + n * 2; i++) { const a = (r() * 2 - 1) * 0.85, y = Math.round(low - 4 - r() * 18), half = wide * Math.pow((y - top) / 40, 0.85); green.line(Math.round(50 + a * half), y, Math.round(50 + a * half + (a < 0 ? -3 : 3)), y + 3, PINE[a < 0.1 ? 5 : 3]); }
    }
    p.paste(green.outline(PINE[0]), 0, 0);
    p.outline();
    return snowy(p, 25, 4, {}, white);
}

/* ---------- stone ---------- */

/* a low wall of rough stones, `w` wide; it can be repeated every 96 pixels */
function wall(w) {
    const h = 50, p = new Pic(w, h), r = chance(50);
    p.rect(0, 12, w, h - 14, STONE[1]);
    for (let y = 13, n = 0; y < h - 3; y += 8, n++) {
        for (let x = n % 2 ? -8 : 0; x < w;) {
            const wd = [11, 14, 17, 13, 16, 9][Math.floor(speckAt(x + 200, n) * 6)], t = 3 + (speckAt(x, n + 9) < 0.25 ? -1 : speckAt(x, n + 5) < 0.3 ? 1 : 0);
            p.rect(x, y, wd - 1, 7, STONE[t]).rect(x + 1, y, wd - 3, 1, STONE[t + 1]).rect(x, y + 6, wd - 1, 1, STONE[t - 1]).rect(x + wd - 2, y + 1, 1, 5, STONE[t - 1]);
            [[x, y], [x + wd - 2, y], [x, y + 6], [x + wd - 2, y + 6]].forEach(function (c) { p.set(c[0], c[1], STONE[1]); });
            x += wd;
        }
    }
    for (let x = 0; x < w; x += 24) {                               /* the flat stones on top */
        p.rect(x, 5, 24, 8, INK).rect(x + (x ? 0 : 0), 6, 23, 6, STONE[5]).rect(x, 6, 23, 1, STONE[6]).rect(x, 10, 23, 2, STONE[3]).rect(x + 22, 7, 1, 4, STONE[4]);
        if (speckAt(x, 3) < 0.5) p.rect(x + 6 + Math.floor(speckAt(x, 4) * 8), 8, 5, 1, STONE[4]);
    }
    p.rect(0, h - 2, w, 1, STONE[0]).rect(0, h - 1, w, 1, INK).rect(0, 13, w, 1, STONE[0]);
    for (let i = 0; i < w / 26; i++) {                              /* moss */
        const x = Math.floor(r() * w), y = 13 + Math.floor(r() * 26);
        p.rect(x, y, 5 + Math.floor(r() * 6), 1, LEAF[2]).rect(x + 1, y + 1, 3 + Math.floor(r() * 3), 1, LEAF[3]);
    }
    return snowy(p, 26, 4);
}
function speckAt(x, y) { return Paint.speck(x, y, 71); }

/* the post at the end of a wall, with a ball on top */
function post() {
    const p = new Pic(32, 76), lit = null;
    p.rect(4, 22, 24, 52, STONE[3]).rect(4, 22, 3, 52, STONE[4]).rect(24, 22, 4, 52, STONE[2]);
    for (let y = 28, n = 0; y < 72; y += 9, n++) p.rect(4, y, 24, 1, STONE[1]).rect(n % 2 ? 11 : 19, y + 1, 1, 8, STONE[1]).rect(5, y + 1, 18, 1, STONE[5]);
    p.rect(1, 15, 30, 7, INK).rect(2, 16, 28, 5, STONE[5]).rect(2, 16, 28, 1, STONE[6]).rect(2, 20, 28, 1, STONE[3]).rect(25, 17, 5, 3, STONE[4]);
    p.oval(9, 2, 14, 14, INK).oval(10, 3, 12, 12, STONE[4]).oval(11, 4, 7, 6, STONE[5]).rect(13, 5, 2, 2, STONE[6]);
    p.rect(2, 70, 28, 5, STONE[3]).rect(2, 70, 28, 1, STONE[5]).rect(2, 74, 28, 1, STONE[1]);
    p.outline();
    return snowy(p, 27);
}

function gate() {
    const w = 88, h = 74, p = new Pic(w, h);
    for (let wing = 0; wing < 2; wing++) {
        const x0 = wing ? 45 : 1, x1 = wing ? 86 : 42;
        const topAt = function (x) { const k = wing ? (x - x0) / 41 : (x1 - x) / 41; return Math.round(12 + 13 * k * k); };
        for (let x = x0; x <= x1; x++) p.rect(x, topAt(x), 1, 3, x % 9 < 4 ? IRON[4] : IRON[3]);
        for (let x = x0 + 2; x < x1; x += 6) p.rect(x, topAt(x) - 5, 2, h - topAt(x) + 3, IRON[2]).rect(x, topAt(x) - 5, 1, h - topAt(x) + 3, IRON[4]).rect(x, topAt(x) - 6, 2, 2, BRASS[3]).set(x, topAt(x) - 7, BRASS[4]);
        p.rect(x0, 40, 42, 3, IRON[3]).rect(x0, 40, 42, 1, IRON[4]).rect(x0, 66, 42, 3, IRON[3]).rect(x0, 66, 42, 1, IRON[4]);
        for (let x = x0 + 4; x < x1 - 5; x += 12) p.stamp(x, 44, ['.xxx..', 'x...x.', 'x.x.x.', 'x.xx..', '.x...x', '..xxx.'], { x: IRON[3] });
    }
    p.rect(40, 36, 8, 11, BRASS[2]).rect(40, 36, 8, 1, BRASS[4]).rect(43, 40, 2, 4, INK);
    p.outline();
    return snowy(p, 37, 2, {}, null, new Pic(w, h).rect(1, 40, 86, 1, INK));
}

/* ---------- the harbour ---------- */

function bollard() {
    const p = new Pic(28, 34);
    p.rect(8, 12, 12, 18, IRON[2]).rect(8, 12, 3, 18, IRON[4]).rect(17, 12, 3, 18, IRON[1]);
    p.oval(5, 3, 18, 12, IRON[2]).oval(6, 3, 12, 6, IRON[4]).rect(8, 5, 5, 1, IRON[5]);
    p.rect(5, 28, 18, 4, IRON[2]).rect(5, 28, 18, 1, IRON[4]);
    p.rect(6, 17, 16, 7, ROPE[2]);                                  /* a rope round it */
    for (let y = 17; y < 24; y += 2) p.rect(6, y, 16, 1, ROPE[3]).rect(18, y, 4, 1, ROPE[2]).rect(6, y + 1, 16, 1, ROPE[1]);
    p.outline();
    return snowy(p, 28);
}

function lifebuoy() {
    const p = new Pic(40, 74);
    [[7, 5], [28, 5]].forEach(function (a) { p.rect(a[0], 8, a[1], 62, WOOD[3]).rect(a[0], 8, 1, 62, WOOD[5]).rect(a[0] + 4, 8, 1, 62, WOOD[2]); });
    p.rect(3, 10, 34, 34, CREAM[4]).rect(3, 10, 34, 1, CREAM[5]).rect(3, 42, 34, 2, CREAM[2]).rect(35, 10, 2, 34, CREAM[3]);
    p.rect(1, 5, 38, 5, WINE[3]).rect(1, 5, 38, 1, WINE[4]).rect(1, 9, 38, 1, WINE[1]);
    const ring = new Pic(40, 74).oval(7, 13, 26, 26, CORAL[2]);
    ring.each(function (c, x, y) {
        const a = x - 19.5, b = y - 25.5, turn = (Math.atan2(b, a) / Math.PI * 180 + 405) % 90, d = Math.hypot(a, b), white = turn < 26 || turn > 64 ? 0 : 1;
        return d < 6.5 ? CREAM[3] : (white ? CREAM : CORAL)[(white ? 4 : 2) + (a + b < -9 ? 1 : a + b > 10 ? -1 : 0)];
    });
    const hole = new Pic(40, 74).oval(13, 19, 14, 14, CREAM[3]);
    p.paste(ring.outline(), 0, 0).paste(hole.outline(), 0, 0);
    p.outline();
    return snowy(p, 29);
}

function lobsterPot() {
    const p = new Pic(48, 36);
    p.oval(5, 5, 38, 40, WOOD[1]).rect(0, 31, 48, 5, Paint.CLEAR);
    for (let y = 5; y < 31; y++) for (let x = 4; x < 44; x++) if (p.has(x, y) && ((x + y) % 6 === 0 || (x - y + 60) % 6 === 0)) p.set(x, y, ROPE[3]);
    [5, 22, 39].forEach(function (x) { for (let y = 4; y < 31; y++) if (p.has(x, y) || p.has(x + 1, y)) p.rect(x, y, 3, 1, WOOD[4]).set(x, y, WOOD[5]); });
    p.rect(3, 28, 42, 4, WOOD[4]).rect(3, 28, 42, 1, WOOD[6]).rect(3, 31, 42, 1, WOOD[2]);
    p.oval(17, 14, 13, 13, INK).oval(18, 15, 11, 11, WOOD[0]);
    p.outline();
    return snowy(p, 30);
}

function net() {
    const p = new Pic(72, 40);
    p.oval(8, 9, 40, 34, TEAL[1]).oval(26, 13, 40, 30, TEAL[1]).oval(3, 20, 40, 24, TEAL[1]).oval(38, 22, 31, 20, TEAL[1]).rect(0, 36, 72, 4, Paint.CLEAR);
    p.each(function (c, x, y) {
        const u = x + Math.round(3 * Math.sin(y / 6)), v = y + Math.round(4 * Math.sin(x / 11));
        return (u + v) % 6 === 0 || (u - v + 600) % 6 === 0 ? (x + y < 44 ? TEAL[5] : x + y < 74 ? TEAL[4] : TEAL[3]) : x + y > 80 ? TEAL[0] : c;
    });
    p.outline();
    [[12, 27], [27, 15], [44, 13], [59, 26], [36, 30]].forEach(function (f, i) { p.oval(f[0] - 5, f[1] - 5, 10, 9, INK).oval(f[0] - 4, f[1] - 4, 8, 7, i % 2 ? CREAM[4] : CORAL[2]).rect(f[0] - 2, f[1] - 3, 3, 2, i % 2 ? CREAM[5] : CORAL[4]); });
    return snowy(p, 32);
}

function rope() {                                                   /* a coil of rope on the ground */
    const p = new Pic(36, 20);
    p.oval(2, 3, 32, 15, ROPE[2]);
    [[2, 3, 32, 15], [6, 5, 24, 10], [10, 7, 16, 6]].forEach(function (o, i) {
        const ring = new Pic(36, 20).oval(o[0], o[1], o[2], o[3], ROPE[3]);
        const hole = new Pic(36, 20).oval(o[0] + 2, o[1] + 1, o[2] - 4, o[3] - 3, ROPE[1]);
        ring.each(function (c, x, y) { return (x + y) % 4 === 0 ? ROPE[1] : (x + y) % 4 === 1 ? ROPE[4] : c; });
        p.paste(ring, 0, 0).paste(hole, 0, 0);
    });
    p.line(30, 14, 34, 17, ROPE[3]);
    p.outline();
    return snowy(p, 33, 2);
}

/* the fishing boat; the water starts at row 160 */
function boat() {
    const W = 252, H = 164, p = new Pic(W, H), lit = new Pic(W, H), WATER = 160;
    const sheer = function (x) { const k = (x - 100) / 140; return Math.round(126 + (k < 0 ? -k * 9 : 0) - (k > 0 ? 32 * k * k : 0)); };
    const stern = function (y) { return Math.round(10 + (y - 126) * 0.24); }, bow = function (y) { return Math.round(238 - Math.pow((y - 96) / 64, 1.4) * 34); };
    /* the hull */
    for (let y = 92; y < WATER; y++) for (let x = stern(Math.max(y, 126)); x <= bow(Math.max(96, y)); x++) {
        const deep = y - sheer(x);
        if (deep < 0) continue;
        const low = WATER - y, k = (x - 10) / 228;
        let c = low <= 8 ? WINE[2] : low === 9 ? CREAM[4] : deep < 5 ? CREAM[4] : TEAL[3];
        if (low <= 8 && low > 6) c = WINE[3];
        if (c === TEAL[3]) { if ((deep - 5) % 8 === 7) c = TEAL[2]; else if ((deep - 5) % 8 === 0) c = TEAL[4]; if (k > 0.8 && c === TEAL[3]) c = TEAL[2]; }
        if (c === CREAM[4] && deep === 4) c = CREAM[2];
        p.set(x, y, c);
    }
    for (let x = 9; x < 240; x++) { const y = sheer(x); if (!p.has(x, y + 3)) continue; p.rect(x, y - 3, 1, 3, WOOD[4]).set(x, y - 3, WOOD[6]).set(x, y - 1, WOOD[2]); }
    /* the name */
    p.stamp(186, 118, ['.xx..xx..x..x.x', 'x...x...x.x.x.x', '.x...x..x.x.xxx', '..x...x.x.x.xxx', 'xx..xx...x..x.x'], { x: CREAM[5] });
    /* old tyres and floats along the side */
    [62, 116].forEach(function (x) { const y = sheer(x) + 8; p.rect(x + 5, y - 9, 1, 10, ROPE[1]); p.oval(x, y, 13, 14, INK).oval(x + 1, y + 1, 11, 12, IRON[2]).oval(x + 1, y + 1, 8, 6, IRON[3]).oval(x + 4, y + 4, 5, 6, INK); });
    [[88, CORAL[2], CORAL[3]], [146, CREAM[4], CREAM[5]], [156, CORAL[2], CORAL[3]]].forEach(function (f) { const y = sheer(f[0]) + 5; p.rect(f[0] + 3, y - 7, 1, 8, ROPE[1]); p.oval(f[0], y, 8, 11, INK).oval(f[0] + 1, y + 1, 6, 9, f[1]).rect(f[0] + 2, y + 2, 2, 3, f[2]); });
    /* the cabin */
    p.rect(54, 70, 76, 54, INK).rect(55, 71, 74, 53, CREAM[4]).rect(123, 71, 6, 53, CREAM[3]).rect(55, 71, 74, 4, CREAM[2]);
    for (let y = 81; y < 122; y += 7) p.rect(55, y, 74, 1, CREAM[3]);
    [[62, 80], [84, 80]].forEach(function (w) {
        p.rect(w[0] - 1, w[1] - 1, 18, 20, INK).rect(w[0], w[1], 16, 18, WOOD[4]).rect(w[0], w[1], 16, 1, WOOD[6]).rect(w[0] + 2, w[1] + 2, 12, 14, GLASS[1]);
        for (let i = 0; i < 12; i++) for (let j = 0; j < 14; j++) { if ((i + j) % 13 > 7 && (i + j) % 13 < 11) p.set(w[0] + 2 + i, w[1] + 2 + j, GLASS[3]); lit.set(w[0] + 2 + i, w[1] + 2 + j, Math.hypot(i - 6, j - 5) < 5 ? GLOW[4] : GLOW[3]); }
    });
    p.rect(106, 79, 18, 45, INK).rect(107, 80, 16, 44, WOOD[3]).rect(107, 80, 16, 1, WOOD[5]).rect(107, 80, 1, 44, WOOD[4]).rect(112, 80, 1, 44, WOOD[2]).rect(117, 80, 1, 44, WOOD[2]).rect(119, 100, 2, 3, BRASS[4]);
    p.rect(47, 63, 90, 8, INK).rect(48, 64, 88, 6, WINE[3]).rect(48, 64, 88, 1, WINE[4]).rect(48, 68, 88, 2, WINE[2]);
    p.rect(62, 50, 9, 14, INK).rect(63, 51, 7, 12, IRON[3]).rect(63, 51, 2, 12, IRON[4]).rect(61, 48, 11, 4, INK).rect(62, 49, 9, 2, IRON[4]);
    for (let x = 48; x < 130; x++) { const y = sheer(x); p.rect(x, y - 3, 1, 3, WOOD[4]).set(x, y - 3, WOOD[6]).set(x, y - 1, WOOD[2]); }
    const bare = p.copy().rect(151, 12, 5, 112, INK).outline();
    /* the mast, its beam and the ropes */
    p.rect(151, 12, 5, 112, INK).rect(152, 12, 3, 112, WOOD[4]).rect(152, 12, 1, 112, WOOD[6]).rect(154, 12, 1, 112, WOOD[2]);
    p.line(150, 88, 88, 42, INK).line(150, 89, 88, 43, WOOD[4]).line(150, 90, 88, 44, INK);
    p.line(153, 16, 238, 92, ROPE[1]).line(152, 16, 88, 41, ROPE[1]).line(150, 20, 14, 120, ROPE[0]);
    p.rect(148, 34, 11, 3, WOOD[3]).rect(148, 34, 11, 1, WOOD[5]).rect(147, 33, 13, 1, INK).rect(147, 37, 13, 1, INK);
    p.rect(149, 38, 9, 11, INK).rect(150, 39, 7, 9, GLASS[3]).rect(150, 39, 3, 5, GLASS[4]); lit.rect(150, 39, 7, 9, GLOW[4]).rect(152, 41, 3, 5, GLOW[5]);
    /* the flag */
    for (let x = 0; x < 30; x++) { const y = 6 + Math.round(Math.sin(x / 5) * 1.6); p.rect(156 + x, y, 1, 18, CORAL[2]).set(156 + x, y, CORAL[3]).set(156 + x, y + 17, CORAL[1]); }
    p.stamp(163, 9, ['xxx.......xxx', 'xxxxx...xxxxx', '.xxxxx.xxxxx.', '..xxxxxxxxx..', '....xxxxx....', '.....xxx.....', '.....xxx.....', '......xxx....', '......xxxx...'], { x: CREAM[5] });
    /* a box of fish on the deck */
    p.rect(172, 100, 34, 14, INK).rect(173, 101, 32, 12, WOOD[4]).rect(173, 101, 32, 1, WOOD[6]).rect(173, 107, 32, 1, WOOD[2]);
    [[174, 92], [184, 90], [194, 93]].forEach(function (f) { p.stamp(f[0], f[1], ['x....x....', 'xx..xx....', '.xxxx.....', '..xx......', '..xxx.....', '..yxx.....', '..yxxx....', '..yyxx....', '..yyxx....', '..yyxx....'], { x: GLASS[4], y: GLASS[3] }); });
    p.rect(173, 102, 32, 1, WOOD[6]);
    p.outline();
    for (let x = 0; x < W; x++) if (p.has(x, WATER) || p.has(x, WATER - 1)) p.set(x, WATER, Paint.CLEAR);
    /* its shadow on the water, and small waves along the hull: four pictures in a loop */
    const left = stern(WATER) - 1, right = bow(WATER) + 1, all = snowy(p, 34, 3, { lit: lit }, null, bare);
    const waves = [0, 1, 2, 3].map(function (n) {
        const q = new Pic(W, H + SPARE), turn = n * Math.PI / 2;
        for (let x = left; x <= right; x++) {
            const edge = Math.min(x - left, right - x), a = Math.sin(x * 0.31 + turn) + 0.6 * Math.sin(x * 0.13 - turn), b = Math.sin(x * 0.23 - turn + 1);
            q.set(x, WATER + SPARE, edge < 6 || a > 0.75 ? SEA[6] : a > 0.35 ? SEA[5] : SEA[1]);
            if (edge > 1) q.set(x, WATER + SPARE + 1, edge < 5 ? SEA[5] : b > 0.8 ? SEA[5] : b > 0.55 ? SEA[4] : SEA[1]);
            if (edge > 7 && (x * 7 + 3) % 23 > 6) q.set(x, WATER + SPARE + 2, SEA[2]);
        }
        return q;
    });
    all.base.paste(waves[0], 0, 0);
    return Object.assign(all, { moves: waves.slice(1), ms: 260 });
}

/* ---------- signs and birds ---------- */

const SMALL = {      /* letters of 3 x 5 */
    O: ['xxx', 'x.x', 'x.x', 'x.x', 'xxx'], P: ['xxx', 'x.x', 'xxx', 'x..', 'x..'], E: ['xxx', 'x..', 'xx.', 'x..', 'xxx'], N: ['x.x', 'xxx', 'xxx', 'x.x', 'x.x']
};

/* the board with chalk letters */
function board() {
    const p = new Pic(44, 56);
    p.line(10, 46, 6, 53, WOOD[2]).line(11, 46, 7, 53, WOOD[3]).line(33, 46, 37, 53, WOOD[2]).line(32, 46, 36, 53, WOOD[3]);
    p.rect(6, 5, 32, 43, INK).rect(7, 6, 30, 41, WOOD[4]).rect(7, 6, 30, 1, WOOD[6]).rect(7, 45, 30, 2, WOOD[2]).rect(35, 7, 2, 38, WOOD[3]);
    p.rect(10, 9, 24, 34, INK).rect(11, 10, 22, 32, IRON[1]);
    'OPEN'.split('').forEach(function (s, i) { p.stamp(14 + i * 4, 13, SMALL[s], { x: CREAM[5] }); });
    p.stamp(13, 22, ['....w...w.......', '.....w...w......', '....w...w.......', '................', '.xxxxxxxxx......', '.x.......xxx....', '.x.......x.x....', '.x.......xxx....', '..x.....x.......', '...xxxxx........', '................', 'yyyyyyyyyyyyoo..'], { w: IRON[4], x: CREAM[4], y: BRASS[3], o: CORAL[3] });
    p.rect(12, 40, 8, 1, IRON[3]);
    p.outline();
    return snowy(p, 35);
}

const GULL = { k: INK, w: 0xf6f4ee, g: IRON[5], G: IRON[4], o: BRASS[3], e: INK };
function gull(turned) {
    const p = new Pic(24, 20);
    if (!turned) p.stamp(1, 2, [
        '...kkk..............',
        '..kwwwk.............',
        '.kkwewwk............',
        'ooowwwwk............',
        '.kkwwwwwkkkkk.......',
        '...kwwwwwggggkk.....',
        '...kwwwwggggggGkk...',
        '...kwwwwwggggGGGkkk.',
        '....kwwwwwwwwwwkkk..',
        '.....kkwwwwwwkk.....',
        '.......kkkkkk.......',
        '........o..o........',
        '........o..o........',
        '.......oo.oo........'
    ], GULL);
    else p.stamp(1, 2, [
        '.....kkk............',
        '....kwwwk...........',
        '....kwwewkk.........',
        '....kwwwwooo........',
        '...kkwwwwkkkk.......',
        '...kwwwwwggggkk.....',
        '...kwwwwggggggGkk...',
        '...kwwwwwggggGGGkkk.',
        '....kwwwwwwwwwwkkk..',
        '.....kkwwwwwwkk.....',
        '.......kkkkkk.......',
        '........o..o........',
        '........o..o........',
        '.......oo.oo........'
    ], GULL);
    return { base: p };
}

module.exports = {
    lamp: lamp, bench: bench, crates: crates, box: box, barrel: barrel, barrels: barrels, topiary: topiary, flowers: flowers, bush: bush, tree: tree, pine: pine,
    wall: wall, post: post, gate: gate, bollard: bollard, lifebuoy: lifebuoy, lobsterPot: lobsterPot, net: net, rope: rope, boat: boat, board: board, gull: gull, teacup: teacup, lights: lights
};
