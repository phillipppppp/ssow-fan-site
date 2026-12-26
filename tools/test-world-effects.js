/* ============================================================
   Whale World — tests for what moves on a whale besides its walk:
   glowing tips and smoke, fire, a halo, a hologram, laser beams.

       node tools/test-world-effects.js              everything
       node tools/test-world-effects.js laser halo   some groups

   The pictures come from tools/world-pictures.js and stay in
   originals/ (git-ignored). A test whose pictures aren't on this
   computer is skipped, and says so.

     behind  what a beam or a hat hides is right: another whale with the same skin and hat shows it
     head    every frame says where the head is, and what sits on the head goes along
     loop    every loop is 3.6 seconds, starts again without a jump and shows the official picture
     ember   a pipe and a cigar glow brighter and dimmer
     smoke   small puffs drift up from the tip and fade
     flame   the fire flickers in its own colours, in one piece, with a few sparks
     halo    floats up and down slowly with a shine that goes round
     holo    short glitches, then calm for a moment
     laser   normal eyes, tiny beam, longer, almost full, full with sparks, quickly back
     front   goggles and glasses in front of a hat stay where they are
     calm    less motion: no jumps, no smoke, no sparks, nothing fast
     every   for every whale here: inside its frame, no fast flashing, left is the mirror image,
             few enough colours for a GIF
   ============================================================ */

'use strict';

const assert = require('assert');
const P = require('./world-pictures.js');
const Walk = require('../world/whale-walk.js');
const Effects = require('../world/whale-effects.js');
const Behind = require('../world/whale-behind.js');
const Parts = require('../world/whale-parts.js');
const moment = require('./world-moment.js');

const groups = {};
let passed = 0, failed = 0, skipped = 0;

function test(name, needs, run) {
    const missing = needs.filter(function (id) { return !P.have(id); });
    if (missing.length) { skipped++; console.log('skip  ' + name + ' (no picture of ' + missing.join(', ') + ')'); return; }
    try { run(); passed++; console.log('ok    ' + name); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e.message).split('\n').slice(0, 6).join('\n        ')); }
}

const LOOP = 3600, STEP = 50, STEPS = LOOP / STEP;

/* a whale with everything the tests ask for */
const made = new Map();
function make(id) { if (!made.has(id)) made.set(id, build(P.whale(id))); return made.get(id); }
function build(w) {
    const fx = Effects.of(w.art, w.traits);
    return { id: w.id, art: w.art, traits: w.traits, background: w.art[0], fx: fx, set: Walk.frames(fx.art, fx.traits) };
}
function layer(w, name) {
    const found = w.fx.layers.find(function (l) { return l.name === name; });
    assert.ok(found, '#' + w.id + ' has no ' + name);
    return found;
}

/* rows like "66:25-35,40" (row 66, columns 25 to 35 and 40) -> [[x, y], ...] */
function spots(rows) {
    const list = [];
    rows.split(';').forEach(function (row) {
        const parts = row.split(':');
        parts[1].split(',').forEach(function (run) {
            const ends = run.split('-').map(Number);
            for (let x = ends[0]; x <= ends[ends.length - 1]; x++) list.push([x, Number(parts[0])]);
        });
    });
    return list;
}

/* What a layer shows at a step of its loop: at(x, y) is null or { c: 0xRRGGBB, a: 0 to 255 }, x and y as on the official picture */
function shown(l, step, calm) {
    const n = (calm ? l.calm : l.show)[step], picture = n < 0 ? null : l.pictures[n];
    return function (x, y) {
        const i = ((y - l.y) * l.w + x - l.x) * 4;
        if (!picture || x < l.x || y < l.y || x >= l.x + l.w || y >= l.y + l.h || !picture[i + 3]) return null;
        return { c: picture[i] << 16 | picture[i + 1] << 8 | picture[i + 2], a: picture[i + 3] };
    };
}
/* every spot that a layer shows at a step: [{ x, y, c, a }] */
function all(l, step, calm) {
    const at = shown(l, step, calm), list = [];
    for (let y = l.y; y < l.y + l.h; y++) for (let x = l.x; x < l.x + l.w; x++) { const s = at(x, y); if (s) list.push({ x: x, y: y, c: s.c, a: s.a }); }
    return list;
}
function each(run) { for (let step = 0; step < STEPS; step++) run(step); }
function count(list) { const m = new Map(); list.forEach(function (v) { m.set(v, (m.get(v) || 0) + 1); }); return m; }
function hex(c) { return '#' + c.toString(16).padStart(6, '0'); }
function light(c) { return 0.299 * (c >> 16 & 255) + 0.587 * (c >> 8 & 255) + 0.114 * (c & 255); }
function average(list) { return list.reduce(function (s, v) { return s + v; }, 0) / list.length; }

/* one spot of a finished frame as [r, g, b, a], x and y as on the official picture */
function pixel(set, frame, x, y) {
    const i = ((y + set.feet.y - 100) * set.w + x + set.feet.x - 49) * 4;
    return frame[i + 3] ? [frame[i], frame[i + 1], frame[i + 2], frame[i + 3]] : [0, 0, 0, 0];
}
function alike(p, q, off) { return p.every(function (v, k) { return Math.abs(v - q[k]) <= off; }); }

/* the longest time in a row, round the end of the loop too, in ms */
function longest(list, test) {
    let best = 0;
    list.forEach(function (v, i) { let n = 0; while (n < list.length && test(list[(i + n) % list.length])) n++; best = Math.max(best, n); });
    return best * STEP;
}

/* ---------- behind ---------- */

/* A laser whale, and one with normal eyes and the same skin, hat and ring */
const TWINS = [
    [2076, 1120], [2883, 1140], [3644, 4341], [5480, 1897], [5771, 8185], [6144, 1188], [9789, 3769], [7727, 626], [397, 1297],
    [8404, 1176], [6301, 2150], [2680, 2506], [6613, 8340], [6773, 3479], [6050, 649], [8045, 4279], [1388, 6436], [6759, 8952]
];
/* A whale with a hat that moves, and one without a hat, with the same skin and ring */
const BARE = [
    [60, 138], [159, 1853], [626, 932], [674, 1069], [854, 1409], [1145, 4220], [1160, 609], [1348, 1853], [1378, 125], [1846, 4208], [1851, 8320],
    [2437, 48], [2442, 932], [3108, 2044], [4218, 219], [5522, 219], [6168, 32], [6344, 4588], [6599, 2181], [7530, 4987], [8429, 1853], [8922, 6073], [9659, 32]
];

