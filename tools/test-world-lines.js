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
const Paint = require('./world-paint.js');
const Make = require('./world-art.js');

let passed = 0, failed = 0;
function test(name, run) {
    try { run(); passed++; console.log('ok    ' + name); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e && e.message || e).split('\n').slice(0, 30).join('\n        ')); }
}

/* The short list: a picture, the near-black colour it may have, and what that is. */
const IRON = 0x252835, GUEST = 0x34171d, PALM = 0x3b3a1e;
const MAY_BE_DARK = {
    lounge: { [GUEST]: 'a guest in a chair, dark against the lit window', [PALM]: 'the palm beside the chair' },
    lamp: { [IRON]: 'iron' }
};

/* Still with the old lines. A picture goes off this list when it is done, and nothing new comes on it. */
const NOT_YET = [
    'neighbour', 'teacup', 'lights', 'bench', 'crates', 'box', 'barrel', 'barrels', 'board', 'topiary', 'potA', 'potB',
    'potC', 'wall', 'post', 'gate', 'bush', 'pine', 'bollard', 'lifebuoy', 'lobsterPot', 'net', 'rope', 'boat',
    'gull', 'gullLook', 'gullUp', 'gullDown', 'dove', 'dovePeck', 'doveUp', 'doveDown', 'fountain', 'hall', 'arcade', 'stepsGreen',
    'benchBack', 'benchSide', 'benchSideB', 'signGate', 'barrier', 'signpost', 'notice', 'stall', 'bedA', 'bedB', 'ropes', 'bridge',
    'rowboat'
];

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
const ALL = Make.things();

test('near-black is what looks black, not a dark shade of a colour', function () {
    [0x000000, Paint.INK, 0x171925, 0x17302f, 0x33201f].forEach(function (c) { assert(nearBlack(c), hex(c)); });
    [0x4c302a, 0x22463a, 0x2e344f, 0x5a1c30, 0x564d59, 0x5e3518].forEach(function (c) { assert(!nearBlack(c), hex(c)); });
});

test('nothing in the town has near-black lines', function () {
    const bad = [];
    Object.keys(ALL).filter(function (n) { return !NOT_YET.includes(n); }).forEach(function (name) {
        const all = parts(ALL[name]);
        Object.keys(all).forEach(function (part) { const w = wrong(all[part], MAY_BE_DARK[name]), k = Object.keys(w); if (k.length) bad.push(name + ' ' + part + ': ' + k.map(function (c) { return c + ' (' + w[c] + ' spots)'; }).join(', ')); });
    });
    assert(!bad.length, bad.join('\n'));
});

test('the list of what may be dark is short, needed, and has no black in it', function () {
    assert(Object.keys(MAY_BE_DARK).length <= 12, 'a short list');
    Object.keys(MAY_BE_DARK).forEach(function (name) {
        assert(ALL[name], name + ' is not in the town');
        Object.keys(MAY_BE_DARK[name]).forEach(function (c) {
            assert(Paint.bright(+c) > 30 && +c !== Paint.INK, name + ': ' + hex(+c) + ' is too black for the list');
            assert(Object.values(parts(ALL[name])).some(function (p) { return p.px.some(function (x) { return !Paint.isClear(x) && (x & 0xffffff) === +c; }); }), name + ' has no ' + hex(+c) + ' any more: take it off the list');
        });
    });
});

test('what still has the old lines is on the list only as long as it has them', function () {
    NOT_YET.forEach(function (name) {
        assert(ALL[name], name + ' is not in the town');
        assert(Object.values(parts(ALL[name])).some(function (p) { return Object.keys(wrong(p)).length; }), name + ' is done: take it off the list');
    });
});

test('a new picture with a near-black line is found', function () {
    const p = new Paint.Pic(9, 9).rect(2, 2, 5, 5, Paint.RAMPS.wood[3]).outline();
    assert.deepStrictEqual(wrong(p), { '0x211823': 20 });
    assert.deepStrictEqual(wrong(Paint.ownLines(p)), {});
});

/* how much of the crown's edge has snow right outside it, from the left side over the top to the right side */
test('snow lies on a tree in heaps, not as a white line round it', function () {
    ['tree'].forEach(function (name) {
        const t = ALL[name], half = Math.round(t.base.h * 0.4);
        let edge = 0, white = 0, longest = 0;
        for (let y = 1; y < half; y++) for (let x = 1; x < t.base.w - 1; x++) {
            if (!t.base.has(x, y) || t.base.has(x, y - 1) && t.base.has(x - 1, y) && t.base.has(x + 1, y)) continue;
            edge++;
            if (t.snow.has(x, y) || t.snow.has(x, y - 1)) white++;
        }
        for (let x = 0, run = 0; x < t.base.w; x++) { let y = 0; while (y < half && !t.base.has(x, y)) y++; run = y < half && y > 0 && t.snow.has(x, y - 1) ? run + 1 : 0; longest = Math.max(longest, run); }
        assert(white / edge > 0.1 && white / edge < 0.5, name + ': ' + Math.round(100 * white / edge) + ' % of its edge is white');
        assert(longest < t.base.w / 4, name + ': a white line of ' + longest + ' spots');
    });
});

console.log(passed + ' passed, ' + failed + ' failed');
process.exitCode = failed ? 1 : 0;
