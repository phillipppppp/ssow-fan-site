/* ============================================================
   Whale World — tests for the lines in the town's own art. Nothing we
   draw has a black or near-black line round it: every line is a darker
   shade of its own colour, brown on wood, dark green on leaves, dark
   blue on blue.

       node tools/test-world-lines.js

   A new picture is checked by itself: it fails here as soon as it has
   near-black in it. What may stay dark is in MAY_BE_DARK, and nothing
   else is: windows, iron and black clothes, but never pure black.
   ============================================================ */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Paint = require('./world-paint.js');
const Make = require('./world-art.js');

let passed = 0, failed = 0;
function test(name, run) {
    try { run(); passed++; console.log('ok    ' + name); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e && e.message || e).split('\n').slice(0, 30).join('\n        ')); }
}

/* The short list: a picture, the near-black colours it may have, and what that is. Nothing else in the town is that dark. */
const IRON = 0x252835, GUEST = 0x34171d, PALM = 0x3b3a1e, BALL = 0x211f2c, BALL_LIT = 0x2a2838;
const iron = function (what) { return { [IRON]: what }; };
const MAY_BE_DARK = {
    lounge: { [GUEST]: 'a guest in a chair, dark against the lit window', [PALM]: 'the palm beside the chair' },
    hall: { [BALL]: 'the black 8-ball', [BALL_LIT]: 'the black 8-ball where the light falls on it' },
    arcade: iron('the iron fan on the roof, and the controls of the machines'), lamp: iron('the iron lamp'), gate: iron('the iron gate'),
    bench: iron('its iron legs'), benchBack: iron('its iron legs'), benchSide: iron('its iron legs'), benchSideB: iron('its iron legs'),
    crates: iron('iron nails'), box: iron('iron nails'), barrel: iron('iron hoops'), barrels: iron('iron hoops'), stall: iron('the iron buckets'),
    board: iron('the blackboard'), bollard: iron('an iron bollard'), boat: iron('the chimney and the tyres'), barrier: iron('its iron legs'), drain: iron('the iron drain')
};

const hex = function (c) { return '0x' + (c & 0xffffff).toString(16).padStart(6, '0'); };
const nearBlack = Paint.nearBlack;

/* what is wrong with a picture: { colour: how many spots } */
function wrong(pic, may) {
    const out = {};
    pic.px.forEach(function (c) { const k = c & 0xffffff; if (!Paint.isClear(c) && nearBlack(k) && !(may && may[k])) out[hex(k)] = (out[hex(k)] || 0) + 1; });
    return out;
}
const parts = function (t) {
    const all = {};
    ['base', 'lit', 'snow'].forEach(function (k) { if (t[k]) all[k] = t[k]; });
    (t.moves || []).forEach(function (m, i) { all['move ' + (i + 1)] = m; });
    return all;
};
if (!Make.ready()) { console.log('0 passed, 0 failed, all skipped (the decorations are not on this computer)'); process.exit(0); }

/* everything: what stands in the town, the ground, and what it wears for New Year */
const ALL = Object.assign({}, Make.things(), Make.partyThings()), GROUND = Make.ground();
Object.keys(GROUND).forEach(function (n) { assert(!ALL[n], n); ALL[n] = { base: GROUND[n] }; });

test('near-black is what looks black, not a dark shade of a colour', function () {
    [0x000000, Paint.INK, 0x171925, 0x17302f, 0x33201f].forEach(function (c) { assert(nearBlack(c), hex(c)); });
    [0x4c302a, 0x22463a, 0x2e344f, 0x5a1c30, 0x564d59, 0x5e3518].forEach(function (c) { assert(!nearBlack(c), hex(c)); });
});

test('nothing in the town has near-black lines: by day, at night, in the snow, on the ground and at New Year', function () {
    const bad = [];
    Object.keys(ALL).forEach(function (name) {
        const all = parts(ALL[name]);
        Object.keys(all).forEach(function (part) { const w = wrong(all[part], MAY_BE_DARK[name]), k = Object.keys(w); if (k.length) bad.push(name + ' ' + part + ': ' + k.map(function (c) { return c + ' (' + w[c] + ' spots)'; }).join(', ')); });
    });
    assert(!bad.length, bad.join('\n'));
});

