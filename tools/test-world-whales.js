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
     bot     the same steps as the Whale Fetcher bot, except beside the arms
     holes   the ground shows through a halo, a hoop and a crown
     still   a standing whale looks exactly like its official picture
     arms    clean arms while walking
     legs    a lifted leg stays behind the clothes, hems stay in place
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
   below its standing height; HAND: how far the near hand is from its standing place on
   the body; limb(n, name, x, y): is spot x, y of step n part of this arm or leg? */
const DROP = [1, 2, 1, 1, 2, 1];
const HAND = Poses.STEPS.map(function (step) { return step.hand; });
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
        const NOD = [1, 1, 0, 0, 0, 0];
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
    [[475, 'dress', 90], [6613, 'dress', 90], [125, 'sun dress', 87], [1859, 'sun dress', 87], [1707, 'toga', 87], [3351, 'robe', 87], [1379, 'fur', 85],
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

/* ---------- bot: the same steps as the Whale Fetcher bot ----------
   Its GIFs show the whale on its own background, at 5 screen pixels
   per art pixel, with 4 empty columns and rows around it and a ground
   line and shadow below. We leave out the ground, so on the last rows
   only the whale's own pixels are compared.
   We differ on purpose in a few places, and only there. The other groups
   check what we show instead. What the bot does there:
     beside the arms   it leaves shadow and outline colours, and moves
                       trapped background over the body
     between the shoes two pixels of ground on walk frame 3
     a golden or ice   it moves in one piece, so the shoulder hops and a crack
     arm               opens; it is also duller on steps 2 and 6, and there our
                       hand has to be exactly the colour that the bot made duller
     a pipe            it is cut in two at the neck
     the second money  only the slice that the picture shows moves
     bag
     a coat or a dress an edge of the lifted leg shows beside it */
const DULL = { 1: [0.72, 0.88], 5: [0.53, 0.85] };      /* colour kept, brightness kept: the bot's FIN_DULL */
function dulled(c, keep) {
    const v = [c >> 16 & 255, c >> 8 & 255, c & 255], max = Math.max(...v);
    return v.reduce(function (all, one) { return all * 256 + Math.round(keep[1] * (max - keep[0] * (max - one))); }, 0);
}
const MOST = 45;      /* pixels per frame */
function besideArms(x, y) { return (y >= 55 && y <= 78 && (x <= 41 || x >= 61)) || (x === 51 && (y === 95 || y === 96)); }
function drawnOurWay(traits, x, y) {
    if (traits.Fin === 'Jewels' || traits.Fin === 'Diamond Hands') return x <= 41 && y >= 44 && y <= 74;
    if (traits.Fin === 'Money Bags') return x >= 55 && x <= 75 && y >= 66 && y <= 90;
    if (traits.Mouth === 'Pipe' && x >= 62 && y >= 45 && y <= 51) return true;
    return (traits.Outfit === 'Doctor' || traits.Outfit === 'Caveman') && x <= 37 && y >= 81 && y <= 89;
}
groups.bot = function () {
    const dir = path.join(P.DIR, 'bot');
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(function (f) { return /^whale_\d+_(walk|idle)_v3\.gif$/.test(f); }) : [];
    if (!files.length) { skipped++; console.log('skip  bot (its GIFs are not in ' + dir + ')'); }
    files.forEach(function (file) {
        const id = Number(file.split('_')[1]), action = file.split('_')[2];
        test('#' + id + ' ' + action + ' matches the bot', [id], function () {
            const w = P.whale(id), bg = w.art[0];
            const gif = P.readGif(fs.readFileSync(path.join(dir, file)));
            const set = Walk.frames(w.art, w.traits);
            const mine = set[action].right, worn = w.traits.Fin === 'Jewels' || w.traits.Fin === 'Diamond Hands';
            assert.strictEqual(mine.length, gif.frames.length, 'number of frames');
            assert.strictEqual(set[action].ms, gif.frames[0].ms, 'speed');
            let wrong = 0, first = '';
            gif.frames.forEach(function (frame, n) {
                let beside = 0;
                for (let y = -4; y < 101; y++) {
                    for (let x = -4; x < 104; x++) {
                        const theirs = frame.rgb[((y + 4) * 5 + 2) * gif.w + (x + 4) * 5 + 2];
                        const ours = pixel(set, mine[n], x, y);
                        if (ours === null ? y >= 99 || theirs === bg : ours === theirs) continue;
                        if (worn && action === 'walk' && DULL[n] && ours !== null && dulled(ours, DULL[n]) === theirs) continue;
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

/* ---------- arms: clean arms while walking ---------- */
groups.arms = function () {
    const walking = function (id, step) {
        const w = P.whale(id), set = Walk.frames(w.art, w.traits);
        return function (x, y) { return pixel(set, set.walk.right[step - 1], x, y); };
    };
    test('#854 the ground shows between body and far arm when it swings forward', [854], function () {
        const at = walking(854, 2);                   /* the body is 1 down, the hand 5 forward and 3 up */
        assert.strictEqual(at(62, 69), 0x410e21);     /* the shirt's own edge */
        assert.strictEqual(at(63, 69), null);
        assert.strictEqual(at(65, 69), null);
        assert.strictEqual(at(68, 69), 0x507d84);     /* the edge of the hand */
    });
    test('#854 the shadow line on the sleeve stays one pixel wide', [854], function () {
        const at = walking(854, 2);
        assert.strictEqual(at(62, 61), 0x8c0000);
        assert.strictEqual(at(63, 61), 0xdf0000);
        assert.strictEqual(at(64, 61), 0xdf0000);
    });
    test('#854 a hand that moves down stretches the sleeve and shows the cuff once', [854], function () {
        const at = walking(854, 3);                   /* the hand is 1 forward and 2 down */
        /* the last row of the sleeve, twice more, then the cuff */
        [66, 67].forEach(function (y) {
            assert.strictEqual(at(65, y), 0xdf0000, 'row ' + y);
            assert.strictEqual(at(68, y), 0xdf0000, 'row ' + y);
        });
        assert.strictEqual(at(64, 68), 0xbf0000);
        assert.strictEqual(at(66, 68), 0xdf0000);
        assert.strictEqual(at(67, 68), 0x8fb6bc);
    });
    /* Money Bags: of the second bag the picture shows only what sticks out behind the leg.
       It is the first bag again, 37 columns further. */
    [[3395, 'trousers'], [5024, 'no clothes'], [6441, 'dress']].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') the second money bag is whole when it swings forward', [one[0]], function () {
            const at = walking(one[0], 2), art = P.whale(one[0]).art;      /* the hands are 5 forward and 3 up */
            for (let y = 80; y <= 86; y++) {
                for (let x = 59; x <= 62; x++) {
                    assert.strictEqual(hex(at(x + 5, y - 3) || 0), hex(art[y * 100 + x - 37]), 'at ' + (x + 5) + ',' + (y - 3));
                }
            }
        });
        test('#' + one[0] + ' (' + one[1] + ') the second money bag stays behind the body when it swings back', [one[0]], function () {
            const at = walking(one[0], 4), art = P.whale(one[0]).art;      /* the hands are 1 back and 1 down */
            [[61, 77], [61, 78], [62, 79], [62, 80], [62, 81], [62, 82]].forEach(function (p) {
                assert.strictEqual(hex(at(p[0], p[1]) || 0), hex(art[p[1] * 100 + p[0]]), 'the edge of the body at ' + p);
            });
        });
    });
    [[8002, 'Diamond Hands'], [2843, 'Diamond Hands'], [1, 'Jewels'], [5195, 'Jewels']].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') the shoulder of a golden or ice arm stays on the body', [one[0]], function () {
            const w = P.whale(one[0]), set = Walk.frames(w.art, w.traits);
            set.walk.right.forEach(function (frame, n) {
                const down = n === 1 || n === 4 ? 1 : 0;                   /* the body dips on steps 2 and 5 */
                for (let y = 48; y < 56; y++) {
                    for (let x = 22; x < 36; x++) {
                        assert.strictEqual(pixel(set, frame, x, y + down), pixel(set, set.idle.right[0], x, y), 'step ' + (n + 1) + ' at ' + x + ',' + (y + down));
                    }
                }
            });
        });
    });
    /* The far arm goes on behind the edge of a vest or a dress. When it swings out, no dot of them comes along. */
    [[5992, 'vest'], [778, 'toga'], [125, 'dress'], [442, 'shirt']].forEach(function (one) {
        test('#' + one[0] + ' the far arm takes nothing of the ' + one[1] + ' along', [one[0]], function () {
            const still = standing(one[0]), at = walking(one[0], 2), arm = [];
            for (let y = 66; y <= 72; y++) for (let x = 63; x <= 80; x++) arm.push(still(x, y));      /* below the armpit it is all arm */
            for (let y = 61; y <= 66; y++) {
                for (let x = 65; x <= 80; x++) assert.ok(arm.includes(at(x, y)), 'at ' + x + ',' + y + ' ' + hex(at(x, y) || 0));
            }
        });
    });
    /* On the pictures a golden or ice arm ends in one outline colour, all the way from the shoulder to the hand. */
    [['Diamond Hands', 0x0b305f, [8002, 32, 162, 3681, 2505]], ['Jewels', 0x915816, [1, 1193, 4971, 5195, 7752]]].forEach(function (kind) {
        kind[2].forEach(function (id) {
            test('#' + id + ' (' + kind[0] + ') nothing sticks out past the outline of the arm', [id], function () {
                const outside = [];
                [1, 2, 3, 4, 5, 6].forEach(function (step) {
                    const at = walking(id, step);
                    for (let y = 53; y <= 72; y++) {
                        let x = 0;
                        while (at(x, y) === null) x++;
                        if (at(x, y) !== kind[1]) outside.push('step ' + step + ' at ' + x + ',' + y + ' ' + hex(at(x, y)));
                    }
                });
                assert.strictEqual(outside.length, 0, outside.length + ' rows: ' + outside.slice(0, 5).join('; '));
            });
        });
    });
    [[8002, 'Diamond Hands'], [5654, 'Diamond Hands'], [6213, 'Jewels']].forEach(function (one) {
        test('#' + one[0] + ' (Astronaut, ' + one[1] + ') the badge on the shoulder does not smear past the arm', [one[0]], function () {
            [2, 6].forEach(function (step) {
                const at = walking(one[0], step);
                for (let y = 48; y < 62; y++) {
                    for (let x = 24; x < 30; x++) assert.notStrictEqual(at(x, y), 0xffd800, 'step ' + step + ' at ' + x + ',' + y);
                }
            });
        });
    });
};

/* ---------- legs: a lifted leg goes up behind the clothes ----------
   A hem that belongs to the shorts must not go along, or it would blink
   on and off with every step. And nothing of the leg may show beside a
   dress, a coat or a robe above its hem. */
groups.legs = function () {
    [[436, 'Astronaut', 'red bands', 84], [8002, 'Astronaut', 'red bands', 84], [5992, 'Construction Worker', 'grey hem', 85]].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') keeps the ' + one[2] + ' in place on every step', [one[0]], function () {
            const w = P.whale(one[0]), set = Walk.frames(w.art, w.traits), still = standing(one[0]);
            set.walk.right.forEach(function (frame, n) {
                const down = n === 1 || n === 4 ? 1 : 0;                   /* the body dips on steps 2 and 5 */
                for (let y = one[3]; y <= 85; y++) {
                    for (let x = 38; x <= 62; x++) {
                        if (still(x, y) === null) continue;                /* between the legs */
                        assert.strictEqual(hex(pixel(set, frame, x, y + down) || 0), hex(still(x, y)), 'step ' + (n + 1) + ' at ' + x + ',' + (y + down));
                    }
                }
            });
        });
    });
    /* the last number is the row where the hem ends; the hands end above row 82 */
    [[42, 'Actress', 91], [458, 'Barista', 90], [1439, 'Crusader', 87], [742, 'Doctor', 89], [778, 'Philosopher', 88], [2044, 'Play Boy', 88],
        [125, 'Sun Dress', 88], [1707, 'Tech CEO', 88]].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') shows nothing of a lifted leg beside the clothes', [one[0]], function () {
            const w = P.whale(one[0]), set = Walk.frames(w.art, w.traits), still = standing(one[0]);
            const edges = function (at) {
                const row = Array.from({ length: 100 }, function (_, x) { return at(x) !== null; });
                return row.indexOf(true) + ' to ' + row.lastIndexOf(true);
            };
            set.walk.right.forEach(function (frame, n) {
                const down = n === 1 || n === 4 ? 1 : 0;                   /* the body dips on steps 2 and 5 */
                for (let y = 82; y < one[2]; y++) {
                    assert.strictEqual(edges(function (x) { return pixel(set, frame, x, y + down); }), edges(function (x) { return still(x, y); }), 'step ' + (n + 1) + ' row ' + (y + down));
                }
            });
        });
    });
};

