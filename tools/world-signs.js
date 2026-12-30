/* ============================================================
   Whale World — colours, letters, bulbs and pool balls that the houses
   and signs of the town square share (for tools/world-art.js).
   ============================================================ */

'use strict';
const Paint = require('./world-paint.js'), Parts = require('./world-houses.js').parts;
const Pic = Paint.Pic, INK = Paint.INK, G = Paint.RAMPS.glass, B = Paint.RAMPS.brass;

const FELT = [0x183e39, 0x24574d, 0x35786a, 0x4f9a84, 0x6dbca5, 0x93d3bd, 0xbfe8d5];             /* the cloth of the pool table on the site */
const BOTTLE = [0x183c30, 0x1a3e33, 0x1f463a, 0x2b5b4a, 0x3d755d, 0x5a9477, 0x86b797];
const PLUM = [0x2b1842, 0x3a1f52, 0x53306d, 0x70458a, 0x9163a8, 0xb48bc4, 0xd9bce0];
const PINK = [0x7d2358, 0xb8377c, 0xe85a9c, 0xff8fbd, 0xffc9dd], CYAN = [0x1d5f78, 0x2f93ab, 0x55cdd6, 0x9deef0, 0xddfcf9];
const BLUE = [0x142a5c, 0x1e3f86, 0x2a59b0, 0x3d79d2, 0x5f9ce6, 0x91c0f3, 0xc5e1fb, 0xeaf6ff], WHITE = [0x56658c, 0x7f93b8, 0xa9bcd8, 0xcddcec, 0xe6eff7, 0xf8fcff, 0xffffff];

const MORE = {
    P: ['#########..', '##########.', '###....####', '###.....###', '###.....###', '###.....###', '###....####', '##########.', '#########..', '###........', '###........', '###........', '###........', '###........', '###........', '###........', '###........'],
    H: ['###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###########', '###########', '###########', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###'],
    W: ['###...###...###', '###...###...###', '###...###...###', '###...###...###', '###...###...###', '###...###...###', '.##...###...##.', '.###.#####.###.', '.###.##.##.###.', '.###.##.##.###.', '.###.##.##.###.', '..####...####..', '..####...####..', '..####...####..', '..####...####..', '...##.....##...', '...##.....##...'],
    D: ['#########..', '##########.', '###....###.', '###....####', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '###....####', '###....###.', '##########.', '#########..']
};
const sizeOf = function (s) { return s === ' ' ? 9 : MORE[s] ? MORE[s][0].length : Parts.wide(s, 0); };
function wide(text, gap) { return text.split('').reduce(function (w, s) { return w + sizeOf(s) + gap; }, -gap); }
function letters(text, gap, put) {
    let x = 0;
    text.split('').forEach(function (s) {
        if (MORE[s]) MORE[s].forEach(function (row, y) { for (let i = 0; i < row.length; i++) if (row[i] === '#') put(x + i, y); });
        else if (s !== ' ') Parts.letters(s, 0, function (i, y) { put(x + i, y); });
        x += sizeOf(s) + gap;
    });
}

/* letters of 5 x 7 for the signs in the street, and numbers */
const SIGN = {
    A: '01110100011000111111100011000110001', B: '11110100011000111110100011000111110', C: '01111100001000010000100001000001111', E: '11111100001000011110100001000011111', G: '01111100001000010011100011000101111', H: '10001100011000111111100011000110001',
    I: '11111001000010000100001000010011111', K: '10001100101010011000101001001010001', L: '10000100001000010000100001000011111', M: '10001110111010110101100011000110001', N: '10001110011010110011100011000110001', O: '01110100011000110001100011000101110',
    P: '11110100011000111110100001000010000', R: '11110100011000111110101001001010001', S: '01111100001000001110000010000111110', T: '11111001000010000100001000010000100', U: '10001100011000110001100011000101110', W: '10001100011000110101101011101110001', D: '11110100011000110001100011000111110', Y: '10001100010101000100001000010000100', F: '11111100001000011110100001000010000', V: '10001100011000110001100010101000100',
    '0': '01110100011000110001100011000101110', '1': '00100011000010000100001000010001110', '2': '01110100010000100110010001000011111', '4': '00010001100101010010111110001000010', '8': '01110100011000101110100011000101110', '6': '01110100001000011110100011000101110'
};
function small(p, text, x, y, c, scale) {
    const k = scale || 1;
    text.split('').forEach(function (s) { if (s === ' ') { x += 4 * k; return; } for (let i = 0; i < 35; i++) if (SIGN[s][i] === '1') p.rect(x + i % 5 * k, y + Math.floor(i / 5) * k, k, k, c); x += 6 * k; });
    return p;
}
function smallWide(text, scale) { return text.split('').reduce(function (w, s) { return w + (s === ' ' ? 4 : 6); }, -1) * (scale || 1); }

/* a pool ball; stripe: white with a band of its colour */
const BALLS = [[0x9a6a08, 0xd99a10, 0xf5c22a, 0xffe27a], [0x152f73, 0x1f4aa6, 0x2f68d0, 0x6f9bea], [0x7d1a1c, 0xb52a26, 0xdf4234, 0xf5836e], [0x3a2160, 0x54328a, 0x7449ac, 0xa47fd0], [0x9a4210, 0xcf6014, 0xf08226, 0xffb168], [0x0f4a2a, 0x17693a, 0x24904f, 0x5dbd80], [0x4a1020, 0x6c1a2c, 0x94293c, 0xc05c68], [0x211f2c, 0x2a2838, 0x37344a, 0x4d485c]];
function ball(p, cx, cy, r, n, stripe) {
    const R = BALLS[n], IV = [0xa9998c, 0xd8c8b2, 0xf5ebd6, 0xffffff], q = new Pic(p.w, p.h);
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const a = (x + 0.5 - cx) / r, b = (y + 0.5 - cy) / r, d = a * a + b * b;
        if (d > 1) continue;
        const l = -a * 0.55 - b * 0.65 + Math.sqrt(1 - d) * 0.55, t = l > 0.98 ? 3 : l > 0.35 ? 2 : l > -0.12 ? 1 : 0;
        q.set(x, y, (stripe && Math.abs(b + a * 0.25) > 0.5 ? IV : R)[t]);
    }
    p.paste(q.outline(), 0, 0);
    p.set(Math.round(cx - r * 0.45), Math.round(cy - r * 0.5), 0xffffff);
}