groups.behind = function () {
    TWINS.forEach(function (pair) {
        test('#' + pair[0] + ' looks between two shots like #' + pair[1] + ', who has normal eyes', pair, function () {
            const w = make(pair[0]), twin = P.whale(pair[1]), other = Walk.frames(twin.art, twin.traits);
            const hat = new Set(Behind.hats[w.traits.Hat] ? spots(Behind.hats[w.traits.Hat]).map(String) : []);
            const wrong = spots(Behind.beams[w.traits.Eyes]).filter(function (p) {
                if (hat.has(String(p)) || (p[1] === 33 && w.traits.Mouth !== twin.traits.Mouth)) return false;
                return !alike(pixel(w.set, w.set.idle.right[0], p[0], p[1]), pixel(other, other.idle.right[0], p[0], p[1]), 3);
            });
            assert.deepStrictEqual(wrong, []);
        });
    });
    test('a hat that moves is whole again under a beam', [5121, 2442, 6773, 1348, 7727, 8429], function () {
        [[5121, 2442, 'flame'], [6773, 1348, 'halo'], [7727, 8429, 'hologram']].forEach(function (one) {
            const mine = shown(layer(make(one[0]), one[2]), 24), other = shown(layer(make(one[1]), one[2]), 24), rows = spots(Behind.hats[make(one[0]).traits.Hat]);
            assert.deepStrictEqual(rows.map(function (p) { return mine(p[0], p[1]); }), rows.map(function (p) { return other(p[0], p[1]); }), '#' + one[0]);
        });
    });
    BARE.forEach(function (pair) {
        test('#' + pair[0] + ' without its hat looks like #' + pair[1], pair, function () {
            const w = make(pair[0]), twin = P.whale(pair[1]), other = Walk.frames(twin.art, twin.traits), hat = w.traits.Hat;
            const fire = hat === 'Flames';                   /* its two lowest rows stay on the head */
            const wrong = spots(Behind.hats[hat]).filter(function (p) {
                if (fire && p[1] >= 15) return false;
                const mine = pixel(w.set, w.set.idle.right[0], p[0], p[1]), kept = w.fx.art[p[1] * 100 + p[0]] === w.art[p[1] * 100 + p[0]];
                return !alike(mine, pixel(other, other.idle.right[0], p[0], p[1]), 3) && !(kept && isInFront(w, p[0], p[1]));
            });
            assert.deepStrictEqual(wrong, []);
        });
    });
    const everyone = [2076, 2883, 6759, 5121, 8766, 854, 1378, 1851, 2442, 7530, 300, 973, 1];
    test('nothing else of the picture changes', everyone, function () {
        everyone.forEach(function (id) {
            const w = make(id), free = new Set();
            [Behind.beams[w.traits.Eyes], Behind.hats[w.traits.Hat]].filter(Boolean).forEach(function (rows) { spots(rows).forEach(function (p) { free.add(p[1] * 100 + p[0]); }); });
            const wrong = [];
            w.fx.art.forEach(function (c, i) { if (c !== w.art[i] && !free.has(i)) wrong.push(i % 100 + ',' + Math.floor(i / 100)); });
            assert.deepStrictEqual(wrong, [], '#' + id);
        });
    });
    test('a whale with nothing that moves comes back as it is', [475, 1188], function () {
        const w = make(1188);
        assert.deepStrictEqual(w.fx.layers, []);
        assert.strictEqual(w.fx.art, w.art);
        assert.strictEqual(w.fx.traits, w.traits);
    });
    test('the official picture itself is not changed', [2076], function () {
        const w = P.whale(2076), before = Array.from(w.art);
        Effects.of(w.art, w.traits);
        assert.deepStrictEqual(Array.from(w.art), before);
        assert.strictEqual(w.traits.Eyes, 'Laser');
    });
};

/* on the official picture: something in front of the hat, in a colour that the hat doesn't have */
const HAT_COLOURS = {
    'Flames': [0xbf0000, 0xe93100, 0xff9000, 0xffd800, 0xebb70a, 0xbe8420],
    'Halo': [0xffa939, 0xfffc00, 0xffe822, 0xfcfcfc],
    'Hologram Hat': [0xfcfcfc, 0x017687, 0x6abfc1, 0x89c9c6]
};
function isInFront(w, x, y) { return !HAT_COLOURS[w.traits.Hat].includes(w.art[y * 100 + x]); }

/* ---------- head ---------- */

groups.head = function () {
    test('every frame says where the head is', [1188, 8429, 1145, 2804], function () {
        [1188, 8429, 1145, 2804].forEach(function (id) {
            const w = P.whale(id), set = Walk.frames(w.art, w.traits), still = set.idle.right[0];
            ['idle', 'walk'].forEach(function (move) {
                assert.strictEqual(set[move].head.length, set[move].right.length);
                set[move].head.forEach(function (at, n) {
                    let wrong = 0;
                    for (let y = 3; y < 40; y++) for (let x = 4; x < 96; x++) if (!alike(pixel(set, set[move].right[n], x + at[0], y + at[1]), pixel(set, still, x, y), 0)) wrong++;
                    assert.strictEqual(wrong, 0, '#' + id + ' ' + move + ' ' + n);
                });
            });
        });
    });
    test('fire, hologram, beam and glowing tip go along with the head', [2442, 8429, 2076, 973], function () {
        [[2442, 'flame'], [8429, 'hologram'], [2076, 'laser'], [973, 'ember']].forEach(function (one) {
            const w = make(one[0]), l = layer(w, one[1]);
            ['idle', 'walk'].forEach(function (move) {
                w.set[move].head.forEach(function (at, n) {
                    assert.deepStrictEqual(Effects.place(l, w.set, 'right', move, n), [l.x + w.set.feet.x - 49 + at[0], l.y + w.set.feet.y - 100 + at[1]]);
                });
            });
        });
    });
    test('smoke, sparks and a halo float: they do not bob with every step', [973, 2442, 1348], function () {
        [[973, 'smoke'], [2442, 'sparks'], [1348, 'halo']].forEach(function (one) {
            const w = make(one[0]), l = layer(w, one[1]);
            ['idle', 'walk'].forEach(function (move) {
                const places = w.set[move].head.map(function (at, n) { return String(Effects.place(l, w.set, 'right', move, n)); });
                assert.strictEqual(new Set(places).size, 1, one[1] + ' ' + move + ': ' + places.join(' '));
            });
        });
    });
    test('on a whale that looks left everything is on the other side', [973], function () {
        const w = make(973), l = layer(w, 'ember');
        w.set.walk.head.forEach(function (at, n) {
            const right = Effects.place(l, w.set, 'right', 'walk', n), left = Effects.place(l, w.set, 'left', 'walk', n);
            assert.deepStrictEqual(left, [w.set.w - right[0] - l.w, right[1]]);
        });
    });
};

