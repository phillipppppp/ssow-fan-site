/* ============================================================
   Whale World — tests for the walking whales.

       node tools/test-world-whales.js              everything
       node tools/test-world-whales.js bot          one group

   The pictures come from tools/world-pictures.js and stay in
   originals/ (git-ignored). A group whose pictures aren't on this
   computer is skipped, and says so.

     reference  the walk is the owner's walk: legs, arms and bounce, step by step
     clothes a dress, a robe or a coat hangs over the legs in one piece
     cape    the cape hangs over the arms, and ends at the ground
     held    what a whale holds goes through its fist and swings along, whole
     writing what stands on clothes and bags can be read on every step, both ways
     bands   hems, bands, cuffs and sleeves go straight across a bent leg or arm, in one piece
     bot     a standing whale breathes like in the Whale Fetcher bot, except beside the arms
     holes   the ground shows through a halo, a hoop and a crown
     still   a standing whale looks exactly like its official picture
     arms    the body and the shoulders stay whole between the swinging arms
     edges   the dark line around a whale stays closed, also in clothes wider than the bare whale
     colours no step shows a colour that is not in the picture
     head    what hangs from the head moves with it, in one piece
     glass   the ground shows through glass and glow, laser beams fade out
     left    walking left is the mirror image, but writing still reads right
     whole   no loose pixels, cracks or specks in any frame
   ============================================================ */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const P = require('./world-pictures.js');
const Walk = require('../world/whale-walk.js');
const Parts = require('../world/whale-parts.js');
const Poses = require('./world-poses.js');

const groups = {};
let passed = 0, failed = 0, skipped = 0;

function test(name, needs, run) {
    const missing = needs.filter(function (id) { return !P.have(id); });
    if (missing.length) { skipped++; console.log('skip  ' + name + ' (no picture of ' + missing.join(', ') + ')'); return; }
    try { run(); passed++; console.log('ok    ' + name); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e.message).split('\n').slice(0, 6).join('\n        ')); }
}

function hex(c) { return '#' + c.toString(16).padStart(6, '0'); }

/* Spots are always given as on the official picture, x and y from 0 to 99. A finished
   frame has some room around that, so there can be more below 0 and above 99; the feet
   say where the picture is in the frame. On a frame that looks left, spot x of the
   picture is at 99 - x. */
function index(set, x, y) {
    const X = x + set.feet.x - 49, Y = y + set.feet.y - 100;
    return X < 0 || Y < 0 || X >= set.w || Y >= set.h ? -1 : (Y * set.w + X) * 4;
}

/* one spot of a finished frame: null when see-through, else 0xRRGGBB */
function pixel(set, frame, x, y) {
    const i = index(set, x, y);
    return i < 0 || frame[i + 3] === 0 ? null : (frame[i] << 16) | (frame[i + 1] << 8) | frame[i + 2];
}

/* all spots of a frame */
function eachSpot(set, run) {
    for (let y = 100 - set.feet.y; y < 100 - set.feet.y + set.h; y++) for (let x = 49 - set.feet.x; x < 49 - set.feet.x + set.w; x++) run(x, y);
}

/* rows like "66:25-35,40" (row 66, columns 25 to 35 and 40): run(x, y) for every spot */
function eachIn(rows, run) {
    rows.split(';').forEach(function (row) {
        const parts = row.split(':');
        parts[1].split(',').forEach(function (part) {
            const ends = part.split('-').map(Number);
            for (let x = ends[0]; x <= ends[ends.length - 1]; x++) run(x, Number(parts[0]));
        });
    });
}

/* the six steps as they are drawn in tools/world-poses.js. DROP: how far the body is
   below its standing height; NOD: how far the head goes forward; HAND and FAR_HAND: how far
   the hands are from their standing place on the body; limb(n, name, x, y): is spot x, y of
   step n part of this arm or leg? */
const DROP = [1, 2, 1, 1, 2, 1], NOD = [1, 1, 0, 0, 0, 0];
const HAND = Poses.STEPS.map(function (step) { return step.hand; });
const FAR_HAND = Poses.STEPS.map(function (step) { return step.farHand; });
const LIMBS = Poses.STEPS.map(function (step) {
    const out = {};
    ['nearLeg', 'farLeg', 'nearArm', 'farArm'].forEach(function (name) { out[name] = Poses.drawing(step[name]); });
    return out;
});
function limb(n, name, x, y) { return LIMBS[n][name].has(x, /Arm/.test(name) ? y - DROP[n] : y); }

/* every step of a whale that walks to the right: run(at, n), at(x, y) is a colour or null */
function eachStep(id, run) {
    const w = P.whale(id), set = Walk.frames(w.art, w.traits);
    set.walk.right.forEach(function (frame, n) { run(function (x, y) { return pixel(set, frame, x, y); }, n, w, frame, set); });
}

/* ---------- reference: the owner's walk, step by step ----------
   walk-reference.gif shows whale #5172 with the walk that every whale should
   have. It stays in originals/ and is never published. The outline of each
   step must be the same; a few spots may differ where ours is tidier. */
groups.reference = function () {
    const file = path.join(P.DIR, 'walk-reference.gif');
    if (!fs.existsSync(file)) { skipped++; console.log('skip  reference (no ' + file + ')'); return; }
    const gif = P.readGif(fs.readFileSync(file));
    const each = function (run) {
        const w = P.whale(5172), set = Walk.frames(w.art, w.traits);
        assert.strictEqual(gif.frames.length, set.walk.right.length);
        gif.frames.forEach(function (frame, n) {
            run(function (x, y) { return pixel(set, set.walk.right[n], x, y); },
                function (x, y) { const c = frame.rgb[y * gif.w + x]; return c < 0 ? null : c; }, n, w.art);
        });
    };
    /* spots of an area where only one of the two shows the whale */
    const unlikeIn = function (ours, theirs, x0, x1, y0, y1) {
        const spots = [];
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if ((ours(x, y) === null) !== (theirs(x, y) === null)) spots.push(x + ',' + y);
        return spots;
    };
    test('#5172 has the reference\'s speed', [5172], function () {
        const w = P.whale(5172), set = Walk.frames(w.art, w.traits);
        gif.frames.forEach(function (f) { assert.strictEqual(f.ms, set.walk.ms); });
    });
    test('#5172 bounces like the reference: 1 lower than standing, 2 on steps 2 and 5', [5172], function () {
        each(function (ours, theirs, n, art) {
            /* the two crosses on the vest */
            for (let y = 57; y <= 63; y++) {
                for (let x = 44; x <= 61; x++) {
                    if (art[y * 100 + x] === 0xa7ed00 || theirs(x, y + DROP[n]) >> 8 > 0x4000) continue;
                    assert.strictEqual(hex(ours(x, y + DROP[n]) || 0), hex(art[y * 100 + x]), 'step ' + (n + 1) + ' at ' + x + ',' + (y + DROP[n]));
                }
            }
        });
    });
    test('#5172 nods like the reference: the head 1 forward on steps 1 and 2', [5172], function () {
        /* the head of the reference is drawn a little larger, so it is never exactly the same */
        each(function (ours, theirs, n, art) {
            const unlike = function (get) {
                let count = 0;
                for (let y = 0; y < 44; y++) {
                    for (let x = 20; x < 80; x++) {
                        const a = get(x, y + DROP[n]), b = theirs(x, y + DROP[n]);
                        if (a === null || b === null ? a !== b : [16, 8, 0].reduce(function (sum, s) { return sum + Math.abs((a >> s & 255) - (b >> s & 255)); }, 0) > 40) count++;
                    }
                }
                return count;
            };
            const best = unlike(function (x, y) { const c = art[(y - DROP[n]) * 100 + x - NOD[n]]; return c === art[0] ? null : c; }), is = unlike(ours);
            assert.ok(is <= best + 5, 'step ' + (n + 1) + ': ' + is + ' spots unlike the reference, ' + best + ' with the right nod');
        });
    });
    test('#5172 has the legs of the reference on every step', [5172], function () {
        each(function (ours, theirs, n) {
            const spots = unlikeIn(ours, theirs, 30, 70, 82 + DROP[n], 99);
            assert.ok(spots.length <= 3, 'step ' + (n + 1) + ': ' + spots.length + ' spots differ: ' + spots.slice(0, 10).join(' '));
        });
    });
    test('#5172 swings its arms like the reference on every step', [5172], function () {
        each(function (ours, theirs, n) {
            const spots = unlikeIn(ours, theirs, 20, 36, 50, 81).concat(unlikeIn(ours, theirs, 62, 76, 50, 81));
            assert.ok(spots.length <= 12, 'step ' + (n + 1) + ': ' + spots.length + ' spots differ: ' + spots.slice(0, 10).join(' '));
        });
    });
};

/* ---------- clothes: a dress, a robe or a coat hangs over the legs ----------
   Each outfit is the same drawing on every whale, so the cloth can be told by its
   colours. Rows from 82 on are below the hands. */
