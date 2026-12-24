/* ============================================================
   Whale World — draws the houses of the town (for tools/world-art.js).

   First what houses are made of: bricks, slates, windows, awnings,
   lamps, letters. Then the houses themselves. Each one gives back
   { base, lit, snow }: the house, what shines when it gets dark, and
   the snow that lies on it.
   ============================================================ */

'use strict';

const Paint = require('./world-paint.js');
const Walk = require('../world/whale-walk.js');

const Pic = Paint.Pic, INK = Paint.INK, chance = Paint.chance, foliage = Paint.foliage;
const { brick: BRICK, dark: DARK, wood: WOOD, cream: CREAM, wine: WINE, slate: SLATE, brass: BRASS, leaf: LEAF, stone: STONE,
    glass: GLASS, glow: GLOW, coral: CORAL, rose: ROSE, teal: TEAL, snow: SNOW } = Paint.RAMPS;

/* ============================================================
   Walls, roofs, windows: what the houses are made of
   ============================================================ */

function bricks(p, x, y, w, h, seed, R) {
    R = R || BRICK;
    const r = chance(seed);
    p.rect(x, y, w, h, R[2]);
    for (let j = 0, n = 0; j < h; j += 5, n++) {
        for (let i = n % 2 ? -6 : 0; i < w; i += 12) {
            const v = r(), tone = v < 0.12 ? 2 : v < 0.24 ? 4 : 3, long = Math.min(w, i + 11), from = Math.max(0, i), high = Math.min(4, h - j);
            if (long <= from) continue;
            p.rect(x + from, y + j, long - from, high, R[tone]);
            if (v > 0.55 && high === 4) p.rect(x + from, y + j, long - from, 1, R[Math.min(6, tone + 1)]);
        }
    }
}

/* Rows of slates between two edges: left(y) and right(y) say where the roof is. */
function slates(p, top, bottom, left, right, seed, R) {
    const r = chance(seed);
    let y = top, n = 0;
    while (y < bottom) {
        const high = Math.min(bottom - y, 7 + Math.round((y - top) / (bottom - top) * 3)), wide = 12;
        for (let i = Math.floor(left(bottom)) - (n % 2 ? wide / 2 : 0) - wide; i < right(bottom) + wide; i += wide) {
            const v = r(), tone = v < 0.16 ? 2 : v < 0.8 ? 3 : 4;
            for (let j = 0; j < high; j++) for (let k = 0; k < wide; k++) {
                const X = i + k, Y = y + j;
                if (X < Math.ceil(left(Y)) || X > Math.floor(right(Y))) continue;
                let c = R[tone];
                if (j === high - 1) c = R[1];
                else if (k === 0) c = R[tone - 1];
                else if (j === 0) c = R[Math.max(1, tone - 1)];
                else if (j === 1 && k < 8) c = R[tone + 1];
                p.set(X, Y, c);
            }
        }
        y += high; n++;
    }
}

/* the glass of a window by day: dark, with the sky in it */
function pane(p, x, y, w, h) {
    p.rect(x, y, w, h, GLASS[1]);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const d = i + j;
        if (j < 2) p.set(x + i, y + j, GLASS[0]);
        else if (d % 23 > 9 && d % 23 < 15) p.set(x + i, y + j, GLASS[2]);
        else if (d % 23 === 17) p.set(x + i, y + j, GLASS[3]);
    }
}

/* the same glass with the lights on: brightest in the middle, near the lamp */
function warm(lit, x, y, w, h, lampX, lampY) {
    const cx = x + (lampX === undefined ? w / 2 : lampX), cy = y + (lampY === undefined ? h * 0.4 : lampY), far = Math.max(w, h) * 0.75;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const d = Math.hypot(x + i + 0.5 - cx, (y + j + 0.5 - cy) * 1.1) / far + ((i + j) % 2 ? 0.03 : -0.03);
        lit.set(x + i, y + j, d < 0.16 ? GLOW[5] : d < 0.42 ? GLOW[4] : d < 0.85 ? GLOW[3] : GLOW[2]);
    }
}

/* A window with a wooden frame and bars: cols x rows panes. */
function sash(p, lit, x, y, w, h, cols, rows, F, lamp) {
    p.rect(x - 1, y - 1, w + 2, h + 2, INK).rect(x, y, w, h, F[4]).rect(x, y, w, 1, F[5]).rect(x, y + h - 1, w, 1, F[2]).rect(x + w - 1, y, 1, h, F[3]);
    const inX = x + 2, inY = y + 2, inW = w - 4, inH = h - 4, pw = (inW - (cols - 1) * 2) / cols, ph = (inH - (rows - 1) * 2) / rows;
    const full = new Pic(p.w, p.h);
    pane(full, inX, inY, inW, inH);
    const shine = new Pic(p.w, p.h);
    warm(shine, inX, inY, inW, inH, lamp && lamp[0], lamp && lamp[1]);
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
        const x0 = Math.round(inX + c * (pw + 2)), x1 = Math.round(inX + c * (pw + 2) + pw), y0 = Math.round(inY + r * (ph + 2)), y1 = Math.round(inY + r * (ph + 2) + ph);
        for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { p.set(i, j, full.get(i, j)); if (lit) lit.set(i, j, shine.get(i, j)); }
        p.rect(x0, y0, x1 - x0, 1, GLASS[0]);
    }
}

/* light curtains behind the glass, held back lower down; the bars of the window stay in front */
function curtains(p, lit, x, y, w, h, wide) {
    for (let j = 0; j < h; j++) {
        const now = Math.max(2, Math.round(wide - (j > h * 0.4 ? (j - h * 0.4) / h * wide * 0.9 : 0)));
        for (let i = 0; i < now; i++) [x + i, x + w - 1 - i].forEach(function (a) {
            if (!lit.has(a, y + j)) return;                         /* a bar */
            lit.set(a, y + j, GLOW[i % 3 === 2 ? 1 : 2]);
            p.set(a, y + j, GLASS[i % 3 === 2 ? 3 : 4]);
        });
    }
}