/* ---------- loop ---------- */

const ALL = [300, 973, 1, 2442, 5172, 1348, 1145, 8429, 9105, 2076, 6144, 2883, 9789, 8766];

groups.loop = function () {
    test('a loop is 3.6 seconds, in steps of 50 ms', ALL, function () {
        assert.strictEqual(Effects.LOOP, LOOP);
        assert.strictEqual(Effects.STEP, STEP);
        ALL.forEach(function (id) {
            make(id).fx.layers.forEach(function (l) {
                [l.show, l.calm].forEach(function (list) {
                    assert.strictEqual(list.length, STEPS, l.name);
                    list.forEach(function (n) { assert.ok(n === -1 || l.pictures[n], l.name + ' has no picture ' + n); });
                });
                l.pictures.forEach(function (p) { assert.strictEqual(p.length, l.w * l.h * 4, l.name); });
            });
        });
    });
    test('the walk and the breathing fit in a loop too', [973], function () {
        const set = make(973).set;
        ['idle', 'walk'].forEach(function (move) { assert.strictEqual(LOOP % (set[move].ms * set[move].right.length), 0, move); });
    });
    test('it starts again without a jump', ALL, function () {
        ALL.forEach(function (id) {
            make(id).fx.layers.filter(function (l) { return !['laser', 'hologram'].includes(l.name); }).forEach(function (l) {
                const change = [];
                each(function (step) {
                    const before = shown(l, (step + STEPS - 1) % STEPS), now = shown(l, step);
                    let n = 0;
                    for (let y = l.y; y < l.y + l.h; y++) for (let x = l.x; x < l.x + l.w; x++) {
                        const p = before(x, y), q = now(x, y);
                        if (!p !== !q || (p && (p.c !== q.c || Math.abs(p.a - q.a) > 8))) n++;
                    }
                    change.push(n);
                });
                assert.ok(change[0] <= Math.max(...change.slice(1)), '#' + id + ' ' + l.name + ': ' + change[0] + ' spots change at the start, at most ' + Math.max(...change.slice(1)) + ' elsewhere');
            });
        });
    });
    /* Beams run off the picture there; here they have a round end with sparks. So near their end they differ. */
    const NEAR_END = { 'Laser': function (x) { return x >= 86; }, 'Green Lasers': function (x, y) { return y < 14; } };
    [[2442, 'flame'], [5172, 'flame'], [1348, 'halo'], [1145, 'halo'], [8429, 'hologram'], [6599, 'hologram'], [2076, 'laser'], [6144, 'laser'], [2883, 'laser'], [9789, 'laser'], [6759, 'laser'],
        [973, 'ember'], [300, 'ember'], [5121, 'flame'], [6773, 'halo'], [8766, 'hologram']].forEach(function (one) {
        test('#' + one[0] + ': the official picture is one moment of its ' + one[1], [one[0]], function () {
            const w = make(one[0]), l = layer(w, one[1]), official = Walk.frames(w.art, w.traits), hides = NEAR_END[w.traits.Eyes] || function () { return false; };
            /* with two things that move: only where this one is, and nothing lies on top of it */
            const others = w.fx.layers.filter(function (o) { return o !== l; }).length > 0 && w.traits.Eyes in NEAR_END && one[1] !== 'laser';
            const beam = new Set(others ? spots(Behind.beams[w.traits.Eyes]).map(String) : []);
            let least = Infinity;
            each(function (step) {
                const now = moment.of({ set: w.set, layers: [l] }, 'right', 'idle', 0, step * STEP);
                let n = 0;
                for (let y = 0; y < 46; y++) for (let x = 0; x < 100; x++) {
                    if (hides(x, y) || beam.has(x + ',' + y)) continue;
                    if (!alike(pixel(w.set, now, x, y), pixel(official, official.idle.right[0], x, y), 6)) n++;
                }
                least = Math.min(least, n);
            });
            assert.strictEqual(least, 0, 'the most alike moment has ' + least + ' spots that differ');
        });
    });
};

/* ---------- ember ---------- */

const EMBER = { 'Pipe': spots('44:68-71'), 'Cigar': spots('37:70-74;38:70-74;39:70-74;40:70-74;41:70-74'), 'Unshaved Cigar': spots('37:70-74;38:70-74;39:70-74;40:70-74;41:70-74') };

groups.ember = function () {
    [300, 558, 973, 2804, 1, 2274].forEach(function (id) {
        test('#' + id + ' (' + (P.have(id) ? P.whale(id).traits.Mouth : '') + ') glows brighter and dimmer', [id], function () {
            const w = make(id), l = layer(w, 'ember'), bright = [];
            each(function (step) {
                all(l, step).forEach(function (s) { assert.ok(EMBER[w.traits.Mouth].some(function (p) { return p[0] === s.x && p[1] === s.y; }), 'glows at ' + s.x + ',' + s.y); assert.strictEqual(s.a, 255); });
                const at = shown(l, step);
                bright.push(average(EMBER[w.traits.Mouth].map(function (p) { const s = at(p[0], p[1]); return light(s ? s.c : w.art[p[1] * 100 + p[0]]); })));
            });
            assert.ok(Math.max(...bright) - Math.min(...bright) >= 25, 'from ' + Math.min(...bright) + ' to ' + Math.max(...bright));
            /* up and down again, twice in a loop, step by step */
            const turns = bright.filter(function (b, i) {
                let before = i;
                do before = (before + STEPS - 1) % STEPS; while (bright[before] === b);
                let after = i;
                do after = (after + 1) % STEPS; while (bright[after] === b);
                return bright[(i + STEPS - 1) % STEPS] !== b && bright[before] < b && bright[after] < b;
            }).length;
            assert.strictEqual(turns, 2);
        });
    });
    test('the glow has the colours of fire', [300, 973], function () {
        const FIRE = [0x793d4e, 0xbf0000, 0xe93100, 0xff8f8f, 0xff9000, 0xffd800, 0xfcfcfc];
        [300, 973].forEach(function (id) { const l = layer(make(id), 'ember'); each(function (step) { all(l, step).forEach(function (s) { assert.ok(FIRE.includes(s.c), hex(s.c)); }); }); });
    });
};

