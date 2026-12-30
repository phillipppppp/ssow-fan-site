/* ============================================================
   Whale World — tests for the paint box (tools/world-paint.js):
   the small tools that the town's own art is drawn with.

       node tools/test-world-paint.js
   ============================================================ */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const P = require('./world-pictures.js');
const Paint = require('./world-paint.js');

let passed = 0, failed = 0;
function test(name, run) {
    try { run(); passed++; console.log('ok    ' + name); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e && e.message || e).split('\n').slice(0, 6).join('\n        ')); }
}

/* a picture as rows of characters: '.' is clear, the rest as given */
function rows(pic, names) {
    const out = [];
    for (let y = 0; y < pic.h; y++) {
        let row = '';
        for (let x = 0; x < pic.w; x++) { const c = pic.get(x, y); row += Paint.isClear(c) ? '.' : names[c] || '?'; }
        out.push(row);
    }
    return out;
}
test('a line in its own colour: brown on wood, dark green on leaves, lighter where the light comes from', function () {
    const W = Paint.RAMPS.wood, L = Paint.RAMPS.leaf, p = new Paint.Pic(20, 8).rect(2, 2, 6, 4, W[4]).rect(12, 2, 6, 4, L[4]).outline(), before = p.copy(), own = Paint.ownLines(p);
    [[W, 0], [L, 10]].forEach(function (t) {                         /* the middle of each side: left, top, right, below */
        assert.deepStrictEqual([own.get(1 + t[1], 3), own.get(4 + t[1], 1), own.get(8 + t[1], 4), own.get(5 + t[1], 6)], [t[0][2], t[0][2], t[0][1], t[0][1]]);
    });
    assert.deepStrictEqual([...p.px], [...before.px], 'the picture itself stays');
});

test('own lines only change the lines, and leave what is clear or see-through alone', function () {
    const p = new Paint.Pic(12, 6).rect(1, 1, 8, 4, Paint.RAMPS.brick[3]).outline(), soft = Paint.faded(0x4d7e46, 90);
    p.set(11, 5, soft);
    const own = Paint.ownLines(p);
    p.px.forEach(function (c, i) { if (c === Paint.INK) assert(Paint.known(own.px[i]) && !Paint.nearBlack(own.px[i])); else assert.strictEqual(own.px[i], c); });
});

const RED = 0xff0000, BLUE = 0x0000ff, INK = 0x101010, WHITE = 0xffffff;
const NAMES = { [RED]: 'r', [BLUE]: 'b', [INK]: '#', [WHITE]: 'w' };

test('a new picture is clear, and drawing outside it does no harm', function () {
    const p = new Paint.Pic(3, 2);
    p.set(-1, 0, RED).set(3, 0, RED).set(0, 2, RED).rect(2, 1, 5, 5, BLUE);
    assert.deepStrictEqual(rows(p, NAMES), ['...', '..b']);
    assert(Paint.isClear(p.get(-1, 0)) && Paint.isClear(p.get(0, 9)));
});

test('a stamp is drawn from rows of characters', function () {
    const p = new Paint.Pic(4, 3).stamp(1, 0, ['r b', ' r '], { r: RED, b: BLUE });
    assert.deepStrictEqual(rows(p, NAMES), ['.r.b', '..r.', '....']);
});

test('a stamp with an unknown character is refused', function () {
    assert.throws(function () { new Paint.Pic(4, 3).stamp(0, 0, ['x'], { r: RED }); }, /unknown/);
});

test('pasting keeps what is under the clear spots, and can mirror', function () {
    const small = new Paint.Pic(3, 1).stamp(0, 0, ['r b'], { r: RED, b: BLUE });
    const p = new Paint.Pic(3, 2, WHITE).paste(small, 0, 0).paste(small, 0, 1, true);
    assert.deepStrictEqual(rows(p, NAMES), ['rwb', 'bwr']);
});