/* leaves and flowers in a wooden box under a window; `flowers`: a ramp */
function flowerBox(p, x, y, w, seed, flowers) {
    p.rect(x - 1, y + 3, w + 2, 9, INK).rect(x, y + 4, w, 7, WOOD[3]).rect(x, y + 4, w, 1, WOOD[5]).rect(x, y + 10, w, 1, WOOD[2]);
    for (let i = 6; i < w - 3; i += 10) p.rect(x + i, y + 5, 1, 5, WOOD[2]);
    const green = new Pic(p.w, p.h), n = Math.round(w / 9);
    const blobs = Array.from({ length: n }, function (_, i) { return [x + 3 + i * (w - 6) / (n - 1), y + 2 + (i % 2) * 2, 7, 5 + i % 2]; });
    foliage(green, blobs, seed, LEAF, { base: 3, rough: 0.5, snow: p.white });
    p.paste(green.copy().outline(LEAF[0]), 0, 0);
    const r = chance(seed);
    for (let i = 0; i < w; i += 5 + Math.floor(r() * 3)) {
        const a = x + i, b = y - 2 + Math.floor(r() * 7), k = r() < 0.5 ? 0 : 1;
        if (p.has(a, b)) p.stamp(a - 1, b - 1, ['.a.', 'aca', '.b.'], { a: flowers[3 + k], b: flowers[2], c: k ? BRASS[4] : flowers[4] });
    }
}

/* A striped awning: narrow at the wall, wider in front, with a wavy edge. */
function awning(p, x, y, w, h, A, B) {
    const band = 11, lean = 5;
    for (let j = 0; j < h; j++) {
        const inset = Math.round(lean * (1 - j / (h - 1)));
        for (let i = inset; i < w - inset; i++) {
            const at = (i - inset) / (w - 2 * inset) * w, n = Math.floor(at / band), R = n % 2 ? B : A, base = n % 2 ? 4 : 3;
            const t = j < 2 ? base + 1 : j < h * 0.55 ? base : base - (n % 2 ? 0 : 0);
            p.set(x + i, y + j, R[Math.min(R.length - 1, t)]);
        }
    }
    /* the edge that hangs down, a little darker */
    for (let i = 0; i < w; i++) {
        const n = Math.floor(i / band), k = i % band, R = n % 2 ? B : A, base = n % 2 ? 3 : 2, deep = [3, 5, 6, 7, 7, 7, 7, 7, 6, 5, 3][k];
        for (let j = 0; j < deep; j++) p.set(x + i, y + h + j, j === 0 ? R[base - 1] : R[base]);
    }
}

/* a wall lamp: 13 x 27, hanging from an arm at the top */
function lantern(p, lit, x, y) {
    p.stamp(x, y, [
        '.....kkk.....',
        '....kbbbk....',
        '.....kkk.....',
        '......k......',
        '....kkkkk....',
        '...kbbbbbk...',
        '..kbbyybbbk..',
        '.kkkkkkkkkkk.',
        '.kgghgkghggk.',
        '.kghhgkhhggk.',
        '.kghhgkhhggk.',
        '.kghggkhgggk.',
        '.kghggkhgggk.',
        '.kghggkhgggk.',
        '.kggggkggggk.',
        '..kgggkgggk..',
        '..kgggkgggk..',
        '..kkkkkkkkk..',
        '...kbbbbbk...',
        '....kbbbk....',
        '.....kkk.....'
    ], { k: INK, b: BRASS[1], y: BRASS[3], g: GLASS[2], h: GLASS[4] });
    lit.stamp(x, y + 8, [
        '..abb.bba....',
        '..bcc.ccb....',
        '..bcd.dcb....',
        '..bdd.ddcb...',
        '..bcd.dccb...',
        '..bcc.ccb....',
        '..abb.bbba...',
        '...ab.bba....',
        '...aa.aaa....'
    ], { a: GLOW[2], b: GLOW[3], c: GLOW[4], d: GLOW[5] });
}

/* ---------- letters for the sign: 17 high ---------- */