/* ---------- smoke ---------- */

/* the puffs of a step: groups of spots that touch */
function pieces(list) {
    const left = new Map(list.map(function (s) { return [s.x + ',' + s.y, s]; })), out = [];
    while (left.size) {
        const first = left.keys().next().value, piece = [left.get(first)];
        left.delete(first);
        for (let k = 0; k < piece.length; k++) {
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                const key = (piece[k].x + dx) + ',' + (piece[k].y + dy);
                if (left.has(key)) { piece.push(left.get(key)); left.delete(key); }
            }
        }
        out.push(piece);
    }
    return out;
}

groups.smoke = function () {
    [300, 558, 973, 1].forEach(function (id) {
        const TIP = { 'Pipe': [70, 43], 'Cigar': [72, 37], 'Unshaved Cigar': [72, 37] };
        test('#' + id + ': small puffs drift up from the tip and fade', [id], function () {
            const w = make(id), l = layer(w, 'smoke'), tip = TIP[w.traits.Mouth], low = [], high = [];
            let highest = 100, sizes = [];
            each(function (step) {
                all(l, step).forEach(function (s) {
                    assert.ok(s.y <= tip[1] + 1, 'smoke below the tip at ' + s.x + ',' + s.y);
                    assert.ok(light(s.c) > 150 && Math.abs((s.c >> 16) - (s.c & 255)) <= 45, 'smoke is ' + hex(s.c));
                    (s.y > tip[1] - 9 ? low : s.y < tip[1] - 18 ? high : []).push(s.a);
                    highest = Math.min(highest, s.y);
                });
                sizes = sizes.concat(pieces(all(l, step)).map(function (p) { return p.length; }));
            });
            assert.ok(tip[1] - highest >= 20, 'it rises only ' + (tip[1] - highest));
            assert.ok(average(low) > 180 && average(high) < average(low) * 0.65, 'strength ' + average(low) + ' near the tip, ' + average(high) + ' high up');
            assert.ok(Math.max(...sizes) <= 30, 'a puff of ' + Math.max(...sizes) + ' spots');
        });
        test('#' + id + ': a puff never goes down', [id], function () {
            const l = layer(make(id), 'smoke');
            let before = null;
            for (let step = 0; step <= STEPS; step++) {
                const now = pieces(all(l, step % STEPS)).map(function (p) { return Math.min(...p.map(function (s) { return s.y; })); }).sort(function (a, b) { return a - b; });
                if (before && now.length === before.length) now.forEach(function (y, k) { assert.ok(y <= before[k], 'step ' + step); });
                before = now;
            }
        });
    });
    test('there is always some smoke in the air', [300, 973], function () {
        [300, 973].forEach(function (id) { const l = layer(make(id), 'smoke'); assert.ok(longest(l.show, function (n) { return n < 0; }) <= 300); });
    });
};

/* ---------- flame ---------- */

const FIRE = [2442, 5172, 1713, 6509, 8922];

groups.flame = function () {
    FIRE.forEach(function (id) {
        test('#' + id + ': the fire flickers, in its own colours', [id], function () {
            const l = layer(make(id), 'flame'), outlines = new Set(), tops = [[], [], []];
            each(function (step) {
                const now = all(l, step);
                now.forEach(function (s) { assert.ok(HAT_COLOURS.Flames.includes(s.c) && s.a === 255, hex(s.c)); });
                outlines.add(now.map(function (s) { return s.x + ',' + s.y; }).join(' '));
                [[41, 47], [48, 54], [56, 62]].forEach(function (part, k) { tops[k].push(Math.min(...now.filter(function (s) { return s.x >= part[0] && s.x <= part[1]; }).map(function (s) { return s.y; }))); });
            });
            assert.ok(outlines.size >= 8, outlines.size + ' different outlines');
            tops.forEach(function (t, k) { assert.ok(Math.max(...t) - Math.min(...t) >= 3, 'tongue ' + k + ' moves only ' + (Math.max(...t) - Math.min(...t))); });
        });
        test('#' + id + ': the fire stays in one piece, with its dark red line all around', [id], function () {
            const w = make(id), l = layer(w, 'flame'), base = new Set(spots(Behind.hats.Flames).filter(function (p) { return p[1] >= 15; }).map(String));
            each(function (step) {
                const at = shown(l, step), now = all(l, step);
                assert.strictEqual(pieces(now).length, 1, 'step ' + step);
                now.forEach(function (s) {
                    const open = [[1, 0], [-1, 0], [0, -1], [0, 1]].some(function (d) { return !at(s.x + d[0], s.y + d[1]) && !base.has((s.x + d[0]) + ',' + (s.y + d[1])) && !(d[1] === 1 && s.y === 14); });
                    if (open) assert.strictEqual(hex(s.c), '#bf0000', 'step ' + step + ' at ' + s.x + ',' + s.y);
                });
            });
        });
        test('#' + id + ': the fire stays on the head', [id], function () {
            const w = make(id), l = layer(w, 'flame'), foot = function (at) { const xs = []; for (let x = 36; x < 70; x++) if (at(x, 14)) xs.push(x); return xs; };
            const rest = foot(function (x, y) { return spots(Behind.hats.Flames).some(function (p) { return p[0] === x && p[1] === y; }); });
            each(function (step) {
                const now = foot(shown(l, step));
                assert.ok(Math.abs(now[0] - rest[0]) <= 1 && Math.abs(now[now.length - 1] - rest[rest.length - 1]) <= 1, 'step ' + step + ': ' + now[0] + ' to ' + now[now.length - 1]);
            });
        });
    });
    test('a few sparks fly up', [2442], function () {
        const l = layer(make(2442), 'sparks'), most = [];
        let seenAny = 0;
        each(function (step) {
            const now = all(l, step);
            now.forEach(function (s) { assert.ok(HAT_COLOURS.Flames.includes(s.c), hex(s.c)); });
            pieces(now).forEach(function (p) { assert.ok(p.length <= 2, 'a spark of ' + p.length + ' spots'); });
            most.push(now.length);
            if (now.length) seenAny++;
        });
        assert.ok(Math.max(...most) <= 4, Math.max(...most) + ' at once');
        assert.ok(seenAny >= STEPS / 3, 'only ' + seenAny * STEP + ' ms with a spark');
    });
};