const CLOTH = {
    'Actress': [0xbf0000, 0xff2245, 0xff8f8f, 0xe70025], 'Sun Dress': [0x915816, 0xebb70a, 0xff8f8f, 0xff2245],
    'Tech CEO': [0xa9720c, 0xeea011, 0xebb70a, 0xd38e0f], 'Philosopher': [0x585651, 0xefefef],
    'Caveman': [0x49252f, 0x793d4e, 0xb15c51, 0xa05248, 0x62323f], 'Crusader': [0x62507e, 0xc3cbdb, 0xa096d1],
    'Play Boy': [0x990000, 0xff2245, 0xe70025, 0xbf0000, 0xa50000], 'Doctor': [0x3b4963, 0xfcfcfc, 0xc3cbdb, 0x453c3c],
    'Barista': [0x4ab907, 0x0a5d45, 0x053f3e, 0x3c9d16]
};
groups.clothes = function () {
    /* the last number is the last row of the hem */
    [[475, 'dress', 90], [6613, 'dress', 90], [42, 'dress', 90], [125, 'sun dress', 87], [1859, 'sun dress', 87], [1707, 'robe', 87], [3351, 'toga', 87], [778, 'toga', 87], [1379, 'fur', 85],
        [1439, 'tabard', 87], [2152, 'robe', 87], [2044, 'robe', 87], [742, 'coat', 88], [3021, 'coat', 88], [458, 'apron', 89]].forEach(function (one) {
        const id = one[0], hem = one[2];
        const cloth = function (w) { const own = CLOTH[w.traits.Outfit]; return function (c) { return own.includes(c); }; };
        test('#' + id + ' (' + one[1] + ') the cloth keeps its pattern on every step', [id], function () {
            const still = standing(id);
            eachStep(id, function (at, n, w) {
                const is = cloth(w);
                for (let y = 82; y <= hem; y++) {
                    for (let x = 34; x <= 66; x++) {
                        /* its outline moves out where a leg pushes it, so the outline itself may become cloth */
                        if (!is(still(x, y)) || !is(still(x - 1, y)) || !is(still(x + 1, y))) continue;
                        assert.strictEqual(hex(at(x, y + DROP[n]) || 0), hex(still(x, y)), 'step ' + (n + 1) + ' at ' + x + ',' + (y + DROP[n]));
                    }
                }
            });
        });
        test('#' + id + ' (' + one[1] + ') no leg shows beside the cloth, and the ground not through it', [id], function () {
            const still = standing(id);
            const row = function (at, y) {
                const xs = [];
                for (let x = 25; x <= 75; x++) if (at(x, y) !== null) xs.push(x);
                return xs;
            };
            eachStep(id, function (at, n, w) {
                const is = cloth(w);
                for (let y = 82; y <= hem; y++) {
                    const was = row(still, y), now = row(at, y + DROP[n]), where = 'step ' + (n + 1) + ' row ' + (y + DROP[n]) + ': ';
                    if (is(still(was[0], y))) assert.ok(is(at(now[0], y + DROP[n])), where + hex(at(now[0], y + DROP[n])) + ' left of the cloth, at ' + now[0]);
                    if (is(still(was[was.length - 1], y))) assert.ok(is(at(now[now.length - 1], y + DROP[n])), where + hex(at(now[now.length - 1], y + DROP[n])) + ' right of the cloth, at ' + now[now.length - 1]);
                    const whole = was.every(function (x) { return is(still(x, y)); }) && was[was.length - 1] - was[0] === was.length - 1;
                    if (whole) assert.strictEqual(now[now.length - 1] - now[0], now.length - 1, where + 'the ground shows through the cloth');
                }
            });
        });
        test('#' + id + ' (' + one[1] + ') its sides are smooth: no dent, and no corner that sticks out', [id], function () {
            const still = standing(id);
            eachStep(id, function (at, n, w) {
                const is = cloth(w);
                [1, -1].forEach(function (way) {
                    /* the side of the cloth, row by row, as far as it goes around the leg */
                    const side = [];
                    for (let y = 82; y <= hem; y++) {
                        const ends = [still, at].map(function (get, k) {
                            let x = way > 0 ? 25 : 75;
                            while (get(x, y + k * DROP[n]) === null) x += way;
                            return x;
                        });
                        if (!is(still(ends[0], y))) break;
                        side.push(ends[1] * way);
                    }
                    side.forEach(function (x, k) {
                        for (let a = 0; a < k; a++) {
                            for (let b = k + 1; b < side.length; b++) {
                                const line = side[a] + (side[b] - side[a]) * (k - a) / (b - a);
                                assert.ok(x <= line + 1.01, 'step ' + (n + 1) + ', row ' + (82 + k + DROP[n]) + ' on the ' + (way > 0 ? 'left' : 'right') + ': ' + (x - line).toFixed(1) + ' inside a straight side');
                            }
                        }
                    });
                });
            });
        });
        test('#' + id + ' (' + one[1] + ') below the hem the feet take the same steps as on every whale', [id], function () {
            eachStep(id, function (at, n) {
                for (let y = hem + DROP[n] + 1; y <= 99; y++) {
                    for (let x = 25; x <= 75; x++) {
                        assert.strictEqual(at(x, y) !== null, limb(n, 'nearLeg', x, y) || limb(n, 'farLeg', x, y), 'step ' + (n + 1) + ' at ' + x + ',' + y);
                    }
                }
            });
        });
    });
    /* On the picture the second money bag hides the side of the cloth. When it swings away, the cloth
       must be there, the same as on a whale without bags. The last number is the last column: the bag
       lies on top of one more column of the apron, so what is there cannot be known. */
    [[9103, 42, 'dress', 68], [2208, 458, 'apron', 61], [6537, 1379, 'fur', 68], [1853, 1439, 'tabard', 68], [3705, 742, 'coat', 68], [7430, 778, 'toga', 68], [1417, 125, 'sun dress', 68], [1091, 1707, 'robe', 68]].forEach(function (one) {
        test('#' + one[0] + ' (Money Bags) the ' + one[2] + ' is whole beside the second bag on every step', [one[0], one[1]], function () {
            const plain = [];
            eachStep(one[1], function (at) { plain.push(at); });
            eachStep(one[0], function (at, n, w) {
                for (let y = 74 + DROP[n]; y <= 92; y++) {
                    for (let x = 50; x <= one[3]; x++) {
                        const c = plain[n](x, y);
                        if (CLOTH[w.traits.Outfit].includes(c)) assert.strictEqual(hex(at(x, y) || 0), hex(c), 'step ' + (n + 1) + ' at ' + x + ',' + y);
                    }
                }
            });
        });
    });
};

/* ---------- held: what a whale holds goes through its fist ---------- */
groups.held = function () {
    [[8694, 'Trident'], [2152, 'Trident, robe'], [475, 'Staff, dress'], [2661, 'Staff']].forEach(function (one) {
        const id = one[0];
        test('#' + id + ' (' + one[1] + ') holds all of it on every step, up to the tip', [id], function () {
            eachStep(id, function (at, n, w) {
                eachIn(Parts.items[w.traits.Fin].shape, function (x, y) {
                    const X = x + HAND[n][0], Y = y + HAND[n][1] + DROP[n];
                    if (limb(n, 'nearArm', X, Y)) return;                 /* behind the fingers */
                    assert.strictEqual(hex(at(X, Y) || 0), hex(w.art[y * 100 + x]), 'step ' + (n + 1) + ' at ' + X + ',' + Y);
                });
            });
        });
        test('#' + id + ' (' + one[1] + ') the shaft goes through the fist: behind the fingers, without a gap', [id], function () {
            eachStep(id, function (at, n, w) {
                const shaft = [], Y = 73 + HAND[n][1] + DROP[n];              /* it is on row 73, hidden from column 26 to 33 */
                for (let x = 8; x <= 95; x++) if (x < 26 || x > 33) shaft.push(w.art[7300 + x]);
                let fingers = 0;
                for (let x = 8; x <= 95; x++) {
                    const X = x + HAND[n][0], c = at(X, Y), hand = limb(n, 'nearArm', X, Y);
                    assert.ok(c !== null, 'step ' + (n + 1) + ': a gap at ' + X + ',' + Y);
                    if (!hand) assert.ok(shaft.includes(c), 'step ' + (n + 1) + ': ' + hex(c) + ' instead of the shaft at ' + X + ',' + Y);
                    if (hand && !shaft.includes(c)) fingers++;
                }
                assert.ok(fingers >= 7, 'step ' + (n + 1) + ': the shaft lies on top of the hand, only ' + fingers + ' spots of the hand are in front of it');
            });
        });
    });
    /* Where an item touches the hand on the picture, it touches it on every step: the shirt never shows between them. */
    [[5608, 'Punks Comic'], [6130, 'Punks Comic'], [6494, 'Punks Comic, cape'], [40, 'Bag Holder'], [3015, 'Bag Holder']].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') no gap opens between the hand and what it holds', [one[0]], function () {
            const w = P.whale(one[0]), item = {}, colours = new Set(), hand = Poses.drawing(Poses.STANDING.nearArm);
            eachIn(Parts.items[w.traits.Fin].shape, function (x, y) { item[x + ',' + y] = true; colours.add(w.art[y * 100 + x]); });
            let rows = 0;
            eachStep(one[0], function (at, n) {
                for (let y = 66; y <= 80; y++) {
                    let x = 20;
                    while (x < 60 && !(item[x + ',' + y] && hand.has(x - 1, y) && !item[(x - 1) + ',' + y])) x++;
                    if (x === 60) continue;                       /* here the item is not to the right of the hand */
                    rows++;
                    const X = x + HAND[n][0], Y = y + HAND[n][1] + DROP[n];
                    for (let k = 1; k <= 4 && !limb(n, 'nearArm', X - k, Y); k++) {
                        assert.ok(colours.has(at(X - k, Y)), 'step ' + (n + 1) + ' at ' + (X - k) + ',' + Y + ': ' + hex(at(X - k, Y) || 0) + ' between the hand and the item');
                    }
                }
            });
            assert.ok(rows >= 12, 'only ' + rows + ' rows looked at');
        });
    });
    /* Money Bags: the second bag hangs from the far hand. It is the first bag again, 37 columns further, with its own knot. */
    [[3395, 'trousers'], [5024, 'no clothes'], [6441, 'dress'], [8437, 'jacket']].forEach(function (one) {
        const id = one[0], knot = '69:73-75;70:72-76;71:73-77;72:73-77;73:73-77;74:73-77;75:73-76;76:74-75';
        test('#' + id + ' (Money Bags, ' + one[1] + ') the second bag moves with the far hand, with its knot', [id], function () {
            eachStep(id, function (at, n, w) {
                eachIn(knot, function (x, y) {
                    const X = x + FAR_HAND[n][0], Y = y + FAR_HAND[n][1] + DROP[n];
                    if (limb(n, 'farArm', X, Y) || X <= 63) return;                        /* behind the hand or the body */
                    assert.strictEqual(hex(at(X, Y) || 0), hex(w.art[y * 100 + x]), 'step ' + (n + 1) + ' the knot at ' + X + ',' + Y);
                });
                for (let y = 80; y <= 88; y++) {                                           /* below the hands */
                    for (let x = 16; x <= 30; x++) {
                        const X = x + 37 + FAR_HAND[n][0], Y = y + FAR_HAND[n][1] + DROP[n];
                        if (w.art[y * 100 + x] === w.art[0] || X <= 63 || limb(n, 'farArm', X, Y) || limb(n, 'farLeg', X, Y)) continue;
                        assert.strictEqual(hex(at(X, Y) || 0), hex(w.art[y * 100 + x]), 'step ' + (n + 1) + ' the bag at ' + X + ',' + Y);
                    }
                }
            });
        });
        /* on the picture the hand hides where the knot starts; on some steps it hides less */
        test('#' + id + ' (Money Bags, ' + one[1] + ') no gap opens between the far hand and the knot', [id], function () {
            const w = P.whale(id), colours = new Set();
            eachIn(Parts.items['Money Bags'].shape, function (x, y) { colours.add(w.art[y * 100 + x]); });
            eachStep(id, function (at, n) {
                [73, 73, 73, 73, 73, 74].forEach(function (left, k) {
                    const Y = 71 + k + FAR_HAND[n][1] + DROP[n];
                    for (let X = left - 1 + FAR_HAND[n][0]; X > 63 && !limb(n, 'farArm', X, Y); X--) {
                        assert.ok(colours.has(at(X, Y)), 'step ' + (n + 1) + ' at ' + X + ',' + Y + ': ' + hex(at(X, Y) || 0) + ' between the hand and the knot');
                    }
                });
            });
        });
        test('#' + id + ' (Money Bags, ' + one[1] + ') both bags hang on their hands: nothing of them floats', [id], function () {
            eachStep(id, function (at, n, w, frame, set) {
                const loose = parts(set, frame, false).filter(function (p) { return p.length < 60 && p.some(function (q) { return q[1] > 60; }); });
                assert.strictEqual(loose.length, 0, 'step ' + (n + 1) + ': ' + loose.map(function (p) { return p.slice(0, 6).join(' '); }).join(' | '));
            });
        });
    });
    /* the small jewel at the fingertips */
    [[7752, 'Jewels', [0x00fff0, 0xbf0000, 0x4ab907]], [1, 'Jewels', [0x00fff0, 0xbf0000, 0x4ab907]], [8002, 'Diamond Hands', [0x00b9ff, 0x008df0, 0x99ffee]]].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') the jewel stays at the fingertips on every step', [one[0]], function () {
            eachStep(one[0], function (at, n) {
                /* outside the arm, but touching it */
                const spots = [];
                for (let y = 66; y <= 84; y++) for (let x = 20; x <= 52; x++) if (one[2].includes(at(x, y)) && !limb(n, 'nearArm', x, y)) spots.push([x, y]);
                assert.ok(spots.length >= 5 && spots.length <= 14, 'step ' + (n + 1) + ': ' + spots.length + ' spots of it');
                assert.ok(spots.some(function (p) { return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(function (d) { return limb(n, 'nearArm', p[0] + d[0], p[1] + d[1]); }); }), 'step ' + (n + 1) + ': it floats beside the hand');
            });
        });
    });
};

