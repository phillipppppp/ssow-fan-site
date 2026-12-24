/* ============================================================
   Whale World — draws the ground of the town (for tools/world-art.js):
   cobblestones, pavement, the quay, the water, snow, and small marks
   like tufts of grass.

   The big ones can be laid next to each other without a seam. The
   ground is calm on purpose, so whales stand out on it.
   ============================================================ */

'use strict';

const Paint = require('./world-paint.js');

const Pic = Paint.Pic, INK = Paint.INK, chance = Paint.chance, cloud = Paint.cloud, speck = Paint.speck, faded = Paint.faded;
const { wine: WINE, brass: BRASS, leaf: LEAF, pine: PINE, stone: STONE, cobble: COBBLE, slab: SLAB, sea: SEA, iron: IRON, snow: SNOW } = Paint.RAMPS;

/* n widths between `min` and `max` that are `total` together */
function split(total, min, max, r) {
    const out = [];
    let left = total;
    while (left > max) {
        let w = min + Math.floor(r() * (max - min + 1));
        if (left - w < min) w = left - min;
        out.push(w);
        left -= w;
    }
    out.push(left);
    return out;
}

/* a picture that goes on at the other side */
function round(p) { return { set: function (x, y, c) { p.set((x % p.w + p.w) % p.w, (y % p.h + p.h) % p.h, c); } }; }

/* Cobblestones: 128 x 128. Rows of round-cornered stones, none quite the same. */
const STONES = (function () {
    const N = 128, r = chance(100), all = [];
    for (let row = 0; row < N / 8; row++) {
        let x = Math.floor(r() * 12);
        split(N, 9, 15, r).forEach(function (w) {
            const v = r();
            all.push({ x: x, y: row * 8 + (r() < 0.3 ? 1 : 0), w: w - 1, h: r() < 0.2 ? 6 : 7, tone: v < 0.14 ? 2 : v < 0.84 ? 3 : 4, cut: r() < 0.4 ? 2 : 1, dent: r() < 0.3 ? 3 + Math.floor(r() * (w - 6)) : 0 });
            x += w;
        });
    }
    return all;
})();
function eachStone(s, put) {
    for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) if (Math.min(i, s.w - 1 - i) + Math.min(j, s.h - 1 - j) >= s.cut) put(i, j);
}

function cobbles() {
    const p = new Pic(128, 128, COBBLE[1]), to = round(p);
    STONES.forEach(function (s) {
        eachStone(s, function (i, j) {
            to.set(s.x + i, s.y + j, COBBLE[j === 0 || (i === 0 && j < s.h - 2) ? s.tone + 1 : j === s.h - 1 || i === s.w - 1 ? s.tone - 1 : s.tone]);
        });
        if (s.dent) { to.set(s.x + s.dent, s.y + 3, COBBLE[s.tone - 1]); to.set(s.x + s.dent + 1, s.y + 3, COBBLE[s.tone - 1]); }
    });
    return p;
}

/* Grass under the trees: 128 x 128, dark and quiet */
function grass() {
    const N = 128, p = new Pic(N, N, LEAF[2]), to = round(p), r = chance(120);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (cloud(x, y * 2, 16, 15, N) > 0.62) p.set(x, y, PINE[2]);
    for (let i = 0; i < 230; i++) {
        const x = Math.floor(r() * N), y = Math.floor(r() * N), c = r() < 0.6 ? LEAF[3] : PINE[1];
        to.set(x, y, c); to.set(x + 1, y + 1, c); to.set(x + 3, y, c); if (r() < 0.5) to.set(x + 2, y + 1, c);
    }
    return p;
}

/* Pavement: big smooth stones, 128 x 32 */
function pavement() {
    const N = 128, p = new Pic(N, 32, SLAB[1]), to = round(p), r = chance(7);
    for (let row = 0; row < 2; row++) {
        let x = row * 13;
        split(N, 26, 38, r).forEach(function (w) {
            const v = r(), t = v < 0.2 ? 2 : 3;
            for (let j = 0; j < 15; j++) for (let i = 0; i < w - 1; i++) {
                let c = j === 0 || i === 0 ? t + 1 : j === 14 || i === w - 2 ? t - 1 : t;
                if (c === t && speck((x + i) >> 2, row * 16 + j, 4) > 0.985) c = t - 1;
                to.set(x + i, row * 16 + j, SLAB[c]);
            }
            if (r() < 0.25) for (let k = 0, i = 5 + r() * (w - 14), j = 2; k < 8; k++) { to.set(x + Math.round(i), row * 16 + j, SLAB[1]); i += r() * 1.6 - 0.4; j++; }
            x += w;
        });
    }
    return p;
}