/* ---------- halo ---------- */

groups.halo = function () {
    [1348, 1145, 4378, 1160].forEach(function (id) {
        test('#' + id + ': the halo floats up and down slowly, in its own shape', [id], function () {
            const l = layer(make(id), 'halo'), rest = spots(Behind.hats.Halo).map(String).sort(), up = [];
            each(function (step) {
                const now = all(l, step), top = Math.min(...now.map(function (s) { return s.y; }));
                now.forEach(function (s) { assert.ok(HAT_COLOURS.Halo.includes(s.c) && s.a === 255, hex(s.c)); });
                assert.deepStrictEqual(now.map(function (s) { return s.x + ',' + (s.y - top + 3); }).sort(), rest, 'step ' + step);
                up.push(3 - top);
            });
            assert.strictEqual(Math.min(...up), 0);
            assert.strictEqual(Math.max(...up), 2);
            up.forEach(function (u, i) { assert.ok(Math.abs(u - up[(i + 1) % STEPS]) <= 1, 'it jumps'); });
            [0, 1, 2].forEach(function (u) { up.forEach(function (v, i) { if (v === u && up[(i + STEPS - 1) % STEPS] !== u) { let n = 0; while (up[(i + n) % STEPS] === u) n++; assert.ok(n * STEP >= 300, 'only ' + n * STEP + ' ms at ' + u); } }); });
        });
        test('#' + id + ': a shine goes round the halo', [id], function () {
            const l = layer(make(id), 'halo'), angles = [], places = new Set();
            each(function (step) {
                const now = all(l, step), top = Math.min(...now.map(function (s) { return s.y; })), white = now.filter(function (s) { return s.c === 0xfcfcfc; });
                assert.ok(white.length >= 6 && white.length <= 30, white.length + ' white spots at step ' + step);
                white.forEach(function (s) { places.add(s.x + ',' + (s.y - top)); });
                /* the middle of the biggest piece of shine, as an angle around the middle of the halo */
                const big = pieces(white).sort(function (a, b) { return b.length - a.length; })[0];
                angles.push(Math.atan2((average(big.map(function (s) { return s.y - top + 3; })) - 9) * 3, average(big.map(function (s) { return s.x; })) - 42.6));
            });
            assert.ok(places.size >= 40, 'the shine comes to ' + places.size + ' places');
            /* once round, always the same way */
            let turned = 0;
            angles.forEach(function (a, i) { let d = angles[(i + 1) % STEPS] - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; turned += d; });
            assert.ok(Math.abs(Math.abs(turned) - 2 * Math.PI) < 0.01, 'it turned ' + (turned / 2 / Math.PI).toFixed(2) + ' times');
        });
    });
    test('the ground shows through the hole of the halo, wherever it floats', [1348], function () {
        const w = make(1348);
        each(function (step) {
            const now = moment.of({ set: w.set, layers: w.fx.layers }, 'right', 'idle', 0, step * STEP);
            assert.deepStrictEqual(pixel(w.set, now, 43, 8), [0, 0, 0, 0], 'step ' + step);
        });
    });
};

/* ---------- hologram ---------- */

groups.holo = function () {
    [8429, 9105, 5522, 9659, 1378].forEach(function (id) {
        const isStill = function (w, l, step) { const at = shown(l, step); return spots(Behind.hats['Hologram Hat']).every(function (p) { const s = at(p[0], p[1]); return s && s.a === 255 && s.c === w.art[p[1] * 100 + p[0]]; }) && all(l, step).length === spots(Behind.hats['Hologram Hat']).length; };
        test('#' + id + ': short glitches, then calm for a moment', [id], function () {
            const w = make(id), l = layer(w, 'hologram'), still = [];
            each(function (step) { still.push(isStill(w, l, step)); });
            assert.ok(longest(still, function (s) { return s; }) >= 1000, 'calm for ' + longest(still, function (s) { return s; }) + ' ms');
            const glitch = longest(still, function (s) { return !s; });
            assert.ok(glitch >= 300 && glitch <= 900, 'a glitch of ' + glitch + ' ms');
        });
        test('#' + id + ': sideways jumps, colour split and flicker, and the hat never disappears', [id], function () {
            const w = make(id), l = layer(w, 'hologram'), shape = spots(Behind.hats['Hologram Hat']), found = { jump: 0, split: 0, weak: 0 };
            const lefts = function (list) { const m = {}; list.forEach(function (p) { m[p[1]] = Math.min(p[0], m[p[1]] === undefined ? 99 : m[p[1]]); }); return m; };
            const rest = lefts(shape);
            each(function (step) {
                const now = all(l, step), own = now.filter(function (s) { return HAT_COLOURS['Hologram Hat'].includes(s.c); }), left = lefts(own.map(function (s) { return [s.x, s.y]; }));
                const moved = Object.keys(rest).map(function (y) { return left[y] - rest[y]; });
                if (new Set(moved).size >= 3) found.jump++;
                moved.forEach(function (d) { assert.ok(Math.abs(d) <= 4, 'a jump of ' + d); });
                if (now.some(function (s) { return (s.c >> 16) > 180 && (s.c >> 8 & 255) < 90; }) && now.some(function (s) { return (s.c >> 16) < 40 && (s.c >> 8 & 255) > 180; })) found.split++;
                if (own.some(function (s) { return s.a < 200; })) found.weak++;
                assert.ok(average(shape.map(function () { return 1; })) && own.reduce(function (n, s) { return n + s.a / 255; }, 0) >= shape.length * 0.6, 'step ' + step + ': only ' + own.length + ' spots left');
            });
            assert.ok(found.jump && found.split && found.weak, JSON.stringify(found));
        });
    });
};

