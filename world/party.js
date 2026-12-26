/* ============================================================
   Whale World — New Year on the square.

   From 31 December 18:00 to 1 January 23:59, where the player is:
   party lights and a big 2027 on the round floor with the whale tail,
   a countdown of ten seconds to midnight, and then fireworks.

       WorldParty.at(new Date())     null when there is no party, or
                                     { ms: since midnight, count: 10 to 1, or 0, wish: say Happy New Year? }
       WorldParty.dress(map, art)    the same map with everything of the party on it
       WorldParty.bursts(ms, box)    the fireworks in the air above a part of the map

   The fireworks follow from the time alone, so everybody in the same
   time zone sees the same ones, and nothing has to be sent.

   The pictures are drawn by tools/world-party.js and only fetched when
   there is a party (art/party.png). For the next year: draw its numbers
   there and change YEAR.

   Works in the browser and in Node, for tools/test-world-party.js.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.WorldParty = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    /* ---------- when ---------- */

    const YEAR = 2027, SECOND = 1000, MINUTE = 60000, HOUR = 3600000;
    const FROM = new Date(YEAR - 1, 11, 31, 18), MIDNIGHT = new Date(YEAR, 0, 1), TO = new Date(YEAR, 0, 2);
    const AHEAD = 5 * MINUTE;            /* so long before it begins its picture is fetched */
    const COUNT = 10, WISH = 14 * SECOND;

    function near(date) { return date >= FROM - AHEAD && date < TO; }

    function at(date) {
        if (date < FROM || date >= TO) return null;
        const ms = date - MIDNIGHT;
        return { ms: ms, count: ms < 0 && ms >= -COUNT * SECOND ? Math.ceil(-ms / SECOND) : 0, wish: ms >= 0 && ms < WISH };
    }

    /* ---------- fireworks ----------
       The map is cut into CELLS. In each of them something may burst once in every SLOT: always in the big show, later
       only now and then, see much(). Four cells that touch each other take turns, so that it never flashes fast: where
       you look, never more than three in a second. Which one, where and in what colour comes from dice that always fall
       the same way. */

    const CELL = { w: 384, h: 370 }, CELLS = { x: 5, y: 4 }, SLOT = 1400, SPREAD = 40;
    const ORDER = [[0, 1, 2, 3], [2, 0, 3, 1], [1, 3, 0, 2], [3, 2, 1, 0]];      /* who bursts first in a slot, for cells of even and odd columns and rows */
    const RISE = 800, CLIMB = 190;       /* how long a rocket goes up, and how far */
    const FAR = 128, FALL = 236;         /* the sparks never get further away from the middle of a burst: to the sides and up, and down */
    const LIFE = { ball: 2300, ring: 2200, rain: 3200, tail: 2900 }, LONGEST = 3200 + SLOT;
    const FIRST = { x: 394, y: 712 };    /* at midnight the tail of a whale bursts right above the 2027, and one in the middle of every cell */

    /* how likely one is, from 0 to 1. A big show of five minutes, then less and less until one o'clock; and on the
       evening of 1 January two minutes of it every half hour. */
    const SHOW = [[0, 1], [5, 1], [8, 0.35], [20, 0.35], [60, 0]];
    function much(ms) {
        const minute = ms / MINUTE;
        if (ms < 0) return 0;
        if (ms >= 18.5 * HOUR) return minute % 30 < 2 ? 0.6 : 0;
        for (let i = 1; i < SHOW.length; i++) {
            const a = SHOW[i - 1], b = SHOW[i];
            if (minute < b[0]) return a[1] + (b[1] - a[1]) * (minute - a[0]) / (b[0] - a[0]);
        }
        return 0;
    }

    function dice(i, j, n, k) {
        let h = Math.imul(i + 71, 374761393) + Math.imul(j + 37, 668265263) + Math.imul(n + 5, 1442695041) + Math.imul(k + 3, 1103515245) | 0;
        h = Math.imul(h ^ h >>> 13, 1274126177);
        h = Math.imul(h ^ h >>> 15, 2246822519);
        return ((h ^ h >>> 16) >>> 0) / 4294967296;
    }

    /* from light to dark: what a spark goes through */
    const COLOURS = [['#fff6d8', '#ffd25e', '#d9832b'], ['#ffe3ef', '#ff86b6', '#b8377c'], ['#e2fbff', '#74daf0', '#2f83b4'], ['#e8ffe9', '#8ce5a0', '#2f9a6a'], ['#f3e8ff', '#bfa2fa', '#7152c6'], ['#ffe9df', '#ff8a6b', '#b8352f'], ['#ffffff', '#dfe8ff', '#8fa3da']];
    const GOLD = 0;

    /* The bursts that can be seen in this part of the map: [{ kind, x, y, colour, other, born: when it bursts, age: ms
       since then, below 0 while the rocket goes up, turn, size }] */
    function bursts(ms, box, calm) {
        const out = [];
        if (ms < -RISE) return out;
        const add = function (kind, x, y, born, colour, other, turn, size) {
            const age = ms - born;
            if (age < -RISE || age >= LIFE[kind]) return;
            if (x + FAR > box.x && x - FAR < box.x + box.w && y + FALL > box.y && y - (age < 0 ? 0 : FAR) < box.y + box.h) out.push({ kind: kind, x: x, y: y, colour: colour, other: other, born: born, age: age, turn: turn, size: size });
        };
        const x0 = Math.max(0, Math.floor((box.x - FAR) / CELL.w)), x1 = Math.min(CELLS.x - 1, Math.floor((box.x + box.w + FAR) / CELL.w));
        const y0 = Math.max(0, Math.floor((box.y - FALL) / CELL.h)), y1 = Math.min(CELLS.y - 1, Math.floor((box.y + box.h + CLIMB) / CELL.h));
        for (let n = Math.max(0, Math.floor((ms - LONGEST) / SLOT)); n * SLOT <= ms + RISE; n++) {
            const likely = n ? much(n * SLOT) * (calm ? 0.45 : 1) : 1, turns = ORDER[Math.floor(dice(0, 0, n, 9) * 4)], loose = n ? 0.45 : 0.1;
            if (likely) for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
                if (n && dice(i, j, n, 0) >= likely) continue;
                const which = dice(i, j, n, 2), kind = which < 0.4 ? 'ball' : which < 0.6 ? 'ring' : which < 0.84 ? 'rain' : 'tail';
                const colour = kind === 'rain' ? GOLD : Math.floor(dice(i, j, n, 5) * COLOURS.length), other = (colour + 1 + Math.floor(dice(i, j, n, 6) * (COLOURS.length - 1))) % COLOURS.length;
                const born = n ? n * SLOT + turns[i % 2 + j % 2 * 2] * SLOT / 4 + dice(i, j, n, 1) * SPREAD : 0;       /* the first ones all burst at the stroke of midnight */
                add(kind, Math.round((i + 0.5 + loose * (dice(i, j, n, 3) - 0.5)) * CELL.w), Math.round((j + 0.5 + loose * (dice(i, j, n, 4) - 0.5)) * CELL.h), born, colour, other, dice(i, j, n, 7) - 0.5, 0.84 + 0.16 * dice(i, j, n, 8));
            }
        }
        add('tail', FIRST.x, FIRST.y, 0, GOLD, GOLD, 0, 1);
        return out;
    }

    /* ---------- the shapes: where every spark flies to, [x, y] ---------- */

    const circle = function (n, r, flat, first) { return Array.from({ length: n }, function (_, k) { const a = (k + (first || 0)) / n * 2 * Math.PI; return [r * Math.cos(a), r * flat * Math.sin(a)]; }); };
    /* the right half of a whale's tail, from the notch in the middle to the tip and down to where the body begins */
    const TAIL = [[0, -20], [15, -38], [35, -51], [61, -62], [90, -67], [115, -65], [104, -42], [84, -22], [60, -6], [37, 9], [22, 26], [17, 49], [22, 72]];
    /* spots along a line, `gap` apart */
    const along = function (points, gap) {
        const out = [points[0]];
        let left = gap;
        for (let i = 1; i < points.length; i++) {
            let a = points[i - 1];
            const b = points[i];
            for (let far = Math.hypot(b[0] - a[0], b[1] - a[1]); far >= left; far = Math.hypot(b[0] - a[0], b[1] - a[1])) {
                a = [a[0] + (b[0] - a[0]) * left / far, a[1] + (b[1] - a[1]) * left / far];
                out.push(a);
                left = gap;
            }
            left -= Math.hypot(b[0] - a[0], b[1] - a[1]);
        }
        return out;
    };
    const both = function (half) { return half.concat(half.filter(function (p) { return p[0]; }).map(function (p) { return [-p[0], p[1]]; })); };
    const SHAPES = { ball: circle(28, 122, 1), core: circle(14, 66, 1, 0.5), ring: circle(44, 124, 0.42), heart: circle(16, 52, 1, 0.5), rain: circle(16, 116, 0.92).concat(circle(11, 78, 0.9, 0.5), circle(5, 40, 0.9)), tail: both(along(TAIL, 5)), ribs: both(along([[13, 12], [38, -20], [82, -46]], 9)) };

    /* after this part of their life they begin to blink and go out one after the other */
    const END = { ball: 0.6, ring: 0.6, rain: 0.6, tail: 0.7 }, EARLY = 0.05;
    /* the same in ms after the burst: sound.js crackles then */
    function blinks(kind) { return LIFE[kind] * (END[kind] - EARLY); }

    /* how far they are after a part t of their life: fast at first, then slower and slower; and back from that to t */
    const gone = function (t) { return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 4); }, when = function (k) { return 1 - Math.pow(1 - k, 0.25); };
    const STEP = 3, MANY = 10;           /* pixels between the spots of a line. In a view with many bursts there are half as many, but bigger ones */

    /* Every spark of a burst at this moment: put(x, y, size in pixels, 0 to 2: how dark, which of the colours, strength).
       all: how many bursts there are in the view */
    function fly(b, calm, put, all) {
        if (b.age < 0) {                                             /* the rocket, with sparks behind it */
            const up = CLIMB * Math.pow(-b.age / RISE, 1.7);
            for (let i = 0; i < 14 && up + i * STEP <= CLIMB; i++) put(b.x + (i > 2 ? (i + Math.floor(b.age / 60)) % 2 : 0), b.y + up + i * STEP, i < 2 ? 4 : i < 7 ? 3 : 2, i < 3 ? 0 : i < 8 ? 1 : 2, GOLD, 1 - i * 0.05);
            return;
        }
        const t = b.age / LIFE[b.kind], a = Math.sin(b.turn), c = Math.cos(b.turn), step = Math.floor(b.age / 90), end = END[b.kind];
        const strong = t < end ? 1 : Math.max(0, 1 - (t - end) / (1 - end)), many = all > MANY ? 1 : 0, head = (t < 0.3 ? 4 : t < 0.7 ? 3 : 2) + many, tone = t < 0.4 ? 0 : 1;
        const blink = function (n) { return !calm && t > end - EARLY && (step + n) % 3 === 0; };
        /* rays from the middle. long: how much of its way, in parts of its life, the line behind a spark shows */
        const rays = function (shape, colour, drop, long, tilt) {
            const to = gone(t), from = gone(t - long), far = Math.hypot(shape[0][0], shape[0][1]) * b.size, n = Math.ceil((far * (to - from) + drop * long * t) / (many ? 2 * STEP : STEP));
            for (let i = n; i >= 0; i--) {
                const k = to - (to - from) * (n ? i / n : 0), low = drop * when(k) * when(k), old = n ? i / n : 0;
                const wide = i ? Math.max(1, head - (old > 0.7 ? 2 : 1)) : head, dark = i ? Math.min(2, tone + (old > 0.6 ? 2 : 1)) : tone, off = wide >> 1, power = strong * (1 - 0.6 * old);
                shape.forEach(function (p, m) {
                    if (blink(m)) return;
                    put(b.x + (tilt ? p[0] * c - p[1] * a : p[0]) * k * b.size - off, b.y + (tilt ? p[0] * a + p[1] * c : p[1]) * k * b.size + low - off, wide, dark, colour, power);
                });
            }
        };
        if (b.kind === 'ball') { rays(SHAPES.core, b.other, 40, 0.2); rays(SHAPES.ball, b.colour, 40, 0.24); }
        if (b.kind === 'ring') { rays(SHAPES.heart, b.other, 30, 0.2); rays(SHAPES.ring, b.colour, 30, 0.07, true); }
        if (b.kind === 'rain') rays(SHAPES.rain, b.colour, 112, 0.3);
        if (b.kind === 'tail') {                                     /* it opens fast, stays in the air, and falls apart */
            const k = gone(t * 3.2) * b.size, late = Math.max(0, t - 0.62);
            [['ribs', Math.max(1, head - 1), 1], ['tail', head, 0]].forEach(function (s) {
                SHAPES[s[0]].forEach(function (p, m) { if (!blink(m * 7 % 3)) put(b.x + p[0] * k - (s[1] >> 1), b.y + p[1] * k + 12 * t + late * late * (180 + 260 * dice(m, 1, 0, 0)) - (s[1] >> 1), s[1], Math.min(2, tone + s[2]), b.colour, strong); });
            });
        }
    }
    function sparks(b, calm, all) { const out = []; fly(b, calm, function (x, y, size, dark, colour, strength) { out.push([x, y, size, dark, strength]); }, all); return out; }

    /* how much a burst lights up the air and the ground below it: it comes and goes softly */
    function glow(b) { return b.age < 0 ? 0 : Math.min(1, b.age / 180) * Math.pow(Math.max(0, 1 - b.age / LIFE[b.kind]), 1.3); }

    /* ---------- the square ---------- */

    /* the pictures of the town and of the party in one index, see art/town.js */
    function art(town, party) {
        const all = Object.assign({}, town);
        Object.keys(party).forEach(function (k) { all[k] = Array.isArray(town[k]) ? town[k].concat(party[k]) : Object.assign({}, town[k], party[k]); });
        return all;
    }

    const WARM = [255, 190, 120], GOLDEN = [255, 206, 112], PINK = [255, 96, 168], CYAN = [70, 200, 255], GREEN = [96, 226, 140], VIOLET = [176, 120, 255], ORANGE = [255, 160, 70];
    /* what hangs on what: the same place and size, right in front of it, and how it lights up its surroundings (as in map.js) */
    const ON = {
        tree: { art: 'treeLights', lights: [[70, -112, 84, 72, WARM, 0.42, 0.2]] }, pine: { art: 'pineLights', lights: [[50, -80, 66, 88, WARM, 0.42, 0.2]] },
        topiary: { art: 'topiaryLights', lights: [] }, stall: { art: 'stallLights', lights: [[75, -84, 92, 48, WARM, 0.5, 0.2]] }, boat: { art: 'boatLights', lights: [[100, -110, 110, 60, WARM, 0.35, 0.16]] },
        neighbour: { art: 'gableLights', lights: [[60, -230, 70, 80, WARM, 0.35, 0.16], [146, -230, 70, 80, WARM, 0.35, 0.16]] }, hall: { art: 'archLights', lights: [[80, -250, 96, 66, WARM, 0.35, 0.16], [292, -250, 96, 66, WARM, 0.35, 0.16]] }
    };
    const SIGN = [[86, 6, 130, 74, GOLDEN, 0.8, 0], [254, 6, 130, 74, GOLDEN, 0.8, 0], [92, -62, 104, 92, GOLDEN, 0.55, 0.32], [248, -62, 104, 92, GOLDEN, 0.55, 0.32]];
    /* soft spots of light that wander over the floor: colour, how far to the sides and up and down, ms for one round, where on it they begin */
    const SPOTS = [[PINK, 128, 58, 17000, 0], [CYAN, 118, 66, 21000, 0.3], [GREEN, 134, 50, 25000, 0.55], [VIOLET, 104, 62, 19000, 0.75], [ORANGE, 84, 40, 23000, 0.12]];

    function dress(map, all) {
        const wide = function (name) { return all.size[name][0]; };
        const sign = { art: 'year', x: Math.round(map.open.x - wide('year') / 2), y: map.open.y - 58 };
        sign.solid = all.solids.year.filter(function (s) { return s[5] < 15; }).map(function (s) { return [sign.x + s[1], sign.y + s[2] - s[4], s[3], s[4]]; });
        const lit = function (t, list) { return list.map(function (l) { return { x: t.x + l[0], y: t.y + l[1], rx: l[2], ry: l[3], colour: l[4], strength: l[5], glow: l[6] }; }); };

        const garlands = map.things.filter(function (t) { return ON[t.art]; }).map(function (t) { return { art: ON[t.art].art, x: t.x, y: t.y, on: t.y }; });
        /* on the fountain they are a part of it, like its water, because it stands in columns: see fronts() in draw.js */
        const tops = map.things.filter(function (t) { return t.art === 'fountain'; }).map(function (t) { return { art: 'fountainLights', x: t.x, y: t.y, on: t.y }; });
        const lights = map.things.flatMap(function (t) { return ON[t.art] ? lit(t, ON[t.art].lights) : []; }).concat(lit(sign, SIGN))
            .concat(SPOTS.map(function (s) { return { x: map.open.x, y: map.open.y + 22, rx: 88, ry: 52, colour: s[0], strength: 0.62, glow: 0, roam: s.slice(1) }; }));

        /* the lane between the lounge and the arcade */
        const lounge = map.things.find(function (t) { return t.art === 'lounge'; }), arcade = map.things.find(function (t) { return t.art === 'arcade'; });
        garlands.push({ art: 'laneLights', x: lounge.x + all.size.lounge[0] - 6, y: lounge.y - 184, on: arcade.y });

        /* along the quay, on its wall above the water, and back from the water; not where the bridge is */
        const swags = wide('swags'), top = map.water.y - 38, mirrors = [], bridge = map.decks[0];
        const row = function (x, end, y, on) { for (; x < end; x += swags) garlands.push({ art: 'swags', x: x, y: y, on: on }); };
        row(bridge.x - Math.ceil(bridge.x / swags) * swags, bridge.x, top + 24, map.water.y - 1);
        row(bridge.x + bridge.w, map.w, top + 24, map.water.y - 1);
        for (let x = 11, n = 0; x < map.w; x += 24, n++) if (x < bridge.x - 4 || x > bridge.x + bridge.w + 4) mirrors.push([x, map.water.y + 3, 6, 18 + n * 7 % 13, REFLECT[n % REFLECT.length]]);

        /* the walls of the two gardens that you see from the street */
        const yard = map.things.filter(function (t) { return t.art === 'wall' && t.y > 400; });
        const west = yard.filter(function (t) { return t.x < 200; }), east = yard.filter(function (t) { return t.x > 1400; });
        const house = map.things.find(function (t) { return t.art === 'neighbour'; });
        row(house.x - 2 * swags, house.x, west[0].y - 21, west[0].y + 1);
        row(east[0].x + 4, map.w, east[0].y - 21, east[0].y + 1);

        const hits = function (r, x, y) { const F = map.FEET; return x + F.right > r[0] && x - F.left < r[0] + r[2] && y + F.down > r[1] && y - F.up < r[1] + r[3]; };
        return Object.assign({}, map, {
            things: map.things.concat([sign]), tops: map.tops.concat(tops), garlands: map.garlands.concat(garlands), lights: map.lights.concat(lights), mirrors: map.mirrors.concat(mirrors),
            free: function (x, y) { return map.free(x, y) && !sign.solid.some(function (r) { return hits(r, x, y); }); }
        });
    }
    const REFLECT = [['#ffe48a', '#d9a13f'], ['#ff8f86', '#c04a55'], ['#8ce0b8', '#3f9a86'], ['#a9b8ff', '#6270d6']];

    /* the closest free spot for a whale that stands where the sign comes: in front of it, or else beside it */
    function aside(map, x, y) {
        for (let far = 0; far < 90; far++) if (map.free(x, y + far)) return { x: x, y: y + far };
        for (let far = 2; far < 400; far += 2) for (let n = 0; n < 24; n++) {
            const a = n / 12 * Math.PI, p = { x: x + Math.cos(a) * far, y: y + Math.sin(a) * far };
            if (map.free(p.x, p.y)) return p;
        }
        return { x: map.start.x, y: map.start.y };
    }

    return { YEAR: YEAR, RISE: RISE, FAR: FAR, LIFE: LIFE, blinks: blinks, COLOURS: COLOURS, near: near, at: at, bursts: bursts, fly: fly, sparks: sparks, glow: glow, art: art, dress: dress, aside: aside };
});