test('the outline goes round the outside of a shape, corners not filled', function () {
    const p = new Paint.Pic(5, 5).rect(2, 2, 1, 1, RED).outline(INK);
    assert.deepStrictEqual(rows(p, NAMES), ['.....', '..#..', '.#r#.', '..#..', '.....']);
});

test('a polygon is filled without holes, and mirrored points give a mirrored shape', function () {
    const a = new Paint.Pic(21, 12).poly([[10, 0], [20, 11], [0, 11]], RED);
    const r = rows(a, NAMES);
    r.forEach(function (row, y) {
        assert(/^\.*r+\.*$/.test(row), 'row ' + y + ' has a hole: ' + row);
        assert.strictEqual(row, row.split('').reverse().join(''), 'row ' + y + ' is not symmetric: ' + row);
    });
    assert.strictEqual(r[11], 'r'.repeat(21));
});

test('an ellipse is symmetric both ways and as wide and high as asked', function () {
    const p = new Paint.Pic(20, 12).oval(3, 2, 14, 8, RED), r = rows(p, NAMES);
    assert.deepStrictEqual(r, r.slice().reverse());
    r.forEach(function (row) { assert.strictEqual(row, row.split('').reverse().join('')); });
    assert.strictEqual(r[2].includes('r') && r[9].includes('r') && !r[1].includes('r'), true);
    assert.strictEqual(r[5], '...' + 'r'.repeat(14) + '...');
});

test('every colour of a ramp gets darker and lighter in steps, and stops at the ends', function () {
    Object.keys(Paint.RAMPS).forEach(function (name) {
        const ramp = Paint.RAMPS[name];
        for (let i = 1; i < ramp.length; i++) assert(Paint.bright(ramp[i]) > Paint.bright(ramp[i - 1]), name + ' ' + i + ' is not lighter than the one before');
        assert.strictEqual(Paint.shift(ramp[1], 1), ramp[2], name);
        assert.strictEqual(Paint.shift(ramp[1], -1), ramp[0], name);
        assert.strictEqual(Paint.shift(ramp[0], -3), ramp[0], name);
        assert.strictEqual(Paint.shift(ramp[ramp.length - 1], 2), ramp[ramp.length - 1], name);
    });
});

test('no colour is in two ramps: the steps would not know which way to go', function () {
    const seen = new Map();
    Object.keys(Paint.RAMPS).forEach(function (name) {
        Paint.RAMPS[name].forEach(function (c) { assert(!seen.has(c), '0x' + c.toString(16) + ' is in ' + seen.get(c) + ' and ' + name); seen.set(c, name); });
    });
});

test('a colour outside the ramps cannot be shaded', function () {
    assert.throws(function () { Paint.shift(0x123456, 1); }, /ramp/);
});

test('chance is the same every time', function () {
    const a = Paint.chance(7), b = Paint.chance(7), c = Paint.chance(8);
    const list = function (r) { return Array.from({ length: 6 }, r); };
    const one = list(a);
    assert.deepStrictEqual(one, list(b));
    assert.notDeepStrictEqual(one, list(c));
    one.forEach(function (v) { assert(v >= 0 && v < 1); });
});

test('snow lies on top of a shape, never in the air and never below it', function () {
    const p = new Paint.Pic(12, 12).rect(2, 6, 8, 5, RED), snow = Paint.snowOn(p, { deep: 3, seed: 1 });
    let n = 0;
    for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
        if (Paint.isClear(snow.get(x, y))) continue;
        n++;
        assert(x >= 1 && x <= 10, 'snow beside the shape at ' + x + ',' + y);
        assert(y >= 2 && y <= 9, 'snow too high or too low at ' + x + ',' + y);
        if (y < 6) assert(!Paint.isClear(snow.get(x, y + 1)) || !Paint.isClear(p.get(x, y + 1)), 'snow in the air at ' + x + ',' + y);
    }
    assert(n > 12, 'hardly any snow: ' + n);
});

