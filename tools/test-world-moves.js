/* ============================================================
   Whale World — tests for fourteen more traits that move: propeller,
   goldfish, lightning, lights, ears, wings, bells and so on.

       node tools/test-world-moves.js              everything
       node tools/test-world-moves.js own strong   some groups

   The pictures come from tools/world-pictures.js and stay in
   originals/ (git-ignored). A test whose pictures aren't on this
   computer is skipped, and says so.

     who     the fourteen traits move, and nothing else gets anything: Headphones and Sleepy
             eyes stay still, because the owner wants them as they are
     rest    every one comes back to exactly the official picture
     moves   it really moves, standing and walking; the small ones only now and then
     rare    ears, wings, blinks and tears come once in 7.2 seconds, all the others in 3.6
     own     only the trait's own colours, only close to the trait
     bowl    the goldfish stays inside the glass
     soft    lightning and trippy are slow: no spot changes back and forth quickly
     strong  at most two strong effects at the same moment
     calm    less motion: no more than a light that changes slowly
     night   what is not a light stays dark, and nothing is lost in the line around the body
     every   all of this for every whale here, left is the mirror image, no fast
             flashing, few enough colours for a GIF
   ============================================================ */

'use strict';

const assert = require('assert');
const P = require('./world-pictures.js');
const Walk = require('../world/whale-walk.js');
const Effects = require('../world/whale-effects.js');
const Whole = require('../world/whale-whole.js');
const moment = require('./world-moment.js');

const groups = {};
let passed = 0, failed = 0, skipped = 0;

function test(name, needs, run) {
    const missing = needs.filter(function (id) { return !P.have(id); });
    if (missing.length) { skipped++; console.log('skip  ' + name + ' (no picture of ' + missing.join(', ') + ')'); return; }
    try { run(); passed++; console.log('ok    ' + name); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e.message).split('\n').slice(0, 6).join('\n        ')); }
}

const LOOP = 3600, STEP = 50, STEPS = LOOP / STEP, W = 112, H = 104, ASIDE = 6, DOWN = 4;

/* box: how far it may reach on the picture (left, top, right, bottom); colours: what it is drawn in;
   small: it rests for at least this share of the time. */
const TRAITS = {
    'Spinner': { kind: 'Hat', box: [26, 4, 50, 25], colours: '1664c5 00b9ff 008df0', small: 0.4 },
    'Fish Bowl': { kind: 'Hat', box: [26, 1, 42, 42], colours: 'c09e53 696e78 c3cbdb fcfcfc', behind: true },
    'Lightning': { kind: 'Skin', box: [18, 14, 80, 99], colours: 'fcfcfc f4ea4b e8bd4c daa61c' },
    'Trippy': { kind: 'Skin', box: [18, 14, 80, 99], colours: null },
    'Mega Bot': { kind: 'Skin', box: [32, 13, 62, 60], colours: 'ff2245 ff8f8f bf0000 00c19a 6df7b1 ffe822 2c90bc 237396' },
    'Cyborg': { kind: 'Eyes', box: [38, 25, 49, 33], colours: 'ff2245 ff8f8f fcfcfc bf0000' },
    'Third Eye': { kind: 'Blowhole Ring', box: [59, 17, 72, 25], colours: 'ffa939 d8ed9c ffd800 4ab907', small: 0.7 },
    'Sad': { kind: 'Eyes', box: [38, 28, 50, 43], colours: '00b9ff 008df0 fcfcfc', small: 0.7 },
    'Bunny Ears': { kind: 'Hat', box: [28, 0, 62, 13], colours: '585651 fcfcfc ff70df d95fbe ececec', small: 0.75 },
    'Winged Helmet': { kind: 'Hat', box: [20, 8, 34, 32], colours: '959696 c3cbdb fcfcfc', small: 0.8 },
    'Jesters Hat': { kind: 'Hat', box: [22, 6, 55, 27], colours: '40602b 5b8b38 4ab907 ffd800 fcfcfc', small: 0.5 },
    'King of the Sea': { kind: 'Outfit', box: [16, 60, 76, 99], colours: 'a50000 cb1f37 ff2245', small: 0.3 },
    'Astronaut': { kind: 'Outfit', box: [38, 52, 64, 67], colours: 'a7ed00 ff9000 7bd5f3 c3cbdb' },
    'Fish': { kind: 'Mouth', box: [60, 40, 76, 48], colours: '6440d8 96a2d4 fcfcfc', small: 0.5 }
};
const STILL = { 'Headphones': 'Hat', 'Sleepy': 'Eyes' };
const NAMES = Object.keys(TRAITS);
function movesOn(traits) { return NAMES.filter(function (n) { return traits[TRAITS[n].kind] === n; }); }
function hex(p, i) { return (p[i] << 16 | p[i + 1] << 8 | p[i + 2]).toString(16).padStart(6, '0'); }

