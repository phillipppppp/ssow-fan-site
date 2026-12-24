/* ============================================================
   Whale World — draws the town.

       const view = WorldDraw.town(canvas, picture, TownArt, WorldMap);
       view.resize();                    when the window changes
       view.paint(scene);                one moment, see paint() below

   Everything is drawn small, one art pixel at a time, on a canvas that
   the browser then makes bigger by a whole number. So all pixels are
   equally big and sharp, and there is little to draw on a phone.

   In this order:
     1. the ground with the shadows of all things on it, painted once per
        piece and kept
     2. water, footprints and the shadows of the whales
     3. things and whales, from the back to the front
     4. the light: the whole picture gets the colour of the evening or
        the night, except where lamps and windows light it up
     5. what shines by itself, and a soft glow around it
     6. falling snow

   The rules at the top (how big, where the camera is, who is in front,
   where shadows fall) are plain sums, for tools/test-world-town.js.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.WorldDraw = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    /* ---------- how big ---------- */

    const LEAST = [360, 330];            /* so much of the town fits on every screen, in art pixels */

    /* w, h: the window in CSS pixels; dpr: how many screen pixels make one of those.
       pixel: how many screen pixels an art pixel gets; w, h: how many art pixels fit */
    function zoom(w, h, dpr) {
        const wide = w * dpr, high = h * dpr, pixel = Math.max(1, Math.floor(Math.min(wide / LEAST[0], high / LEAST[1])));
        return { pixel: pixel, w: Math.ceil(wide / pixel), h: Math.ceil(high / pixel) };
    }

    /* ---------- where the camera is ----------
       The whale stands in the middle and a bit lower, because the houses are above it. On a wide, low screen it
       stands even lower, or you would never see their roofs. */

    function camera(x, y, w, h, map) {
        const feet = Math.floor(Math.max(h * 0.58 + 42, Math.min(h - 110, 400)));
        const along = function (at, size, room) { return room <= size ? Math.floor((room - size) / 2) : Math.max(0, Math.min(room - size, at)); };
        return { x: along(Math.round(x) - Math.floor(w / 2), w, map.w), y: along(Math.round(y) - feet, h, map.h) };
    }

    /* ---------- who is in front ---------- */

    function order(list) { return list.slice().sort(function (a, b) { return a.y - b.y || (a.whale ? 1 : 0) - (b.whale ? 1 : 0); }); }

    /* ---------- shadows ----------
       One sun for the whole town. It stands to the left and a bit in front of the houses, so every shadow falls to
       the right and a little to the back. How far belongs to the look: sun.right and sun.back pixels for every
       pixel of height.

       solids: how much room a thing takes, as simple shapes [box or oval, left, foot, wide, deep, from, to].
         left, foot   where its left side and its near edge are on the ground, from the left side and the foot of the thing
         wide, deep   its size on the ground
         from, to     between which heights it is solid
       shade() gives the rows of the shadow, [x, y, width], from the same left side and foot. */

    function shade(solids, sun) {
        const rows = [];
        solids.forEach(function (s) {
            const deep = s[4], from = s[5], to = s[6], n = Math.ceil((to - from) / 2);
            for (let y = Math.round(s[2] - deep - to * sun.back); y < Math.round(s[2] - from * sun.back); y++) {
                let a = Infinity, b = -Infinity;
                for (let i = 0; i <= n; i++) {                      /* the same shape at every height, each time a bit further */
                    const high = n ? from + (to - from) * i / n : from, k = (y + 0.5 - s[2] + deep / 2 + high * sun.back) / (deep / 2);
                    if (Math.abs(k) >= 1) continue;
                    const half = s[3] / 2 * (s[0] === 'oval' ? Math.sqrt(1 - k * k) : 1), middle = s[1] + s[3] / 2 + high * sun.right;
                    a = Math.min(a, middle - half);
                    b = Math.max(b, middle + half);
                }
                if (Math.round(b) > Math.round(a)) rows.push([Math.round(a), y, Math.round(b) - Math.round(a)]);
            }
        });
        return rows;
    }

    /* ---------- the light of the day ----------
       ambient, far: its colour in the upper left and in the lower right corner; dark: how much lamps count.
       sun: where shadows fall, see above, and how dark they are.
       So that dark whales are easy to see at night: soft: how much light every whale has around it, line: how
       strong the pale line around it is, body: how much of its own colours the dark leaves alone */

    const LOOKS = {
        day: { ambient: [255, 255, 255], far: [255, 255, 255], dark: 0, sun: { right: 0.42, back: 0.12, strength: 0.3 } },
        sunset: { ambient: [255, 212, 166], far: [220, 158, 196], dark: 0.55, sun: { right: 0.62, back: 0.12, strength: 0.32 }, haze: [255, 140, 60], glitter: ['#ffe3a6', '#ffb46b', '#ff8d6e'] },
        night: { ambient: [84, 94, 164], far: [62, 70, 138], dark: 1, sun: { right: 0.42, back: 0.12, strength: 0.24 }, glitter: ['#dfe8ff', '#9fb4ea', '#7d93d6'], soft: 0.5, line: 0.6, body: 0.25 }
    };

    /* ---------- snowflakes ----------
       Each one keeps its own way down. near: the closer, the bigger and faster, and the
       more it moves when the camera does. size: 1, 3 or 4 pixels across. */

    /* w: white, s: its shadow, so that you see it before white snow too */
    const FLAKE = { 3: ['.w.', 'wws', '.s.'], 4: ['.ww.', 'wwws', 'wwss', '.ss.'] };

    function flakes(w, h, ms, calm, camX, camY) {
        const n = Math.round(w * h / (calm ? 5200 : 1200)), slow = calm ? 0.45 : 1, list = [];
        const mod = function (v, m) { v %= m; return v < 0 ? v + m : v; };
        for (let i = 0; i < n; i++) {
            const a = (i * 0.754877666 + 0.13) % 1, b = (i * 0.569840291 + 0.71) % 1, c = (i * 0.381966011 + 0.37) % 1;
            const near = 0.7 + 0.6 * c, fall = (22 + 26 * c) * slow;
            list.push({
                x: mod(a * w + Math.sin(ms / (900 + 700 * b) + i) * 5 * slow + ms * 0.006 * slow - (camX || 0) * near, w),
                y: mod(b * h + ms / 1000 * fall - (camY || 0) * near, h), near: near, size: near < 0.95 ? 1 : near < 1.2 ? 3 : 4
            });
        }
        return list;
    }

    /* ---------- the town on a canvas ---------- */

    const PIECE = 256;                   /* the ground is painted and kept in pieces of this size */
    const KEEP = 40;                     /* so many of them at most */
    const INK = '#211823', SHADE = 'rgb(40,24,58)', BLUE = 'rgb(64,88,170)', MOON = [170, 184, 238];      /* SHADE: the colour of shadows, BLUE: on snow */
    const WHALE = [['oval', -21, 4, 42, 11, 0, 62]];      /* the room a whale takes, for its shadow */
    const BESIDE = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];

    function town(canvas, art, index, map) {
        const ctx = canvas.getContext('2d', { alpha: false });
        const extra = function (full) { const c = document.createElement('canvas'); return { canvas: c, ctx: c.getContext('2d', { alpha: !full }) }; };    /* full: no see-through parts */
        const light = extra(true), sky = extra(true), shine = extra(), mask = extra(), pale = extra(), core = extra();
        const pieces = new Map(), shades = new Map(), balls = new Map(), seen = new Map();
        const size = { pixel: 1, w: 1, h: 1, css: 1 };         /* css: how many CSS pixels an art pixel gets */
        let last = 0, skyOf = null;                            /* for which look the sky is painted */

        function resize() {
            const dpr = window.devicePixelRatio || 1, z = zoom(window.innerWidth, window.innerHeight, dpr);
            Object.assign(size, z, { css: z.pixel / dpr });
            [canvas, shine.canvas, light.canvas, sky.canvas].forEach(function (c) { c.width = z.w; c.height = z.h; });
            skyOf = null;
            canvas.style.width = z.w * z.pixel / dpr + 'px';
            canvas.style.height = z.h * z.pixel / dpr + 'px';
        }

        /* a picture of town.png, with the left upper corner of its thing on x, y */
        function put(to, name, x, y) {
            const p = index.at[name];
            if (p) to.drawImage(art, p[0], p[1], p[2], p[3], x + p[4], y + p[5], p[2], p[3]);
        }

        /* ---------- the ground ---------- */

        /* repeats a picture over an area: wide patterns from the corner of the map, so that they
           fit each other, strips like the curb from the top of the area */
        function fill(to, name, r) {
            const p = index.at[name], top = p[3] >= 128 ? 0 : r.y;
            to.save();
            to.beginPath();
            to.rect(r.x, r.y, r.w, r.h);
            to.clip();
            for (let y = top + Math.floor((r.y - top) / p[3]) * p[3]; y < r.y + r.h; y += p[3]) {
                for (let x = Math.floor(r.x / p[2]) * p[2]; x < r.x + r.w; x += p[2]) to.drawImage(art, p[0], p[1], p[2], p[3], x, y, p[2], p[3]);
            }
            to.restore();
        }

        const meets = function (r, x, y, w, h) { return r.x < x + w && r.x + r.w > x && r.y < y + h && r.y + r.h > y; };

        /* the shadow of a thing in this look: its rows, and the room they take */
        function shadeOf(name, solids, look) {
            const key = name + ',' + look;
            if (!shades.has(key)) {
                const rows = shade(solids, LOOKS[look].sun);
                let x = Infinity, y = Infinity, right = -Infinity, low = -Infinity;
                rows.forEach(function (r) { x = Math.min(x, r[0]); y = Math.min(y, r[1]); right = Math.max(right, r[0] + r[2]); low = Math.max(low, r[1] + 1); });
                shades.set(key, { rows: rows, x: x, y: y, w: right - x, h: low - y });
            }
            return shades.get(key);
        }

        /* Paints shadows on an area of w x h: all of them together first, so that two are never darker than one. Then
           with a soft edge: a pale one that is a pixel wider and a dark one that is a pixel narrower on every side. */
        function soften(to, x, y, w, h, look, snow, paint) {
            const strong = LOOKS[look].sun.strength, edge = strong * 0.53;
            [mask, pale, core].forEach(function (c) { c.canvas.width = w; c.canvas.height = h; });
            mask.ctx.fillStyle = snow ? BLUE : SHADE;
            mask.ctx.translate(-x, -y);
            paint(mask.ctx);
            core.ctx.drawImage(mask.canvas, 0, 0);
            core.ctx.globalCompositeOperation = 'destination-in';
            BESIDE.forEach(function (d) { [pale, core].forEach(function (c) { c.ctx.drawImage(mask.canvas, d[0], d[1]); }); });
            to.globalAlpha = edge;
            to.drawImage(pale.canvas, x, y);
            to.globalAlpha = 1 - (1 - strong) / (1 - edge);
            to.drawImage(core.canvas, x, y);
            to.globalAlpha = 1;
        }

        function whaleShade(look, snow) {
            const key = 'whale,' + look + ',' + snow;
            if (!balls.has(key)) {
                const s = shadeOf('whale', WHALE, look), made = extra();
                made.canvas.width = s.w + 4;
                made.canvas.height = s.h + 4;
                made.ctx.translate(2 - s.x, 2 - s.y);
                soften(made.ctx, s.x - 2, s.y - 2, s.w + 4, s.h + 4, look, snow, function (m) { s.rows.forEach(function (r) { m.fillRect(r[0], r[1], r[2], 1); }); });
                balls.set(key, { canvas: made.canvas, x: s.x - 2, y: s.y - 2 });
            }
            return balls.get(key);
        }

        function piece(px, py, look, snow) {
            const key = px + ',' + py + ',' + look + (snow ? ',snow' : '');
            let one = pieces.get(key);
            if (one) { pieces.delete(key); pieces.set(key, one); return one; }
            const made = extra(), to = made.ctx, x = px * PIECE, y = py * PIECE;
            made.canvas.width = made.canvas.height = PIECE;
            to.translate(-x, -y);
            const here = function (r) { return meets(r, x, y, PIECE, PIECE); };
            map.ground.filter(here).forEach(function (g) { fill(to, g.art, g); });
            if (snow) map.snow.filter(here).forEach(function (r) { fill(to, r.art, r); });
            (snow ? map.drifts : []).concat(map.marks).forEach(function (m) {
                if (snow && m.wild) return;
                put(to, m.art, m.x, m.y);
                if (snow) put(to, m.art + '.snow', m.x, m.y);
            });
            soften(to, x - 2, y - 2, PIECE + 4, PIECE + 4, look, snow, function (m) {
                map.things.forEach(function (t) {
                    if (!index.solids[t.art]) return;
                    const s = shadeOf(t.art, index.solids[t.art], look);
                    if (meets({ x: t.x + s.x, y: t.y + s.y, w: s.w, h: s.h }, x - 2, y - 2, PIECE + 4, PIECE + 4)) s.rows.forEach(function (r) { m.fillRect(t.x + r[0], t.y + r[1], r[2], 1); });
                });
            });
            pieces.set(key, made.canvas);
            if (pieces.size > KEEP) pieces.delete(pieces.keys().next().value);
            return made.canvas;
        }

        function paintGround(cam, look, snow) {
            ctx.fillStyle = INK;
            ctx.fillRect(0, 0, size.w, size.h);
            const x0 = Math.max(0, Math.floor(cam.x / PIECE)), y0 = Math.max(0, Math.floor(cam.y / PIECE));
            const x1 = Math.min(Math.ceil(map.w / PIECE), Math.ceil((cam.x + size.w) / PIECE)), y1 = Math.min(Math.ceil(map.h / PIECE), Math.ceil((cam.y + size.h) / PIECE));
            for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) ctx.drawImage(piece(px, py, look, snow), px * PIECE - cam.x, py * PIECE - cam.y);
        }

        function paintWater(cam, now) {
            const r = map.water, top = r.y - cam.y, p = index.at['water' + Math.floor(now / 170) % index.waves];
            if (top >= size.h) return;
            for (let y = top; y < Math.min(size.h, top + r.h); y += p[3]) {
                const high = Math.min(p[3], top + r.h - y);
                for (let x = Math.floor(cam.x / p[2]) * p[2] - cam.x; x < size.w; x += p[2]) ctx.drawImage(art, p[0], p[1], p[2], high, x, y, p[2], high);
            }
        }

        /* ---------- things and whales ---------- */

        const things = map.things.map(function (t, i) { return Object.assign({ key: i, box: index.size[t.art] }, t); });
        /* Birds and strings of lights sit on one of those things, right in front of it. host: which one, because they get see-through together with it. */
        const sits = function (s) {
            const host = things.find(function (t) { return s.on - t.y >= 0 && s.on - t.y < 3 && s.x >= t.x && s.x < t.x + t.box[0] && s.y > t.y - t.box[1] - 3; });
            return { art: s.art, x: s.x, y: s.on, foot: s.y, box: index.size[s.art], host: host && host.key };
        };
        const still = things.concat(map.birds.map(function (b, i) { return Object.assign(sits(b), { bird: i + 1 }); }));
        const winter = map.garlands.map(function (g) { return Object.assign(sits(g), { shines: true }); });

        const footOf = function (t) { return t.foot === undefined ? t.y : t.foot; };
        function whereTop(t, now, calm) { return footOf(t) - t.box[1] + (t.art === 'boat' && !calm ? Math.round(Math.sin(now / 1300)) : 0); }

        /* the row where the feet of a whale are drawn: on steps it stands higher */
        const feet = function (w) { return Math.round(w.y - (w.up || 0)); };

        /* the room something takes up on the map */
        function around(o) {
            if (o.whale) return { x: o.whale.x - 60, y: feet(o.whale) - 110, w: 120, h: 116 };
            return { x: o.x, y: footOf(o) - o.box[1] - 2, w: o.box[0], h: o.box[1] + 4 };
        }

        function moving(t, now, calm) {
            const m = index.moves[t.art];
            if (!m) return '';
            if (t.bird) return Math.floor(now / 1100 + t.bird * 3.3) % 5 < 2 ? '.1' : '';
            const n = calm ? 0 : Math.floor(now / m.ms) % m.n;
            return n ? t.art + '.' + n : '';
        }

        function drawThing(to, t, cam, scene, part) {
            const x = t.x - cam.x, y = whereTop(t, scene.now, scene.calm) - cam.y;
            const other = moving(t, scene.now, scene.calm);
            if (part === 'lit' && !t.shines) { put(to, t.art + '.lit', x, y); return; }
            if (t.bird && other) put(to, t.art + other, x, y);
            else { put(to, t.art, x, y); if (other) put(to, other, x, y); }
            if (scene.snow) put(to, t.art + '.snow', x, y);
        }

        /* the smoke of a chimney: puffs that rise, drift away and grow thin */
        function drawSmoke(to, c, cam, now, calm) {
            for (let i = 0; i < 6; i++) {
                const age = ((now * (calm ? 0.5 : 1) / 5400 + i / 6 + c.late) % 1), k = Math.min(3, Math.floor(age * 5));
                const p = index.at['puff' + k], x = c.x + 26 * age * age + 3 * Math.sin(age * 7 + i), y = c.y - 46 * age;
                to.globalAlpha = Math.min(1, (1 - age) * 1.3);
                to.drawImage(art, p[0], p[1], p[2], p[3], Math.round(x - p[2] / 2) - cam.x, Math.round(y - p[3]) - cam.y, p[2], p[3]);
            }
            to.globalAlpha = 1;
        }

        /* a snowflake as a small picture */
        function flake(n, white, shadow) {
            const key = n + white;
            if (!balls.has(key)) {
                const f = extra();
                f.canvas.width = f.canvas.height = n;
                FLAKE[n].forEach(function (row, y) { row.split('').forEach(function (s, x) { if (s === '.') return; f.ctx.fillStyle = s === 'w' ? white : shadow; f.ctx.fillRect(x, y, 1, 1); }); });
                balls.set(key, f.canvas);
            }
            return balls.get(key);
        }

        /* ---------- light ---------- */

        /* a soft ball of light in one colour. What never changes its size gets a ball of exactly that size, because
           stretching a picture takes much longer than just putting it down. */
        function ball(colour, w, h) {
            const key = colour.concat(w, h).join();
            if (!balls.has(key)) {
                const b = extra(), g = b.ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
                b.canvas.width = w;
                b.canvas.height = h;
                [[0, 1], [0.2, 0.92], [0.4, 0.7], [0.6, 0.41], [0.8, 0.14], [0.92, 0.03], [1, 0]].forEach(function (s) { g.addColorStop(s[0], 'rgba(' + colour.join() + ',' + s[1] + ')'); });
                b.ctx.scale(w / 64, h / 64);
                b.ctx.fillStyle = g;
                b.ctx.fillRect(0, 0, 64, 64);
                balls.set(key, b.canvas);
            }
            return balls.get(key);
        }

        /* light of one colour around x, y on the map; fixed: it always has this size */
        function shed(to, cam, colour, x, y, rx, ry, strength, fixed) {
            const left = Math.round(x - rx) - cam.x, top = Math.round(y - ry) - cam.y;
            if (left >= size.w || top >= size.h || left + 2 * rx <= 0 || top + 2 * ry <= 0) return;
            to.globalAlpha = Math.min(1, strength);
            if (fixed) to.drawImage(ball(colour, 2 * rx, 2 * ry), left, top);
            else to.drawImage(ball(colour, 64, 64), left, top, 2 * rx, 2 * ry);
        }

        function paintSky(look) {
            const g = sky.ctx.createLinearGradient(0, 0, size.w, size.h);
            g.addColorStop(0, 'rgb(' + look.ambient.join() + ')');
            g.addColorStop(1, 'rgb(' + look.far.join() + ')');
            sky.ctx.fillStyle = g;
            sky.ctx.fillRect(0, 0, size.w, size.h);
            skyOf = look;
        }

        function paintLight(cam, look, whales) {
            const to = light.ctx;
            if (skyOf !== look) paintSky(look);
            to.drawImage(sky.canvas, 0, 0);
            if (look.soft) whales.forEach(function (o) { shed(to, cam, MOON, o.whale.x, feet(o.whale) - 34, 58, 66, look.soft, true); });
            map.lights.forEach(function (l) { shed(to, cam, l.colour, l.x, l.y, l.rx, l.ry, l.strength * look.dark, true); });
            /* fire, halos and lasers: around themselves, and on the ground below */
            whales.forEach(function (o) {
                o.lights.forEach(function (l) {
                    shed(to, cam, l.colour, l.x, l.y, l.r * 1.3, l.r * 1.3, l.strength * 0.42 * look.dark);
                    shed(to, cam, l.colour, l.x, feet(o.whale) - 3, l.r * 1.6, l.r * 0.76, l.strength * 0.5 * look.dark);
                });
            });
            to.globalAlpha = 1;
            ctx.globalCompositeOperation = 'multiply';
            ctx.drawImage(light.canvas, 0, 0);
            ctx.globalCompositeOperation = 'source-over';
        }

        /* ---------- one moment ----------
           scene: { now: ms, look: 'day', 'sunset' or 'night', snow: yes or no, calm: less motion,
                    me: the player, whales: everybody, prints: footprints }
           a whale: { x, y, view, move, ms, whale: from whale-art.js } */

        function paint(scene) {
            const look = LOOKS[scene.look], cam = camera(scene.me.x, scene.me.y, size.w, size.h, map), now = scene.now;
            const past = Math.max(0, Math.min(100, now - last));
            last = now;
            ctx.imageSmoothingEnabled = false;
            paintGround(cam, scene.look, scene.snow);
            paintWater(cam, now);

            if (scene.snow) {
                scene.prints.list.forEach(function (p) {
                    ctx.globalAlpha = scene.prints.strength(p, now);
                    put(ctx, 'print', Math.round(p.x) - 5 - cam.x, Math.round(p.y) - 4 - cam.y);
                });
                ctx.globalAlpha = 1;
            }
            const under = whaleShade(scene.look, scene.snow);
            scene.whales.forEach(function (w) { ctx.drawImage(under.canvas, Math.round(w.x) + under.x - cam.x, feet(w) + under.y - cam.y); });

            /* who is on the screen, from the back to the front */
            const list = order(still.concat(scene.snow ? winter : [], scene.whales.map(function (w) { return { whale: w, y: w.y }; }))
                .filter(function (o) { return meets(around(o), cam.x, cam.y, size.w, size.h); })
                .concat(map.chimneys.map(function (c) { return { smoke: c, y: c.on }; })));

            /* something big in front of the player gets see-through */
            const me = scene.me;
            const through = function (t) {
                if (t.key === undefined) return seen.has(t.host) ? seen.get(t.host) : 1;
                if (t.box[0] < 100) return 1;
                const hides = t.y > me.y && t.art !== 'boat' && me.x > t.x + 14 && me.x < t.x + t.box[0] - 14 && me.y - 50 > t.y - t.box[1];
                const was = seen.has(t.key) ? seen.get(t.key) : 1, is = hides ? Math.max(0.5, was - past / 400) : Math.min(1, was + past / 400);
                seen.set(t.key, is);
                return is;
            };

            const each = function (to, o, part) {
                if (o.whale) {
                    const w = o.whale;
                    w.whale[part || 'draw'](to, w.view, w.move, w.ms, Math.round(w.x), feet(w), 1, now);
                } else if (o.smoke) drawSmoke(to, o.smoke, cam, now, scene.calm);
                else drawThing(to, o, cam, scene, part);
            };
            list.forEach(function (o) {
                if (o.whale) { ctx.save(); ctx.translate(-cam.x, -cam.y); each(ctx, o); ctx.restore(); return; }
                o.alpha = o.box ? through(o) : 1;
                if (o.alpha === 1) { each(ctx, o); return; }
                /* the thing and its snow are put together first, so that they get see-through as one */
                shine.ctx.imageSmoothingEnabled = false;
                shine.ctx.clearRect(0, 0, size.w, size.h);
                each(shine.ctx, o);
                ctx.globalAlpha = o.alpha;
                ctx.drawImage(shine.canvas, 0, 0);
                ctx.globalAlpha = 1;
            });

            if (look.dark) {
                const whales = list.filter(function (o) { return o.whale; });
                whales.forEach(function (o) { const w = o.whale; o.lights = w.whale.lights(w.view, w.move, w.ms, Math.round(w.x), feet(w), now); });
                paintLight(cam, look, whales);
                paintShine(list, cam, look, scene, each, whales);
            }

            if (scene.snow) {
                const colours = look.dark ? ['#eef2ff', '#aebde8'] : ['#ffffff', '#a3b8e2'];
                const small = colours[1], big = { 3: flake(3, colours[0], small), 4: flake(4, colours[0], small) };
                ctx.fillStyle = small;
                flakes(size.w, size.h, now, scene.calm, cam.x, cam.y).forEach(function (f) {
                    if (f.size === 1) ctx.fillRect(Math.floor(f.x), Math.floor(f.y), 1, 1);
                    else ctx.drawImage(big[f.size], Math.floor(f.x), Math.floor(f.y));
                });
            }
            return cam;
        }

        /* the sun or the moon on the small waves, and lamps that shine back from the water */
        function paintGlitter(to, cam, look, spot, now) {
            const top = map.water.y + 3, high = map.water.h - 4, step = Math.floor(now / 130);
            if (map.water.y - cam.y >= size.h) return;
            for (let i = 0; i < 120; i++) {
                const a = (i * 0.754877666 + 0.2) % 1, b = (i * 0.569840291 + 0.6) % 1, life = Math.sin(step * 0.33 + i * 2.4);
                if (life < 0.1) continue;
                const aside = (a - 0.5) * 2, wide = Math.max(1, Math.round((3 + 9 * (1 - Math.abs(aside)) * (0.4 + b)) * life));
                to.fillStyle = look.glitter[life > 0.75 ? 0 : i % 3 ? 1 : 2];
                to.globalAlpha = 0.9 - 0.5 * Math.abs(aside);
                to.fillRect(Math.round(spot.x + aside * Math.abs(aside) * spot.wide * (0.6 + 0.5 * b) - wide / 2) - cam.x, Math.round(top + b * high) - cam.y, wide, 1);
            }
            map.mirrors.forEach(function (m, k) {
                for (let y = 0; y < m[3]; y += 2) {
                    const far = y / m[3], sway = Math.sin(y * 0.55 - step * 0.5 + k), wide = Math.round(m[2] * (1 - 0.45 * far) * (0.72 + 0.28 * Math.sin(y * 1.7 + step * 0.37 + k)));
                    to.globalAlpha = 0.85 * (1 - far) * look.dark;
                    to.fillStyle = far < 0.35 ? '#ffd98c' : '#f0a04f';
                    to.fillRect(Math.round(m[0] + sway * (1.5 + 4 * far) - wide / 2) - cam.x, m[1] + y - cam.y, wide, 1);
                }
            });
            to.globalAlpha = 1;
        }

        /* what the dark does not reach: lit windows, lamps, fire, lasers. What stands in front of them still hides
           them: its shape is cut out again, but only where something shines, because most things hide nothing. */
        function paintShine(list, cam, look, scene, each, whales) {
            const to = shine.ctx, lit = [{ x: map.water.x, y: map.water.y, w: map.water.w, h: map.water.h }];
            const hides = function (r) { return lit.some(function (l) { return meets(l, r.x, r.y, r.w, r.h); }); };
            to.clearRect(0, 0, size.w, size.h);
            to.imageSmoothingEnabled = false;
            paintGlitter(to, cam, look, map.glitter[scene.look], scene.now);
            list.forEach(function (o) {
                if (o.smoke) return;
                const r = around(o), cut = hides(r);
                if (o.whale) {
                    to.save();
                    to.translate(-cam.x, -cam.y);
                    if (cut) { to.globalCompositeOperation = 'destination-out'; each(to, o); to.globalCompositeOperation = 'source-over'; }
                    if (look.line) { to.globalAlpha = look.line; each(to, o, 'rim'); to.globalAlpha = look.body; each(to, o); to.globalAlpha = 1; }
                    each(to, o, 'shine');
                    to.restore();
                    lit.push(r);
                    return;
                }
                if (cut) {
                    to.globalCompositeOperation = 'destination-out';
                    to.globalAlpha = o.alpha;
                    each(to, o);
                    to.globalAlpha = 1;
                    to.globalCompositeOperation = 'source-over';
                }
                if (o.shines || index.at[o.art + '.lit']) { to.globalAlpha = o.alpha; each(to, o, 'lit'); to.globalAlpha = 1; lit.push(r); }
            });
            ctx.globalAlpha = Math.min(1, look.dark * 1.6);
            ctx.drawImage(shine.canvas, 0, 0);
            ctx.globalCompositeOperation = 'lighter';
            if (look.haze) {
                ctx.globalAlpha = 0.2;
                ctx.drawImage(ball(look.haze, 64, 64), -size.w * 0.7, -size.h * 0.8, size.w * 1.5, size.h * 1.6);
            }
            map.lights.forEach(function (l) { if (l.glow) shed(ctx, cam, l.colour, l.x, l.y, l.rx, l.ry, l.glow * 0.4 * look.dark, true); });
            whales.forEach(function (o) { o.lights.forEach(function (l) { shed(ctx, cam, l.colour, l.x, l.y, l.r, l.r, l.strength * 0.3 * look.dark); }); });
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = 1;
        }

        return { size: size, resize: resize, paint: paint };
    }

    return { LOOKS: LOOKS, zoom: zoom, camera: camera, order: order, shade: shade, flakes: flakes, town: town };
});