/* the lines of all these colours: see ownLines in world-paint.js */
Paint.family('felt', FELT, FELT[0], FELT[1]);
Paint.family('bottle', BOTTLE, BOTTLE[0], BOTTLE[2]);
Paint.family('plum', PLUM, PLUM[1], PLUM[2]);
Paint.family('pink', PINK, PINK[0]);
Paint.family('cyan', CYAN, CYAN[0]);
Paint.family('blue', BLUE, BLUE[0], BLUE[1]);
Paint.family('white', WHITE, WHITE[0]);
BALLS.forEach(function (b, n) { Paint.family('ball' + n, b, [0x6e4a06, 0x152f73, 0x6a1518, 0x3a2160, 0x7a320c, 0x0f4a2a, 0x4a1020, 0x211f2c][n]); });

/* glass by day, inside any shape */
function glassOf(shape) { return shape.each(function (c, x, y) { const d = (x + y) % 37; return d > 11 && d < 19 ? G[2] : d === 22 ? G[3] : G[1]; }); }

/* a bulb on a sign */
function bulb(p, x, y, on) { p.rect(x - 1, y - 1, 4, 4, INK).rect(x, y, 2, 2, on === false ? B[3] : Paint.RAMPS.glow[5]).set(x + 1, y + 1, on === false ? B[2] : Paint.RAMPS.glow[4]); }

/* what shines there at night looks the same as by day */
function shines(lit, p, x, y, w, h) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) lit.set(i, j, p.get(i, j)); }

module.exports = { FELT: FELT, BOTTLE: BOTTLE, PLUM: PLUM, PINK: PINK, CYAN: CYAN, BLUE: BLUE, WHITE: WHITE, wide: wide, letters: letters, small: small, smallWide: smallWide, ball: ball, BALLS: BALLS, glassOf: glassOf, bulb: bulb, shines: shines };