test('snow lies on both sides of a roof, not only on the right', function () {
    const roof = new Paint.Pic(41, 24).poly([[20, 6], [39, 22], [1, 22]], RED), snow = Paint.snowOn(roof, { deep: 3, seed: 2 });
    const count = function (from, to) { let n = 0; for (let y = 0; y < 24; y++) for (let x = from; x < to; x++) if (snow.has(x, y)) n++; return n; };
    assert(count(0, 18) > 20 && count(23, 41) > 20, 'left ' + count(0, 18) + ', right ' + count(23, 41));
});

/* the first and the last row with snow in a column */
function column(snow, x) { let a = 0, b = snow.h - 1; while (a < snow.h && !snow.has(x, a)) a++; while (b >= 0 && !snow.has(x, b)) b--; return [a, b]; }

test('snow on a flat top that we look down on: its back edge is higher, its front shows how thick it is', function () {
    const top = new Paint.Pic(40, 30).rect(5, 10, 30, 12, RED), snow = Paint.blanket(top, { deep: 3, seed: 4 });
    for (let x = 9; x < 31; x++) {
        const at = column(snow, x);
        assert.strictEqual(at[0], 7, 'the back edge at ' + x);
        assert(at[1] >= 20 && at[1] <= 23, 'the front edge at ' + x + ' is in row ' + at[1]);
        for (let y = at[0]; y <= at[1]; y++) assert(snow.has(x, y), 'a hole at ' + x + ',' + y);
        assert(Paint.bright(snow.get(x, at[1])) < Paint.bright(snow.get(x, 12)) - 20, 'the front is not darker than the top at ' + x);
    }
    for (let y = 0; y < 30; y++) for (const x of [4, 35]) assert(!snow.has(x, y), 'snow beside the top at ' + x + ',' + y);
});

test('snow on a flat top has round corners, unless it goes on at the sides', function () {
    const top = new Paint.Pic(96, 30).rect(0, 10, 96, 12, RED), round = Paint.blanket(new Paint.Pic(60, 30).rect(5, 10, 50, 12, RED), { deep: 4, seed: 4 }), open = Paint.blanket(top, { deep: 4, seed: 4, open: true, every: 96 });
    assert(column(round, 5)[0] > column(round, 20)[0] && column(round, 54)[0] > column(round, 20)[0], 'corners at the back');
    [0, 40, 95].forEach(function (x) { assert.strictEqual(column(open, x)[0], 6, 'at ' + x); });
    /* laid next to itself it fits */
    const two = Paint.blanket(new Paint.Pic(192, 30).rect(0, 10, 192, 12, RED), { deep: 4, seed: 4, open: true, every: 96 });
    for (let y = 0; y < 30; y++) for (let x = 0; x < 96; x++) assert.strictEqual(two.get(x, y), two.get(x + 96, y), x + ',' + y);
});

test('smooth noise: from 0 to 1, the same every time, and without jumps', function () {
    let low = 1, high = 0;
    for (let x = 0; x < 300; x++) {
        const v = Paint.cloud(x, 40, 12, 3), w = Paint.cloud(x + 1, 40, 12, 3);
        low = Math.min(low, v); high = Math.max(high, v);
        assert(Math.abs(v - w) < 0.2, 'a jump at ' + x);
        assert.strictEqual(v, Paint.cloud(x, 40, 12, 3));
    }
    assert(low >= 0 && high <= 1 && high - low > 0.5);
});

test('smooth noise can be repeated: the right side fits the left side again', function () {
    for (let y = 0; y < 64; y += 5) assert.strictEqual(Paint.cloud(3, y, 16, 9, 128), Paint.cloud(131, y + 128, 16, 9, 128));
});

