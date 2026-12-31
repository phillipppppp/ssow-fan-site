/* ============================================================
   Whale World — draws the Cigar Lounge in 3/4 top-down view (for
   tools/world-art.js).

   We look at the front wall and down on everything that sticks out or
   lies flat: the roof with its far side, the chimney, the ledges, the
   sign, the awnings and the steps. The light comes from the top left,
   so left sides are light, right sides are dark, and shadows fall to
   the right.

   lounge() gives { base, lit, snow, solids }: the house, what shines
   when it gets dark, the snow on it, and how much room it takes, for its
   shadow (see "shadows" in world/draw.js). steps() is what lies on the ground in front of the door, so
   whales walk over it. LOUNGE says where everything is.
   ============================================================ */

'use strict';

const Paint = require('./world-paint.js');
const Parts = require('./world-houses.js').parts;

const Pic = Paint.Pic, INK = Paint.INK, chance = Paint.chance, ledge = Parts.ledge, shaded = Parts.shaded;
const { brick: BRICK, dark: DARK, wood: WOOD, cream: CREAM, wine: WINE, slate: SLATE, brass: BRASS, stone: STONE,
    glass: GLASS, glow: GLOW, coral: CORAL, rose: ROSE, teal: TEAL, snow: SNOW } = Paint.RAMPS;

/* All of it in one place, in art pixels. The walls run from left to right; roof: the rows of its far edge, its
   ridge and its near edge; foot: where the front wall meets the ground. The house is `deep` rows of ground deep. */
const LOUNGE = {
    w: 384, h: 381, left: 12, right: 372, foot: 380, deep: 116,
    roof: { x0: 4, x1: 380, back: 17, ridge: 49, front: 145, inset: 64 },
    wall: 152, sign: 202, shop: 242,
    door: { x: 212, w: 64, h: 104, up: 10 }                       /* up: how high the door is above the ground */
};

/* ============================================================
   What you see from above
   ============================================================ */

/* A roof with four sides: the near slope, a strip of the far side and both ends.
   g: x0 to x1 its width at the edge, back, ridge and front: see LOUNGE, inset: how far the ridge stays away from the ends */
function leftOf(g) { return function (y) { return y >= g.ridge ? g.x0 + g.inset * (g.front - y) / (g.front - g.ridge) : g.x0 + g.inset * (y - g.back) / (g.ridge - g.back); }; }
function roof(p, g, seed, R) {
    const left = leftOf(g), right = function (y) { return g.x0 + g.x1 - left(y); };
    const lean = (g.front - g.ridge - (g.ridge - g.back)) / 2 / g.inset;       /* how steep the slates of the ends lie on the picture */
    /* the ends: rows of slates that run from the near edge to the far edge, each a step higher */
    for (let y = g.back; y < g.front; y++) for (let k = 0; g.x0 + k < left(y); k++) {
        const row = Math.floor(k / 6), i = k % 6, v = Math.floor(y + k * lean) + (row % 2) * 4 + 80, j = v % 8, n = Paint.speck(row, Math.floor(v / 8), seed);
        const light = 4 + (n < 0.22 ? -1 : n > 0.8 ? 1 : 0), dark = 2 + (n < 0.22 ? -1 : n > 0.84 ? 1 : 0);
        p.set(g.x0 + k, y, R[i === 5 ? 2 : j === 0 ? light - 1 : i === 0 ? light + 1 : light]);
        p.set(g.x1 - k, y, R[i === 0 ? 0 : i === 5 || j === 0 ? Math.max(0, dark - 1) : dark]);
    }
    /* the far side: narrow rows, because it turns away from us */
    for (let y = g.ridge - 1, n = 0; y >= g.back; n++) {
        const high = n < 3 ? 5 : 4;
        for (let j = 0; j < high && y - j >= g.back; j++) for (let x = Math.ceil(left(y - j)); x <= right(y - j); x++) {
            const at = x + (n % 2 ? 6 : 0), tone = 2 + (Paint.speck(Math.floor(at / 12), n, seed + 1) > 0.7 ? 1 : 0);
            p.set(x, y - j, R[j === high - 1 ? 1 : at % 12 === 0 ? 1 : j === high - 2 ? tone + 1 : tone]);
        }
        y -= high;
    }
    Parts.slates(p, g.ridge, g.front, left, right, seed, R);
    /* round tiles over the edges where the sides meet */
    const joint = function (n, every, c) { return n % every === every - 1 ? R[1] : n % every === 0 ? c + 0 : c; };
    for (let k = 0; k <= g.inset; k++) {
        const y = Math.round(g.back + k * (g.ridge - g.back) / g.inset);
        [6, 5, 4, 2, 1].forEach(function (t, i) { p.set(g.x0 + k, y - 2 + i, joint(k, 12, R[t])); });
        [5, 4, 3, 2, 0].forEach(function (t, i) { p.set(g.x1 - k, y - 2 + i, joint(k, 12, R[t])); });
    }
    for (let y = g.ridge; y < g.front; y++) {
        const a = Math.round(left(y)), b = Math.round(right(y));
        [6, 5, 5, 3, 1].forEach(function (t, i) { p.set(a - 2 + i, y, joint(y - g.ridge, 11, R[t])); });
        [5, 4, 3, 2, 0].forEach(function (t, i) { p.set(b - 2 + i, y, joint(y - g.ridge, 11, R[t])); });
    }
    for (let x = g.x0 + g.inset - 1; x <= g.x1 - g.inset + 1; x++) [6, 6, 5, 4, 3, 1].forEach(function (t, i) { p.set(x, g.ridge - 3 + i, joint(x - g.x0, 14, R[t])); });
    /* a ball of lead at both ends of the ridge */
    [g.x0 + g.inset, g.x1 - g.inset].forEach(function (x) { p.oval(x - 5, g.ridge - 7, 11, 11, INK).oval(x - 4, g.ridge - 6, 9, 9, R[4]).oval(x - 3, g.ridge - 6, 6, 5, R[6]).rect(x - 1, g.ridge + 1, 4, 1, R[2]); });
    /* the thin edge of the roof at both ends and at the back */
    p.rect(g.x0 - 2, g.back - 1, 2, g.front - g.back + 6, WOOD[4]).rect(g.x0 - 2, g.back - 1, 1, g.front - g.back + 6, WOOD[6]).rect(g.x1 + 1, g.back - 1, 2, g.front - g.back + 6, WOOD[2]);
    p.rect(g.x0 - 2, g.back - 2, g.x1 - g.x0 + 5, 2, WOOD[4]).rect(g.x0 - 2, g.back - 2, g.x1 - g.x0 + 5, 1, WOOD[5]);
    /* the gutter in front: we look into it */
    p.rect(g.x0 - 2, g.front, g.x1 - g.x0 + 5, 7, WOOD[3]).rect(g.x0 - 2, g.front, g.x1 - g.x0 + 5, 1, SLATE[0]).rect(g.x0 - 1, g.front + 1, g.x1 - g.x0 + 3, 1, WOOD[0]).rect(g.x0 - 2, g.front + 2, g.x1 - g.x0 + 5, 1, WOOD[6]);
    p.rect(g.x0 - 2, g.front + 3, g.x1 - g.x0 + 5, 1, WOOD[4]).rect(g.x0 - 2, g.front + 5, g.x1 - g.x0 + 5, 1, WOOD[2]).rect(g.x0 - 2, g.front + 6, g.x1 - g.x0 + 5, 1, INK);
    for (let x = g.x0 + 36; x < g.x1; x += 62) p.rect(x, g.front + 2, 3, 4, WOOD[2]).rect(x, g.front + 2, 1, 4, WOOD[5]);
}