/* the edge of the pavement: one step down to the street, 128 x 7 */
function curb() {
    const p = new Pic(128, 7), r = chance(17);
    p.rect(0, 0, 128, 3, SLAB[4]).rect(0, 0, 128, 1, SLAB[5]).rect(0, 3, 128, 3, SLAB[1]).rect(0, 3, 128, 1, SLAB[2]).rect(0, 6, 128, 1, COBBLE[0]);
    let x = 0;
    split(128, 26, 38, r).forEach(function (w) { p.rect(x, 0, 1, 6, SLAB[0]); x += w; });
    return p;
}

/* the same edge seen from above, where the pavement ends to the right: 5 x 128 */
function curbSide() {
    const p = new Pic(5, 128), r = chance(19);
    p.rect(0, 0, 4, 128, SLAB[4]).rect(3, 0, 1, 128, SLAB[2]).rect(4, 0, 1, 128, COBBLE[0]);
    let y = 0;
    split(128, 18, 30, r).forEach(function (h) { p.rect(0, y, 4, 1, SLAB[1]); y += h; });
    return p;
}

/* the big stones along the water, 128 x 22, and the wall below them, 128 x 50 */
function quay() {
    const p = new Pic(128, 22), r = chance(27);
    p.rect(0, 0, 128, 22, STONE[1]);
    let x = 0;
    split(128, 34, 52, r).forEach(function (w) {
        const t = r() < 0.4 ? 3 : 4;
        p.rect(x, 1, w - 1, 17, STONE[t]).rect(x, 1, w - 1, 1, STONE[t + 1]).rect(x, 1, 1, 17, STONE[t + 1]).rect(x + w - 2, 2, 1, 16, STONE[t - 1]);
        for (let i = 0; i < 7; i++) { const a = x + 3 + Math.floor(r() * (w - 10)), b = 4 + Math.floor(r() * 11); p.rect(a, b, 2 + Math.floor(r() * 4), 1, STONE[t - 1]); }
        x += w;
    });
    p.rect(0, 18, 128, 3, STONE[5]).rect(0, 18, 128, 1, STONE[6]).rect(0, 21, 128, 1, INK);
    return p;
}
function quayWall() {
    const p = new Pic(128, 50, STONE[0]), to = round(p), r = chance(37);
    for (let row = 0; row < 4; row++) {
        let x = row * 9;
        split(128, 20, 34, r).forEach(function (w) {
            const y = row * 12 + 1, t = (r() < 0.3 ? 2 : r() < 0.3 ? 4 : 3) - (row > 1 ? 1 : 0);
            for (let j = 0; j < 11; j++) for (let i = 0; i < w - 1; i++) {
                if (Math.min(i, w - 2 - i) + Math.min(j, 10 - j) < 1) continue;
                to.set(x + i, y + j, STONE[Math.max(0, j === 0 ? t + 1 : j === 10 || i === w - 2 ? t - 1 : t)]);
            }
            x += w;
        });
    }
    p.rect(0, 0, 128, 3, STONE[0]);
    for (let x = 0; x < 128; x++) {                                 /* weed near the water */
        const top = 34 - Math.round(cloud(x, 0, 8, 6, 128) * 9);
        for (let y = top; y < 50; y++) if (y > top + 6 || (x + y) % 2) p.set(x, y, y > 44 ? LEAF[0] : speck(x >> 1, y >> 1, 3) < 0.3 ? LEAF[2] : LEAF[1]);
    }
    return p;
}

/* The water: 256 x 64, picture `n` of `all` in a loop. Small waves that swell and fade, each in its own time. */
function water(n, all) {
    const W = 256, H = 64, p = new Pic(W, H, SEA[3]), to = round(p), r = chance(57), turn = 2 * Math.PI * n / all;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (cloud(x + 5 * Math.sin(turn + 2 * Math.PI * y / H), y * 2, 16, 12, 256) * 0.6 + cloud(x - 3 * Math.sin(turn), y * 4, 8, 13, 256) * 0.4 > 0.57) p.set(x, y, SEA[2]);
    }
    for (let i = 0; i < 92; i++) {
        const x = Math.floor(r() * W), y = Math.floor(i / 92 * H), long = 7 + Math.floor(r() * 15), at = 2 * Math.PI * r(), light = r() < 0.4 ? 5 : 4;
        const k = Math.sin(turn + at), drift = Math.round(3 * Math.sin(turn + at - 1));
        if (k < -0.35) continue;
        const now = Math.max(2, Math.round(long * (0.45 + 0.55 * k)));
        for (let j = 0; j < now; j++) {
            const lift = j < 2 || j > now - 3 ? 1 : 0;
            to.set(x + drift - (now >> 1) + j, y + lift, SEA[k > 0.6 && !lift ? light + 1 : light]);
            to.set(x + drift - (now >> 1) + j, y + lift + 1, SEA[2]);
        }
    }
    return p;
}

