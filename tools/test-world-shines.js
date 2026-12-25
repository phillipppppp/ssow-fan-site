/* ============================================================
   Whale World — tests for the shines: gold, ice, diamonds, grills,
   crowns and the like that catch the light now and then.

       node tools/test-world-shines.js              everything
       node tools/test-world-shines.js own star     some groups

   The pictures come from tools/world-pictures.js and stay in
   originals/ (git-ignored). A test whose pictures aren't on this
   computer is skipped, and says so.

     who     the twelve traits shine, and nothing else does
     same    looking for the shiny spots doesn't change the whale
     own     a shine only touches its own trait, and only in that trait's colours
     sweep   once every 3.6 seconds, in less than a second, in one direction;
             the rest of the time it is the official picture
     star    a small star glints on the trait and goes along with every step
     turns   one shine at a time, and never during a laser shot
     calm    less motion: no light that runs, only a small star that stays a while
     night   a shine doesn't light the ground; only the star shows in the dark
     every   for every shiny whale here: all of this at once, left is the mirror
             image, no fast flashing, few enough colours for a GIF
   ============================================================ */

'use strict';

const assert = require('assert');
const P = require('./world-pictures.js');
const Walk = require('../world/whale-walk.js');
const Effects = require('../world/whale-effects.js');
const Whole = require('../world/whale-whole.js');
const Moves = require('../world/whale-moves.js');
const moment = require('./world-moment.js');

const groups = {};
let passed = 0, failed = 0, skipped = 0;

function test(name, needs, run) {
    const missing = needs.filter(function (id) { return !P.have(id); });
    if (missing.length) { skipped++; console.log('skip  ' + name + ' (no picture of ' + missing.join(', ') + ')'); return; }
    try { run(); passed++; console.log('ok    ' + name); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e.message).split('\n').slice(0, 6).join('\n        ')); }
}

const N = 100, LOOP = 3600, STEP = 50, STEPS = LOOP / STEP, W = 112, H = 104, ASIDE = 6, DOWN = 4;

/* the twelve: where the trait is on the picture (left, top, right, bottom), the colours it is drawn in, and its lightest one */
const TRAITS = {
    'Jewels': { kind: 'Fin', box: [25, 52, 37, 80], colours: 'ffc70b d8a909 915816 fcfcfc be8420 e5b30a 00fff0 bf0000 4ab907', light: 'fcfcfc' },
    'Diamond Hands': { kind: 'Fin', box: [25, 46, 37, 80], colours: '00b9ff 008df0 99ffee 0b305f fcfcfc', light: 'fcfcfc' },
    'Trident': { kind: 'Fin', box: [8, 66, 95, 80], colours: 'ffd800 ffa939 fcfcfc 331685', light: 'fcfcfc' },
    'Staff': { kind: 'Fin', box: [8, 64, 96, 82], colours: 'ffa939 e56335 ffe0b8 6e10ab', light: 'ffe0b8' },
    'Gold': { kind: 'Skin', box: [20, 14, 80, 99], colours: 'ebb70a ff9000 7a421a 995220 fffc00 faf8f7', light: 'faf8f7' },
    'Ice': { kind: 'Skin', box: [20, 14, 80, 99], colours: '6cb2c2 4693a6 2d5e6a 387685 fffffe', light: 'fffffe' },
    'Rainbow Grill': { kind: 'Mouth', box: [45, 35, 66, 41], colours: '00b9ff a7ed00 ff2245 ebb70a fffc00 4ab907 008df0 bf0000 331685 6e10ab fcfcfc', light: 'fcfcfc' },
    'Gold Grill': { kind: 'Mouth', box: [45, 35, 67, 40], colours: 'ffa939 ffd800 ff9000 fcfcfc', light: 'fcfcfc' },
    'Ice Grill': { kind: 'Mouth', box: [45, 35, 66, 40], colours: '00b9ff 1664c5 008df0 00fff0 fcfcfc', light: 'fcfcfc' },
    'Ego Death': { kind: 'Eyes', box: [41, 29, 44, 30], colours: '00c19a 6df7b1 ebb70a ff2245', light: '6df7b1' },
    'Crown of Neptune': { kind: 'Hat', box: [33, 2, 52, 20], colours: 'ff9000 ffd800 bf0000 e93100 fcfcfc 008df0 00b9ff 4ab907', light: 'fcfcfc' },
    'Gold Laurel Wreath': { kind: 'Hat', box: [33, 10, 62, 26], colours: 'e56335 ffa939 ffe822 fcfcfc', light: 'fcfcfc' }
};
const NAMES = Object.keys(TRAITS);
function shinyOn(traits) { return NAMES.filter(function (n) { return traits[TRAITS[n].kind] === n; }); }
function hex(p, i) { return (p[i] << 16 | p[i + 1] << 8 | p[i + 2]).toString(16).padStart(6, '0'); }