/* The snow on such a roof. Further down some slates show through, along the edges it is thick again and it hangs over the gutter.
   The left side is the lightest, the right one the darkest. */
function roofSnow(W, H, g, seed) {
    const s = new Pic(W, H), left = leftOf(g), noise = Paint.cloud, tone = { left: [5, 4], near: [4, 5], far: [3, 4], right: [2, 3] };
    const side = function (x, y) { const Y = Math.max(g.back, Math.min(g.front, y)), a = left(Y); return x < a ? 'left' : x > g.x0 + g.x1 - a ? 'right' : y < g.ridge ? 'far' : 'near'; };
    const over = function (x) { return g.front + 3 + Math.round(noise(x, 0, 9, seed + 2) * 2.4 - 0.6); };
    const there = function (x, y) {
        const end = Math.min(x - g.x0 + 2, g.x1 + 2 - x);
        if (end < 0 || y < g.back - 5 + (end < 2 ? 2 - end : 0) || y > over(x) - (end < 2 ? 1 : 0)) return false;
        if (y > g.front - 9 - noise(x, 0, 12, seed + 3) * 6 || end < 9 + noise(0, y, 12, seed + 5) * 9) return true;
        const w = side(x, y), a = left(Math.max(g.back, y)), down = w === 'near' ? (y - g.ridge) / (g.front - g.ridge) : w === 'far' ? 0.1 : 0.72 * (w === 'left' ? a - x : x - (g.x0 + g.x1 - a)) / g.inset;
        return noise(x, y * 1.6, 26, seed) * 0.6 + noise(x, y * 1.6, 9, seed + 1) * 0.4 < 1.06 - down * 0.62;
    };
    for (let y = g.back - 5; y < g.front + 7; y++) for (let x = g.x0 - 2; x <= g.x1 + 2; x++) {
        if (!there(x, y)) continue;
        const w = side(x, y), a = left(Math.max(g.back, Math.min(g.front, y))), hip = Math.min(Math.abs(x - a), Math.abs(x - (g.x0 + g.x1 - a))), low = over(x), t = tone[w];
        s.set(x, y, y > low - 4 && y > g.front - 1 ? SNOW[y === low ? 1 : y === low - 3 ? 3 : 2] : !there(x, y + 1) ? SNOW[1] : !there(x, y + 2) ? SNOW[Math.min(2, t[0])]
            : hip < 1.6 || (y >= g.ridge - 3 && y < g.ridge && w !== 'left' && w !== 'right') || y === g.back - 5 ? SNOW[5] : y === g.ridge ? SNOW[3]
            : (y - g.ridge) % 9 === 7 && w === 'near' && noise(x, Math.floor(y / 9) * 20, 10, seed + 3) > 0.55 ? SNOW[3] : SNOW[noise(x, y * 2, 14, seed + 4) > 0.64 ? t[1] : t[0]]);
    }
    return s;
}