/* ---------- laser ---------- */

/* the colours of the beams, darker or lighter at their edges */
const BEAM = { 'Laser': function (r, g, b) { return r >= g - 8 && r >= b - 8; }, 'Green Lasers': function (r, g, b) { return g >= r - 8 && g >= b - 8; } };

/* is this spot the glow of a beam: see-through in one of its measured colours (sparks have those of the beam itself) */
function isGlow(w, s) {
    return s.a < 255 && Parts.glass[w.traits.Eyes].slice(0, 4).some(function (g) { return g.strength < 0.7 && g.colour.every(function (v, k) { return Math.abs(v - (s.c >> 16 - 8 * k & 255)) <= 2; }); });
}

/* between the two green beams, right where the second comes out from behind the head: there their glow gets weaker */
function atHead(x, y) { return y > 13 && y < 16 && x + y > 73 && x + y < 76; }

groups.laser = function () {
    /* how far the solid part of the beam reaches, from the eye on, and the time that takes */
    const reach = function (w, l, step) {
        const red = w.traits.Eyes === 'Laser', at = shown(l, step), far = all(l, step).filter(function (s) {
            /* its middle line; a spark is alone */
            return s.a === 255 && (red ? s.y === 29 : s.x + s.y === 71 && [at(s.x - 1, s.y), at(s.x + 1, s.y)].every(function (n) { return n && n.a === 255; }));
        }).map(function (s) { return red ? s.x : 29 - s.y; }).sort(function (a, b) { return a - b; });
        let end = red ? 44 : 0;
        far.forEach(function (v) { if (v <= end + 1) end = Math.max(end, v); });
        return far.length ? red ? end - 44 : end : -1;
    };
    [2076, 6144, 3644, 2883, 9789, 5771, 6759].forEach(function (id) {
        const title = '#' + id + ' (' + (P.have(id) ? P.whale(id).traits.Eyes : '') + ')';
        test(title + ': normal eyes, tiny beam, longer, almost full, full, and quickly back', [id], function () {
            const w = make(id), l = layer(w, 'laser'), lengths = [];
            each(function (step) { lengths.push(reach(w, l, step)); });
            /* the same length in a row is one picture: [length, ms] from the start of the first shot */
            const start = lengths.findIndex(function (v, i) { return v >= 0 && lengths[(i + STEPS - 1) % STEPS] < 0; }), film = [];
            assert.ok(start >= 0, 'it never shoots');
            for (let k = 0; k < STEPS; k++) {
                const v = lengths[(start + k) % STEPS], last = film[film.length - 1];
                if (last && last[0] === v) last[1] += STEP; else film.push([v, STEP]);
            }
            const shot = film.slice(0, film.length / 2), full = Math.max(...lengths);
            assert.deepStrictEqual(film.slice(film.length / 2), shot, 'two shots, both the same');
            assert.strictEqual(shot.length, 7, JSON.stringify(shot));
            const out = shot.slice(0, 4), back = shot.slice(4, 6), rest = shot[6];
            assert.deepStrictEqual(out.slice(0, 3).map(function (s) { return s[1]; }), [150, 150, 150]);
            assert.ok(out[3][1] >= 150 && out[3][1] <= 300, 'full for ' + out[3][1] + ' ms');
            assert.ok(out[0][0] < full * 0.3 && out[1][0] > full * 0.35 && out[1][0] < full * 0.6 && out[2][0] > full * 0.6 && out[2][0] < full && out[3][0] === full, JSON.stringify(shot));
            assert.ok(back[0][1] + back[1][1] <= 150 && back[0][0] < full && back[1][0] < back[0][0], 'back in: ' + JSON.stringify(back));
            assert.ok(rest[0] === -1 && rest[1] >= 850 && rest[1] <= 1100, 'rest: ' + JSON.stringify(rest));
        });
        test(title + ': shoots like on the official picture and keeps its colour', [id], function () {
            const w = make(id), l = layer(w, 'laser'), red = w.traits.Eyes === 'Laser', inBeam = new Set(spots(Behind.beams[w.traits.Eyes]).map(String)), mine = BEAM[w.traits.Eyes];
            let far = red ? 0 : 99;
            each(function (step) {
                all(l, step).forEach(function (s) {
                    far = red ? Math.max(far, s.x) : Math.min(far, s.y);
                    if (inBeam.has(s.x + ',' + s.y) && s.c === w.art[s.y * 100 + s.x]) return;       /* as on the picture */
                    assert.ok(mine(s.c >> 16, s.c >> 8 & 255, s.c & 255), hex(s.c) + ' at ' + s.x + ',' + s.y);
                });
            });
            assert.ok(red ? far >= 98 : far <= 1, 'it reaches ' + far);
        });
        test(title + ': its glow is never stronger than on the official picture', [id], function () {
            const w = make(id), l = layer(w, 'laser'), whole = Walk.cutOut(w.art, w.traits, true);
            let seen = 0;
            each(function (step) {
                all(l, step).forEach(function (s) {
                    const i = s.y * 100 + s.x, there = s.y >= 0 && s.x < 100 ? whole[i] >>> 24 : 0;
                    /* the glow in the open air; in the top two rows the picture ends, and its glow with it */
                    if (there === 255 || !isGlow(w, s) || s.y < 2 || s.x >= 100 || w.fx.art[i] !== w.background || atHead(s.x, s.y)) return;
                    seen++;
                    assert.ok(s.a <= there + 3, 'step ' + step + ': ' + s.a + ' instead of ' + there + ' at ' + s.x + ',' + s.y);
                });
            });
            assert.ok(seen > 200, 'only ' + seen + ' spots of glow');
        });
        test(title + ': it never gets wider than on the official picture', [id], function () {
            const w = make(id), l = layer(w, 'laser'), inBeam = new Set(spots(Behind.beams[w.traits.Eyes]).map(String));
            each(function (step) {
                all(l, step).forEach(function (s) {
                    if (isGlow(w, s) && s.x < 100 && s.y >= 0) assert.ok(inBeam.has(s.x + ',' + s.y), 'step ' + step + ': its glow is at ' + s.x + ',' + s.y);
                });
            });
        });
        test(title + ': sparks at the tip when the beam is full, and only then', [id], function () {
            const w = make(id), l = layer(w, 'laser'), red = w.traits.Eyes === 'Laser', seenAt = [];
            each(function (step) {
                /* spots that do not touch the beam, near where it ends */
                const loose = pieces(all(l, step)).sort(function (a, b) { return b.length - a.length; }).slice(1).flat();
                const atTip = loose.filter(function (s) { return red ? s.x >= 92 : s.y <= 12; });
                seenAt.push(atTip.length);
                assert.ok(atTip.length <= 14, atTip.length + ' sparks');
            });
            const lit = seenAt.filter(Boolean).length * STEP;
            assert.ok(lit >= 300 && lit <= 700, 'sparks for ' + lit + ' ms');
            each(function (step) { if (reach(w, l, step) < 0) assert.strictEqual(seenAt[step], 0); });
        });
        test(title + ': nothing of the normal eye shows behind the beam', [id], function () {
            const w = make(id), l = layer(w, 'laser'), eye = Behind.eye.flatMap(function (tone) { return spots(tone.shape); });
            each(function (step) {
                if (l.show[step] < 0) return;
                const at = shown(l, step);
                eye.forEach(function (p) { const s = at(p[0], p[1]); assert.ok(s && s.a === 255, 'step ' + step + ' at ' + p); });
            });
        });
    });
    /* #9789 has nothing on its head, so there the beam and its glow are easy to read */
    [5121, 6773, 7727, 8766].forEach(function (id) {
        test('#' + id + ': beside a hat that moves the beam looks the same as without a hat, also with less motion', [id, 9789], function () {
            const w = make(id), like = make(9789);
            [false, true].forEach(function (calm) {
                let seen = 0;
                each(function (step) {
                    const mine = shown(layer(w, 'laser'), step, calm), theirs = shown(layer(like, 'laser'), step, calm);
                    for (let y = 0; y < 26; y++) for (let x = 44; x < 100; x++) {
                        const i = y * 100 + x, p = mine(x, y) || { c: 0, a: 0 }, q = theirs(x, y) || { c: 0, a: 0 };
                        if (w.fx.art[i] !== w.background || like.fx.art[i] !== like.background || atHead(x, y)) continue;       /* only over the open air */
                        if (q.a) seen++;
                        assert.ok(Math.abs(p.a - q.a) <= 10, (calm ? 'less motion, ' : '') + 'step ' + step + ': ' + x + ',' + y + ' is ' + p.a + ' strong instead of ' + q.a);
                    }
                });
                assert.ok(seen > 2000, 'only ' + seen + ' spots of the beam in the open air');
            });
        });
    });
    [9789, 2883, 8404, 5121, 6773, 7727, 8766].forEach(function (id) {
        test('#' + id + ': the second green beam comes out from behind the head, not on it', [id], function () {
            const w = make(id), l = layer(w, 'laser');
            each(function (step) {
                /* on the head there is only the first beam: its round tip goes up to x + y = 74, its glow up to 76 */
                all(l, step).forEach(function (s) {
                    const i = s.y * 100 + s.x, sum = s.x + s.y;
                    if (s.y >= 0 && s.y < 26 && Walk.body[i] && sum > (s.a === 255 ? 74 : 76) && sum <= 90 && w.art[i] !== s.c) assert.fail('step ' + step + ': a beam on the head at ' + s.x + ',' + s.y);
                });
            });
        });
    });
};