/* ---------- colours: nothing blinks ----------
   In the animations the bot was measured from, a golden or ice arm turns dull on
   steps 2 and 6. Those files lost colours when they were saved (a purple comic
   turns pink in them too), so here every step keeps the colours of the picture. */
groups.colours = function () {
    [[8002, 'Diamond Hands'], [4901, 'Diamond Hands, Ice skin'], [1, 'Jewels'], [7752, 'Jewels'], [2227, 'Lightning skin'], [6494, 'comic']].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') keeps its colours on every step', [one[0]], function () {
            const w = P.whale(one[0]), set = Walk.frames(w.art, w.traits), known = new Set(w.art);
            set.walk.right.forEach(function (frame, n) {
                const strange = new Set();
                for (let y = 0; y < 75; y++) {                  /* above the legs: the far one is darker on purpose */
                    for (let x = -4; x < 104; x++) {
                        const c = pixel(set, frame, x, y);
                        if (c !== null && frame[index(set, x, y) + 3] === 255 && !known.has(c)) strange.add(hex(c));
                    }
                }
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
    const walking = function (id, step) {
        const w = P.whale(id), set = Walk.frames(w.art, w.traits);
        return function (x, y) { return pixel(set, set.walk.right[step - 1], x, y); };
    };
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
    test('#1145 the cape shows behind the far arm when it swings forward', [1145], function () {
        const at = walking(1145, 2);                  /* the body and the cape are 1 down */
        assert.strictEqual(at(63, 74), INSIDE);
        assert.strictEqual(at(67, 74), INSIDE);
        assert.strictEqual(at(68, 74), EDGE);
        assert.strictEqual(at(69, 74), null);
    });
    test('#6494 the cape is whole where the comic was', [6494], function () {
        const at = walking(6494, 2);
        assert.strictEqual(at(24, 71), EDGE);
        assert.strictEqual(at(26, 76), INSIDE);
        assert.strictEqual(at(26, 77), EDGE);
        assert.strictEqual(at(29, 81), INSIDE);
        assert.strictEqual(at(28, 81), EDGE);
        assert.strictEqual(at(27, 81), null);
    });
    test('#1145 the cape behind a lifted foot is dark red up to its edge', [1145], function () {
        const at = walking(1145, 1);                  /* the far foot is 3 up */
        [55, 58, 61, 64].forEach(function (x) { assert.strictEqual(at(x, 98), INSIDE, 'column ' + x); });
        assert.strictEqual(at(65, 98), EDGE);
        assert.strictEqual(at(66, 98), null);
    });
};

/* ---------- head: what hangs from the head moves with it ----------
   The head moves apart from the body, cut at the neck (row 46). On idle
   frame 2 only the head is 1 up; on walk frame 2 it is 1 down and 1 forward. */
groups.head = function () {
    const moved = function (id, action, step) {
        const w = P.whale(id), set = Walk.frames(w.art, w.traits);
        return function (x, y) { return pixel(set, set[action].right[step - 1], x, y); };
    };
    test('#2227 the whole pipe moves with the head', [2227], function () {
        const idle = moved(2227, 'idle', 2), walk = moved(2227, 'walk', 2);
        [66, 68, 70].forEach(function (x) {
            assert.strictEqual(idle(x, 49), 0x572c38, 'idle, column ' + x);
            assert.strictEqual(idle(x, 50), x === 66 ? 0xae8516 : null, 'idle, column ' + x);     /* 66: the shoulder's edge */
            assert.strictEqual(walk(x + 1, 51), 0x572c38, 'walk, column ' + (x + 1));
        });
    });
    test('#2152 the tail of the fish does not stay behind', [2152], function () {
        const at = moved(2152, 'idle', 2);
        assert.strictEqual(at(68, 45), 0x6440d8);
        assert.strictEqual(at(68, 46), null);
    });
    test('#3022 the whole fish bowl moves with the head, with the body below its rim', [3022], function () {
        const idle = moved(3022, 'idle', 2), walk = moved(3022, 'walk', 2);
        assert.strictEqual(idle(55, 52), 0x424556);
        assert.strictEqual(idle(55, 53), 0xe8bd4c);
        [50, 55, 63].forEach(function (x) { assert.strictEqual(walk(x, 54), 0x424556, 'walk, column ' + x); });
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
        assert.deepStrictEqual(read(set, set.walk.left[0], 39, 57, TWENTY_FOUR, 0xfcfcfc), TWENTY_FOUR);
        assert.deepStrictEqual(read(set, set.walk.left[1], 39, 58, TWENTY_FOUR, 0xfcfcfc), TWENTY_FOUR);     /* the body is 1 down */
    });
    [6996, 7010].forEach(function (id) {
        test('#' + id + ' the word ROCK reads right in both directions, standing and walking', [id], function () {
            const w = P.whale(id), set = Walk.frames(w.art, w.traits);
            /* on the picture it starts at column 50, row 56; mirrored, its box starts at 99 - (50 + 9) = 40 */
            assert.deepStrictEqual(read(set, set.idle.right[0], 50, 56, ROCK, 0xc3cbdb), ROCK);
            assert.deepStrictEqual(read(set, set.idle.left[0], 40, 56, ROCK, 0xc3cbdb), ROCK);
            assert.deepStrictEqual(read(set, set.walk.left[1], 40, 57, ROCK, 0xc3cbdb), ROCK);     /* the body is 1 down */
        });
    });
    test('#784 the bunny hood stays on top of the word ROCK', [784], function () {
        const w = P.whale(784), set = Walk.frames(w.art, w.traits);
        /* the tip of the hood covers three spots of the first row; on the left they are columns 44 to 46 */
        assert.deepStrictEqual(read(set, set.idle.right[0], 50, 56, ROCK, 0xc3cbdb), ['###...##.#', ROCK[1], ROCK[2]]);
        assert.deepStrictEqual(read(set, set.idle.left[0], 40, 56, ROCK, 0xc3cbdb), ['####...#.#', ROCK[1], ROCK[2]]);
        [44, 45, 46].forEach(function (x) { assert.strictEqual(pixel(set, set.idle.left[0], x, 56), 0xfcfcfc, 'column ' + x); });
    });
    [3395, 5024, 6441].forEach(function (id) {
        test('#' + id + ' (Money Bags) the $ on the second bag reads right too', [id], function () {
            const w = P.whale(id), set = Walk.frames(w.art, w.traits);
            /* 37 columns after the first one; on step 2 the hand is 5 forward and 3 up. The hand covers its last column. */
            const most = DOLLAR.map(function (row) { return row.slice(0, 6); });
            assert.deepStrictEqual(read(set, set.walk.right[1], 58 + 5, 73, most, 0x0a5d45), most);
            assert.deepStrictEqual(read(set, set.walk.left[1], 99 - (58 + 5 + 6), 73, DOLLAR, 0x0a5d45), DOLLAR);
        });
    });
    [[3015, 'Bag Holder'], [3395, 'Money Bags']].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') the $ reads right in both directions', [one[0]], function () {
            const w = P.whale(one[0]), set = Walk.frames(w.art, w.traits);
            /* on the picture it starts at column 21, row 76; mirrored, its box starts at 99 - (21 + 6) = 72 */
            assert.deepStrictEqual(read(set, set.idle.right[0], 21, 76, DOLLAR, 0x0a5d45), DOLLAR);
            assert.deepStrictEqual(read(set, set.idle.left[0], 72, 76, DOLLAR, 0x0a5d45), DOLLAR);
            /* walk frame 3: the hand is 1 forward (to the left now) and 2 down */
            assert.deepStrictEqual(read(set, set.walk.left[2], 71, 78, DOLLAR, 0x0a5d45), DOLLAR);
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
            [['idle', 2, 0, -1], ['walk', 2, 1, 0], ['walk', 5, 2, 0]].forEach(function (at) {
                const frame = set[at[0]].right[at[1]];
                /* the slanted line from the shoulder to the armpit */
                [[31, 56], [32, 57], [33, 58], [34, 59], [34, 60]].forEach(function (p) {
                    assert.notStrictEqual(pixel(set, frame, p[0], p[1] + at[3]), null, at[0] + ' ' + (at[1] + 1) + ' at ' + p);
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