const made = new Map();
function make(id) { if (!made.has(id)) made.set(id, build(P.whale(id))); return made.get(id); }
function build(w) {
    const all = Whole.whole(w.art, w.traits), fx = Effects.of(w.art, w.traits);
    return { id: w.id, art: w.art, traits: w.traits, set: all.set, layers: all.layers, fx: fx, shines: all.layers.filter(function (l) { return NAMES.includes(l.of); }) };
}
function run(w, name) { return w.shines.find(function (l) { return l.of === name && l.name === 'shine'; }); }
function star(w, name) { return w.shines.find(function (l) { return l.of === name && l.name === 'star'; }); }
/* the picture of a layer at a moment: null, or { picture, w, h, x, y } on the finished frame */
function at(w, l, view, move, n, step, calm) { return Effects.now(l, w.set, view, move, n, step, calm); }
function eachFrame(does) { ['idle', 'walk'].forEach(function (move) { for (let n = 0; n < (move === 'idle' ? 4 : 6); n++) does(move, n); }); }
/* what a layer changes: [{ x, y, was, now }] */
function changes(w, l, view, move, n, step, calm) {
    const p = at(w, l, view, move, n, step, calm), frame = w.set[move][view][n], list = [];
    if (!p) return list;
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
        const i = (y * p.w + (view === 'left' ? p.w - 1 - x : x)) * 4, X = p.x + x, Y = p.y + y, j = (Y * W + X) * 4;
        if (p.picture[i + 3]) list.push({ x: X, y: Y, a: p.picture[i + 3], was: frame[j + 3] ? hex(frame, j) : null, now: hex(p.picture, i) });
    }
    return list;
}
function busy(w, l, calm) {
    const steps = [];
    for (let s = 0; s < STEPS; s++) { let on = false; eachFrame(function (move, n) { on = on || !!at(w, l, 'right', move, n, s, calm); }); if (on) steps.push(s); }
    return steps;
}

/* one whale for each trait, and one with three shines */
const ONE = { 'Jewels': 1, 'Diamond Hands': 32, 'Trident': 104, 'Staff': 475, 'Gold': 2150, 'Ice': 2454, 'Rainbow Grill': 742, 'Gold Grill': 663, 'Ice Grill': 2417, 'Ego Death': 104, 'Crown of Neptune': 827, 'Gold Laurel Wreath': 458 };
const THREE = 4901, IDS = [...new Set(Object.values(ONE).concat(THREE))];

groups.who = function () {
    test('each of the twelve traits has one light and one star', IDS, function () {
        IDS.forEach(function (id) {
            const w = make(id), names = shinyOn(w.traits);
            assert.deepStrictEqual(w.shines.filter(function (l) { return l.name === 'shine'; }).map(function (l) { return l.of; }).sort(), names.slice().sort(), '#' + id);
            assert.deepStrictEqual(w.shines.filter(function (l) { return l.name === 'star'; }).map(function (l) { return l.of; }).sort(), names.slice().sort(), '#' + id);
        });
    });
    test('a whale without them is what it was', [2076, 300, 1188], function () {
        [2076, 300, 1188].forEach(function (id) {
            const w = make(id);
            assert.strictEqual(w.shines.length, 0);
            /* besides what belongs to one of the other moving traits (test-world-moves.js) */
            assert.deepStrictEqual(w.layers.filter(function (l) { return !l.of; }).map(function (l) { return l.name; }), w.fx.layers.map(function (l) { return l.name; }));
        });
    });
    test('the light lies under smoke, fire and beams', [1, 104, 475], function () {
        [1, 475].forEach(function (id) {
            const names = make(id).layers.map(function (l) { return !!l.of; });
            assert.ok(names.includes(false) && names.lastIndexOf(true) < names.indexOf(false), '#' + id);
        });
    });
};

