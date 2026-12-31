/* ============================================================
   Whale World — draws the whale fountain in the middle of the town
   square, in 3/4 top-down view (for tools/world-art.js): a big whale of
   bronze that has gone green, with her calf, on rocks in a round basin.
   Light from the top left, like everything in the town.

   fountain() gives { base, lit, snow, solids, moves, ms }: the ripples
   in the basin move, and at night lamps in the water light it up.
   jets() is the water that both whales blow, a thing of its own: its
   pictures replace each other, because it falls through the air.
   ============================================================ */

'use strict';

const Paint = require('./world-paint.js');
const Pic = Paint.Pic, INK = Paint.INK, CLEAR = Paint.CLEAR, faded = Paint.faded, speck = Paint.speck, cloud = Paint.cloud;
const { stone: STONE, brass: BRASS, sea: SEA } = Paint.RAMPS;

/* bronze that has gone green, from dark to light */
const BRONZE = [0x143844, 0x1c464e, 0x2a6263, 0x3f8078, 0x5f9f8d, 0x8cc0a4, 0xbfdebd, 0xe8f3d6];
const FOAM = [0x9fd0d6, 0xc9e8e6, 0xeefaf6, 0xffffff];

/* a smooth curve through points of any length: many points in between */
function smooth(points, n) {
    const out = [];
    for (let i = 0; i < points.length - 1; i++) {
        const a = points[Math.max(0, i - 1)], b = points[i], c = points[i + 1], d = points[Math.min(points.length - 1, i + 2)];
        for (let k = 0; k < n; k++) { const t = k / n; out.push(b.map(function (v, j) { return 0.5 * (2 * v + (c[j] - a[j]) * t + (2 * a[j] - 5 * v + 4 * c[j] - d[j]) * t * t + (3 * v - a[j] - 3 * c[j] + d[j]) * t * t * t); })); }
    }
    out.push(points[points.length - 1]);
    return out;
}

/* A round body: balls [x, y, r] in a row that melt together. put(x, y, [nx, ny, nz], how far along) for every spot. */
function body(balls, put) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    balls.forEach(function (b) { x0 = Math.min(x0, b[0] - b[2]); x1 = Math.max(x1, b[0] + b[2]); y0 = Math.min(y0, b[1] - b[2]); y1 = Math.max(y1, b[1] + b[2]); });
    for (let y = Math.floor(y0); y <= y1; y++) for (let x = Math.floor(x0); x <= x1; x++) {
        let best = -1, at = 0;
        balls.forEach(function (b, i) { const dx = x + 0.5 - b[0], dy = y + 0.5 - b[1], z = b[2] * b[2] - dx * dx - dy * dy; if (z > best) { best = z; at = i; } });
        if (best < 0) continue;
        const b = balls[at];
        put(x, y, [(x + 0.5 - b[0]) / b[2], (y + 0.5 - b[1]) / b[2], Math.sqrt(best) / b[2]], at / (balls.length - 1));
    }
}
const SUN = [-0.52, -0.68, 0.52];
function light(n) { return n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]; }