/* ---------- writing: it can be read on every step, both ways ---------- */
groups.writing = function () {
    const ink = function (rows, dark) { return { rows: rows, ink: dark }; };
    const TEXT = {
        '24': Object.assign(ink(['.####.....###.', '######...####.', '##..##...####.', '....##..##.##.', '..####..##.##.', '.####..#######', '###....#######', '######.....##.', '######.....##.'], 0xfcfcfc), { x: 47, y: 57 }),
        'ROCK': Object.assign(ink(['########.#', '###.##.##.', '#.######.#'], 0xc3cbdb), { x: 50, y: 56 }),
        '$': Object.assign(ink(['..#.#..', '.######', '#.#.#..', '#.#.#..', '.#####.', '..#.#.#', '..#.#.#', '######.', '..#.#..'], 0x0a5d45), { x: 21, y: 76, held: true })
    };
    [[3015, '24'], [7752, '24'], [6996, 'ROCK'], [7010, 'ROCK'], [3015, '$'], [3395, '$'], [40, '$']].forEach(function (one) {
        test('#' + one[0] + ' the ' + one[1] + ' can be read on every step, walking right and left', [one[0]], function () {
            const w = P.whale(one[0]), set = Walk.frames(w.art, w.traits), text = TEXT[one[1]];
            const inFront = {};                                               /* the end of the bag that sticks out of the fist */
            if (!text.held && Parts.items[w.traits.Fin] && w.traits.Fin === 'Bag Holder') eachIn(Parts.items[w.traits.Fin].shape, function (x, y) { inFront[x + ',' + y] = true; });
            DROP.forEach(function (drop, n) {
                const dx = text.held ? HAND[n][0] : 0, dy = drop + (text.held ? HAND[n][1] : 0);
                const covered = function (x, y) {
                    return text.held ? limb(n, 'nearArm', x, y) : !!inFront[(x - HAND[n][0]) + ',' + (y - HAND[n][1] - drop)];
                };
                text.rows.forEach(function (row, j) {
                    row.split('').forEach(function (c, i) {
                        const y = text.y + dy + j, right = text.x + dx + i, left = 99 - (text.x + dx + row.length - 1) + i;
                        if (!covered(right, y)) assert.strictEqual(pixel(set, set.walk.right[n], right, y) === text.ink, c === '#', 'right, step ' + (n + 1) + ' at ' + right + ',' + y);
                        if (!covered(99 - left, y)) assert.strictEqual(pixel(set, set.walk.left[n], left, y) === text.ink, c === '#', 'left, step ' + (n + 1) + ' at ' + left + ',' + y);
                    });
                });
            });
        });
    });
};

/* ---------- bands: hems, bands and cuffs stay whole ----------
   On many clothes a row of the picture is a line: a hem, a band, a cuff. On a bent leg
   or arm it must still go from edge to edge in one piece, without a dent. */
