/* ============================================================
   Whale World — draws the town.

       const view = WorldDraw.town(canvas, pictures, TownArt, WorldMap);
       view.resize();                    when the window changes
       view.paint(scene);                one moment, see paint() below

   Everything is drawn small, one art pixel at a time, on a canvas that
   the browser then makes bigger by a whole number. So all pixels are
   equally big and sharp, and there is little to draw on a phone.

   In this order:
     1. the ground with the ways, the snow and the shadows of all things on
        it, painted once per piece and kept
     2. water, the bridge over it, footprints and the shadows of the whales
     3. things, birds and whales, from the back to the front
     4. the light: the whole picture gets the colour of the evening or
        the night, except where lamps and windows light it up
     5. what shines by itself, and a soft glow around it
     6. at New Year the fireworks
     7. falling snow

   The rules at the top (how big, where the camera is, who is in front,
   where shadows fall) are plain sums, for tools/test-world-town.js.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./zoom.js'), require('./party.js'));
    else root.WorldDraw = factory(root.WorldZoom, root.WorldParty);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Zoom, Party) {
    'use strict';

    /* ---------- where the camera is ----------
       The whale stands in the middle and a bit lower, because the houses are above it. On a wide, low screen it
       stands even lower, or you would never see their roofs. stand() says how low, as a part of the height of the
       screen (1: at the bottom), from the h rows that the normal view shows. The other views keep that spot, so
       that zooming never moves the whale. */

    function stand(h) { return Math.floor(Math.max(h * 0.58 + 42, Math.min(h - 110, 400))) / h; }

    /* the left upper corner of a view of w x h art pixels, not rounded yet; it never looks past the edge of the map */
    function corner(x, y, w, h, map, low) {
        const along = function (at, size, room) { return room <= size ? (room - size) / 2 : Math.max(0, Math.min(room - size, at)); };
        return { x: along(Math.round(x) - w / 2, w, map.w), y: along(Math.round(y) - h * low, h, map.h) };
    }

    function camera(x, y, w, h, map, low) {
        const c = corner(x, y, w, h, map, low || stand(h));
        return { x: Math.round(c.x), y: Math.round(c.y) };
    }

    /* On the way from one view to the next the canvas shows a bit more than the window: where its left upper corner
       is then. w, h: the window in CSS pixels; k: how many of those an art pixel gets; canvas: its w and h; cam: its camera. */
    function place(x, y, w, h, k, canvas, cam, map, low) {
        const c = corner(x, y, w / k, h / k, map, low);
        return { left: Math.max(w - canvas.w * k, Math.min(0, (cam.x - c.x) * k)), top: Math.max(h - canvas.h * k, Math.min(0, (cam.y - c.y) * k)) };
    }

    /* At the entrance nobody is in town yet. The camera stays a while at the big whale of the fountain, strolls over to
       the houses on one side, comes back, and goes to the other side. The whale looks out from between the title and the
       card. When there is too little room its chin is behind the card, but the title never lies on its face.
       turn: from 0 to 1, how far on its round; face: see map.js; free: { top, bottom }, the rows between the title and
       the card; feet: the row where the camera stands; both in CSS pixels, and css: how many of them an art pixel gets */
    const ASIDE = 340, AHEAD = 180;      /* art pixels: so far to each side, and there so far up to the houses */
    function stroll(turn, face, free, css, feet) {
        const side = Math.pow(Math.sin(turn * 2 * Math.PI), 3), row = free.top + Math.max(0, (free.bottom - free.top - (face.bottom - face.top) * css) / 2);
        return { x: face.x + ASIDE * side, y: face.top + (feet - row) / css - AHEAD * Math.pow(side, 4) };
    }

    /* ---------- who is in front ---------- */

    function order(list) { return list.slice().sort(function (a, b) { return a.y - b.y || (a.whale ? 1 : 0) - (b.whale ? 1 : 0); }); }

    /* Something wide and round, like the fountain, has no single row where it stands: its sides are further back than
       its middle. So it is cut into columns, each with the row of its own front edge: [{ x, w, y }], y from its foot. */
    const COLUMN = 8;
    function fronts(solids, wide) {
        const s = solids[0], out = [];
        if (!s || s[0] !== 'oval' || s[3] < 100 || s[5] > 0) return [{ x: 0, w: wide, y: 0 }];
        for (let x = 0; x < wide; x += COLUMN) {
            const w = Math.min(COLUMN, wide - x), k = Math.min(1, Math.abs(x + w / 2 - s[1] - s[3] / 2) / (s[3] / 2));
            out.push({ x: x, w: w, y: Math.round(s[2] - s[4] / 2 + s[4] / 2 * Math.sqrt(1 - k * k)) });
        }
        return out;
    }

    /* ---------- wind ----------
       How far to the side a row of a tree is now: a lot at the top, nothing from row `high` down, where the trunk is.
       x: where it stands, because the wind runs over the square. */
    const BEND = { tree: 2.4, pine: 2.4, bush: 1.3, treeLights: 2.4, pineLights: 2.4 };
    function sway(name, high, row, now, x, calm) {
        if (calm || row >= high) return 0;
        const wind = 0.62 * Math.sin(now / 1500 - x * 0.011) + 0.38 * Math.sin(now / 640 - x * 0.023);
        return Math.round(BEND[name] * Math.pow(1 - row / high, 1.2) * wind) || 0;
    }

    /* ---------- the clock ----------
       The spots of its two hands, [x, y] from its middle. */
    function hands(hour, minute, short, long) {
        const spots = function (turn, far, half) {
            const u = Math.sin(turn), v = -Math.cos(turn), seen = new Set(), out = [];
            for (let r = 0; r <= far; r += 0.5) for (let s = -half; s <= half; s += 0.5) {
                if (Math.abs(s) > far - r) continue;                /* it ends in a point */
                const x = Math.round(u * r - v * s), y = Math.round(v * r + u * s), key = x + ',' + y;
                if (!seen.has(key)) { seen.add(key); out.push([x, y]); }
            }
            return out;
        };
        return { hour: spots((hour % 12 + minute / 60) * Math.PI / 6, short, 1.5), minute: spots(minute * Math.PI / 30, long, 0.5) };
    }

    /* ---------- rings on the water ----------
       Now and then something moves below: a ring that grows and fades. [{ x, y, r, strength }] */
    function rings(now, water, calm) {
        const out = [], n = Math.round(water.w * water.h / (calm ? 60000 : 24000)), LIFE = 2600;
        for (let i = 0; i < n; i++) {
            const all = LIFE + 1500 + i * 370, time = now + i * 1711, turn = Math.floor(time / all), age = time % all / LIFE;
            if (age >= 1) continue;
            const a = ((i + turn * 7) * 0.754877666 + 0.31) % 1, b = ((i * 3 + turn) * 0.569840291 + 0.17) % 1;
            out.push({ x: Math.round(water.x + 24 + a * (water.w - 48)), y: Math.round(water.y + 16 + b * (water.h - 32)), r: 2 + 16 * age, strength: 1 - age });
        }
        return out;
    }

    /* ---------- glitter ----------
       The sun or the moon on the small waves around spot.x, a new picture every BLINK ms: [{ x, y, w, tone: which of
       its three colours, strength }] */
    const BLINK = 130;
    function sparks(now, water, spot) {
        const out = [], n = Math.round(water.h * 0.91), step = Math.floor(now / BLINK);
        for (let i = 0; i < n; i++) {
            const a = (i * 0.754877666 + 0.2) % 1, b = (i * 0.569840291 + 0.6) % 1, life = Math.sin(step * 0.33 + i * 2.4);
            if (life < 0.1) continue;
            const aside = (a - 0.5) * 2, wide = Math.max(1, Math.round((3 + 9 * (1 - Math.abs(aside)) * (0.4 + b)) * life));
            out.push({ x: Math.round(spot.x + aside * Math.abs(aside) * spot.wide * (0.6 + 0.5 * b) - wide / 2), y: Math.round(water.y + 3 + b * (water.h - 4)), w: wide, tone: life > 0.75 ? 0 : i % 3 ? 1 : 2, strength: 0.9 - 0.5 * Math.abs(aside) });
        }
        return out;
    }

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
       sun: where shadows fall, see above, and how dark they are. haze, mist: a glow over the picture, and how strong.
       So that dark whales are easy to see at night: soft: how much light every whale has around it, glow: how
       strong the soft glow around a black one is, body: how much of its own colours the dark leaves alone */

    const SUNS = {
        high: { name: 'high', right: 0.42, back: 0.12, strength: 0.3 }, low: { name: 'low', right: 0.62, back: 0.12, strength: 0.32 },
        rise: { name: 'rise', right: 0.62, back: 0.12, strength: 0.26 }, moon: { name: 'moon', right: 0.42, back: 0.12, strength: 0.24 }
    };
    const LOOKS = {
        night: { ambient: [84, 94, 164], far: [62, 70, 138], dark: 1, sun: SUNS.moon, glitter: ['#dfe8ff', '#9fb4ea', '#7d93d6'], soft: 0.5, glow: 0.27, body: 0.25 },
        dawn: { ambient: [148, 140, 204], far: [122, 112, 178], dark: 0.8, sun: SUNS.moon, haze: [255, 150, 190], mist: 0.08, glitter: ['#efe2ff', '#c3b2ee', '#9a8ed6'], soft: 0.3, glow: 0.2, body: 0.18 },
        sunrise: { ambient: [255, 220, 222], far: [240, 188, 212], dark: 0.4, sun: SUNS.rise, haze: [255, 150, 190], mist: 0.16, glitter: ['#ffe6ee', '#ffa9c4', '#ff84ab'], glow: 0.06 },
        day: { ambient: [255, 255, 255], far: [255, 255, 255], dark: 0, sun: SUNS.high },
        sunset: { ambient: [255, 212, 166], far: [220, 158, 196], dark: 0.55, sun: SUNS.low, haze: [255, 140, 60], mist: 0.2, glitter: ['#ffe3a6', '#ffb46b', '#ff8d6e'], glow: 0.08 }
    };

    /* the light between two looks: with k 0 it is all the first one, with k 1 all the second one */
    function mix(from, to, k) {
        const a = LOOKS[from], b = LOOKS[to], out = {};
        const number = function (name) { const v = a[name] || 0, w = b[name] || 0; return v + (w - v) * k; };
        const colour = function (v, w) { return v.map(function (c, i) { return Math.round(c + (w[i] - c) * k); }); };
        ['dark', 'soft', 'glow', 'body', 'mist'].forEach(function (name) { out[name] = number(name); });
        ['ambient', 'far'].forEach(function (name) { out[name] = colour(a[name], b[name]); });
        out.haze = a.haze && b.haze ? colour(a.haze, b.haze) : a.haze || b.haze;
        return out;
    }

    /* ---------- snowflakes ----------
       Each one keeps its own way down. near: the closer, the bigger and faster, and the
       more it moves when the camera does. size: 1, 3 or 4 pixels across.
       A view with more than MANY of them gets fewer for its size, so that a phone keeps up when you look from far. */

    /* w: white, s: its shadow, so that you see it before white snow too */
    const MANY = 400;
    const FLAKE = { 3: ['.w.', 'wws', '.s.'], 4: ['.ww.', 'wwws', 'wwss', '.ss.'] };

    function flakes(w, h, ms, calm, camX, camY) {
        const full = w * h / (calm ? 5200 : 1200), n = Math.round(full > MANY ? Math.sqrt(full * MANY) : full), slow = calm ? 0.45 : 1, list = [];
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

    /* random numbers from 0 to 1, always the same one for the same spot, from a table of 128 x 128 */
    const TABLE = Float32Array.from({ length: 16384 }, function (n, i) { const v = Math.sin((i & 127) * 127.1 + (i >> 7) * 311.7) * 43758.5453; return v - Math.floor(v); });
    const NOISE = function (x, y) { return TABLE[(x & 127) | (y & 127) << 7]; };
    /* soft hills from 0 to 1, `wide` pixels across */
    const hills = function (x, y, wide) {
        const a = Math.floor(x / wide), b = Math.floor(y / wide), u = x / wide - a, v = y / wide - b, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v);
        return (NOISE(a, b) * (1 - s) + NOISE(a + 1, b) * s) * (1 - t) + (NOISE(a, b + 1) * (1 - s) + NOISE(a + 1, b + 1) * s) * t;
    };
    const SNOW = [[150, 170, 214], [178, 196, 230], [204, 218, 242], [224, 234, 249], [240, 246, 254], [255, 255, 255]];     /* the bank beside a way, from dark to light */

    const PIECE = 256;                   /* the ground is painted and kept in pieces of this size */
    const KEEP = 150;                    /* so many of them at most: three times the whole map */
    const REST = 3;                      /* every so many pictures there is time to paint one more piece ahead */
    const FINE = 512;                    /* in so many steps one light turns into the next */
    const EMPTY = '#211823', HAND = '#3e2420', SHADE = 'rgb(40,24,58)', BLUE = 'rgb(64,88,170)', MOON = [170, 184, 238];      /* EMPTY: outside the map, HAND: of the clock, SHADE: the colour of shadows, BLUE: on snow */
    const WHALE = [['oval', -21, 4, 42, 11, 0, 62]];      /* the room a whale takes, for its shadow */
    const BESIDE = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
    const LAMP = ['#ffd98c', '#f0a04f'];                  /* a lamp in the water, near and far; other lights bring their own two colours */
    const FIRE = Party.COLOURS.map(function (c) { return [1, 3, 5].map(function (i) { return parseInt(c[1].slice(i, i + 2), 16); }); });

    function town(canvas, sheets, index, map) {
        const ctx = canvas.getContext('2d', { alpha: false });
        const extra = function (full) { const c = document.createElement('canvas'); return { canvas: c, ctx: c.getContext('2d', { alpha: !full }) }; };    /* full: no see-through parts */
        const light = extra(true), sky = extra(true), shine = extra(), air = extra(), mask = extra(), pale = extra(), core = extra(), white = extra();
        const pieces = new Map(), bridges = new Map(), shades = new Map(), balls = new Map(), seen = new Map();
        const size = { pixel: 0, w: 1, h: 1, css: 1, left: 0, top: 0 };      /* css: how many CSS pixels an art pixel gets; left, top: where the canvas begins */
        const room = { w: 1, h: 1, dpr: 1, levels: null, low: 0.7 };         /* the window */
        let last = 0, skyOf = null, light0 = { key: '' };      /* for which light the sky is painted; the light of this moment */
        let fresh = 0, rest = 0;                               /* pieces of the ground painted in this picture; pictures since one was painted ahead */

        /* measures the window; gives the size of the pixels in each view */
        function resize() {
            Object.assign(room, { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1 });
            room.levels = Zoom.levels(room.w, room.h, room.dpr, map);
            room.low = stand(Zoom.fit(room.w, room.h, room.dpr, room.levels.normal).h);
            size.pixel = 0;
            return room.levels;
        }

        /* The canvas for this zoom. When it is not a whole number, the canvas is drawn a bit smaller, shows a bit more, and is
           stretched until it fits: only for the short way from one view to the next. */
        function cut(zoom) {
            const whole = Math.max(1, Math.floor(zoom + 1e-6));
            if (whole === size.pixel) return;
            Object.assign(size, Zoom.fit(room.w, room.h, room.dpr, whole));
            [canvas, shine.canvas, air.canvas, light.canvas, sky.canvas].forEach(function (c) { c.width = size.w; c.height = size.h; });
            skyOf = null;
            canvas.style.width = size.w * whole / room.dpr + 'px';
            canvas.style.height = size.h * whole / room.dpr + 'px';
        }
        function lay(zoom, me, cam, raise) {
            const k = zoom / room.dpr, still = zoom === size.pixel, at = still ? { left: 0, top: 0 } : place(me.x, me.y, room.w, room.h, k, size, cam, map, room.low);
            at.top -= raise;
            Object.assign(size, at, { css: k });
            canvas.style.transform = still && !raise ? '' : 'translate(' + at.left.toFixed(2) + 'px,' + at.top.toFixed(2) + 'px) scale(' + zoom / size.pixel + ')';
        }

        /* a picture, with the left upper corner of its thing on x, y */
        function put(to, name, x, y) {
            const p = index.at[name];
            if (p) to.drawImage(sheets[p[6]], p[0], p[1], p[2], p[3], x + p[4], y + p[5], p[2], p[3]);
        }
        /* only a part of it: from column x0 to x1 and from row y0 to y1 of the thing */
        function part(to, name, x, y, x0, x1, y0, y1) {
            const p = index.at[name];
            if (!p) return;
            const a = Math.max(x0, p[4]), b = Math.min(x1, p[4] + p[2]), c = Math.max(y0, p[5]), d = Math.min(y1, p[5] + p[3]);
            if (a < b && c < d) to.drawImage(sheets[p[6]], p[0] + a - p[4], p[1] + c - p[5], b - a, d - c, x + a, y + c, b - a, d - c);
        }

        /* ---------- the ground ---------- */

        /* repeats a picture over an area: wide patterns from the corner of the map, so that they
           fit each other, strips like the curb from the top of the area. Only as far as the piece of ground at px, py goes. */
        function fill(to, name, r, px, py) {
            const p = index.at[name], top = p[3] >= 128 ? 0 : r.y;
            const left = Math.max(r.x, px), high = Math.max(r.y, py), right = Math.min(r.x + r.w, px + PIECE), low = Math.min(r.y + r.h, py + PIECE);
            to.save();
            to.beginPath();
            to.rect(left, high, right - left, low - high);
            to.clip();
            for (let y = top + Math.floor((high - top) / p[3]) * p[3]; y < low; y += p[3]) {
                for (let x = Math.floor(left / p[2]) * p[2]; x < right; x += p[2]) to.drawImage(sheets[p[6]], p[0], p[1], p[2], p[3], x, y, p[2], p[3]);
            }
            to.restore();
        }

        const meets = function (r, x, y, w, h) { return r.x < x + w && r.x + r.w > x && r.y < y + h && r.y + r.h > y; };

        /* the shadow of a thing under this sun: its rows, and the room they take */
        function shadeOf(name, solids, sun) {
            const key = name + ',' + sun.name;
            if (!shades.has(key)) {
                const rows = shade(solids, sun);
                let x = Infinity, y = Infinity, right = -Infinity, low = -Infinity;
                rows.forEach(function (r) { x = Math.min(x, r[0]); y = Math.min(y, r[1]); right = Math.max(right, r[0] + r[2]); low = Math.max(low, r[1] + 1); });
                shades.set(key, { rows: rows, x: x, y: y, w: right - x, h: low - y });
            }
            return shades.get(key);
        }

        /* Paints shadows on an area of w x h: all of them together first, so that two are never darker than one. Then
           with a soft edge: a pale one that is a pixel wider and a dark one that is a pixel narrower on every side. */
        function soften(to, x, y, w, h, sun, snow, paint) {
            const strong = sun.strength, edge = strong * 0.53;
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

        function whaleShade(sun, snow) {
            const key = 'whale,' + sun.name + ',' + snow;
            if (!balls.has(key)) {
                const s = shadeOf('whale', WHALE, sun), made = extra();
                made.canvas.width = s.w + 4;
                made.canvas.height = s.h + 4;
                made.ctx.translate(2 - s.x, 2 - s.y);
                soften(made.ctx, s.x - 2, s.y - 2, s.w + 4, s.h + 4, sun, snow, function (m) { s.rows.forEach(function (r) { m.fillRect(r[0], r[1], r[2], 1); }); });
                balls.set(key, { canvas: made.canvas, x: s.x - 2, y: s.y - 2 });
            }
            return balls.get(key);
        }

        /* the shadows of all things that fall on this area */
        function paintShades(to, x, y, w, h, sun, snow) {
            soften(to, x, y, w, h, sun, snow, function (m) {
                map.things.forEach(function (t) {
                    if (!index.solids[t.art]) return;
                    const s = shadeOf(t.art, index.solids[t.art], sun);
                    if (meets({ x: t.x + s.x, y: t.y + s.y, w: s.w, h: s.h }, x, y, w, h)) s.rows.forEach(function (r) { m.fillRect(t.x + r[0], t.y + r[1], r[2], 1); });
                });
            });
        }

        /* Snow on a piece of the ground, except on the ways that somebody shovelled (map.shovelled). Beside them lies a
           bank: high and light on top, and dark where it goes down to the way in front of it. */
        function paintSnow(to, x0, y0, areas) {
            const N = PIECE, WAVE = 9, c = white.ctx;
            white.canvas.width = white.canvas.height = N;
            c.translate(-x0, -y0);
            areas.forEach(function (r) { fill(c, r.art, r, x0, y0); });
            c.setTransform(1, 0, 0, 1, 0, 0);
            const cut = c.createImageData(N, N), bank = c.createImageData(N, N), high = new Float32Array(N * (N + 4));
            let ways = false;
            /* How high the bank is on every spot; below 0: the way. Only near the edge of a way that takes a real look:
               blocks of 8 that are further in or out than their own size are all way or all snow. */
            const B = 8, SURE = B * 0.75;
            for (let by = 0; by < N + 4; by += B) for (let bx = 0; bx < N; bx += B) {
                const middle = map.shovelled(x0 + bx + B / 2, y0 + by + B / 2), all = middle > WAVE + 1 + SURE ? -99 : middle < -14 - SURE ? 99 : 0;
                if (all < 8) ways = true;
                for (let y = by; y < Math.min(N + 4, by + B); y++) for (let x = bx; x < bx + B; x++) {
                    const d = all ? 0 : map.shovelled(x0 + x, y0 + y);
                    high[y * N + x] = all || (d > WAVE + 1 ? -99 : d < -14 ? 99 : hills(x0 + x, y0 + y, 12) * 7 + hills(x0 + x + 50, y0 + y, 5) * 2 - 2 - d);
                }
            }
            if (ways) {
                /* a whole pixel at once: red, green, blue and how solid */
                const over = new Uint32Array(bank.data.buffer), away = new Uint32Array(cut.data.buffer), tone = SNOW.map(function (s) { return (s[0] | s[1] << 8 | s[2] << 16 | 255 << 24) >>> 0; }), thin = (tone[0] & 0xffffff | 130 << 24) >>> 0;
                for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
                    const i = y * N + x, v = high[i];
                    if (v < 0) { away[i] = tone[0]; if ((y > 1 && high[i - 2 * N] >= 0) || (x && high[i - 1] >= 0)) over[i] = thin; continue; }
                    if (v > 8 || (v > 6.5 && NOISE(x0 + x >> 1, y0 + y >> 1) < 0.6)) continue;
                    over[i] = tone[high[i + N] < 0 ? 1 : high[i + 3 * N] < 0 ? 2 : v > 2 && v < 5 ? 5 : 4];
                }
                const lay = function (d, how) { mask.canvas.width = mask.canvas.height = N; mask.ctx.putImageData(d, 0, 0); c.globalCompositeOperation = how; c.drawImage(mask.canvas, 0, 0); };
                lay(cut, 'destination-out');
                lay(bank, 'source-over');
            }
            to.drawImage(white.canvas, x0, y0);
        }

        const setOf = function (sun, snow) { return sun.name + (snow ? ' snow ' : ' '); }, keyOf = function (px, py, sun, snow) { return setOf(sun, snow) + px + ',' + py; };
        function piece(px, py, sun, snow) {
            const key = keyOf(px, py, sun, snow);
            let one = pieces.get(key);
            if (one) { pieces.delete(key); pieces.set(key, one); return one; }
            const made = extra(), to = made.ctx, x = px * PIECE, y = py * PIECE;
            fresh++;
            made.canvas.width = made.canvas.height = PIECE;
            to.translate(-x, -y);
            const here = function (r) { return meets(r, x, y, PIECE, PIECE); };
            map.ground.filter(here).forEach(function (g) { fill(to, g.art, g, x, y); });
            map.floors.filter(here).forEach(function (f) { part(to, f.art, f.x, f.y, 0, f.w, 0, f.h); });
            if (snow) paintSnow(to, x, y, map.snow.filter(here));
            (snow ? map.drifts : []).concat(map.marks).forEach(function (m) {
                if (snow && m.wild) return;
                put(to, m.art, m.x, m.y);
                if (snow) put(to, m.art + '.snow', m.x, m.y);
            });
            paintShades(to, x - 2, y - 2, PIECE + 4, PIECE + 4, sun, snow);
            pieces.set(key, made.canvas);
            if (pieces.size > KEEP) pieces.delete(pieces.keys().next().value);
            return made.canvas;
        }

        /* suns: [[sun, how much of it there is], ...]. The second one lies over the first: its pieces may come one by one as long as you hardly see them. */
        function paintGround(cam, suns, next, snow) {
            ctx.fillStyle = EMPTY;
            ctx.fillRect(0, 0, size.w, size.h);
            const x0 = Math.max(0, Math.floor(cam.x / PIECE)), y0 = Math.max(0, Math.floor(cam.y / PIECE));
            const x1 = Math.min(Math.ceil(map.w / PIECE), Math.ceil((cam.x + size.w) / PIECE)), y1 = Math.min(Math.ceil(map.h / PIECE), Math.ceil((cam.y + size.h) / PIECE));
            fresh = 0;
            suns.forEach(function (s, i) {
                ctx.globalAlpha = i ? s[1] : 1;
                for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) {
                    if (i && s[1] < 0.25 && fresh && !pieces.has(keyOf(px, py, s[0], snow))) continue;
                    ctx.drawImage(piece(px, py, s[0], snow), px * PIECE - cam.x, py * PIECE - cam.y);
                }
            });
            ctx.globalAlpha = 1;
            if (!fresh && ++rest >= REST) { rest = 0; paintAhead(cam, suns.map(function (s) { return s[0]; }).concat(next || []), snow); }
        }

        /* One more piece of the ground that you don't see yet, the closest first: so it is ready when you walk there, zoom
           out or when the sun moves on. When all are there, those of the last sun can go. */
        function paintAhead(cam, suns, snow) {
            const x = (cam.x + size.w / 2) / PIECE - 0.5, y = (cam.y + size.h / 2) / PIECE - 0.5;
            const missing = suns.some(function (sun) {
                let best = null, least = Infinity;
                for (let py = 0; py * PIECE < map.h; py++) for (let px = 0; px * PIECE < map.w; px++) {
                    const far = Math.hypot(px - x, py - y);
                    if (far < least && !pieces.has(keyOf(px, py, sun, snow))) { least = far; best = [px, py]; }
                }
                if (best) piece(best[0], best[1], sun, snow);
                return best;
            });
            if (missing) return;
            pieces.forEach(function (one, key) { if (!suns.some(function (sun) { return key.replace(/\d.*/, '') === setOf(sun, snow); })) pieces.delete(key); });
        }

        /* the bridge, with the shadows of what stands on it */
        function paintDecks(cam, suns, snow) {
            map.decks.forEach(function (d, i) { if (meets(d, cam.x, cam.y, size.w, size.h)) suns.forEach(function (s, n) {
                const key = i + s[0].name + snow;
                if (!bridges.has(key)) {
                    const made = extra(), over = extra();
                    [made, over].forEach(function (m) { m.canvas.width = d.w; m.canvas.height = d.h; m.ctx.translate(-d.x, -d.y); });
                    put(made.ctx, d.art, d.x, d.y);
                    if (snow) put(made.ctx, d.art + '.snow', d.x, d.y);
                    paintShades(over.ctx, d.x, d.y, d.w, d.h, s[0], snow);
                    made.ctx.globalCompositeOperation = 'source-atop';
                    made.ctx.drawImage(over.canvas, d.x, d.y);
                    bridges.set(key, made.canvas);
                }
                ctx.globalAlpha = n ? s[1] : 1;
                ctx.drawImage(bridges.get(key), d.x - cam.x, d.y - cam.y);
            }); });
            ctx.globalAlpha = 1;
        }

        function paintRings(cam, now, calm) {
            rings(now, map.water, calm).forEach(function (r) {
                const rows = Math.max(1, Math.round(r.r * 0.42));
                if (!meets({ x: r.x - 20, y: r.y - 9, w: 40, h: 18 }, cam.x, cam.y, size.w, size.h)) return;
                ctx.globalAlpha = 0.75 * r.strength;
                ctx.fillStyle = '#9fdad6';
                for (let y = -rows; y <= rows; y++) {
                    const out = Math.round(r.r * Math.sqrt(1 - y * y / (rows + 0.5) / (rows + 0.5))), next = Math.abs(y) === rows ? 0 : Math.round(r.r * Math.sqrt(1 - (Math.abs(y) + 1) * (Math.abs(y) + 1) / (rows + 0.5) / (rows + 0.5)));
                    const w = Math.max(1, out - next);
                    ctx.fillRect(r.x - out - cam.x, r.y + y - cam.y, w, 1);
                    ctx.fillRect(r.x + out - w - cam.x, r.y + y - cam.y, w, 1);
                }
            });
            ctx.globalAlpha = 1;
        }

        function paintWater(cam, now) {
            const r = map.water, top = r.y - cam.y, p = index.at['water' + Math.floor(now / 170) % index.waves];
            if (top >= size.h) return;
            for (let y = top; y < Math.min(size.h, top + r.h); y += p[3]) {
                const high = Math.min(p[3], top + r.h - y);
                for (let x = Math.floor(cam.x / p[2]) * p[2] - cam.x; x < size.w; x += p[2]) ctx.drawImage(sheets[p[6]], p[0], p[1], p[2], high, x, y, p[2], high);
            }
        }

        /* ---------- things and whales ---------- */

        /* parts: what is wide and round comes in columns, see fronts(). with: what is drawn right on top of it */
        const things = map.things.map(function (t, i) {
            const box = index.size[t.art], cut = fronts(index.solids[t.art] || [], box[0]), over = map.tops.filter(function (o) { return o.x === t.x && o.on === t.y; });
            return Object.assign({ key: i, box: box, parts: cut.length > 1 ? cut : null, with: over, tall: over.reduce(function (h, o) { return Math.max(h, index.size[o.art][1]); }, box[1]) }, t);
        });
        /* Strings of lights hang on one of those things, right in front of it, and birds sit on them. host: which one, because they get see-through together with it. */
        const sits = function (s) {
            const host = things.find(function (t) { return s.on - t.y >= 0 && s.on - t.y < 3 && s.x >= t.x && s.x < t.x + t.box[0] && s.y > t.y - t.box[1] - 3; });
            return { art: s.art, x: s.x, y: s.on, foot: s.y, box: index.size[s.art], host: host && host.key };
        };
        const still = things.flatMap(function (t) { return t.parts ? t.parts.map(function (p) { return Object.assign({}, t, { y: t.y + p.y, foot: t.y, spans: [[p.x, p.x + p.w]] }); }) : [t]; });

        /* A bird of this moment. In the air it gets more and more in front of everything. Its height above the ground
           goes into its row, its shadow stays below. */
        const perches = new Map();
        function birdOf(b, pose) {
            const name = pose(b), box = index.size[name.replace(/R$/, '')], left = Math.round(b.x - box[0] / 2);
            if (!perches.has(b)) perches.set(b, b.on > b.y ? sits({ art: name, x: b.home, y: b.y, on: b.on }).host : undefined);
            return { bird: b, art: name, x: left, y: b.on + 2 * b.high, foot: Math.round(b.y - b.high), box: box, host: b.state === 'sit' ? perches.get(b) : undefined };
        }
        const strings = map.garlands.map(function (g) { return Object.assign(sits(g), { shines: true, winter: g.winter }); });

        const FLOATS = ['boat', 'rowboat', 'boatLights'];              /* the water lifts them */
        const footOf = function (t) { return t.foot === undefined ? t.y : t.foot; };
        function whereTop(t, now, calm) { return footOf(t) - t.box[1] + (FLOATS.includes(t.art) && !calm ? Math.round(Math.sin(now / 1300 + t.x)) : 0); }

        /* the row where the feet of a whale are drawn: on steps it stands higher */
        const feet = function (w) { return Math.round(w.y - (w.up || 0)); };

        /* the room something takes up on the map */
        function around(o) {
            if (o.whale) return { x: o.whale.x - 60, y: feet(o.whale) - 110, w: 120, h: 116 };
            const high = o.tall || o.box[1], s = o.spans, x0 = s ? s[0][0] : 0, x1 = s ? s[s.length - 1][1] : o.box[0];
            return { x: o.x + x0 - 3, y: footOf(o) - high - 2, w: x1 - x0 + 6, h: high + 4 };
        }

        /* the name of the picture that a thing shows on top of itself now, or with "swap" instead of itself */
        function moving(t, now, calm) {
            const m = index.moves[t.art];
            if (!m) return '';
            const n = calm ? 0 : Math.floor(now / m.ms) % m.n;
            return n ? t.art + '.' + n : '';
        }

        function drawThing(to, t, cam, scene, lit) {
            const x = t.x - cam.x, y = whereTop(t, scene.now, scene.calm) - cam.y, m = index.moves[t.art] || {};
            const other = moving(t, scene.now, scene.calm), night = lit && !t.shines;
            const lay = function (name) { layer(to, t, name, x, y, scene); };
            if (night) { lay(t.art + '.lit'); if (other && m.lit) lay(other); }
            else {
                if (!other || !m.swap) lay(t.art);
                if (other) lay(other);
                if (scene.snow) lay(t.art + '.snow');
            }
            if (index.clocks[t.art] && scene.clock) drawClock(to, index.clocks[t.art], x, y, scene.clock);
            if (t.with) t.with.forEach(function (o) {
                const its = moving(o, scene.now, scene.calm) || o.art;
                layer(to, t, its, x, footOf(t) - index.size[o.art][1] - cam.y, scene);
            });
        }

        /* one picture of a thing: whole, only some columns of it, or with its rows bent by the wind */
        function layer(to, t, name, x, y, scene) {
            const high = index.sway[t.art];
            if (!index.at[name]) return;
            if (t.spans) { t.spans.forEach(function (s) { part(to, name, x, y, s[0], s[1], 0, 9999); }); return; }
            if (!high || scene.calm) { put(to, name, x, y); return; }
            let from = 0, bend = sway(t.art, high, 0, scene.now, t.x, false);
            for (let r = 4; r < high; r += 4) {
                const b = sway(t.art, high, r, scene.now, t.x, false);
                if (b === bend) continue;
                part(to, name, x + bend, y, -99, 9999, from, r);
                from = r;
                bend = b;
            }
            part(to, name, x + bend, y, -99, 9999, from, bend ? high : 9999);
            if (bend) part(to, name, x, y, -99, 9999, high, 9999);
        }

        /* the hands of a clock on its face, drawn again every minute */
        let dial = null, time = '';
        function drawClock(to, c, x, y, clock) {
            const N = c[3] + 2;
            if (time !== clock.hour + ':' + clock.minute) {
                time = clock.hour + ':' + clock.minute;
                dial = extra();
                dial.canvas.width = dial.canvas.height = 2 * N + 1;
                const h = hands(clock.hour, clock.minute, c[2], c[3]);
                dial.ctx.fillStyle = HAND;
                h.hour.concat(h.minute).forEach(function (p) { dial.ctx.fillRect(N + p[0], N + p[1], 1, 1); });
                dial.ctx.fillRect(N - 2, N - 1, 5, 3);
                dial.ctx.fillRect(N - 1, N - 2, 3, 5);
                dial.ctx.fillStyle = '#e0b04e';
                dial.ctx.fillRect(N - 1, N - 1, 2, 2);
            }
            to.drawImage(dial.canvas, x + c[0] - N, y + c[1] - N);
        }

        /* columns of one thing with nothing between them are drawn at once */
        function together(list) {
            const out = [];
            list.forEach(function (o) {
                const last = out[out.length - 1];
                if (!o.spans || !last || !last.spans || last.key !== o.key) { out.push(o.spans ? Object.assign({}, o, { spans: o.spans.slice() }) : o); return; }
                last.spans.push(o.spans[0]);
            });
            out.forEach(function (o) {
                if (!o.spans) return;
                o.spans.sort(function (a, b) { return a[0] - b[0]; });
                o.spans = o.spans.reduce(function (l, s) { const e = l[l.length - 1]; if (e && e[1] === s[0]) e[1] = s[1]; else l.push([s[0], s[1]]); return l; }, []);
            });
            return out;
        }

        /* the smoke of a chimney: puffs that rise, drift away and grow thin */
        function drawSmoke(to, c, cam, now, calm) {
            for (let i = 0; i < 6; i++) {
                const age = ((now * (calm ? 0.5 : 1) / 5400 + i / 6 + c.late) % 1), k = Math.min(3, Math.floor(age * 5));
                const p = index.at['puff' + k], x = c.x + 26 * age * age + 3 * Math.sin(age * 7 + i), y = c.y - 46 * age;
                to.globalAlpha = Math.min(1, (1 - age) * 1.3);
                to.drawImage(sheets[p[6]], p[0], p[1], p[2], p[3], Math.round(x - p[2] / 2) - cam.x, Math.round(y - p[3]) - cam.y, p[2], p[3]);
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

        /* where a light is now: some wander round, l.roam: [how far to the sides, up and down, ms for one round, where it begins] */
        function spotOf(l, now, calm) {
            if (!l.roam) return l;
            const turn = 2 * Math.PI * ((calm ? 0 : now / l.roam[2]) + l.roam[3]);
            return { x: l.x + l.roam[0] * Math.sin(turn), y: l.y + l.roam[1] * Math.sin(2 * turn + 1) };
        }

        function paintLight(cam, look, whales, scene, fire) {
            const to = light.ctx;
            if (skyOf !== look) paintSky(look);
            to.drawImage(sky.canvas, 0, 0);
            if (look.soft) whales.forEach(function (o) { shed(to, cam, MOON, o.whale.x, feet(o.whale) - 34, 58, 66, look.soft, true); });
            map.lights.forEach(function (l) { const p = spotOf(l, scene.now, scene.calm); shed(to, cam, l.colour, p.x, p.y, l.rx, l.ry, l.strength * look.dark, true); });
            /* fireworks light up the ground below them */
            fire.forEach(function (b) { shed(to, cam, FIRE[b.colour], b.x, b.y + 60, 230, 160, 0.75 * Party.glow(b) * look.dark, true); });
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
           scene: { now: ms, look: from sky.js or just a name like 'day', snow: yes or no, calm: less motion, zoom: from zoom.js,
                    me: the player, or null at the entrance, eye: where the camera looks when that is not at the player,
                    raise: CSS pixels, so far up the whole picture lies: only while something covers the lower part of the window,
                    whales: everybody, prints: footprints, clock: { hour, minute },
                    birds: from game.js, pose: which picture a bird shows, party: from party.js, or null,
                    over: (ctx, cam, bright) => what lies over all things and whales, or nothing; bright: once more, on top of the dark }
           a whale: { x, y, view, move, ms, whale: from whale-art.js } */

        /* the light of this moment: all numbers from mix(), and the shadows and the glitter of one or two looks with how
           much there is of each: suns and glitters, [[what, 0 to 1], ...] */
        function lightOf(look) {
            const l = typeof look === 'string' ? { from: look, to: look, k: 0 } : look, k = Math.round(l.k * FINE) / FINE, key = l.from + ' ' + l.to + ' ' + k;
            if (light0.key !== key) {
                const a = LOOKS[l.from], b = LOOKS[l.to], both = k > 0 && k < 1;
                const two = function (of) { const v = of(a, l.from), w = of(b, l.to); return both && v !== w ? [[v, 1 - k], [w, k]] : [[k < 1 ? v : w, 1]]; };
                light0 = Object.assign(mix(l.from, l.to, k), { key: key, suns: two(function (one) { return one.sun; }), glitters: two(function (one, name) { return name; }) });
            }
            light0.next = l.next ? LOOKS[l.next].sun : null;
            return light0;
        }

        function paintFire(cam, fire, calm) {
            let colour = '';
            ctx.globalCompositeOperation = 'lighter';
            fire.forEach(function (b) { shed(ctx, cam, FIRE[b.colour], b.x, b.y, 120, 120, 0.42 * Party.glow(b), true); });
            ctx.globalCompositeOperation = 'source-over';
            fire.forEach(function (b) {
                Party.fly(b, calm, function (x, y, wide, dark, which, strength) {
                    const c = Party.COLOURS[which][dark];
                    if (c !== colour) { ctx.fillStyle = c; colour = c; }
                    ctx.globalAlpha = strength;
                    ctx.fillRect(Math.round(x) - cam.x, Math.round(y) - cam.y, wide, wide);
                }, fire.length);
            });
            ctx.globalAlpha = 1;
        }

        function paint(scene) {
            const zoom = scene.zoom || room.levels.normal, now = scene.now;
            cut(zoom);
            const eye = scene.eye || scene.me, look = lightOf(scene.look), cam = camera(eye.x, eye.y, size.w, size.h, map, room.low);
            lay(zoom, eye, cam, scene.raise || 0);
            view.cam = cam;
            const past = Math.max(0, Math.min(100, now - last));
            last = now;
            ctx.imageSmoothingEnabled = false;
            paintGround(cam, look.suns, look.next, scene.snow);
            paintWater(cam, now);
            paintRings(cam, now, scene.calm);
            paintDecks(cam, look.suns, scene.snow);

            if (scene.snow) {
                scene.prints.list.forEach(function (p) {
                    ctx.globalAlpha = scene.prints.strength(p, now);
                    put(ctx, 'print', Math.round(p.x) - 5 - cam.x, Math.round(p.y) - 4 - cam.y);
                });
                ctx.globalAlpha = 1;
            }
            look.suns.forEach(function (s) {
                const under = whaleShade(s[0], scene.snow);
                ctx.globalAlpha = s[1];
                scene.whales.forEach(function (w) { ctx.drawImage(under.canvas, Math.round(w.x) + under.x - cam.x, feet(w) + under.y - cam.y); });
            });

            const birds = scene.birds.filter(function (b) { return b.state !== 'away'; }).map(function (b) { return birdOf(b, scene.pose); });
            /* a pigeon on the ground has a small shadow, that stays there when it flies up */
            const strength = look.suns.reduce(function (sum, s) { return sum + s[0].strength * s[1]; }, 0);
            ctx.fillStyle = scene.snow ? BLUE : SHADE;
            birds.forEach(function (o) {
                const b = o.bird, half = b.high ? 4 : 6;
                if (b.on > b.y || b.high > 60) return;
                ctx.globalAlpha = strength * (1 - b.high / 60);
                ctx.fillRect(Math.round(b.x) - half + 1 - cam.x, b.y - 2 - cam.y, 2 * half, 1);
                ctx.fillRect(Math.round(b.x) - half + 2 - cam.x, b.y - 1 - cam.y, 2 * half, 1);
            });
            ctx.globalAlpha = 1;

            /* who is on the screen, from the back to the front */
            const seenNow = function (o) { return meets(around(o), cam.x, cam.y, size.w, size.h); };
            const smoke = map.chimneys.filter(function (c) { return meets({ x: c.x - 20, y: c.y - 70, w: 80, h: 80 }, cam.x, cam.y, size.w, size.h); });
            const list = together(order(still.filter(seenNow).concat(strings.filter(function (s) { return (scene.snow || !s.winter) && seenNow(s); }), birds.filter(seenNow), scene.whales.map(function (w) { return { whale: w, y: w.y }; }).filter(seenNow), smoke.map(function (c) { return { smoke: c, y: c.on }; }))));

            /* something big in front of the player gets see-through */
            const me = scene.me, done = new Map();
            const through = function (t) {
                if (done.has(t.key)) return done.get(t.key);              /* the other columns of the same thing */
                if (t.key === undefined) return seen.has(t.host) ? seen.get(t.host) : 1;
                if (t.box[0] < 100 || !me) return 1;
                const hides = footOf(t) > me.y && !FLOATS.includes(t.art) && me.x > t.x + 14 && me.x < t.x + t.box[0] - 14 && me.y - 50 > footOf(t) - t.box[1];
                const was = seen.has(t.key) ? seen.get(t.key) : 1, is = hides ? Math.max(0.5, was - past / 400) : Math.min(1, was + past / 400);
                seen.set(t.key, is);
                done.set(t.key, is);
                return is;
            };

            const each = function (to, o, part) {
                if (o.whale) {
                    const w = o.whale;
                    const hit = now - w.shook, shake = hit >= 0 && hit < 300 ? [2, -2, 2, -1, 1, -1][Math.floor(hit / 50)] : 0;      /* a snowball, see snow.js */
                    w.whale[part || 'draw'](to, w.view, w.move, w.ms, Math.round(w.x) + shake, feet(w), 1, now);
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

            if (scene.over) scene.over(ctx, cam);                    /* snowballs in the air, see snow.js: before the light, so they get dark at night too */

            const fire = scene.party ? Party.bursts(scene.party.ms, { x: cam.x, y: cam.y, w: size.w, h: size.h }, scene.calm) : [];
            if (look.dark) {
                const whales = list.filter(function (o) { return o.whale; });
                whales.forEach(function (o) { const w = o.whale; o.lights = w.whale.lights(w.view, w.move, w.ms, Math.round(w.x), feet(w), now); });
                paintLight(cam, look, whales, scene, fire);
                if (look.glow) paintGlow(list, cam, look, scene, each, whales);
                paintShine(list, cam, look, scene, each, whales);
            }

            if (scene.over && look.dark) scene.over(ctx, cam, true);
            if (fire.length) paintFire(cam, fire, scene.calm);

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
        function paintGlitter(to, cam, look, now) {
            const step = Math.floor(now / BLINK);
            if (map.water.y - cam.y >= size.h) return;
            look.glitters.forEach(function (g) {
                const spot = map.glitter[g[0]];
                if (!spot || spot.x + 1.1 * spot.wide < cam.x || spot.x - 1.1 * spot.wide > cam.x + size.w) return;
                sparks(now, map.water, spot).forEach(function (s) {
                    to.fillStyle = LOOKS[g[0]].glitter[s.tone];
                    to.globalAlpha = s.strength * g[1];
                    to.fillRect(s.x - cam.x, s.y - cam.y, s.w, 1);
                });
            });
            map.mirrors.forEach(function (m, k) {
                if (m[0] + 20 < cam.x || m[0] - 20 > cam.x + size.w) return;
                for (let y = 0; y < m[3]; y += 2) {
                    const far = y / m[3], sway = Math.sin(y * 0.55 - step * 0.5 + k), wide = Math.round(m[2] * (1 - 0.45 * far) * (0.72 + 0.28 * Math.sin(y * 1.7 + step * 0.37 + k)));
                    to.globalAlpha = 0.85 * (1 - far) * look.dark;
                    to.fillStyle = (m[4] || LAMP)[far < 0.35 ? 0 : 1];
                    to.fillRect(Math.round(m[0] + sway * (1.5 + 4 * far) - wide / 2) - cam.x, m[1] + y - cam.y, wide, 1);
                }
            });
            to.globalAlpha = 1;
        }

        /* how much lamps light up a whale, from 0 to 1 */
        function lampsAt(w, scene) {
            return map.lights.reduce(function (most, l) {
                const p = spotOf(l, scene.now, scene.calm), dx = (w.x - p.x) / l.rx, dy = (feet(w) - 20 - p.y) / l.ry, d = dx * dx + dy * dy;
                return d < 1 ? Math.max(most, l.strength * (1 - d)) : most;
            }, 0);
        }

        /* A soft glow around whales in the dark, like moonlight: the darker the whale, the stronger, and weaker near a lamp.
           It lies on what is behind them, but never on a whale: they are all cut out again, so that black stays black. */
        function paintGlow(list, cam, look, scene, each, whales) {
            const to = air.ctx, lit = [];
            let made = false, x0 = size.w, y0 = size.h, x1 = 0, y1 = 0;      /* where on the screen there is any glow */
            to.clearRect(0, 0, size.w, size.h);
            to.imageSmoothingEnabled = false;
            list.forEach(function (o) {
                if (o.smoke) return;
                if (o.whale) {
                    if (!o.whale.whale.glows()) { if (made) return; made = true; }
                    to.save();
                    to.translate(-cam.x, -cam.y);
                    to.globalAlpha = look.glow * o.whale.whale.needs * (1 - 0.5 * lampsAt(o.whale, scene));
                    each(to, o, 'glow');
                    to.restore();
                    const r = around(o), l = { x: Math.floor(r.x) - 12, y: r.y - 12, w: r.w + 24, h: r.h + 24 };
                    lit.push(l);
                    x0 = Math.min(x0, Math.max(0, l.x - cam.x)); x1 = Math.max(x1, Math.min(size.w, l.x + l.w - cam.x));
                    y0 = Math.min(y0, Math.max(0, l.y - cam.y)); y1 = Math.max(y1, Math.min(size.h, l.y + l.h - cam.y));
                    return;
                }
                const r = around(o);
                if (!lit.some(function (l) { return meets(l, r.x, r.y, r.w, r.h); })) return;
                to.globalCompositeOperation = 'destination-out';
                to.globalAlpha = o.alpha;
                each(to, o);
                to.globalAlpha = 1;
                to.globalCompositeOperation = 'source-over';
            });
            if (x1 <= x0 || y1 <= y0) return;
            to.save();
            to.translate(-cam.x, -cam.y);
            to.globalCompositeOperation = 'destination-out';
            whales.forEach(function (o) { each(to, o, 'shape'); });
            to.restore();
            ctx.globalCompositeOperation = 'lighter';
            ctx.drawImage(air.canvas, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
            ctx.globalCompositeOperation = 'source-over';
        }

        /* what the dark does not reach: lit windows, lamps, fire, lasers. What stands in front of them still hides
           them: its shape is cut out again, but only where something shines, because most things hide nothing. */
        function paintShine(list, cam, look, scene, each, whales) {
            const to = shine.ctx, lit = [{ x: map.water.x, y: map.water.y, w: map.water.w, h: map.water.h }];
            const hides = function (r) { return lit.some(function (l) { return meets(l, r.x, r.y, r.w, r.h); }); };
            to.clearRect(0, 0, size.w, size.h);
            to.imageSmoothingEnabled = false;
            paintGlitter(to, cam, look, scene.now);
            to.globalCompositeOperation = 'destination-out';
            map.decks.forEach(function (d) { put(to, d.art, d.x - cam.x, d.y - cam.y); });
            to.globalCompositeOperation = 'source-over';
            list.forEach(function (o) {
                if (o.smoke) return;
                const r = around(o), cut = hides(r);
                if (o.whale) {
                    to.save();
                    to.translate(-cam.x, -cam.y);
                    if (cut) { to.globalCompositeOperation = 'destination-out'; each(to, o); to.globalCompositeOperation = 'source-over'; }
                    if (look.body) { to.globalAlpha = look.body; each(to, o); to.globalAlpha = 1; }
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
            if (look.mist) {
                ctx.globalAlpha = look.mist;
                ctx.drawImage(ball(look.haze, 64, 64), -size.w * 0.7, -size.h * 0.8, size.w * 1.5, size.h * 1.6);
            }
            map.lights.forEach(function (l) { if (l.glow) shed(ctx, cam, l.colour, l.x, l.y, l.rx, l.ry, l.glow * 0.4 * look.dark, true); });
            whales.forEach(function (o) { o.lights.forEach(function (l) { shed(ctx, cam, l.colour, l.x, l.y, l.r, l.r, l.strength * 0.3 * look.dark); }); });
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = 1;
        }

        /* low(): how low the player stands, as a part of the height of the window */
        const view = { size: size, cam: { x: 0, y: 0 }, low: function () { return room.low; }, resize: resize, paint: paint };
        return view;
    }

    return { LOOKS: LOOKS, mix: mix, stand: stand, camera: camera, stroll: stroll, place: place, order: order, fronts: fronts, sway: sway, hands: hands, rings: rings, sparks: sparks, shade: shade, flakes: flakes, town: town };
});