/* a whale of bronze: s its size (1: about 214 x 160), flip: it looks to the right. ox, oy: the upper left corner */
const BELLY = [0x3d2320, 0x5e3a24, 0x86562a, 0xb27e39, 0xd9a951, 0xf3d078, 0xffeeb4];
Paint.family('bronze', BRONZE, BRONZE[1], BRONZE[2]);
Paint.family('belly', BELLY, BELLY[1]);
function whale(p, ox, oy, s, flip, seed, PATINA, GOLD) {
    PATINA = PATINA || BRONZE; GOLD = GOLD || BELLY;
    const W = p.w, H = p.h, wide = 214 * s, X = function (x) { return flip ? ox + wide - x * s : ox + x * s; }, Y = function (y) { return oy + y * s; };
    const q = new Pic(W, H);
    const spine = smooth([[47, 52, 38], [58, 58, 43], [84, 68, 48], [114, 82, 42], [140, 92, 32], [163, 88, 21], [178, 69, 13], [184, 48, 8.5]], 60).map(function (b) { return [X(b[0]), Y(b[1]), b[2] * s]; });
    const chin = smooth([[44, 74, 33], [62, 82, 36], [86, 90, 33]], 40).map(function (b) { return [X(b[0]), Y(b[1]), b[2] * s]; });
    const leaf = function (pts, dark) {                             /* a fin: a flat leaf inside a curve */
        const edge = smooth(pts.concat([pts[0]]), 10).map(function (a) { return [X(a[0]), Y(a[1])]; }), ys = edge.map(function (a) { return a[1]; }), f = new Pic(W, H);
        for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
            const cut = [];
            edge.forEach(function (a, i) { const b = edge[(i + 1) % edge.length], v = y + 0.5; if ((a[1] > v) !== (b[1] > v)) cut.push(a[0] + (v - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); });
            cut.sort(function (a, b) { return a - b; });
            for (let i = 0; i + 1 < cut.length; i += 2) for (let x = Math.round(cut[i]); x < Math.round(cut[i + 1]); x++) f.set(x, y, PATINA[dark]);
        }
        const g = f.copy();                                         /* its upper edge catches the light, the lower one is dark */
        f.each(function (c, x, y) { const up = !f.has(x, y - 1) || (!f.has(x, y - 2) && s > 0.6), low = !f.has(x, y + 1) || !f.has(x + 1, y) || (!f.has(x, y + 3) && s > 0.6); g.set(x, y, PATINA[up ? Math.min(7, dark + 2) : low ? Math.max(0, dark - 1) : dark]); return c; });
        return g.outline();
    };
    q.paste(leaf([[183, 44], [188, 24], [202, 10], [224, 2], [222, 16], [210, 31], [194, 42]], 3), 0, 0);
    q.paste(leaf([[188, 44], [178, 27], [160, 15], [136, 12], [142, 25], [158, 37], [178, 46]], 4), 0, 0);
    /* below this line it is gold: from the mouth, under the eye, along the belly to the tail */
    const line = smooth([[-10, 76], [10, 79], [34, 82], [58, 78], [76, 82], [100, 104], [130, 118], [160, 112], [186, 96], [200, 90]], 12).map(function (a) { return [X(a[0]), Y(a[1])]; });
    const under = function (x, y) { for (let i = 0; i + 1 < line.length; i++) { const a = line[i], b = line[i + 1]; if (Math.min(a[0], b[0]) <= x && x <= Math.max(a[0], b[0]) && a[0] !== b[0]) return y - (a[1] + (x - a[0]) * (b[1] - a[1]) / (b[0] - a[0])); } return -99; };
    const b = new Pic(W, H), all = chin.concat(spine);
    body(all, function (x, y, n) {
        const deep = under(x + 0.5, y + 0.5) / s, gold = deep > 0, l = light(n), R = gold ? GOLD : PATINA;
        let v = gold ? 2.9 + l * 2.7 : 2.7 + l * 3.9;
        if (n[1] > 0.45) v -= (n[1] - 0.45) * (gold ? 1.6 : 1);
        if (!gold && s > 0.6) {                                    /* rain has drawn lighter lines down its sides */
            const run = cloud(x, y * 0.12, 5, seed);
            if (run > 0.74 && n[1] > -0.35) v += 0.75; else if (run < 0.16) v -= 0.55;
        }
        let k = Math.max(1, Math.min(R.length - 1, Math.round(v)));
        if (gold && s > 0.6) {                                     /* the folds of its throat and belly */
            const fold = (deep + 1) % 9;
            if (fold < 1.4 && deep > 5) k = Math.max(0, k - 2); else if (fold < 2.8 && deep > 5) k = Math.min(R.length - 1, k + 1);
        }
        if (deep > -1.2 / s && deep <= 0.4) k = 0;                 /* the edge between both: the mouth */
        b.set(x, y, R[k]);
    });
    q.paste(b.copy().outline(), 0, 0);
    /* the eye, with a small brow */
    const ex = Math.round(X(72)), ey = Math.round(Y(66)), r = Math.max(2, Math.round(4.6 * s));
    q.oval(ex - r, ey - r, 2 * r + 1, 2 * r, PATINA[0]).set(ex - Math.ceil(r / 2), ey - Math.ceil(r / 2), 0xffffff);
    if (s > 0.6) q.set(ex - 1, ey - 2, 0xffffff).set(ex - 2, ey - 1, 0xffffff).line(ex - 3, ey + 6, ex + 4, ey + 6, PATINA[2]);
    /* the fin at its side */
    q.paste(leaf([[92, 98], [104, 97], [116, 106], [128, 124], [131, 142], [116, 136], [100, 122], [92, 108]], 4), 0, 0);
    return { pic: q, X: X, Y: Y };
}