groups.bands = function () {
    /* the rows that are such a line on some outfit; some are only one pixel high */
    const LINES = {
        nearLeg: [[84, 85], [85, 85], [87, 88], [90, 91], [91, 91], [93, 94]], farLeg: [[84, 85], [85, 85], [87, 88], [90, 91], [91, 91], [93, 94]],
        nearArm: [[58, 58], [63, 64], [68, 69], [70, 70]], farArm: [[69, 70], [71, 71]]
    };
    Object.keys(LINES).forEach(function (name) {
        test('on every step each row of the standing ' + name + ' goes across in one piece, and never comes back', [], function () {
            Poses.build().forEach(function (step, n) {
                const row = function (x, y) {
                    const from = step[name].get(y * 100 + x), hidden = name === 'farLeg' && limb(n, 'nearLeg', x, y);
                    return from === undefined || hidden ? null : Math.floor(from / 100);
                };
                step[name].forEach(function (from, at) {
                    const x = at % 100, y = Math.floor(at / 100), here = row(x, y);
                    if (here === null) return;
                    [[x + 1, y], [x, y + 1]].forEach(function (p) {
                        const there = row(p[0], p[1]);
                        if (there === null) return;
                        LINES[name].forEach(function (line) {
                            assert.ok(!(Math.min(here, there) < line[0] && Math.max(here, there) > line[1]),
                                'step ' + (n + 1) + ' at ' + x + ',' + y + ': row ' + here + ' lies beside row ' + there + ', without row ' + line.join(' or ') + ' between them');
                        });
                        const last = /Leg/.test(name) ? 94 : name === 'nearArm' ? 70 : 71;
                        if (p[0] === x && here <= last) assert.ok(there >= here, 'step ' + (n + 1) + ' at ' + x + ',' + y + ': row ' + there + ' comes below row ' + here);
                    });
                });
            });
        });
    });
    /* the same on the finished pictures: [whale, outfit, what, where, its colours, how many pixels high at most] */
    const LEGS = ['nearLeg', 'farLeg'];
    [[436, 'Astronaut', 'red bands', LEGS, [0xbf0000], 3], [612, 'Astronaut', 'red bands', LEGS, [0xbf0000], 3], [8002, 'Astronaut', 'red bands', LEGS, [0xbf0000], 3],
        [674, 'Construction Worker', 'grey hem', LEGS, [0x585651], 2], [5992, 'Construction Worker', 'grey hem', LEGS, [0x585651], 2],
        [436, 'Astronaut', 'red band at the wrist', ['nearArm'], [0xbf0000], 3],
        [464, 'Digital Marketer', 'white cuff', ['nearArm'], [0xfcfcfc], 2], [4123, 'Sports Bettor', 'white cuff', ['nearArm'], [0xf4f1f0], 2]
    ].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') the ' + one[2] + ' goes all the way across, straight, on every step', [one[0]], function () {
            eachStep(one[0], function (at, n) {
                one[3].forEach(function (name) {
                    const front = name === 'farLeg' ? 'nearLeg' : null, where = 'step ' + (n + 1) + ', ' + name + ': ';
                    const visible = function (x, y) {                     /* inside its outline, and not behind the near leg */
                        return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(function (d) { return limb(n, name, x + d[0], y + d[1]); }) && !(front && limb(n, front, x, y));
                    };
                    const isBand = function (x, y) { return one[4].includes(at(x, y)); };
                    /* column by column: one piece, not too high, level with the column beside it, and no dent (first up, then down) */
                    let before = null, columns = 0;
                    const ways = [new Set(), new Set()];
                    for (let x = 20; x <= 76; x++) {
                        const ys = [];
                        for (let y = 50; y <= 99; y++) if (visible(x, y) && isBand(x, y)) ys.push(y);
                        if (!ys.length) { before = null; continue; }
                        columns++;
                        assert.strictEqual(ys[ys.length - 1] - ys[0], ys.length - 1, where + 'it is in two pieces in column ' + x);
                        assert.ok(ys.length <= one[5], where + ys.length + ' pixels high in column ' + x);
                        /* its upper and its lower side; null where the slanted outline cuts it off */
                        const sides = [visible(x, ys[0] - 1) ? ys[0] : null, visible(x, ys[ys.length - 1] + 1) ? ys[ys.length - 1] : null];
                        if (before) sides.forEach(function (y, k) {
                            const d = y === null || before[k] === null ? 0 : y - before[k];
                            if (d) ways[k].add(d);
                            assert.ok(Math.abs(d) <= 1 && ways[k].size <= 1, where + 'a dent at column ' + x);
                        });
                        before = sides;
                    }
                    assert.ok(columns >= 3, where + 'it is gone');
                    /* and no way past it */
                    const start = [], seen = {};
                    for (let y = 50; y <= 99 && !start.length; y++) for (let x = 20; x <= 76; x++) if (visible(x, y)) start.push([x, y]);
                    for (let k = 0; k < start.length; k++) {
                        const p = start[k];
                        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
                            const q = [p[0] + d[0], p[1] + d[1]];
                            if (seen[q] || !visible(q[0], q[1]) || isBand(q[0], q[1])) return;
                            seen[q] = true;
                            start.push(q);
                        });
                    }
                    const lowest = Math.max(...start.map(function (p) { return p[1]; })), end = name === 'nearArm' ? 74 : 92;
                    assert.ok(lowest < end, where + 'there is a gap in it');
                });
            });
        });
    });
    /* the end of a sleeve: no single pixel of it hangs in the hand, and none of the hand goes up into it */
    [[8437, 'Fashion Designer'], [2274, 'Butler'], [544, 'Surfer'], [1851, 'Hipster'], [64, 'Student'], [458, 'Barista'], [219, 'Bowler'], [932, 'Salesman'], [3705, 'Doctor']].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') its sleeves end in a clean line on every step', [one[0]], function () {
            /* one spot in another colour: that colour is left and right of it, and on one side (or both) also
               above or below, while its own colour goes on in a whole row on the other side. Lines are not loose. */
            const loose = function (at, x, y) {
                const c = at(x, y), other = at(x - 1, y);
                if (c === null || other === null || c === other || at(x + 1, y) !== other) return '';
                const rows = [y - 1, y + 1].map(function (Y) {
                    const row = [at(x - 1, Y), at(x, Y), at(x + 1, Y)];
                    if (row.every(function (p) { return p === c; })) return 'own';
                    return row[1] === other && row[0] !== c && row[2] !== c ? 'other' : '';
                });
                return rows.includes('other') && !rows.includes('') ? hex(c) + ' in ' + hex(other) : '';
            };
            const usual = new Set(['']), still = standing(one[0]);
            for (let y = 50; y <= 80; y++) for (let x = 20; x <= 76; x++) usual.add(loose(still, x, y));
            eachStep(one[0], function (at, n) {
                for (let y = 50; y <= 80; y++) {
                    for (let x = 20; x <= 76; x++) {
                        if (!limb(n, 'nearArm', x, y) && !(limb(n, 'farArm', x, y) && x > 62)) continue;
                        assert.ok(usual.has(loose(at, x, y)), 'step ' + (n + 1) + ' at ' + x + ',' + y + ': ' + loose(at, x, y));
                    }
                }
            });
        });
    });
    /* the rips in the knees of two pairs of trousers keep their shape: a light thread above and below the skin */
    [[5172, 'Raver', 0x888c78], [2227, 'Raver', 0x888c78], [784, 'Rockstar', 0x7bd5f3]].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') has its ripped knees in one piece on every step', [one[0]], function () {
            eachStep(one[0], function (at, n, w) {
                const expected = {};
                ['farLeg', 'nearLeg'].forEach(function (name) {
                    Poses.STEPS[n][name].rips.split(' ').forEach(function (part) {
                        const m = /^(\d+):(\d+)-(\d+)>(\d+),(\d+)$/.exec(part).map(Number);
                        for (let x = m[2]; x <= m[3]; x++) if (name === 'nearLeg' || !limb(n, 'nearLeg', x, m[1])) expected[x + ',' + m[1]] = w.art[m[5] * 100 + m[4] + x - m[2]];
                    });
                });
                Object.keys(expected).forEach(function (spot) {
                    const p = spot.split(',').map(Number);
                    assert.strictEqual(hex(at(p[0], p[1]) || 0), hex(expected[spot]), 'step ' + (n + 1) + ' at ' + spot);
                });
                for (let y = 82; y <= 92; y++) {
                    for (let x = 36; x <= 66; x++) assert.ok(at(x, y) !== one[2] || expected[x + ',' + y] === one[2], 'step ' + (n + 1) + ': a loose thread at ' + x + ',' + y);
                }
            });
        });
    });
};

/* ---------- bot: a standing whale breathes like in the Whale Fetcher bot ----------
   Its GIFs show the whale on its own background, at 5 screen pixels
   per art pixel, with 4 empty columns and rows around it and a ground
   line and shadow below. We leave out the ground, so on the last rows
   only the whale's own pixels are compared. (Its walk is another one:
   ours follows the owner's reference.)
   We differ on purpose in a few places, and only there. The other groups
   check what we show instead. What the bot does there:
     beside the arms   it leaves shadow and outline colours, and moves
                       trapped background over the body
     a golden or ice   it moves in one piece, so the shoulder hops and a crack
     arm               opens
     a pipe            it is cut in two at the neck
     the second money  only the slice that the picture shows moves
     bag */
const MOST = 45;      /* pixels per frame */
function besideArms(x, y) { return y >= 55 && y <= 78 && (x <= 41 || x >= 61); }
function drawnOurWay(traits, x, y) {
    if (traits.Fin === 'Jewels' || traits.Fin === 'Diamond Hands') return x <= 41 && y >= 44 && y <= 74;
    if (traits.Fin === 'Money Bags') return x >= 55 && x <= 75 && y >= 66 && y <= 90;
    return traits.Mouth === 'Pipe' && x >= 62 && y >= 45 && y <= 51;
}
groups.bot = function () {
    const dir = path.join(P.DIR, 'bot');
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(function (f) { return /^whale_\d+_idle_v3\.gif$/.test(f); }) : [];
    if (!files.length) { skipped++; console.log('skip  bot (its GIFs are not in ' + dir + ')'); }
    files.forEach(function (file) {
        const id = Number(file.split('_')[1]);
        test('#' + id + ' breathes like in the bot', [id], function () {
            const w = P.whale(id), bg = w.art[0];
            const gif = P.readGif(fs.readFileSync(path.join(dir, file)));
            const set = Walk.frames(w.art, w.traits), mine = set.idle.right;
            assert.strictEqual(mine.length, gif.frames.length, 'number of frames');
            assert.strictEqual(set.idle.ms, gif.frames[0].ms, 'speed');
            let wrong = 0, first = '';
            gif.frames.forEach(function (frame, n) {
                let beside = 0;
                for (let y = -4; y < 101; y++) {
                    for (let x = -4; x < 104; x++) {
                        const theirs = frame.rgb[((y + 4) * 5 + 2) * gif.w + (x + 4) * 5 + 2];
                        const ours = pixel(set, mine[n], x, y);
                        if (ours === null ? y >= 99 || theirs === bg : ours === theirs) continue;
                        if (drawnOurWay(w.traits, x, y) || (besideArms(x, y) && ++beside <= MOST)) continue;
                        if (!wrong++) first = 'first: frame ' + (n + 1) + ' at ' + x + ',' + y + ' bot ' + hex(theirs) + ' ours ' + (ours === null ? 'empty' : hex(ours));
                    }
                }
            });
            assert.strictEqual(wrong, 0, wrong + ' pixels differ, ' + first);
        });
    });
};

/* the standing whale: the first idle frame, where nothing has moved yet */
function standing(id) {
    const w = P.whale(id), set = Walk.frames(w.art, w.traits);
    return function (x, y) { return pixel(set, set.idle.right[0], x, y); };
}

/* ---------- holes: the ground shows through ----------
   The pictures have a flat background. The bot leaves it wherever the
   whale closes it in; on a map that would be a coloured blob. */
groups.holes = function () {
    test('#1145 the halo is open, the halo itself stays', [1145], function () {
        const at = standing(1145);
        assert.strictEqual(at(43, 8), null);
        assert.strictEqual(at(35, 11), null);
        assert.strictEqual(at(33, 7), 0xffa939);
        assert.strictEqual(at(40, 13), 0xfcfcfc);
    });
    test('#5969 the hoop is open, the hoop itself stays', [5969], function () {
        const at = standing(5969);
        assert.strictEqual(at(68, 16), null);
        assert.strictEqual(at(72, 20), null);
        assert.strictEqual(at(64, 16), 0xffd800);
        assert.strictEqual(at(74, 16), 0xffd800);
    });
    test('#4901 the crown is open between its spikes', [4901], function () {
        const at = standing(4901);
        assert.strictEqual(at(47, 5), null);
        assert.strictEqual(at(34, 9), null);
        assert.strictEqual(at(41, 4), null);
        assert.strictEqual(at(40, 4), 0xfcfcfc);
    });
    test('#8694 light blue on light blue: the skin stays, the gap beside the arm is open', [8694], function () {
        const at = standing(8694);
        assert.strictEqual(at(58, 26), 0xadd4db);
        assert.strictEqual(at(28, 68), 0xadd4db);
        assert.strictEqual(at(44, 70), 0xadd4db);     /* skin through a hole in the shirt */
        assert.strictEqual(at(36, 70), null);
        assert.strictEqual(at(36, 68), null);
    });
    /* one whale for each trait that closes in some background */
    [[1145, 'halo, cape'], [854, 'halo and hoop'], [5969, 'hoop'], [5125, 'hoop, Knight Helmet, Staff'], [4901, 'crown'],
        [2661, 'Pimp Hat, Staff'], [2417, 'Graduation Cap'], [3333, 'Mouse Ears'], [658, 'Spinner'], [2227, 'Pipe'],
        [2152, 'Trident'], [1378, 'Bag Holder, hoop'], [3395, 'Money Bags, hoop'], [612, 'Astronaut'], [9810, 'Ski Mask, Jesters Hat']
    ].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') has no background left in any frame', [one[0]], function () {
            const w = P.whale(one[0]), set = Walk.frames(w.art, w.traits);
            ['idle', 'walk'].forEach(function (action) {
                set[action].right.forEach(function (frame, n) {
                    let left = 0, first = '';
                    eachSpot(set, function (x, y) { if (pixel(set, frame, x, y) === w.art[0] && !left++) first = x + ',' + y; });
                    assert.strictEqual(left, 0, action + ' frame ' + (n + 1) + ': ' + left + ' background pixels, first at ' + first);
                });
            });
        });
    });
};

