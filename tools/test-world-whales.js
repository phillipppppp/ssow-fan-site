/* ============================================================
   Whale World — tests for the walking whales.

       node tools/test-world-whales.js              everything
       node tools/test-world-whales.js bot          one group

   The pictures come from tools/world-pictures.js and stay in
   originals/ (git-ignored). A group whose pictures aren't on this
   computer is skipped, and says so.

     reference  the walk is the owner's walk: legs, arms and bounce, step by step
     bot     the same steps as the Whale Fetcher bot, except beside the arms
     holes   the ground shows through a halo, a hoop and a crown
     still   a standing whale looks exactly like its official picture
     arms    clean arms while walking
     legs    a lifted leg stays behind the clothes, hems stay in place
     colours no step shows a colour that is not in the picture
     cape    the cape stays whole behind the arms and the legs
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

const groups = {};
let passed = 0, failed = 0, skipped = 0;

function test(name, needs, run) {
    const missing = needs.filter(function (id) { return !P.have(id); });
    if (missing.length) { skipped++; console.log('skip  ' + name + ' (no picture of ' + missing.join(', ') + ')'); return; }
    try { run(); passed++; console.log('ok    ' + name); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e.message).split('\n').slice(0, 6).join('\n        ')); }
}

function hex(c) { return '#' + c.toString(16).padStart(6, '0'); }

/* one pixel of a finished frame: null when see-through, else 0xRRGGBB */
function pixel(set, frame, x, y) {
    const i = (y * set.w + x) * 4;
    return frame[i + 3] === 0 ? null : (frame[i] << 16) | (frame[i + 1] << 8) | frame[i + 2];
}

/* ---------- reference: the owner's walk, step by step ----------
   walk-reference.gif shows whale #5172 with the walk that every whale should
   have. It stays in originals/ and is never published. The outline of each
   step must be the same; a few spots may differ where ours is tidier. */
groups.reference = function () {
    const file = path.join(P.DIR, 'walk-reference.gif');
    if (!fs.existsSync(file)) { skipped++; console.log('skip  reference (no ' + file + ')'); return; }
    const gif = P.readGif(fs.readFileSync(file));
    const DROP = [1, 2, 1, 1, 2, 1];                                /* how far the body is below its standing height */
    const each = function (run) {
        const w = P.whale(5172), set = Walk.frames(w.art, w.traits);
        assert.strictEqual(gif.frames.length, set.walk.right.length);
        gif.frames.forEach(function (frame, n) {
            run(function (x, y) { return pixel(set, set.walk.right[n], x + 4, y + 4); },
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
                for (let y = 0; y < 105; y++) {
                    for (let x = 0; x < 108; x++) {
                        const theirs = frame.rgb[(y * 5 + 2) * gif.w + x * 5 + 2];
                        const ours = pixel(set, mine[n], x, y);
                        if (ours === null ? y >= 103 || theirs === bg : ours === theirs) continue;
                        if (worn && action === 'walk' && DULL[n] && ours !== null && dulled(ours, DULL[n]) === theirs) continue;
                        if (drawnOurWay(w.traits, x - 4, y - 4) || (besideArms(x - 4, y - 4) && ++beside <= MOST)) continue;
                        if (!wrong++) first = 'first: frame ' + (n + 1) + ' at ' + (x - 4) + ',' + (y - 4) + ' bot ' + hex(theirs) + ' ours ' + (ours === null ? 'empty' : hex(ours));
                    }
                }
            });
            assert.strictEqual(wrong, 0, wrong + ' pixels differ, ' + first);
        });
    });
};

/* the standing whale: the first idle frame, where nothing has moved yet.
   Spots are given as on the official picture (x, y from 0 to 99). */