const made = new Map();
function make(id) { if (!made.has(id)) made.set(id, build(P.whale(id))); return made.get(id); }
function build(w) {
    const all = Whole.whole(w.art, w.traits), fx = Effects.of(w.art, w.traits);
    /* steps: how many it takes until all of it repeats, 72 or 144 */
    return { id: w.id, art: w.art, traits: w.traits, steps: moment.loop(all) / STEP, set: all.set, layers: all.layers, strong: all.strong, fx: fx, plain: Walk.frames(fx.art, fx.traits), mine: all.layers.filter(function (l) { return TRAITS[l.of]; }) };
}
function eachFrame(does) { ['idle', 'walk'].forEach(function (move) { for (let n = 0; n < (move === 'idle' ? 4 : 6); n++) does(move, n); }); }
/* a frame with only the layers of one trait (or all fourteen) on it */
function shown(w, name, view, move, n, step, calm) {
    const layers = w.mine.filter(function (l) { return !name || l.of === name; });
    /* what the others took off the picture is there too, at rest */
    const others = w.mine.filter(function (l) { return name && l.of !== name && (l.part || l.name === 'Fish Bowl'); }).map(function (l) { return Object.assign({}, l, { show: l.calm }); });
    return moment.of({ set: w.set, layers: others.concat(layers) }, view, move, n * w.set[move].ms, step * STEP, calm);
}
/* But: when the head lifts away from the body, the tail of a fish in the mouth goes along as a whole. Without moving traits
   its last row but one stayed behind as well, and the tail got longer for a moment. */
const TAIL = [[67, 45], [68, 45], [71, 45], [68, 46]].map(function (p) { return ((p[1] + DOWN) * W + p[0] + ASIDE) * 4; });
function equal(a, b, but) { for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && (a[i | 3] || b[i | 3]) && !(but && but.includes(i & ~3))) return false; return true; }
function resting(w, name, move, n, calm) { const list = []; for (let s = 0; s < w.steps; s++) list.push(equal(shown(w, name, 'right', move, n, s, calm), w.plain[move].right[n], w.traits.Mouth === 'Fish' && move === 'idle' && n && TAIL)); return list; }

/* the nose of Groucho glasses hides the whole third eye: then there is nothing to move */
function hidden(w, name) {
    if (name !== 'Third Eye') return false;
    const b = TRAITS[name].box;
    for (let y = b[1]; y <= b[3]; y++) for (let x = b[0]; x <= b[2]; x++) if (w.art[y * 100 + x] === 0x4ab907) return false;
    return true;
}
const find = function (name) { return P.all().filter(function (id) { return P.whale(id).traits[TRAITS[name].kind] === name && !hidden(P.whale(id), name); }); };
const ONE = {};
NAMES.forEach(function (n) { ONE[n] = find(n)[0]; });
const has = function (name) { return ONE[name] === undefined ? [name] : [ONE[name]]; };