/* ---------- still: a standing whale looks like its official picture ---------- */

/* how a frame looks on a flat ground, against the official picture: the spots that differ */
function unlike(w, set, frame, ground) {
    const spots = [];
    for (let y = 0; y < 100; y++) {
        for (let x = 0; x < 100; x++) {
            const i = index(set, x, y), a = frame[i + 3] / 255, c = w.art[y * 100 + x];
            const off = [16, 8, 0].some(function (s, k) {
                return Math.abs(frame[i + k] * a + (ground >> s & 255) * (1 - a) - (c >> s & 255)) > 2;
            });
            if (off) spots.push(x + ',' + y);
        }
    }
    return spots;
}

groups.still = function () {
    [[854, 'Lumberjack, halo and hoop'], [5969, 'plain'], [5678, 'Crusader, bag'], [2152, 'robe, Trident'], [475, 'dress, Staff'],
        [8002, 'Astronaut, Diamond Hands'], [1145, 'cape'], [3395, 'Money Bags']].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') stands exactly like its picture', [one[0]], function () {
            const w = P.whale(one[0]), set = Walk.frames(w.art, w.traits);
            const spots = unlike(w, set, set.idle.right[0], w.art[0]);
            assert.strictEqual(spots.length, 0, spots.length + ' spots differ: ' + spots.slice(0, 12).join(' '));
        });
    });
};

/* ---------- arms: the body and the shoulders stay whole between the swinging arms ---------- */
groups.arms = function () {
    /* The far arm and the second money bag swing behind the body, so of the body nothing changes up to its edge. */
    [[854, 'shirt'], [3395, 'jacket, Money Bags'], [5024, 'no clothes, Money Bags'], [6441, 'dress, Money Bags'], [5992, 'vest'], [778, 'toga'], [125, 'dress'], [442, 'shirt']].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') the body is whole beside the far arm on every step', [one[0]], function () {
            const still = standing(one[0]);
            eachStep(one[0], function (at, n) {
                for (let y = 50; y <= 73; y++) {
                    for (let x = 50; x <= 60; x++) assert.strictEqual(hex(at(x, y + DROP[n]) || 0), hex(still(x, y) || 0), 'step ' + (n + 1) + ' at ' + x + ',' + (y + DROP[n]));
                }
            });
        });
    });
    test('#854 the shadow line between the body and the far sleeve stays one pixel wide', [854], function () {
        eachStep(854, function (at, n) {
            for (let y = 57; y <= 66; y++) {
                let wide = 0;
                for (let x = 58; x <= 72; x++) if (at(x, y + DROP[n]) === 0x8c0000) wide++;
                assert.ok(wide <= 1, 'step ' + (n + 1) + ' row ' + (y + DROP[n]) + ': ' + wide + ' pixels');
            }
        });
    });
    test('#3395 no pixel of the jacket sticks out beside the far arm', [3395], function () {
        eachStep(3395, function (at, n) {
            const PURPLE = 0x3d2e93, edge = [];
            for (let y = 66; y <= 73; y++) {                                   /* the purple edge of the jacket beside the arm */
                let x = 66;
                while (at(x, y + DROP[n]) !== PURPLE && x > 55) x--;
                edge.push(x);
            }
            edge.forEach(function (x, k) { assert.ok(!k || k === edge.length - 1 || !(x > edge[k - 1] && x > edge[k + 1]), 'step ' + (n + 1) + ' row ' + (66 + k + DROP[n]) + ': columns ' + edge.join(' ')); });
        });
    });
    /* The far arm goes on behind the edge of a vest or a dress. When it swings out, no dot of them comes along. */
    [[5992, 'vest'], [778, 'toga'], [125, 'dress'], [442, 'shirt']].forEach(function (one) {
        test('#' + one[0] + ' the far arm takes nothing of the ' + one[1] + ' along', [one[0]], function () {
            const still = standing(one[0]), arm = [];
            for (let y = 66; y <= 72; y++) for (let x = 63; x <= 80; x++) arm.push(still(x, y));      /* below the armpit it is all arm */
            eachStep(one[0], function (at, n) {
                for (let y = 61; y <= 66; y++) {
                    for (let x = 65; x <= 80; x++) assert.ok(arm.includes(at(x, y + DROP[n])), 'step ' + (n + 1) + ' at ' + x + ',' + (y + DROP[n]) + ' ' + hex(at(x, y + DROP[n]) || 0));
                }
            });
        });
    });
    [[8002, 'Diamond Hands'], [2843, 'Diamond Hands'], [1, 'Jewels'], [5195, 'Jewels']].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') the shoulder of a golden or icy arm stays on the body', [one[0]], function () {
            const still = standing(one[0]);
            eachStep(one[0], function (at, n) {
                for (let y = 48; y <= 56; y++) {
                    for (let x = 22; x < 36; x++) assert.strictEqual(at(x, y + DROP[n]), still(x, y), 'step ' + (n + 1) + ' at ' + x + ',' + (y + DROP[n]));
                }
            });
        });
    });
    /* On the pictures a golden or icy arm ends in one outline colour, all the way from the shoulder to the hand. */
    [['Diamond Hands', 0x0b305f, [8002, 32, 162, 3681, 2505]], ['Jewels', 0x915816, [1, 1193, 4971, 5195, 7752]]].forEach(function (kind) {
        kind[2].forEach(function (id) {
            test('#' + id + ' (' + kind[0] + ') nothing sticks out past the outline of the arm', [id], function () {
                const outside = [];
                eachStep(id, function (at, n) {
                    for (let y = 53; y <= 72; y++) {
                        let x = 0;
                        while (at(x, y + DROP[n]) === null) x++;
                        if (at(x, y + DROP[n]) !== kind[1]) outside.push('step ' + (n + 1) + ' at ' + x + ',' + (y + DROP[n]) + ' ' + hex(at(x, y + DROP[n])));
                    }
                });
                assert.strictEqual(outside.length, 0, outside.length + ' rows: ' + outside.slice(0, 5).join('; '));
            });
        });
    });
    [[8002, 'Diamond Hands'], [5654, 'Diamond Hands'], [6213, 'Jewels']].forEach(function (one) {
        test('#' + one[0] + ' (Astronaut, ' + one[1] + ') the badge on the shoulder does not smear past the arm', [one[0]], function () {
            eachStep(one[0], function (at, n) {
                for (let y = 48; y < 62; y++) {
                    for (let x = 24; x < 30; x++) assert.notStrictEqual(at(x, y), 0xffd800, 'step ' + (n + 1) + ' at ' + x + ',' + y);
                }
            });
        });
    });
};

/* ---------- edges: the dark line around a whale stays closed ----------
   The clothes are not all as narrow as the bare whale that the steps were drawn with. */
groups.edges = function () {
    /* the colours that border on the ground on the standing whale, below its head */
    const lines = function (id) {
        const still = standing(id), found = new Set();
        for (let y = 50; y <= 98; y++) {
            for (let x = 10; x <= 90; x++) {
                if (still(x, y) !== null && [[-1, 0], [1, 0], [0, -1], [0, 1]].some(function (d) { return still(x + d[0], y + d[1]) === null; })) found.add(still(x, y));
            }
        }
        return found;
    };
    /* On steps 3 to 5 the near arm swings back and the ground shows beside the body, further up than on the
       picture, where a wide sleeve still touches the shirt. */
    [[1435, 'Sailor'], [2559, 'Sailor'], [436, 'Astronaut'], [612, 'Astronaut'], [8002, 'Astronaut, Diamond Hands'], [6213, 'Astronaut, Jewels'],
        [609, 'Basketball'], [3015, 'Basketball, Bag Holder'], [64, 'Student'], [854, 'shirt'], [5992, 'vest'], [742, 'coat']].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') the gap between the near arm and the body has a dark line all around', [one[0]], function () {
            const known = lines(one[0]);
            let looked = 0;
            eachStep(one[0], function (at, n) {
                if (n < 2 || n > 4) return;
                for (let y = 60 + DROP[n]; y <= 74 + DROP[n]; y++) {
                    for (let x = 28; x <= 38; x++) {
                        if (at(x, y) !== null) continue;
                        [[-1, 0], [1, 0], [0, -1]].forEach(function (d) {
                            const X = x + d[0], Y = y + d[1];
                            if (at(X, Y) === null) return;
                            looked++;
                            assert.ok(known.has(at(X, Y)), 'step ' + (n + 1) + ' at ' + X + ',' + Y + ' ' + hex(at(X, Y)));
                        });
                    }
                }
            });
            assert.ok(looked >= 20, 'only ' + looked + ' spots looked at');
        });
    });
    /* A backpack shows between the near arm and the body, and it stays on the back when the arm swings. */
    [64, 1163, 2076, 7355].forEach(function (id) {
        test('#' + id + ' (Student) the backpack stays in its place behind the near arm', [id], function () {
            const still = standing(id);
            eachStep(id, function (at, n) {
                eachIn('57:26-27;66:36;67:35-36;68:35-36;69:36;70:36;71:36', function (x, y) {
                    assert.ok([0x3d2e93, 0x323751].includes(still(x, y)), 'no backpack at ' + x + ',' + y);
                    if (!limb(n, 'nearArm', x, y + DROP[n])) assert.strictEqual(hex(at(x, y + DROP[n]) || 0), hex(still(x, y)), 'step ' + (n + 1) + ' at ' + x + ',' + (y + DROP[n]));
                });
                /* it fills the whole space between them, from the armpit down to its lower end, and never comes out under the arm */
                for (let y = 60 + DROP[n]; y <= 71 + DROP[n]; y++) {
                    let x = 38;
                    while (!limb(n, 'nearArm', x, y) && x > 20) {
                        if (n > 1) assert.ok(at(x, y) !== null, 'step ' + (n + 1) + ': the ground shows at ' + x + ',' + y);
                        x--;
                    }
                    while (limb(n, 'nearArm', x, y)) x--;
                    if (y > 62) assert.strictEqual(at(x, y), null, 'step ' + (n + 1) + ': something comes out behind the arm at ' + x + ',' + y);
                }
            });
        });
    });
    /* The far shoulder of a uniform is a spot wider than the bare one. Its dark edge goes along on every step. */
    [[219, 'Bowler'], [1162, 'Bowler'], [21, 'Pilot'], [3083, 'Pilot'], [1435, 'Sailor'], [854, 'shirt']].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') the far shoulder keeps its dark edge', [one[0]], function () {
            const still = standing(one[0]), known = new Set();
            const last = function (at, y) { let x = 80; while (at(x, y) === null) x--; return x; };
            for (let y = 48; y <= 62; y++) known.add(still(last(still, y), y));
            eachStep(one[0], function (at, n) {
                for (let y = 48 + DROP[n]; y <= 62; y++) assert.ok(known.has(at(last(at, y), y)), 'step ' + (n + 1) + ' at ' + last(at, y) + ',' + y + ' ' + hex(at(last(at, y), y)));
            });
        });
    });
};

