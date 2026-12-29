/* ============================================================
   Whale World — the map: what lies on the ground, what stands on it,
   where you can't walk, where the light comes from and where the doors are.

   The town square: a whale fountain in the middle, the Cigar Lounge and
   the Whale Arcade in the north, the Pool Hall in the east and the water
   in the south. One way goes on to the apartment street (the gate) and
   one to the harbour (the bridge); both are closed for now.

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

    const W = 1920, H = 1480;                         /* so wide and high that the far view of zoom.js fits in on every usual screen */
    const FOOT = 560;                                 /* where the houses in the north stand */
    const LOUNGE = 499, ARCADE = 1040;                /* the left sides of the lounge and the arcade ... */
    const HALL = { x: 1500, y: 1022 };                /* ... and the pool hall, which stands on its own in the east */
    const NORTH = 96;                                 /* the wall behind the gardens; behind it the rest of the town begins */
    const YARD = 497, YARD_END = 1424;                /* the cobbles between the gardens */
    const CURB = FOOT + 57, STREET = CURB + 7, QUAY = 1138, WATER = QUAY + 60;      /* the first rows of the edge of the pavement, the street, the quay and the water */
    const AXIS = 930, MIDDLE = 880;                   /* the middle of the fountain: gate, fountain and bridge are in one line */

    /* The round floor with the tail of a whale: nothing stands on it, for events. Middle, and half its size. */
    const open = { x: 394, y: 920, rx: 214, ry: 128 };

    /* ---------- the ground, from the bottom up: a picture that is repeated over an area ---------- */

    const ground = [
        { art: 'grass', x: 0, y: 0, w: W, h: FOOT },
        { art: 'cobbles', x: YARD, y: NORTH, w: YARD_END - YARD, h: FOOT - NORTH },
        { art: 'curbSide', x: YARD, y: NORTH, w: 5, h: FOOT - NORTH }, { art: 'curbSide', x: YARD_END - 2, y: NORTH, w: 5, h: FOOT - NORTH },
        { art: 'pavement', x: 0, y: FOOT - 33, w: W, h: CURB - FOOT + 33 },
        { art: 'curb', x: 0, y: CURB, w: W, h: 7 },
        { art: 'cobbles', x: 0, y: STREET, w: W, h: QUAY - STREET },
        { art: 'pavement', x: HALL.x - 16, y: HALL.y - 40, w: W - HALL.x + 16, h: 80 }, { art: 'curb', x: HALL.x - 16, y: HALL.y + 40, w: W - HALL.x + 16, h: 7 }, { art: 'curbSide', x: HALL.x - 20, y: HALL.y - 110, w: 5, h: 156 },
        { art: 'quay', x: 0, y: QUAY, w: W, h: 22 },
        { art: 'quayWall', x: 0, y: QUAY + 22, w: W, h: 50 }
    ];
    const water = { x: 0, y: WATER, w: W, h: H - WATER };

    /* ways and floors on top of that, each one time; w, h: only so much of the picture */
    const floors = [128, 256, 384, 512].map(function (y) { return { art: 'pathDown', x: AXIS - 42, y: y, w: 84, h: Math.min(128, CURB - y) }; }).concat(
        [{ art: 'pathDown', x: AXIS - 42, y: STREET, w: 84, h: 96 }, { art: 'pathDown', x: AXIS - 42, y: QUAY - 128, w: 84, h: 128 }],
        [1042, 1170, 1298, 1426].map(function (x) { return { art: 'pathAcross', x: x, y: 970, w: Math.min(128, HALL.x - 20 - x), h: 54 }; }),
        [{ art: 'pathAcross', x: 590, y: 896, w: 60, h: 54 }, { art: 'plaza', x: AXIS - 296, y: MIDDLE - 178, w: 592, h: 356 }, { art: 'floor', x: open.x - open.rx, y: open.y - open.ry, w: 2 * open.rx, h: 2 * open.ry }]
    );

    /* the bridge to the harbour: it lies over the water */
    const decks = [{ art: 'bridge', x: AXIS - 78, y: QUAY + 1, w: 178, h: H - QUAY - 1 }];

    /* winter: the snow on top of that ... */
    const snow = [
        { art: 'snowGarden', x: 0, y: 0, w: W, h: FOOT - 33 }, { art: 'snowField', x: YARD, y: NORTH, w: YARD_END - YARD, h: FOOT - 33 - NORTH },
        { art: 'snowCurbSide', x: YARD, y: NORTH, w: 6, h: FOOT - 33 - NORTH }, { art: 'snowCurbSide', x: YARD_END - 2, y: NORTH, w: 6, h: FOOT - 33 - NORTH },
        { art: 'snowField', x: 0, y: FOOT - 33, w: W, h: QUAY + 16 - FOOT + 33 }, { art: 'snowCurb', x: 0, y: CURB, w: W, h: 8 }, { art: 'snowCurb', x: HALL.x - 16, y: HALL.y + 40, w: W - HALL.x + 16, h: 8 }
    ];
    /* ... except where somebody shovelled: [box or oval, left, top, width, height] */
    const swept = [
        ['box', AXIS - 46, 60, 92, 700], ['oval', AXIS - 298, MIDDLE - 180, 596, 360], ['box', AXIS - 46, 1000, 92, 200],      /* from the gate to the fountain and on to the bridge */
        ['oval', open.x - open.rx - 2, open.y - open.ry - 2, 2 * open.rx + 4, 2 * open.ry + 4], ['box', 580, 892, 80, 62],
        ['box', LOUNGE + 182, FOOT - 60, 124, 124], ['box', LOUNGE + 182, FOOT + 14, ARCADE + 250 - LOUNGE - 182, 54], ['box', ARCADE + 130, FOOT - 60, 120, 128], ['box', ARCADE + 76, FOOT + 14, 228, 84],      /* to the doors in the north */
        ['box', 1100, 966, 420, 62], ['box', 1470, 1006, 290, 58], ['box', HALL.x + 124, HALL.y - 60, 124, 104]                   /* to the pool hall */
    ];
    /* How far a spot is inside of that: more than 0 on a way, less than 0 in the snow beside it. */
    function shovelled(x, y) {
        let most = -Infinity;
        swept.forEach(function (s) {
            const a = s[3] / 2, b = s[4] / 2, u = x - s[1] - a, v = y - s[2] - b, box = Math.min(a - Math.abs(u), b - Math.abs(v));
            if (s[0] === 'box' || box <= most) { most = Math.max(most, box); return; }       /* an oval is never bigger than its box */
            const far = Math.hypot(u / a, v / b), steep = Math.hypot(u / a / a, v / b / b);
            most = Math.max(most, steep ? (1 - far) * far / steep : b);
        });
        return most;
    }
    function snowy(x, y) { return shovelled(x, y) <= 0; }

    /* stones that the wind blew clean: their place is a multiple of 128, to fit the stones below */
    const drifts = [
        { art: 'bareA', x: 512, y: 128 }, { art: 'bareC', x: 640, y: 256 }, { art: 'bareB', x: 1152, y: 128 }, { art: 'bareC', x: 1280, y: 384 },
        { art: 'bareC', x: 0, y: 640 }, { art: 'bareB', x: 256, y: 640 }, { art: 'bareA', x: 512, y: 640 }, { art: 'bareA', x: 1408, y: 640 }, { art: 'bareC', x: 1664, y: 640 },
        { art: 'bareA', x: 0, y: 1024 }, { art: 'bareC', x: 1280, y: 768 }
    ];

    /* ---------- what stands on the ground ---------- */

    const row = function (art, y, list) { return list.map(function (x) { return { art: art, x: x, y: y }; }); };
    const things = [].concat(
        /* the wall in the north, with the gate to the apartment street */
        row('wall', NORTH, [0, 192, 384, 576, 661, 1007, 1199, 1391, 1583, 1728]), row('post', NORTH + 4, [851, 973]), [{ art: 'gate', x: 886, y: NORTH + 2 }, { art: 'signGate', x: 884, y: 160 }],
        /* the garden in the west */
        row('wall', FOOT - 27, [0, 32, 319]), row('bush', 510, [-30]), [
            { art: 'tree', x: 30, y: 470 }, { art: 'pine', x: 118, y: 400 }, { art: 'pine', x: 0, y: 300 }, { art: 'tree', x: 150, y: 290 }, { art: 'bush', x: 60, y: 190 }, { art: 'bush', x: 120, y: 505 }, { art: 'bush', x: 230, y: 160 },
            { art: 'bush', x: 269, y: 132 }, { art: 'tree', x: 355, y: 246 }, { art: 'pine', x: 411, y: 361 }, { art: 'bush', x: 425, y: 452 }, { art: 'bush', x: 401, y: 508 },
            /* the yard behind the lounge */
            { art: 'barrels', x: 527, y: 130 }, { art: 'box', x: 603, y: 122 }, { art: 'bench', x: 685, y: 124 }, { art: 'potC', x: 805, y: 112 }, { art: 'potB', x: 831, y: 118 }, { art: 'lamp', x: 744, y: 252 },
            /* the garden in the east */
            { art: 'tree', x: 1456, y: 349 }, { art: 'pine', x: 1506, y: 407 }, { art: 'bush', x: 1442, y: 214 }, { art: 'bush', x: 1452, y: 483 }, { art: 'bush', x: 1522, y: 491 }, { art: 'tree', x: 1740, y: 300 }, { art: 'pine', x: 1818, y: 372 },
            { art: 'pine', x: 1660, y: 214 }, { art: 'bush', x: 1708, y: 470 }, { art: 'bush', x: 1806, y: 484 }, { art: 'bench', x: 1616, y: 330 }, { art: 'topiary', x: 1572, y: 322 }, { art: 'lamp', x: 1720, y: 328 }, { art: 'bush', x: 1830, y: 190 },
            { art: 'pine', x: 1560, y: 190 }
        ], row('wall', FOOT - 27, [1460, 1652, 1728]), [{ art: 'post', x: 1426, y: FOOT - 23 }],
        /* the houses, and in front of them */
        [
            { art: 'lounge', x: LOUNGE, y: FOOT }, { art: 'neighbour', x: 205, y: FOOT + 12 }, { art: 'arcade', x: ARCADE, y: FOOT + 2 }, { art: 'hall', x: HALL.x, y: HALL.y },
            { art: 'potA', x: 20, y: FOOT + 2 }, { art: 'bench', x: 100, y: FOOT + 6 }, { art: 'crates', x: 405, y: FOOT + 11 }, { art: 'bench', x: 533, y: FOOT + 29 }, { art: 'topiary', x: 638, y: FOOT + 15 }, { art: 'topiary', x: 802, y: FOOT + 15 },
            { art: 'board', x: 851, y: FOOT + 31 }, { art: 'ropes', x: 1172, y: FOOT + 60 }, { art: 'ropes', x: 1270, y: FOOT + 60 }, { art: 'potB', x: 1062, y: FOOT + 26 }, { art: 'potA', x: 1350, y: FOOT + 22 }, { art: 'potC', x: 1392, y: FOOT + 26 },
            { art: 'potB', x: 1490, y: FOOT + 5 }, { art: 'potA', x: 1510, y: FOOT - 7 }, { art: 'bench', x: 1740, y: FOOT + 4 },
            { art: 'topiary', x: HALL.x + 112, y: HALL.y + 16 }, { art: 'topiary', x: HALL.x + 214, y: HALL.y + 16 }, { art: 'bench', x: HALL.x + 264, y: HALL.y + 28 }, { art: 'barrel', x: HALL.x + 66, y: HALL.y + 24 }, { art: 'lamp', x: HALL.x - 2, y: HALL.y + 34 }
        ], row('lamp', FOOT + 49, [60, 345, 1480]), [{ art: 'lamp', x: 1000, y: FOOT + 45 }],
        /* the fountain, and what stands round it */
        [
            { art: 'fountain', x: AXIS - 178, y: MIDDLE + 110 }, { art: 'bench', x: 708, y: 752 }, { art: 'bench', x: 1054, y: 752 }, { art: 'benchSide', x: 612, y: 910 }, { art: 'benchSideB', x: 1202, y: 910 }, { art: 'benchBack', x: 730, y: 1098 }, { art: 'benchBack', x: 1032, y: 1098 },
            { art: 'bedA', x: 560, y: 786 }, { art: 'bedB', x: 1184, y: 786 }, { art: 'bedB', x: 548, y: 1112 }, { art: 'bedA', x: 1196, y: 1112 },
            { art: 'lamp', x: 666, y: 818 }, { art: 'lamp', x: 1150, y: 818 }, { art: 'lamp', x: 676, y: 1096 }, { art: 'lamp', x: 1140, y: 1096 }
        ],
        /* the edges of the square */
        [
            { art: 'teacup', x: 28, y: 800 }, { art: 'tree', x: 420, y: 768 }, { art: 'bench', x: 250, y: 776 }, { art: 'tree', x: -34, y: 1000 }, { art: 'bush', x: 20, y: 1030 }, { art: 'lamp', x: 150, y: 1120 },
            { art: 'signpost', x: 1376, y: 706 }, { art: 'notice', x: 1296, y: 800 }, { art: 'tree', x: 1398, y: 884 }, { art: 'stall', x: 1258, y: 954 }
        ],
        /* the quay, the bridge and the water */
        row('bollard', QUAY - 2, [300, 470, 1336, 1500, 1740]), [
            { art: 'box', x: 20, y: QUAY - 20 }, { art: 'barrel', x: 66, y: QUAY - 14 }, { art: 'lobsterPot', x: 100, y: QUAY - 12 }, { art: 'lifebuoy', x: 348, y: QUAY - 12 }, { art: 'net', x: 1560, y: QUAY - 8 }, { art: 'lobsterPot', x: 1790, y: QUAY - 12 }, { art: 'barrel', x: 1846, y: QUAY - 14 },
            { art: 'post', x: AXIS - 82, y: QUAY + 14 }, { art: 'post', x: AXIS + 46, y: QUAY + 14 }, { art: 'barrier', x: AXIS - 52, y: QUAY + 46 },
            { art: 'boat', x: 330, y: WATER + 65 }, { art: 'rowboat', x: 1430, y: WATER + 78 }
        ]
    );

    /* the head of the big whale of the fountain, with a cap of snow; x: the middle of the fountain. At the entrance the camera
       looks here, and the title never lies over it. */
    const face = { x: AXIS, left: AXIS - 85, top: MIDDLE - 138, right: AXIS + 6, bottom: MIDDLE - 40 };

    /* the water that the whales of the fountain blow: it belongs to the fountain, and is drawn right on it */
    const tops = [{ art: 'jet', x: AXIS - 178, y: MIDDLE + 110, on: MIDDLE + 110 }];

    /* flat things on the ground: nobody bumps into them. `wild`: it grows or lies there, so snow covers it */
    const wild = function (art, list) { return list.map(function (p) { return { art: art, x: p[0], y: p[1], wild: true }; }); };
    const marks = [
        { art: 'steps', x: LOUNGE + 185, y: FOOT - 11 }, { art: 'carpet', x: ARCADE + 153, y: FOOT }, { art: 'stepsGreen', x: HALL.x + 127, y: HALL.y - 11 },
        { art: 'drain', x: 836, y: STREET + 5 }, { art: 'drain', x: 1340, y: STREET + 5 }, { art: 'rope', x: 540, y: QUAY - 24 }
    ].concat(
        wild('moss', [[511, FOOT], [831, FOOT + 1], [735, 97], [1300, 97], [1800, FOOT - 27], [1160, 97], [1306, 786], [1420, 872]]),
        wild('tuftA', [[640, 150], [1100, 274], [1542, FOOT - 32], [1240, 170], [172, 700], [1456, 700], [1244, 1080], [1400, 1100]]),
        wild('tuftB', [[515, 176], [877, FOOT - 61], [1020, 194], [1380, 300], [330, 700], [40, 1100], [1640, 700], [1348, 940]]),
        wild('leaves', [[325, STREET + 26], [430, STREET + 34], [392, 776], [470, 772], [1380, 896], [1450, 880], [10, 1010], [1560, 690]])
    );

    /* Birds: x is their middle, y where they sit. `on`: what they sit on stands there. They fly off when a whale comes
       close, see game.js. */
    const dove = function (x, y, right) { return { kind: 'dove', x: x, y: y, right: !!right }; };
    const birds = [
        { kind: 'gull', x: 1756, y: QUAY - 30, on: QUAY - 2 }, { kind: 'gull', x: LOUNGE + 188, y: FOOT - 331, on: FOOT + 1 },
        dove(702, 1006), dove(736, 1024, true), dove(768, 1012), dove(824, 1036, true), dove(1080, 1022), dove(1112, 1034, true), dove(1130, 1012),
        dove(560, 680, true), dove(592, 690), dove(1330, 1064), dove(1364, 1056, true)
    ];

    /* ---------- where you can't walk: [left, top, width, height] ----------
       A thing is in the way where it stands on the ground, see "solids" in art/town.js. Something round becomes
       two boxes that lie across each other, something round and wide many small ones, each 8 wide. */

    const LOW = 15;                                   /* what begins higher above the ground than this is not in the way of your feet */
    const SOLID = { lounge: [[9, -116, 366, 116]], hall: [[20, -116, 332, 116]] };  /* from the left side and the foot: these two also close their doors */
    function blocks(art) {
        /* A thing is drawn in one piece, so nobody may stand in a niche between its front and its back parts: what is
           only a bit further back reaches as far to the front as the rest. */
        const low = (Art.solids[art] || []).filter(function (s) { return s[5] < LOW; }), front = low.reduce(function (m, s) { return Math.max(m, s[2]); }, -6);
        return SOLID[art] || low.flatMap(function (s) {
            const more = front - s[2] <= 18 && s[3] < 100 ? front - s[2] : 0;
            const x = s[1], y = s[2] - s[4], w = s[3], h = s[4] + more, cut = Math.round(w * 0.16), ends = Math.round(h * 0.22);
            if (s[0] === 'oval' && w >= 100) {
                const out = [];
                for (let i = 0; i < w; i += 8) {
                    const wide = Math.min(8, w - i), k = Math.max(0, Math.abs(i + wide / 2 - w / 2) - wide / 2) / (w / 2), half = Math.round(h / 2 * Math.sqrt(1 - k * k));
                    out.push([x + i, y + h / 2 - half, wide, 2 * half]);
                }
                return out;
            }
            return s[0] === 'box' ? [[x, y, w, h]] : [[x + cut, y, w - 2 * cut, h], [x, y + ends, w, h - ends - Math.min(ends, 5)]];
        });
    }
    things.forEach(function (t) {
        const list = blocks(t.art);
        if (list.length) t.solid = list.map(function (s) { return [t.x + s[0], t.y + s[1], s[2], s[3]]; });
    });
    const walls = [[-50, -50, W + 100, NORTH + 50], [-50, -50, 56, H + 100], [W - 6, -50, 56, H + 100]]
        .concat([[-50, QUAY + 14, AXIS - 48 + 50, H], [AXIS + 48, QUAY + 14, W, H]])          /* the water, on both sides of the bridge */
        .concat([[AXIS - 60, QUAY + 46, 120, H]])                                             /* the bridge behind the barrier */
        .concat([[400, 504, 100, 40], [6, 1000, 2, 6]])                                        /* gaps between bushes that nobody can get into */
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

    const steps = [[LOUNGE + 244, FOOT], [HALL.x + 186, HALL.y]].flatMap(function (d) { return [{ x: d[0] - 46, y: d[1] - 12, w: 92, h: 30, up: 10 }, { x: d[0] - 58, y: d[1] - 12, w: 116, h: 36, up: 5 }]; });

    function up(x, y) {
        const on = steps.find(function (s) { return x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h; });
        return on ? on.up : 0;
    }

    /* ---------- doors: the area in front of them where the name shows ----------
       page: the page of the site behind it; back: where you stand when you come back from there.
       Where the sign with the name hangs, as rows on the map: with its lower edge on `low`, above the tallest hat, when
       it fits into the `room` between there and the letters on the house. Otherwise on `high`, above those letters. */

    const door = function (name, page, x, y, high, low, room) { return { name: name, page: page, x: x - 34, y: y, w: 68, h: 36, back: { x: x, y: y + 9 }, sign: { x: x, high: y - high, low: y - low, room: room } }; };
    const doors = [door('Cigar Lounge', 'poker.html', LOUNGE + 244, FOOT, 174, 108, 40), door('Whale Arcade', 'minigames.html', ARCADE + 190, FOOT + 2, 146, 146, 0), door('Pool Hall', 'whale-pool.html', HALL.x + 186, HALL.y, 180, 108, 42)];

    function doorAt(x, y) {
        return doors.find(function (d) { return x >= d.x && x < d.x + d.w && y >= d.y && y < d.y + d.h; }) || null;
    }

    /* the door itself, as it is drawn on the house: for the mouse */
    function doorOn(x, y) { return doors.find(function (d) { return x >= d.x && x < d.x + d.w && y >= d.y - 112 && y < d.y + 6; }) || null; }

    /* ---------- light: [from the left side, from its foot, half width, half height, colour, strength, glow] ----------
       What it lights up, and how much the air around it glows. */

    const LAMP = [255, 184, 104], ROOM = [255, 160, 78], SIGN = [255, 196, 104], POOL = [84, 214, 214], GREEN = [120, 214, 120], PINK = [255, 110, 170], CYAN = [90, 200, 255];
    const LIGHTS = {
        lamp: [[22, -110, 58, 58, LAMP, 0.5, 0.8], [22, -5, 140, 80, LAMP, 0.88, 0]],
        lounge: [
            [193, -86, 46, 46, LAMP, 0.7, 0.6], [295, -86, 46, 46, LAMP, 0.7, 0.6],                      /* the lamps beside the door */
            [244, 20, 96, 54, LAMP, 0.75, 0], [107, 22, 126, 52, ROOM, 0.75, 0], [330, 20, 62, 40, ROOM, 0.6, 0],      /* on the pavement */
            [107, -76, 112, 60, ROOM, 0.45, 0.32], [330, -76, 48, 48, ROOM, 0.4, 0.28], [244, -80, 50, 66, ROOM, 0.4, 0.26],
            [134, -157, 62, 34, SIGN, 0.55, 0.42], [196, -157, 62, 34, SIGN, 0.55, 0.42], [258, -157, 62, 34, SIGN, 0.55, 0.42],
            [58, -204, 40, 40, ROOM, 0.4, 0.3], [244, -204, 40, 40, ROOM, 0.4, 0.3], [322, -204, 40, 40, ROOM, 0.4, 0.3], [122, -261, 40, 40, ROOM, 0.4, 0.3]
        ],
        neighbour: [[103, -208, 50, 50, SIGN, 0.55, 0.45], [53, -143, 42, 42, ROOM, 0.4, 0.3], [147, -143, 42, 42, ROOM, 0.4, 0.3], [153, -59, 50, 46, ROOM, 0.45, 0.3], [153, 14, 70, 40, ROOM, 0.55, 0]],
        arcade: [
            [190, -281, 84, 84, SIGN, 0.45, 0.35], [76, -217, 70, 46, CYAN, 0.4, 0.22], [303, -217, 70, 46, SIGN, 0.4, 0.25],         /* the king, and the tiles */
            [100, -129, 110, 40, SIGN, 0.55, 0.35], [280, -129, 110, 40, SIGN, 0.55, 0.35], [84, -57, 90, 64, PINK, 0.45, 0.3], [296, -57, 90, 64, CYAN, 0.45, 0.3], [190, -60, 50, 64, SIGN, 0.45, 0.28],
            [84, 24, 120, 54, PINK, 0.75, 0], [296, 24, 120, 54, CYAN, 0.75, 0], [190, 38, 96, 60, SIGN, 0.75, 0]                      /* on the pavement */
        ],
        hall: [
            [186, -351, 56, 56, ROOM, 0.45, 0.35], [186, -163, 110, 32, SIGN, 0.5, 0.35], [186, -235, 160, 74, SIGN, 0.4, 0.1],         /* the window in the roof, the sign, the balls */
            [89, -80, 82, 58, GREEN, 0.45, 0.28], [283, -80, 82, 58, GREEN, 0.45, 0.28], [186, -90, 46, 62, ROOM, 0.45, 0.28],
            [89, 22, 110, 48, GREEN, 0.7, 0], [283, 22, 110, 48, GREEN, 0.7, 0], [186, 30, 90, 56, ROOM, 0.8, 0]
        ],
        fountain: [[178, -46, 236, 128, POOL, 0.42, 0], [178, -100, 180, 104, POOL, 0.6, 0.3], [170, -170, 90, 90, POOL, 0.4, 0.22]],
        barrier: [[7, -45, 26, 26, LAMP, 0.7, 0.7], [97, -45, 26, 26, LAMP, 0.7, 0.7]],
        boat: [[153, -128, 60, 60, LAMP, 0.7, 0.7], [79, -60, 54, 40, ROOM, 0.5, 0.35], [160, -46, 110, 44, LAMP, 0.45, 0]]
    };
    const lights = things.flatMap(function (t) {
        return (LIGHTS[t.art] || []).map(function (l) { return { x: t.x + l[0], y: t.y + l[1], rx: l[2], ry: l[3], colour: l[4], strength: l[5], glow: l[6] }; });
    });

    /* on the water: the lamps that shine back, [x, first row, width, how far down, its two colours when it is no lamp], and where the sun or the moon glitters */
    const mirrors = [[172, WATER + 6, 13, 62], [483, WATER + 62, 9, 44], [398, WATER + 64, 7, 30], [420, WATER + 64, 7, 30]];
    const glitter = { night: { x: 1250, wide: 95 }, dawn: { x: 610, wide: 80 }, sunrise: { x: 610, wide: 150 }, sunset: { x: 700, wide: 150 } };

    /* where smoke comes out, each in its own time, and the strings of lights; `winter`: they only hang when there is snow */
    const chimneys = [{ x: LOUNGE + 265, y: FOOT - 371, on: FOOT + 1, late: 0 }, { x: LOUNGE + 282, y: FOOT - 371, on: FOOT + 1, late: 0.45 }, { x: 397, y: WATER - 55, on: WATER + 66, late: 0.2 }];
    const garlands = [{ art: 'lights', x: LOUNGE + 20, y: FOOT - 202, on: FOOT, winter: true }];

    return {
        w: W, h: H, start: { x: AXIS, y: MIDDLE + 152 }, open: open, ground: ground, floors: floors, decks: decks, water: water, snow: snow, shovelled: shovelled, drifts: drifts, mirrors: mirrors, glitter: glitter, things: things, face: face, tops: tops, marks: marks, birds: birds, garlands: garlands,
        chimneys: chimneys, lights: lights, doors: doors, FEET: FEET, free: free, up: up, doorAt: doorAt, doorOn: doorOn, snowy: snowy
    };
});
