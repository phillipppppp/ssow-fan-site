/* ============================================================
   Whale World — fourteen more traits that move by themselves.

     Spinner          the propeller spins for a moment, then rests
     Fish Bowl        the goldfish swims round, bubbles rise
     Lightning        a flash of light runs slowly from head to feet
     Trippy           the colours flow like water
     Mega Bot         the lights on head and chest take turns
     Cyborg           the red eye glows brighter and dimmer
     Third Eye        blinks, and its lashes glow
     Sad              a slow tear
     Bunny Ears       an ear twitches
     Winged Helmet    the wing flaps twice
     Jesters Hat      the bells swing
     King of the Sea  the long cape waves
     Astronaut        the lights on the suit blink
     Fish             the fish in the mouth wriggles

   Headphones and Sleepy eyes stay still: the owner wants them as they are.

   Like the first eight (whale-effects.js) all of them follow one clock
   and fit in 3.6 seconds, and the official picture is one moment of
   every loop. The small ones rest most of the time. Ears, wings, blinks
   and tears come half as often: the owner wants them calm, so their loop
   takes 7.2 seconds.

   Two ways:
   - Things that stick out of the head are taken off the picture and
     come back as a small picture that can move. Behind them there is
     only air, so nothing has to be made up.
   - Light and colour on the body change in place; whale-marks.js knows
     where those spots are on every step.

   Only positions and the colours of the traits are written down here,
   no pictures. tools/test-world-moves.js checks all of it.

   Works in the browser (window.WhaleMoves) and in Node.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./whale-walk.js'), require('./whale-effects.js'), require('./whale-marks.js'));
    else root.WhaleMoves = factory(root.WhaleWalk, root.WhaleEffects, root.WhaleMarks);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Walk, Effects, Marks) {
    'use strict';

    const N = 100, STEP = Effects.STEP, STEPS = Marks.STEPS, TURN = 2 * Math.PI;
    const RARE = 2 * Effects.LOOP;       /* the loop of ears, wings, blinks and tears */

    /* the value that belongs to a step of the loop: `list` starts at step `from`, each value stays for `hold` steps; 0 outside */
    function at(list, from, hold, step) {
        const k = Math.floor((step - from) / hold);
        return step >= from && k < list.length ? list[k] : 0;
    }

    /* ---------- parts that come off ----------
       Takes the spots of a shape off the picture, if they have one of these colours. Gives [[x, y, colour], ...]. */
    function takeOff(art, where, colours) {
        const list = [], air = Walk.backgroundOf(art);
        for (let i = 0; i < N * N; i++) if (where[i] && colours.includes(art[i])) list.push([i % N, Math.floor(i / N), art[i]]);
        list.forEach(function (p) { art[p[1] * N + p[0]] = air; });
        return list;
    }

    /* the layer of such a part: to(x, y, step) says where a spot is at a step */
    function part(name, spots, box, to, loop) {
        const paint = function (put, step) { spots.forEach(function (p) { const q = to(p[0], p[1], step); put(q[0], q[1], p[2]); }); };
        return Effects.layer({
            name: name, of: name, night: 'dark', part: true, head: true, box: box, every: STEP, loop: loop,
            draw: function (put, ms) { paint(put, ms / STEP); }, calm: function (put) { spots.forEach(function (p) { put(p[0], p[1], p[2]); }); }
        });
    }

    const HEADS = {};

    /* ---------- Spinner ---------- */
    const BLADE = Marks.shape('7:45-47;8:43-47;9:42-46;10:41-45;11:40-43;12:39-42;13:37-41;14:37-39;15:35-36,38;16:34-38;17:32-35;18:31-34;19:30-33;20:29-32;21:28-31;22:28-30');
    const EDGE = 0x1664c5, MIDDLE = 0x008df0, TIP = 0x00b9ff;
    const HUB = [37.5, 14.5], REACH = [8.7, -6.8], SIDE = [1.5, 2];      /* seen from the side a turning propeller is a flat ring: this far along it, and this far across */
    const SPIN = [19, 55];               /* from step 19 to step 55, two full turns */
    HEADS['Spinner'] = function (art) {
        const blade = takeOff(art, BLADE, [EDGE, MIDDLE, TIP]);
        const rest = function (put) { blade.forEach(function (p) { put(p[0], p[1], p[2]); }); };
        return {
            layers: [Effects.layer({
                name: 'Spinner', of: 'Spinner', night: 'dark', part: true, head: true, box: [26, 4, 49, 25], every: STEP, calm: rest,
                draw: function (put, ms) {
                    const t = (ms / STEP - SPIN[0]) / (SPIN[1] - SPIN[0]);
                    if (t <= 0 || t >= 1) { rest(put); return; }
                    const turn = 2 * TURN * (t - 0.25 * Math.sin(TURN * t) / TURN);      /* a little slower at the start and at the end */
                    const ex = Math.cos(turn) * REACH[0] + Math.sin(turn) * SIDE[0], ey = Math.cos(turn) * REACH[1] + Math.sin(turn) * SIDE[1], long = ex * ex + ey * ey;
                    for (let y = 4; y <= 25; y++) for (let x = 26; x <= 49; x++) {
                        const dx = x - HUB[0], dy = y - HUB[1], along = Math.max(-1, Math.min(1, (dx * ex + dy * ey) / long)), off = Math.hypot(dx - along * ex, dy - along * ey);
                        if (off < 1.55) put(x, y, off > 0.8 ? EDGE : Math.abs(along) > 0.7 ? TIP : MIDDLE);
                    }
                }
            })],
            strong: [{ name: 'Spinner', from: SPIN[0], to: SPIN[1] }]
        };
    };

    /* ---------- Bunny Ears: the ears bend from row 13 up, back one goes first ---------- */
    const EAR = [1, 2, 3, 4, 4, 3, 2, 1, 0, 0, 1, 2, 3, 2, 1];
    HEADS['Bunny Ears'] = function (art) {
        const ears = takeOff(art, Marks.shape('0:38-41;1:37-42,54-57;2:36-43,52-58;3:35-43,51-59;4:35-43,50-59;5:34-42,49-59;6:34-42,48-58;7:33-41,48-57;8:33-41,47-56;9:33-40,47-55;10:33-40,46-54;11:33-39,46-53;12:33-39,45-52'), [0x585651, 0xfcfcfc, 0xff70df, 0xd95fbe, 0xececec]);
        return { layers: [part('Bunny Ears', ears, [28, 0, 60, 12], function (x, y, step) {
            const bend = x < 44 ? at(EAR, 10, 1, step) : at(EAR, 44, 1, step);
            return [x - Math.round(bend * (13 - y) / 13), y];
        }, RARE)] };
    };

    /* ---------- Winged Helmet: the feathers lift, most at their tips ---------- */
    const FLAP = [1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1];
    HEADS['Winged Helmet'] = function (art) {
        const wing = takeOff(art, Marks.shape('17:30-32;18:29-32;19:28-32;20:27-32;21:26-32;22:27-32;23:26-32;24:25-32;25:24-32;26:24-32;27:26-32;28:25-32;29:24-28,30-31;30:24-26'), [0x959696, 0xc3cbdb, 0xfcfcfc]);
        return { layers: [part('Winged Helmet', wing, [22, 10, 32, 31], function (x, y, step) { return [x, y - Math.round(at(FLAP, 30, 2, step) * (33 - x) / 8)]; }, RARE)] };
    };

    /* ---------- Jesters Hat: the bells swing out ---------- */
    const SWING = [1, 2, 2, 1, 0, -1, -2, -1, 0, 1, 1, 0, -1, 0];
    HEADS['Jesters Hat'] = function (art) {
        const bells = takeOff(art, Marks.shape('9:50-51;10:50-51;20:27-29;21:27-28;22:28;23:28-29;24:28-29'), [0x40602b, 0x4ab907, 0x5b8b38, 0xffd800, 0xfcfcfc]);
        return { layers: [part('Jesters Hat', bells, [24, 8, 54, 25], function (x, y, step) {
            const s = at(SWING, 48, 1.5, step);
            return [x + (x > 40 ? Math.sign(s) : y > 22 ? s : Math.round(s / 2 - 0.1)), y];
        })] };
    };

    /* ---------- Fish in the mouth: the tail swings, most at its end ---------- */
    const WRIGGLE = [1, 2, 1, 0, -1, -2, -1, 0, 1, 2, 1, 0, -1, 0];
    HEADS['Fish'] = function (art) {
        const tail = takeOff(art, Marks.shape('41:65-69;42:67-70;43:67-71;44:67-68,70-71;45:67-68,71;46:68'), [0x6440d8, 0x96a2d4, 0xfcfcfc]);
        return { layers: [part('Fish', tail, [62, 41, 74, 46], function (x, y, step) { return [x + Math.round(at(WRIGGLE, 6, 2, step) * (y - 41) / 4), y]; })] };
    };

    /* ---------- Fish Bowl: a round trip to the back of the bowl, and bubbles ----------
       Under the goldfish: the edge of the head, the head and the glass behind it, in the colours they have right above it. */
    const FISH = 0xc09e53, FISH_EYE = 0x696e78, BUBBLE = 0xc3cbdb, BUBBLE_LIGHT = 0xfcfcfc, GLASS = 0x424556;
    const TRIP = [12, 66];               /* the steps in which it swims */
    HEADS['Fish Bowl'] = function (art, traits) {
        const fish = takeOff(art, Marks.shape('34:37-40;35:36-40;36:33-40;37:34-39;38:35-36;39:35-36'), [FISH, FISH_EYE]);
        fish.forEach(function (p) {
            const x = p[0], y = p[1], side = y < 38 ? 34 : 35;
            const like = traits.Skin === 'Trippy' && x > side ? (67 - y) * N + x : x < side ? 37 * N + 33 : x === side ? 35 * N + 34 : 33 * N + 37;
            art[y * N + x] = art[like];
        });
        const edge = Array.from({ length: N }, function (_, y) { return art.slice(y * N, y * N + N).indexOf(GLASS); });      /* the glass on the left, row by row */
        const within = function (put) { return function (x, y, c) { if (x > edge[y] && art[y * N + x] !== GLASS) put(x, y, c); }; };
        const place = function (step) {
            const t = (step - TRIP[0]) / (TRIP[1] - TRIP[0]);
            if (t <= 0 || t >= 1) return [0, 0, false];
            return [Math.round(-2.5 + 2.5 * Math.cos(TURN * t)), Math.round(Math.sin(TURN * t) > 0 ? -5 * Math.sin(TURN * t) : -Math.sin(TURN * t)), t < 0.5];
        };
        return {
            layers: [Effects.layer({
                name: 'Fish Bowl', of: 'Fish Bowl', night: 'dark', head: true, box: [26, 24, 42, 41], every: 3 * STEP,
                draw: function (put, ms) {
                    const step = ms / STEP, p = place(step), wag = p[0] && Math.floor(step / 3) % 2;
                    fish.forEach(function (f) {
                        const y = f[0] === 33 && wag ? f[1] + 1 : f[1];
                        within(put)((p[2] ? 73 - f[0] : f[0]) + p[0], y + p[1], f[2]);
                    });
                },
                calm: function (put) { fish.forEach(function (f) { put(f[0], f[1], f[2]); }); }
            }), Effects.layer({
                name: 'Bubbles', of: 'Fish Bowl', night: 'dark', head: true, box: [28, 8, 40, 34], every: 2 * STEP,
                draw: function (paint, ms) {
                    const put = within(paint);
                    [[16, 31], [24, 29], [30, 33]].forEach(function (b, k) {
                        const age = (ms / STEP - b[0]) / 34;
                        if (age < 0 || age >= 1) return;
                        const x = b[1] + Math.round(Math.sin(age * 9 + k)) + Math.round(age * 3), y = Math.round(32 - age * 22);
                        if (k === 1) { put(x, y, BUBBLE_LIGHT); return; }
                        put(x, y, BUBBLE_LIGHT); put(x + 1, y, BUBBLE); put(x, y + 1, BUBBLE); put(x + 1, y + 1, BUBBLE);
                    });
                }
            })]
        };
    };

    /* ---------- Sad: a drop fills up below the eye, runs down the cheek and is gone ---------- */
    HEADS['Sad'] = function (art) {
        const LINE = [[45, 30], [46, 31], [46, 32], [46, 33]].filter(function (p) { return [0x00b9ff, 0x008df0].includes(art[p[1] * N + p[0]]); });
        return { layers: [Effects.layer({
            name: 'Sad', of: 'Sad', night: 'dark', head: true, box: [44, 29, 48, 43], every: 2 * STEP, loop: RARE,
            draw: function (put, ms) {
                const s = ms / STEP / 2 - 9;                  /* 100 ms each */
                if (s < 0 || s >= 18 || !LINE.length) return;
                if (s < 8) { const p = LINE[Math.min(LINE.length - 1, Math.floor(s / 2))]; put(p[0], p[1], 0xfcfcfc); return; }
                const y = s < 11 ? 34 : 34 + Math.min(6, s - 10);
                put(46, y - 1, 0x00b9ff); put(45, y, 0x00b9ff); put(46, y, 0xfcfcfc); put(47, y, 0x008df0); put(45, y + 1, 0x008df0); put(46, y + 1, 0x00b9ff); put(47, y + 1, 0x008df0);
            }
        })] };
    };

    /* ---------- Cyborg: brighter from the middle outwards, then dimmer, slowly ---------- */
    const RED = 0xff2245, PINK = 0xff8f8f, WHITE = 0xfcfcfc, DARK_RED = 0xbf0000;
    const PULSE = [0, 0, 1, 1, 0, 0, -1, -1, 0, 0, 1, 1];      /* 300 ms each */
    HEADS['Cyborg'] = function (art) {
        const eye = [];
        for (let y = 26; y <= 32; y++) for (let x = 40; x <= 47; x++) if ([RED, PINK, WHITE].includes(art[y * N + x])) eye.push([x, y, art[y * N + x]]);
        const glow = function (put, k) {
            eye.forEach(function (p) {
                const middle = Math.abs(p[0] - 44) + Math.abs(p[1] - 29) <= 2;
                put(p[0], p[1], !k ? p[2] : k > 0 ? (p[2] === RED ? (middle ? PINK : RED) : WHITE) : p[2] === WHITE ? PINK : p[2] === PINK ? RED : middle ? RED : DARK_RED);
            });
        };
        return { layers: [Effects.layer({
            name: 'Cyborg', of: 'Cyborg', head: true, box: [40, 26, 47, 32], every: 6 * STEP, calmEvery: 1800,
            draw: function (put, ms) { glow(put, PULSE[ms / 300]); }, calm: function (put, ms) { glow(put, ms ? 1 : 0); }
        })] };
    };

    /* ---------- Third Eye ---------- */
    const LASH = 0xffa939, RIM = 0xffd800, PALE = 0xd8ed9c, GREEN = 0x4ab907;
    HEADS['Third Eye'] = function (art) {
        const is = function (x, y, c) { return art[y * N + x] === c; };
        const open = is(66, 21, GREEN) && is(66, 20, PALE);        /* not when glass or a hat lies over it */
        const paint = function (put, list) { list.forEach(function (p) { put(p[0], p[1], p[2]); }); };
        const HALF = [[65, 20, RIM], [66, 20, RIM], [67, 20, RIM]];
        const SHUT = [[64, 20, PALE], [65, 20, PALE], [66, 20, PALE], [67, 20, PALE], [64, 21, LASH], [65, 21, LASH], [66, 21, LASH], [67, 21, LASH]];
        const LASHES = [[62, 20], [69, 20], [62, 22], [69, 22]].filter(function (p) { return is(p[0], p[1], LASH); });
        const OUT = [[61, 19], [70, 19], [61, 23], [70, 23]];
        return { layers: !open ? [] : [Effects.layer({
            name: 'blink', of: 'Third Eye', night: 'dark', head: true, box: [61, 19, 70, 23], every: STEP, loop: RARE,
            draw: function (put, ms) { const k = at([1, 2, 2, 2, 1, 0, 0, 0, 1, 2, 2, 1], 56, 1, ms / STEP); if (k) paint(put, k === 1 ? HALF : SHUT); }
        }), Effects.layer({
            name: 'glow', of: 'Third Eye', night: 'seen', head: true, box: [61, 19, 70, 23], every: 2 * STEP,
            draw: function (put, ms) {
                const k = at([1, 1, 2, 2, 2, 1, 1], 26, 2, ms / STEP);
                if (k) LASHES.forEach(function (p) { put(p[0], p[1], k === 1 ? RIM : PALE); });
                if (k > 1) OUT.forEach(function (p) { put(p[0], p[1], RIM); });
            }
        })] };
    };

    /* ---------- light and colour on the body ----------
       Each gives { pick: which spots, films(room): its layers for whale-marks.js }.
       room: { start, long }, the steps in which something strong may happen */

    const BODIES = {};
    const ALL = { start: 0, long: STEPS };

    /* lamps that go out one after the other. groups: name -> shape; lit: the colours of a lamp that is on;
       off: name -> [the steps in which it is off]; out: what its colours turn into */
    function lamps(art, about) {
        const shapes = Object.keys(about.groups).map(function (g) { return [g, Marks.shape(about.groups[g])]; });
        if (about.glass) Object.keys(about.out).map(Number).forEach(function (c) {
            art.forEach(function (seen) { if (!(seen in about.out) && near(seen, underGlass(c))) about.out[seen] = underGlass(about.out[c]); });
        });
        const isOff = function (group, step) { return (about.off[group] || []).some(function (o) { return step >= o[0] && step < o[1]; }); };
        const show = function (on, off) {
            return function (spots, step) {
                const list = [];
                spots.forEach(function (p) { if (off(p.group, step) !== on) list.push([p.x, p.y, on ? p.colour : about.out[p.colour]]); });
                return list;
            };
        };
        const slow = function (group, step) { return step >= STEPS / 2 && group === about.calm; };
        return {
            pick: function (i) { if (!(art[i] in about.out)) return undefined; const g = shapes.find(function (s) { return s[1][i]; }); return g && g[0]; },
            films: function () {
                return [Object.assign({ name: 'lamps out', night: 'dark', every: 2, draw: show(false, isOff), calm: show(false, slow) }, ALL),
                    Object.assign({ name: 'lamps', night: 'seen', every: 2, draw: show(true, isOff), calm: show(true, slow) }, ALL)];
            }
        };
    }

    /* under a fish bowl every colour is mixed with that of the glass */
    const BOWL = { colour: [195, 203, 218], strength: 0.52 };
    function parted(c) { return [c >> 16, c >> 8 & 255, c & 255]; }
    function underGlass(c) { return parted(c).reduce(function (sum, v, k) { return sum * 256 + Math.round(BOWL.strength * BOWL.colour[k] + (1 - BOWL.strength) * v); }, 0); }
    function near(a, b) { const other = parted(b); return parted(a).every(function (v, k) { return Math.abs(v - other[k]) < 2; }); }

    BODIES['Mega Bot'] = function (art, traits) {
        return lamps(art, {
            glass: traits.Hat === 'Fish Bowl',
            groups: { top: '14:51-54;15:50-55;16:51-54', head: '31:35-36;32:34-36;33:34-36;34:35-36', a: '43:52-54;44:51-53;45:51-53', b: '43:55-57;44:55-57;45:55-57', c: '47:52-53;48:52-53;49:52-53', d: '47:55-56;48:55-56;49:55-56', heart: '55:54;56:53-55;57:52-56;58:53-55;59:54', dots: '51:50,59' },
            off: { top: [[8, 16], [44, 52]], head: [[18, 26], [54, 62]], a: [[28, 34], [48, 54]], b: [[34, 40], [54, 60]], c: [[40, 46], [60, 66]], d: [[46, 52]], heart: [[22, 32], [62, 70]], dots: [[12, 20], [36, 44]] },
            out: { 0xff2245: 0xbf0000, 0xff8f8f: 0xff2245, 0xbf0000: 0xbf0000, 0x6df7b1: 0x00c19a, 0x00c19a: 0x237396, 0xffe822: 0x2c90bc }, calm: 'heart'
        });
    };
    BODIES['Astronaut'] = function (art) {
        const GREY = 0xc3cbdb;
        return lamps(art, {
            groups: { bar1: '55:54', bar2: '55:55', bar3: '55:56', bar4: '55:57', bar5: '55:58', left: '64:48-49', right: '64:51', blue: '64:54-56' },
            off: { bar1: [[6, 10]], bar2: [[6, 16]], bar3: [[6, 22]], bar4: [[6, 28]], bar5: [[6, 34]], left: [[12, 20], [40, 48]], right: [[20, 28], [48, 56]], blue: [[30, 40], [58, 68]] },
            out: { 0xa7ed00: GREY, 0xff9000: GREY, 0x7bd5f3: GREY }, calm: 'blue'
        });
    };

    /* the light runs over the bolts and makes them wide; right behind it they are weak for a moment */
    const BOLTS = Marks.shape('20:44-45;21:42-43;22:42;26:38;27:37-38;28:36;29:36;30:38;31:37-38;32:38;33:39,41;34:39-40,45;35:39,44;36:42,46;37:41;38:41;39:41;40:42-43;41:44-45;42:46,56-57;43:49,55-56,58-60;44:47-49,54-57;45:46,49-50,53-55;46:45,50-54;47:44,47,52-55;48:44,46,53-61;49:43-46,50-51,55-58,62;50:37,42-49,57-60,63;51:38-39,41-42,44-45,63;52:33-41,45-46,64;53:32-42,62,66;54:29,31-34,63,66;55:29-32,64,66;56:29,65-66;57:29,66;58:28-29,66-67;59:28,49,66-67;60:28,50,66-67;61:27,50,66-68;62:27,31,51-52,65,67-68;63:27,31,51,65,67-68;64:27,31,49-50,67-68;65:28,31-32,48,67-68;66:28,31,42,47,68;67:28-30,42,47,68;68:29-30,42,46,69;69:28,30,42,46,69-70;70:28,31,42,45,47,70;71:29,41-43,46,70-71;72:39,41-43,45,71;73:40-44;74:41-43;75:43-44;76:43-45,54;77:44-45,54;78:44,46,52-53;79:46-47,52,56;80:47-50,52,56;81:51-52,55;82:52-53,55;83:53-54;84:53;85:53;86:53;88:38,47;89:38;90:38,54;91:38,55;92:38,55,57;93:38,56-57;94:39,56;95:40,56;96:40,56;97:39,55;98:39,54-56;99:65');
    const YELLOW = 0xf4ea4b, SHADE = 0xe8bd4c, DEEP = 0xdaa61c;
    BODIES['Lightning'] = function (art) {
        const skin = function (i) { return art[i] === YELLOW || art[i] === SHADE || art[i] === DEEP; };
        const NEXT = [-1, 1, -N, N], ROUND = NEXT.concat([-N - 1, -N + 1, N - 1, N + 1]);
        const bolt = function (i) { return !!BOLTS[i] && art[i] === WHITE && ROUND.some(function (d) { return skin(i + d); }); };
        const WIDE = 9, WEAK = 8;
        return {
            strong: true, most: 40,
            pick: function (i) { return !Walk.body[i] ? undefined : bolt(i) ? 'bolt' : skin(i) && art[i] !== DEEP && NEXT.some(function (d) { return bolt(i + d); }) ? 'near' : undefined; },
            films: function (room) {
                const front = function (step) { return 14 + (step + 1) * (90 + WIDE + WEAK) / (room.long + 1); };
                return [Object.assign({
                    name: 'weak', night: 'dark',
                    draw: function (spots, step) {
                        const list = [];
                        spots.forEach(function (p) { const back = front(step) - (p.y - 4); if (p.group === 'bolt' && back >= WIDE && back < WIDE + WEAK) list.push([p.x, p.y, YELLOW]); });
                        return list;
                    }
                }, room), Object.assign({
                    name: 'light', night: 'seen',
                    draw: function (spots, step) {
                        const list = [];
                        spots.forEach(function (p) {
                            const back = front(step) - (p.y - 4);
                            if (back < 0 || back >= WIDE) return;
                            const strong = back >= 2 && back < WIDE - 2;
                            list.push([p.x, p.y, p.group === 'bolt' ? WHITE : p.colour === YELLOW ? (strong ? WHITE : YELLOW) : strong ? YELLOW : SHADE]);
                        });
                        return list;
                    }
                }, room)];
            }
        };
    };

    /* Every spot shows the colour of a spot close by, and which one that is goes up and down in slow waves.
       The waves grow from nothing and fade to nothing, so the official picture is there for a moment. */
    const TRIPPY = '281268 7a044f 5d7fe6 a31b2f 9b3367 563cc3 832a4a 135db2 46752d 558c36 db203e 6e1223 001e1f 4e1d3a 093564 40ad06 206304 084936 375b28 ced358 4e8032 7f3259 516bb7 2b226d 00420f 1f3b19 af243a 1c3416 6ac7db 5ba0af 467333 cc8472 d88b78 2b501e c17d6b 3f1548 560d86 687932 005110 35727b 6c4f43 00791b 006302 007242 001213 2f4981 852c58 00223a 63131f 60a7be 001311 5d121e 004945 86055b'
        .split(' ').map(function (c) { return parseInt(c, 16); });
    const FLOW = 3;                      /* a new picture every 150 ms */
    const FAR = { aside: 1.7, down: 1.4 };      /* how far the waves reach; not the same, so that they do not all come and go at one moment */
    BODIES['Trippy'] = function (art) {
        const inside = function (i) { return !!Walk.body[i] && TRIPPY.includes(art[i]); };
        return {
            strong: true, most: STEPS,
            /* the outline stays where it is */
            pick: function (i) { return !inside(i) ? undefined : [-1, 1, -N, N].every(function (d) { return Walk.body[i + d]; }) ? 'flow' : 'edge'; },
            films: function (room) {
                const draw = function (spots, step, set) {
                    const t = step / room.long, much = (1 - Math.cos(TURN * t)) / 2, list = [];
                    if (!step) return list;
                    const where = coloursOf(spots, set), aside = [], down = [];
                    for (let y = 0; y < set.h; y++) aside.push(Math.round(FAR.aside * much * Math.sin(TURN * (y / 26 + t))));
                    for (let x = 0; x < set.w; x++) down.push(Math.round(FAR.down * much * Math.sin(TURN * (x / 22 - t))));
                    spots.forEach(function (p) {
                        if (p.group !== 'flow') return;
                        const c = where[(p.y + down[p.x]) * set.w + p.x + aside[p.y]] - 1;      /* -1: nothing that flows */
                        if (c >= 0 && c !== p.colour) list.push([p.x, p.y, c]);
                    });
                    return list;
                };
                return [Object.assign({ name: 'flow', night: 'dark', every: FLOW, draw: draw }, room)];
            }
        };
    };
    /* the colours of all spots that flow, on a frame: 1 more than they are, and 0 where nothing flows */
    const known = new WeakMap();
    function coloursOf(spots, set) {
        if (!known.has(spots)) {
            const all = new Uint32Array(set.w * set.h);
            spots.forEach(function (p) { if (p.group === 'flow') all[p.y * set.w + p.x] = p.colour + 1; });
            known.set(spots, all);
        }
        return known.get(spots);
    }

    /* two folds run down the cape, and its edge goes out with them */
    const CAPE = Marks.shape('70:36-37;71:36-37,62;72:36-37,62;73:35-37,62;74:35-37,62-63;75:35-37,62-63;76:35-37,62-63;77:34-37,62-64;78:33-37,62-65;79:27-29,32-37,63-66;80:28-37,63-66;81:28-37,63-66;82:29-37,63-66;83:29-37,63-66;84:29-37,49-50,63-66;85:29-37,49-51,63-66;86:30-36,48-51,63-66;87:30-36,48-52,62-66;88:31-36,47-52,62-66;89:31-36,47-51,61-65;90:31-36,47-51,61-65;91:31-36,47-51,61-65;92:31-36,47-51,61-65;93:31-36,47-51,61-65;94:31-35,46-51,62-65;95:32-34,46-52,63-65;96:32-34,47-52,64-65;97:32-33,48-51,65;98:32-33,48-51,65;99:33,48-51,65');
    const CLOTH = 0xa50000, HEM = 0xcb1f37;
    BODIES['King of the Sea'] = function (art) {
        return {
            pick: function (i) { return CAPE[i] && (art[i] === CLOTH || art[i] === HEM) ? 'cape' : undefined; },
            films: function () {
                return [{
                    name: 'cape', night: 'dark', start: 6, long: 44, every: 2,
                    draw: function (spots, step, set) {
                        const list = [], front = 72 + step * 1.6, middle = set.feet.x;
                        spots.forEach(function (p) {
                            const y = p.y - 4, out = Math.abs(p.x - middle), back = front - y - out * 0.35;
                            const fold = (back >= 0 && back < 3) || (back >= 17 && back < 20), swell = (back >= -2 && back < 5) || (back >= 15 && back < 22);
                            if (p.colour === HEM && out > 12 && swell) { list.push([p.x + (p.x < middle ? -1 : 1), p.y, HEM], [p.x, p.y, CLOTH]); return; }
                            if (p.colour === CLOTH && fold) list.push([p.x, p.y, HEM]);
                        });
                        return list;
                    }
                }];
            }
        };
    };

    /* ---------- one whale ----------
       { art: the picture without what comes off, layers: what sits on the head, strong: [{ name, from, to }] of those,
         bodies: [{ name, pick, strong, most, films }] for whale-whole.js } */
    const KINDS = ['Hat', 'Blowhole Ring', 'Mouth', 'Eyes', 'Skin', 'Outfit'];

    function of(art, traits) {
        const found = { art: art.slice(), layers: [], strong: [], bodies: [] };
        KINDS.forEach(function (kind) {
            const name = traits[kind];
            if (KIND_OF[name] !== kind) return;
            if (HEADS[name]) {
                const head = HEADS[name](found.art, traits);
                found.layers.push.apply(found.layers, head.layers);
                found.strong.push.apply(found.strong, head.strong || []);
            }
        });
        KINDS.forEach(function (kind) {
            const name = traits[kind];
            if (KIND_OF[name] === kind && BODIES[name]) found.bodies.push(Object.assign({ name: name }, BODIES[name](found.art, traits)));
        });
        return found;
    }
    const KIND_OF = {
        'Spinner': 'Hat', 'Fish Bowl': 'Hat', 'Bunny Ears': 'Hat', 'Winged Helmet': 'Hat', 'Jesters Hat': 'Hat', 'Cyborg': 'Eyes', 'Sad': 'Eyes',
        'Third Eye': 'Blowhole Ring', 'Fish': 'Mouth', 'Lightning': 'Skin', 'Trippy': 'Skin', 'Mega Bot': 'Skin', 'King of the Sea': 'Outfit', 'Astronaut': 'Outfit'
    };

    return { of: of };
});
