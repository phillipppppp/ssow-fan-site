/* ============================================================
   Whale World — draws trees and bushes, the statue, and what belongs
   to the harbour (for tools/world-art.js). What stands in the street is
   in world-street.js.

   Each one gives back { base, lit, snow, solids }: the thing, what
   shines when it gets dark, the snow that lies on it, and how much room
   it takes, for its shadow. The light comes from the top left, so that
   side is the lightest.
   ============================================================ */

'use strict';

const Paint = require('./world-paint.js');

const Pic = Paint.Pic, INK = Paint.INK, chance = Paint.chance, foliage = Paint.foliage;
const { wood: WOOD, cream: CREAM, wine: WINE, brass: BRASS, leaf: LEAF, pine: PINE, stone: STONE, iron: IRON,
    coral: CORAL, teal: TEAL, rope: ROPE, snow: SNOW } = Paint.RAMPS;

/* A thing with snow on every edge that points up, and some more room above it for that snow.
   `solids`: how much room it takes, see "shadows" in world/draw.js; `under`: snow that lies on leaves or on flat tops; `bare`: the thing without what stays free
   of snow, like ropes. */
const SPARE = 5;
function snowy(p, solids, seed, deep, more, under, bare, heaps, cap) {
    const higher = function (q) { return new Pic(q.w, q.h + SPARE).paste(q, 0, SPARE); }, all = { base: higher(p), solids: solids }, snow = new Pic(p.w, p.h + SPARE);
    if (under) snow.paste(under, 0, SPARE);
    all.snow = snow.paste(Paint.snowOn(bare ? higher(bare) : all.base, { deep: deep || 3, seed: seed, heaps: heaps, cap: cap }), 0, 0);
    if (more && more.lit) all.lit = higher(more.lit);
    return all;
}

/* ---------- the owner's teacup, on a round stone foot ---------- */

/* its lines: blue on the cup, dark red on the whale, brown on the hat and the pipe */
Paint.family('cup', [0xa7f6ff, 0x30c2f2, 0x2b66b3, 0x2a3a7d, 0x87f3ff, 0x184784], 0x2a3a7d);
Paint.family('bather', [0xe48592, 0xc5717d, 0x9e414e, 0xa85864, 0xbc5b69, 0xb56f78], 0x7a2f3e);
Paint.family('hat', [0xe3ce86, 0x97884d, 0xc4ac53, 0x926854], 0x6b5527);
Paint.family('pipe', [0x793d4e, 0x62323f, 0x572c38, 0x6d3746], 0x572c38);