groups.who = function () {
    NAMES.forEach(function (name) { test(name + ' has something that moves', has(name), function () { assert.ok(make(ONE[name]).mine.some(function (l) { return l.of === name; })); }); });
    test('whales without them have nothing of it', [2076, 300, 1188], function () { [2076, 300, 1188].forEach(function (id) { if (!movesOn(P.whale(id).traits).length) assert.strictEqual(make(id).mine.length, 0, '#' + id); }); });
    test('a third eye behind the nose of Groucho glasses stays hidden', [78], function () {
        assert.ok(hidden(P.whale(78), 'Third Eye'));
        assert.strictEqual(make(78).mine.filter(function (l) { return l.of === 'Third Eye'; }).length, 0);
    });
    Object.keys(STILL).forEach(function (name) {
        test(name + ' stays exactly as it is', [], function () {
            const ids = P.all().filter(function (id) { return P.whale(id).traits[STILL[name]] === name; });
            assert.ok(ids.length);
            ids.forEach(function (id) {
                const all = Whole.whole(P.whale(id).art, P.whale(id).traits);
                assert.deepStrictEqual(all.layers.filter(function (l) { return l.of === name; }).map(function (l) { return l.name; }), [], '#' + id);
            });
        });
    });
};

groups.rest = function () {
    NAMES.forEach(function (name) {
        test(name + ': comes back to exactly the official picture', has(name), function () { assert.strictEqual(restless(make(ONE[name]), name), ''); });
    });
};
function restless(w, name) {
    let wrong = '';
    eachFrame(function (move, n) { if (!wrong && !resting(w, name, move, n).includes(true)) wrong = 'never at rest: ' + move + ' ' + n; });
    return wrong;
}

groups.moves = function () {
    NAMES.forEach(function (name) {
        test(name + ': moves, standing and walking' + (TRAITS[name].small ? ', only now and then' : ''), has(name), function () {
            const w = make(ONE[name]);
            eachFrame(function (move, n) {
                const looks = new Set();
                for (let s = 0; s < w.steps; s++) looks.add(Buffer.from(shown(w, name, 'right', move, n, s).buffer).toString('latin1'));
                assert.ok(looks.size >= 3, move + ' ' + n + ': ' + looks.size + ' pictures');
                if (!TRAITS[name].small) return;
                const still = resting(w, name, move, n).filter(Boolean).length / w.steps;
                assert.ok(still >= TRAITS[name].small, move + ' ' + n + ' rests ' + still.toFixed(2));
            });
        });
    });
};

/* half as often as the others, because the owner wants them calmer (2026-12-25). trait: the layer that does it */
const RARE = { 'Bunny Ears': 'Bunny Ears', 'Winged Helmet': 'Winged Helmet', 'Third Eye': 'blink', 'Sad': 'Sad' };
/* the steps from 0 to `long` at which a layer shows something else than at rest */
function busy(w, l, long) {
    const show = function (step, calm) { return moment.of({ set: w.set, layers: [l] }, 'right', 'idle', 0, step * STEP, calm); };
    const rest = show(0, true), list = [];
    for (let s = 0; s < long; s++) if (!equal(show(s), rest)) list.push(s);
    return list;
}
groups.rare = function () {
    Object.keys(RARE).forEach(function (name) {
        test(name + ': once in 7.2 seconds, with a long rest', has(name), function () {
            const w = make(ONE[name]), on = busy(w, w.mine.find(function (l) { return l.name === RARE[name]; }), 4 * STEPS);
            const first = on.filter(function (s) { return s < 2 * STEPS; });
            assert.ok(first.length, 'nothing moves');
            assert.deepStrictEqual(on.slice(first.length), first.map(function (s) { return s + 2 * STEPS; }), 'the same again after 7.2 seconds');
            const rest = 2 * STEPS - (first[first.length - 1] - first[0] + 1);
            assert.ok(rest >= STEPS, 'it rests only ' + rest * STEP / 1000 + ' seconds in a row');
        });
    });
    test('everything else keeps its 3.6 seconds', [2442, 1348, 8429, 2076, 973, 2150], function () {
        NAMES.map(function (n) { return ONE[n]; }).filter(function (id) { return id !== undefined; }).concat([2442, 1348, 8429, 2076, 973, 2150]).forEach(function (id) {
            const w = make(id);
            w.layers.filter(function (l) { return RARE[l.of] !== l.name; }).forEach(function (l) {
                const on = busy(w, l, 2 * STEPS), first = on.filter(function (s) { return s < STEPS; });
                assert.deepStrictEqual(on.slice(first.length), first.map(function (s) { return s + STEPS; }), '#' + id + ' ' + l.name);
            });
        });
    });
    test('how long a whale takes until all of it repeats: 7.2 seconds with one of these, else 3.6', [2442], function () {
        NAMES.concat('').forEach(function (name) {
            if (name && ONE[name] === undefined) return;
            const w = make(name ? ONE[name] : 2442), rare = Object.keys(RARE).some(function (n) { return movesOn(w.traits).includes(n); });
            assert.strictEqual(moment.loop({ set: w.set, layers: w.layers }), rare ? 2 * LOOP : LOOP, '#' + w.id);
        });
    });
};