/* Snow, 128 x 128: soft drifts, and here and there the shape of a stone below. With `shade` darker
   and with some grass coming through, for the garden. */
function snowField(shade) {
    const N = 128, p = new Pic(N, N, SNOW[4]), to = round(p);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const v = cloud(x, y * 2, 16, 21, N) * 0.7 + cloud(x, y * 2, 8, 22, N) * 0.3, above = cloud(x, y * 2 - 4, 16, 21, N) * 0.7 + cloud(x, y * 2 - 4, 8, 22, N) * 0.3;
        p.set(x, y, SNOW[(v - above > 0.075 ? 5 : v - above < -0.095 ? 3 : 4) - (shade ? 1 : 0)]);
    }
    if (!shade) {
        STONES.forEach(function (s) { if (speck(s.x, s.y, 8) > 0.86) eachStone(s, function (i, j) { if (j > 2 && j < s.h - 1) to.set(s.x + i, s.y + j, SNOW[3]); }); });
        return p;
    }
    const r = chance(141);
    for (let n = 0; n < 16; n++) {
        const x = Math.floor(r() * N), y = Math.floor(r() * N), c = r() < 0.5 ? LEAF[1] : PINE[2];
        [[0, 0], [1, -1], [3, 0], [4, -2], [5, 0], [7, -1]].forEach(function (b, k) { if (r() < 0.75) { to.set(x + b[0], y + b[1], c); to.set(x + b[0], y + b[1] + 1, c); if (k % 2) to.set(x + b[0], y + b[1] + 2, SNOW[1]); } });
    }
    return p;
}

/* Where the wind has blown the snow off the cobblestones: some of the stones around a spot, fewer
   further out, in a picture of 128 x 128. Laid on a multiple of 128 it fits the stones below. */
function bare(x, y, wide, high, seed) {
    const p = new Pic(128, 128), list = STONES.filter(function (s) {
        const dx = (s.x + s.w / 2 - x) / wide, dy = (s.y + s.h / 2 - y) / high;
        return s.x + s.w <= 128 && s.y > 1 && s.y + s.h < 127 && Math.hypot(dx, dy) < 0.12 + 1.1 * speck(s.x, s.y, seed);
    });
    list.forEach(function (s) { eachStone(s, function (i, j) { p.set(s.x + i, s.y + j - 1, SNOW[2]); p.set(s.x + i, s.y + j + 1, SNOW[3]); }); });
    list.forEach(function (s) {
        eachStone(s, function (i, j) { p.set(s.x + i, s.y + j, j === 0 ? SNOW[1] : COBBLE[j === 1 ? s.tone + 1 : j === s.h - 1 || i === s.w - 1 ? s.tone - 1 : s.tone]); });
    });
    return p;
}

/* the edge of the pavement under the snow, 128 x 8, and seen from above, 6 x 128 */
function snowCurb() {
    const p = new Pic(128, 8);
    for (let x = 0; x < 128; x++) {
        const v = cloud(x, 0, 10, 41, 128), a = v > 0.62 ? 1 : 0;
        p.set(x, a, SNOW[5]).set(x, a + 1, SNOW[4]);
        for (let y = a + 2; y < 7; y++) p.set(x, y, v < 0.3 && y > 2 && y < 6 ? SLAB[y === 3 ? 3 : 2] : y === a + 2 ? SNOW[3] : y < 5 ? SNOW[1] : SNOW[2]);
        if (v < 0.5) p.set(x, 7, SNOW[3]);
    }
    return p;
}
function snowCurbSide() {
    const p = new Pic(6, 128);
    for (let y = 0; y < 128; y++) { const a = cloud(0, y, 10, 42, 128) > 0.5 ? 1 : 0; p.set(a, y, SNOW[5]).set(a + 1, y, SNOW[3]).set(a + 2, y, SNOW[2]).set(a + 3, y, SNOW[2]); if (a) p.set(5, y, SNOW[3]); }
    return p;
}

/* The bank of snow on the left, on the right and at the end of a path that somebody shovelled.
   The path is w x h; the picture has 10 more on those sides. */
function bank(w, h) {
    const E = 10, p = new Pic(w + 2 * E, h + E), depth = function (x, y) {        /* how deep in the bank; the path itself is below 0 */
        const side = Math.min(x - E, w + E - 1 - x), end = h - 1 - y, wave = cloud(x, y, 12, 51) * 7 + cloud(x, y, 5, 52) * 2;
        const corner = side < 14 && end < 14 ? 14 - Math.hypot(14 - side, 14 - end) : Math.min(side, end);
        return wave - corner - 1.5;
    };
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
        const d = depth(x, y);
        if (d < 0) { if (depth(x, y - 2) >= 0 || depth(x - 1, y) >= 0) p.set(x, y, faded(SNOW[0], 120)); continue; }
        if (Math.min(x, p.w - 1 - x, p.h - 1 - y) < 2 && speck(x >> 1, y >> 1, 6) < 0.6) continue;
        const face = depth(x, y + 3) < 0;
        p.set(x, y, SNOW[face ? (depth(x, y + 1) < 0 ? 1 : 2) : d > 2 && d < 5 ? 5 : 4]);
    }
    return p;
}

