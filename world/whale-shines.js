/* ============================================================
   Whale World — gold, ice and jewels that catch the light.

     Jewels, Diamond Hands, Trident, Staff
     Gold and Ice skin
     Rainbow, Gold and Ice Grill
     Ego Death
     Crown of Neptune, Gold Laurel Wreath

   They all share one shine: every 3.6 seconds a slanted band of light
   runs over the trait in about 0.65 seconds, and a small star glints
   on one spot of it. The band has no colours of its own. Every trait
   says what each of its colours turns into, and those are colours it
   already has. Ego Death has no room for a band: its four colours
   turn round once instead.

       whole(art, traits)      a whale that is ready to draw:
                               { set: its frames, layers: all that moves on them }

   A whale with more than one shine shows them one after the other, and
   never while a laser shoots. With less motion there is only the star,
   small and still. At night only the star shows.

   How a shine knows where the gold is when an arm bends: before the
   whale learns to walk, every shiny spot gets a colour that is one
   shade off, so it can be found again in each finished frame. Then it
   gets its real colour back. Only positions are written down here, no
   pictures. tools/test-world-shines.js checks all of it.

   Works in the browser (window.WhaleShines) and in Node.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./whale-walk.js'), require('./whale-effects.js'));
    else root.WhaleShines = factory(root.WhaleWalk, root.WhaleEffects);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Walk, Effects) {
    'use strict';

    const N = 100, STEPS = Effects.LOOP / Effects.STEP;
    const STARTS = [38, 2, 20];          /* when the first, second and third shine of a whale begin, in steps of 50 ms: the first two fit between laser shots */
    const LONG = 17, RUN = 13;           /* how long a shine takes with its star, and the band alone */

    /* the arm, the two things a whale can hold, the body: which way the light runs (across, down), how wide its soft edge and its bright middle are */
    const ARM = { across: 0.5, down: 1, soft: 2, core: 3 };
    const HELD = { across: 1, down: 0.5, soft: 4, core: 5 };
    const BODY = { across: 1, down: 0.5, soft: 4, core: 3 };
    const SMALL = { across: 1, down: 0.5, soft: 2, core: 3 };

    /* colour: [what it turns into in the soft edge of the light, and in the middle]. Outlines are left out, so they stay.
       star: where it glints; the first of these spots that shows. */
    const WHITE = 0xfcfcfc;
    const TRAITS = [
        {
            name: 'Jewels', kind: 'Fin', light: ARM, star: [[34, 78]], shape: '52:29;53:29;54:29-30;55:29-30;56:29-31;57:29-32;58:28-33;59:28-33;60:28-34;61:27-35;62:27-36;63:27-35;64:27-35;65:27-35;66:26-34;67:26-33;68:26-33;69:26-34;70:26-34;71:26-34;72:26-34;73:27-32;74:27-33;75:27-33;76:28-33,35;77:29-32,34-35;78:30-31,33-35;79:32-34;80:32-34',
            colours: {
                0xbe8420: [0xd8a909, 0xffc70b], 0xd8a909: [0xffc70b, WHITE], 0xe5b30a: [0xffc70b, WHITE], 0xffc70b: [0xffc70b, WHITE],
                0x00fff0: [0x00fff0, WHITE], 0xbf0000: [0xbf0000, WHITE], 0x4ab907: [0x4ab907, WHITE]
            }
        },
        {
            name: 'Diamond Hands', kind: 'Fin', light: ARM, star: [[32, 53]], shape: '46:35;47:34-35;48:32-35;49:31-35;50:30-35;51:30-35;52:29-36;53:29-36;54:29-36;55:29-37;56:29-37;57:29-37;58:28-37;59:28-37;60:28-37;61:27-37;62:27-37;63:27-36;64:27-35;65:27-35;66:26-34;67:26-33;68:26-33;69:26-34;70:26-30,32-34;71:26-30,32-34;72:26-31,33-34;73:27-32;74:27-33;75:27-33;76:28-33;77:29-32;78:30-31,33-35;79:33-35;80:33-34',
            colours: { 0x008df0: [0x00b9ff, 0x99ffee], 0x00b9ff: [0x99ffee, WHITE], 0x99ffee: [0x99ffee, WHITE] }
        },
        {
            name: 'Trident', kind: 'Fin', light: HELD, star: [[94, 73]], shape: '66:90-94;67:79-93;68:78-85,90-91;69:77-78;70:76-77;71:68-69,74-78,85-87,91;72:9,66-70,72-79,84-88,90-93;73:8-25,34-88,91-95;74:9,66-70,72-79,84-88,90-93;75:68-69,74-78,86-87,91;76:76-77;77:77-78;78:78-85,90-91;79:79-93;80:90-94',
            colours: { 0xffa939: [0xffd800, WHITE], 0xffd800: [0xffd800, WHITE] }
        },
        {
            name: 'Staff', kind: 'Fin', light: HELD, star: [[83, 73]], glint: 0xffe0b8, shape: '64:81-85;65:80-86,95;66:79-89,94-96;67:78-95;68:78-93;69:77-92;70:76-93;71:74-81,85-94;72:9,72-80,86-95;73:8-25,34-80,86-95;74:9,72-80,86-95;75:74-81,85-94;76:76-93;77:77-92;78:78-93;79:78-95;80:79-89,94-96;81:80-86,95;82:81-84',
            colours: { 0xe56335: [0xffa939, 0xffe0b8], 0xffa939: [0xffa939, 0xffe0b8] }
        },
        {
            name: 'Rainbow Grill', kind: 'Mouth', light: SMALL, star: [[58, 38]], tiny: true, shape: '36:57;37:47,56-63;38:47-66;39:48-66;40:49-63;41:50,60,62',
            colours: {
                0xbf0000: [0xff2245, WHITE], 0xff2245: [0xff2245, WHITE], 0xebb70a: [0xfffc00, WHITE], 0xfffc00: [0xfffc00, WHITE], 0x4ab907: [0xa7ed00, WHITE],
                0xa7ed00: [0xa7ed00, WHITE], 0x008df0: [0x00b9ff, WHITE], 0x00b9ff: [0x00b9ff, WHITE], 0x331685: [0x6e10ab, WHITE], 0x6e10ab: [0x6e10ab, WHITE]
            }
        },
        {
            name: 'Gold Grill', kind: 'Mouth', light: SMALL, star: [[58, 38]], tiny: true, shape: '37:47,51,57-63,65,67;38:47-66;39:48-67;40:49-63',
            colours: { 0xff9000: [0xffa939, 0xffd800], 0xffa939: [0xffd800, WHITE], 0xffd800: [0xffd800, WHITE] }
        },
        {
            name: 'Ice Grill', kind: 'Mouth', light: SMALL, star: [[58, 38]], tiny: true, shape: '37:47,54,57-63;38:47-66;39:48-66;40:49-64',
            colours: { 0x1664c5: [0x008df0, 0x00b9ff], 0x008df0: [0x00b9ff, 0x00fff0], 0x00b9ff: [0x00fff0, WHITE], 0x00fff0: [0x00fff0, WHITE] }
        },
        {
            name: 'Crown of Neptune', kind: 'Hat', light: SMALL, star: [[47, 12]], shape: '2:40;3:39-41,44-48;4:40,42-45,49;5:36-41,45-46,50;6:35,37-38,40-42,50-51;7:34,36-37,41-43,51-52;8:33,36,41-43,51-52;9:33,41-43,51-52;10:33,42-44,47-48,51-52;11:33-34,39-40,42,45,47-48;12:33-34,39-40,42,45,47-48;13:33-34,39-40,42,45,47-48,50-52;14:33-34,39-40,43-45,47,49-52;15:34-37,40,42-49,51-52;16:34,37-43,45-51;17:37-50;18:36-37,39-49;19:37-47;20:38-43',
            colours: { 0xff9000: [0xffd800, WHITE], 0xffd800: [0xffd800, WHITE], 0x008df0: [0x00b9ff, WHITE], 0x00b9ff: [0x00b9ff, WHITE], 0x4ab907: [0x4ab907, WHITE] }
        },
        {
            name: 'Gold Laurel Wreath', kind: 'Hat', light: SMALL, star: [[60, 12]], shape: '10:60;11:59-61;12:57-62;13:45-46,56-62;14:44-46,49-50,55-62;15:43-50,56-61;16:39,42-50,57-60;17:38-49;18:37-48;19:33-34,36-43,45-46;20:33-42;21:33-40;22:33-39;23:34-38;24:34-36;25:34-35;26:34',
            colours: { 0xe56335: [0xffa939, 0xffe822], 0xffa939: [0xffe822, WHITE], 0xffe822: [0xffe822, WHITE] }
        },
        {
            /* four colours side by side in the eye */
            name: 'Ego Death', kind: 'Eyes', turn: [0x00c19a, 0x6df7b1, 0xebb70a, 0xff2245], star: [[44, 29]], tiny: true, glint: 0x6df7b1, shape: '29:41-44;30:42-44'
        },
        {
            /* a skin is everywhere on the body; `but`: a few clothes and hats have one of its colours: [trait, colour, left, top, right, bottom] */
            name: 'Gold', kind: 'Skin', light: BODY, star: [[67, 25], [70, 33], [50, 34], [29, 62]], glint: 0xfaf8f7,
            colours: { 0xff9000: [0xebb70a, 0xfffc00], 0xebb70a: [0xfffc00, 0xfaf8f7], 0xfffc00: [0xfffc00, 0xfaf8f7] },
            but: [['Sun Dress', 0xebb70a, 36, 48, 62, 87], ['Pimp Hat', 0xff9000, 0, 0, 99, 22], ['Winged Helmet', 0xff9000, 0, 0, 49, 27]]
        },
        {
            name: 'Ice', kind: 'Skin', light: BODY, star: [[67, 25], [70, 33], [50, 34], [29, 62]], glint: 0xfffffe,
            colours: { 0x387685: [0x4693a6, 0x6cb2c2], 0x4693a6: [0x6cb2c2, 0x6cb2c2], 0x6cb2c2: [0x6cb2c2, 0xfffffe] }
        }
    ];

    /* the star from its first to its last moment, each for 100 ms: how far its four arms reach */
    const STAR = [0, 1, 2, 1, 0], TINY = [0, 1, 1, 0];
    const HOLD = 2;                      /* steps for each of them */
    const TURN_EVERY = 4;                /* steps between two turns of Ego Death */

    /* rows "26:43-60,62;27:41" -> yes or no for each spot of the picture */
    function shape(rows) {
        const yes = new Uint8Array(N * N);
        rows.split(';').forEach(function (row) {
            const parts = row.split(':');
            parts[1].split(',').forEach(function (part) {
                const ends = part.split('-').map(Number);
                for (let x = ends[0]; x <= ends[ends.length - 1]; x++) yes[parts[0] * N + x] = 1;
            });
        });
        return yes;
    }
    TRAITS.forEach(function (t) { if (t.shape) t.where = shape(t.shape); });

    /* 0xRRGGBB as the browser wants it: 0xAABBGGRR, not see-through */
    function solid(c) { return (0xff000000 | (c & 255) << 16 | c & 0xff00 | c >> 16) >>> 0; }

    /* ---------- marks: the shiny spots in colours of their own ---------- */

    /* { art: a copy with marks, known: mark on a finished frame -> { one: which shine, colour, star } } */
    function mark(art, traits, shines) {
        const copy = art.slice(), used = new Set(art), known = new Map();
        const free = function (c) {      /* the nearest colour that nothing else has */
            for (let d = 1; ; d++) {
                const near = c ^ (d & 3 | (d & 12) << 6 | (d & 48) << 12);
                if (!used.has(near)) { used.add(near); return near; }
            }
        };
        shines.forEach(function (one) {
            const t = one.about, mine = new Map();
            const isMine = function (i) {
                const c = art[i], x = i % N, y = (i - x) / N;
                if (t.where) return !!t.where[i] && (t.turn ? t.turn.includes(c) : c in t.colours);
                return !!Walk.body[i] && c in t.colours
                    && !shines.some(function (other) { return other.about.where && other.about.where[i]; })
                    && !(t.but || []).some(function (b) { return (traits.Outfit === b[0] || traits.Hat === b[0]) && c === b[1] && x >= b[2] && y >= b[3] && x <= b[4] && y <= b[5]; });
            };
            for (let i = 0; i < N * N; i++) {
                const c = art[i];
                if (!isMine(i)) continue;
                if (!mine.has(c)) { mine.set(c, free(c)); known.set(solid(mine.get(c)), { one: one, colour: c, star: false }); }
                copy[i] = mine.get(c);
            }
            const spot = t.star.map(function (p) { return p[1] * N + p[0]; }).find(function (i) { return !t.colours || t.where ? true : isMine(i); });
            if (spot !== undefined) {
                copy[spot] = free(art[spot]);
                known.set(solid(copy[spot]), { one: one, colour: art[spot], star: true });
            }
        });
        return { art: copy, known: known };
    }

    /* Finds the marks on every frame that looks right: each shine gets, for each frame, its spots and the place of its star.
       Then every frame gets its real colours back. */
    function collect(set, marks) {
        const see = function (frame) { return new Uint32Array(frame.buffer, frame.byteOffset, set.w * set.h); };
        const real = new Map();
        marks.known.forEach(function (m, c) { real.set(c, solid(m.colour)); });
        ['idle', 'walk'].forEach(function (move) {
            set[move].right.forEach(function (frame, n) {
                see(frame).forEach(function (c, i) {
                    const m = c && marks.known.get(c), x = i % set.w;
                    if (!m) return;
                    const found = m.one.frames[move][n] = m.one.frames[move][n] || { spots: [], star: null };
                    found.spots.push({ x: x, y: (i - x) / set.w, colour: m.colour });
                    if (m.star) found.star = [x, (i - x) / set.w];
                });
            });
        });
        ['idle', 'walk'].forEach(function (move) {
            [set[move].right, set[move].left].forEach(function (frames) {
                frames.forEach(function (frame) {
                    const all = see(frame);
                    for (let i = 0; i < all.length; i++) if (all[i] && real.has(all[i])) all[i] = real.get(all[i]);
                });
            });
        });
    }

    /* ---------- a layer whose pictures depend on the frame ----------
       draw(spots and star of a frame, step since the start) gives what to put there: [[x, y, colour], ...] */
    function layer(set, one, name, night, draw, calm) {
        const pictures = [], boxes = [], poses = {};
        const picture = function (list) {
            const inside = list.filter(function (p) { return p[0] >= 0 && p[1] >= 0 && p[0] < set.w && p[1] < set.h; });
            if (!inside.length) return -1;
            const xs = inside.map(function (p) { return p[0]; }), ys = inside.map(function (p) { return p[1]; });
            const x = Math.min.apply(null, xs), y = Math.min.apply(null, ys), w = Math.max.apply(null, xs) - x + 1, h = Math.max.apply(null, ys) - y + 1;
            const bytes = new Uint8ClampedArray(w * h * 4), to = new Uint32Array(bytes.buffer);
            inside.forEach(function (p) { to[(p[1] - y) * w + p[0] - x] = solid(p[2]); });
            boxes.push([x, y, w, h]);
            return pictures.push(bytes) - 1;
        };
        const film = function (found, does) {
            const list = new Array(STEPS).fill(-1);
            let before = [], last = -1;
            const same = function (a, b) { return a.length === b.length && a.every(function (p, i) { return p[0] === b[i][0] && p[1] === b[i][1] && p[2] === b[i][2]; }); };
            for (let s = 0; s < LONG && found && does; s++) {
                const spots = does(found, s);
                if (!same(spots, before)) { before = spots; last = picture(spots); }      /* the same picture again needs no room */
                list[one.start + s] = last;
            }
            return list;
        };
        ['idle', 'walk'].forEach(function (move) {
            poses[move] = set[move].right.map(function (frame, n) {
                const found = one.frames[move][n];
                return { show: film(found, draw), calm: film(found, calm) };
            });
        });
        return { name: name, of: one.about.name, night: night, pictures: pictures, boxes: boxes, poses: poses };
    }

    function star(place, reach, colour) {
        const list = [[place[0], place[1], colour]];
        for (let d = 1; d <= reach; d++) list.push([place[0] - d, place[1], colour], [place[0] + d, place[1], colour], [place[0], place[1] - d, colour], [place[0], place[1] + d, colour]);
        return list;
    }

    function layersOf(set, one) {
        const t = one.about, way = t.light, looks = t.tiny ? TINY : STAR, glint = t.glint || WHITE;
        let from = Infinity, to = -Infinity, met = 0;
        const along = function (p) { return Math.floor(p.x * way.across + p.y * way.down); };
        const each = function (does) { ['idle', 'walk'].forEach(function (move) { one.frames[move].forEach(does); }); };
        if (way) each(function (f) { f.spots.forEach(function (p) { from = Math.min(from, along(p)); to = Math.max(to, along(p)); }); });
        const wide = way ? 2 * way.soft + way.core : 0;
        const front = function (s) { return from + (s + 1) * (to - from + wide) / (RUN + 1); };      /* the first line of the light */

        const band = function (found, s) {
            const list = [];
            found.spots.forEach(function (p) {
                const back = front(s) - along(p), now = t.colours[p.colour];
                if (s >= RUN || !now || back < 0 || back >= wide) return;
                const c = now[back >= way.soft && back < way.soft + way.core ? 1 : 0];
                if (c !== p.colour) list.push([p.x, p.y, c]);
            });
            return list;
        };
        const turn = function (found, s) {
            const by = Math.floor(s / TURN_EVERY) + 1, many = t.turn.length;
            return by >= many ? [] : found.spots.map(function (p) { return [p.x, p.y, t.turn[(t.turn.indexOf(p.colour) + by) % many]]; });
        };

        /* the star starts when the light is on its spot, and is gone when the shine is over */
        const still = one.frames.idle.find(function (f) { return f && f.star; });
        while (way && still && met < LONG && front(met) - along({ x: still.star[0], y: still.star[1] }) < way.soft) met++;
        met = Math.min(way ? met : LONG, LONG - looks.length * HOLD);
        return [
            layer(set, one, 'shine', 'dark', t.turn ? turn : band, null),
            layer(set, one, 'star', 'seen', function (found, s) {
                const k = Math.floor((s - met) / HOLD);
                return found.star && s >= met && k < looks.length ? star(found.star, looks[k], glint) : [];
            }, function (found) { return found.star ? star(found.star, 1, glint) : []; })
        ];
    }

    /* ---------- one whale ---------- */

    function whole(art, traits) {
        const fx = Effects.of(art, traits);
        const shines = TRAITS.filter(function (t) { return traits[t.kind] === t.name; }).map(function (t, k) {
            return { about: t, start: STARTS[k], frames: { idle: [], walk: [] } };
        });
        if (!shines.length) return { set: Walk.frames(fx.art, fx.traits), layers: fx.layers };
        const marks = mark(fx.art, traits, shines), set = Walk.frames(marks.art, fx.traits);
        collect(set, marks);
        const layers = [];
        shines.forEach(function (one) { layers.push.apply(layers, layersOf(set, one)); });
        return { set: set, layers: layers.concat(fx.layers) };      /* under smoke, fire and beams */
    }

    return { whole: whole };
});