/* a rock with a flat top: x, foot, w wide, h high, d how many rows of its top we see */
function rock(p, x, foot, w, h, d, seed) {
    const q = new Pic(p.w, p.h);
    for (let i = 0; i < w; i++) {
        const k = (i + 0.5) / w * 2 - 1, bend = Math.sqrt(1 - Math.pow(Math.abs(k), 2.6)), bump = Math.round(cloud(i, seed * 9, 7, seed) * 5), low = foot - Math.round((1 - bend) * d * 0.7), top = foot - h - d + Math.round((1 - bend) * d * 0.7) + bump, edge = Math.min(low, top + Math.round(d * bend));
        for (let y = top; y <= low; y++) {
            const flat = y < edge, n = cloud(x + i, y * 1.4, 6, seed + 1), t = flat ? (n > 0.62 ? 6 : n < 0.3 ? 4 : 5) : (k < -0.45 ? 4 : k < 0.3 ? 3 : 2) - (n < 0.3 ? 1 : 0) - (y > low - 4 ? 1 : 0);
            q.set(x + i, y, STONE[Math.max(0, y === edge ? t + 1 : t)]);
        }
    }
    p.paste(q.outline(), 0, 0);
}

/* cut: so many rows at the top of the drawing stay empty without the water in the air; frames, ms: how the water moves */
const F = { w: 356, h: 384, cut: 112, ripples: 4, rippleMs: 260, frames: 6, ms: 110, cx: 178, cy: 274, rx: 156, ry: 93, high: 28, rim: [21, 13], deep: 11, step: [18, 11, 9] };
/* the picture without its upper rows */
function lower(p) { const q = new Pic(p.w, p.h - F.cut); for (let y = F.cut; y < p.h; y++) for (let x = 0; x < p.w; x++) q.set(x, y - F.cut, p.get(x, y)); return q; }
const BIG = [84, 127, 1, false], CALF = [48, 230, 0.4, true];             /* where the whales are, how big, and which way they look */

