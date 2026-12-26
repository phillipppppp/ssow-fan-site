/* ============================================================
   Whale World — finds the spots of a trait again on every step.

   A trait that shines, glows or flows has to follow a bent arm and a
   swinging leg. So before the whale learns to walk, every spot that
   takes part gets a colour that is one shade off, one that nothing
   else has. That way it can be found on each finished frame. Then it
   gets its real colour back: the frames are the same as without this.

       follow(art, traits, ones)    the frames of whale-walk.js; every
                                    one in `ones` gets `frames`
       layer(set, one, about)       a layer whose pictures depend on the frame

   `ones`: [{ name, pick(i): undefined, or the name of the group that
   spot i of the picture is in }].

   Works in the browser (window.WhaleMarks) and in Node.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./whale-walk.js'), require('./whale-effects.js'));
    else root.WhaleMarks = factory(root.WhaleWalk, root.WhaleEffects);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Walk, Effects) {
    'use strict';

    const N = 100, STEPS = Effects.LOOP / Effects.STEP, MOVES = ['idle', 'walk'];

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

    /* 0xRRGGBB as the browser wants it: 0xAABBGGRR, not see-through */
    function solid(c) { return (0xff000000 | (c & 255) << 16 | c & 0xff00 | c >> 16) >>> 0; }

    /* one.frames.walk[n] = [{ x, y: on the finished frame, colour: its real colour, group }], for the frames that look right.
       When two want the same spot, the last one gets it. */
    function follow(art, traits, ones) {
        const copy = art.slice(), used = new Set(art), known = new Map();
        const free = function (c) {      /* the nearest colour that nothing else has */
            for (let d = 1; ; d++) {
                const near = c ^ (d & 3 | (d & 12) << 6 | (d & 48) << 12);
                if (!used.has(near)) { used.add(near); return near; }
            }
        };
        ones.forEach(function (one) {
            const mine = new Map();
            one.frames = { idle: [], walk: [] };
            for (let i = 0; i < N * N; i++) {
                const group = one.pick(i);
                if (group === undefined) continue;
                const key = group + ' ' + art[i];
                if (!mine.has(key)) { mine.set(key, free(art[i])); known.set(solid(mine.get(key)), { one: one, colour: art[i], group: group }); }
                copy[i] = mine.get(key);
            }
        });
        const real = new Map();
        known.forEach(function (m, c) { real.set(c, solid(m.colour)); });
        const set = Walk.frames(copy, traits, real);
        if (!known.size) return set;
        const see = function (frame) { return new Uint32Array(frame.buffer, frame.byteOffset, set.w * set.h); };
        MOVES.forEach(function (move) {
            ones.forEach(function (one) { one.frames[move] = set[move].right.map(function () { return []; }); });
            set[move].right.forEach(function (frame, n) {
                see(frame).forEach(function (c, i) {
                    const m = c && known.get(c), x = i % set.w;
                    if (m) m.one.frames[move][n].push({ x: x, y: (i - x) / set.w, colour: m.colour, group: m.group });
                });
            });
        });
        MOVES.forEach(function (move) {
            [set[move].right, set[move].left].forEach(function (frames) {
                frames.forEach(function (frame) {
                    const all = see(frame);
                    for (let i = 0; i < all.length; i++) if (all[i] && real.has(all[i])) all[i] = real.get(all[i]);
                });
            });
        });
        return set;
    }

    function same(a, b) { return a.length === b.length && a.every(function (p, i) { return p[0] === b[i][0] && p[1] === b[i][1] && p[2] === b[i][2]; }); }

    /* about: { name, night: see whale-art.js, start: the step of the loop at which it begins, long: how many steps it takes,
         every: how many steps a picture stays (1), draw(spots of the frame, step since the start, set): what to put there, [[x, y, colour], ...],
         calm: the same with less motion (nothing: not there) } */
    function layer(set, one, about) {
        const pictures = [], boxes = [], poses = {}, every = about.every || 1;
        const picture = function (list) {
            const inside = list.filter(function (p) { return p[0] >= 0 && p[1] >= 0 && p[0] < set.w && p[1] < set.h; });
            if (!inside.length) return -1;
            let x0 = set.w, y0 = set.h, x1 = 0, y1 = 0;
            inside.forEach(function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
            const w = x1 - x0 + 1, h = y1 - y0 + 1, bytes = new Uint8ClampedArray(w * h * 4), to = new Uint32Array(bytes.buffer);
            inside.forEach(function (p) { to[(p[1] - y0) * w + p[0] - x0] = solid(p[2]); });
            boxes.push([x0, y0, w, h]);
            return pictures.push(bytes) - 1;
        };
        MOVES.forEach(function (move) {
            poses[move] = set[move].right.map(function (frame, n) {
                const spots = one.frames[move][n], seen = [];      /* the same picture again needs no room */
                const film = function (draw) {
                    const list = new Array(STEPS).fill(-1);
                    for (let s = 0; s < about.long && draw && spots.length; s += every) {
                        const now = draw(spots, s, set), old = seen.find(function (one) { return same(one.list, now); });
                        const k = old ? old.k : picture(now);
                        if (!old) seen.push({ list: now, k: k });
                        for (let e = 0; e < every && s + e < about.long; e++) list[(about.start + s + e) % STEPS] = k;
                    }
                    return list;
                };
                return { show: film(about.draw), calm: film(about.calm) };
            });
        });
        return { name: about.name, of: one.name, night: about.night, pictures: pictures, boxes: boxes, poses: poses };
    }

    return { STEPS: STEPS, shape: shape, follow: follow, layer: layer };
});