/* ---------- front ---------- */

groups.front = function () {
    /* whales with goggles, glasses or a mask in front of their hat; for one also the band beside it, that a jump could cover */
    const WORN = { 159: '', 3108: '', 4218: '', 4950: '', 6168: '', 60: '', 8423: '', 2160: '', 7942: '', 2437: '', 5359: '16:58-59;17:56-57' };
    Object.keys(WORN).map(Number).forEach(function (id) {
        test('#' + id + ': what is in front of the hat stays in front', [id], function () {
            const w = make(id), official = Walk.frames(w.art, w.traits);
            const worn = spots(Behind.hats[w.traits.Hat]).filter(function (p) { return isInFront(w, p[0], p[1]); }).concat(WORN[id] ? spots(WORN[id]) : []);
            assert.ok(worn.length, 'nothing in front of it?');
            each(function (step) {
                const now = moment.of({ set: w.set, layers: w.fx.layers }, 'right', 'idle', 0, step * STEP);
                worn.forEach(function (p) { assert.ok(alike(pixel(w.set, now, p[0], p[1]), pixel(official, official.idle.right[0], p[0], p[1]), 2), 'step ' + step + ' at ' + p); });
            });
        });
    });
};

/* ---------- calm ---------- */

groups.calm = function () {
    test('less motion: no smoke and no sparks', [300, 973, 2442], function () {
        [[300, 'smoke'], [973, 'smoke'], [2442, 'sparks']].forEach(function (one) { assert.ok(layer(make(one[0]), one[1]).calm.every(function (n) { return n < 0; }), one[1]); });
    });
    test('less motion: nothing changes its shape or its place', [300, 973, 2442, 1348, 8429, 2076, 2883], function () {
        [300, 973, 2442, 1348, 8429, 2076, 2883].forEach(function (id) {
            make(id).fx.layers.forEach(function (l) {
                const outlines = new Set();
                each(function (step) { outlines.add(l.name === 'ember' ? 'same' : all(l, step, true).map(function (s) { return s.x + ',' + s.y; }).join(' ')); });
                assert.strictEqual(outlines.size, 1, '#' + id + ' ' + l.name);
            });
        });
    });
    test('less motion: every look stays for at least 300 ms', ALL, function () {
        ALL.forEach(function (id) {
            make(id).fx.layers.forEach(function (l) {
                l.calm.forEach(function (n, i) {
                    if (l.calm[(i + STEPS - 1) % STEPS] === n) return;
                    let long = 1;
                    while (l.calm[(i + long) % STEPS] === n) long++;
                    assert.ok(long * STEP >= 300, '#' + id + ' ' + l.name + ': ' + long * STEP + ' ms');
                });
            });
        });
    });
    test('less motion: laser whales look like their official picture all the time', [2076, 2883], function () {
        [2076, 2883].forEach(function (id) {
            const w = make(id), official = Walk.frames(w.art, w.traits);
            [0, 1000, 2500].forEach(function (clock) {
                const now = moment.of({ set: w.set, layers: w.fx.layers }, 'right', 'idle', 0, clock, true);
                for (let y = 0; y < 100; y++) for (let x = 0; x < 100; x++) assert.ok(alike(pixel(w.set, now, x, y), pixel(official, official.idle.right[0], x, y), 3), '#' + id + ' at ' + x + ',' + y);
            });
        });
    });
};