/* `frames`: the moving picture of the cup. Only the tea moves, so the other pictures hold just that part. */
function teacup(frames) {
    const cup = frames[0].pic, W = 132, H = 176, p = new Pic(W, H), cx = 60, mid = 118, rx = 58, ry = 31, high = 25;       /* the middle of the round top is on cx, mid */
    const cupX = cx - 41, cupY = mid + 9 - cup.h, round = function (q, grow, c) { return q.oval(cx - rx - grow, mid - ry - grow, 2 * (rx + grow), 2 * (ry + grow), c); };
    /* its side: two rows of big stones that follow the bend */
    for (let x = cx - rx; x < cx + rx; x++) {
        const k = (x + 0.5 - cx) / rx, bend = Math.round(ry * Math.sqrt(1 - k * k)), tone = k < -0.55 ? 4 : k < 0.35 ? 3 : 2, stone = function (at, shift) { return Math.round(Math.asin(Math.max(-1, Math.min(1, at))) * 7 + shift + 40); };
        for (let j = 0; j < high; j++) {
            const row = j < 13 ? 0 : 0.5, joint = j === 4 || j === 14 || stone(k, row) !== stone(k - 1 / rx, row);
            p.set(x, mid + bend + j, STONE[j < 4 ? tone + 1 : joint ? tone - 1 : j === 5 || j === 15 ? tone + 1 : tone]);
        }
    }
    /* its flat top, with a ring of stones along the edge, and the shadow of the cup */
    round(p, 0, STONE[6]);
    p.oval(cx - rx + 1, mid - ry + 1, 2 * rx - 3, 2 * ry - 3, STONE[5]).oval(cx - rx + 11, mid - ry + 6, 2 * rx - 22, 2 * ry - 12, STONE[3]).oval(cx - rx + 12, mid - ry + 7, 2 * rx - 24, 2 * ry - 14, STONE[4]);
    for (let n = 0; n < 22; n++) { const a = n / 22 * 2 * Math.PI + 0.1; p.line(Math.round(cx - 0.5 + Math.cos(a) * (rx - 10)), Math.round(mid - 0.5 + Math.sin(a) * (ry - 6)), Math.round(cx - 0.5 + Math.cos(a) * (rx - 2)), Math.round(mid - 0.5 + Math.sin(a) * (ry - 2)), STONE[3]); }
    const shade = new Pic(W, H);
    for (let n = 0; n < 34; n += 2) shade.oval(cx - 30 + Math.round(n * 0.62), mid - 8 - Math.round(n * 0.16), 60, 20, INK);
    p.each(function (c, x, y) { const a = (x + 0.5 - cx) / (rx - 1), b = (y + 0.5 - mid) / (ry - 1); return shade.has(x, y) && a * a + b * b < 1 && Paint.known(c) ? Paint.shift(c, -1) : c; });
    p.paste(cup, cupX, cupY);
    p.outline();
    const moves = [];
    /* the tea, wherever it differs from the first picture */
    let x0 = 999, x1 = 0, y0 = 999, y1 = 0;
    frames.forEach(function (f) { f.pic.px.forEach(function (c, i) { if (c !== cup.px[i]) { x0 = Math.min(x0, i % cup.w); x1 = Math.max(x1, i % cup.w); y0 = Math.min(y0, Math.floor(i / cup.w)); y1 = Math.max(y1, Math.floor(i / cup.w)); } }); });
    frames.slice(1).forEach(function (f) {
        const m = new Pic(W, H);
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = f.pic.get(x, y); if (!Paint.isClear(c)) m.set(cupX + x, cupY + y, c); }
        moves.push(m);
    });
    /* a little snow: on the foot, the hat and the handle, not on the whale */
    const cupOnly = new Pic(W, H).paste(cup, cupX, cupY), onCup = Paint.snowOn(cupOnly, { deep: 2, seed: 36, run: 6 }), foot = round(new Pic(W, H), 0, INK);
    foot.each(function (c, x, y) { const a = (x + 0.5 - cx) / (38 + 4 * Paint.cloud(x, y, 8, 6)), b = (y + 0.5 - mid) / (17 + 3 * Paint.cloud(x, y, 8, 7)); return a * a + b * b < 1 ? Paint.CLEAR : c; });
    const snow = Paint.blanket(foot, { deep: 3, seed: 5 });
    cupOnly.outline().each(function (c, x, y) { snow.set(x, y, Paint.CLEAR); return c; });
    onCup.each(function (c, x, y) { if (!(y > mid - 86 && x < cx + 40)) snow.set(x, y, c); return c; });
    return { base: p, snow: snow, moves: moves, ms: frames[0].ms, solids: [['oval', cx - rx, -1, 2 * rx, 2 * ry, 0, high], ['oval', cx - 36, -18, 72, 34, high, high + 60], ['oval', cx - 14, -28, 40, 14, high + 60, high + 96]] };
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

/* ---------- plants ---------- */

function bush() {
    const p = new Pic(84, 48), white = new Pic(84, 48);
    foliage(p, [[20, 28, 18, 16], [64, 28, 18, 16], [42, 23, 22, 19], [28, 34, 17, 11], [55, 35, 18, 10]], 61, LEAF, { rough: 0.3, snow: white });
    p.rect(0, 45, 84, 3, Paint.CLEAR);
    p.outline(LEAF[0]).outline();
    return snowy(p, [['oval', 6, -1, 72, 26, 0, 36]], 23, 4, {}, white, null, 11);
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
    return snowy(p, [['oval', 52, -2, 36, 12, 0, 66], ['oval', 12, 16, 116, 50, 74, 150]], 24, 6, {}, white, null, 13);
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
                white.set(x, y, n === 0 && k < 0.24 && a < 0.7 ? SNOW[a < 0.2 ? 5 : 4] : k > 0.18 && lies > 0.36 ? (lies > 0.5 ? SNOW[5] : lies > 0.42 ? SNOW[4] : SNOW[3]) : Paint.CLEAR);
            }
        }
        for (let i = 0; i < 9 + n * 2; i++) { const a = (r() * 2 - 1) * 0.85, y = Math.round(low - 4 - r() * 18), half = wide * Math.pow((y - top) / 40, 0.85); green.line(Math.round(50 + a * half), y, Math.round(50 + a * half + (a < 0 ? -3 : 3)), y + 3, PINE[a < 0.1 ? 5 : 3]); }
    }
    p.paste(green.outline(PINE[0]), 0, 0);
    p.outline();
    return snowy(p, [['oval', 38, -2, 24, 10, 0, 30], ['oval', 8, 12, 84, 34, 30, 60], ['oval', 24, 6, 52, 22, 60, 120], ['oval', 40, 2, 20, 10, 120, 170]], 25, 4, {}, white, null, 9);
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
    return snowy(p, [['oval', 4, -1, 20, 9, 0, 26]], 28);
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
    return snowy(p, [['box', 6, -2, 5, 4, 0, 30], ['box', 28, -2, 5, 4, 0, 30], ['box', 2, -2, 36, 5, 30, 70]], 29);
}