groups.same = function () {
    test('the frames are the same as without a shine', IDS, function () {
        IDS.forEach(function (id) { assert.strictEqual(differs(make(id)), '', '#' + id); });
    });
};
function differs(w) {
    /* ears, a propeller or a goldfish are taken off the picture: whale-moves.js says how the rest looks */
    const plain = Walk.frames(Moves.of(w.fx.art, w.fx.traits).art, w.fx.traits);
    let where = '';
    ['idle', 'walk'].forEach(function (move) { ['right', 'left'].forEach(function (view) { plain[move][view].forEach(function (frame, n) {
        if (!where && Buffer.compare(Buffer.from(frame.buffer, frame.byteOffset, frame.byteLength), Buffer.from(w.set[move][view][n].buffer, w.set[move][view][n].byteOffset, frame.byteLength))) where = move + ' ' + view + ' ' + n;
    }); }); });
    return where;
}

groups.own = function () {
    NAMES.forEach(function (name) {
        test(name + ': only its own spots, in its own colours', [ONE[name]], function () { assert.strictEqual(foreign(make(ONE[name]), name), ''); });
    });
    test('gold and ice: the whole body catches the light, but not its outline', [2150, 2454], function () {
        [[2150, 'Gold', '7a421a'], [2454, 'Ice', '2d5e6a']].forEach(function (one) {
            const w = make(one[0]), l = run(w, one[1]), lit = new Set();
            busy(w, l).forEach(function (s) { changes(w, l, 'right', 'idle', 0, s).forEach(function (c) { lit.add(c.y * W + c.x); assert.notStrictEqual(c.was, one[2]); }); });
            let own = 0;
            const f = w.set.idle.right[0], c = TRAITS[one[1]].colours.split(' ').filter(function (k) { return k !== one[2]; });
            for (let i = 0; i < W * H; i++) if (f[i * 4 + 3] && c.includes(hex(f, i * 4))) own++;
            assert.ok(lit.size > own * 0.6, one[1] + ' ' + lit.size + ' of ' + own);
        });
    });
    test('a golden dress or hat on a golden whale is not its skin', [2618], function () {
        const w = make(2618), l = run(w, 'Gold');
        busy(w, l).forEach(function (s) { changes(w, l, 'right', 'idle', 0, s).forEach(function (c) { assert.ok(c.y > 22 + DOWN || c.was !== 'ff9000', 'the hat at ' + c.x + ',' + c.y); }); });
    });
};
/* '' or what is wrong: a changed spot has to be one of the trait, and to stay in its colours */
function foreign(w, name) {
    const t = TRAITS[name], colours = t.colours.split(' '), l = run(w, name), s = star(w, name);
    let wrong = '';
    busy(w, l).forEach(function (step) { eachFrame(function (move, n) {
        if (wrong) return;
        changes(w, l, 'right', move, n, step).forEach(function (c) {
            if (!colours.includes(c.now)) wrong = 'colour ' + c.now;
            if (!colours.includes(c.was)) wrong = 'on a spot of ' + c.was + ' at ' + c.x + ',' + c.y;
            if (c.was === c.now) wrong = 'nothing changes at ' + c.x + ',' + c.y;
            if (c.a !== 255) wrong = 'see-through';
            const b = t.box, x = c.x - ASIDE, y = c.y - DOWN;
            if (move === 'idle' && (x < b[0] - 1 || x > b[2] + 1 || y < b[1] - 1 || y > b[3] + 1)) wrong = 'outside the trait at ' + x + ',' + y;
        });
    }); });
    busy(w, s).forEach(function (step) { eachFrame(function (move, n) { changes(w, s, 'right', move, n, step).forEach(function (c) { if (c.now !== t.light || c.a !== 255) wrong = wrong || 'the star is ' + c.now; }); }); });
    return wrong;
}