/* A striped awning that comes towards us: we look on the cloth, and its edge hangs down in front */
function awning(p, x, y, w, h, A, B) {
    const band = 11, lean = 4;
    for (let j = 0; j < h; j++) {
        const inset = Math.round(lean * (1 - j / (h - 1)));
        for (let i = inset; i < w - inset; i++) {
            const n = Math.floor((i - inset) / (w - 2 * inset) * w / band), R = n % 2 ? B : A, base = n % 2 ? 4 : 3;
            p.set(x + i, y + j, R[Math.min(R.length - 1, j < 4 ? base - 1 : j < h * 0.45 ? base : j < h - 1 ? base + 1 : base)]);
        }
    }
    for (let i = 0; i < w; i++) {
        const n = Math.floor(i / band), k = i % band, R = n % 2 ? B : A, base = n % 2 ? 3 : 2, deep = [4, 6, 7, 8, 8, 8, 8, 8, 7, 6, 4][k];
        for (let j = 0; j < deep; j++) p.set(x + i, y + h + j, R[j === 0 ? base - 1 : base]);
    }
}

/* ============================================================
   The house from top to bottom
   ============================================================ */

/* the chimney: its front, its flat top, and two pots with a dark hole in them; gives the corners of its shadow */
function chimney(p, x, foot, w, h) {
    const top = foot - h, shade = [[x + w, foot], [x + w + 27, foot - 12], [x + w + 27, top - 8], [x + w, top - 8]];
    shaded(p, shade);
    Parts.bricks(p, x, top, w, h, 8);
    p.rect(x + w - 6, top, 6, h, BRICK[1]).rect(x, top, 1, h, BRICK[4]).rect(x - 1, top, 1, h, INK).rect(x + w, top, 1, h, INK).tone(x, top, w, 3, -1);
    for (let y = top + 4; y < foot; y += 5) p.rect(x + w - 6, y, 6, 1, BRICK[0]);
    p.rect(x - 3, foot - 3, w + 6, 4, INK).rect(x - 2, foot - 2, w + 4, 2, SLATE[5]).rect(x - 2, foot - 1, w + 4, 1, SLATE[3]);
    /* the stone on top: 18 rows of it lie flat */
    p.rect(x - 5, top - 25, w + 10, 26, INK).rect(x - 4, top - 24, w + 8, 18, STONE[5]).rect(x - 4, top - 24, w + 8, 1, STONE[4]).rect(x - 4, top - 24, 2, 18, STONE[6]).rect(x + w + 2, top - 24, 2, 18, STONE[3]).rect(x - 4, top - 8, w + 8, 2, STONE[6]);
    p.rect(x - 4, top - 6, w + 8, 6, STONE[3]).rect(x - 4, top - 6, w + 8, 1, STONE[4]).rect(x - 4, top - 1, w + 8, 1, STONE[1]).rect(x + w, top - 6, 4, 6, STONE[2]);
    p.rect(x, top - 21, w, 12, STONE[3]).rect(x, top - 21, w, 1, STONE[2]).rect(x, top - 10, w, 1, STONE[4]);
    [x + 1, x + w - 14].forEach(function (a) {
        const b = top - 33;
        p.oval(a + 3, b + 16, 15, 8, STONE[2]);                    /* the shadow of the pot */
        p.oval(a - 1, b + 13, 15, 10, INK).rect(a - 1, b + 4, 15, 14, INK).oval(a, b + 13, 13, 9, BRICK[2]).rect(a, b + 5, 13, 13, BRICK[3]);
        p.each(function (c, X, Y) { return c === BRICK[3] || c === BRICK[2] ? (X < a + 3 ? BRICK[5] : X < a + 8 ? BRICK[4] : X < a + 11 ? BRICK[3] : BRICK[2]) : c; }, a, b + 5, 13, 17);
        p.rect(a, b + 11, 13, 1, BRICK[2]);
        p.oval(a - 2, b - 1, 17, 12, INK).oval(a - 1, b, 15, 10, BRICK[5]).oval(a - 1, b, 13, 8, BRICK[6]).oval(a + 1, b + 1, 11, 7, BRICK[1]).oval(a + 1, b + 3, 11, 5, INK);
    });
    return shade;
}
/* where snow can lie on it: only along the edge, because the pots are warm */
function chimneyTop(W, H, x, foot, w, h) {
    const top = foot - h, t = new Pic(W, H).rect(x - 4, top - 24, w + 8, 18, INK).rect(x + 1, top - 21, w - 2, 12, Paint.CLEAR);
    [x + 1, x + w - 14].forEach(function (a) { t.oval(a - 3, top - 22, 19, 14, Paint.CLEAR).rect(a - 3, top - 30, 19, 16, Paint.CLEAR); });
    return t;
}