groups.own = function () {
    NAMES.forEach(function (name) { test(name + ': its own colours, close to the trait', has(name), function () { assert.strictEqual(foreign(make(ONE[name]), name), ''); }); });
};
/* under a fish bowl every colour is mixed with that of the glass */
function tinted(name) { return TRAITS[name].colours.split(' ').map(function (c) { return [195, 203, 218].map(function (g, k) { return 0.52 * g + 0.48 * parseInt(c.slice(2 * k, 2 * k + 2), 16); }); }); }
function isOf(list, c) { return list.some(function (one) { return one.every(function (v, k) { return Math.abs(v - parseInt(c.slice(2 * k, 2 * k + 2), 16)) < 2; }); }); }
/* '' or what is wrong */
function foreign(w, name) {
    const glass = w.traits.Hat === 'Fish Bowl' && name === 'Mega Bot' ? tinted(name) : [];
    const t = TRAITS[name], own = new Set(Array.from(w.art, function (c) { return c.toString(16).padStart(6, '0'); }));
    let wrong = '';
    w.mine.filter(function (l) { return l.of === name; }).forEach(function (l) {
        eachFrame(function (move, n) {
            for (let s = 0; s < w.steps; s++) {
                const p = Effects.now(l, w.set, 'right', move, n, s), frame = w.plain[move].right[n];
                if (!p) continue;
                const ride = move === 'idle' ? w.set.idle.head[n] : w.set.walk.head[n];
                for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
                    const i = (y * p.w + x) * 4;
                    if (!p.picture[i + 3]) continue;
                    const c = hex(p.picture, i), X = p.x + x, Y = p.y + y, j = (Y * W + X) * 4;
                    if (X < 0 || Y < 0 || X >= W || Y >= H) { wrong = wrong || 'outside the frame'; continue; }
                    if (frame[j + 3] === 255 && hex(frame, j) === c) continue;
                    if (t.colours ? !t.colours.split(' ').includes(c) && !isOf(glass, c) : !own.has(c)) wrong = wrong || 'colour ' + c + ' at ' + (X - ASIDE) + ',' + (Y - DOWN);
                    const px = X - ASIDE - ride[0], py = Y - DOWN - ride[1], b = t.box;
                    if (move === 'idle' && (px < b[0] - 1 || px > b[2] + 1 || py < b[1] - 1 || py > b[3] + 1)) wrong = wrong || 'too far away: ' + px + ',' + py;
                }
            }
        });
    });
    return wrong;
}

groups.bowl = function () {
    test('Fish Bowl: the goldfish and its bubbles stay inside the glass', find('Fish Bowl'), function () {
        const GLASS = 0x424556;          /* the edge of the bowl; outside it there is only background */
        find('Fish Bowl').forEach(function (id) {
            const w = make(id);
            w.mine.filter(function (l) { return l.of === 'Fish Bowl'; }).forEach(function (l) {
                for (let s = 0; s < STEPS; s++) {
                    const p = Effects.now(l, w.set, 'right', 'idle', 0, s);
                    for (let i = 0; p && i < p.w * p.h; i++) if (p.picture[i * 4 + 3]) {
                        const x = p.x + i % p.w - ASIDE, y = p.y + Math.floor(i / p.w) - DOWN, row = Array.from(w.art.subarray(y * 100, y * 100 + 100));
                        assert.ok(x > row.indexOf(GLASS) && row[x] !== GLASS, '#' + id + ' ' + l.name + ' at ' + x + ',' + y + ' at step ' + s);
                    }
                }
            });
        });
    });
};

