/* ============================================================
   Whale Royale — the 46 outfits.

   Each one is a few garment shapes from the model, plus what is
   printed on them. Above the waist they follow the OG whales' art,
   below it the Pixel Whales'.

       wear    which shapes: long / short / tank, trousers / shorts /
               skirt / mini, round the neck: collar / shawl / cowl /
               rollneck / hood, and extras (bow, cape, pack, pearls...)
       top, legs, trim    their colours
       neck    the collar's colour, or neck(p) to print it, in metres:
               x from the front (0) round to the back (0.85), z from
               the neck (0) down to its edge (-0.2)
       print(p)           drawn on top, in metres on the whale's chest:
                          x from the middle, z up. Legs are below 0.42.

   p draws on the front and the back unless it's inside p.front().
   The whale's right, where the art shows its badges, is -x.
   ============================================================ */

(function (root) {
    'use strict';
    const R = root.Royale = root.Royale || {};

    const WIDE = 2.1, TALL = 2.8;       /* metres across the picture: the front, below it the back, then the strip for collars */
    const INK = '#131318';

    function pen(g, back) {
        function path(pts) { g.beginPath(); pts.forEach(function (a, i) { if (i) g.lineTo(a[0], a[1]); else g.moveTo(a[0], a[1]); }); }
        const p = {
            back: back,
            box: function (x0, z0, x1, z1, c) { g.fillStyle = c; g.fillRect(x0, z0, x1 - x0, z1 - z0); },
            poly: function (pts, c) { path(pts); g.closePath(); g.fillStyle = c; g.fill(); },
            line: function (pts, c, w) { path(pts); g.strokeStyle = c; g.lineWidth = w || 0.014; g.lineCap = g.lineJoin = 'round'; g.stroke(); },
            dot: function (x, z, r, c) { g.beginPath(); g.arc(x, z, r, 0, 7); g.fillStyle = c; g.fill(); },
            oval: function (x, z, a, b, turn, c) { g.beginPath(); g.ellipse(x, z, a, b, turn, 0, 7); g.fillStyle = c; g.fill(); },
            ring: function (x, z, r, c, w) { g.beginPath(); g.arc(x, z, r, 0, 7); g.strokeStyle = c; g.lineWidth = w; g.stroke(); },
            text: function (s, x, z, size, c, turn) { g.save(); g.translate(x, z); g.rotate(turn || 0); g.scale(0.01, -0.01); g.font = '400 ' + size * 100 + 'px "Lilita One", "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(s, 0, 0); g.restore(); },
            /* only inside this shape */
            within: function (pts, fn) { g.save(); path(pts); g.closePath(); g.clip(); fn(p); g.restore(); },
            /* bare skin: a neckline, a rip */
            bare: function (pts) { g.save(); g.globalCompositeOperation = 'destination-out'; path(pts); g.closePath(); g.fill(); g.restore(); },
            front: function (fn) { if (!back) fn(p); },
            sides: function (fn) { fn(1); fn(-1); },
            /* the same little picture all over, shuffled a bit */
            scatter: function (x0, z0, x1, z1, gap, fn) {
                let n = 0;
                for (let z = z0; z < z1; z += gap) for (let x = x0 + (n % 2) * gap / 2; x < x1; x += gap) { n++; fn(x + Math.sin(n * 12.9) * gap * 0.18, z + Math.sin(n * 7.3) * gap * 0.18, n); }
            },
            cuffs: function (x, c, w) { p.sides(function (s) { p.box(s * x - w / 2, 0.6, s * x + w / 2, 1.15, c); }); },
            hem: function (c) { p.box(-0.5, 0.425, 0.5, 0.462, c); },
            belt: function (c, buckle) { p.box(-0.5, 0.425, 0.5, 0.475, c); p.front(function () { p.box(-0.04, 0.428, 0.04, 0.472, buckle); }); },
            button: function (x, z, c, r) { p.dot(x, z, (r || 0.016) + 0.006, INK); p.dot(x, z, r || 0.016, c); },
            buttons: function (c, from, to, n) { p.front(function () { for (let i = 0; i < n; i++) p.button(0.020, from + (to - from) * i / (n - 1), c, 0.0125); }); },
            fold: function () { p.front(function () { p.line([[0, 0.98], [0, 0.44]], INK, 0.010); }); },
            /* where the sleeves meet the chest */
            seams: function () { p.front(function () { p.sides(function (s) { p.line([[s * 0.245, 0.80], [s * 0.235, 0.86], [s * 0.245, 0.91]], INK, 0.010); }); }); },
            /* trousers: a fly and pockets */
            jeans: function (c) { p.front(function () { p.line([[0, 0.42], [0, 0.29]], c, 0.010); p.sides(function (s) { p.line([[s * 0.13, 0.42], [s * 0.20, 0.36], [s * 0.29, 0.345]], c, 0.010); }); }); },
            /* a ribbon with an ink edge */
            band: function (l, c, w) { p.line(l, INK, w + 0.018); p.line(l, c, w); },
            /* a jacket over a shirt */
            suit: function (o) {
                p.front(function () {
                    const low = o.low || 0.62;
                    p.poly([[-0.20, 1.1], [0.20, 1.1], [0.012, low], [-0.012, low]], o.shirt);
                    if (o.vest) o.vest();
                    if (o.tie) { const k = [[-0.034, 0.990], [0.034, 0.990], [0.020, 0.945], [0.042, low + 0.07], [0, low + 0.02], [-0.042, low + 0.07], [-0.020, 0.945]]; p.poly(k, o.tie); p.line(k.concat([k[0]]), INK, 0.009); }
                    if (o.open) { p.bare([[-0.075, 1.1], [0.075, 1.1], [0, 0.87]]); p.line([[0, 0.87], [0.006, low]], INK, 0.009); p.button(0.026, 0.80, o.shirt, 0.011); p.button(0.026, 0.72, o.shirt, 0.011); }
                    p.sides(function (s) {
                        const l = [[s * 0.185, 1.1], [s * 0.300, 1.0], [s * 0.215, 0.865], [s * 0.250, 0.835], [s * 0.012, low - 0.01]];
                        p.poly(l, o.lapel);
                        if (o.pattern) p.within(l, o.pattern);
                        p.line(l.slice(1), INK, 0.011);
                        p.line([[s * 0.185, 1.08], l[4]], INK, 0.009);
                    });
                    p.line([[0.006, low], [0.02, 0.44]], INK, 0.011);
                    p.button(0.034, low - 0.05, o.button || o.lapel);
                    p.button(0.038, low - 0.13, o.button || o.lapel);
                    p.sides(function (s) { p.line([[s * 0.13, 0.545], [s * 0.235, 0.56]], INK, 0.010); });
                    if (o.pocket) p.box(0.15, 0.785, 0.225, 0.808, o.pocket);
                });
            },
            /* an open shirt over a T-shirt */
            tee: function (c, a, b) { p.front(function () { const t = [[-a, 1.12], [a, 1.12], [b, 0.43], [-b, 0.43]]; p.poly(t, c); p.line([t[0], t[3]], INK, 0.011); p.line([t[1], t[2]], INK, 0.011); }); }
        };
        return p;
    }

    /* ---------- patterns: fn(p, x0, z0, x1, z1) ---------- */

    function leopard(a, b) { return function (p, x0, z0, x1, z1) { p.scatter(x0, z0, x1, z1, 0.046, function (x, z, n) { p.oval(x, z, 0.020, 0.015, n * 2.1, a); p.oval(x + 0.004, z, 0.009, 0.007, n, b); }); }; }
    const LEOPARD = leopard('#6b3a1c', '#b96c26'), FUR = leopard('#4a4c4e', '#9b9da0');
    function plaid(p, x0, z0, x1, z1) { for (let k = x0 - z1 + z0; k < x1; k += 0.042) { p.line([[k, z0], [k + z1 - z0, z1]], '#211517', 0.014); p.line([[k, z1], [k + z1 - z0, z0]], '#211517', 0.014); } }
    function aloha(p, x0, z0, x1, z1) { p.scatter(x0, z0, x1, z1, 0.115, function (x, z, n) { for (let k = 0; k < 8; k++) { const a = k * 0.785 + n; p.oval(x + Math.cos(a) * 0.030, z + Math.sin(a) * 0.030, 0.024, 0.008, a, n % 3 ? '#cf7fae' : '#a673ae'); } }); }
    function pinstripe(p, x0, z0, x1, z1) { for (let x = x0; x < x1; x += 0.021) p.box(x, z0, x + 0.006, z1, '#d89383'); }
    function tufts(p, x0, z0, x1, z1) { p.scatter(x0, z0, x1, z1, 0.060, function (x, z, n) { p.line([[x - 0.016, z + 0.016], [x, z - 0.014], [x + 0.012, z + 0.012]], n % 3 ? '#4a2a22' : '#85503f', 0.011); }); }
    function sparkle(p, x0, z0, x1, z1) { p.scatter(x0, z0, x1, z1, 0.036, function (x, z, n) { p.dot(x, z, 0.011 + (n % 4) * 0.002, ['#eba9a9', '#f5dcd8', '#e2706b', '#e58f3a', '#b92a30'][(n * 7) % 5]); }); }
    function swirls(p, x0, z0, x1, z1) { for (let z = z0, n = 0; z < z1; z += 0.055, n++) { const l = []; for (let x = x0; x <= x1 + 0.01; x += 0.02) l.push([x, z + 0.016 * Math.sin(x * 26 + n * 0.7)]); p.line(l, '#9b6743', 0.010); } }
    function wide(p, fn) { fn(p, -0.85, 0.425, 0.85, 1.15); }                              /* all over the top */
    function strip(base, fn) { return function (p) { p.box(-0.02, -0.21, 0.87, 0.01, base); fn(p, -0.01, -0.21, 0.86, 0.01); }; }      /* all over the collar */

    /* a glint on gold */
    function star(p, x, z, r) {
        p.line([[x - r, z], [x + r, z]], '#fff6c4', 0.008);
        p.line([[x, z - r], [x, z + r]], '#fff6c4', 0.008);
        p.sides(function (s) { p.line([[x - r * 0.5, z - s * r * 0.5], [x + r * 0.5, z + s * r * 0.5]], '#fff6c4', 0.006); });
        p.dot(x, z, r * 0.32, '#ffffff');
    }

    const OUTFITS = {
        'Actress': { wear: 'tank skirt', top: '#d1393b', legs: '#d1393b', print: function (p) {
            sparkle(p, -0.5, -0.04, 0.5, 1.12);
            p.front(function () { p.bare([[-0.15, 1.15], [0.15, 1.15], [0, 0.85]]); p.line([[-0.155, 1.08], [0, 0.845], [0.155, 1.08]], INK, 0.012); });
        } },
        'Astronaut': { wear: 'long trousers rollneck', top: '#f3f2f1', legs: '#f3f2f1', neck: function (p) { p.box(-0.02, -0.21, 0.87, 0.01, '#e6e5e4'); p.box(-0.02, -0.075, 0.87, -0.062, '#8d8d8e'); p.box(-0.02, -0.135, 0.87, -0.122, '#8d8d8e'); }, print: function (p) {
            p.cuffs(0.70, '#b02c2c', 0.035); p.box(-0.5, 0.05, 0.5, 0.085, '#b02c2c'); p.hem('#c9c8c8'); p.seams();
            p.front(function () {
                p.box(-0.16, 0.60, 0.16, 0.86, INK); p.box(-0.148, 0.612, 0.148, 0.848, '#e8e7e6'); p.box(-0.148, 0.775, 0.148, 0.787, INK); p.box(-0.11, 0.80, -0.02, 0.83, '#a1a1a1'); p.box(0.02, 0.80, 0.11, 0.83, '#a1a1a1'); p.box(-0.11, 0.65, 0.02, 0.75, '#a1a1a1'); p.dot(0.085, 0.72, 0.020, '#b02c2c'); p.dot(0.085, 0.66, 0.020, '#3f87b5');
                p.dot(-0.40, 0.90, 0.066, INK); p.dot(-0.40, 0.90, 0.058, '#b9a032'); p.dot(-0.40, 0.90, 0.043, '#22397a'); p.dot(-0.40, 0.915, 0.013, '#ffffff'); p.box(-0.412, 0.872, -0.388, 0.905, '#ffffff'); p.line([[-0.43, 0.905], [-0.37, 0.892]], '#ffffff', 0.009);
            });
        } },
        'Barista': { wear: 'short shorts skirt collar', top: '#715f96', legs: '#588d3d', under: '#8f4a42', neck: '#715f96', print: function (p) {
            p.box(-0.5, 0.425, 0.5, 0.47, '#588d3d'); p.seams();
            p.front(function () {
                const a = [[-0.215, 0.425], [0.215, 0.425], [0.215, 0.80], [0.145, 0.925], [-0.145, 0.925], [-0.215, 0.80]];
                p.poly(a, '#588d3d'); p.line(a.slice(1).concat([a[0]]), INK, 0.011);
                p.sides(function (s) { p.line([[s * 0.145, 0.925], [s * 0.185, 1.08]], '#588d3d', 0.030); });
                p.box(-0.10, 0.26, 0.12, 0.39, '#34602c');
            });
        } },
        'Basketball': { wear: 'tank shorts', top: '#f3d94e', legs: '#e8a33a', print: function (p) {
            const v = '#3b326f', w = '#fcfaf4', neck = [[-0.20, 1.08], [-0.10, 0.985], [0.10, 0.985], [0.20, 1.08]];
            p.sides(function (s) { const l = [[s * 0.30, 0.74], [s * 0.262, 0.86], [s * 0.250, 1.1]]; p.line(l, w, 0.040); p.line(l, v, 0.016); });
            p.line(neck, w, 0.046); p.line(neck, v, 0.018);
            for (let k = 0; k < 8; k++) p.text('24', Math.cos(k * 0.785) * 0.014, 0.775 + Math.sin(k * 0.785) * 0.014, 0.26, v);
            p.text('24', 0, 0.775, 0.26, w);
            p.sides(function (s) { p.box(s * 0.28 - 0.02, 0, s * 0.28 + 0.02, 0.42, w); });
            p.box(-0.5, 0.145, 0.5, 0.172, v);
        } },
        'Bowler': { wear: 'short trousers collar', top: '#202d52', legs: '#3fb4cf', neck: '#dac045', print: function (p) {
            p.fold(); p.seams(); p.buttons('#e6cf4e', 0.86, 0.50, 4);
            p.front(function () { p.sides(function (s) { p.line([[s * 0.145 - 0.050, 0.775], [s * 0.145 + 0.050, 0.782]], '#e6cf4e', 0.015); p.line([[s * 0.135, 1.0], [s * 0.15, 0.91], [0, 0.885]], INK, 0.010); }); });
            p.jeans('#2a7f94');
        } },
        'Bullet Proof': { wear: 'tank trousers', top: '#172328', legs: '#7f8a35', print: function (p) {
            const o = '#cf8434';
            p.sides(function (s) { p.line([[s * 0.295, 0.72], [s * 0.250, 0.85], [s * 0.235, 1.1]], o, 0.013); p.line([[s * 0.145, 1.1], [s * 0.160, 0.965], [0, 0.955]], o, 0.013); });
            p.line([[-0.19, 0.50], [0.19, 0.50], [0.19, 0.89], [-0.19, 0.89], [-0.19, 0.50]], o, 0.014);
            for (let z = 0.57; z < 0.86; z += 0.07) p.line([[-0.155, z], [0.155, z]], '#3b4b52', 0.018);
            p.front(function () { star(p, -0.205, 0.97, 0.034); star(p, -0.115, 0.89, 0.026); });
            p.scatter(-0.4, -0.02, 0.4, 0.40, 0.10, function (x, z, n) { const c = n % 3 ? '#667026' : '#4b531c'; p.dot(x, z, 0.034, c); p.dot(x + 0.03, z + 0.012, 0.022, c); });
        } },
        'Butler': { wear: 'long trousers collar', top: '#182227', legs: '#182227', neck: '#f3f2f1', print: function (p) { p.suit({ shirt: '#f3f2f1', tie: '#182227', lapel: '#26343b', low: 0.55 }); p.cuffs(0.742, '#f3f2f1', 0.03); p.jeans('#0a0c0e'); } },
        'Caveman': { wear: 'tank skirt', top: '#6a3b2e', legs: '#6a3b2e', print: function (p) {
            const s = p.back ? -1 : 1;                                                   /* one strap, over the right shoulder */
            tufts(p, -0.5, -0.04, 0.5, 1.12);
            p.bare([[-s * 0.03, 1.15], [-s * 0.06, 1.0], [s * 0.02, 0.96], [s * 0.06, 0.93], [s * 0.12, 0.91], [s * 0.17, 0.87], [s * 0.23, 0.86], [s * 0.60, 0.80], [s * 0.60, 1.15]]);
            p.front(function () {                                                        /* held together by a bone */
                [[-0.115, 0.955], [-0.165, 0.885]].forEach(function (b) {
                    [[INK, 0.034, 0.021], ['#ead2b8', 0.018, 0.014]].forEach(function (k) {
                        p.line([[b[0] - 0.024, b[1] - 0.020], [b[0] + 0.024, b[1] + 0.020]], k[0], k[1]);
                        [[-0.030, -0.012], [-0.018, -0.030], [0.030, 0.012], [0.018, 0.030]].forEach(function (d) { p.dot(b[0] + d[0], b[1] + d[1], k[2], k[0]); });
                    });
                });
            });
        } },
        'Chocolate Factory Owner': { wear: 'long trousers collar bow', top: '#601e29', legs: '#5b5852', neck: '#601e29', trim: '#eda43c', print: function (p) {
            p.suit({ shirt: '#eadfa7', lapel: '#712632', button: '#eda43c', low: 0.50, vest: function () {
                p.scatter(-0.14, 0.52, 0.16, 1.0, 0.070, function (x, z, n) { for (let k = 0; k < 6; k++) p.oval(x + Math.cos(k * 1.047 + n) * 0.014, z + Math.sin(k * 1.047 + n) * 0.014, 0.013, 0.005, k * 1.047 + n, '#6a4f9c'); });
                p.line([[0, 0.95], [0, 0.52]], INK, 0.008);
            } });
            p.jeans('#2c2a28');
        } },
        'Construction Worker': { wear: 'tank shorts', top: '#d95a2c', legs: '#3f4248', print: function (p) {
            [0.52, 0.66].forEach(function (z) { p.band([[-0.5, z], [0.5, z]], '#8298a4', 0.046); });
            p.sides(function (s) { p.band([[s * 0.16, 0.70], [s * 0.20, 1.1]], '#8298a4', 0.046); p.line([[s * 0.168, 0.80], [s * 0.196, 1.0]], '#b9c9d1', 0.012); });
            p.front(function () { p.bare([[-0.09, 1.15], [0.09, 1.15], [0, 0.87]]); p.line([[-0.095, 1.08], [0, 0.865], [0.095, 1.08]], INK, 0.011); p.line([[0, 0.87], [0, 0.44]], INK, 0.011); });
            p.jeans('#1c1e22');
        } },
        'Crusader': { wear: 'long trousers mini cowl', top: '#e8e8e9', legs: '#e8e8e9', under: '#55585b', neck: function (p) { p.box(-0.02, -0.21, 0.87, 0.01, '#303335'); p.line([[0.05, -0.060], [0.20, -0.045], [0.34, -0.060]], '#c9cccf', 0.010); p.line([[0.46, -0.10], [0.62, -0.085]], '#8d9194', 0.010); }, print: function (p) {
            p.sides(function (s) {
                p.box(Math.min(s * 0.255, s * 0.85), 0.6, Math.max(s * 0.255, s * 0.85), 1.15, '#303335');
                for (let x = 0.28; x < 0.78; x += 0.030) for (let z = 0.72; z < 1.03; z += 0.030) p.dot(s * x, z + ((x * 33 | 0) % 2) * 0.015, 0.0075, '#4d5256');
                p.line([[s * 0.255, 0.6], [s * 0.255, 1.12]], INK, 0.012);
            });
            p.box(-0.5, 0.425, 0.5, 0.46, '#4a3a30');
            p.front(function () {
                [[INK, 0.010], ['#c43d34', 0]].forEach(function (k) {
                    const c = k[0], e = k[1];
                    p.sides(function (s) {
                        p.poly([[-0.030 - e, 0.715], [-0.075 - e, 0.715 + s * (0.190 + e)], [0.075 + e, 0.715 + s * (0.190 + e)], [0.030 + e, 0.715]], c);
                        p.poly([[0, 0.685 - e], [s * (0.185 + e), 0.640 - e], [s * (0.185 + e), 0.790 + e], [0, 0.745 + e]], c);
                    });
                });
            });
        } },
        'Day Trader': { wear: 'long trousers collar', top: '#454648', legs: '#1d2026', neck: '#454648', print: function (p) { p.fold(); p.seams(); p.buttons('#2c3a44', 0.86, 0.52, 4); p.belt('#0f1013', '#b9bdc2'); p.jeans('#0a0b0f'); } },
        'Digital Marketer': { wear: 'long trousers collar', top: '#141825', legs: '#141825', neck: '#ecead7', print: function (p) { p.suit({ shirt: '#ecead7', lapel: '#1d2336', pocket: '#ecead7', open: true }); p.cuffs(0.742, '#ecead7', 0.025); p.jeans('#05070c'); } },
        'Doctor': { wear: 'long trousers skirt collar', top: '#fdfdfd', legs: '#fdfdfd', under: '#252a32', neck: '#fdfdfd', print: function (p) {
            p.suit({ shirt: '#93cfd2', tie: '#1d3960', lapel: '#f4f5f5', low: 0.56 });
            p.front(function () {
                p.poly([[-0.03, 0.42], [0.03, 0.42], [0.11, 0.02], [-0.11, 0.02]], '#252a32');
                p.sides(function (s) { p.line([[s * 0.155, 1.07], [s * 0.185, 0.93], [s * 0.175, 0.86]], INK, 0.019); });
                p.line([[-0.175, 0.87], [-0.215, 0.80], [-0.180, 0.74], [-0.135, 0.80], [-0.175, 0.87]], INK, 0.015);
                p.dot(0.175, 0.82, 0.036, INK); p.dot(0.175, 0.82, 0.024, '#c3cbd0');
            });
        } },
        'Fashion Designer': { wear: 'long trousers collar', top: '#cf3732', legs: '#cf3732', neck: '#cf3732', print: function (p) { p.suit({ shirt: '#1e2c4a', lapel: '#dc4a43', low: 0.55 }); p.jeans('#822b29'); } },
        'Fisherman': { wear: 'long trousers', top: '#454648', legs: '#f1d023', print: function (p) {
            p.seams(); p.box(-0.5, 0.425, 0.5, 0.60, '#f1d023');
            p.front(function () { const a = [[-0.24, 0.59], [-0.175, 0.885], [0.175, 0.885], [0.24, 0.59]]; p.poly(a, '#f1d023'); p.line(a, INK, 0.011); p.box(-0.095, 0.67, 0.095, 0.81, INK); p.box(-0.085, 0.68, 0.085, 0.80, '#e3bf1e'); });
            p.sides(function (s) { p.band([[s * 0.145, 0.86], [s * 0.20, 1.1]], '#4c2b25', 0.044); p.front(function () { p.button(s * 0.146, 0.868, '#8d8f90', 0.016); }); });
            p.jeans('#a08a25');
        } },
        'Hip Hop Artist': { wear: 'long trousers collar', top: '#e9a733', legs: '#1b1e24', neck: '#141b1f', print: function (p) {
            p.sides(function (s) { p.line([[s * 0.16, 0.98], [s * 0.21, 0.80], [s * 0.15, 0.58]], '#f5cb4a', 0.034); p.line([[s * 0.34, 1.0], [s * 0.52, 0.93], [s * 0.70, 0.97]], '#f5cb4a', 0.032); p.line([[s * 0.36, 0.86], [s * 0.56, 0.82], [s * 0.70, 0.84]], '#b5732a', 0.030); p.line([[s * 0.24, 0.74], [s * 0.19, 0.62], [s * 0.23, 0.50]], '#b5732a', 0.026); });
            p.seams(); p.front(function () { p.box(-0.068, 0.43, 0.068, 1.12, INK); p.box(-0.055, 0.43, 0.055, 1.12, '#c23c33'); });
            p.hem('#141b1f'); p.cuffs(0.735, '#141b1f', 0.045);
        } },
        'Hipster': { wear: 'short trousers', top: '#91996a', legs: '#6468b5', print: function (p) {
            p.seams(); p.line([[-0.2, 1.035], [0, 1.0], [0.2, 1.035]], INK, 0.009);
            [[-0.16, 0.83], [0.12, 0.72], [-0.06, 0.60], [0.17, 0.89], [-0.17, 0.76]].forEach(function (a) { p.oval(a[0], a[1], 0.046, 0.013, 0.2, INK); p.oval(a[0], a[1] - 0.001, 0.038, 0.007, 0.2, '#d4d6c6'); });
            p.jeans('#3b3d78'); p.box(-0.5, -0.05, 0.5, 0.018, '#9cc6dc');
        } },
        'King of the Sea': { wear: 'tank trousers cape cowl', top: '#e2a32f', legs: '#424556', trim: '#c9342e', neck: strip('#dcdddf', FUR), print: function (p) {
            p.sides(function (s) { p.line([[s * 0.02, 0.83], [s * 0.16, 0.80], [s * 0.24, 0.86]], '#a2611f', 0.014); p.line([[s * 0.02, 0.70], [s * 0.15, 0.67], [s * 0.22, 0.70]], '#a2611f', 0.014); p.line([[s * 0.05, 0.88], [s * 0.17, 0.90]], '#f7dc72', 0.022); p.line([[s * 0.05, 0.64], [s * 0.15, 0.62]], '#f7dc72', 0.020); });
            p.line([[0, 0.86], [0, 0.50]], '#a2611f', 0.014);
            p.front(function () { p.dot(0, 0.755, 0.044, INK); p.dot(0, 0.755, 0.034, '#56903a'); p.dot(-0.010, 0.765, 0.010, '#d9efb8'); star(p, 0.07, 0.83, 0.032); });
            p.belt('#7e2320', '#f0cf45');
        } },
        'Lumberjack': { wear: 'short trousers collar', top: '#99322a', legs: '#39405c', neck: strip('#99322a', plaid), print: function (p) { wide(p, plaid); p.sides(function (s) { p.band([[s * 0.125, 0.44], [s * 0.155, 0.80], [s * 0.185, 1.1]], '#d84c31', 0.044); }); p.fold(); p.jeans('#17233f'); } },
        'Magnate': { wear: 'long trousers collar', shine: 1, top: '#e59b34', legs: '#e59b34', neck: '#f3db4b', print: function (p) {
            p.suit({ shirt: '#f7e57a', tie: '#c8402e', lapel: '#f3db4b', button: '#f3db4b', pocket: '#fdfcfb' });
            p.sides(function (s) { p.line([[s * 0.40, 0.96], [s * 0.58, 0.92]], '#f6dc5a', 0.026); p.line([[s * 0.44, 0.83], [s * 0.64, 0.85]], '#d06c2e', 0.022); p.line([[s * 0.20, 0.36], [s * 0.21, 0.16]], '#f6dc5a', 0.022); });
            p.front(function () { star(p, -0.15, 0.86, 0.045); star(p, 0.22, 0.93, 0.045); });
            p.jeans('#a2611f');
        } },
        'Mime': { wear: 'long trousers', top: '#f3f2f0', legs: '#1b1e24', print: function (p) { p.seams(); for (let z = 0.47; z < 1.05; z += 0.092) p.box(-0.32, z, 0.32, z + 0.026, '#19213d'); p.sides(function (s) { for (let x = 0.38; x < 0.76; x += 0.092) p.box(s * x - 0.013, 0.6, s * x + 0.013, 1.15, '#19213d'); }); p.jeans('#0a0b0f'); } },
        'NFT Artist': { wear: 'long mini collar pearls', top: '#f7edcb', legs: '#3d4048', neck: '#f7edcb', print: function (p) { p.fold(); p.seams(); p.buttons('#f7edcb', 0.84, 0.50, 4); p.cuffs(0.735, '#e8dcb4', 0.04); } },
        'NFT Degen': { wear: 'long trousers hood cords shoes', top: '#1b2226', legs: '#178f7c', neck: '#1b2226', print: function (p) { p.seams(); p.front(function () { p.line([[-0.17, 0.48], [-0.11, 0.66], [0.11, 0.66], [0.17, 0.48]], '#0a0c0e', 0.013); }); p.hem('#12171a'); p.cuffs(0.735, '#12171a', 0.045); p.box(-0.5, -0.05, 0.5, 0.015, '#6fd0b8'); } },
        'Nice Suit Guy': { wear: 'long trousers collar', top: '#3f3f41', legs: '#3f3f41', neck: '#47474a', print: function (p) {
            p.scatter(-0.8, 0.44, 0.8, 1.12, 0.034, function (x, z, n) { p.line([[x - 0.008, z], [x, z + (n % 2 ? 0.007 : -0.007)], [x + 0.008, z]], '#545457', 0.005); });
            p.suit({ shirt: '#5e5e61', lapel: '#47474a', low: 0.55 });
            p.front(function () { p.line([[0, 1.0], [0, 0.56]], INK, 0.008); [0.64, 0.75, 0.86].forEach(function (z) { p.button(0.022, z, '#77777b', 0.013); }); });
            p.jeans('#1d1d1f');
        } },
        'Night Club Owner': { wear: 'long trousers collar', top: '#322351', legs: '#322351', neck: '#6e5686', print: function (p) { p.suit({ shirt: '#58447a', lapel: '#493a5d', open: true }); p.jeans('#15102a'); } },
        'Nurse': { wear: 'short trousers', top: '#3d9ac3', legs: '#3d9ac3', print: function (p) { p.seams(); p.front(function () { p.bare([[-0.15, 1.12], [0.15, 1.12], [0, 0.86]]); p.line([[-0.155, 1.05], [0, 0.85], [0.155, 1.05]], INK, 0.012); p.line([[-0.195, 1.05], [0, 0.80], [0.195, 1.05]], INK, 0.011); p.line([[0.07, 0.565], [0.22, 0.572]], INK, 0.010); }); p.jeans('#17536c'); } },
        'Philosopher': { wear: 'tank skirt', top: '#fbfafb', legs: '#fbfafb', print: function (p) {
            const s = p.back ? -1 : 1;                                                   /* a toga, pinned on the right shoulder */
            for (let k = 0; k < 6; k++) p.line([[-s * 0.20, 0.97 - k * 0.018], [s * k * 0.02, 0.85 - k * 0.045], [s * 0.30, 0.80 - k * 0.070]], k % 2 ? '#a4a7aa' : '#d5d7d9', 0.011);
            for (let x = -0.3; x < 0.35; x += 0.085) p.line([[x, 0.50], [x * 1.1, 0.0]], '#c9cbce', 0.010);
            p.bare([[-s * 0.06, 1.15], [-s * 0.09, 1.0], [s * 0.10, 0.90], [s * 0.30, 0.84], [s * 0.60, 0.80], [s * 0.60, 1.15]]);
            p.front(function () { p.dot(-0.170, 0.945, 0.066, INK); p.dot(-0.170, 0.945, 0.057, '#b98a16'); p.dot(-0.170, 0.945, 0.046, '#f0d030'); for (let k = -1; k < 2; k++) p.line([[-0.170 + k * 0.022, 0.965], [-0.163 + k * 0.022, 0.925]], '#7c5c10', 0.010); });
        } },
        'Pilot': { wear: 'short trousers collar', top: '#f2f1ef', legs: '#1b1e24', neck: '#f2f1ef', print: function (p) {
            p.sides(function (s) { p.line([[s * 0.235, 1.0], [s * 0.39, 0.965]], INK, 0.110); [0.265, 0.305, 0.345, 0.385].forEach(function (x) { p.line([[s * x, 1.035], [s * (x - 0.008), 0.92]], '#f1da63', 0.018); }); });
            p.fold(); p.buttons('#f1da63', 0.86, 0.52, 4);
            p.front(function () { p.sides(function (s) { p.line([[s * 0.135, 1.0], [s * 0.15, 0.91], [0, 0.885]], INK, 0.010); p.line([[s * 0.09, 0.76], [s * 0.20, 0.77]], '#a5a5a4', 0.010); }); });
            p.belt('#33363c', '#b9bdc2'); p.jeans('#0a0b0f');
        } },
        'Pimp': { wear: 'long trousers collar', top: '#6d5587', legs: '#6d5587', neck: strip('#e78f30', LEOPARD), print: function (p) { p.suit({ shirt: '#6d5587', lapel: '#e78f30', open: true, pattern: function () { LEOPARD(p, -0.32, 0.58, 0.32, 1.12); } }); p.jeans('#3a2c4c'); } },
        'Play Boy': { wear: 'long trousers skirt shawl', top: '#7c1f32', legs: '#7c1f32', under: '#252a32', neck: function (p) { p.box(-0.02, -0.21, 0.87, 0.01, '#a43853'); p.line([[0.0, -0.06], [0.85, -0.06]], '#c25873', 0.016); }, print: function (p) {
            p.seams();
            p.front(function () {
                p.bare([[-0.13, 1.12], [0.13, 1.12], [0.01, 0.80]]); p.line([[0.02, 0.78], [0.10, 0.44]], INK, 0.011);
                p.poly([[-0.02, 0.43], [0.10, 0.43], [0.14, 0.12], [0.06, 0.12]], '#a43853'); p.line([[-0.02, 0.43], [0.06, 0.12], [0.14, 0.12], [0.10, 0.43]], INK, 0.010);
            });
            p.box(-0.5, 0.425, 0.5, 0.505, INK); p.box(-0.5, 0.425, 0.5, 0.494, '#a43853');
        } },
        'Raver': { wear: 'tank trousers', top: '#7ab951', legs: '#55534f', print: function (p) {
            p.front(function () {
                p.sides(function (s) { p.sides(function (t) { p.line([[s * 0.115 - 0.050, 0.80 + t * 0.050], [s * 0.115 + 0.050, 0.80 - t * 0.050]], INK, 0.022); }); });
                p.line([[-0.12, 0.63], [-0.06, 0.60], [0, 0.63], [0.06, 0.60], [0.12, 0.63]], INK, 0.018); p.line([[-0.2, 1.035], [0, 0.995], [0.2, 1.035]], '#4f7f35', 0.011);
                p.bare([[0.11, 0.15], [0.24, 0.17], [0.23, 0.13], [0.12, 0.12]]); p.bare([[-0.23, 0.10], [-0.12, 0.11], [-0.13, 0.07], [-0.22, 0.065]]);
            });
            p.sides(function (s) { for (let z = 0.80; z < 1.05; z += 0.045) p.bare([[s * 0.30, z], [s * 0.232, z + 0.016], [s * 0.30, z + 0.032]]); });      /* torn sleeves */
            p.jeans('#2a2927');
        } },
        'Rockstar': { wear: 'tank trousers', top: '#2a2020', legs: '#5d63b4', print: function (p) {
            const w = '#faf8f7', b = '#2a2020';
            p.front(function () {
                [['R', -0.125, 0.845, 0.55], ['O', -0.045, 0.885, 0.18], ['C', 0.045, 0.885, -0.18], ['K', 0.125, 0.845, -0.55]].forEach(function (a) { p.text(a[0], a[1], a[2], 0.095, w, a[3]); });
                p.dot(0, 0.735, 0.070, w); p.box(-0.040, 0.635, 0.040, 0.70, w);
                p.sides(function (s) { p.dot(s * 0.027, 0.732, 0.020, b); p.line([[s * 0.012, 0.636], [s * 0.012, 0.662]], b, 0.006); p.line([[s * 0.12, 0.61], [-s * 0.12, 0.54]], w, 0.020); });
                p.bare([[0.11, 0.16], [0.24, 0.18], [0.23, 0.13], [0.12, 0.12]]);
            });
            p.jeans('#34376c');
        } },
        'Sailor': { wear: 'long trousers collar', top: '#fdfdfd', legs: '#f4f4f5', neck: function (p) { p.box(-0.02, -0.21, 0.87, 0.01, '#1f2d4a'); p.box(-0.02, -0.092, 0.87, -0.080, '#fdfdfd'); p.box(-0.02, -0.118, 0.87, -0.106, '#fdfdfd'); }, print: function (p) {
            const navy = '#1f2d4a';
            p.seams();
            if (p.back) { p.box(-0.25, 0.80, 0.25, 1.15, navy); p.line([[-0.22, 0.95], [-0.22, 0.83], [0.22, 0.83], [0.22, 0.95]], '#fdfdfd', 0.011); } else {
                p.sides(function (s) {
                    const l = [[s * 0.12, 1.12], [s * 0.30, 1.04], [s * 0.215, 0.90], [0, 0.80], [0, 0.85]], k = [[0, 0.83], [s * 0.085, 0.62], [s * 0.02, 0.65]];
                    p.poly(l, navy); p.line(l.slice(1, 4), INK, 0.010); p.line([[s * 0.275, 1.01], [s * 0.190, 0.915], [0.0, 0.825]], '#fdfdfd', 0.010);
                    p.poly(k, navy); p.line(k, INK, 0.008);
                });
                p.dot(0, 0.82, 0.042, INK); p.dot(0, 0.82, 0.033, '#2b3d62');
            }
            p.cuffs(0.735, navy, 0.022); p.jeans('#abaeaf');
        } },
        'Salesman': { wear: 'short trousers collar', top: '#5bb2ce', legs: '#7d8170', neck: '#5bb2ce', print: function (p) {
            p.fold(); p.seams();
            p.front(function () { const t = [[-0.038, 1.02], [0.038, 1.02], [0.024, 0.945], [0.050, 0.60], [0, 0.55], [-0.050, 0.60], [-0.024, 0.945]]; p.poly(t, '#34201f'); p.line(t, INK, 0.010); p.line([[-0.028, 0.945], [0.028, 0.945]], INK, 0.008); });
            p.belt('#3c3533', '#b9bdc2'); p.jeans('#4e5145');
        } },
        'Software Engineer': { wear: 'short trousers collar', top: '#01608d', legs: '#ad7d36', neck: '#01608d', print: function (p) { p.scatter(-0.7, 0.45, 0.7, 1.1, 0.17, function (x, z, n) { p.oval(x, z, 0.062, 0.040, n, '#0b4463'); }); p.seams(); p.tee('#1580ad', 0.085, 0.060); p.jeans('#6d4a1d'); } },
        'Sports Bettor': { wear: 'long trousers collar', top: '#481f22', legs: '#481f22', neck: '#ece9d7', print: function (p) { p.suit({ shirt: '#ece9d7', lapel: '#59272b', pocket: '#ece9d7', open: true }); p.cuffs(0.742, '#ece9d7', 0.025); p.jeans('#1f1514'); } },
        'Sports Card Collector': { wear: 'long trousers', top: '#2b90bc', legs: '#20629a', print: function (p) {
            p.seams(); p.line([[-0.2, 1.035], [0, 1.0], [0.2, 1.035]], '#106382', 0.010);
            p.front(function () { p.line([[-0.20, 1.08], [0.035, 0.80], [0.185, 1.08]], INK, 0.024); p.dot(0.035, 0.795, 0.017, '#b4b9bd'); p.box(-0.050, 0.60, 0.120, 0.79, INK); p.box(-0.040, 0.61, 0.110, 0.78, '#c13c33'); p.text('CON', 0.035, 0.735, 0.058, INK); p.text('BADGE', 0.035, 0.675, 0.046, INK); });
            p.jeans('#0f3a5e'); p.box(-0.5, -0.05, 0.5, 0.018, '#8fc4dd');
        } },
        'Student': { wear: 'short shorts pack', top: '#b5c13b', legs: '#6b6a62', trim: '#1d2845', print: function (p) {
            p.sides(function (s) { p.band([[s * 0.215, 1.1], [s * 0.235, 0.80], [s * 0.27, 0.60]], '#1d2845', 0.056); });
            p.line([[-0.17, 1.03], [0, 1.0], [0.17, 1.03]], '#798031', 0.010);
            p.front(function () { p.dot(0, 0.765, 0.110, INK); p.dot(0, 0.765, 0.100, '#efd863'); p.sides(function (s) { p.oval(s * 0.036, 0.800, 0.012, 0.021, 0, INK); }); p.line([[-0.058, 0.745], [-0.030, 0.712], [0.030, 0.712], [0.058, 0.745]], INK, 0.013); });
            p.jeans('#3a3934');
        } },
        'Stylist': { wear: 'short trousers collar', top: '#f2ded9', legs: '#178f7c', neck: strip('#f2ded9', pinstripe), print: function (p) { wide(p, pinstripe); p.tee('#3a3f42', 0.115, 0.085); p.front(function () { p.sides(function (s) { p.band([[s * 0.170, 1.08], [s * 0.130, 0.85], [s * 0.125, 0.45]], '#1f8fc0', 0.026); }); }); p.jeans('#0c5549'); } },
        'Sun Dress': { wear: 'tank skirt', top: '#eab848', legs: '#eab848', print: function (p) {
            p.scatter(-0.5, 0, 0.5, 0.94, 0.105, function (x, z, n) { const c = n % 4 ? '#d1702d' : '#c12f2a'; for (let k = 0; k < 5; k++) p.ring(x + Math.cos(k * 1.257 + n) * 0.018, z + Math.sin(k * 1.257 + n) * 0.018, 0.013, c, 0.006); p.dot(x, z, 0.008, '#c12f2a'); });
            p.box(-0.6, 0.905, 0.6, 1.16, '#c9a838'); p.bare([[-0.175, 1.16], [0.175, 1.16], [0.175, 0.905], [-0.175, 0.905]]);                   /* thin straps */
            p.sides(function (s) { p.bare([[s * 0.205, 1.16], [s * 0.60, 1.16], [s * 0.60, 0.80], [s * 0.30, 0.82], [s * 0.205, 0.905]]); p.line([[0, 0.903], [s * 0.205, 0.903], [s * 0.30, 0.82]], INK, 0.011); });
        } },
        'Surfer': { wear: 'long trousers rollneck', top: '#272f31', legs: '#272f31', neck: '#1e2527', print: function (p) {
            const y = '#e5d04a';
            p.sides(function (s) {
                p.poly([[s * 0.30, 1.08], [s * 0.43, 1.05], [s * 0.60, 1.0], [s * 0.60, 0.70], [s * 0.36, 0.76]], '#b9a440'); p.box(Math.min(s * 0.40, s * 0.50), 0.86, Math.max(s * 0.40, s * 0.50), 0.95, '#272f31');
                p.line([[s * 0.30, 1.08], [s * 0.36, 0.76]], y, 0.012); p.line([[s * 0.60, 1.05], [s * 0.60, 0.70]], y, 0.012); p.line([[s * 0.205, 1.06], [s * 0.25, 0.92], [s * 0.215, 0.80]], y, 0.013);
            });
            p.line([[-0.20, 1.06], [0, 0.985], [0.20, 1.06]], y, 0.012);
            p.front(function () { p.line([[-0.02, 0.76], [0.17, 0.79], [0.165, 0.87], [-0.015, 0.84], [-0.02, 0.76]], y, 0.011); p.line([[0.02, 0.815], [0.05, 0.79], [0.075, 0.825], [0.105, 0.80], [0.13, 0.835]], y, 0.012); });
        } },
        'Tech CEO': { wear: 'tank skirt cowl', top: '#f8d529', legs: '#f8d529', neck: function (p) { p.box(-0.02, -0.21, 0.87, 0.01, '#f8d529'); [-0.045, -0.080, -0.115].forEach(function (z) { p.line([[-0.02, z], [0.87, z]], '#7d6a1e', 0.008); }); }, print: function (p) {
            const s = p.back ? -1 : 1;
            for (let k = 0; k < 6; k++) p.line([[-s * 0.24, 0.97 - k * 0.035], [s * 0.02, 0.80 - k * 0.045], [s * 0.32, 0.84 - k * 0.060]], '#7d6a1e', 0.009);
            for (let x = -0.3; x < 0.35; x += 0.085) p.line([[x, 0.46], [x * 1.1, 0.0]], '#c2a322', 0.010);
            p.bare([[-s * 0.04, 1.15], [-s * 0.06, 1.0], [s * 0.05, 0.90], [s * 0.30, 0.89], [s * 0.60, 0.84], [s * 0.60, 1.15]]); p.line([[-s * 0.06, 1.0], [s * 0.05, 0.90], [s * 0.30, 0.89]], INK, 0.010);
        } },
        'Trust Fund Kid': { wear: 'long trousers shawl', top: '#865537', legs: '#1d2026', neck: strip('#865537', swirls), print: function (p) {
            wide(p, swirls); p.seams();
            p.front(function () { p.poly([[-0.19, 1.12], [0.19, 1.12], [0.01, 0.70], [-0.01, 0.70]], '#ece3cf'); p.bare([[-0.07, 1.12], [0.07, 1.12], [0, 0.89]]); p.line([[-0.07, 1.08], [0, 0.885], [0.07, 1.08]], INK, 0.009); p.line([[0, 0.88], [0.01, 0.44]], INK, 0.011); p.button(0.034, 0.64, '#5c3822'); p.button(0.036, 0.54, '#5c3822'); });
            p.jeans('#0a0b0f');
        } },
        'Vacationer': { wear: 'short shorts collar', top: '#edd367', legs: '#7f8276', neck: strip('#edd367', aloha), print: function (p) { wide(p, aloha); p.seams(); p.tee('#bd72a3', 0.085, 0.055); p.jeans('#45463f'); } },
        'Venture Capitalist': { wear: 'long trousers collar', top: '#909497', legs: '#909497', neck: '#454648', print: function (p) { p.suit({ shirt: '#454648', tie: '#543978', lapel: '#acb0b3', button: '#616467' }); p.jeans('#4e5153'); } }
    };

    /* the picture an outfit's garments are wrapped in; shared by every whale wearing it */
    const cache = {};
    function picture(name, size) {
        const key = name + size;
        if (cache[key]) return cache[key];
        const o = OUTFITS[name], c = document.createElement('canvas'), k = size / WIDE;
        c.width = size;
        c.height = Math.round(size * TALL / WIDE);
        const g = c.getContext('2d');
        function part(top, tall, fn) { g.save(); g.beginPath(); g.rect(0, top * k, c.width, tall * k + 1); g.clip(); fn(pen(g, top === 1.2)); g.restore(); }
        [0, 1.2].forEach(function (top) {
            part(top, 1.2, function (p) {
                g.setTransform(k, 0, 0, -k, size / 2, (top + 1.15) * k);
                p.box(-1.05, 0.425, 1.05, 1.2, o.top);
                p.box(-1.05, -0.06, 1.05, 0.425, o.legs);
                o.print(p);
            });
        });
        part(2.4, 0.4, function (p) {
            g.setTransform(2.35 * k, 0, 0, -2 * k, 0.05 * k, 2.4 * k);
            p.box(-0.05, -0.21, 0.9, 0.01, typeof o.neck === 'string' ? o.neck : o.top);
            if (typeof o.neck === 'function') o.neck(p);
        });
        return cache[key] = c;
    }

    R.outfits = { all: OUTFITS, picture: picture };
})(typeof globalThis !== 'undefined' ? globalThis : this);