/* the little window in the roof, with a roof of its own that runs back into the big one; gives the corners of its shadow */
const DORMER = { half: 27, back: 24 };                              /* half its width at the edge of the little roof, and how far that goes back */
const slopeOf = function (peak, i) { const y1 = peak + Math.round(i * 26 / DORMER.half); return [y1 - DORMER.back + Math.round(i * 8 / DORMER.half), y1]; };
function dormer(p, lit, x, foot) {
    const wall = foot - 30, peak = wall - 26, H = DORMER.half, back = DORMER.back, shade = [[x + 21, foot], [x + 36, foot - 6], [x + 44, wall - 6], [x + 32, wall - 22], [x + 8, peak - 18]];
    shaded(p, shade);
    /* the two sides of the little roof */
    for (let i = 0; i <= H; i++) [-1, 1].forEach(function (s) {
        const y0 = slopeOf(peak, i)[0], y1 = slopeOf(peak, i)[1], row = Math.floor(i / 5), k = i % 5;
        for (let y = y0; y <= y1; y++) {
            const v = Math.floor(y - i * 26 / H) + 200 + (row % 2) * 4, n = Paint.speck(row, Math.floor(v / 8), s < 0 ? 31 : 32), t = (s < 0 ? 4 : 2) + (n < 0.25 ? -1 : n > 0.8 ? 1 : 0);
            p.set(x + s * i, y, SLATE[Math.max(0, k === 4 ? t - 2 : v % 8 === 0 ? t - 1 : k === 0 && s < 0 ? t + 1 : t)]);
        }
        if (i > 0) p.set(x + s * i, y0 - 1, SLATE[0]);              /* where it meets the big roof */
    });
    for (let y = peak - back - 1; y <= peak; y++) [5, 6, 5, 3, 1].forEach(function (t, i) { p.set(x - 2 + i, y, SLATE[(y - peak + 40) % 9 === 0 ? 1 : t]); });
    /* the front: boards, a window, a round piece of brass */
    p.rect(x - 22, wall - 2, 45, foot - wall + 2, INK).rect(x - 21, wall - 2, 43, foot - wall + 1, CREAM[3]);
    for (let y = wall + 2; y < foot - 1; y += 6) p.rect(x - 21, y, 43, 1, CREAM[2]);
    p.rect(x + 18, wall - 2, 4, foot - wall + 1, CREAM[2]);
    p.poly([[x, peak + 5], [x + 23, wall], [x - 23, wall]], CREAM[4]).rect(x - 21, wall, 43, 1, CREAM[1]).rect(x - 21, wall + 1, 43, 2, CREAM[2]);
    for (let i = 0; i <= H; i++) [-1, 1].forEach(function (s) {     /* the edge of the little roof, seen from the front */
        const y = peak + Math.round(i * 26 / H);
        [[0, s < 0 ? SLATE[6] : SLATE[5]], [1, s < 0 ? SLATE[5] : SLATE[4]], [2, SLATE[2]], [3, INK]].forEach(function (c) { p.set(x + s * i, y + c[0], c[1]); });
    });
    [-1, 1].forEach(function (s) { p.rect(x + s * (H + 1), wall - 2, 1, 5, INK); });
    p.oval(x - 4, wall - 14, 9, 9, INK).oval(x - 3, wall - 13, 7, 7, BRASS[2]).rect(x - 1, wall - 12, 2, 2, BRASS[5]);
    Parts.sash(p, lit, x - 12, wall + 4, 25, 20, 2, 2, CREAM);
    p.rect(x - 16, foot - 7, 33, 7, INK).rect(x - 15, foot - 6, 31, 3, CREAM[5]).rect(x - 15, foot - 3, 31, 2, CREAM[3]);
    return shade;
}
/* the snow on its little roof */
function dormerSnow(s, x, foot, seed) {
    const peak = foot - 56, H = DORMER.half;
    for (let i = 0; i <= H; i++) [-1, 1].forEach(function (side) {
        const a = slopeOf(peak, i), last = a[1] + (i < H - 1 ? 1 : 0);
        for (let y = i < 3 ? peak - DORMER.back - 2 : a[0] - 1; y <= last; y++) s.set(x + side * i, y, y === last ? SNOW[1] : y === last - 1 ? SNOW[2] : i < 2 ? SNOW[5] : side < 0 ? SNOW[Paint.cloud(i, y, 6, seed) > 0.6 ? 4 : 5] : SNOW[Paint.cloud(i, y, 6, seed) > 0.62 ? 3 : 2]);
    });
}

/* Snow on a striped awning: thick at the wall, and somewhere in the middle it ends in a soft line */
function awningSnow(s, x, y, w, seed) {
    for (let i = 1; i < w - 1; i++) {
        const end = Math.min(i, w - 1 - i), low = Math.round(15 + Paint.cloud(x + i, 0, 13, seed) * 13) - (end < 4 ? 4 - end : 0);
        for (let j = Math.max(0, 4 - end) * 5 - 2; j <= low; j++) s.set(x + i, y + j, SNOW[j === low ? 1 : j > low - 3 ? 2 : j < 0 ? 5 : Paint.cloud(x + i, j * 2, 9, seed + 1) > 0.64 ? 5 : j > low * 0.7 ? 3 : 4]);
    }
}