test('the list of what may be dark is short, needed, and has no black in it', function () {
    assert(new Set(Object.values(MAY_BE_DARK).map(function (m) { return Object.keys(m); }).flat()).size <= 5, 'a short list of colours');
    Object.keys(MAY_BE_DARK).forEach(function (name) {
        assert(ALL[name], name + ' is not in the town');
        Object.keys(MAY_BE_DARK[name]).forEach(function (c) {
            assert(Paint.bright(+c) > 28 && +c !== Paint.INK, name + ': ' + hex(+c) + ' is too black for the list');
            assert(Object.values(parts(ALL[name])).some(function (p) { return p.px.some(function (x) { return !Paint.isClear(x) && (x & 0xffffff) === +c; }); }), name + ' has no ' + hex(+c) + ' any more: take it off the list');
        });
    });
});

test('no black outside the pictures either: the hands of the clock and the letters of New Year', function () {
    ['draw.js', 'letters.js'].forEach(function (file) {
        fs.readFileSync(path.join(__dirname, '..', 'world', file), 'utf8').split('\n').forEach(function (line, n) {
            (line.replace(/EMPTY = '#\w+'/, '').match(/#[0-9a-f]{6}\b/gi) || []).forEach(function (c) { assert(!nearBlack(parseInt(c.slice(1), 16)), file + ' line ' + (n + 1) + ': ' + c); });
        });
    });
});

test('a new picture with a near-black line is found', function () {
    const p = new Paint.Pic(9, 9).rect(2, 2, 5, 5, Paint.RAMPS.wood[3]).outline();
    assert.deepStrictEqual(wrong(p), { '0x211823': 20 });
    assert.deepStrictEqual(wrong(Paint.ownLines(p)), {});
});

/* how much of the crown's edge has snow right outside it, from the left side over the top to the right side */
test('snow lies on a tree in heaps, not as a white line round it', function () {
    ['tree', 'pine', 'bush', 'topiary', 'bedA', 'bedB'].forEach(function (name) {
        const t = ALL[name], half = Math.round(t.base.h * 0.4);
        let edge = 0, white = 0, longest = 0;
        for (let y = 1; y < half; y++) for (let x = 1; x < t.base.w - 1; x++) {
            if (!t.base.has(x, y) || t.base.has(x, y - 1) && t.base.has(x - 1, y) && t.base.has(x + 1, y)) continue;
            edge++;
            if (t.snow.has(x, y) || t.snow.has(x, y - 1)) white++;
        }
        for (let x = 0, run = 0; x < t.base.w; x++) { let y = 0; while (y < half && !t.base.has(x, y)) y++; run = y < half && y > 0 && t.snow.has(x, y - 1) ? run + 1 : 0; longest = Math.max(longest, run); }
        assert((name !== 'tree' || white / edge > 0.1) && white / edge < 0.5, name + ': ' + Math.round(100 * white / edge) + ' % of its edge is white');
        assert(longest < t.base.w / 4, name + ': a white line of ' + longest + ' spots');
    });
});

test('on a net and a trap snow lies on top, and does not run down the steep sides as a white line', function () {
    ['net', 'lobsterPot'].forEach(function (name) {
        const t = ALL[name], top = []; let steep = 0, white = 0, onTop = 0;
        for (let x = 0; x < t.base.w; x++) { let y = 0; while (y < t.base.h && !t.base.has(x, y)) y++; top.push(y); }
        for (let x = 4; x < t.base.w - 4; x++) {
            if (top[x - 4] >= t.base.h || top[x + 4] >= t.base.h) continue;
            const snow = t.snow.has(x, top[x] - 1);
            if (Math.abs(top[x + 4] - top[x - 4]) > 6) { steep++; white += snow ? 1 : 0; } else onTop += snow ? 1 : 0;
        }
        assert(steep > 4 && white === 0, name + ': ' + white + ' of ' + steep + ' steep spots are white');
        assert(onTop >= 12, name + ': only ' + onTop + ' spots of snow on top');
    });
});

console.log(passed + ' passed, ' + failed + ' failed');
process.exitCode = failed ? 1 : 0;