function lobsterPot() {
    const p = new Pic(48, 36);
    p.oval(5, 5, 38, 40, WOOD[1]).rect(0, 31, 48, 5, Paint.CLEAR);
    for (let y = 5; y < 31; y++) for (let x = 4; x < 44; x++) if (p.has(x, y) && ((x + y) % 6 === 0 || (x - y + 60) % 6 === 0)) p.set(x, y, ROPE[3]);
    [5, 22, 39].forEach(function (x) { for (let y = 4; y < 31; y++) if (p.has(x, y) || p.has(x + 1, y)) p.rect(x, y, 3, 1, WOOD[4]).set(x, y, WOOD[5]); });
    p.rect(3, 28, 42, 4, WOOD[4]).rect(3, 28, 42, 1, WOOD[6]).rect(3, 31, 42, 1, WOOD[2]);
    p.oval(17, 14, 13, 13, INK).oval(18, 15, 11, 11, WOOD[0]);
    p.outline();
    return snowy(p, [['box', 3, -2, 42, 18, 0, 18], ['box', 9, -4, 30, 14, 18, 26]], 30, 4, null, null, null, 0, 8);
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
    return snowy(p, [['oval', 3, -2, 66, 22, 0, 10], ['oval', 14, -6, 44, 16, 10, 24]], 32, 4, null, null, null, 0, 8);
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
    return snowy(p, [], 33, 2);
}

/* ---------- birds ----------
   Two pictures on the ground (the second one looks round) and two in the air, wings up and wings down. They look to the left. */

const GULL = { k: IRON[3], w: 0xf6f4ee, g: IRON[5], G: IRON[4], o: BRASS[3], e: IRON[2] };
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
function gullFlying(down) {
    const p = new Pic(34, 26);
    if (!down) p.stamp(1, 1, [
        '.........kk.....................', '.........kgkk...................', '..........kggkk.................', '..........kgggGkk...............', '...........kgggGGk..............', '...........kggggGGk.............', '....kkk....kwggggGGk............', '...kwwwkkkkkwwggggGk....kkk.....', '..kwewwwwwwwwwwwwggGkkkkwwk.....', '.oowwwwwwwwwwwwwwwwwwwwwwk......', '...kkwwwwwwwwwwwwwwwwwkkk.......', '.....kkkwwwwwwwwwwkkkk..........', '........kkkkkkkkkk..............'
    ], GULL);
    else p.stamp(1, 8, [
        '....kkk.................kkk.....', '...kwwwkkkkkkkkkkkkkkkkkwwk.....', '..kwewwwwwwwwwwwwwwwwwwwwk......', '.oowwwwwwwggggwwwwwwwwwkk.......', '...kkwwwwggggggwwwwwkkk.........', '.....kkkwgggggGkkkkk............', '........kggggGk.................', '.........kgggGk.................', '..........kggGk.................', '...........kkGk.................', '.............kk.................'
    ], GULL);
    return { base: p };
}

module.exports = { snowy: snowy, bush: bush, tree: tree, pine: pine, bollard: bollard, lifebuoy: lifebuoy, lobsterPot: lobsterPot, net: net, rope: rope, gull: gull, gullFlying: gullFlying, teacup: teacup, lights: lights };