/* ---------- colours: nothing blinks ----------
   In the bot's animations a golden or ice arm turns dull on steps 2 and 6. The files they
   were measured from lost colours when they were saved (a purple comic turns pink in them
   too), so here every step keeps the colours of the picture. Behind glass they are mixed. */
groups.colours = function () {
    [[8002, 'Diamond Hands'], [4901, 'Diamond Hands, Ice skin'], [1, 'Jewels'], [7752, 'Jewels'], [2227, 'Lightning skin'], [6494, 'comic']].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') keeps its colours on every step', [one[0]], function () {
            const known = new Set(P.whale(one[0]).art), glass = {};
            if (P.whale(one[0]).traits.Hat === 'Fish Bowl') Parts.glass['Fish Bowl'].forEach(function (g) { eachIn(g.shape, function (x, y) { glass[x + ',' + y] = true; }); });
            eachStep(one[0], function (at, n, w, frame, set) {
                const strange = new Set();
                eachSpot(set, function (x, y) {
                    const c = at(x, y);
                    if (c === null || frame[index(set, x, y) + 3] < 255 || known.has(c) || glass[(x - NOD[n]) + ',' + (y - DROP[n])]) return;
                    strange.add(hex(c) + ' at ' + x + ',' + y);
                });
                assert.strictEqual(strange.size, 0, 'step ' + (n + 1) + ' has ' + strange.size + ' colours that are not in the picture: ' + [...strange].slice(0, 6).join(' '));
            });
        });
    });
};

/* ---------- cape: King of the Sea ----------
   The long cape is one shape on all 35 whales: dark red with a lighter
   edge. What the hands, the legs or a comic hide must be there when they move. */
groups.cape = function () {
    const INSIDE = 0xa50000, EDGE = 0xcb1f37;
    /* the short cape over the shoulders with its white and dark trim, from row 54 down: a fish bowl hides what is above */
    const SHORT = '54:27-52,55-68;55:27-68;56:27-52,55-68;57:27-51,55-68;58:26-49,56-69;59:26-46,58-69;60:26-44,63-69;61:25-43,64-70;62:25-42,65-70;' +
        '63:25-42,66-70;64:25-41,67-70;65:25-40,68-70;66:24-35,69-70;67:24-30,69-70;68:24-28,70;69:26-27';
    [[1145, 'Lightning skin'], [6494, 'comic, Fish Bowl'], [4126, 'Light Blue skin'], [5112, 'Light Blue skin']].forEach(function (one) {
        const id = one[0];
        test('#' + id + ' (' + one[1] + ') the short cape hangs over the arms, whole on every step', [id], function () {
            eachStep(id, function (at, n, w) {
                eachIn(SHORT, function (x, y) { assert.strictEqual(hex(at(x, y + DROP[n]) || 0), hex(w.art[y * 100 + x]), 'step ' + (n + 1) + ' at ' + x + ',' + (y + DROP[n])); });
            });
        });
        test('#' + id + ' (' + one[1] + ') the arms take nothing of the cape along', [id], function () {
            const cape = {}, FUR = [0xff2245, 0xd50964, 0x424556];
            eachIn(SHORT, function (x, y) { cape[x + ',' + y] = true; });
            eachStep(id, function (at, n, w) {
                for (let y = 56; y <= 82; y++) {
                    for (let x = 18; x <= 78; x++) {
                        const shirt = x >= 37 && x <= 62, comic = w.traits.Fin === 'Punks Comic' && x <= 50 && y >= 64;
                        if (shirt || comic || cape[x + ',' + (y - DROP[n])]) continue;
                        assert.ok(!FUR.includes(at(x, y)), 'step ' + (n + 1) + ' at ' + x + ',' + y + ' ' + hex(at(x, y) || 0));
                    }
                }
            });
        });
        test('#' + id + ' (' + one[1] + ') no arm shows beside the short cape', [id], function () {
            const cape = {};
            eachIn(SHORT, function (x, y) { cape[x + ',' + y] = true; });
            eachStep(id, function (at, n) {
                for (let y = 57; y <= 68; y++) {
                    let left = 10, right = 90;
                    while (at(left, y + DROP[n]) === null) left++;
                    while (at(right, y + DROP[n]) === null) right--;
                    [left, right].forEach(function (x) { assert.ok(cape[x + ',' + y], 'step ' + (n + 1) + ' at ' + x + ',' + (y + DROP[n]) + ' ' + hex(at(x, y + DROP[n]))); });
                }
            });
        });
        test('#' + id + ' (' + one[1] + ') the long cape reaches the ground and never below it', [id], function () {
            eachStep(id, function (at, n, w, frame, set) {
                eachSpot(set, function (x, y) { if (y > 99) assert.strictEqual(at(x, y), null, 'step ' + (n + 1) + ' at ' + x + ',' + y); });
                for (let x = 34; x <= 64; x++) assert.ok(at(x, 99) !== null, 'step ' + (n + 1) + ': the ground shows at ' + x + ',99');
            });
        });
    });
    [[1145, 'Lightning skin'], [4126, 'Light Blue skin'], [5112, 'Light Blue skin']].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') the long cape is whole behind the arms and the legs on every step', [one[0]], function () {
            const still = standing(one[0]), short = {};
            eachIn(SHORT, function (x, y) { short[x + ',' + y] = true; });
            eachStep(one[0], function (at, n) {
                /* what the picture shows of it, now lower, unless an arm or a leg is in front of it */
                for (let y = 57; y + DROP[n] <= 99; y++) {
                    for (let x = 20; x <= 75; x++) {
                        const c = still(x, y), Y = y + DROP[n];
                        if ((c !== INSIDE && c !== EDGE) || ['nearLeg', 'farLeg', 'nearArm', 'farArm'].some(function (name) { return limb(n, name, x, Y); })) continue;
                        assert.strictEqual(hex(at(x, Y) || 0), hex(c), 'step ' + (n + 1) + ' at ' + x + ',' + Y);
                    }
                }
                /* and no ground between its two sides */
                for (let y = 72; y <= 99; y++) {
                    let left = 20, right = 75;
                    while (at(left, y) === null) left++;
                    while (at(right, y) === null) right--;
                    for (let x = left; x <= right; x++) assert.ok(at(x, y) !== null, 'step ' + (n + 1) + ': the ground shows at ' + x + ',' + y);
                }
                /* between the hands and the body there is only the cape */
                for (let y = 68 + DROP[n]; y <= 82; y++) {
                    [28, 29, 30, 31, 32, 33, 34, 35, 64, 65, 66].forEach(function (x) {
                        if (short[x + ',' + (y - DROP[n])] || at(x, y) === null || limb(n, 'nearArm', x, y) || limb(n, 'farArm', x, y) || limb(n, 'nearLeg', x, y) || limb(n, 'farLeg', x, y)) return;
                        assert.ok(at(x, y) === INSIDE || at(x, y) === EDGE, 'step ' + (n + 1) + ' at ' + x + ',' + y + ' ' + hex(at(x, y)));
                    });
                }
            });
        });
    });
    /* The cape is the same on every whale, so one without a comic shows what must be behind it. At three
       corners its bright edge is two pixels wide; behind the comic it is one, and nobody can tell. */
    const CORNERS = ['27,77', '28,78', '28,79'];
    test('#6494 the cape is whole where the comic was', [6494, 1145], function () {
        const plain = [], hand = Poses.drawing(Poses.STANDING.nearArm);
        eachStep(1145, function (at) { plain.push(at); });
        eachStep(6494, function (at, n) {
            const comic = {};
            eachIn(Parts.items['Punks Comic'].shape, function (x, y) {
                [0, 1, 2].forEach(function (k) {                /* it goes on for two spots under the hand */
                    if (!k || hand.has(x - k, y)) comic[(x - k + HAND[n][0]) + ',' + (y + HAND[n][1] + DROP[n])] = true;
                });
            });
            for (let y = 57; y <= 99; y++) {
                for (let x = 20; x <= 75; x++) {
                    const c = plain[n](x, y);
                    if ((c === INSIDE || c === EDGE) && !comic[x + ',' + y] && !CORNERS.includes(x + ',' + (y - DROP[n]))) assert.strictEqual(hex(at(x, y) || 0), hex(c), 'step ' + (n + 1) + ' at ' + x + ',' + y);
                }
            }
        });
    });
    test('#1145 the cape behind a lifted foot is dark red up to its edge', [1145], function () {
        eachStep(1145, function (at, n) {
            if (n) return;                            /* on step 1 the far foot is in the air */
            [55, 58, 61, 64].forEach(function (x) { assert.strictEqual(at(x, 98), INSIDE, 'column ' + x); });
            assert.strictEqual(at(65, 98), EDGE);
            assert.strictEqual(at(66, 98), null);
        });
    });
};

