/* ============================================================
   Whale World — what moves on a whale besides its walk.

     Pipe, cigars     the tip glows brighter and dimmer, small puffs
                      of smoke drift up
     Flames           the fire flickers, a few sparks fly up
     Halo             floats up and down, a shine goes round it
     Hologram Hat     short glitches, then calm for a moment
     Laser eyes       normal eyes, the beam shoots out and goes back
     Green lasers     in; the same for the green ones

   Takes the official picture and the traits, and gives back the
   whale without those parts (whale-walk.js makes it walk) and the
   parts as layers: small pictures to draw on top, with a list that
   says which one to show at every moment.

   Everything follows one clock, not the steps of the whale. All loops
   fit in 3.6 seconds, like the walk and the breathing do, so the whole
   whale repeats after that: good for a GIF too. What happens only now
   and then, like a twitching ear (whale-moves.js), has a loop of twice
   as long. The official picture is one moment of every loop. Each layer also has a calm list, for people
   who asked their device for less motion.

   The pictures are flat. What a beam or a hat hides comes from
   whale-behind.js. tools/test-world-effects.js checks all of it.

   Works in the browser (window.WhaleEffects) and in Node.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./whale-walk.js'), require('./whale-behind.js'));
    else root.WhaleEffects = factory(root.WhaleWalk, root.WhaleBehind);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Walk, Behind) {
    'use strict';

    const N = 100;                       /* the picture is N x N art pixels */
    const LOOP = 3600, STEP = 50;        /* ms: everything repeats after LOOP, or twice that, and only changes on a STEP */
    const FEET_X = 49;                   /* the column between the two shoes */
    const FLOAT = { idle: 0, walk: 1 };  /* what floats in the air stays at the height that the body has on average */
    const TURN = 2 * Math.PI;

    /* rows "26:43-60,62;27:41" -> [spot, spot, ...] */
    function spots(rows) {
        const list = [];
        rows.split(';').forEach(function (row) {
            const parts = row.split(':');
            parts[1].split(',').forEach(function (run) {
                const ends = run.split('-').map(Number);
                for (let x = ends[0]; x <= ends[ends.length - 1]; x++) list.push(parts[0] * N + x);
            });
        });
        return list;
    }

    function channels(c) { return [c >> 16 & 255, c >> 8 & 255, c & 255]; }

    /* ---------- what is behind a beam or a hat ---------- */

    /* { skin: { name: [{ like: [spot, ...], at: [spot, ...] }] }, ring: ..., hat: ... } */
    const BEHIND = {};
    Object.keys(Behind.behind).forEach(function (kind) {
        BEHIND[kind] = {};
        Object.keys(Behind.behind[kind]).forEach(function (name) {
            const all = Behind.behind[kind][name];
            BEHIND[kind][name] = Object.keys(all).map(function (like) {
                return { like: like.split(' ').map(function (p) { const xy = p.split(',').map(Number); return xy[1] * N + xy[0]; }), at: spots(all[like]) };
            });
        });
    });
    const NORMAL_EYE = Behind.eye.map(function (tone) { return { colour: tone.colour, strength: tone.strength, at: spots(tone.shape) }; });

    /* the colour of the first spot, or the one that two of three have */
    function vote(art, like) {
        const c = like.map(function (i) { return art[i]; });
        return c.length < 3 || c[0] === c[1] || c[0] === c[2] ? c[0] : c[1];
    }

    /* The picture without what hides these spots, painted from back to front: background, skin, ring, mouth and,
       unless the hat is what goes, the hat */
    function uncover(art, traits, hidden, withHat) {
        const out = art.slice(), free = new Uint8Array(N * N), background = Walk.backgroundOf(art);
        hidden.forEach(function (i) { free[i] = 1; out[i] = background; });
        [BEHIND.skin[traits.Skin] || BEHIND.skin.usual, BEHIND.ring[traits['Blowhole Ring']], BEHIND.mouth[traits.Mouth], withHat && BEHIND.hat[traits.Hat]].forEach(function (parts) {
            (parts || []).forEach(function (part) {
                const c = vote(art, part.like);
                part.at.forEach(function (i) { if (free[i]) out[i] = c; });
            });
        });
        return out;
    }

    /* ---------- layers ----------
       about: { name, head: does it go along with the head, box: [left, top, right, bottom],
                draw(put, ms): paints the moment ms of the loop, every: how many ms a picture stays,
                calm, calmEvery: the same with less motion (no calm: nothing to see),
                loop: how long it takes, if that is not LOOP,
                of: the trait, night, part: see whale-art.js }
       put(x, y, colour, strength) paints a spot on top of what is there; x and y as on the official picture */

    function layer(about) {
        const x0 = about.box[0], y0 = about.box[1], w = about.box[2] - x0 + 1, h = about.box[3] - y0 + 1, pictures = [], loop = about.loop || LOOP;
        const film = function (draw, every) {
            const list = [];
            for (let ms = 0; ms < loop; ms += every) {
                const p = new Uint8ClampedArray(w * h * 4);
                let empty = true;
                if (draw) draw(function (x, y, c, strength) {
                    const i = ((y - y0) * w + x - x0) * 4, a = strength === undefined ? 1 : strength;
                    if (x < x0 || y < y0 || x >= x0 + w || y >= y0 + h) return;
                    const below = p[i + 3] / 255 * (1 - a), sum = a + below;
                    channels(c).forEach(function (v, k) { p[i + k] = Math.round((v * a + p[i + k] * below) / sum); });
                    p[i + 3] = Math.round(sum * 255);
                    empty = false;
                }, ms);
                /* the same picture again needs no room */
                let n = empty ? -1 : pictures.findIndex(function (q) { return q.every(function (v, k) { return v === p[k]; }); });
                if (n < 0 && !empty) n = pictures.push(p) - 1;
                for (let k = 0; k < every / STEP; k++) list.push(n);
            }
            return list;
        };
        const show = film(about.draw, about.every), calm = film(about.calm, about.calmEvery || loop);
        return { name: about.name, of: about.of, night: about.night, part: about.part, head: !!about.head, x: x0, y: y0, w: w, h: h, pictures: pictures, show: show, calm: calm };
    }

    /* Where a layer goes on a finished frame: its left upper corner. n: the number of the frame. */
    function place(l, set, view, move, n) {
        const ride = l.head ? set[move].head[n] : [0, FLOAT[move]];
        const x = l.x + set.feet.x - FEET_X + ride[0], y = l.y + set.feet.y - N + ride[1];
        return [view === 'left' ? set.w - x - l.w : x, y];
    }

    /* What a layer shows on frame n at a step of the clock: null, or { k: the number of its picture, picture, w, h, and x, y:
       its left upper corner on the finished frame }. Most layers show the same on every frame. A shine (whale-shines.js)
       has its own pictures for each of them, and a box around each picture. */
    function now(l, set, view, move, n, step, calm) {
        const list = (l.poses ? l.poses[move][n] : l)[calm ? 'calm' : 'show'], k = list[step % list.length];
        if (k < 0) return null;
        const box = l.boxes && l.boxes[k], w = box ? box[2] : l.w;
        const at = box ? [view === 'left' ? set.w - box[0] - w : box[0], box[1]] : place(l, set, view, move, n);
        return { k: k, picture: l.pictures[k], w: w, h: box ? box[3] : l.h, x: at[0], y: at[1] };
    }

    /* ---------- a hat that moves ---------- */

    const HATS = {};
    Object.keys(Behind.hats).forEach(function (name) {
        const room = Behind.rooms[name], all = [];
        for (let y = room[1]; y <= room[3]; y++) for (let x = room[0]; x <= room[2]; x++) all.push(y * N + x);
        HATS[name] = { shape: spots(Behind.hats[name]), room: all, make: null };
    });
    HATS['Flames'].colours = [0xbf0000, 0xe93100, 0xff9000, 0xffd800, 0xebb70a, 0xbe8420];
    HATS['Halo'].colours = [0xffa939, 0xfffc00, 0xffe822, 0xfcfcfc];
    HATS['Hologram Hat'].colours = [0xfcfcfc, 0x017687, 0x6abfc1, 0x89c9c6];

    /* Takes the hat off, above row `foot`. Gives { art: the whale without it, at(x, y): the hat's colour there
       or 0, front(x, y): is there something in front of the hat, like the band of goggles }. */
    function takeOff(art, traits, foot) {
        const hat = HATS[traits.Hat], behind = uncover(art, traits, hat.room, false), out = art.slice();
        const is = new Uint8Array(N * N), front = new Uint8Array(N * N), colour = new Uint32Array(N * N);
        hat.shape.forEach(function (i) { is[i] = 1; });
        hat.room.forEach(function (i) { front[i] = is[i] ? !hat.colours.includes(art[i]) : art[i] !== behind[i]; });
        hat.shape.forEach(function (i) {
            /* where something hides the hat, it goes on in the colour beside that */
            let near = 0;
            while (near < N && front[i - near] && front[i + near]) near++;
            colour[i] = art[front[i - near] ? i + near : i - near];
            if (!hat.colours.includes(colour[i])) colour[i] = hat.colours[0];
            if (i < foot * N && !front[i]) out[i] = behind[i];
        });
        return {
            art: out,
            at: function (x, y) { return x < 0 || x >= N || y < 0 || y >= N ? 0 : colour[y * N + x]; },
            front: function (x, y) { return y >= 0 && !!front[y * N + x]; },
            covered: hat.room.some(function (i) { return front[i]; })
        };
    }

    /* put, but not over what is in front of the hat */
    function behindFront(put, hat) { return function (x, y, c, strength) { if (!hat.front(x, y)) put(x, y, c, strength); }; }

    /* ---------- fire ----------
       The shape of the picture, with three tongues that dip in turn and lean a little. Its
       colours are levels from the edge to the hottest part; they trade places in a pattern
       that rises. The lowest two rows lie on the head and stay. */

    const FIRE = [0, 0xbf0000, 0xe93100, 0xff9000, 0xffd800, 0xebb70a, 0xbe8420];
    const FOOT = 15, FLICKER = 1800, FLAME_BOX = [35, -3, 68, FOOT - 1];
    const SPARKS = [[0, 44, 4, -1], [500, 57, 3, 1], [900, 50, 2, -1], [1300, 60, 4, 1]];      /* when, from where, which way */

    function wave(t, times, shift) { return Math.sin(TURN * (times * t + shift)); }
    function bump(x, middle, wide) { return Math.max(0, 1 - Math.abs(x - middle) / wide); }

    /* how tall the fire is at column x, compared with the picture; t from 0 to 1 */
    function tall(x, t) {
        const once = 0.5 - 0.5 * Math.cos(TURN * t), twice = 0.5 - 0.5 * Math.cos(TURN * 2 * t);
        return 1 - 0.34 * bump(x, 51, 7) * twice * (0.65 + 0.35 * wave(t, 1, 0.1))
            - 0.4 * bump(x, 44, 6) * once + 0.12 * bump(x, 44, 6) * wave(t, 2, 0)
            - 0.36 * bump(x, 60, 7) * twice * (0.6 - 0.4 * wave(t, 1, 0.25)) + 0.1 * bump(x, 57, 6) * wave(t, 3, 0);
    }
    /* how far it leans to the side at height h, from 0 to 1 */
    function lean(h, t) { return 1.25 * Math.pow(h, 1.3) * wave(t, 1, -h * 0.55) + 0.55 * h * wave(t, 2, -h * 0.8); }

    function fireAt(hat, t, still) {
        const level = new Map(), key = function (x, y) { return y * 200 + x; };
        const was = function (x, y) { return y > FOOT + 1 ? 0 : FIRE.indexOf(hat.at(x, y) || -1); };
        const heat = function (v, x, y) {
            if (!t || v < 2) return v;
            if (v === 6) return wave(t, 1, y * 0.12 + x * 0.11) > 0.35 ? 5 : 6;
            const s = wave(t, still ? 1 : 2, y * 0.13 + x * 0.09) + wave(t, 1, y * 0.1 - x * 0.17);
            return v > 4 ? v : s > 1.15 ? Math.min(4, v + 1) : s < -1.15 ? Math.max(2, v - 1) : v;
        };
        for (let y = FLAME_BOX[1]; y < FOOT; y++) {
            const h = (FOOT - y) / 13;
            for (let x = FLAME_BOX[0]; x <= FLAME_BOX[2]; x++) {
                const from = still ? x : x - Math.round(lean(h, t) - lean(h, 0));
                const v = was(from, still ? y : Math.round(FOOT - (FOOT - y) / Math.max(0.5, tall(from, t))));
                if (v > 0) level.set(key(x, y), heat(v, x, y));
            }
        }
        /* only what hangs together with the foot of the fire */
        const fire = new Map(), todo = [];
        const take = function (x, y) { const k = key(x, y); if (level.has(k) && !fire.has(k)) { fire.set(k, [x, y, level.get(k)]); todo.push([x, y]); } };
        for (let x = FLAME_BOX[0]; x <= FLAME_BOX[2]; x++) take(x, FOOT - 1);
        while (todo.length) {
            const p = todo.pop();
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) take(p[0] + dx, p[1] + dy);
        }
        /* the dark red line goes all around, and nowhere else */
        fire.forEach(function (p) {
            const open = [[1, 0], [-1, 0], [0, -1], [0, 1]].some(function (d) { return p[1] + d[1] < FOOT && !fire.has(key(p[0] + d[0], p[1] + d[1])); });
            if (t && !still) p[2] = open ? 1 : Math.max(2, p[2]);
        });
        return [...fire.values()];
    }

    HATS['Flames'].make = function (art, traits) {
        const hat = takeOff(art, traits, FOOT);
        const draw = function (still, long) {
            return function (put, ms) { fireAt(hat, ms % long / long, still).forEach(function (p) { behindFront(put, hat)(p[0], p[1], FIRE[p[2]]); }); };
        };
        const sparks = function (put, ms) {
            const COLOURS = [4, 4, 3, 3, 2, 2, 1];
            SPARKS.forEach(function (s) {
                const k = Math.floor(((ms - s[0]) % FLICKER + FLICKER) % FLICKER / 100);
                if (k < COLOURS.length) put(s[1] + s[3] * Math.round(k * 0.45), s[2] - Math.round(k * 1.3), FIRE[COLOURS[k]]);
            });
        };
        return {
            art: hat.art,
            layers: [layer({ name: 'flame', head: true, box: FLAME_BOX, draw: draw(false, FLICKER), every: 100, calm: draw(true, LOOP), calmEvery: 300 })],
            sparks: layer({ name: 'sparks', box: [35, -4, 68, 12], draw: sparks, every: 100 })
        };
    };

    /* ---------- halo ----------
       Two orange lines with a yellow band between them. The shine is a white arc on
       the inner side of the band, with a shorter one across from it. */

    const HALO_LINE = 0xffa939, HALO_BAND = 0xffe822, SHINE = 0xfcfcfc;
    const HALO_MIDDLE = [42.6, 9], HALO_LEAN = [0.94, -0.342], HALO_SIZE = [15, 4], HALO_HOLE = [43, 9];
    const ARCS = [[0.03, 0.34], [0.5, 0.58]];          /* where the shine is on the picture, from 0 to 1 around the ring */

    HATS['Halo'].make = function (art, traits) {
        const hat = takeOff(art, traits, N), sides = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        const inHole = new Set(), todo = [HALO_HOLE], key = function (x, y) { return y * N + x; };
        while (todo.length) {
            const p = todo.pop();
            if (hat.at(p[0], p[1]) || inHole.has(key(p[0], p[1]))) continue;
            inHole.add(key(p[0], p[1]));
            sides.forEach(function (d) { todo.push([p[0] + d[0], p[1] + d[1]]); });
        }
        const innerLine = function (x, y) {
            if (hat.at(x, y) !== HALO_LINE) return false;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inHole.has(key(x + dx, y + dy))) return true;
            return false;
        };
        const ring = HATS['Halo'].shape.map(function (i) {
            const x = i % N, y = Math.floor(i / N), c = hat.at(x, y), dx = x - HALO_MIDDLE[0], dy = y - HALO_MIDDLE[1];
            const along = (dx * HALO_LEAN[0] + dy * HALO_LEAN[1]) / HALO_SIZE[0], across = (dy * HALO_LEAN[0] - dx * HALO_LEAN[1]) / HALO_SIZE[1];
            return {
                x: x, y: y, c: c, turn: Math.atan2(across, along) / TURN,
                inner: c !== HALO_LINE && sides.some(function (d) { return innerLine(x + d[0], y + d[1]); })
            };
        });
        const draw = function (floats) {
            return function (put, ms) {
                const t = ms / LOOP, up = floats ? Math.round(1 - Math.cos(TURN * t)) : 0;
                ring.forEach(function (p) {
                    const lit = !t ? p.c === SHINE : p.inner && ARCS.some(function (arc) { const at = ((p.turn + t - arc[0]) % 1 + 1) % 1; return at <= arc[1] - arc[0]; });
                    behindFront(put, hat)(p.x, p.y - up, lit ? SHINE : p.c === SHINE ? HALO_BAND : p.c);
                });
            };
        };
        /* it floats by itself, except behind goggles: those move with the head */
        return { art: hat.art, layers: [layer({ name: 'halo', head: hat.covered, box: [22, 0, 62, 15], draw: draw(true), every: 100, calm: draw(false), calmEvery: 300 })] };
    };

    /* ---------- hologram ----------
       A glitch is a few looks in a row. slices: [first row, last row, how far to the side];
       split: how far red and blue come apart; weak: how strong every other row still is. */

    const RED = 0xe93c6e, BLUE = 0x00e0f0, GHOST = 0.75;
    const JUMP = { slices: [[3, 7, 2], [8, 11, 0], [12, 16, -2], [17, 25, 0]] };
    const TEAR = { slices: [[3, 6, -1], [7, 12, 1], [13, 19, 3], [20, 25, -1]], split: 2 };
    const FLICK = { split: 1, weak: 0.45 };
    const SLIP = { slices: [[10, 13, -3]], split: 2 };
    const WEAK = { weak: 0.6 };
    const NUDGE = { slices: [[3, 25, 1]], split: 1 };
    const GLITCHES = [[0, 100, JUMP], [100, 200, TEAR], [200, 300, FLICK], [300, 400, SLIP], [400, 500, WEAK], [500, 600, NUDGE], [600, 700, WEAK],
        [1900, 2000, NUDGE], [2000, 2100, FLICK], [2100, 2200, SLIP], [2200, 2250, WEAK]];

    HATS['Hologram Hat'].make = function (art, traits) {
        const hat = takeOff(art, traits, N), room = HATS['Hologram Hat'].room;
        const show = function (put, look) {
            room.forEach(function (i) {
                const x = i % N, y = Math.floor(i / N), split = look.split || 0, strength = look.weak && y % 2 ? look.weak : 1;
                const slice = (look.slices || []).find(function (s) { return y >= s[0] && y <= s[1]; }), from = x - (slice ? slice[2] : 0);
                if (hat.front(x, y)) return;
                if (hat.at(from, y)) put(x, y, hat.at(from, y), strength);
                else if (split && hat.at(from - split, y)) put(x, y, RED, GHOST * strength);
                else if (split && hat.at(from + split, y)) put(x, y, BLUE, GHOST * strength);
            });
        };
        const draw = function (put, ms) { show(put, (GLITCHES.find(function (g) { return ms >= g[0] && ms < g[1]; }) || [0, 0, {}])[2]); };
        const calm = function (put, ms) { show(put, ms % 1800 < 900 ? {} : { weak: 0.8 }); };
        const box = Behind.rooms['Hologram Hat'];
        return { art: hat.art, layers: [layer({ name: 'hologram', head: true, box: box, draw: draw, every: STEP, calm: calm, calmEvery: 900 })] };
    };

    /* ---------- lasers ----------
       Up to its tip a beam is the one of the official picture. The tip is the start of the
       beam turned around, so it is just as round. `tip` is the column where the red beam ends, or
       the row where the middle of the green tips is. `glow`: the rings around a beam, from strong to
       weak; `ring`: in which of them a spot is, 0 or less in the beam itself. The second green beam
       comes from the other eye, so it is behind the head; above the head the glow `between` the
       two is stronger. */

    const SHOTS = 1800;                  /* one shot and the rest after it */
    const LASERS = {
        'Laser': {
            box: [34, 20, 105, 40], glow: [[0xe73302, 0.16]],
            ring: function (x, y) { return Math.abs(y - 29) - 2; },
            film: [[950, 49, 'flash'], [1100, 65], [1250, 83], [1400, 96, 'near'], [1550, 96, 'far'], [1700, 72, 'last'], [1750, 50]],
            before: function (x, y, tip) { return x <= Math.max(45, tip - 4); },
            tip: function (tip) {
                const EDGE = 0xeb420a, WARM = 0xfcd768, PALE = 0xf9d8c5, CORE = 0xfcf8e2;
                return [[0, 29, EDGE], [-1, 28, EDGE], [-1, 29, PALE], [-1, 30, EDGE], [-2, 28, EDGE], [-2, 29, PALE], [-2, 30, EDGE],
                    [-3, 27, EDGE], [-3, 28, PALE], [-3, 29, CORE], [-3, 30, PALE], [-3, 31, EDGE]].map(function (p) { return [tip + p[0], p[1], p[2]]; });
            },
            ends: [[97, 29]], colours: [0xeb420a, 0xfcd768],
            flash: [[36, 29, 0, 0.6], [37, 29, 1, 0.9], [38, 29, 1, 1], [41, 24, 0, 0.6], [41, 25, 1, 0.9], [41, 33, 1, 0.9], [41, 34, 0, 0.6], [38, 26, 1, 0.8], [37, 25, 0, 0.5],
                [38, 32, 1, 0.8], [37, 33, 0, 0.5], [44, 25, 0, 0.5], [44, 33, 0, 0.5]]
        },
        'Green Lasers': {
            box: [34, -4, 92, 36], glow: [[0xd4f587, 0.4], [0xc6f658, 0.2], [0xb8ed38, 0.08]], between: [0xcff377, 0.62],
            ring: function (x, y) { return Math.min(...BEAMS.slice(0, onHead(x, y) ? 1 : 2).map(function (sum) { return Math.abs(x + y - sum); })) - 2; },
            film: [[950, 24, 'flash'], [1100, 17], [1250, 9], [1400, 3, 'near'], [1550, 3, 'far'], [1700, 14, 'last'], [1750, 25]],
            before: function (x, y, tip) { return y >= Math.min(27, tip + 3); },
            tip: function (tip) {
                const LIME = 0xa7ed00, CORE = 0xfcfcfc, list = [];
                BEAMS.slice(0, tip < HEAD_TOP ? 2 : 1).forEach(function (sum, second) {
                    [[-2, -1, 1, LIME], [-1, -2, 2, LIME], [-1, -1, 1, CORE], [0, -3, 3, LIME], [0, -1, 2, CORE], [1, -3, 2, LIME], [1, -2, 1, CORE], [2, -4, 1, LIME], [2, -3, -1, CORE]].forEach(function (p) {
                        for (let d = p[1]; d <= p[2]; d++) if (!second || !onHead(sum - tip + d, tip + p[0])) list.push([sum - tip + d, tip + p[0], p[3]]);
                    });
                });
                return list;
            },
            ends: [[68, 2], [75, 2]], colours: [0xa7ed00, 0xfcfcfc],
            flash: [[36, 29, 0, 0.6], [37, 29, 1, 0.9], [42, 34, 0, 0.6], [42, 33, 1, 0.9], [38, 25, 1, 0.8], [37, 24, 0, 0.5], [38, 33, 1, 0.8], [37, 34, 0, 0.5], [47, 33, 0, 0.5], [46, 32, 1, 0.8]]
        }
    };
    const BEAMS = [71, 78], HEAD_TOP = 16;         /* the two green beams go up along x + y = 71 and 78 */
    function onHead(x, y) { return y >= 0 && x < N && !!Walk.body[y * N + x]; }
    /* sparks around the tip: across, down, which colour, how strong */
    const SPARKLE = {
        near: [[2, -2, 1, 1], [3, 1, 0, 1], [1, 3, 1, 1], [4, -1, 0, 1], [0, -4, 0, 1], [5, 2, 1, 1], [2, 4, 0, 1]],
        far: [[4, -4, 0, 1], [6, 0, 1, 1], [3, 5, 0, 1], [7, -2, 0, 0.7], [1, -5, 1, 0.7], [7, 4, 0, 0.7], [0, 6, 0, 0.6]],
        last: [[6, -5, 0, 0.5], [7, 1, 0, 0.5], [4, 7, 0, 0.45]]
    };

    function lasers(art, traits) {
        const about = LASERS[traits.Eyes], beam = spots(Behind.beams[traits.Eyes]);
        const bare = uncover(art, traits, beam, true), whole = Walk.cutOut(art, traits, true), faded = Walk.cutOut(art, traits);
        NORMAL_EYE.forEach(function (tone) {
            tone.at.forEach(function (i) {
                bare[i] = channels(bare[i]).reduce(function (c, v, k) { return c * 256 + Math.round(tone.strength * tone.colour[k] + (1 - tone.strength) * v); }, 0);
            });
        });
        /* the glow in ring `off`, or weaker; tip: how far up the beams go */
        const shine = function (put, x, y, off, tip, share) {
            const between = about.between && off === 1 && x + y > BEAMS[0] && x + y < BEAMS[1] && tip < HEAD_TOP && y < HEAD_TOP - 2;
            const g = between ? about.between : about.glow[off - 1];
            if (g) put(x, y, g[0], g[1] * share);
        };
        /* a spot of the beam as on the official picture, or weaker; over a hat that moves only the beam itself */
        const hat = HATS[traits.Hat], moves = new Uint8Array(N * N);
        if (hat) hat.room.forEach(function (i) { moves[i] = 1; });
        const copy = function (put, i, share) {
            const c = whole[i], x = i % N, y = Math.floor(i / N);
            if (!c) return;
            if (moves[i] && about.ring(x, y) > 0) shine(put, x, y, about.ring(x, y), 0, share);
            else put(x, y, (c & 255) << 16 | c & 0xff00 | c >> 16 & 255, (c >>> 24) / 255 * share);
        };
        const shoot = function (put, ms) {
            const now = about.film.filter(function (f) { return ms % SHOTS >= f[0]; }).pop();
            if (!now) return;
            beam.forEach(function (i) { if (about.before(i % N, Math.floor(i / N), now[1])) copy(put, i, 1); });
            const solid = new Map(), glow = new Map(), key = function (x, y) { return (y + 9) * 200 + x; }, far = about.glow.length;
            about.tip(now[1]).forEach(function (p) { solid.set(key(p[0], p[1]), p); });
            solid.forEach(function (p) {
                for (let dy = -far; dy <= far; dy++) for (let dx = -far; dx <= far; dx++) {
                    const off = Math.ceil(Math.hypot(dx, dy) - 0.35), x = p[0] + dx, y = p[1] + dy, k = key(x, y);
                    if (off >= 1 && off <= far && !solid.has(k) && !about.before(x, y, now[1]) && (!glow.has(k) || glow.get(k)[2] > off)) glow.set(k, [x, y, off]);
                }
            });
            /* around its round tip the beam is not wider than elsewhere */
            glow.forEach(function (p) { shine(put, p[0], p[1], Math.max(p[2], about.ring(p[0], p[1])), now[1], 1); });
            solid.forEach(function (p) { put(p[0], p[1], p[2]); });
            if (now[2] === 'flash') about.flash.forEach(function (s) { put(s[0], s[1], about.colours[s[2]], s[3]); });
            else if (now[2]) about.ends.forEach(function (end) { SPARKLE[now[2]].forEach(function (s) { put(end[0] + s[0], end[1] + s[1], about.colours[s[2]], s[3]); }); });
        };
        /* less motion: the whole beam all the time, which fades out towards the edge of the picture */
        const stay = function (put) { beam.forEach(function (i) { copy(put, i, (faded[i] >>> 24) / (whole[i] >>> 24)); }); };
        return { art: bare, layers: [layer({ name: 'laser', head: true, box: about.box, draw: shoot, every: STEP, calm: stay })] };
    }

    /* ---------- pipe and cigars ---------- */

    const GLOWS = [0, 0, 1, 1, 2, 3, 3, 2, 2, 1, 1, 0];      /* how hot the tip is, every 150 ms */
    /* the tip of a cigar has two colours; what they turn into when it is dim (0) or hotter (2, 3) */
    const EMBER = 0xe93100, EMBER_LIGHT = 0xff8f8f, EMBER_BOX = [70, 37, 74, 41], EMBER_MIDDLE = [72, 39];
    const HEAT = {
        light: [[0xe93100, 0xe93100, 0xe93100], [0xff8f8f, 0xff8f8f, 0xff8f8f], [0xffd800, 0xff8f8f, 0xff8f8f], [0xfcfcfc, 0xffd800, 0xff8f8f]],      /* the middle, its corners, the rest */
        dark: [[0xbf0000, 0xbf0000, 0xbf0000], [0xe93100, 0xe93100, 0xe93100], [0xff9000, 0xe93100, 0xe93100], [0xffd800, 0xff9000, 0xe93100]]
    };
    /* what shows of the tobacco in the pipe: four spots from column 68 on, in row 44 */
    const BOWL_BOX = [68, 44, 71, 44], TOBACCO = 0x793d4e;
    const BOWL = [[TOBACCO, TOBACCO, TOBACCO, TOBACCO], [TOBACCO, 0xe93100, 0xe93100, TOBACCO], [0xe93100, 0xff9000, 0xff9000, 0xe93100], [0xff9000, 0xffd800, 0xffd800, 0xff9000]];

    /* a puff from young to old: how strong it is, and its rows (w white, g its shaded side, s its edge, so
       it also shows on snow) */
    const PUFF = [
        [0.85, 'wg'], [0.88, 'wg', 'gs'], [0.88, '.w.', 'wgg', '.gs'], [0.82, '.ww.', 'wwgg', 'wggs', '.gs.'], [0.72, '.ww..', 'wwggg', 'wgggs', '.gss.'],
        [0.6, '.ww..', 'wg.gs', 'wggss', '.gs..'], [0.46, '.w...', 'wg.gs', '..gs.', '.g...'], [0.32, '.w...', '...g.', 'g..s.', '..g..'], [0.18, 'w...', '...g', '.g..']
    ];
    const SMOKE = { w: 0xfcfcfc, g: 0xc3cbdb, s: 0x8f9ebc };
    const PUFFS = [[3, 19], [10, 16], [15, 19]];             /* when a puff starts and how long it lives, in steps of 150 ms */
    const FROM_PIPE = { x: 70, y: 41, aside: 6, soon: 3.2, rise: 29 }, FROM_CIGAR = { x: 73, y: 35, aside: 4, soon: 2, rise: 25 };

    function smoker(art, traits) {
        const pipe = traits.Mouth === 'Pipe', from = pipe ? FROM_PIPE : FROM_CIGAR;
        const glow = function (put, heat) {
            if (pipe) { BOWL[heat].forEach(function (c, k) { put(BOWL_BOX[0] + k, BOWL_BOX[1], c); }); return; }
            for (let y = EMBER_BOX[1]; y <= EMBER_BOX[3]; y++) for (let x = EMBER_BOX[0]; x <= EMBER_BOX[2]; x++) {
                const c = art[y * N + x], dx = Math.abs(x - EMBER_MIDDLE[0]), dy = Math.abs(y - EMBER_MIDDLE[1]);
                if (c === EMBER || c === EMBER_LIGHT) put(x, y, HEAT[c === EMBER ? 'dark' : 'light'][heat][dx + dy <= 1 ? 0 : dx === 1 && dy === 1 ? 1 : 2]);
            }
        };
        const smoke = function (put, ms) {
            PUFFS.forEach(function (puff, k) {
                const age = ((ms / 150 - puff[0]) % 24 + 24) % 24 / puff[1];
                if (age >= 1) return;
                const look = PUFF[Math.floor(age * PUFF.length)], rows = look.slice(1);
                const x = from.x + from.aside * Math.min(1, age * from.soon) + 1.3 * Math.sin(TURN * (age * 1.2 + k * 0.4)) * Math.min(1, age * 3);
                const left = Math.round(x - rows[0].length / 2 + 0.5), top = Math.round(from.y - from.rise * Math.pow(age, 0.9)) - rows.length + 1;
                rows.forEach(function (row, y) { for (let i = 0; i < row.length; i++) if (row[i] !== '.') put(left + i, top + y, SMOKE[row[i]], look[0]); });
            });
        };
        return [
            layer({
                name: 'ember', head: true, box: pipe ? BOWL_BOX : EMBER_BOX,
                draw: function (put, ms) { glow(put, GLOWS[ms / 150 % GLOWS.length]); }, every: 150,
                calm: function (put, ms) { glow(put, (pipe ? 0 : 1) + (ms % 1800 < 900 ? 0 : 1)); }, calmEvery: 900
            }),
            layer({ name: 'smoke', night: 'dark', box: [64, 0, 86, 44], draw: smoke, every: 150 })
        ];
    }

    /* ---------- one whale ----------
       { art, traits: the whale without its moving parts, for whale-walk.js; layers: those parts, in the
         order to draw them. A whale without such traits comes back as it is, with no layers. */

    function of(art, traits) {
        const layers = [];
        let bare = art, plain = traits, sparks = null;
        if (LASERS[traits.Eyes]) {
            const eyes = lasers(art, traits);
            bare = eyes.art;
            layers.push(eyes.layers[0]);
            plain = Object.assign({}, traits, { Eyes: 'Unamused' });
        }
        if (HATS[traits.Hat]) {
            const hat = HATS[traits.Hat].make(bare, plain);
            bare = hat.art;
            layers.unshift(hat.layers[0]);
            sparks = hat.sparks;
        }
        if (['Pipe', 'Cigar', 'Unshaved Cigar'].includes(traits.Mouth)) layers.push(...smoker(bare, traits));
        if (sparks) layers.push(sparks);
        return { art: bare, traits: plain, layers: layers };
    }

    return { LOOP: LOOP, STEP: STEP, of: of, layer: layer, place: place, now: now };
});