function standing(id) {
    const w = P.whale(id), set = Walk.frames(w.art, w.traits);
    return function (x, y) { return pixel(set, set.idle.right[0], x + 4, y + 4); };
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
                    for (let y = 0; y < set.h; y++) {
                        for (let x = 0; x < set.w; x++) if (pixel(set, frame, x, y) === w.art[0] && !left++) first = (x - 4) + ',' + (y - 4);
                    }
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
            const i = ((y + 4) * set.w + x + 4) * 4, a = frame[i + 3] / 255, c = w.art[y * 100 + x];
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

/* ---------- arms: clean arms while walking ----------
   Spots on a walk frame, given as on the official picture. */
groups.arms = function () {
    const walking = function (id, step) {
        const w = P.whale(id), set = Walk.frames(w.art, w.traits);
        return function (x, y) { return pixel(set, set.walk.right[step - 1], x + 4, y + 4); };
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
                        assert.strictEqual(pixel(set, frame, x + 4, y + 4 + down), pixel(set, set.idle.right[0], x + 4, y + 4), 'step ' + (n + 1) + ' at ' + x + ',' + (y + down));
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
                        assert.strictEqual(hex(pixel(set, frame, x + 4, y + 4 + down) || 0), hex(still(x, y)), 'step ' + (n + 1) + ' at ' + x + ',' + (y + down));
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
                    assert.strictEqual(edges(function (x) { return pixel(set, frame, x + 4, y + 4 + down); }), edges(function (x) { return still(x, y); }), 'step ' + (n + 1) + ' row ' + (y + down));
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
                    for (let x = 0; x < set.w; x++) {
                        const c = pixel(set, frame, x, y + 4);
                        if (c !== null && frame[((y + 4) * set.w + x) * 4 + 3] === 255 && !known.has(c)) strange.add(hex(c));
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
        return function (x, y) { return pixel(set, set.walk.right[step - 1], x + 4, y + 4); };
    };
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
        return function (x, y) { return pixel(set, set[action].right[step - 1], x + 4, y + 4); };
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
        const w = P.whale(id), set = Walk.frames(w.art, w.traits), f = set.idle.right[0], i = ((y + 4) * set.w + x + 4) * 4;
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
                    for (let x = 36; x < 60; x++) assert.strictEqual(f[((y + 4) * set.w + x + 4) * 4 + 3], 255, action + ' ' + (n + 1) + ' at ' + x + ',' + y);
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
        /* on the picture it starts at column 47, row 57; mirrored, its box starts at 107 - (47 + 4 + 13) = 43 */
        assert.deepStrictEqual(read(set, set.idle.right[0], 51, 61, TWENTY_FOUR, 0xfcfcfc), TWENTY_FOUR);
        assert.deepStrictEqual(read(set, set.idle.left[0], 43, 61, TWENTY_FOUR, 0xfcfcfc), TWENTY_FOUR);
        assert.deepStrictEqual(read(set, set.walk.left[0], 43, 61, TWENTY_FOUR, 0xfcfcfc), TWENTY_FOUR);
        assert.deepStrictEqual(read(set, set.walk.left[1], 43, 62, TWENTY_FOUR, 0xfcfcfc), TWENTY_FOUR);     /* the body is 1 down */
    });
    [6996, 7010].forEach(function (id) {
        test('#' + id + ' the word ROCK reads right in both directions, standing and walking', [id], function () {
            const w = P.whale(id), set = Walk.frames(w.art, w.traits);
            /* on the picture it starts at column 50, row 56; mirrored, its box starts at 107 - (50 + 4 + 9) = 44 */
            assert.deepStrictEqual(read(set, set.idle.right[0], 54, 60, ROCK, 0xc3cbdb), ROCK);
            assert.deepStrictEqual(read(set, set.idle.left[0], 44, 60, ROCK, 0xc3cbdb), ROCK);
            assert.deepStrictEqual(read(set, set.walk.left[1], 44, 61, ROCK, 0xc3cbdb), ROCK);     /* the body is 1 down */
        });
    });
    test('#784 the bunny hood stays on top of the word ROCK', [784], function () {
        const w = P.whale(784), set = Walk.frames(w.art, w.traits);
        /* the tip of the hood covers three spots of the first row; on the left they are columns 48 to 50 */
        assert.deepStrictEqual(read(set, set.idle.right[0], 54, 60, ROCK, 0xc3cbdb), ['###...##.#', ROCK[1], ROCK[2]]);
        assert.deepStrictEqual(read(set, set.idle.left[0], 44, 60, ROCK, 0xc3cbdb), ['####...#.#', ROCK[1], ROCK[2]]);
        [48, 49, 50].forEach(function (x) { assert.strictEqual(pixel(set, set.idle.left[0], x, 60), 0xfcfcfc, 'column ' + x); });
    });
    [3395, 5024, 6441].forEach(function (id) {
        test('#' + id + ' (Money Bags) the $ on the second bag reads right too', [id], function () {
            const w = P.whale(id), set = Walk.frames(w.art, w.traits);
            /* 37 columns after the first one; on step 2 the hand is 5 forward and 3 up. The hand covers its last column. */
            const most = DOLLAR.map(function (row) { return row.slice(0, 6); });
            assert.deepStrictEqual(read(set, set.walk.right[1], 58 + 4 + 5, 77, most, 0x0a5d45), most);
            assert.deepStrictEqual(read(set, set.walk.left[1], 107 - (58 + 4 + 5 + 6), 77, DOLLAR, 0x0a5d45), DOLLAR);
        });
    });
    [[3015, 'Bag Holder'], [3395, 'Money Bags']].forEach(function (one) {
        test('#' + one[0] + ' (' + one[1] + ') the $ reads right in both directions', [one[0]], function () {
            const w = P.whale(one[0]), set = Walk.frames(w.art, w.traits);
            /* on the picture it starts at column 21, row 76; mirrored, its box starts at 107 - (21 + 4 + 6) = 76 */
            assert.deepStrictEqual(read(set, set.idle.right[0], 25, 80, DOLLAR, 0x0a5d45), DOLLAR);
            assert.deepStrictEqual(read(set, set.idle.left[0], 76, 80, DOLLAR, 0x0a5d45), DOLLAR);
            /* walk frame 3: the hand is 1 forward (to the left now) and 2 down */
            assert.deepStrictEqual(read(set, set.walk.left[2], 75, 82, DOLLAR, 0x0a5d45), DOLLAR);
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
        if (!empty || !open) out.push(part.map(function (p) { return [p % set.w - 4, Math.floor(p / set.w) - 4]; }));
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
                    assert.notStrictEqual(pixel(set, frame, p[0] + 4, p[1] + 4 + at[3]), null, at[0] + ' ' + (at[1] + 1) + ' at ' + p);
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