/* ---------- head: what hangs from the head moves with it ----------
   The head moves apart from the body, cut at the neck (row 46). On idle
   frame 2 only the head is 1 up; on walk steps 1 and 2 it nods 1 forward. */
groups.head = function () {
    const breathing = function (id) {
        const w = P.whale(id), set = Walk.frames(w.art, w.traits);
        return function (x, y) { return pixel(set, set.idle.right[1], x, y); };
    };
    /* every spot of one of these colours, from row 40 to 56, goes along with the head, and nothing of them stays behind */
    const goesAlong = function (id, colours) {
        const spots = function (at) {
            const list = [];
            for (let y = 40; y <= 56; y++) for (let x = 20; x <= 80; x++) if (colours.includes(at(x, y))) list.push([x, y]);
            return list;
        };
        const still = standing(id), was = spots(still);
        assert.ok(was.length > 10, 'only ' + was.length + ' spots on the picture');
        eachStep(id, function (at, n) {
            const moved = function (x, y) { return at(x + NOD[n], y + DROP[n]); };
            was.forEach(function (p) { assert.strictEqual(moved(p[0], p[1]), still(p[0], p[1]), 'step ' + (n + 1) + ' at ' + (p[0] + NOD[n]) + ',' + (p[1] + DROP[n])); });
            assert.strictEqual(spots(moved).length, was.length, 'step ' + (n + 1) + ': something stays behind');
        });
    };
    test('#2227 the whole pipe moves with the head', [2227], function () {
        const idle = breathing(2227);
        [66, 68, 70].forEach(function (x) {
            assert.strictEqual(idle(x, 49), 0x572c38, 'idle, column ' + x);
            assert.strictEqual(idle(x, 50), x === 66 ? 0xae8516 : null, 'idle, column ' + x);     /* 66: the shoulder's edge */
        });
        goesAlong(2227, [0x572c38, 0x6c3442, 0x793d4e]);
    });
    test('#2152 the tail of the fish does not stay behind', [2152], function () {
        const idle = breathing(2152);
        assert.strictEqual(idle(68, 45), 0x6440d8);
        assert.strictEqual(idle(68, 46), null);
        goesAlong(2152, [0x6440d8]);
    });
    [[3022, 'fish bowl', 29], [1176, 'knight helmet', 28]].forEach(function (one) {
        test('#' + one[0] + ' nothing of the ' + one[1] + ' stays behind when the head nods', [one[0]], function () {
            eachStep(one[0], function (at, n) {
                /* its left edge on row 45, just above the neck line */
                for (let x = 20; x < one[2] + NOD[n]; x++) assert.strictEqual(at(x, 45 + DROP[n]), null, 'step ' + (n + 1) + ' at ' + x + ',' + (45 + DROP[n]));
                assert.ok(at(one[2] + NOD[n], 45 + DROP[n]) !== null, 'step ' + (n + 1));
            });
        });
    });
    test('#3022 the whole fish bowl moves with the head, with the body below its rim', [3022], function () {
        const idle = breathing(3022);
        assert.strictEqual(idle(55, 52), 0x424556);
        assert.strictEqual(idle(55, 53), 0xe8bd4c);
        goesAlong(3022, [0x424556]);
    });
};

/* ---------- glass: see-through colours ----------
   On the pictures the fish bowl, the ski goggles above the head and the
   glow around laser beams are mixed with the background. The strengths and
   colours below were worked out by hand from two whales on different
   backgrounds. */
groups.glass = function () {
    const seen = function (id, x, y) {
        const w = P.whale(id), set = Walk.frames(w.art, w.traits), f = set.idle.right[0], i = index(set, x, y);
        return [f[i], f[i + 1], f[i + 2], f[i + 3]];
    };
    [
        ['the fish bowl', 50, 6, [195, 203, 219, 133], [3022, 6494, 973, 7010]],
        ['the ski goggles', 64, 13, [255, 144, 0, 178], [1676, 7135, 4442, 5195, 7752]],
        ['the glow of the red laser', 80, 26, [231, 50, 1, 41], [3644, 3021, 2076]],
        ['the glow of the green lasers', 68, 13, [212, 243, 135, 104], [6613, 2883, 5771, 9789]]
    ].forEach(function (one) {
        test(one[0] + ' looks the same on whales with different backgrounds', one[4], function () {
            one[4].forEach(function (id) {
                const at = seen(id, one[1], one[2]);
                assert.ok(at[3] > 0 && at[3] < 255, '#' + id + ' is not see-through: ' + at);
                assert.ok(at.every(function (v, k) { return Math.abs(v - one[3][k]) <= 4; }), '#' + id + ' shows ' + at + ', expected ' + one[3]);
            });
        });
    });
    test('no glass is left with the old background in it', [3022, 6494, 7010, 3950, 7262], function () {
        [3022, 6494, 7010, 3950, 7262].forEach(function (id) {
            const w = P.whale(id), set = Walk.frames(w.art, w.traits), f = set.idle.right[0];
            let see = 0;
            for (let i = 3; i < f.length; i += 4) if (f[i] > 0 && f[i] < 255) see++;
            assert.ok(see >= 740, '#' + id + ' has only ' + see + ' see-through pixels');
        });
    });
    [[3022, 'Fish Bowl'], [6494, 'Fish Bowl'], [3950, 'Fish Bowl on light blue'], [1676, 'Ski Mask']].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') still stands exactly like its picture', [one[0]], function () {
            const w = P.whale(one[0]), set = Walk.frames(w.art, w.traits), spots = unlike(w, set, set.idle.right[0], w.art[0]);
            assert.strictEqual(spots.length, 0, spots.length + ' spots differ: ' + spots.slice(0, 12).join(' '));
        });
    });
    test('#3022 glass that moves over the body leaves no hole in it', [3022], function () {
        const w = P.whale(3022), set = Walk.frames(w.art, w.traits);
        ['idle', 'walk'].forEach(function (action) {
            set[action].right.forEach(function (f, n) {
                for (let y = 44; y < 60; y++) {
                    for (let x = 36; x < 60; x++) assert.strictEqual(f[index(set, x, y) + 3], 255, action + ' ' + (n + 1) + ' at ' + x + ',' + y);
                }
            });
        });
    });
    [2883, 5480, 9789, 6613, 5771, 3644, 2076].forEach(function (id) {
        test('#' + id + ': no line in the colour of the old background beside the laser', [id], function () {
            const w = P.whale(id), whole = Walk.cutOut(w.art, w.traits, true), background = Walk.backgroundOf(w.art), left = [];
            whole.forEach(function (c, i) {
                if (c >>> 24 !== 255 || Walk.body[i]) return;
                const off = [16, 8, 0].map(function (s) { return Math.abs((w.art[i] >> s & 255) - (background >> s & 255)); });
                if (Math.max(...off) <= 4) left.push(i % 100 + ',' + Math.floor(i / 100));
            });
            assert.deepStrictEqual(left.slice(0, 5), [], left.length + ' spots');
        });
    });
    /* #9789 has no hat, so the beam passes the head in the open air */
    test('#9789: the glow is see-through right down to the head', [9789], function () {
        const w = P.whale(9789), whole = Walk.cutOut(w.art, w.traits, true);
        [[52, 14, 8], [53, 14, 20], [54, 14, 40]].forEach(function (p) {
            const strong = (whole[p[1] * 100 + p[0]] >>> 24) / 2.55;
            assert.ok(Math.abs(strong - p[2]) <= 3, p[0] + ',' + p[1] + ' is ' + strong + '% strong instead of ' + p[2]);
        });
    });
    test('#3644 the red laser fades out before the edge of the picture', [3644], function () {
        assert.strictEqual(seen(3644, 85, 29)[3], 255);
        const end = [88, 91, 94, 97, 99].map(function (x) { return seen(3644, x, 29)[3]; });
        end.forEach(function (a, k) { assert.ok(a < (k ? end[k - 1] : 255), 'strengths ' + end); });
        assert.ok(end[4] <= 25, 'strengths ' + end);
        assert.deepStrictEqual(seen(3644, 85, 29).slice(0, 3), [0xfc, 0xf8, 0xe2]);
    });
    test('#6613 the green lasers fade out before the top of the picture, the hat does not', [6613], function () {
        assert.ok(seen(6613, 68, 0)[3] <= 25);
        assert.strictEqual(seen(6613, 55, 12)[3], 255);
        assert.deepStrictEqual(seen(6613, 50, 7), [0xbf, 0, 0, 255]);
    });
};