/* ---------- small marks on the ground ---------- */

function marks() {
    const g = LEAF, out = {};
    out.tuftA = new Pic(13, 8).stamp(0, 0, ['...a....a....', '.a.b..a.b.a..', '.b.ba.b.bab..', '.bab.bba.bb.a', 'bbbbcbbbcbbab', '.cbccbccbccb.'], { a: g[4], b: g[3], c: g[2] });
    out.tuftB = new Pic(9, 6).stamp(0, 0, ['..a...a..', 'a.b.a.b..', 'bab.bab.a', '.bbcbbcbb', '..cc.cc..'], { a: g[4], b: g[3], c: g[2] });
    out.moss = new Pic(22, 5).stamp(0, 0, ['..aa...aaa....a.......', '.abba.abbba.aabaa..a..', 'abbbbabbbbbabbbbbaaba.', '.bccbbbccbbbbccbbbbbba', '...cc..cc..cc...ccc...'], { a: g[4], b: g[3], c: g[2] });
    out.leaves = new Pic(26, 12).stamp(0, 0, ['..ab......................', '.abb.............cd.......', '..b.............cdd.......', '...........ab....d........', '..........abb.............', '...........b..........ab..', '.....cd...............bb..', '....cdd...........cd......', '.....d...........cdd......'], { a: Paint.RAMPS.coral[2], b: Paint.RAMPS.coral[1], c: BRASS[3], d: BRASS[2] });
    /* a drain in the street */
    const d = new Pic(30, 16).rect(0, 0, 30, 15, INK).rect(1, 1, 28, 13, IRON[2]).rect(1, 1, 28, 1, IRON[4]);
    for (let x = 4; x < 27; x += 4) d.rect(x, 3, 2, 9, INK).rect(x, 12, 2, 1, IRON[3]);
    out.drain = d;
    /* the step and the mat in front of a door */
    const s = new Pic(92, 14).rect(0, 0, 92, 14, INK).rect(1, 0, 90, 9, STONE[5]).rect(1, 0, 90, 1, STONE[4]).rect(1, 8, 90, 1, STONE[6]).rect(1, 9, 90, 4, STONE[3]).rect(1, 9, 90, 1, STONE[4]);
    [[22, 3], [58, 5], [74, 2]].forEach(function (c) { s.rect(c[0], c[1], 7, 1, STONE[4]); });
    out.step = s;
    const m = new Pic(62, 15).rect(0, 0, 62, 15, INK).rect(1, 1, 60, 13, WINE[2]).rect(1, 1, 60, 1, WINE[3]).rect(3, 3, 56, 9, BRASS[2]).rect(4, 4, 54, 7, WINE[2]);
    m.stamp(21, 5, ['.xx......xx......xx.', 'x..x....x..x....x..x', '.xx.xxxx.xx.xxxx.xx.', 'x..x....x..x....x..x', '.xx......xx......xx.'], { x: BRASS[3] });
    for (let x = 1; x < 61; x += 2) m.set(x, 13, WINE[1]);
    out.mat = m;
    /* a footprint in the snow, and the shadow under a whale */
    out.print = new Pic(10, 6).stamp(0, 0, ['.aaaaaaa..', 'abbbbbbba.', 'abbbbbbbca', '.abbbbbcc.', '..ccccc...'], { a: faded(SNOW[1], 200), b: faded(SNOW[0], 170), c: faded(SNOW[5], 200) });
    out.shadow = new Pic(46, 11).oval(0, 0, 46, 11, faded(0x2a1836, 60)).oval(4, 1, 38, 9, faded(0x2a1836, 95));
    /* smoke from a chimney */
    [[5, 5], [9, 8], [13, 11], [17, 14]].forEach(function (s, n) {
        const a = [120, 96, 70, 42][n];
        out['puff' + n] = new Pic(s[0] + 4, s[1] + 4).oval(1, 1, s[0], s[1], faded(0xd9d2cf, a)).oval(2, 1, Math.ceil(s[0] * 0.6), Math.ceil(s[1] * 0.6), faded(0xf6f1ea, a + 20));
    });
    return out;
}

module.exports = { cobbles: cobbles, grass: grass, pavement: pavement, curb: curb, curbSide: curbSide, quay: quay, quayWall: quayWall, water: water, snowField: snowField, bare: bare, snowCurb: snowCurb, snowCurbSide: snowCurbSide, bank: bank, marks: marks };