test('packing: nothing overlaps, nothing is lost, every picture can be found again', function () {
    const r = Paint.chance(3), pics = {};
    for (let i = 0; i < 40; i++) {
        const w = 1 + Math.floor(r() * 30), h = 1 + Math.floor(r() * 30);
        pics['p' + i] = new Paint.Pic(w + 4, h + 4).rect(2, 2, w, h, 0x010101 * (i + 20));
    }
    const all = Paint.pack(pics, 128);
    assert.strictEqual(all.pic.w, 128);
    Object.keys(pics).forEach(function (name) {
        const at = all.where[name], src = pics[name];
        assert.deepStrictEqual(at.slice(4), [2, 2], 'the clear border is cut off, and its size is remembered');
        for (let y = 0; y < at[3]; y++) for (let x = 0; x < at[2]; x++) assert.strictEqual(all.pic.get(at[0] + x, at[1] + y), src.get(at[4] + x, at[5] + y), name);
    });
});

test('packing: pictures do not touch, so nothing of a neighbour can show', function () {
    const pics = { a: new Paint.Pic(5, 5, RED), b: new Paint.Pic(5, 5, BLUE), c: new Paint.Pic(5, 5, INK) };
    const where = Paint.pack(pics, 32).where, names = Object.keys(where);
    names.forEach(function (n, i) {
        names.slice(i + 1).forEach(function (m) {
            const a = where[n], b = where[m];
            assert(a[0] + a[2] < b[0] || b[0] + b[2] < a[0] || a[1] + a[3] < b[1] || b[1] + b[3] < a[1], n + ' touches ' + m);
        });
    });
});

test('the file: small, and exactly the same colours when it is read back', function () {
    const p = new Paint.Pic(9, 7), r = Paint.chance(5), colours = [RED, BLUE, INK, WHITE, 0x336699];
    for (let y = 0; y < 7; y++) for (let x = 0; x < 9; x++) if (r() < 0.7) p.set(x, y, colours[Math.floor(r() * 5)]);
    p.set(0, 0, Paint.faded(BLUE, 90));
    const back = Paint.fromPng(Paint.toPng(p));
    assert.strictEqual(back.w, 9);
    assert.strictEqual(back.h, 7);
    for (let i = 0; i < p.px.length; i++) assert(p.px[i] === back.px[i] || (Paint.isClear(p.px[i]) && Paint.isClear(back.px[i])), 'spot ' + i);
});

test('a moving file is read as one picture per moment', function () {
    const file = path.join(P.DIR, 'decorations', 'christmas-decor-for-silo.png');
    if (!fs.existsSync(file)) return console.log('        (skipped: the decorations are not on this computer)');
    const list = Paint.framesOf(fs.readFileSync(file)), first = Paint.fromPng(fs.readFileSync(file));
    assert.strictEqual(list.length, 6);
    list.forEach(function (f) { assert.strictEqual(f.ms, 150); assert.strictEqual(f.pic.w, 86); });
    assert.deepStrictEqual(Array.from(list[0].pic.px), Array.from(first.px));
    assert.notDeepStrictEqual(Array.from(list[1].pic.px), Array.from(first.px));
    assert.strictEqual(Paint.framesOf(Paint.toPng(new Paint.Pic(3, 3, RED))).length, 1);
});

test('snow gets a soft line where it ends in the air, not where it lies on something', function () {
    const p = new Paint.Pic(12, 12).rect(2, 6, 8, 5, RED), snow = new Paint.Pic(12, 12).rect(3, 3, 5, 4, WHITE), done = Paint.rimmed(snow, p, BLUE);
    assert.strictEqual(done.get(5, 2), BLUE, 'above the snow');
    assert.strictEqual(done.get(2, 4), BLUE, 'beside the snow');
    assert(Paint.isClear(done.get(5, 7)), 'the thing itself stays free');
    assert.strictEqual(done.get(5, 5), WHITE);
});

test('the file: a picture with too many colours is refused', function () {
    const p = new Paint.Pic(20, 20);
    for (let i = 0; i < 400; i++) p.px[i] = i * 77;
    assert.throws(function () { Paint.toPng(p); }, /colours/);
});

test('the file: readable by the reader of the other tests too', function () {
    const p = new Paint.Pic(4, 4, RED), png = P.readPng(Paint.toPng(p));
    assert.strictEqual(png.w, 4);
    assert(png.rgb.every(function (c) { return c === RED; }));
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
