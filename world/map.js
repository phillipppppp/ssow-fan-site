/* ============================================================
   Whale World — the map: what lies on the ground, what stands on it,
   where you can't walk, where the light comes from and where the doors are.

   For now one corner of the town square, with the Cigar Lounge.

   All numbers are art pixels, the same size as the pixels of a whale.
   A thing stands on the ground with its lowest row on y, and x is its
   left side. Where a whale is: the spot between its feet.

   Works in the browser (window.WorldMap) and in Node, for
   tools/test-world-town.js.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./art/town.js'));
    else root.WorldMap = factory(root.TownArt);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Art) {
    'use strict';

    const W = 1216, H = 1046;
    const HX = 234, FOOT = 560;                       /* the left side of the lounge, and where it stands */
    const NORTH = 96;                                 /* the wall at the end of the lane; behind it the rest of the town begins */
    const LANE = 606, LANE_END = 724, YARD = 232;     /* the lane beside the lounge, and where the yard behind it begins */
    const CURB = FOOT + 57, STREET = CURB + 7, QUAY = STREET + 253, WATER = QUAY + 60;      /* the first rows of the edge of the pavement, the street, the quay and the water */

    /* ---------- the ground, from the bottom up: a picture that is repeated over an area ---------- */

    const ground = [
        { art: 'grass', x: 0, y: 0, w: W, h: FOOT },
        { art: 'cobbles', x: YARD, y: NORTH, w: LANE_END - YARD, h: FOOT - NORTH },
        { art: 'curbSide', x: YARD, y: NORTH, w: 5, h: FOOT - NORTH }, { art: 'curbSide', x: LANE_END - 2, y: NORTH, w: 5, h: FOOT - NORTH },
        { art: 'pavement', x: 0, y: FOOT - 33, w: W, h: CURB - FOOT + 33 },
        { art: 'curb', x: 0, y: CURB, w: W, h: 7 },
        { art: 'cobbles', x: 0, y: STREET, w: W, h: QUAY - STREET },
        { art: 'quay', x: 0, y: QUAY, w: W, h: 22 },
        { art: 'quayWall', x: 0, y: QUAY + 22, w: W, h: 50 }
    ];
    const water = { x: 0, y: WATER, w: W, h: H - WATER };

    /* winter: the snow on top of that, except on the path to the door, where somebody shovelled */
    const swept = { x: HX + 182, y: FOOT - 33, w: 124, h: 151 }, END = swept.y + swept.h, RIGHT = swept.x + swept.w;
    const snow = [
        { art: 'snowGarden', x: 0, y: 0, w: W, h: FOOT - 33 }, { art: 'snowField', x: YARD, y: NORTH, w: LANE_END - YARD, h: FOOT - 33 - NORTH },
        { art: 'snowCurbSide', x: YARD, y: NORTH, w: 6, h: FOOT - 33 - NORTH }, { art: 'snowCurbSide', x: LANE_END - 2, y: NORTH, w: 6, h: FOOT - 33 - NORTH },
        { art: 'snowField', x: 0, y: swept.y, w: swept.x, h: QUAY + 16 - swept.y }, { art: 'snowField', x: RIGHT, y: swept.y, w: W - RIGHT, h: QUAY + 16 - swept.y }, { art: 'snowField', x: swept.x, y: END, w: swept.w, h: QUAY + 16 - END },
        { art: 'snowCurb', x: 0, y: CURB, w: swept.x, h: 8 }, { art: 'snowCurb', x: RIGHT, y: CURB, w: W - RIGHT, h: 8 }
    ];
    /* the bank along that path, and stones that the wind blew clean: their place is a multiple of 128, to fit the stones below */
    const drifts = [
        { art: 'bank', x: swept.x - 10, y: swept.y }, { art: 'bareC', x: 0, y: 768 }, { art: 'bareA', x: 128, y: 640 }, { art: 'bareB', x: 640, y: 640 }, { art: 'bareC', x: 512, y: 768 },
        { art: 'bareC', x: 896, y: 768 }, { art: 'bareA', x: 1024, y: 640 }, { art: 'bareA', x: 256, y: 128 }, { art: 'bareC', x: 512, y: 128 }
    ];

    /* ---------- what stands on the ground ---------- */

    const things = [
        /* the wall at the end of the lane, with a gate to the rest of the town */
        { art: 'wall', x: 0, y: NORTH }, { art: 'wall', x: 192, y: NORTH }, { art: 'wall', x: 384, y: NORTH }, { art: 'wall', x: 396, y: NORTH }, { art: 'post', x: 586, y: NORTH + 4 },
        { art: 'gate', x: 621, y: NORTH + 2 }, { art: 'post', x: 708, y: NORTH + 4 }, { art: 'wall', x: 742, y: NORTH }, { art: 'wall', x: 934, y: NORTH }, { art: 'wall', x: 1024, y: NORTH },
        /* the yard behind the lounge, and the garden beside it */
        { art: 'barrels', x: 262, y: 130 }, { art: 'box', x: 338, y: 122 }, { art: 'bench', x: 420, y: 124 }, { art: 'potC', x: 540, y: 112 }, { art: 'potB', x: 566, y: 118 }, { art: 'lamp', x: 690, y: 248 },
        { art: 'pine', x: 146, y: 361 }, { art: 'bush', x: 160, y: 452 }, { art: 'bush', x: 136, y: 508 }, { art: 'tree', x: 90, y: 246 }, { art: 'bush', x: 4, y: 132 },
        /* the garden on the other side of the lane */
        { art: 'tree', x: 756, y: 349 }, { art: 'pine', x: 806, y: 407 }, { art: 'bush', x: 742, y: 214 }, { art: 'bush', x: 752, y: 483 }, { art: 'bush', x: 822, y: 491 },
        { art: 'tree', x: 1040, y: 300 }, { art: 'pine', x: 1118, y: 372 }, { art: 'pine', x: 960, y: 214 }, { art: 'bush', x: 1008, y: 470 }, { art: 'bush', x: 1106, y: 484 }, { art: 'bench', x: 916, y: 330 },
        { art: 'topiary', x: 872, y: 322 }, { art: 'lamp', x: 1020, y: 328 }, { art: 'bush', x: 1130, y: 190 }, { art: 'pine', x: 860, y: 190 },
        /* the wall between the gardens and the pavement */
        { art: 'wall', x: 54, y: FOOT - 27 }, { art: 'wall', x: 760, y: FOOT - 27 }, { art: 'wall', x: 952, y: FOOT - 27 }, { art: 'wall', x: 1024, y: FOOT - 27 }, { art: 'post', x: LANE_END, y: FOOT - 23 },
        /* the houses, and in front of them */
        { art: 'lounge', x: HX, y: FOOT }, { art: 'neighbour', x: -60, y: FOOT + 12 },
        { art: 'crates', x: 140, y: FOOT + 11 }, { art: 'bench', x: 268, y: FOOT + 29 }, { art: 'topiary', x: 373, y: FOOT + 15 }, { art: 'topiary', x: 537, y: FOOT + 15 }, { art: 'board', x: 586, y: FOOT + 31 },
        { art: 'lamp', x: 80, y: FOOT + 49 }, { art: 'lamp', x: 652, y: FOOT + 49 }, { art: 'potB', x: 736, y: FOOT + 5 }, { art: 'potA', x: 752, y: FOOT - 7 }, { art: 'potC', x: 790, y: FOOT + 3 },
        { art: 'bench', x: 868, y: FOOT + 4 }, { art: 'potA', x: 1070, y: FOOT - 5 }, { art: 'potC', x: 1116, y: FOOT + 1 }, { art: 'lamp', x: 1010, y: FOOT + 49 },
        /* the square */
        { art: 'teacup', x: 772, y: 778 }, { art: 'tree', x: 1034, y: 764 }, { art: 'bush', x: 1122, y: 700 },
        /* the quay */
        { art: 'lamp', x: 258, y: QUAY - 12 }, { art: 'lamp', x: 912, y: QUAY - 12 }, { art: 'bollard', x: 374, y: QUAY - 2 }, { art: 'bollard', x: 496, y: QUAY - 2 }, { art: 'bollard', x: 800, y: QUAY - 2 },
        { art: 'bollard', x: 1044, y: QUAY - 2 }, { art: 'lifebuoy', x: 132, y: QUAY - 14 }, { art: 'lobsterPot', x: 1090, y: QUAY - 28 }, { art: 'lobsterPot', x: 1114, y: QUAY - 10 }, { art: 'net', x: 960, y: QUAY - 8 },
        { art: 'barrel', x: 1164, y: QUAY - 18 }, { art: 'box', x: 70, y: QUAY - 24 },
        { art: 'boat', x: 538, y: WATER + 65 }
    ];

    /* flat things on the ground: nobody bumps into them. `wild`: it grows or lies there, so snow covers it */
    const marks = [
        { art: 'steps', x: HX + 185, y: FOOT - 11 }, { art: 'drain', x: 666, y: STREET + 5 }, { art: 'rope', x: 452, y: QUAY - 24 },
        { art: 'moss', x: 246, y: FOOT, wild: true }, { art: 'moss', x: 566, y: FOOT + 1, wild: true }, { art: 'tuftB', x: 612, y: FOOT - 61, wild: true }, { art: 'tuftA', x: 700, y: 274, wild: true }, { art: 'tuftB', x: 626, y: 194, wild: true },
        { art: 'tuftA', x: 380, y: 150, wild: true }, { art: 'tuftB', x: 250, y: 176, wild: true }, { art: 'moss', x: 470, y: 97, wild: true }, { art: 'tuftA', x: 842, y: FOOT - 32, wild: true }, { art: 'moss', x: 1100, y: FOOT - 27, wild: true },
        { art: 'leaves', x: 60, y: STREET + 26, wild: true }, { art: 'leaves', x: 250, y: STREET + 34, wild: true }, { art: 'tuftB', x: 800, y: STREET + 40, wild: true }, { art: 'tuftA', x: 664, y: 809, wild: true }, { art: 'moss', x: 780, y: 746, wild: true },
        { art: 'tuftA', x: 894, y: 749, wild: true }, { art: 'tuftB', x: 74, y: 773, wild: true }, { art: 'leaves', x: 1066, y: 780, wild: true }, { art: 'leaves', x: 1006, y: 806, wild: true }, { art: 'leaves', x: 1150, y: 784, wild: true }
    ];

    /* birds sit on things: they come along wherever that is */
    const birds = [{ art: 'gull', x: 1046, y: QUAY - 30, on: QUAY - 2 }, { art: 'gull', x: HX + 176, y: FOOT - 331, on: FOOT + 1 }, { art: 'gull', x: 140, y: QUAY - 79, on: QUAY - 13 }];

    /* ---------- where you can't walk: [left, top, width, height] ----------
       A thing is in the way where it stands on the ground, see "solids" in art/town.js. Something round becomes
       two boxes that lie across each other. */

    const LOW = 15;                                   /* what begins higher above the ground than this is not in the way of your feet */
    const SOLID = { lounge: [[9, -116, 366, 116]] };  /* from the left side and the foot; the lounge also closes its door */
    function blocks(art) {
        return SOLID[art] || (Art.solids[art] || []).filter(function (s) { return s[5] < LOW; }).flatMap(function (s) {
            const x = s[1], y = s[2] - s[4], w = s[3], h = s[4], cut = Math.round(w * 0.16), low = Math.round(h * 0.22);
            return s[0] === 'box' ? [[x, y, w, h]] : [[x + cut, y, w - 2 * cut, h], [x, y + low, w, h - 2 * low]];
        });
    }
    things.forEach(function (t) {
        const list = blocks(t.art);
        if (list.length) t.solid = list.map(function (s) { return [t.x + s[0], t.y + s[1], s[2], s[3]]; });
    });
    const walls = [[-50, -50, W + 100, NORTH + 50], [-50, -50, 56, H + 100], [W - 6, -50, 56, H + 100], [-50, QUAY + 14, W + 100, 300]]
        .concat(things.flatMap(function (t) { return t.solid || []; }));

    /* the room that the feet of a whale take, around the spot where it stands */
    const FEET = { left: 15, right: 15, up: 6, down: 2 };

    function free(x, y) {
        for (let i = 0; i < walls.length; i++) {
            const r = walls[i];
            if (x + FEET.right > r[0] && x - FEET.left < r[0] + r[2] && y + FEET.down > r[1] && y - FEET.up < r[1] + r[3]) return false;
        }
        return true;
    }

    /* ---------- steps: who stands on them stands so much higher ---------- */

    const steps = [{ x: HX + 198, y: FOOT - 12, w: 92, h: 30, up: 10 }, { x: HX + 186, y: FOOT - 12, w: 116, h: 36, up: 5 }];

    function up(x, y) {
        const on = steps.find(function (s) { return x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h; });
        return on ? on.up : 0;
    }

    /* ---------- doors: the area in front of them where the name shows ---------- */

    const doors = [{ name: 'Cigar Lounge', x: HX + 210, y: FOOT, w: 68, h: 36, sign: { x: HX + 244, y: FOOT - 108 } }];

    function doorAt(x, y) {
        return doors.find(function (d) { return x >= d.x && x < d.x + d.w && y >= d.y && y < d.y + d.h; }) || null;
    }

    /* ---------- light: [from the left side, from its foot, half width, half height, colour, strength, glow] ----------
       What it lights up, and how much the air around it glows. */

    const LAMP = [255, 184, 104], ROOM = [255, 160, 78], SIGN = [255, 196, 104];
    const LIGHTS = {
        lamp: [[22, -110, 58, 58, LAMP, 0.5, 0.8], [22, -5, 140, 80, LAMP, 0.88, 0]],
        lounge: [
            [193, -86, 46, 46, LAMP, 0.7, 0.6], [295, -86, 46, 46, LAMP, 0.7, 0.6],                      /* the lamps beside the door */
            [244, 20, 96, 54, LAMP, 0.75, 0], [107, 22, 126, 52, ROOM, 0.75, 0], [330, 20, 62, 40, ROOM, 0.6, 0],      /* on the pavement */
            [107, -76, 112, 60, ROOM, 0.45, 0.32], [330, -76, 48, 48, ROOM, 0.4, 0.28], [244, -80, 50, 66, ROOM, 0.4, 0.26],
            [134, -157, 62, 34, SIGN, 0.55, 0.42], [196, -157, 62, 34, SIGN, 0.55, 0.42], [258, -157, 62, 34, SIGN, 0.55, 0.42],
            [58, -204, 40, 40, ROOM, 0.4, 0.3], [244, -204, 40, 40, ROOM, 0.4, 0.3], [322, -204, 40, 40, ROOM, 0.4, 0.3], [122, -261, 40, 40, ROOM, 0.4, 0.3]
        ],
        neighbour: [[103, -207, 38, 38, ROOM, 0.4, 0.3], [53, -143, 42, 42, ROOM, 0.4, 0.3], [147, -143, 42, 42, ROOM, 0.4, 0.3], [153, -59, 50, 46, ROOM, 0.45, 0.3], [153, 14, 70, 40, ROOM, 0.55, 0]],
        boat: [[153, -128, 60, 60, LAMP, 0.7, 0.7], [79, -60, 54, 40, ROOM, 0.5, 0.35], [160, -46, 110, 44, LAMP, 0.45, 0]]
    };
    const lights = things.flatMap(function (t) {
        return (LIGHTS[t.art] || []).map(function (l) { return { x: t.x + l[0], y: t.y + l[1], rx: l[2], ry: l[3], colour: l[4], strength: l[5], glow: l[6] }; });
    });

    /* on the water: the lamps that shine back, [x, first row, width, how far down], and where the sun or the moon glitters */
    const mirrors = [[280, WATER + 6, 13, 62], [934, WATER + 6, 13, 62], [691, WATER + 62, 9, 44], [606, WATER + 64, 7, 30], [628, WATER + 64, 7, 30]];
    const glitter = { sunset: { x: 294, wide: 150 }, night: { x: 1044, wide: 95 } };

    /* where smoke comes out, each in its own time, and the strings of lights that hang in winter */
    const chimneys = [{ x: HX + 265, y: FOOT - 371, on: FOOT + 1, late: 0 }, { x: HX + 282, y: FOOT - 371, on: FOOT + 1, late: 0.45 }, { x: 605, y: WATER - 55, on: WATER + 66, late: 0.2 }];
    const garlands = [{ art: 'lights', x: HX + 20, y: FOOT - 202, on: FOOT }];

    function snowy(x, y) { return !(x > swept.x && x < swept.x + swept.w && y > swept.y && y < swept.y + swept.h); }

    return {
        w: W, h: H, start: { x: HX + 244, y: FOOT + 48 }, ground: ground, water: water, snow: snow, drifts: drifts, mirrors: mirrors, glitter: glitter, things: things, marks: marks, birds: birds, garlands: garlands,
        chimneys: chimneys, lights: lights, doors: doors, FEET: FEET, free: free, up: up, doorAt: doorAt, snowy: snowy
    };
});