/* ---------- every ----------
   problems(whale) is also used by the big check on all whales (originals/whale-test/check-all). */

function problems(w) {
    const found = [], W = w.set.w, H = w.set.h;

    /* everything stays inside the finished frame, wherever the head goes */
    w.fx.layers.forEach(function (l) {
        const out = l.pictures.some(function (p) {
            let x0 = l.w, x1 = -1, y0 = l.h, y1 = -1;
            for (let i = 3; i < p.length; i += 4) if (p[i]) { const k = i >> 2, x = k % l.w, y = Math.floor(k / l.w); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
            return x1 >= 0 && ['idle', 'walk'].some(function (move) {
                return w.set[move].head.some(function (at, n) { const p0 = Effects.place(l, w.set, 'right', move, n); return p0[0] + x0 < 0 || p0[1] + y0 < 0 || p0[0] + x1 >= W || p0[1] + y1 >= H; });
            });
        });
        if (out) found.push(l.name + ' leaves the frame');
    });

    /* No fast full flashing: count how often in one second a good part of the head gets brighter and darker again.
       The advice for web pages is at most three times. */
    const HEAD = 35 * 40, part = HEAD / 4;
    w.fx.layers.forEach(function (l) {
        const levels = [];
        each(function (step) { levels.push(all(l, step).map(function (s) { return [s.y * 200 + s.x, light(s.c) * s.a / 255 / 255]; })); });
        const jumps = levels.map(function (now, step) {
            const before = new Map(levels[(step + STEPS - 1) % STEPS]), spotsNow = new Map(now);
            let up = 0, down = 0;
            new Set([...before.keys(), ...spotsNow.keys()]).forEach(function (k) { const d = (spotsNow.get(k) || 0) - (before.get(k) || 0); if (d > 0.1) up++; if (d < -0.1) down++; });
            return up >= part ? 1 : down >= part ? -1 : 0;
        });
        for (let from = 0; from < STEPS; from++) {
            let flashes = 0, last = 0;
            for (let k = 0; k < 1000 / STEP; k++) { const j = jumps[(from + k) % STEPS]; if (j && j !== last) { flashes++; last = j; } }
            if (flashes > 6) { found.push(l.name + ' flashes more than three times a second'); break; }
        }
    });

    /* left is the mirror image, and a loop has few enough colours for a GIF (256 with the empty one) */
    const colours = new Set(), blend = function (p, i) { const a = p[i + 3] / 255; return [16, 8, 0].map(function (s, k) { return Math.round(p[i + k] * a + (w.background >> s & 255) * (1 - a)); }).join(','); };
    const writing = ['Basketball', 'Rockstar'].includes(w.traits.Outfit) || ['Bag Holder', 'Money Bags'].includes(w.traits.Fin);
    let mirrored = true;
    for (let step = 0; step < STEPS; step += 1) {
        const right = moment.of({ set: w.set, layers: w.fx.layers }, 'right', 'walk', step * STEP, step * STEP);
        for (let i = 0; i < right.length; i += 4) if (right[i + 3]) colours.add(blend(right, i));
        if (step % 9 || writing) continue;
        const left = moment.of({ set: w.set, layers: w.fx.layers }, 'left', 'walk', step * STEP, step * STEP);
        for (let y = 0; y < H && mirrored; y++) for (let x = 0; x < W && mirrored; x++) for (let k = 0; k < 4; k++) if (right[(y * W + x) * 4 + k] !== left[(y * W + W - 1 - x) * 4 + k]) mirrored = false;
    }
    if (!mirrored) found.push('left is not the mirror image');
    if (colours.size > 255) found.push('too many colours for a GIF');

    /* at rest nothing of a beam is left */
    if (w.traits.Eyes in Behind.beams) {
        const glow = spots(Behind.beams[w.traits.Eyes]).filter(function (p) { const c = w.fx.art[p[1] * 100 + p[0]]; return [0xeb420a, 0xfcd768, 0xfcf8e2, 0xa7ed00].includes(c); });
        if (glow.length > 3) found.push('a rest of the beam');
    }
    return found;
}

groups.every = function () {
    const MOVES = { Hat: ['Flames', 'Halo', 'Hologram Hat'], Eyes: ['Laser', 'Green Lasers'], Mouth: ['Pipe', 'Cigar', 'Unshaved Cigar'] };
    const ids = P.all().filter(function (id) { const t = P.whale(id).traits; return Object.keys(MOVES).some(function (kind) { return MOVES[kind].includes(t[kind]); }); });
    test('all ' + ids.length + ' whales here: inside the frame, no fast flashing, left is the mirror image, fit for a GIF', [], function () {
        assert.ok(ids.length, 'no pictures');
        const wrong = ids.map(function (id) { return [id, problems(build(P.whale(id)))]; }).filter(function (one) { return one[1].length; });
        assert.deepStrictEqual(wrong.slice(0, 5), [], wrong.length + ' whales: ' + JSON.stringify(wrong.slice(0, 5)));
    });
    test('the eight traits move, and no others', [300, 973, 1, 2442, 1348, 8429, 2076, 2883, 1188], function () {
        const names = function (id) { return make(id).fx.layers.map(function (l) { return l.name; }); };
        assert.deepStrictEqual([300, 973, 1, 2442, 1348, 8429, 2076, 2883, 1188].map(names),
            [['ember', 'smoke'], ['ember', 'smoke'], ['ember', 'smoke'], ['flame', 'sparks'], ['halo'], ['hologram'], ['laser'], ['laser'], []]);
    });
};

module.exports = { problems: problems, build: build };

if (require.main === module) {
    const asked = process.argv.slice(2);
    Object.keys(groups).filter(function (name) { return !asked.length || asked.includes(name); }).forEach(function (name) { groups[name](); });
    console.log(passed + ' passed, ' + failed + ' failed, ' + skipped + ' skipped');
    if (failed) process.exit(1);
}