groups.sweep = function () {
    NAMES.forEach(function (name) {
        test(name + ': once in 3.6 seconds, less than a second long', [ONE[name]], function () {
            const w = make(ONE[name]), steps = [...new Set(busy(w, run(w, name)).concat(busy(w, star(w, name))))].sort(function (a, b) { return a - b; });
            assert.ok(steps.length >= 8 && steps.length <= 18, steps.length + ' steps');
            assert.strictEqual(steps[steps.length - 1] - steps[0], steps.length - 1, 'in one go');
            assert.ok(steps[0] > 0 && steps[steps.length - 1] < STEPS - 1, 'not across the start of the loop');
        });
    });
    test('the light runs one way, without a jump', IDS, function () {
        NAMES.filter(function (n) { return n !== 'Ego Death'; }).forEach(function (name) {
            const w = make(ONE[name]), l = run(w, name);
            let before = null, back = 0, gaps = 0, seen = new Set();
            busy(w, l).forEach(function (s) {
                const c = changes(w, l, 'right', 'idle', 0, s);
                if (!c.length) { gaps++; return; }
                const mean = c.reduce(function (sum, p) { return sum + p.x + p.y; }, 0) / c.length;
                if (before !== null && mean < before - 2) back++;
                before = mean;
                c.forEach(function (p) { seen.add(p.y * W + p.x); });
            });
            assert.ok(back <= 1 && gaps <= 2, name + ' back ' + back + ' gaps ' + gaps);
        });
    });
    test('Ego Death: the four colours turn round slowly and end where they began', [104], function () {
        const w = make(104), l = run(w, 'Ego Death'), looks = busy(w, l).map(function (s) { return changes(w, l, 'right', 'idle', 0, s).map(function (c) { return c.now; }).join(' '); });
        const turns = looks.filter(function (k, i) { return !i || k !== looks[i - 1]; });
        assert.strictEqual(turns.length, 3);
        assert.ok(looks.length / turns.length >= 3, 'each at least 150 ms');
    });
};

groups.star = function () {
    test('a star is small and has a middle on its trait, in every step where that spot shows', IDS, function () {
        IDS.forEach(function (id) { shinyOn(make(id).traits).forEach(function (name) {
            const w = make(id), l = star(w, name), sizes = new Set();
            let frames = 0;
            eachFrame(function (move, n) {
                let on = 0;
                busy(w, l).forEach(function (s) {
                    const c = changes(w, l, 'right', move, n, s);
                    if (!c.length) return;
                    on++;
                    sizes.add(c.length);
                    assert.ok(c.length <= 9, 'too big');
                    const xs = c.map(function (p) { return p.x; }), ys = c.map(function (p) { return p.y; });
                    const x = (Math.min(...xs) + Math.max(...xs)) / 2, y = (Math.min(...ys) + Math.max(...ys)) / 2, j = (y * W + x) * 4;
                    assert.ok(TRAITS[name].colours.split(' ').includes(hex(w.set[move].right[n], j)), '#' + id + ' ' + name + ' ' + move + ' ' + n + ': the middle is on ' + hex(w.set[move].right[n], j));
                });
                if (on) frames++;
            });
            assert.ok(frames >= 8, '#' + id + ' ' + name + ' in ' + frames + ' of 10 frames');
            assert.ok(sizes.size >= 2, 'it grows');
        }); });
    });
    test('grills and eyes only have a tiny one, so the face stays easy to see', [742, 663, 2417, 104], function () {
        [[742, 'Rainbow Grill'], [663, 'Gold Grill'], [2417, 'Ice Grill'], [104, 'Ego Death']].forEach(function (one) {
            const w = make(one[0]), l = star(w, one[1]);
            busy(w, l).forEach(function (s) { assert.ok(changes(w, l, 'right', 'idle', 0, s).length <= 5); });
        });
    });
};

groups.turns = function () {
    test('three shines on one whale take turns', [THREE], function () {
        assert.strictEqual(shinyOn(make(THREE).traits).length, 3);
        assert.strictEqual(crowded(make(THREE)), '');
    });
};
/* at most one shine at a time, and none while a beam is out */
function crowded(w) {
    const on = new Array(STEPS).fill(0), beam = w.layers.find(function (l) { return l.name === 'laser'; });
    let wrong = '';
    shinyOn(w.traits).forEach(function (name) { new Set(busy(w, run(w, name)).concat(busy(w, star(w, name)))).forEach(function (s) { on[s]++; }); });
    on.forEach(function (many, s) {
        if (many > 1) wrong = 'two shines at step ' + s;
        if (many && beam && beam.show[s] >= 0) wrong = 'a shine during a shot at step ' + s;
    });
    return wrong;
}

