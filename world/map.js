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
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.WorldMap = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const W = 1152, H = 832;
    const STREET = 411, QUAY = 664, WATER = 724;      /* the first rows of the street, the quay and the water */

    /* ---------- the ground, from the bottom up: a picture that is repeated over an area ---------- */

    const ground = [
        { art: 'grass', x: 0, y: 0, w: W, h: 340 },
        { art: 'pavement', x: 0, y: 332, w: W, h: 72 },
        { art: 'curb', x: 0, y: 404, w: W, h: 7 },
        { art: 'cobbles', x: 0, y: STREET, w: W, h: QUAY - STREET },
        { art: 'pavement', x: 0, y: 404, w: 172, h: 64 },
        { art: 'curb', x: 0, y: 468, w: 172, h: 7 },
        { art: 'curbSide', x: 170, y: 404, w: 3, h: 70 },
        { art: 'quay', x: 0, y: QUAY, w: W, h: 22 },
        { art: 'quayWall', x: 0, y: QUAY + 22, w: W, h: 50 }
    ];
    const water = { x: 0, y: WATER, w: W, h: H - WATER };

    /* winter: the snow on top of that, except on the path to the door, where somebody shovelled */
    const swept = { x: 380, y: 372, w: 104, h: 118 }, END = swept.y + swept.h, RIGHT = swept.x + swept.w;
    const snow = [
        { art: 'snowGarden', x: 0, y: 0, w: W, h: 332 },
        { art: 'snowField', x: 0, y: 332, w: swept.x, h: 348 }, { art: 'snowField', x: RIGHT, y: 332, w: W - RIGHT, h: 348 }, { art: 'snowField', x: swept.x, y: END, w: swept.w, h: 680 - END },
        { art: 'snowCurb', x: 173, y: 404, w: swept.x - 173, h: 8 }, { art: 'snowCurb', x: RIGHT, y: 404, w: W - RIGHT, h: 8 },
        { art: 'snowCurb', x: 0, y: 468, w: 173, h: 8 }, { art: 'snowCurbSide', x: 170, y: 404, w: 6, h: 68 }
    ];
    /* the bank along that path, and stones that the wind blew clean: their place is a multiple of 128, to fit the stones below */
    const drifts = [
        { art: 'bank', x: swept.x - 10, y: swept.y }, { art: 'bareC', x: 0, y: 512 }, { art: 'bareA', x: 128, y: 512 }, { art: 'bareB', x: 512, y: 384 },
        { art: 'bareB', x: 768, y: 512 }, { art: 'bareA', x: 896, y: 512 }, { art: 'bareC', x: 512, y: 512 }
    ];

    /* ---------- what stands on the ground ---------- */

    const things = [
        /* the garden behind the wall */
        { art: 'pine', x: 566, y: 226 }, { art: 'tree', x: 640, y: 236 }, { art: 'pine', x: 748, y: 214 }, { art: 'pine', x: 826, y: 236 }, { art: 'tree', x: 900, y: 224 },
        { art: 'pine', x: 1010, y: 240 }, { art: 'pine', x: 1080, y: 222 }, { art: 'bush', x: 574, y: 286 }, { art: 'bush', x: 700, y: 292 }, { art: 'bush', x: 768, y: 288 },
        { art: 'bush', x: 960, y: 290 }, { art: 'bush', x: 1066, y: 288 }, { art: 'pine', x: 128, y: 236 }, { art: 'bush', x: 126, y: 300 },
        /* the wall and the gate to the rest of the town */
        { art: 'wall', x: 572, y: 336 }, { art: 'wall', x: 654, y: 336 }, { art: 'wall', x: 958, y: 336 }, { art: 'wall', x: 962, y: 336 },
        { art: 'post', x: 842, y: 340 }, { art: 'gate', x: 873, y: 338 }, { art: 'post', x: 960, y: 340 },
        /* the houses */
        { art: 'lounge', x: 190, y: 372 }, { art: 'neighbour', x: -52, y: 436 },
        /* in front of the lounge */
        { art: 'bench', x: 244, y: 394 }, { art: 'topiary', x: 350, y: 390 }, { art: 'topiary', x: 470, y: 390 }, { art: 'board', x: 524, y: 398 },
        { art: 'crates', x: 126, y: 428 }, { art: 'barrels', x: 66, y: 470 }, { art: 'flowers', x: 6, y: 462 },
        /* the square */
        { art: 'lamp', x: 580, y: 402 }, { art: 'bench', x: 700, y: 398 }, { art: 'flowers', x: 642, y: 357 }, { art: 'flowers', x: 794, y: 357 }, { art: 'flowers', x: 1010, y: 357 },
        { art: 'teacup', x: 736, y: 556 }, { art: 'tree', x: 984, y: 512 }, { art: 'lamp', x: 936, y: 402 }, { art: 'bush', x: 1078, y: 440 },
        /* the quay */
        { art: 'lamp', x: 214, y: 652 }, { art: 'lamp', x: 868, y: 652 }, { art: 'bollard', x: 330, y: 662 }, { art: 'bollard', x: 452, y: 662 }, { art: 'bollard', x: 756, y: 662 },
        { art: 'bollard', x: 1000, y: 662 }, { art: 'lifebuoy', x: 88, y: 650 }, { art: 'lobsterPot', x: 1046, y: 636 }, { art: 'lobsterPot', x: 1070, y: 654 }, { art: 'net', x: 912, y: 656 },
        { art: 'barrel', x: 1112, y: 646 }, { art: 'box', x: 30, y: 640 },
        { art: 'boat', x: 494, y: 782 }
    ];

    /* flat things on the ground: nobody bumps into them. `wild`: it grows or lies there, so snow covers it */
    const marks = [
        { art: 'step', x: 386, y: 372 }, { art: 'mat', x: 401, y: 386 }, { art: 'drain', x: 620, y: 416 }, { art: 'rope', x: 408, y: 640 },
        { art: 'tuftA', x: 712, y: 333, wild: true }, { art: 'tuftB', x: 612, y: 332, wild: true }, { art: 'tuftA', x: 1092, y: 334, wild: true }, { art: 'moss', x: 540, y: 368, wild: true }, { art: 'moss', x: 180, y: 404, wild: true },
        { art: 'tuftB', x: 286, y: 505, wild: true }, { art: 'tuftA', x: 620, y: 596, wild: true }, { art: 'tuftB', x: 900, y: 470, wild: true }, { art: 'moss', x: 728, y: 532, wild: true }, { art: 'tuftA', x: 850, y: 536, wild: true },
        { art: 'tuftB', x: 30, y: 560, wild: true }, { art: 'leaves', x: 1020, y: 530, wild: true }, { art: 'leaves', x: 960, y: 566, wild: true }, { art: 'leaves', x: 1096, y: 548, wild: true }, { art: 'leaves', x: 520, y: 460, wild: true },
        { art: 'tuftA', x: 1036, y: 503, wild: true }, { art: 'tuftB', x: 1066, y: 506, wild: true }
    ];

    /* birds sit on things: they come along wherever that is */
    const birds = [{ art: 'gull', x: 1002, y: 634, on: 662 }, { art: 'gull', x: 420, y: 42, on: 373 }, { art: 'gull', x: 96, y: 585, on: 651 }];

    /* ---------- where you can't walk: [from the left side, from its foot, width, height] ---------- */

    const SOLID = {
        lounge: [[0, -340, 380, 340]], neighbour: [[10, -300, 186, 300]], teacup: [[6, -28, 110, 18], [18, -36, 86, 34]], lamp: [[12, -9, 16, 9]], bench: [[4, -22, 84, 22]],
        crates: [[3, -36, 84, 36]], box: [[2, -28, 38, 28]], barrel: [[4, -14, 28, 14]], barrels: [[2, -26, 62, 26]], topiary: [[10, -14, 24, 14]], flowers: [[8, -16, 40, 16]],
        bush: [[6, -18, 72, 18]], tree: [[52, -14, 36, 14]], pine: [[42, -10, 16, 10]], wall: [[0, -16, 192, 16]], post: [[2, -18, 28, 18]], gate: [[0, -12, 88, 12]],
        bollard: [[6, -10, 16, 10]], lifebuoy: [[5, -8, 30, 8]], lobsterPot: [[3, -18, 42, 18]], net: [[3, -20, 66, 20]], board: [[6, -10, 32, 10]]
    };
    things.forEach(function (t) {
        if (SOLID[t.art]) t.solid = SOLID[t.art].map(function (s) { return [t.x + s[0], t.y + s[1], s[2], s[3]]; });
    });
    const walls = [[-50, -50, W + 100, 366], [-50, -50, 56, H + 100], [W - 6, -50, 56, H + 100], [100, 0, 100, 400], [-50, QUAY + 14, W + 100, 300]]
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

    /* ---------- doors: the area in front of them where the name shows ---------- */

    const doors = [{ name: 'Cigar Lounge', x: 398, y: 372, w: 68, h: 40, sign: { x: 432, y: 268 } }];

    function doorAt(x, y) {
        return doors.find(function (d) { return x >= d.x && x < d.x + d.w && y >= d.y && y < d.y + d.h; }) || null;
    }

    /* ---------- light: [from the left side, from its foot, half width, half height, colour, strength, glow] ----------
       What it lights up, and how much the air around it glows. */

    const LAMP = [255, 184, 104], ROOM = [255, 160, 78], SIGN = [255, 196, 104];
    const LIGHTS = {
        lamp: [[20, -105, 58, 58, LAMP, 0.5, 0.8], [20, -4, 140, 72, LAMP, 0.88, 0]],
        lounge: [
            [190, -96, 46, 46, LAMP, 0.7, 0.6], [293, -96, 46, 46, LAMP, 0.7, 0.6],                      /* the lamps beside the door */
            [242, 14, 92, 46, LAMP, 0.75, 0], [105, 18, 124, 46, ROOM, 0.75, 0], [328, 16, 60, 34, ROOM, 0.6, 0],      /* on the pavement */
            [105, -77, 112, 60, ROOM, 0.45, 0.32], [328, -77, 48, 48, ROOM, 0.4, 0.28], [242, -84, 50, 66, ROOM, 0.4, 0.26],
            [130, -159, 62, 34, SIGN, 0.55, 0.42], [194, -159, 62, 34, SIGN, 0.55, 0.42], [258, -159, 62, 34, SIGN, 0.55, 0.42],
            [56, -209, 40, 40, ROOM, 0.4, 0.3], [242, -209, 40, 40, ROOM, 0.4, 0.3], [320, -209, 40, 40, ROOM, 0.4, 0.3], [120, -269, 40, 40, ROOM, 0.4, 0.3]
        ],
        neighbour: [[103, -208, 38, 38, ROOM, 0.4, 0.3], [53, -144, 42, 42, ROOM, 0.4, 0.3], [147, -144, 42, 42, ROOM, 0.4, 0.3], [153, -61, 50, 46, ROOM, 0.45, 0.3], [153, 12, 66, 32, ROOM, 0.55, 0]],
        boat: [[153, -121, 60, 60, LAMP, 0.7, 0.7], [81, -75, 54, 40, ROOM, 0.5, 0.35], [150, -30, 130, 40, LAMP, 0.35, 0]]
    };
    const lights = things.flatMap(function (t) {
        return (LIGHTS[t.art] || []).map(function (l) { return { x: t.x + l[0], y: t.y + l[1], rx: l[2], ry: l[3], colour: l[4], strength: l[5], glow: l[6] }; });
    });

    /* on the water: the lamps that shine back, [x, first row, width, how far down], and where the sun or the moon glitters */
    const mirrors = [[234, 730, 13, 62], [888, 730, 13, 62], [647, 781, 9, 44], [564, 779, 7, 30], [586, 779, 7, 30]];
    const glitter = { sunset: { x: 250, wide: 150 }, night: { x: 1000, wide: 95 } };

    /* where smoke comes out, and the strings of lights that hang in winter */
    const chimneys = [{ x: 485, y: 18, on: 373 }, { x: 562, y: 664, on: 783 }];
    const garlands = [{ art: 'lights', x: 206, y: 158, on: 372 }];

    function snowy(x, y) { return !(x > swept.x && x < swept.x + swept.w && y > swept.y && y < swept.y + swept.h); }

    return {
        w: W, h: H, start: { x: 432, y: 470 }, ground: ground, water: water, snow: snow, drifts: drifts, mirrors: mirrors, glitter: glitter, things: things, marks: marks, birds: birds, garlands: garlands,
        chimneys: chimneys, lights: lights, doors: doors, FEET: FEET, free: free, doorAt: doorAt, snowy: snowy
    };
});
