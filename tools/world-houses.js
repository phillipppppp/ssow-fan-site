/* ============================================================
   Whale World — what the houses of the town are made of: bricks,
   slates, ledges, windows, lamps, letters, ivy, and the room behind the
   windows of the lounge.

   The houses themselves are in world-lounge.js and world-neighbour.js.
   ============================================================ */

'use strict';

const Paint = require('./world-paint.js');
const Walk = require('../world/whale-walk.js');

const Pic = Paint.Pic, INK = Paint.INK, chance = Paint.chance, foliage = Paint.foliage;
const { brick: BRICK, dark: DARK, wood: WOOD, wine: WINE, slate: SLATE, brass: BRASS, leaf: LEAF, stone: STONE,
    glass: GLASS, glow: GLOW, coral: CORAL, snow: SNOW } = Paint.RAMPS;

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

/* A shelf of stone: the top `deep` rows, and its front */
function ledge(p, x, y, w, deep, high) {
    p.rect(x - 1, y - 1, w + 2, deep + high + 2, INK).rect(x, y, w, deep, STONE[6]).rect(x, y, w, 1, STONE[5]).rect(x + w - 2, y, 2, deep, STONE[5]);
    p.rect(x, y + deep, w, high, STONE[4]).rect(x, y + deep + high - 1, w, 1, STONE[2]).rect(x + w - 1, y + deep, 1, high, STONE[3]);
}

/* a shadow on the house: everything inside these corners gets darker */
const DEEPER = new Map([[GLASS[0], SLATE[0]], [WINE[0], DARK[0]]]);
function shaded(p, corners, n) {
    const where = new Pic(p.w, p.h).poly(corners, 0);
    p.each(function (c, x, y) { return !where.has(x, y) ? c : DEEPER.has(c) ? DEEPER.get(c) : Paint.known(c) ? Paint.shift(c, -(n || 1)) : c; });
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
function flowerBox(p, lit, x, y, w, seed, flowers) {
    p.rect(x - 1, y + 3, w + 2, 9, INK).rect(x, y + 4, w, 7, WOOD[3]).rect(x, y + 4, w, 1, WOOD[5]).rect(x, y + 10, w, 1, WOOD[2]);
    for (let i = 6; i < w - 3; i += 10) p.rect(x + i, y + 5, 1, 5, WOOD[2]);
    const green = new Pic(p.w, p.h), n = Math.round(w / 9);
    const blobs = Array.from({ length: n }, function (_, i) { return [x + 3 + i * (w - 6) / (n - 1), y + 2 + (i % 2) * 2, 7, 5 + i % 2]; });
    foliage(green, blobs, seed, LEAF, { base: 3, rough: 0.5, snow: p.white });
    p.paste(green.outline(LEAF[0]), 0, 0);
    if (lit) green.each(function (c, a, b) { lit.set(a, b, Paint.CLEAR); return c; });
    const r = chance(seed);
    for (let i = 0; i < w; i += 5 + Math.floor(r() * 3)) {
        const a = x + i, b = y - 2 + Math.floor(r() * 7), k = r() < 0.5 ? 0 : 1;
        if (p.has(a, b)) p.stamp(a - 1, b - 1, ['.a.', 'aca', '.b.'], { a: flowers[3 + k], b: flowers[2], c: k ? BRASS[4] : flowers[4] });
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

/* icicles that hang from an edge */
function icicles(s, x, y, w, seed) {
    const r = chance(seed);
    for (let i = 3; i < w; i += 5 + Math.floor(r() * 13)) {
        const long = 3 + Math.floor(r() * 7);
        for (let j = 0; j < long; j++) { s.set(x + i, y + j, j > long - 3 ? SNOW[3] : SNOW[5]); if (j < long / 2) s.set(x + i + 1, y + j, SNOW[2]); }
    }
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

/* ivy that climbs along a line of points [x, y, how wide]; gives its leaves */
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
    return leaves;
}

const parts = { bricks: bricks, slates: slates, ledge: ledge, shaded: shaded, warm: warm, sash: sash, curtains: curtains, flowerBox: flowerBox, lantern: lantern, letters: letters, wide: wide, icicles: icicles, room: room, ivy: ivy };
module.exports = { parts: parts };