const TALL = {
    C: ['..#######..', '.#########.', '####...####', '###.....###', '###.....###', '###........', '###........', '###........', '###........', '###........', '###........', '###........', '###.....###', '###.....###', '####...####', '.#########.', '..#######..'],
    I: ['#######', '#######', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '#######', '#######'],
    G: ['..#######..', '.#########.', '####...####', '###.....###', '###........', '###........', '###........', '###...#####', '###...#####', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '####...####', '.#########.', '..#######..'],
    A: ['....###....', '...#####...', '...#####...', '..###.###..', '..###.###..', '..###.###..', '.###...###.', '.###...###.', '.###...###.', '.###...###.', '###########', '###########', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###'],
    R: ['#########..', '##########.', '###....####', '###.....###', '###.....###', '###.....###', '###....####', '##########.', '#########..', '###..###...', '###...###..', '###...###..', '###....###.', '###....###.', '###.....###', '###.....###', '###.....###'],
    L: ['###......', '###......', '###......', '###......', '###......', '###......', '###......', '###......', '###......', '###......', '###......', '###......', '###......', '###......', '#########', '#########', '#########'],
    O: ['..#######..', '.#########.', '####...####', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '####...####', '.#########.', '..#######..'],
    U: ['###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '####...####', '.#########.', '..#######..'],
    N: ['###.....###', '####....###', '####....###', '#####...###', '#####...###', '######..###', '###.##..###', '###.###.###', '###.###.###', '###..##.###', '###..######', '###...#####', '###...#####', '###....####', '###....####', '###.....###', '###.....###'],
    E: ['##########', '##########', '##########', '###.......', '###.......', '###.......', '###.......', '########..', '########..', '########..', '###.......', '###.......', '###.......', '###.......', '##########', '##########', '##########']
};

/* the width of a word, and the word itself: put(x, y, row of the letter) for every spot */
function wide(text, gap) { return text.split('').reduce(function (w, s) { return w + (s === ' ' ? 9 : TALL[s][0].length) + gap; }, -gap); }
function letters(text, gap, put) {
    let x = 0;
    text.split('').forEach(function (s) {
        if (s === ' ') { x += 9 + gap; return; }
        TALL[s].forEach(function (row, y) { for (let i = 0; i < row.length; i++) if (row[i] === '#') put(x + i, y); });
        x += TALL[s][0].length + gap;
    });
}

/* ============================================================
   The Cigar Lounge
   ============================================================ */

const LOUNGE = { w: 380, h: 360, door: { x: 210, w: 64, h: 110 } };
const SPARE = 6;                         /* free rows above a house, for the snow on its highest point */
function withRoom(all) {
    Object.keys(all).forEach(function (part) { const p = all[part]; all[part] = new Pic(p.w, p.h + SPARE).paste(p, 0, SPARE); });
    return all;
}

function lounge(own) {
    const W = LOUNGE.w, H = LOUNGE.h - SPARE, B = H - 1;                /* the last row and column are room for the outline */
    const p = new Pic(W, H), lit = new Pic(W, H), L = 10, R = 370;  /* the walls run from L to R */
    p.white = new Pic(W, H);

    /* ---------- the roof ---------- */
    const top = 24, eaves = 112;
    const left = function (y) { return 48 - 46 * (y - top) / (eaves - top); }, right = function (y) { return 332 + 46 * (y - top) / (eaves - top); };
    slates(p, top, eaves, left, right, 5, SLATE);
    for (let y = top; y < eaves; y++) {                          /* the two slanting ridges */
        const a = Math.round(left(y)), b = Math.round(right(y));
        p.rect(a, y, 3, 1, (y - top) % 9 === 8 ? SLATE[1] : SLATE[5]).rect(b - 2, y, 3, 1, (y - top) % 9 === 8 ? SLATE[1] : SLATE[2]);
    }
    p.rect(46, top - 4, 289, 5, SLATE[4]).rect(46, top - 4, 289, 1, SLATE[5]).rect(46, top + 1, 289, 1, SLATE[1]);
    for (let x = 58; x < 334; x += 14) p.rect(x, top - 4, 1, 5, SLATE[2]);

    /* ---------- the chimney, in front of the ridge ---------- */
    bricks(p, 286, 12, 30, 42, 8);
    p.rect(311, 12, 5, 42, BRICK[1]).rect(286, 12, 1, 42, BRICK[4]);
    p.rect(285, 12, 1, 42, INK).rect(316, 12, 1, 42, INK).rect(285, 53, 32, 1, SLATE[0]);
    p.box(282, 6, 38, 7, STONE[4], INK).rect(283, 7, 36, 1, STONE[5]).rect(283, 11, 36, 1, STONE[2]);
    p.box(291, 0, 9, 7, BRICK[3], INK).rect(292, 1, 2, 5, BRICK[5]).box(303, 0, 9, 7, BRICK[3], INK).rect(304, 1, 2, 5, BRICK[5]);

    /* ---------- the little window in the roof ---------- */
    const dx = 120;
    p.rect(dx - 24, 60, 48, 44, INK).rect(dx - 23, 60, 46, 43, CREAM[3]);
    for (let y = 64; y < 103; y += 6) p.rect(dx - 23, y, 46, 1, CREAM[2]);
    p.rect(dx + 19, 60, 4, 43, CREAM[2]);
    p.poly([[dx, 30], [dx + 37, 65], [dx - 37, 65]], INK).poly([[dx, 33], [dx + 33, 64], [dx - 33, 64]], SLATE[3]);
    p.poly([[dx, 40], [dx + 25, 64], [dx - 25, 64]], INK).poly([[dx, 42], [dx + 22, 64], [dx - 22, 64]], CREAM[4]);
    for (let i = 0; i < 31; i += 1) { p.set(dx - i, 34 + i, SLATE[5]); if (i % 6 === 5) p.set(dx - i + 2, 34 + i, SLATE[1]).set(dx + i - 2, 34 + i, SLATE[1]); }
    p.box(dx - 4, 50, 9, 9, BRASS[2], INK).rect(dx - 2, 52, 3, 3, BRASS[4]);
    p.rect(dx - 24, 64, 49, 1, INK);
    sash(p, lit, dx - 14, 70, 28, 30, 2, 2, CREAM);
    p.rect(dx - 18, 101, 37, 4, CREAM[5]).rect(dx - 18, 104, 37, 1, INK).rect(dx - 19, 101, 1, 4, INK).rect(dx + 19, 101, 1, 4, INK);

    /* ---------- the gutter ---------- */
    p.rect(1, eaves, W - 2, 6, WOOD[2]).rect(1, eaves, W - 2, 1, WOOD[5]).rect(1, eaves + 1, W - 2, 1, WOOD[3]).rect(1, eaves + 5, W - 2, 1, INK);

    /* ---------- upstairs: bricks and four windows ---------- */
    bricks(p, L, 118, R - L, 58, 11);
    p.tone(L, 118, R - L, 4, -2).tone(L, 122, R - L, 3, -1);
    [[56, true], [122, false], [242, true], [320, false]].forEach(function (one, n) {
        const x = one[0] - 14, y = 126;
        sash(p, n === 1 ? null : lit, x, y, 28, 38, 2, 3, CREAM);
        if (n !== 1) curtains(p, lit, x + 2, y + 2, 24, 34, n === 3 ? 9 : 5);
        [x - 12, x + 30].forEach(function (s, side) {               /* the shutters */
            p.rect(s - 1, y - 1, 12, 40, INK).rect(s, y, 10, 38, TEAL[2]).rect(s, y, 10, 1, TEAL[4]).rect(s, y, 1, 38, TEAL[3]).rect(s + 9, y, 1, 38, TEAL[1]);
            for (let j = y + 4; j < y + 35; j += 3) p.rect(s + 2, j, 6, 1, TEAL[1]).rect(s + 2, j + 1, 6, 1, TEAL[3]);
            p.rect(s + 1, y + 18, 8, 2, TEAL[2]);
        });
        p.rect(x - 3, y - 5, 34, 4, STONE[4]).rect(x - 3, y - 5, 34, 1, STONE[5]).rect(x - 4, y - 5, 1, 4, INK).rect(x + 31, y - 5, 1, 4, INK).rect(x - 3, y - 6, 34, 1, INK);
        if (one[1]) flowerBox(p, x - 4, y + 35, 36, 20 + n, n ? ROSE : CORAL);
        else p.rect(x - 4, y + 38, 36, 4, INK).rect(x - 3, y + 39, 34, 2, STONE[5]).rect(x - 3, y + 40, 34, 1, STONE[3]);
    });

    /* ---------- the sign ---------- */
    p.rect(L - 5, 176, R - L + 10, 38, INK);
    p.rect(L - 4, 177, R - L + 8, 3, DARK[5]).rect(L - 4, 177, R - L + 8, 1, WOOD[5]).rect(L - 4, 180, R - L + 8, 1, DARK[2]);
    p.rect(L - 2, 181, R - L + 4, 28, TEAL[1]).rect(L - 2, 181, R - L + 4, 1, TEAL[0]).rect(L - 2, 208, R - L + 4, 1, TEAL[2]);
    p.rect(L - 4, 209, R - L + 8, 4, DARK[4]).rect(L - 4, 209, R - L + 8, 1, DARK[5]).rect(L - 4, 212, R - L + 8, 1, DARK[2]);
    p.rect(L + 1, 183, R - L - 2, 1, BRASS[2]).rect(L + 1, 206, R - L - 2, 1, BRASS[2]).rect(L + 1, 183, 1, 24, BRASS[2]).rect(R - 2, 183, 1, 24, BRASS[1]);
    const name = 'CIGAR LOUNGE', gap = 7, from = Math.round(194 - wide(name, gap) / 2);
    const word = new Pic(W, H);
    letters(name, gap, function (x, y) { word.set(from + x, 186 + y, y < 8 ? GLOW[5] : GLOW[4]); });
    const shadow = new Pic(W, H).paste(word, 1, 2).each(function () { return TEAL[0]; });
    p.paste(shadow, 0, 0).paste(word.copy().outline(BRASS[1]), 0, 0);
    lit.paste(word.copy().outline(GLOW[2]), 0, 0);
    if (own.logo) p.paste(own.logo, 24, 183);
    /* the cigar at the other end, with its smoke */
    p.stamp(R - 60, 190, [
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
    ], { k: INK, t: WOOD[4], T: WOOD[3], w: BRASS[4], y: BRASS[3], r: WINE[3], a: STONE[4], o: CORAL[2], s: TEAL[4] });

    /* ---------- downstairs: a wooden front ---------- */
    p.rect(L, 214, R - L, B - 214, DARK[2]);
    for (let x = L; x < R; x += 10) p.rect(x, 214, 1, B - 214, DARK[1]);
    p.tone(L, 214, R - L, 4, -1);
    [[L, 13], [R - 13, 13]].forEach(function (c) {                  /* the corner posts */
        p.rect(c[0], 214, c[1], B - 214, DARK[3]).rect(c[0], 214, 1, B - 214, DARK[4]).rect(c[0] + c[1] - 1, 214, 1, B - 214, DARK[1]).rect(c[0] - 1, 214, 1, B - 214, INK);
        p.rect(c[0] + 3, 222, c[1] - 6, 116, DARK[2]).rect(c[0] + 3, 222, 1, 116, DARK[1]).rect(c[0] + c[1] - 4, 222, 1, 116, DARK[4]);
        p.rect(c[0] - 1, 214, c[1] + 2, 6, DARK[4]).rect(c[0] - 1, 214, c[1] + 2, 1, DARK[5]).rect(c[0] - 1, 219, c[1] + 2, 1, DARK[1]);
        p.rect(c[0] - 1, 342, c[1] + 2, B - 342, DARK[3]).rect(c[0] - 1, 342, c[1] + 2, 1, DARK[5]);
    });

    /* the big window, with the lounge behind it */
    const inside = room(150, 82);
    p.rect(26, 224, 158, 100, INK).rect(27, 225, 156, 98, DARK[4]).rect(27, 225, 156, 1, DARK[5]).rect(27, 322, 156, 1, DARK[2]);
    p.rect(30, 228, 150, 91, INK);
    p.paste(inside.day, 30, 236);
    lit.paste(inside.night, 30, 236);
    [[79, 2], [129, 2]].forEach(function (c) { p.rect(c[0], 236, 4, 82, INK).rect(c[0] + 1, 236, 2, 82, DARK[4]); for (let y = 236; y < 318; y++) for (let x = 0; x < 4; x++) lit.set(c[0] + x, y, Paint.CLEAR); });
    p.rect(22, 319, 166, 6, INK).rect(23, 320, 164, 4, STONE[5]).rect(23, 320, 164, 1, STONE[6]).rect(23, 323, 164, 1, STONE[3]);
    for (let n = 0; n < 4; n++) {                                   /* panels below it */
        const x = 28 + n * 39;
        p.rect(x, 330, 35, 19, DARK[1]).rect(x + 1, 331, 34, 18, DARK[4]).rect(x + 1, 331, 33, 17, DARK[3]).rect(x + 4, 334, 27, 11, DARK[2]).rect(x + 4, 334, 27, 1, DARK[1]).rect(x + 4, 344, 27, 1, DARK[4]);
    }
    /* the small window on the right */
    p.rect(302, 224, 52, 100, INK).rect(303, 225, 50, 98, DARK[4]).rect(303, 225, 50, 1, DARK[5]).rect(306, 228, 44, 91, INK);
    const small = room(44, 82, true);
    p.paste(small.day, 306, 236);
    lit.paste(small.night, 306, 236);
    p.rect(326, 236, 4, 82, INK).rect(327, 236, 2, 82, DARK[4]);
    for (let y = 236; y < 318; y++) for (let x = 326; x < 330; x++) lit.set(x, y, Paint.CLEAR);
    p.rect(298, 319, 58, 6, INK).rect(299, 320, 56, 4, STONE[5]).rect(299, 320, 56, 1, STONE[6]).rect(299, 323, 56, 1, STONE[3]);
    p.rect(304, 330, 48, 19, DARK[1]).rect(305, 331, 47, 18, DARK[4]).rect(305, 331, 46, 17, DARK[3]).rect(309, 334, 38, 11, DARK[2]).rect(309, 334, 38, 1, DARK[1]).rect(309, 344, 38, 1, DARK[4]);

    /* ---------- the door ---------- */
    const D = LOUNGE.door, DX = D.x, DY = B - D.h;
    p.rect(DX - 13, 214, D.w + 26, B - 214, INK);
    [DX - 12, DX + D.w + 1].forEach(function (x) {                  /* the posts beside it */
        p.rect(x, 220, 11, B - 220, DARK[4]).rect(x, 220, 1, B - 220, DARK[5]).rect(x + 10, 220, 1, B - 220, DARK[2]);
        p.rect(x + 4, 232, 1, 104, DARK[2]).rect(x + 7, 232, 1, 104, DARK[2]).rect(x + 5, 232, 1, 104, DARK[5]);
        p.rect(x, 224, 11, 3, BRASS[2]).rect(x, 224, 11, 1, BRASS[4]).rect(x, 340, 11, 3, BRASS[2]).rect(x, 340, 11, 1, BRASS[4]);
    });
    p.rect(DX - 16, 213, D.w + 32, 8, INK).rect(DX - 15, 214, D.w + 30, 6, DARK[4]).rect(DX - 15, 214, D.w + 30, 1, WOOD[5]).rect(DX - 15, 218, D.w + 30, 2, DARK[3]);
    /* a fan of light above it */
    p.rect(DX, 221, D.w, DY - 221, DARK[1]);
    const fan = new Pic(W, H), fanLit = new Pic(W, H), cx = DX + D.w / 2 - 0.5;
    for (let y = 222; y < DY - 2; y++) for (let x = DX + 1; x < DX + D.w - 1; x++) {
        const a = (x - cx) / 30, b = (DY - 2 - y) / 18, far = a * a + b * b;
        if (far > 1) continue;
        const turn = Math.atan2(DY - 2 - y, Math.abs(x - cx)) * 180 / Math.PI, bar = Math.abs((turn + 15) % 30 - 15) < 100 / Math.hypot(x - cx, DY - 2 - y) || far > 0.86 || far < 0.06;
        fan.set(x, y, bar ? DARK[4] : (x + y) % 11 < 3 ? GLASS[3] : GLASS[1]);
        if (!bar) fanLit.set(x, y, far < 0.45 ? GLOW[4] : GLOW[3]);
    }
    p.paste(fan, 0, 0); lit.paste(fanLit, 0, 0);
    p.rect(DX, DY - 2, D.w, 2, DARK[5]).rect(DX, DY - 1, D.w, 1, INK);
    [0, 1].forEach(function (side) {
        const x = DX + side * 32, w = 32;
        p.rect(x, DY, w, D.h, INK).rect(x + (side ? 1 : 0), DY, w - 1, D.h, WINE[2]);
        const a = x + (side ? 1 : 0);
        p.rect(a, DY, 31, 1, WINE[1]).rect(a, DY, 1, D.h, side ? WINE[3] : WINE[1]).rect(a + 30, DY, 1, D.h, WINE[1]).rect(a, DY + 1, 31, 1, WINE[1]);
        /* its window: round at the top */
        const gx = a + 6, gy = DY + 10, gw = 19, gh = 54, glass = new Pic(W, H), shine = new Pic(W, H);
        glass.oval(gx, gy, gw, 18, GLASS[1]).rect(gx, gy + 9, gw, gh - 9, GLASS[1]);
        p.paste(glass.copy().outline(BRASS[2]).outline(INK), 0, 0);
        glass.each(function (c, X, Y) { const d = (X + Y) % 25; return d > 9 && d < 14 ? GLASS[2] : d === 16 ? GLASS[3] : Y < gy + 4 ? GLASS[0] : c; });
        p.paste(glass, 0, 0);
        warm(shine, gx, gy, gw, gh, side ? 0 : gw, 20);
        glass.each(function (c, X, Y) { lit.set(X, Y, shine.get(X, Y)); return c; });
        p.rect(gx + 9, gy, 1, gh, WINE[1]).rect(gx, gy + 28, gw, 1, WINE[1]);
        for (let j = 0; j < gh; j++) lit.set(gx + 9, gy + j, Paint.CLEAR);
        for (let i = 0; i < gw; i++) lit.set(gx + i, gy + 28, Paint.CLEAR);
        /* the panel below, the handle and the brass plate for the feet */
        p.rect(a + 5, DY + 72, 21, 24, WINE[1]).rect(a + 6, DY + 73, 20, 23, WINE[3]).rect(a + 6, DY + 73, 19, 22, WINE[2]).rect(a + 9, DY + 76, 13, 16, WINE[3]).rect(a + 9, DY + 91, 13, 1, WINE[1]).rect(a + 21, DY + 76, 1, 16, WINE[1]);
        p.rect(a + 2, DY + 101, 27, 7, BRASS[2]).rect(a + 2, DY + 101, 27, 1, BRASS[4]).rect(a + 2, DY + 107, 27, 1, BRASS[1]);
        const hx = side ? a + 1 : a + 27;
        p.rect(hx, DY + 52, 3, 16, INK).rect(hx + 1, DY + 53, 1, 14, BRASS[4]);
    });
    p.rect(DX + 31, DY, 2, D.h, INK);
    p.tone(DX, DY, D.w, 3, -1);

    /* ---------- lamps beside the door ---------- */
    lantern(p, lit, DX - 26, 246);
    lantern(p, lit, DX + D.w + 13, 246);

    /* ---------- the awnings, with their shade on the front ---------- */
    [[21, 168], [297, 60]].forEach(function (a) {
        p.tone(a[0], 240, a[1], 12, -1);
        const cloth = new Pic(W, H);
        awning(cloth, a[0], 214, a[1], 26, WINE, CREAM);
        p.paste(cloth.outline(INK), 0, 0);
        cloth.each(function (c, x, y) { lit.set(x, y, Paint.CLEAR); return c; });
    });

    /* ---------- the foot of the wall ---------- */
    p.rect(L, B - 3, DX - 13 - L, 3, STONE[2]).rect(L, B - 3, DX - 13 - L, 1, STONE[4]);
    p.rect(DX + D.w + 13, B - 3, R - DX - D.w - 13, 3, STONE[2]).rect(DX + D.w + 13, B - 3, R - DX - D.w - 13, 1, STONE[4]);

    /* ---------- ivy on the right corner ---------- */
    ivy(p, lit, [[361, 348, 9], [364, 320, 7], [366, 288, 6], [365, 250, 6], [367, 214, 6], [366, 182, 7], [362, 160, 8], [354, 140, 8], [338, 128, 6], [326, 122, 4]], 77);

    p.outline(INK);

    /* ---------- snow ---------- */
    const snow = roofSnow(W, H, top, eaves, left, right, 61);
    [[95, 64, 51, 42], [284, 4, 34, 50]].forEach(function (b) { snow.rect(b[0], b[1], b[2], b[3], Paint.CLEAR); });    /* not on the little window and the chimney */
    snow.poly([[dx, 32], [dx + 36, 66], [dx - 36, 66]], Paint.CLEAR);
    for (let i = 0; i < 37; i++) [-1, 1].forEach(function (s) {
        const deep = 6 + Math.round(Paint.cloud(i, s * 40, 6, 62) * 3);
        for (let j = 0; j < deep; j++) snow.set(dx + s * i, 26 + i + j, j === 0 ? SNOW[2] : j === 1 ? SNOW[5] : j > deep - 2 ? SNOW[1] : j > deep - 3 ? SNOW[2] : SNOW[4]);
    });
    snow.paste(p.white, 0, 0);
    snow.paste(ledges(W, H, [[282, 6, 9], [300, 6, 3], [312, 6, 8], [101, 100, 38], [106, 164, 34], [304, 164, 34], [300, 319, 54]], 3, 63), 0, 0);
    snow.paste(ledges(W, H, [[39, 120, 34], [105, 120, 34], [225, 120, 34], [303, 120, 34], [23, 319, 164]], 3, 64), 0, 0);
    snow.paste(ledges(W, H, [[5, 176, 370]], 5, 65), 0, 0);
    [[21, 168], [297, 60]].forEach(function (a) {                   /* on the awnings */
        for (let x = 2; x < a[1] - 2; x++) {
            const inset = Math.min(x, a[1] - 1 - x), low = Math.round(11 + Paint.cloud(a[0] + x, 0, 13, 66) * 13 + (x % 11 === 5 ? 1 : 0) - (inset < 6 ? 2 : 0));
            for (let y = Math.max(0, 5 - inset) * 5; y < low; y++) snow.set(a[0] + x, 214 + y, y >= low - 1 ? SNOW[1] : y >= low - 3 ? SNOW[2] : y > low * 0.55 ? SNOW[3] : SNOW[4]);
        }
    });
    [DX - 26, DX + D.w + 13].forEach(function (x) { snow.paste(ledges(W, H, [[x + 3, 251, 7]], 2, 67), 0, 0); });
    icicles(snow, 8, eaves + 5, W - 16, 68);
    const all = withRoom({ base: p, lit: lit, snow: snow });
    all.snow.paste(ledges(W, LOUNGE.h, [[291, SPARE, 9], [303, SPARE, 9]], 3, 63), 0, 0);
    return all;
}

/* ---------- snow on a house ---------- */

/* a blanket on a roof; lower down some slates show through, and along the edge it is thick again */
function roofSnow(W, H, top, eaves, left, right, seed) {
    const s = new Pic(W, H), covered = function (x, y) {
        const Y = Math.max(top, y);
        if (y < top - 7 || y > eaves + 3 || x < left(Y) - 3 || x > right(Y) + 3) return false;
        const k = (y - top) / (eaves - top), v = Paint.cloud(x, y * 1.6, 26, seed) * 0.6 + Paint.cloud(x, y * 1.6, 9, seed + 1) * 0.4;
        return y > eaves - 9 - Paint.cloud(x, 0, 12, seed + 2) * 5 || v < 1.06 - k * 0.66;
    };
    for (let y = top - 7; y <= eaves + 3; y++) for (let x = 0; x < W; x++) {
        if (!covered(x, y)) continue;
        const row = Math.floor((y - top) / 8.8), end = (y - top) % 9 === 7;
        s.set(x, y, !covered(x, y + 1) ? SNOW[1] : !covered(x, y + 2) ? SNOW[2] : !covered(x, y - 1) ? SNOW[5]
            : end && Paint.cloud(x, row * 20, 10, seed + 3) > 0.52 ? SNOW[3] : Paint.cloud(x, y * 2, 14, seed + 4) > 0.7 ? SNOW[5] : SNOW[4]);
    }
    return s;
}

/* snow on ledges: [x, y, w] each */
function ledges(W, H, list, deep, seed) {
    const p = new Pic(W, H);
    list.forEach(function (l) { p.rect(l[0], l[1], l[2], 1, INK); });
    return Paint.snowOn(p, { deep: deep, seed: seed });
}

function icicles(s, x, y, w, seed) {
    const r = chance(seed);
    for (let i = 3; i < w; i += 5 + Math.floor(r() * 13)) {
        const long = 3 + Math.floor(r() * 7);
        for (let j = 0; j < long; j++) { s.set(x + i, y + j, j > long - 3 ? SNOW[3] : SNOW[5]); if (j < long / 2) s.set(x + i + 1, y + j, SNOW[2]); }
    }
}

/* ============================================================
   The neighbour: an old house with a boat shed
   ============================================================ */

function neighbour() {
    const W = 206, H = 306, B = H - 1, p = new Pic(W, H), lit = new Pic(W, H), L = 18, R = 188, C = 103;
    p.white = new Pic(W, H);
    const beam = function (x, y, w, h) {
        p.rect(x, y, w, h, WOOD[2]);
        if (w > h) p.rect(x, y, w, 1, WOOD[4]).rect(x, y + h - 1, w, 1, WOOD[1]); else p.rect(x, y, 1, h, WOOD[4]).rect(x + w - 1, y, 1, h, WOOD[1]);
    };
    const slope = function (y) { return Math.round((y - 12) * 0.76); };       /* half the width of the gable */
    /* plaster */
    p.rect(L, 124, R - L, B - 124, CREAM[4]);
    for (let y = 20; y < 134; y++) p.rect(C - slope(y), y, 2 * slope(y) + 1, 1, CREAM[4]);
    for (let y = 20; y < B; y++) for (let x = 0; x < W; x++) if (p.has(x, y)) { const v = Paint.cloud(x, y, 11, 80); if (v > 0.86) p.set(x, y, CREAM[5]); else if (v < 0.08 || x > R - 6) p.set(x, y, CREAM[3]); }
    /* the frame of beams */
    [70, 126, 206].forEach(function (y) { const half = y < 124 ? slope(y) : (R - L) / 2; beam(Math.max(L, C - half), y, Math.min(R - L, 2 * half + 1), 6); });
    [[C - 3, 14, 56], [C - 33, 76, 50], [C + 28, 76, 50], [L, 132, 74], [R - 6, 132, 74], [C - 3, 132, 74]].forEach(function (b) { beam(b[0], b[1], 6, b[2]); });
    [[L + 6, 206, L + 26, 132], [R - 7, 206, R - 27, 132]].forEach(function (d) { for (let k = 0; k < 6; k++) p.line(d[0] + k, d[1] - 1, d[2] + k, d[3], k === 0 ? WOOD[4] : k === 5 ? WOOD[1] : WOOD[2]); });
    /* a round window in the gable */
    p.oval(C - 14, 84, 29, 29, INK).oval(C - 13, 85, 27, 27, CREAM[5]);
    const eye = new Pic(W, H).oval(C - 10, 88, 21, 21, GLASS[1]);
    eye.each(function (c, x, y) { const d = (x + y) % 19; lit.set(x, y, Math.hypot(x - C, y - 96) < 6 ? GLOW[4] : GLOW[3]); return d > 7 && d < 11 ? GLASS[2] : c; });
    p.paste(eye.outline(), 0, 0).rect(C, 88, 1, 21, CREAM[5]).rect(C - 10, 98, 21, 1, CREAM[5]);
    for (let i = 0; i < 21; i++) { lit.set(C, 88 + i, Paint.CLEAR); lit.set(C - 10 + i, 98, Paint.CLEAR); }
    /* the windows upstairs */
    [[52, false], [146, true]].forEach(function (one, n) {
        const x = one[0] - 13, y = 142;
        sash(p, lit, x, y, 28, 40, 2, 3, CREAM);
        curtains(p, lit, x + 2, y + 2, 24, 36, 6);
        [x - 12, x + 30].forEach(function (s) {
            p.rect(s - 1, y - 1, 12, 42, INK).rect(s, y, 10, 40, WINE[2]).rect(s, y, 10, 1, WINE[4]).rect(s, y, 1, 40, WINE[3]).rect(s + 9, y, 1, 40, WINE[1]);
            p.rect(s + 2, y + 4, 6, 14, WINE[1]).rect(s + 3, y + 5, 5, 13, WINE[3]).rect(s + 2, y + 22, 6, 14, WINE[1]).rect(s + 3, y + 23, 5, 13, WINE[3]);
        });
        if (one[1]) flowerBox(p, x - 4, y + 37, 36, 30 + n, ROSE);
        else p.rect(x - 4, y + 40, 36, 4, INK).rect(x - 3, y + 41, 34, 2, STONE[5]);
    });
    /* a stone foot, the big doors of the shed and a small window */
    p.rect(L, 212, R - L, B - 212, STONE[1]);
    for (let y = 213, n = 0; y < B - 2; y += 10, n++) for (let x = L - (n % 2 ? 9 : 0); x < R;) {
        const wd = 14 + Math.floor(Paint.speck(x, n, 5) * 10), t = 3 + (Paint.speck(x, n, 6) < 0.25 ? -1 : Paint.speck(x, n, 7) < 0.3 ? 1 : 0), a = Math.max(L, x), b = Math.min(R, x + wd - 1);
        if (b > a) p.rect(a, y, b - a, 9, STONE[t]).rect(a, y, b - a, 1, STONE[t + 1]).rect(a, y + 8, b - a, 1, STONE[t - 1]);
        x += wd;
    }
    const arch = new Pic(W, H).oval(30, 218, 86, 60, SLATE[2]).rect(30, 248, 86, B - 248, SLATE[2]);
    p.paste(arch.copy().outline(STONE[5]).outline(STONE[5]).outline(STONE[4]).outline(STONE[1]), 0, 0);
    arch.each(function (c, x, y) { const i = (x - 30) % 9; return i === 0 ? SLATE[1] : i === 1 ? SLATE[4] : SLATE[3]; });
    p.paste(arch.outline(), 0, 0).rect(72, 219, 2, B - 219, INK);
    [240, 282].forEach(function (y) { p.rect(32, y, 38, 5, INK).rect(33, y + 1, 36, 3, STONE[1]).rect(33, y + 1, 36, 1, STONE[3]).rect(76, y, 38, 5, INK).rect(77, y + 1, 36, 3, STONE[1]).rect(77, y + 1, 36, 1, STONE[3]); });
    p.rect(66, 262, 3, 8, BRASS[3]).rect(77, 262, 3, 8, BRASS[3]);
    sash(p, lit, 134, 226, 38, 38, 2, 2, WOOD);
    p.rect(130, 264, 46, 5, INK).rect(131, 265, 44, 3, STONE[5]).rect(131, 267, 44, 1, STONE[3]);
    /* the roof: seen from the front, only its edge */
    for (let i = 0; i <= 124; i++) {
        const y = 4 + i, half = Math.round((y - 4) * 0.76);
        [-1, 1].forEach(function (s) {
            for (let j = 0; j < 13; j++) {
                const tile = Math.floor(i / 8) % 2, c = j === 0 || j === 12 ? INK : j < 7 ? (i % 8 === 7 ? BRICK[1] : j < 3 ? BRICK[tile ? 5 : 6] : BRICK[tile ? 3 : 4]) : j === 7 ? INK : j < 10 ? WOOD[s < 0 ? 5 : 4] : WOOD[3];
                p.set(C + s * half, y + j, c);
            }
        });
    }
    p.rect(C - 3, 1, 7, 6, INK).rect(C - 2, 2, 5, 4, BRICK[5]);
    p.outline();

    const snow = new Pic(W, H);
    for (let i = 0; i <= 124; i++) [-1, 1].forEach(function (s) {
        const deep = 7 + Math.round(Paint.cloud(i, s * 30, 9, 81) * 3), half = Math.round(i * 0.76);
        for (let j = 0; j < deep; j++) snow.set(C + s * half, 2 + i + j, j === 0 ? SNOW[5] : j > deep - 2 ? SNOW[1] : j > deep - 4 ? SNOW[3] : SNOW[4]);
    });
    snow.paste(p.white, 0, 0);
    snow.paste(ledges(W, H, [[36, 181, 34], [131, 264, 44], [L + 2, 206, 44], [C + 6, 206, 74]], 3, 82), 0, 0);
    return withRoom({ base: p, lit: lit, snow: snow });
}

/* What you see through the windows of the lounge: { day, night }. `plain`: only a lamp and bottles; `drop`: how much lower the lamps hang. */
function room(w, h, plain, drop) {
    drop = drop || 0;
    const day = new Pic(w, h), night = new Pic(w, h);
    /* the wall, lighter near the lamps */
    const lamps = plain ? [22] : [28, 112];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const d = Math.min(...lamps.map(function (l) { return Math.hypot(x - l, (y - 24 - drop) * 1.2); })) + ((x + y) % 2 ? 1.5 : -1.5);
        night.set(x, y, d < 9 ? GLOW[5] : d < 22 ? GLOW[4] : d < 46 ? GLOW[3] : GLOW[2]);
        day.set(x, y, GLASS[0]);
    }
    /* wooden panels at the back */
    night.each(function (c, x, y) { return y > 52 ? (x % 14 === 0 ? GLOW[0] : y === 53 ? GLOW[3] : GLOW[1]) : c; });
    /* shelves with bottles and boxes */
    const r = chance(plain ? 3 : 9);
    (plain ? [[4, 36, 24], [4, 36, 40]] : [[53, 40, 21], [53, 40, 37]]).forEach(function (s) {
        night.rect(s[0], s[2], s[1], 2, GLOW[0]);
        for (let x = s[0] + 2; x < s[0] + s[1] - 3; x += 5) {
            const high = 5 + Math.floor(r() * 6), c = r() < 0.4 ? GLOW[0] : r() < 0.5 ? WINE[2] : LEAF[2];
            night.rect(x, s[2] - high, 3, high, c).set(x, s[2] - high + 1, GLOW[4]);
            if (high > 7) night.set(x, s[2] - high, GLOW[2]).set(x + 2, s[2] - high, GLOW[2]);
        }
    });
    /* the lamps */
    lamps.forEach(function (l) {
        night.rect(l, 0, 1, 14 + drop, GLOW[0]).poly([[l - 3, 14 + drop], [l + 3, 14 + drop], [l + 8, 20 + drop], [l - 8, 20 + drop]], WINE[2]).rect(l - 6, 21 + drop, 13, 1, GLOW[5]).rect(l - 3, 22 + drop, 7, 2, GLOW[5]);
    });
    /* a whale in an armchair, enjoying a cigar */
    if (!plain) {
        const chair = new Pic(w, h), who = new Pic(w, h), S = 0x7a2f2e, T = 0x34171d;
        for (let y = 14; y < 66; y++) for (let x = 0; x < 100; x++) if (Walk.body[y * 100 + x] && !(y > 60 && x < 32)) who.set(x + 59, y + 15, T);
        chair.oval(84, 38, 56, 44, S).rect(84, 60, 56, 30, S).oval(78, 57, 17, 14, S).oval(129, 57, 17, 14, S).rect(78, 64, 17, 20, S).rect(129, 64, 17, 20, S);
        night.paste(chair, 0, 0);
        night.paste(who, 0, 0);
        chair.each(function (c, x, y) { if (y > 56 && (x < 95 || x > 128)) night.set(x, y, y < 60 || !chair.has(x, y - 2) ? 0x99443c : S); return c; });
        night.rect(131, 52, 5, 2, T).set(136, 52, CORAL[4]).set(136, 53, CORAL[2]).set(137, 52, CORAL[2]);
        /* a small table with a glass and a book */
        night.rect(20, 66, 28, 3, GLOW[0]).rect(32, 69, 4, 13, GLOW[0]).rect(24, 57, 6, 9, GLOW[4]).rect(24, 61, 6, 5, CORAL[2]).rect(36, 63, 9, 3, WINE[2]).rect(36, 63, 9, 1, BRASS[3]);
        /* a palm in a pot */
        const palm = [[-11, -4], [-9, -11], [-4, -15], [4, -15], [9, -11], [11, -4]];
        palm.forEach(function (a) { for (let t = 0; t <= 10; t++) { const k = t / 10, x = Math.round(66 + a[0] * k), y = Math.round(62 + a[1] * k * (1.5 - k * 0.5) + k * k * 5); night.rect(x, y, 2, 2, 0x3b3a1e); } });
        night.rect(65, 60, 3, 10, 0x3b3a1e).rect(60, 70, 13, 12, GLOW[0]).rect(60, 70, 13, 1, GLOW[2]);
    }
    /* curtains */
    [0, 1].forEach(function (side) {
        for (let y = 0; y < h; y++) {
            const wd = Math.round((plain ? 6 : 13) - Math.min(y, 40) / 40 * (plain ? 2 : 6) + (y > 44 ? Math.min(4, (y - 44) / 8) : 0));
            for (let i = 0; i < wd; i++) {
                const x = side ? w - 1 - i : i, fold = i % 4 === 3 ? 0 : i % 4 === 1 ? 2 : 1;
                night.set(x, y, WINE[1 + fold]); day.set(x, y, WINE[fold]);
            }
        }
    });
    /* by day: the sky in the glass, and boxes of cigars behind it */
    day.each(function (c, x, y) {
        const d = (x + y) % 61;
        return c === GLASS[0] ? (d > 20 && d < 36 ? GLASS[1] : d === 40 || d === 41 ? GLASS[1] : d === 20 ? GLASS[2] : c) : c;
    });
    lamps.forEach(function (l) { day.rect(l, 0, 1, 14 + drop, INK).poly([[l - 3, 14 + drop], [l + 3, 14 + drop], [l + 8, 20 + drop], [l - 8, 20 + drop]], WINE[1]).rect(l - 5, 21 + drop, 11, 1, GLOW[3]).rect(l - 2, 22 + drop, 5, 1, GLOW[4]); });
    const boxes = plain ? [[8, 10], [28, 9]] : [[20, 16], [38, 12], [62, 18], [84, 12], [102, 16], [120, 13]];
    boxes.forEach(function (b, i) {
        const high = i % 2 ? 6 : 8, y = h - high - 1;
        [day, night].forEach(function (q, n) {
            q.rect(b[0], y, b[1], high, n ? 0x4a1f22 : INK).rect(b[0] + 1, y + 1, b[1] - 2, high - 1, n ? GLOW[1] : WOOD[i % 3 === 1 ? 2 : 3]).rect(b[0] + 1, y + 1, b[1] - 2, 1, n ? GLOW[3] : WOOD[5]).rect(b[0] + Math.floor(b[1] / 2) - 1, y + 3, 3, 2, BRASS[n ? 4 : 3]);
        });
    });
    return { day: day, night: night };
}

/* ivy that climbs along a line of points [x, y, how wide] */
function ivy(p, lit, points, seed) {
    const r = chance(seed), leaves = new Pic(p.w, p.h), blobs = [];
    points.slice(1).forEach(function (b, n) {
        const a = points[n], long = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let t = 0; t < long; t += 7) {
            const k = t / long, wd = a[2] + (b[2] - a[2]) * k;
            blobs.push([a[0] + (b[0] - a[0]) * k + (r() - 0.5) * wd * 0.9, a[1] + (b[1] - a[1]) * k + (r() - 0.5) * 4, wd * (0.7 + r() * 0.5), wd * (0.6 + r() * 0.4)]);
        }
    });
    foliage(leaves, blobs.reverse(), seed, LEAF, { base: 2.6, rough: 0.6, snow: p.white });
    leaves.outline(LEAF[0]);
    p.paste(leaves, 0, 0);
    if (lit) leaves.each(function (c, x, y) { lit.set(x, y, Paint.CLEAR); return c; });
}

module.exports = {
    lounge: lounge, neighbour: neighbour, LOUNGE: LOUNGE,
    /* what houses are made of, for world-lounge.js */
    parts: { bricks: bricks, slates: slates, warm: warm, sash: sash, curtains: curtains, flowerBox: flowerBox, lantern: lantern, letters: letters, wide: wide, room: room, ivy: ivy }
};