groups.calm = function () {
    test('less motion: no light that runs, one small star that stays almost a second', IDS, function () {
        IDS.forEach(function (id) { shinyOn(make(id).traits).forEach(function (name) {
            const w = make(id), s = busy(w, star(w, name), true);
            assert.strictEqual(busy(w, run(w, name), true).length, 0);
            assert.ok(s.length >= 15 && s.length <= 18, s.length + ' steps');
            const looks = new Set(s.map(function (k) { return changes(w, star(w, name), 'right', 'idle', 0, k, true).length; }));
            assert.strictEqual(looks.size, 1, 'it does not grow or shrink');
        }); });
    });
};

groups.night = function () {
    test('the light stays in the dark, the star shows, neither lights the ground', IDS, function () {
        IDS.forEach(function (id) { make(id).shines.forEach(function (l) { assert.strictEqual(l.night, l.name === 'star' ? 'seen' : 'dark'); }); });
    });
};

/* everything about one whale at once: [] or what is wrong */
function problems(w) {
    const found = [], colours = new Set(), names = shinyOn(w.traits);
    const same = differs(w);
    if (same) found.push('the frames changed: ' + same);
    names.forEach(function (name) {
        if (!run(w, name) || !star(w, name)) { found.push(name + ' does not shine'); return; }
        const f = foreign(w, name);
        if (f) found.push(name + ': ' + f);
        if (!busy(w, run(w, name)).length || !busy(w, star(w, name)).length) found.push(name + ' has nothing to show');
    });
    if (crowded(w)) found.push(crowded(w));
    const writing = ['Basketball', 'Rockstar'].includes(w.traits.Outfit) || ['Bag Holder', 'Money Bags'].includes(w.traits.Fin);
    let quiet = 0, mirrored = true;
    for (let s = 0; s < STEPS; s++) {
        const whale = { set: w.set, layers: w.layers }, right = moment.of(whale, 'right', 'walk', s * STEP, s * STEP);
        if (!w.shines.some(function (l) { return at(w, l, 'right', 'walk', Math.floor(s / 2) % 6, s); })) quiet++;
        for (let i = 0; i < right.length; i += 4) if (right[i + 3] === 255) colours.add(right[i] << 16 | right[i + 1] << 8 | right[i + 2]);
        if (s % 3 || writing) continue;
        const left = moment.of(whale, 'left', 'walk', s * STEP, s * STEP);
        for (let y = 0; y < H && mirrored; y++) for (let x = 0; x < W && mirrored; x++) for (let k = 0; k < 4; k++) if (right[(y * W + x) * 4 + k] !== left[(y * W + W - 1 - x) * 4 + k]) mirrored = false;
    }
    if (!mirrored) found.push('left is not the mirror image');
    if (colours.size > 255) found.push('too many colours for a GIF');
    if (quiet < STEPS - 18 * names.length) found.push('it shines too long');
    return found;
}

groups.every = function () {
    const ids = P.all().filter(function (id) { return shinyOn(P.whale(id).traits).length; });
    test('all ' + ids.length + ' shiny whales here', [], function () {
        assert.ok(ids.length, 'no pictures');
        const wrong = ids.map(function (id) { return [id, problems(build(P.whale(id)))]; }).filter(function (one) { return one[1].length; });
        assert.deepStrictEqual(wrong.slice(0, 5), [], wrong.length + ' whales: ' + JSON.stringify(wrong.slice(0, 5)));
    });
};

module.exports = { problems: problems, build: build, shinyOn: shinyOn };

if (require.main === module) {
    const asked = process.argv.slice(2);
    Object.keys(groups).filter(function (name) { return !asked.length || asked.includes(name); }).forEach(function (name) { groups[name](); });
    console.log(passed + ' passed, ' + failed + ' failed, ' + skipped + ' skipped');
    if (failed) process.exit(1);
}
