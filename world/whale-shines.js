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

       of(art, traits)         the shines of a whale, for whale-whole.js, which
                               puts everything that moves on a whale together

   A whale with more than one shine shows them one after the other, and
   never while a laser shoots. With less motion there is only the star,
   small and still. At night only the star shows.

   How a shine knows where the gold is when an arm bends: whale-marks.js
   finds the shiny spots on every frame. Only positions are written down
   here, no pictures. tools/test-world-shines.js checks all of it.

   Works in the browser (window.WhaleShines) and in Node.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./whale-walk.js'), require('./whale-marks.js'));
    else root.WhaleShines = factory(root.WhaleWalk, root.WhaleMarks);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Walk, Marks) {
    'use strict';

    const N = 100;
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

    TRAITS.forEach(function (t) { if (t.shape) t.where = Marks.shape(t.shape); });

    /* Which spots of the picture are shiny: 'gold', or 'star' for the one where the star glints */
    function picker(art, traits, t, all) {
        const isMine = function (i) {
            const c = art[i], x = i % N, y = (i - x) / N;
            if (t.where) return !!t.where[i] && (t.turn ? t.turn.includes(c) : c in t.colours);
            return !!Walk.body[i] && c in t.colours
                && !all.some(function (other) { return other.where && other.where[i]; })
                && !(t.but || []).some(function (b) { return (traits.Outfit === b[0] || traits.Hat === b[0]) && c === b[1] && x >= b[2] && y >= b[3] && x <= b[4] && y <= b[5]; });
        };
        const spot = t.star.map(function (p) { return p[1] * N + p[0]; }).find(function (i) { return t.where ? true : isMine(i); });
        return function (i) { return i === spot ? 'star' : isMine(i) ? 'gold' : undefined; };
    }

    function star(place, reach, colour) {
        const list = [[place[0], place[1], colour]];
        for (let d = 1; d <= reach; d++) list.push([place[0] - d, place[1], colour], [place[0] + d, place[1], colour], [place[0], place[1] - d, colour], [place[0], place[1] + d, colour]);
        return list;
    }

    function layersOf(set, one, t) {
        const way = t.light, looks = t.tiny ? TINY : STAR, glint = t.glint || WHITE;
        let from = Infinity, to = -Infinity, met = 0;
        const along = function (p) { return Math.floor(p.x * way.across + p.y * way.down); };
        const starOf = function (spots) { return spots.find(function (p) { return p.group === 'star'; }); };
        if (way) ['idle', 'walk'].forEach(function (move) { one.frames[move].forEach(function (spots) { spots.forEach(function (p) { from = Math.min(from, along(p)); to = Math.max(to, along(p)); }); }); });
        const wide = way ? 2 * way.soft + way.core : 0;
        const front = function (s) { return from + (s + 1) * (to - from + wide) / (RUN + 1); };      /* the first line of the light */

        const band = function (spots, s) {
            const list = [];
            spots.forEach(function (p) {
                const back = front(s) - along(p), now = t.colours[p.colour];
                if (s >= RUN || !now || back < 0 || back >= wide) return;
                const c = now[back >= way.soft && back < way.soft + way.core ? 1 : 0];
                if (c !== p.colour) list.push([p.x, p.y, c]);
            });
            return list;
        };
        const turn = function (spots, s) {
            const by = Math.floor(s / TURN_EVERY) + 1, many = t.turn.length;
            return by >= many ? [] : spots.map(function (p) { return [p.x, p.y, t.turn[(t.turn.indexOf(p.colour) + by) % many]]; });
        };

        /* the star starts when the light is on its spot, and is gone when the shine is over */
        const still = one.frames.idle.map(starOf).find(Boolean);
        while (way && still && met < LONG && front(met) - along(still) < way.soft) met++;
        met = Math.min(way ? met : LONG, LONG - looks.length * HOLD);
        return [
            Marks.layer(set, one, { name: 'shine', night: 'dark', start: one.start, long: LONG, draw: t.turn ? turn : band }),
            Marks.layer(set, one, {
                name: 'star', night: 'seen', start: one.start, long: LONG,
                draw: function (spots, s) {
                    const k = Math.floor((s - met) / HOLD), at = starOf(spots);
                    return at && s >= met && k < looks.length ? star([at.x, at.y], looks[k], glint) : [];
                },
                calm: function (spots) { const at = starOf(spots); return at ? star([at.x, at.y], 1, glint) : []; }
            })
        ];
    }

    /* ---------- one whale ----------
       [{ name, pick, start: the step at which it begins, long, layers(set) }] for whale-whole.js */

    function of(art, traits) {
        const mine = TRAITS.filter(function (t) { return traits[t.kind] === t.name; });
        return mine.map(function (t, k) {
            const one = { name: t.name, start: STARTS[k], long: LONG, pick: picker(art, traits, t, mine) };
            one.layers = function (set) { return layersOf(set, one, t); };
            return one;
        });
    }

    return { of: of };
});