/* ---------- left: the mirror image, but writing still reads right ---------- */
groups.left = function () {
    /* the shirts' 24 and ROCK and the bag's $, copied by hand from the official pictures */
    const TWENTY_FOUR = [
        '.####.....###.',
        '######...####.',
        '##..##...####.',
        '....##..##.##.',
        '..####..##.##.',
        '.####..#######',
        '###....#######',
        '######.....##.',
        '######.....##.'
    ];
    const ROCK = [
        '########.#',
        '###.##.##.',
        '#.######.#'
    ];
    const DOLLAR = [
        '..#.#..',
        '.######',
        '#.#.#..',
        '#.#.#..',
        '.#####.',
        '..#.#.#',
        '..#.#.#',
        '######.',
        '..#.#..'
    ];
    const read = function (set, frame, x, y, like, ink) {
        return like.map(function (row, j) {
            return row.split('').map(function (_, i) { return pixel(set, frame, x + i, y + j) === ink ? '#' : '.'; }).join('');
        });
    };
    test('#7752 the 24 reads right in both directions, standing and walking', [7752], function () {
        const w = P.whale(7752), set = Walk.frames(w.art, w.traits);
        /* on the picture it starts at column 47, row 57; mirrored, its box starts at 99 - (47 + 13) = 39 */
        assert.deepStrictEqual(read(set, set.idle.right[0], 47, 57, TWENTY_FOUR, 0xfcfcfc), TWENTY_FOUR);
        assert.deepStrictEqual(read(set, set.idle.left[0], 39, 57, TWENTY_FOUR, 0xfcfcfc), TWENTY_FOUR);
        DROP.forEach(function (drop, n) { assert.deepStrictEqual(read(set, set.walk.left[n], 39, 57 + drop, TWENTY_FOUR, 0xfcfcfc), TWENTY_FOUR, 'step ' + (n + 1)); });
    });
    [6996, 7010].forEach(function (id) {
        test('#' + id + ' the word ROCK reads right in both directions, standing and walking', [id], function () {
            const w = P.whale(id), set = Walk.frames(w.art, w.traits);
            /* on the picture it starts at column 50, row 56; mirrored, its box starts at 99 - (50 + 9) = 40 */
            assert.deepStrictEqual(read(set, set.idle.right[0], 50, 56, ROCK, 0xc3cbdb), ROCK);
            assert.deepStrictEqual(read(set, set.idle.left[0], 40, 56, ROCK, 0xc3cbdb), ROCK);
            DROP.forEach(function (drop, n) { assert.deepStrictEqual(read(set, set.walk.left[n], 40, 56 + drop, ROCK, 0xc3cbdb), ROCK, 'step ' + (n + 1)); });
        });
    });
    test('#784 the bunny hood stays on top of the word ROCK', [784], function () {
        const w = P.whale(784), set = Walk.frames(w.art, w.traits);
        /* the tip of the hood covers three spots of the first row; on the left they are columns 44 to 46 */
        assert.deepStrictEqual(read(set, set.idle.right[0], 50, 56, ROCK, 0xc3cbdb), ['###...##.#', ROCK[1], ROCK[2]]);
        assert.deepStrictEqual(read(set, set.idle.left[0], 40, 56, ROCK, 0xc3cbdb), ['####...#.#', ROCK[1], ROCK[2]]);
        [44, 45, 46].forEach(function (x) { assert.strictEqual(pixel(set, set.idle.left[0], x, 56), 0xfcfcfc, 'column ' + x); });
    });
    [[3015, 'Bag Holder'], [3395, 'Money Bags']].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') the $ reads right in both directions', [one[0]], function () {
            const w = P.whale(one[0]), set = Walk.frames(w.art, w.traits);
            /* on the picture it starts at column 21, row 76; mirrored, its box starts at 99 - (21 + 6) = 72 */
            assert.deepStrictEqual(read(set, set.idle.right[0], 21, 76, DOLLAR, 0x0a5d45), DOLLAR);
            assert.deepStrictEqual(read(set, set.idle.left[0], 72, 76, DOLLAR, 0x0a5d45), DOLLAR);
            /* it swings with the hand, forward is to the left now; behind the fingers it goes on (group "writing") */
            [2, 3, 4, 5].forEach(function (n) {
                assert.deepStrictEqual(read(set, set.walk.left[n], 72 - HAND[n][0], 76 + HAND[n][1] + DROP[n], DOLLAR, 0x0a5d45), DOLLAR, 'step ' + (n + 1));
            });
        });
    });
    [[8694, 'Trident, Wizard Hat'], [6494, 'cape, Fish Bowl, comic'], [5969, 'plain']].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') walks left as the exact mirror image', [one[0]], function () {
            const w = P.whale(one[0]), set = Walk.frames(w.art, w.traits);
            ['idle', 'walk'].forEach(function (action) {
                assert.strictEqual(set[action].left.length, set[action].right.length);
                set[action].left.forEach(function (left, n) {
                    const right = set[action].right[n];
                    for (let y = 0; y < set.h; y++) {
                        for (let x = 0; x < set.w; x++) {
                            for (let k = 0; k < 4; k++) {
                                if (left[(y * set.w + x) * 4 + k] !== right[(y * set.w + set.w - 1 - x) * 4 + k]) assert.fail(action + ' ' + (n + 1) + ' differs at ' + x + ',' + y);
                            }
                        }
                    }
                });
            });
        });
    });
    test('#3015 the picture that was handed in is not changed', [3015], function () {
        const w = P.whale(3015), before = Array.from(w.art);
        Walk.frames(w.art, w.traits);
        assert.deepStrictEqual(Array.from(w.art), before);
    });
};

/* ---------- whole: no loose pixels, cracks or specks ---------- */

/* the separate parts of a frame, each a list of spots: of the whale itself
   (touching corners count), or of the empty places closed in by it */
function parts(set, frame, empty) {
    const seen = new Uint8Array(set.w * set.h), out = [];
    const wanted = function (x, y) { return (frame[(y * set.w + x) * 4 + 3] > 0) !== empty; };
    for (let s = 0; s < seen.length; s++) {
        if (seen[s] || !wanted(s % set.w, Math.floor(s / set.w))) continue;
        const part = [s];
        let open = false;
        seen[s] = 1;
        for (let k = 0; k < part.length; k++) {
            const x = part[k] % set.w, y = Math.floor(part[k] / set.w);
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if (empty && dx && dy) continue;
                    const X = x + dx, Y = y + dy, p = Y * set.w + X;
                    if (X < 0 || Y < 0 || X >= set.w || Y >= set.h) { open = true; continue; }
                    if (!seen[p] && wanted(X, Y)) { seen[p] = 1; part.push(p); }
                }
            }
        }
        if (!empty || !open) out.push(part.map(function (p) { return [p % set.w + 49 - set.feet.x, Math.floor(p / set.w) + 100 - set.feet.y]; }));
    }
    return out;
}

function eachFrame(set, run) {
    ['idle', 'walk'].forEach(function (action) {
        ['right', 'left'].forEach(function (way) {
            set[action][way].forEach(function (frame, n) { run(frame, action + ' ' + way + ' ' + (n + 1), action); });
        });
    });
}

groups.whole = function () {
    [[5172, 'the reference'], [475, 'dress, Staff'], [1145, 'cape'], [6494, 'cape, comic'], [8694, 'Trident'], [2152, 'robe, Trident'], [3015, 'shorts, Bag Holder'],
        [7752, 'Jewels'], [4901, 'trousers, Diamond Hands'], [742, 'coat'], [3022, 'bare legs'], [5969, 'bare legs']].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') has no hole in an arm or a leg on any step', [one[0]], function () {
            eachStep(one[0], function (at, n, w) {
                const top = w.traits.Outfit === 'King of the Sea' ? 69 + DROP[n] : 50;      /* a short cape hides the arms above that; it has its own tests */
                for (let y = top; y <= 99; y++) {
                    for (let x = 20; x <= 76; x++) {
                        if (['nearLeg', 'farLeg', 'nearArm', 'farArm'].some(function (name) { return limb(n, name, x, y); })) assert.ok(at(x, y) !== null, 'step ' + (n + 1) + ' at ' + x + ',' + y);
                    }
                }
            });
        });
    });
    [[2227, 'Lightning skin'], [3022, 'Lightning skin, Fish Bowl'], [3609, 'Lightning skin, suit'], [854, 'halo and hoop'], [8694, 'Trident']].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') leaves no loose pixel behind', [one[0]], function () {
            const w = P.whale(one[0]), set = Walk.frames(w.art, w.traits);
            const whole = parts(set, set.idle.right[0], false).length;
            eachFrame(set, function (frame, name) {
                const now = parts(set, frame, false);
                assert.ok(now.length <= whole, name + ': ' + now.filter(function (p) { return p.length < 9; }).map(function (p) { return p.join(' '); }).join(' | '));
            });
        });
    });
    [[7752, 'Jewels on a bare arm'], [1, 'Jewels on a suit'], [8002, 'Diamond Hands']].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') shows no crack at the shoulder', [one[0]], function () {
            const w = P.whale(one[0]), set = Walk.frames(w.art, w.traits);
            /* on idle frame 3 the body is 1 up; walking it is lower */
            [['idle', 2, -1]].concat(DROP.map(function (drop, n) { return ['walk', n, drop]; })).forEach(function (at) {
                const frame = set[at[0]].right[at[1]];
                /* the slanted line from the shoulder to the armpit */
                [[31, 56], [32, 57], [33, 58], [34, 59], [34, 60]].forEach(function (p) {
                    assert.notStrictEqual(pixel(set, frame, p[0], p[1] + at[2]), null, at[0] + ' ' + (at[1] + 1) + ' at ' + p);
                });
            });
        });
    });
    [[2790, 'plain'], [2227, 'jeans'], [40, 'Bag Holder'], [8694, 'Trident']].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') walks without specks of ground in it', [one[0]], function () {
            const w = P.whale(one[0]), set = Walk.frames(w.art, w.traits);
            eachFrame(set, function (frame, name, action) {
                if (action === 'idle') return;
                const specks = parts(set, frame, true).filter(function (p) { return p.length <= 3 && p[0][1] > 52; });
                assert.strictEqual(specks.length, 0, name + ': ' + specks.map(function (p) { return p.join(' '); }).join(' | '));
            });
        });
    });
};

const wanted = process.argv.slice(2);
Object.keys(groups).filter(function (g) { return !wanted.length || wanted.includes(g); }).forEach(function (g) { groups[g](); });
console.log(passed + ' passed, ' + failed + ' failed, ' + skipped + ' skipped');
process.exitCode = failed ? 1 : 0;