function lounge(own) {
    const G = LOUNGE, W = G.w, H = G.h, L = G.left, R = G.right, F = G.foot, p = new Pic(W, H), lit = new Pic(W, H);
    p.white = new Pic(W, H);

    roof(p, G.roof, 5, SLATE);
    const shades = [dormer(p, lit, 122, G.roof.front - 9), chimney(p, 258, 93, 32, 52)];

    /* the snow up there: on the roof, but not where the little window and the chimney stand, and darker in their shadow */
    const snow = roofSnow(W, H, G.roof, 61), front = new Pic(W, H), none = function (pic) { pic.each(function (c, x, y) { snow.set(x, y, Paint.CLEAR); return c; }); };
    dormer(front, null, 122, G.roof.front - 9);
    chimney(front, 258, 93, 32, 52);
    none(front);
    shades.forEach(function (s) { shaded(snow, s); });
    dormerSnow(snow, 122, G.roof.front - 9, 62);
    const tops = [];                                                /* [x, y, w, h, how the snow lies there] */
    const lies = function (x, y, w, h, o) { tops.push([new Pic(W, H).rect(x, y, w, h, INK), o || { deep: 2, hang: 1 }]); };
    tops.push([chimneyTop(W, H, 258, 93, 32, 52), { deep: 2, hang: 1 }]);
    lies(107, G.roof.front - 15, 31, 3);

    /* ---------- upstairs: bricks and four windows ---------- */
    const U = G.wall;
    Parts.bricks(p, L, U, R - L, G.sign - U, 11);
    p.tone(L, U, R - L, 5, -2).tone(L, U + 5, R - L, 3, -1);        /* the shadow of the roof */
    [[58, true], [124, false], [244, true], [322, false]].forEach(function (one, n) {
        const x = one[0] - 14, y = U + 9;
        Parts.sash(p, n === 1 ? null : lit, x, y, 28, 33, 2, 3, CREAM);
        if (n !== 1) Parts.curtains(p, lit, x + 2, y + 2, 24, 29, n === 3 ? 9 : 5);
        p.tone(x + 2, y + 2, 24, 3, -1);
        [x - 12, x + 30].forEach(function (s) {                     /* the shutters, a little away from the wall */
            p.tone(s + 10, y + 3, 3, 31, -1);
            p.rect(s - 1, y - 1, 12, 35, INK).rect(s, y, 10, 33, TEAL[2]).rect(s, y, 10, 2, TEAL[5]).rect(s, y + 2, 1, 31, TEAL[3]).rect(s + 9, y, 1, 33, TEAL[1]);
            for (let j = y + 5; j < y + 31; j += 3) p.rect(s + 2, j, 6, 1, TEAL[1]).rect(s + 2, j + 1, 6, 1, TEAL[3]);
            p.rect(s + 1, y + 16, 8, 2, TEAL[2]);
            lies(s, y, 10, 2, { deep: 1, hang: 0 });
        });
        ledge(p, x - 3, y - 6, 34, 2, 3);
        lies(x - 3, y - 6, 34, 2);
        if (one[1]) Parts.flowerBox(p, lit, x - 4, y + 29, 36, 20 + n, n ? ROSE : CORAL);
        else { ledge(p, x - 3, y + 34, 34, 3, 2); lies(x - 3, y + 34, 34, 3); }
    });

    /* ---------- the sign: we see its top, then its front ---------- */
    const S = G.sign;
    p.rect(L - 5, S, R - L + 10, 40, INK);
    p.rect(L - 4, S + 1, R - L + 8, 6, DARK[5]).rect(L - 4, S + 1, R - L + 8, 1, DARK[3]).rect(L - 4, S + 6, R - L + 8, 1, WOOD[5]);
    for (let x = L + 40; x < R; x += 70) p.rect(x, S + 1, 1, 6, DARK[3]);
    lies(L - 4, S + 1, R - L + 8, 6, { deep: 4, hang: 2 });
    p.rect(L - 4, S + 7, R - L + 8, 2, DARK[3]).rect(L - 2, S + 9, R - L + 4, 26, TEAL[1]).rect(L - 2, S + 9, R - L + 4, 1, TEAL[0]).rect(L - 2, S + 34, R - L + 4, 1, TEAL[2]);
    p.rect(L - 4, S + 35, R - L + 8, 4, DARK[4]).rect(L - 4, S + 35, R - L + 8, 1, DARK[5]).rect(L - 4, S + 38, R - L + 8, 1, DARK[2]);
    p.rect(L + 1, S + 10, R - L - 2, 1, BRASS[2]).rect(L + 1, S + 33, R - L - 2, 1, BRASS[2]).rect(L + 1, S + 10, 1, 24, BRASS[2]).rect(R - 2, S + 10, 1, 24, BRASS[1]);
    const name = 'CIGAR LOUNGE', gap = 7, from = Math.round(196 - Parts.wide(name, gap) / 2), word = new Pic(W, H);
    Parts.letters(name, gap, function (x, y) { word.set(from + x, S + 13 + y, y < 8 ? GLOW[5] : GLOW[4]); });
    p.paste(new Pic(W, H).paste(word, 2, 2).each(function () { return TEAL[0]; }), 0, 0).paste(word.copy().outline(BRASS[1]), 0, 0);
    lit.paste(word.copy().outline(GLOW[2]), 0, 0);
    if (own && own.logo) p.paste(own.logo, 26, S + 9);
    p.stamp(R - 60, S + 17, [
        '..............................ss..............',
        '...............................ss.............',
        '..............................ss..............',
        '.............................ss......ss.......',
        '..............................ss....ss........',
        '...............................s.....ss.......',
        '.kkkkkkkkkkkkkkkkkkkkkkkkkkkkk........ss......',
        'kttttttttwyywtttttttttttttttkak.....ss........',
        'kTttttttTwrywttttTttttttTtttkaok..............',
        'kTTTtTTTTwrywtTTTTTTtTTTTTTTkaok..............',
        'kTTTTTTTTwyywTTTTTTTTTTTTTTTkak...............',
        '.kkkkkkkkkkkkkkkkkkkkkkkkkkkkk................'
    ], { k: WOOD[1], t: WOOD[4], T: WOOD[3], w: BRASS[4], y: BRASS[3], r: WINE[3], a: STONE[4], o: CORAL[2], s: TEAL[4] });

    /* ---------- downstairs: a wooden front ---------- */
    const Y = G.shop, D = G.door, DX = D.x, floor = F - D.up, DY = floor - D.h;
    p.rect(L, Y, R - L, F - Y, DARK[2]);
    for (let x = L; x < R; x += 10) p.rect(x, Y, 1, F - Y, DARK[1]);
    p.tone(L, Y, R - L, 6, -1);
    /* its stone foot sticks out */
    p.rect(L - 3, F - 14, R - L + 6, 14, INK).rect(L - 2, F - 13, R - L + 4, 4, STONE[6]).rect(L - 2, F - 13, R - L + 4, 1, STONE[4]).rect(L - 2, F - 9, R - L + 4, 9, STONE[3]).rect(L - 2, F - 9, R - L + 4, 1, STONE[4]).rect(L - 2, F - 1, R - L + 4, 1, STONE[1]);
    for (let x = L + 22, n = 0; x < R; x += 26 + (n++ % 3) * 7) p.rect(x, F - 8, 1, 7, STONE[1]).rect(x + 1, F - 8, 1, 7, STONE[4]);
    lies(L - 2, F - 13, DX - 11 - L, 4, { deep: 2 });
    lies(DX + D.w + 13, F - 13, R - DX - D.w - 11, 4, { deep: 2 });
    [[L, 13], [R - 13, 13]].forEach(function (c) {                  /* the corner posts */
        const x = c[0], w = c[1], low = F - 13;
        p.rect(x, Y, w, low - Y, DARK[3]).rect(x, Y, 1, low - Y, DARK[4]).rect(x + w - 1, Y, 1, low - Y, DARK[1]).rect(x - 1, Y, 1, low - Y, INK).rect(x + w, Y, 1, low - Y, INK);
        p.rect(x + 3, Y + 12, w - 6, 90, DARK[2]).rect(x + 3, Y + 12, 1, 90, DARK[1]).rect(x + w - 4, Y + 12, 1, 90, DARK[4]);
        p.rect(x - 1, Y, w + 2, 8, DARK[3]).rect(x - 1, Y, w + 2, 3, DARK[5]).rect(x - 1, Y + 7, w + 2, 1, DARK[1]);
        p.rect(x - 1, low - 9, w + 2, 9, DARK[3]).rect(x - 1, low - 9, w + 2, 2, DARK[5]);
    });

    /* the shop windows, with the lounge behind them */
    [[32, 150, false, [49, 99]], [308, 44, true, []]].forEach(function (win) {
        const x = win[0], w = win[1], top = Y + 18, h = 82, inside = Parts.room(w, h, win[2], 6);
        p.rect(x - 4, top - 14, w + 8, h + 18, INK).rect(x - 3, top - 13, w + 6, h + 16, DARK[4]).rect(x - 3, top + h + 2, w + 6, 1, DARK[2]).rect(x, top - 10, w, h + 11, INK);
        p.paste(inside.day, x, top);
        lit.paste(inside.night, x, top);
        win[3].forEach(function (b) {
            p.rect(x + b, top, 4, h, INK).rect(x + b + 1, top, 2, h, DARK[4]).rect(x + b + 1, top, 1, h, DARK[5]);
            for (let y = 0; y < h; y++) for (let i = 0; i < 4; i++) lit.set(x + b + i, top + y, Paint.CLEAR);
        });
        ledge(p, x - 7, top + h + 1, w + 14, 4, 3);
        lies(x - 7, top + h + 1, w + 14, 4, { deep: 1, hang: 2 });
        for (let n = 0, all = w > 60 ? 4 : 1, wide = (w + 8) / all; n < all; n++) {        /* panels below it */
            const a = Math.round(x - 4 + n * wide) + 1, b = Math.round(wide) - 4, y = top + h + 11;
            p.rect(a, y, b, 13, DARK[1]).rect(a + 1, y + 1, b - 1, 12, DARK[4]).rect(a + 1, y + 1, b - 2, 11, DARK[3]).rect(a + 4, y + 3, b - 8, 7, DARK[2]).rect(a + 4, y + 3, b - 8, 1, DARK[1]).rect(a + 4, y + 9, b - 8, 1, DARK[4]);
        }
    });

    /* ---------- the door ---------- */
    p.rect(DX - 13, Y, D.w + 26, floor - Y, INK);
    [DX - 12, DX + D.w + 1].forEach(function (x) {                  /* the posts beside it */
        p.rect(x, Y + 6, 11, floor - Y - 6, DARK[4]).rect(x, Y + 6, 1, floor - Y - 6, DARK[5]).rect(x + 10, Y + 6, 1, floor - Y - 6, DARK[2]);
        p.rect(x + 4, Y + 18, 1, 96, DARK[2]).rect(x + 7, Y + 18, 1, 96, DARK[2]).rect(x + 5, Y + 18, 1, 96, DARK[5]);
        [Y + 12, floor - 11].forEach(function (y) { p.rect(x, y, 11, 4, BRASS[2]).rect(x, y, 11, 2, BRASS[4]).rect(x, y, 3, 1, BRASS[5]); });
        p.rect(x, floor - 5, 11, 5, DARK[3]).rect(x, floor - 5, 11, 2, DARK[5]);
    });
    /* the beam above it: its top, then its front */
    p.rect(DX - 17, Y - 1, D.w + 34, 11, INK).rect(DX - 16, Y, D.w + 32, 4, WOOD[4]).rect(DX - 16, Y, D.w + 32, 1, DARK[3]).rect(DX - 16, Y + 3, D.w + 32, 1, WOOD[5]).rect(DX - 16, Y + 4, D.w + 32, 5, DARK[4]).rect(DX - 16, Y + 7, D.w + 32, 2, DARK[3]);
    lies(DX - 16, Y, D.w + 32, 4);
    /* a fan of light */
    p.rect(DX, Y + 10, D.w, DY - Y - 10, DARK[1]);
    const cx = DX + D.w / 2 - 0.5, low = DY - 2;
    for (let y = Y + 11; y < low; y++) for (let x = DX + 1; x < DX + D.w - 1; x++) {
        const a = (x - cx) / 30, b = (low - y) / (low - Y - 11), far = a * a + b * b;
        if (far > 1) continue;
        const turn = Math.atan2((low - y) * 1.4, Math.abs(x - cx)) * 180 / Math.PI, bar = Math.abs((turn + 15) % 30 - 15) < 100 / Math.hypot(x - cx, (low - y) * 1.4) || far > 0.86 || far < 0.07;
        p.set(x, y, bar ? DARK[4] : y < Y + 14 ? GLASS[0] : (x + y) % 11 < 3 ? GLASS[3] : GLASS[1]);
        if (!bar) lit.set(x, y, far < 0.45 ? GLOW[4] : GLOW[3]);
    }
    p.rect(DX, DY - 2, D.w, 2, DARK[5]).rect(DX, DY - 1, D.w, 1, INK);
    [0, 1].forEach(function (side) {
        const x = DX + side * 32, a = x + side;
        p.rect(x, DY, 32, D.h, INK).rect(a, DY, 31, D.h, WINE[2]).rect(a, DY, 31, 2, WINE[1]).rect(a, DY, 1, D.h, side ? WINE[3] : WINE[1]).rect(a + 30, DY, 1, D.h, WINE[1]);
        /* its window: round at the top */
        const gx = a + 6, gy = DY + 9, gw = 19, gh = 52, glass = new Pic(W, H), shine = new Pic(W, H);
        glass.oval(gx, gy, gw, 18, GLASS[1]).rect(gx, gy + 9, gw, gh - 9, GLASS[1]);
        p.paste(glass.copy().outline(BRASS[2]).outline(INK), 0, 0);
        glass.each(function (c, X, V) { const d = (X + V) % 25; return d > 9 && d < 14 ? GLASS[2] : d === 16 ? GLASS[3] : V < gy + 5 ? GLASS[0] : c; });
        p.paste(glass, 0, 0);
        Parts.warm(shine, gx, gy, gw, gh, side ? 0 : gw, 20);
        glass.each(function (c, X, V) { lit.set(X, V, shine.get(X, V)); return c; });
        p.rect(gx + 9, gy, 1, gh, WINE[1]).rect(gx, gy + 27, gw, 1, WINE[1]);
        for (let j = 0; j < gh; j++) lit.set(gx + 9, gy + j, Paint.CLEAR);
        for (let i = 0; i < gw; i++) lit.set(gx + i, gy + 27, Paint.CLEAR);
        /* the panel below, the brass plate for the feet and the handle */
        p.rect(a + 5, DY + 68, 21, 23, WINE[1]).rect(a + 6, DY + 69, 20, 22, WINE[3]).rect(a + 6, DY + 69, 19, 21, WINE[2]).rect(a + 9, DY + 72, 13, 15, WINE[3]).rect(a + 9, DY + 86, 13, 1, WINE[1]).rect(a + 21, DY + 72, 1, 15, WINE[1]);
        p.rect(a + 2, DY + 95, 27, 7, BRASS[2]).rect(a + 2, DY + 95, 27, 1, BRASS[4]).rect(a + 2, DY + 101, 27, 1, BRASS[1]);
        const hx = side ? a + 1 : a + 27;
        p.rect(hx, DY + 50, 3, 16, INK).rect(hx + 1, DY + 51, 1, 14, BRASS[4]);
    });
    p.rect(DX + 31, DY, 2, D.h, INK);
    p.tone(DX, DY, D.w, 4, -1).tone(DX, DY + 4, 3, D.h - 4, -1);    /* the door lies back a little: a shadow on top and on the left */

    /* ---------- lamps beside the door ---------- */
    [DX - 25, DX + D.w + 13].forEach(function (x) {
        p.tone(x + 6, Y + 46, 7, 18, -1);
        Parts.lantern(p, lit, x, Y + 41);
        lies(x + 3, Y + 45, 7, 2, { deep: 2, hang: 0 });
    });

    /* ---------- the awnings, and their shadow on the windows ---------- */
    tops.forEach(function (t, n) { snow.paste(Paint.blanket(t[0], Object.assign({ seed: 70 + n }, t[1])), 0, 0); });
    [[24, 165], [303, 55]].forEach(function (a) {
        const end = Y + 33 + 8, last = Math.min(a[0] + a[1] + 3, a[0] < 100 ? 186 : 356);
        shaded(p, [[a[0] + 5, end - 8], [last, end - 8], [last, end + 15], [a[0] + 5, end + 15]]);
        const cloth = new Pic(W, H);
        awning(cloth, a[0], Y + 1, a[1], 33, WINE, CREAM);
        p.paste(cloth.outline(INK), 0, 0);
        cloth.each(function (c, x, y) { lit.set(x, y, Paint.CLEAR); snow.set(x, y, Paint.CLEAR); return c; });
        awningSnow(snow, a[0], Y + 1, a[1], 66);
    });
    Parts.icicles(snow, L - 2, G.roof.front + 7, R - L, 68);

    /* ---------- ivy on the right corner ---------- */
    none(Parts.ivy(p, lit, [[362, 372, 9], [364, 350, 7], [366, 318, 6], [365, 282, 6], [366, 246, 6], [365, 214, 7], [361, 192, 8], [354, 173, 7], [343, 162, 6], [333, 157, 4]], 77));
    snow.paste(p.white, 0, 0);

    /* the steps lie on the ground, so their place stays free */
    for (let y = floor; y < H; y++) for (let x = DX - 14; x < DX + D.w + 14; x++) { p.set(x, y, Paint.CLEAR); snow.set(x, y, Paint.CLEAR); }
    p.outline(INK);
    /* the house, a thin line along both parts of the wall, the corner beside the door, the roof: so the steps stay in the light */
    const up = F - G.wall, solids = [['box', L, -D.up, R - L, G.deep - D.up, 0, up], ['box', L - 2, 1, STEPS.x - L + 2, 14, 0, 0], ['box', STEPS.x + STEPS.w, 1, R + 2 - STEPS.x - STEPS.w, 30, 0, up], ['box', G.roof.x0 - 2, 6, G.roof.x1 - G.roof.x0 + 4, G.deep + 12, up - 2, up + 4]];
    return { base: p, lit: lit, snow: snow, solids: solids };
}