groups.soft = function () {
    test('Trippy: slow and soft on bare whales, where most of it shows', [], function () {
        const bare = find('Trippy').filter(function (id) { return P.whale(id).traits.Outfit === 'None'; });
        assert.ok(bare.length);
        bare.forEach(function (id) { assert.strictEqual(hasty(make(id), 'Trippy'), '', '#' + id); });
    });
    test('the lights of a Mega Bot also take turns under a fish bowl', [6494], function () {
        const w = make(6494), looks = new Set();
        for (let s = 0; s < STEPS; s++) looks.add(Buffer.from(shown(w, 'Mega Bot', 'right', 'idle', 0, s).buffer).toString('latin1'));
        assert.ok(looks.size >= 3, looks.size + ' pictures');
        assert.strictEqual(foreign(w, 'Mega Bot'), '');
        assert.strictEqual(restless(w, 'Mega Bot'), '');
    });
    ['Lightning', 'Trippy'].forEach(function (name) {
        test(name + ': slow and soft', has(name), function () { assert.strictEqual(hasty(make(ONE[name]), name), ''); });
    });
};
/* no spot may change its brightness clearly more than four times in a loop, and never a big part of the body at once */
function hasty(w, name) {
    const lum = function (p, i) { return (2 * p[i] + 5 * p[i + 1] + p[i + 2]) / 2040; }, changes = new Uint8Array(W * H);
    let before = shown(w, name, 'right', 'idle', 0, STEPS - 1), body = 0, wrong = '';
    for (let i = 0; i < W * H; i++) if (before[i * 4 + 3] > 127) body++;
    for (let s = 0; s < STEPS; s++) {
        const now = shown(w, name, 'right', 'idle', 0, s);
        let many = 0;
        for (let i = 0; i < W * H; i++) if (Math.abs(lum(now, i * 4) - lum(before, i * 4)) > 0.12) { changes[i]++; many++; }
        if (many > body * 0.12) wrong = 'at step ' + s + ' ' + many + ' of ' + body + ' spots change';
        before = now;
    }
    const most = Math.max.apply(null, changes);
    return wrong || (most > 8 ? 'a spot changes ' + most + ' times' : '');
}

groups.strong = function () {
    const ids = P.all().filter(function (id) { return movesOn(P.whale(id).traits).length; });
    test('never more than two strong effects at once, on any whale here', [], function () {
        assert.ok(ids.length);
        assert.deepStrictEqual(ids.map(function (id) { return [id, crowded(make(id))]; }).filter(function (o) { return o[1]; }).slice(0, 5), []);
    });
    test('a lightning or trippy whale with nothing else strong uses the whole time it needs', has('Trippy'), function () {
        const id = find('Trippy').find(function (i) { return make(i).strong.length === 1; });
        assert.ok(id !== undefined && make(id).strong[0].steps.filter(Boolean).length > 60);
    });
};
/* strong: [{ name, steps: is it strong at this step }] */
function crowded(w) {
    for (let s = 0; s < STEPS; s++) { const on = w.strong.filter(function (one) { return one.steps[s]; }).map(function (one) { return one.name; }); if (on.length > 2) return on.join(', ') + ' at step ' + s; }
    /* what the list says has to be true: outside its time a strong one of the fourteen shows the official picture */
    for (const name of ['Spinner', 'Lightning', 'Trippy']) {
        const one = w.strong.find(function (o) { return o.name === name; });
        if (movesOn(w.traits).includes(name) && !one) return name + ' is not on the list';
        if (one) { const still = resting(w, name, 'idle', 0); for (let s = 0; s < STEPS; s++) if (!one.steps[s] && !still[s]) return name + ' moves at step ' + s + ' where it should rest'; }
    }
    return '';
}

groups.calm = function () {
    NAMES.forEach(function (name) {
        test(name + ' with less motion: still, or a light that changes slowly', has(name), function () {
            const w = make(ONE[name]), looks = [];
            for (let s = 0; s < w.steps; s++) { const k = Buffer.from(shown(w, name, 'right', 'idle', 0, s, true).buffer).toString('latin1'); if (k !== looks[looks.length - 1]) looks.push(k); }
            assert.ok(looks.length <= 1 + 2 * w.steps / STEPS, looks.length - 1 + ' changes in ' + w.steps * STEP / 1000 + ' seconds');
            assert.ok(resting(w, name, 'idle', 0, true).includes(true), 'never the official picture');
        });
    });
};

