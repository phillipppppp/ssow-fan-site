/* ============================================================
   Whale Royale — the map: islands, docks and cover.

   Only shapes and positions; how it all looks is in art.js. The
   palms, rocks and crates are scattered by a fixed recipe, so the
   map is the same for everyone, every time.

       map.terrain(x, y)          DEEP, SHALLOW, SAND or DOCK
       map.near(x, y, r, fn)      fn(solid) for solids close to a spot
       map.clear(x, y, r)         is there room for something here?

   A solid is round { kind, x, y, r } or a box { kind, x, y, w, h },
   with x, y its middle. No screen here: this file also has to run
   on a server.
   ============================================================ */

(function (root) {
    'use strict';
    const R = root.Royale = root.Royale || {};

    const SIZE = 3600;
    const EDGE = 70;                    /* the buoy line: nobody swims past it */
    const SHALLOWS = 105;               /* how far the turquoise water reaches */
    const DEEP = 0, SHALLOW = 1, SAND = 2, DOCK = 3;

    /* r: size; wide / tall: stretch; huts: [x, y] from the island's middle */
    const ISLANDS = [
        { x: 1800, y: 1780, r: 390, wide: 1.25, tall: 0.95, grass: true, palms: 11, rocks: 5, crates: 5, huts: [[-190, -90], [170, 60]] },
        { x: 800, y: 790, r: 290, wide: 1.1, tall: 0.95, grass: true, palms: 8, rocks: 4, crates: 3, huts: [[40, -20]] },
        { x: 1900, y: 560, r: 200, wide: 1.35, tall: 0.85, grass: true, palms: 5, rocks: 3, crates: 3, huts: [] },
        { x: 2840, y: 800, r: 300, wide: 1, tall: 1, grass: true, palms: 8, rocks: 4, crates: 3, huts: [[-30, 30]] },
        { x: 3080, y: 1830, r: 200, wide: 0.9, tall: 1.3, grass: true, palms: 5, rocks: 3, crates: 2, huts: [] },
        { x: 2760, y: 2820, r: 310, wide: 1.15, tall: 0.9, grass: true, palms: 8, rocks: 4, crates: 3, huts: [[60, -10]] },
        { x: 1700, y: 3010, r: 210, wide: 1.3, tall: 0.85, grass: true, palms: 5, rocks: 3, crates: 2, huts: [] },
        { x: 770, y: 2740, r: 290, wide: 1, tall: 1.05, grass: true, palms: 8, rocks: 4, crates: 3, huts: [[-20, 40]] },
        { x: 500, y: 1770, r: 190, wide: 0.95, tall: 1.25, grass: true, palms: 5, rocks: 2, crates: 3, huts: [] },
        /* sandbars */
        { x: 1290, y: 1230, r: 95, wide: 1.4, tall: 0.8, palms: 2, rocks: 1, crates: 0, huts: [] },
        { x: 2400, y: 1230, r: 90, wide: 1.3, tall: 0.9, palms: 2, rocks: 1, crates: 1, huts: [] },
        { x: 2370, y: 2360, r: 100, wide: 1.2, tall: 0.9, palms: 2, rocks: 1, crates: 1, huts: [] },
        { x: 1210, y: 2300, r: 95, wide: 1.3, tall: 0.85, palms: 2, rocks: 1, crates: 0, huts: [] }
    ];

    /* walkable planks, as x, y, width, height (top left corner) */
    const DOCKS = [
        { x: 1070, y: 800, w: 330, h: 84 },
        { x: 2220, y: 1800, w: 340, h: 84 },
        { x: 1010, y: 1690, w: 350, h: 84 },
        { x: 1775, y: 2110, w: 84, h: 300 },
        { x: 1870, y: 700, w: 84, h: 290 },
        { x: 2800, y: 1070, w: 84, h: 280 },
        { x: 2160, y: 2850, w: 290, h: 84 },
        { x: 720, y: 2190, w: 84, h: 290 }
    ];

    /* a small seeded random, so "scattered" is the same on every screen */
    function dice(seed) {
        let a = seed >>> 0;
        return function () {
            a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    ISLANDS.forEach(function (isle, i) {
        const d = dice(101 + i * 17);
        isle.bends = [d() * 6.283, d() * 6.283, d() * 6.283];
        isle.reach = (isle.r * 1.16 + SHALLOWS) * Math.max(isle.wide, isle.tall);
    });

    /* how far the shore is from the island's middle, in this direction */
    function shore(isle, angle) {
        return isle.r * (1 + 0.075 * Math.sin(2 * angle + isle.bends[0]) +
            0.05 * Math.sin(3 * angle + isle.bends[1]) + 0.03 * Math.sin(5 * angle + isle.bends[2]));
    }

    /* the shoreline as points; grow > 0 is further out to sea */
    function outline(isle, grow, count) {
        const pts = [];
        for (let k = 0; k < count; k++) {
            const a = k / count * Math.PI * 2;
            const d = shore(isle, a) + grow;
            pts.push([isle.x + Math.cos(a) * d * isle.wide, isle.y + Math.sin(a) * d * isle.tall]);
        }
        return pts;
    }

    function onDock(x, y) {
        for (const d of DOCKS) if (x > d.x && x < d.x + d.w && y > d.y && y < d.y + d.h) return true;
        return false;
    }

    function terrain(x, y) {
        if (onDock(x, y)) return DOCK;
        let best = DEEP;
        for (const isle of ISLANDS) {
            const dx = x - isle.x, dy = y - isle.y;
            if (Math.abs(dx) > isle.reach || Math.abs(dy) > isle.reach) continue;
            const ux = dx / isle.wide, uy = dy / isle.tall;
            const d = Math.sqrt(ux * ux + uy * uy) - shore(isle, Math.atan2(uy, ux));
            if (d < 0) return SAND;
            if (d < SHALLOWS) best = SHALLOW;
        }
        return best;
    }

    /* how far a spot is from the nearest shore, the way terrain() measures it: below 0 on
       land, SHALLOWS where the shallows end. Only for drawing; the rules use terrain(). */
    function coast(x, y) {
        let best = 1e9;
        for (const isle of ISLANDS) {
            const dx = x - isle.x, dy = y - isle.y;
            if (Math.abs(dx) > isle.reach + 400 || Math.abs(dy) > isle.reach + 400) continue;
            const ux = dx / isle.wide, uy = dy / isle.tall;
            best = Math.min(best, Math.sqrt(ux * ux + uy * uy) - shore(isle, Math.atan2(uy, ux)));
        }
        return best;
    }

    /* ---------- cover ---------- */

    const solids = [];

    function touches(s, x, y, r) {
        if (s.r) { const dx = x - s.x, dy = y - s.y, d = r + s.r; return dx * dx + dy * dy < d * d; }
        const dx = Math.max(Math.abs(x - s.x) - s.w / 2, 0), dy = Math.max(Math.abs(y - s.y) - s.h / 2, 0);
        return dx * dx + dy * dy < r * r;
    }

    function scatter() {
        const d = dice(20261203);
        const free = function (x, y, r, gap) { return !solids.some(function (s) { return touches(s, x, y, r + gap); }); };
        /* drop one thing somewhere on an island, leaving whale-sized gaps */
        function drop(isle, from, to, size, make) {
            for (let tries = 0; tries < 60; tries++) {
                const a = d() * Math.PI * 2, f = from + (to - from) * Math.sqrt(d());
                const x = Math.round(isle.x + Math.cos(a) * shore(isle, a) * f * isle.wide);
                const y = Math.round(isle.y + Math.sin(a) * shore(isle, a) * f * isle.tall);
                if (onDock(x, y) || !free(x, y, size, 64)) continue;
                solids.push(make(x, y));
                return;
            }
        }
        for (const isle of ISLANDS) for (const h of isle.huts) solids.push({ kind: 'hut', x: isle.x + h[0], y: isle.y + h[1], w: 172, h: 108 });
        for (const isle of ISLANDS) {
            for (let k = 0; k < isle.rocks; k++) { const r = Math.round(30 + d() * 20); drop(isle, 0.35, 0.95, r, function (x, y) { return { kind: 'rock', x: x, y: y, r: r }; }); }
            for (let k = 0; k < isle.crates; k++) drop(isle, 0.15, 0.8, 34, function (x, y) { return { kind: 'crate', x: x, y: y, w: 50, h: 50 }; });
            for (let k = 0; k < isle.palms; k++) drop(isle, 0.3, 0.88, 15, function (x, y) { return { kind: 'palm', x: x, y: y, r: 15 }; });
        }
        /* a barrel or two on every dock */
        for (const k of DOCKS) {
            const wide = k.w > k.h;
            solids.push({ kind: 'barrel', x: Math.round(k.x + (wide ? k.w * 0.8 : 22)), y: Math.round(k.y + (wide ? 22 : k.h * 0.8)), r: 19 });
            solids.push({ kind: 'barrel', x: Math.round(k.x + (wide ? k.w * 0.45 : k.w - 22)), y: Math.round(k.y + (wide ? k.h - 22 : k.h * 0.45)), r: 19 });
        }
        /* rocks out at sea, so open water isn't a shooting range */
        for (let placed = 0, tries = 0; placed < 46 && tries < 4000; tries++) {
            const r = Math.round(30 + d() * 24);
            const x = Math.round(160 + d() * (SIZE - 320)), y = Math.round(160 + d() * (SIZE - 320));
            if (terrain(x, y) > SHALLOW || !free(x, y, r, 150)) continue;
            solids.push({ kind: 'searock', x: x, y: y, r: r });
            placed++;
        }
    }
    scatter();

    /* a grid of buckets, so "what's near me?" never looks at the whole map */
    const CELL = 150, COLS = Math.ceil(SIZE / CELL);
    const grid = Array.from({ length: COLS * COLS }, function () { return []; });
    function cell(v) { return Math.max(0, Math.min(COLS - 1, Math.floor(v / CELL))); }
    solids.forEach(function (s) {
        const hw = s.r || s.w / 2, hh = s.r || s.h / 2;
        for (let cy = cell(s.y - hh); cy <= cell(s.y + hh); cy++) {
            for (let cx = cell(s.x - hw); cx <= cell(s.x + hw); cx++) grid[cy * COLS + cx].push(s);
        }
    });

    /* a big solid can come up more than once */
    function near(x, y, r, fn) {
        const x1 = cell(x + r), y1 = cell(y + r);
        for (let cy = cell(y - r); cy <= y1; cy++) {
            for (let cx = cell(x - r); cx <= x1; cx++) {
                const list = grid[cy * COLS + cx];
                for (let k = 0; k < list.length; k++) fn(list[k]);
            }
        }
    }

    function clear(x, y, r) {
        if (x < EDGE + r || y < EDGE + r || x > SIZE - EDGE - r || y > SIZE - EDGE - r) return false;
        let ok = true;
        near(x, y, r, function (s) { if (ok && touches(s, x, y, r)) ok = false; });
        return ok;
    }

    R.map = {
        SIZE: SIZE, EDGE: EDGE, SHALLOWS: SHALLOWS,
        DEEP: DEEP, SHALLOW: SHALLOW, SAND: SAND, DOCK: DOCK,
        islands: ISLANDS, docks: DOCKS, solids: solids,
        dice: dice, outline: outline, terrain: terrain, coast: coast, near: near, clear: clear
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);