function fountain() {
    const { w: W, h: H, cx, cy, rx, ry, high } = F, p = new Pic(W, H);
    const ring = function (q, grow, up, c, gy) { const a = rx + grow, b = ry + (gy === undefined ? grow * 0.6 : gy); return q.oval(cx - a, Math.round(cy - up - b), 2 * a, Math.round(2 * b), c); };
    /* the side of something round: put(x, k from -1 to 1, row of its upper edge) */
    const round = function (a, b, up, tall, paint) { for (let x = cx - a; x < cx + a; x++) { const k = (x + 0.5 - cx) / a, top = Math.round(cy - up + b * Math.sqrt(1 - k * k)); for (let j = 0; j < tall; j++) p.set(x, top + j, paint(k, j, Math.asin(k) * a)); } };
    const side = function (k) { return k < -0.55 ? 4 : k < 0.3 ? 3 : 2; };

    /* ---------- one broad step around it ---------- */
    round(rx + F.step[0], ry + F.step[1], F.step[2], F.step[2], function (k, j, a) { const t = side(k), joint = Math.floor((a + 900) / 34) !== Math.floor((a + 899) / 34); return STONE[j === 0 ? t + 1 : joint || j === F.step[2] - 1 ? t - 1 : t]; });
    ring(p, F.step[0], F.step[2], STONE[6], F.step[1]);
    const top = new Pic(W, H); ring(top, F.step[0] - 2, F.step[2], STONE[5], F.step[1] - 1.5); p.paste(top, 0, 0);
    for (let n = 0; n < 40; n++) { const a = n / 40 * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); p.line(Math.round(cx + c * rx), Math.round(cy - 9 + s * ry), Math.round(cx + c * (rx + 16)), Math.round(cy - 9 + s * (ry + 10)), STONE[3]); }

    /* ---------- the wall of the basin, with waves cut in the stone ---------- */
    const WAVE = ['......xxxx............', '....xx....xx..........', '...x........x.........', '..x....xx....x........', '..x...x..x...x........', '..x...x......xx.......', '.xx....xx...xx.xx...xx', 'xx.xx......xx....xxx..', '....xxxxxxxx..........'];
    round(rx, ry, high, high - F.step[2] + 1, function (k, j, a) {
        const t = side(k), u = ((Math.floor(a) + 1100) % 22), v = WAVE[j - 7], cut = v && v[u] === 'x', lit = WAVE[j - 8] && WAVE[j - 8][u] === 'x';
        if (j < 4) return STONE[j === 0 ? 6 : t + 1];
        if (j === 4) return STONE[t - 2];
        return STONE[cut ? t - 2 : lit ? t + 1 : j > 17 ? t - 1 : t];
    });
    p.each(function (c, x, y) { const a = (x + 0.5 - cx) / (rx + 8), b = (y + 0.5 - cy + 9) / (ry + 4); return x > cx && a * a + b * b > 1.0 && Math.hypot((x - cx - 8) / (rx + 9), (y - cy + 9) / (ry + 5)) < 1 && Paint.known(c) ? Paint.shift(c, -1) : c; });
    const line = new Pic(W, H); ring(line, 1, high, INK, 1); ring(line, -1, high, CLEAR, -0.8);
    /* its broad rim */
    ring(p, 1, high, INK, 1); ring(p, 0, high, STONE[6], 0);
    ring(p, -2, high, STONE[5], -1.5);
    for (let n = 0; n < 30; n++) { const a = n / 30 * 2 * Math.PI + 0.06, c = Math.cos(a), s = Math.sin(a); p.line(Math.round(cx - 0.5 + c * (rx - F.rim[0])), Math.round(cy - high - 0.5 + s * (ry - F.rim[1])), Math.round(cx - 0.5 + c * (rx - 1)), Math.round(cy - high - 0.5 + s * (ry - 1)), STONE[3]); }
    ring(p, -F.rim[0], high, INK, -F.rim[1]);

    /* ---------- inside: the far wall, and the water ---------- */
    const inn = new Pic(W, H), wy = cy - high + F.deep, pools = [];
    ring(inn, -F.rim[0] - 1, high, STONE[2], -F.rim[1] - 1);
    inn.each(function (c, x, y) { return STONE[(y + 2 * Math.round((x - cx) * (x - cx) / 3000)) % 6 === 0 ? 1 : x > cx + 40 ? 3 : 2]; });
    for (let moment = 0; moment < F.ripples; moment++) {
    const pool = new Pic(W, H), turn = moment / F.ripples * 2 * Math.PI;
    ring(pool, -F.rim[0] - 1, high - F.deep, SEA[4], -F.rim[1] - 1);
    pool.each(function (c, x, y) {
        const a = (x - cx) / (rx - 21), b = (y - wy) / (ry - 13), far = Math.hypot(a, b), n = cloud(x + 4 * Math.sin(turn), y * 2, 15, 41) * 0.6 + cloud(x, y * 2.4 + 3 * Math.cos(turn), 7, 42) * 0.4;
        return SEA[far > 0.9 && y < wy ? 3 : n > 0.62 ? 5 : n < 0.38 ? 3 : 4];
    });
    const r = Paint.chance(77);
    for (let i = 0; i < 46; i++) { const a = r() * 2 * Math.PI, d = 0.55 + 0.4 * r(), x = Math.round(cx + Math.cos(a) * d * (rx - 24)), y = Math.round(wy + Math.sin(a) * d * (ry - 16)); if (y > wy - 40) pool.set(x, y, BRASS[3]).set(x + 1, y, BRASS[4]).set(x, y + 1, SEA[2]).set(x + 1, y + 1, SEA[2]); }    /* wishes */
    const ripple = function (x, y, a, c, gap, seed) { const long = Math.round(a * 5); for (let i = 0; i < long; i++) { const u = i / long * 2 * Math.PI; if (cloud(u * 9 + 1.3 * Math.sin(turn + seed), seed * 7, 3, seed) < gap) continue; const px = Math.round(x + Math.cos(u) * (a + 2 * Math.sin(turn))), py = Math.round(y + Math.sin(u) * (a + 2 * Math.sin(turn)) * 0.55); if (pool.has(px, py)) { pool.set(px, py, c); if (pool.has(px, py + 1)) pool.set(px, py + 1, SEA[3]); } } };
    [[cx, wy + 4, 128, SEA[5], 0.62], [cx, wy + 4, 116, SEA[6], 0.5], [cx, wy + 4, 104, SEA[6], 0.42]].forEach(function (a, n) { ripple(a[0], a[1], a[2], a[3], a[4], n + 1); });
    pools.push(pool);
    }
    const pool = pools[0];
    inn.each(function (c, x, y) { p.set(x, y, pool.has(x, y) ? pool.get(x, y) : c); return c; });

    /* ---------- the rocks and the whales ---------- */
    const own = new Pic(W, H), before = p.copy();
    rock(own, 238, 268, 44, 16, 11, 4); rock(own, 108, 266, 60, 18, 13, 3); rock(own, 170, 272, 60, 20, 14, 6);
    const big = whale(own, BIG[0], BIG[1], BIG[2], BIG[3], 5);
    own.paste(big.pic, 0, 0);
    rock(own, 126, 282, 40, 9, 9, 8); rock(own, 158, 290, 48, 11, 11, 9); rock(own, 212, 284, 42, 13, 10, 12); rock(own, 246, 277, 32, 8, 8, 17);
    p.paste(own, 0, 0);
    const calf = new Pic(W, H), c = whale(calf, CALF[0], CALF[1], CALF[2], CALF[3], 6);
    rock(calf, 68, 299, 44, 8, 9, 14);
    calf.paste(c.pic, 0, 0);
    p.paste(calf, 0, 0);

    /* white water where the rocks and the drops meet it */
    const foam = function (x, y, a, seed) { for (let i = -a; i <= a; i++) { const k = i / a, dy = Math.round(Math.sqrt(1 - k * k) * a * 0.24), n = cloud(x + i, seed * 5, 4, seed); if (n < 0.25) continue; p.rect(x + i, y + dy, 1, n > 0.6 ? 3 : 2, n > 0.5 ? FOAM[3] : FOAM[1]).set(x + i, y + dy + (n > 0.6 ? 3 : 2), SEA[5]); } };
    foam(146, 278, 22, 1); foam(182, 286, 27, 2); foam(233, 280, 23, 3); foam(90, 294, 24, 4); foam(262, 273, 18, 5);

    p.outline();

    /* ---------- the ripples, the light in the water, and snow ---------- */
    const water = new Pic(W, H), free = new Pic(W, H), lit = new Pic(W, H);       /* water: where nothing is in front of it; free: the spots that change */
    pool.each(function (c, x, y) { if (inn.has(x, y) && p.get(x, y) === before.get(x, y) && !own.has(x, y) && !calf.has(x, y)) water.set(x, y, c); return c; });
    water.each(function (c, x, y) { lit.set(x, y, c); if (pools.some(function (q) { return q.get(x, y) !== c; })) free.set(x, y, INK); return c; });
    const moves = pools.slice(1).map(function (q) { const m = new Pic(W, H); free.each(function (c, x, y) { m.set(x, y, q.get(x, y)); return c; }); return m; });
    const snow = new Pic(W, H), whales = own.copy().paste(calf, 0, 0), rim = new Pic(W, H), step = new Pic(W, H);
    ring(rim, -1, high, INK, -1); ring(rim, -F.rim[0] + 1, high, CLEAR, -F.rim[1] + 1);
    ring(step, F.step[0] - 1, F.step[2], INK, F.step[1] - 1);
    step.each(function (c, x, y) { return p.get(x, y) === STONE[5] || p.get(x, y) === STONE[6] || p.get(x, y) === STONE[3] ? (cloud(x, y * 1.6, 17, 63) > 0.34 ? c : CLEAR) : CLEAR; });
    ring(step, 0, high, CLEAR, 0); for (let i = 0; i < high; i++) ring(step, 0, i, CLEAR, 0);
    snow.paste(Paint.blanket(step, { deep: 2, hang: 0, seed: 62 }), 0, 0).paste(Paint.blanket(rim, { deep: 3, hang: 1, seed: 61 }), 0, 0);
    whales.each(function (c, x, y) { snow.set(x, y, CLEAR); return c; });
    snow.paste(Paint.snowOn(whales, { deep: 3, seed: 64, run: 7 }), 0, 0);
    water.each(function (c, x, y) { snow.set(x, y, CLEAR); return c; });
    snow.each(function (c, x, y) { return p.has(x, y) || p.has(x, y + 1) || p.has(x, y + 2) || p.has(x, y + 3) || p.has(x, y + 4) ? c : CLEAR; });
    const foot = H - 1 - cy - ry;
    return { base: lower(p), lit: lower(lit), snow: lower(snow), moves: moves.map(lower), ms: F.rippleMs, solids: [['oval', cx - rx - F.step[0], F.step[1] - foot - 1, 2 * (rx + F.step[0]), 2 * (ry + F.step[1]), 0, F.step[2]], ['oval', cx - rx, -foot, 2 * rx, 2 * ry, 0, high], ['oval', cx - 88, -foot - 52, 150, 60, high, high + 96]] };
}