groups.night = function () {
    const LIGHT = { 'Cyborg': ['light'], 'Mega Bot': ['seen'], 'Astronaut': ['seen'], 'Lightning': ['seen'], 'Third Eye': ['seen'] };
    NAMES.forEach(function (name) {
        test(name + (LIGHT[name] ? ': shows in the dark' : ': as dark as the whale'), has(name), function () {
            const kinds = new Set(make(ONE[name]).mine.filter(function (l) { return l.of === name; }).map(function (l) { return l.night || 'light'; }));
            kinds.delete('dark');
            assert.deepStrictEqual([...kinds], LIGHT[name] || []);
        });
    });
    test('what is taken off the body is marked as a part of it, for the line around it at night', [].concat.apply([], ['Spinner', 'Bunny Ears', 'Winged Helmet', 'Jesters Hat', 'Fish'].map(has)), function () {
        ['Spinner', 'Bunny Ears', 'Winged Helmet', 'Jesters Hat', 'Fish'].forEach(function (name) { assert.strictEqual(make(ONE[name]).mine.filter(function (l) { return l.of === name && l.part; }).length, 1, name); });
    });
};

/* everything about one whale: [] or what is wrong */
function problems(w) {
    const found = [], names = movesOn(w.traits), colours = new Set();
    names.forEach(function (name) {
        const layers = w.mine.filter(function (l) { return l.of === name; });
        if (hidden(w, name)) return;
        if (!layers.length) { found.push(name + ' has nothing'); return; }
        const a = restless(w, name), b = foreign(w, name), c = ['Lightning', 'Trippy'].includes(name) ? hasty(w, name) : '';
        if (a) found.push(name + ' ' + a);
        if (b) found.push(name + ' ' + b);
        if (c) found.push(name + ' ' + c);
        if (new Set(Array.from({ length: w.steps }, function (_, s) { return Buffer.from(shown(w, name, 'right', 'walk', 0, s).buffer).toString('latin1'); })).size < 3) found.push(name + ' does not move');
    });
    if (crowded(w)) found.push(crowded(w));
    const writing = ['Basketball', 'Rockstar'].includes(w.traits.Outfit) || ['Bag Holder', 'Money Bags'].includes(w.traits.Fin), whale = { set: w.set, layers: w.layers };
    let mirrored = true;
    for (let s = 0; s < w.steps; s++) {
        const right = moment.of(whale, 'right', 'walk', s * STEP, s * STEP);
        for (let i = 0; i < right.length; i += 4) if (right[i + 3] === 255) colours.add(right[i] << 16 | right[i + 1] << 8 | right[i + 2]);
        if (s % 6 || writing) continue;
        const left = moment.of(whale, 'left', 'walk', s * STEP, s * STEP);
        for (let y = 0; y < H && mirrored; y++) for (let x = 0; x < W && mirrored; x++) for (let k = 0; k < 4; k++) if (right[(y * W + x) * 4 + k] !== left[(y * W + W - 1 - x) * 4 + k]) mirrored = false;
    }
    if (!mirrored) found.push('left is not the mirror image');
    if (colours.size > 255) found.push('too many colours for a GIF: ' + colours.size);
    return found;
}

groups.every = function () {
    const ids = P.all().filter(function (id, k) { return movesOn(P.whale(id).traits).length; }).filter(function (id, k) { return k % 3 === 0; });
    test('every third of the whales here that have one: ' + ids.length, [], function () {
        const wrong = ids.map(function (id) { return [id, problems(make(id))]; }).filter(function (one) { return one[1].length; });
        assert.deepStrictEqual(wrong.slice(0, 5), [], wrong.length + ' whales: ' + JSON.stringify(wrong.slice(0, 5)));
    });
};

module.exports = { problems: problems, build: build, movesOn: movesOn };

if (require.main === module) {
    const asked = process.argv.slice(2);
    Object.keys(groups).filter(function (name) { return !asked.length || asked.includes(name); }).forEach(function (name) { groups[name](); });
    console.log(passed + ' passed, ' + failed + ' failed, ' + skipped + ' skipped');
    if (failed) process.exit(1);
}