/* ============================================================
   The steps, with the doormat
   ============================================================ */

/* Two steps down from the door. The picture starts at the threshold, `up` rows above the foot of the wall.
   Somebody sweeps them, so the snow only lies in the corners. */
const STEPS = { w: 118, h: 36, x: LOUNGE.door.x - 27, y: LOUNGE.foot - LOUNGE.door.up };
function steps() {
    const p = new Pic(STEPS.w, STEPS.h), W = STEPS.w, r = chance(23);
    const stone = function (x, y, w, deep) {                        /* one step: the top, then the front */
        p.rect(x - 1, y - 1, w + 2, deep + 7, INK).rect(x, y, w, deep, STONE[5]).rect(x, y + deep - 2, w, 2, STONE[6]).rect(x, y, 2, deep, STONE[6]).rect(x + w - 2, y, 2, deep, STONE[4]);
        p.rect(x, y + deep, w, 5, STONE[3]).rect(x, y + deep, w, 1, STONE[4]).rect(x, y + deep + 4, w, 1, STONE[2]).rect(x + w - 1, y + deep, 1, 5, STONE[2]);
        for (let i = 0; i < w / 9; i++) p.rect(x + 3 + Math.floor(r() * (w - 12)), y + 1 + Math.floor(r() * (deep - 4)), 3 + Math.floor(r() * 5), 1, STONE[4]);
        [0.34, 0.67].forEach(function (k) { p.rect(x + Math.round(w * k), y, 1, deep + 5, STONE[2]); });
    };
    stone(1, 6, W - 2, 23);
    p.tone(W - 14, 6, 6, 16, -1);                                   /* the shadow of the upper step on the lower one */
    stone(13, 0, W - 26, 19);
    p.tone(13, 0, W - 26, 2, -2);
    p.rect(12, 0, 1, 25, INK).rect(W - 13, 0, 1, 25, INK);
    /* the doormat */
    const x = 27, y = 4;
    p.rect(x - 1, y - 1, 66, 14, INK).rect(x, y, 64, 12, WINE[2]).rect(x, y, 64, 1, WINE[3]).rect(x + 2, y + 2, 60, 8, BRASS[2]).rect(x + 3, y + 3, 58, 6, WINE[2]);
    p.stamp(x + 22, y + 3, ['.xx......xx......xx.', 'x..x....x..x....x..x', '.xx.xxxx.xx.xxxx.xx.', 'x..x....x..x....x..x', '.xx......xx......xx.'], { x: BRASS[3] });
    for (let i = 0; i < 64; i += 2) p.set(x + i, y + 11, WINE[1]);
    p.rect(x, y + 13, 66, 1, STONE[3]);                             /* it is not quite flat */
    /* what the broom left behind */
    const left = function (ends, seed) {                            /* ends: [[from, to, 1: against the left side, -1: against the right one, how wide at the back], ...] */
        const top = new Pic(W, STEPS.h);
        ends.forEach(function (e) { for (let v = e[0]; v <= e[1]; v++) {
            const wide = Math.round(e[4] * (1 - (v - e[0]) / (e[1] - e[0] + 3) * 0.75) + Paint.cloud(0, v, 5, seed + e[2]) * 3);
            for (let i = 0; i < wide; i++) top.set(e[2] + i * e[3], v, INK);
        } });
        return Paint.blanket(top, { deep: 1, hang: 1, seed: seed });
    };
    const snow = left([[7, 28, 1, 1, 8], [7, 28, W - 2, -1, 9]], 81).paste(left([[1, 18, 13, 1, 9], [1, 18, W - 14, -1, 8]], 82), 0, 0);
    return { base: p, snow: snow };
}

module.exports = { lounge: lounge, steps: steps, LOUNGE: LOUNGE, STEPS: STEPS };