/* ---------- the water that they blow: up, over and down in drops ----------
   Every picture is one moment of a loop: what falls out at the bottom comes in again at the top. */
function jets() {
    const { w: W, h: H } = F, at = function (w, x, y) { return [w[3] ? w[0] + 214 * w[2] - x * w[2] : w[0] + x * w[2], w[1] + y * w[2]]; }, pics = [];
    for (let n = 0; n < F.frames; n++) {
        const jet = new Pic(W, H), go = n / F.frames, drop = function (x, y, big) { x = Math.round(x); y = Math.round(y); jet.rect(x, y, big ? 2 : 1, big ? 3 : 2, FOAM[3]); if (big) jet.set(x + 1, y + 2, FOAM[1]); };
        const spout = function (from, tall, wide, thick, seed) {
            const x = from[0], y = from[1], rand = Paint.chance(seed);
            for (let j = 0; j < tall; j++) { const k = j / tall, half = Math.max(1, thick * (0.55 + 0.75 * k)), yy = Math.round(y - j); for (let i = Math.round(-half); i < half; i++) { const e = Math.abs(i + 0.5) / half, v = cloud((x + i) * 1.7, yy * 0.35 + 32 * go, 4, seed, 32); jet.set(Math.round(x + i), yy, e > 0.72 ? (v > 0.42 ? FOAM[0] : CLEAR) : v > 0.5 ? FOAM[3] : v > 0.3 ? FOAM[2] : FOAM[1]); } }
            [[-1, 1], [1, 1], [-1, 0.62], [1, 0.62], [-1, 0.3], [1, 0.32]].forEach(function (a, m) {
                const w = wide * a[1], up = tall * (0.17 - 0.015 * m), down = tall * (0.95 + 0.25 * a[1]);
                const spot = function (t) { return [x + a[0] * w * Math.pow(t, 0.75), y - tall + 2 - up * Math.sin(Math.min(1, t * 2.4) * Math.PI) + (t > 0.3 ? Math.pow((t - 0.3) / 0.7, 1.7) * down : 0)]; };
                for (let t = 0; t <= 0.52; t += 0.006) {             /* a curl on each side ... */
                    const s = spot(t), fat = thick * (1 - t) * 0.95, wave = Math.sin((t * 4 - go * 2) * 2 * Math.PI) * 0.22;
                    if (t > 0.42 && Math.sin((t * 14 - go) * 2 * Math.PI) > 0.55) continue;
                    for (let i = -fat; i < fat; i++) jet.set(Math.round(s[0]), Math.round(s[1] + i), i < fat * (wave - 0.4) ? FOAM[3] : i < fat * (0.4 + wave) ? FOAM[2] : FOAM[0]);
                }
                const many = Math.round(18 * Math.min(1, tall / 60));
                for (let i = 0; i < many; i++) {                      /* ... that falls apart */
                    const t = 0.48 + 0.52 * ((i / many + go) % 1), s = spot(t), dx = (rand() - 0.5) * 5, dy = (rand() - 0.5) * 6, big = rand() < 0.45, there = rand() < 1.15 - 0.5 * t;
                    if (there) drop(s[0] + dx, s[1] + dy, big);
                }
            });
        };
        spout(at(BIG, 66, 17), 78, 62, 4.6, 21);
        spout(at(CALF, 66, 17), 26, 17, 1.8, 22);
        pics.push(jet.outline(faded(0x35808b, 190)));
    }
    return { base: pics[0], moves: pics.slice(1), ms: F.ms, swap: true };
}

module.exports = { fountain: fountain, jets: jets, whale: whale, F: F };
