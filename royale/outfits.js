/* ============================================================
   Whale Royale — the 46 outfits.

   Each one is a few garment shapes from the model, plus what is
   printed on them. Colours are the Pixel Whales' own.

       wear    which shapes: long / short / tank, trousers / shorts /
               skirt / mini, and extras (hood, collar, cape, pearls...)
       top, legs, trim    their colours
       print(p)           drawn on top, in metres on the whale's chest:
                          x from the middle, z up. Legs are below 0.42.

   p draws on the front and the back unless it's inside p.front().
   ============================================================ */

(function (root) {
    'use strict';
    const R = root.Royale = root.Royale || {};

    const WIDE = 2.1, TALL = 2.4;       /* metres across the picture: the front is the top half, the back the bottom half */

    function pen(g, back) {
        function path(pts) { g.beginPath(); pts.forEach(function (a, i) { if (i) g.lineTo(a[0], a[1]); else g.moveTo(a[0], a[1]); }); }
        const p = {
            back: back,
            box: function (x0, z0, x1, z1, c) { g.fillStyle = c; g.fillRect(x0, z0, x1 - x0, z1 - z0); },
            poly: function (pts, c) { path(pts); g.closePath(); g.fillStyle = c; g.fill(); },
            line: function (pts, c, w) { path(pts); g.strokeStyle = c; g.lineWidth = w || 0.014; g.lineCap = g.lineJoin = 'round'; g.stroke(); },
            dot: function (x, z, r, c) { g.beginPath(); g.arc(x, z, r, 0, 7); g.fillStyle = c; g.fill(); },
            ring: function (x, z, r, c, w) { g.beginPath(); g.arc(x, z, r, 0, 7); g.strokeStyle = c; g.lineWidth = w; g.stroke(); },
            text: function (s, x, z, size, c) { g.save(); g.translate(x, z); g.scale(0.01, -0.01); g.font = '400 ' + size * 100 + 'px "Lilita One", "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(s, 0, 0); g.restore(); },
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
            buttons: function (c, from, to, n) { p.front(function () { for (let i = 0; i < n; i++) p.dot(0.018, from + (to - from) * i / (n - 1), 0.0125, c); }); },
            fold: function (c) { p.front(function () { p.line([[0, 0.95], [0, 0.44]], c, 0.010); }); },
            /* jeans and trousers: a fly, pockets and a darker inside leg */
            jeans: function (c) { p.front(function () { p.line([[0, 0.42], [0, 0.29]], c, 0.010); p.sides(function (s) { p.line([[s * 0.13, 0.42], [s * 0.20, 0.36], [s * 0.29, 0.345]], c, 0.010); }); }); },
            /* a jacket over a shirt */
            suit: function (o) {
                p.front(function () {
                    const low = o.low || 0.66;
                    p.poly([[-0.17, 1.1], [0.17, 1.1], [0.012, low], [-0.012, low]], o.shirt);
                    if (o.tie) { p.poly([[-0.034, 0.985], [0.034, 0.985], [0.020, 0.94], [0.040, low + 0.05], [0, low + 0.01], [-0.040, low + 0.05], [-0.020, 0.94]], o.tie); }
                    if (o.open) p.bare([[-0.085, 1.1], [0.085, 1.1], [0, 0.86]]);
                    p.sides(function (s) {
                        p.poly([[s * 0.165, 1.1], [s * 0.285, 1.0], [s * 0.205, 0.865], [s * 0.235, 0.835], [s * 0.012, low - 0.01]], o.lapel);
                        p.line([[s * 0.285, 1.0], [s * 0.205, 0.865], [s * 0.235, 0.835], [s * 0.012, low - 0.01]], o.edge, 0.009);
                    });
                    p.line([[0.006, low], [0.02, 0.44]], o.edge, 0.011);
                    p.dot(0.03, low - 0.05, 0.015, o.button || o.edge);
                    p.dot(0.034, low - 0.13, 0.015, o.button || o.edge);
                    if (o.pocket) p.box(0.15, 0.785, 0.225, 0.808, o.pocket);
                });
            }
        };
        return p;
    }

    const skin = '#0000';

    const OUTFITS = {
        'Actress': { wear: 'tank skirt', top: '#ff2245', legs: '#ff2245', print: function (p) { p.scatter(-0.5, 0, 0.5, 1.1, 0.085, function (x, z) { for (let k = 0; k < 4; k++) p.dot(x + Math.cos(k * 1.57) * 0.013, z + Math.sin(k * 1.57) * 0.013, 0.0095, '#ffb3bd'); }); } },
        'Astronaut': { wear: 'long trousers rollneck', top: '#fcfcfc', legs: '#fcfcfc', trim: '#c3cbdb', print: function (p) {
            p.cuffs(0.70, '#bf0000', 0.035); p.box(-0.5, 0.05, 0.5, 0.085, '#bf0000'); p.hem('#c3cbdb');
            p.front(function () { p.box(-0.15, 0.60, 0.15, 0.86, '#c3cbdb'); p.box(-0.135, 0.615, 0.135, 0.845, '#f1f3f8'); p.box(-0.11, 0.74, -0.02, 0.82, '#62507e'); p.box(0.01, 0.79, 0.11, 0.82, '#7fd34a'); p.box(0.01, 0.74, 0.11, 0.765, '#62507e'); p.box(-0.11, 0.67, -0.04, 0.70, '#bf0000'); p.box(-0.01, 0.67, 0.04, 0.70, '#ff9000'); p.box(0.07, 0.67, 0.11, 0.70, '#1664c5'); p.dot(0.40, 0.90, 0.050, '#ffd800'); p.dot(0.40, 0.90, 0.034, '#1664c5'); });
        } },
        'Barista': { wear: 'short shorts skirt collar', top: '#6440d8', legs: '#4ab907', trim: '#6440d8', print: function (p) { p.front(function () { p.box(-0.235, 0.425, 0.235, 0.90, '#4ab907'); p.sides(function (s) { p.line([[s * 0.20, 0.89], [s * 0.15, 1.05]], '#4ab907', 0.03); }); p.box(-0.10, 0.27, 0.12, 0.40, '#0a5d45'); }); } },
        'Basketball': { wear: 'tank shorts', top: '#ffd800', legs: '#ffa300', print: function (p) { p.cuffs(0.315, '#fcfcfc', 0.035); p.text('24', 0, 0.74, 0.25, '#e56335'); p.text('24', 0, 0.745, 0.225, '#fcfcfc'); p.sides(function (s) { p.box(s * 0.28 - 0.02, 0, s * 0.28 + 0.02, 0.42, '#fcfcfc'); }); p.box(-0.5, 0.145, 0.5, 0.172, '#424556'); } },
        'Bowler': { wear: 'short trousers collar', top: '#121279', legs: '#00c8f5', trim: '#ffe822', print: function (p) { p.fold('#0c0c4e'); p.buttons('#ffe822', 0.92, 0.50, 5); p.front(function () { p.sides(function (s) { p.box(s * 0.145 - 0.045, 0.775, s * 0.145 + 0.045, 0.79, '#ffe822'); }); }); p.jeans('#0090cc'); } },
        'Bullet Proof': { wear: 'tank trousers', top: '#14161f', legs: '#97a113', print: function (p) {
            p.line([[-0.24, 0.50], [0.24, 0.50], [0.24, 0.90], [-0.24, 0.90], [-0.24, 0.50]], '#ff9000', 0.014); p.sides(function (s) { p.line([[s * 0.24, 0.90], [s * 0.20, 1.06]], '#ff9000', 0.014); });
            for (let z = 0.57; z < 0.88; z += 0.07) p.line([[-0.20, z], [0.20, z]], '#2b2f3e', 0.018);
            p.scatter(-0.4, -0.02, 0.4, 0.40, 0.10, function (x, z, n) { p.dot(x, z, 0.034, n % 3 ? '#768a01' : '#5d6b10'); p.dot(x + 0.03, z + 0.012, 0.022, n % 3 ? '#768a01' : '#5d6b10'); });
        } },
        'Butler': { wear: 'long trousers collar', top: '#353845', legs: '#353845', trim: '#f4efe4', print: function (p) { p.suit({ shirt: '#f4efe4', tie: '#14161f', lapel: '#424556', edge: '#14161f' }); p.cuffs(0.742, '#f4efe4', 0.03); p.jeans('#14161f'); } },
        'Caveman': { wear: 'tank skirt', top: '#793d4e', legs: '#793d4e', print: function (p) { p.scatter(-0.5, 0.0, 0.5, 1.1, 0.135, function (x, z, n) { p.dot(x, z, 0.040, '#b15c51'); p.dot(x + 0.028, z + 0.02, 0.026, '#b15c51'); if (n % 2) p.dot(x, z, 0.018, '#62323f'); }); p.bare(p.back ? [[0.02, 1.15], [0.60, 1.15], [0.60, 0.70], [0.28, 0.72]] : [[-0.02, 1.15], [-0.60, 1.15], [-0.60, 0.70], [-0.28, 0.72]]); } },
        'Chocolate Factory Owner': { wear: 'long trousers collar bow', top: '#8c1a18', legs: '#585651', trim: '#ffa51f', print: function (p) { p.suit({ shirt: '#e8e3b0', lapel: '#6b1412', edge: '#34121b', button: '#ffd800', low: 0.52 }); p.front(function () { for (let z = 0.56; z < 0.86; z += 0.055) p.line([[-0.05, z], [0, z + 0.02], [0.05, z]], '#683395', 0.011); }); p.jeans('#32222e'); } },
        'Construction Worker': { wear: 'tank shorts', top: '#f25a0d', legs: '#424556', print: function (p) { [0.50, 0.62, 0.74].forEach(function (z) { p.box(-0.5, z, 0.5, z + 0.034, '#252a32'); p.box(-0.5, z + 0.009, 0.5, z + 0.025, '#c3cbdb'); }); p.sides(function (s) { p.line([[s * 0.17, 0.80], [s * 0.21, 1.08]], '#c3cbdb', 0.05); }); p.front(function () { p.line([[0, 1.0], [0, 0.44]], '#b53a00', 0.014); }); p.jeans('#252a32'); } },
        'Crusader': { wear: 'long skirt rollneck', top: '#c3cbdb', legs: '#c3cbdb', trim: '#585651', print: function (p) {
            p.sides(function (s) { const a = Math.min(s * 0.30, s * 0.80); p.box(a, 0.6, a + 0.5, 1.15, '#888c78'); for (let x = 0.31; x < 0.78; x += 0.030) for (let z = 0.72; z < 1.03; z += 0.030) p.dot(s * x, z + ((x * 33 | 0) % 2) * 0.015, 0.0085, '#453c3c'); });
            p.box(-0.5, 0.425, 0.5, 0.46, '#453c3c');
            p.front(function () { const c = '#bf0000'; p.box(-0.034, 0.55, 0.034, 0.91, c); p.box(-0.18, 0.70, 0.18, 0.765, c); [[0, 0.55, 1], [0, 0.91, 1], [-0.18, 0.732, 0], [0.18, 0.732, 0]].forEach(function (a) { if (a[2]) p.box(a[0] - 0.07, a[1] - 0.02, a[0] + 0.07, a[1] + 0.02, c); else p.box(a[0] - 0.02, a[1] - 0.07, a[0] + 0.02, a[1] + 0.07, c); }); });
        } },
        'Day Trader': { wear: 'long trousers collar', top: '#585651', legs: '#1b1e29', trim: '#585651', print: function (p) { p.fold('#32222e'); p.buttons('#32222e', 0.92, 0.52, 5); p.belt('#0a0b0f', '#c3cbdb'); p.jeans('#0a0b0f'); } },
        'Digital Marketer': { wear: 'long trousers collar', top: '#122449', legs: '#122449', trim: '#fcfcfc', print: function (p) { p.suit({ shirt: '#fcfcfc', lapel: '#1a3161', edge: '#08122a', pocket: '#fcfcfc', open: true }); p.cuffs(0.742, '#fcfcfc', 0.025); p.jeans('#08122a'); } },
        'Doctor': { wear: 'long trousers skirt collar', top: '#fcfcfc', legs: '#fcfcfc', under: '#252a32', trim: '#fcfcfc', print: function (p) {
            p.suit({ shirt: '#6fd0f5', tie: '#29126c', lapel: '#eceff5', edge: '#a9b5cb', low: 0.56 });
            p.front(function () { p.poly([[-0.03, 0.42], [0.03, 0.42], [0.11, 0.02], [-0.11, 0.02]], '#252a32'); p.line([[-0.16, 1.04], [-0.20, 0.90], [-0.14, 0.80], [-0.09, 0.86], [-0.09, 0.90]], '#14161f', 0.016); p.dot(-0.14, 0.785, 0.030, '#14161f'); p.dot(-0.14, 0.785, 0.016, '#c3cbdb'); p.box(0.12, 0.60, 0.24, 0.612, '#a9b5cb'); });
        } },
        'Fashion Designer': { wear: 'long trousers collar', top: '#f0122f', legs: '#f0122f', trim: '#f0122f', print: function (p) { p.suit({ shirt: '#3d2e93', lapel: '#ff3a55', edge: '#990000', low: 0.60 }); p.jeans('#990000'); } },
        'Fisherman': { wear: 'long trousers', top: '#585651', legs: '#ffd322', print: function (p) { p.box(-0.5, 0.425, 0.5, 0.60, '#ffd322'); p.front(function () { p.poly([[-0.23, 0.58], [0.23, 0.58], [0.17, 0.89], [-0.17, 0.89]], '#ffd322'); p.box(-0.09, 0.68, 0.09, 0.80, '#ffa939'); }); p.sides(function (s) { p.line([[s * 0.145, 0.87], [s * 0.19, 1.08]], '#793d4e', 0.036); p.front(function () { p.dot(s * 0.145, 0.865, 0.020, '#f4efe4'); }); }); p.jeans('#e59a1d'); } },
        'Hip Hop Artist': { wear: 'long trousers collar', top: '#ffb400', legs: '#1b1e29', trim: '#14161f', print: function (p) { p.sides(function (s) { p.poly([[s * 0.10, 1.1], [s * 0.20, 1.1], [s * 0.15, 0.45], [s * 0.07, 0.45]], '#ffe033'); p.line([[s * 0.36, 0.98], [s * 0.60, 0.94], [s * 0.72, 0.97]], '#ffe033', 0.03); }); p.front(function () { p.box(-0.055, 0.43, 0.055, 1.1, '#bf0000'); }); p.hem('#14161f'); p.cuffs(0.735, '#14161f', 0.045); } },
        'Hipster': { wear: 'short trousers', top: '#64724f', legs: '#6c6ff0', print: function (p) { [[-0.15, 0.80], [0.12, 0.70], [-0.05, 0.58], [0.17, 0.88]].forEach(function (a) { p.line([[a[0] - 0.05, a[1]], [a[0] + 0.05, a[1] + 0.01]], '#52663a', 0.012); }); p.jeans('#3d2e93'); p.box(-0.5, -0.05, 0.5, 0.018, '#7fd4f5'); } },
        'King of the Sea': { wear: 'tank trousers cape', top: '#ffd800', legs: '#424556', trim: '#d5094f', print: function (p) { for (let z = 0.44, n = 0; z < 1.1; z += 0.045, n++) for (let x = -0.5 + (n % 2) * 0.035; x < 0.5; x += 0.07) p.ring(x, z, 0.030, '#eb9b00', 0.008); p.belt('#a50000', '#ffe822'); } },
        'Lumberjack': { wear: 'short trousers collar', top: '#c41212', legs: '#3f4669', trim: '#a50000', print: function (p) { for (let k = -0.6; k < 0.6; k += 0.075) { p.box(k, 0.425, k + 0.034, 1.15, 'rgba(60,8,20,.45)'); p.box(k + 0.053, 0.425, k + 0.058, 1.15, 'rgba(255,150,140,.5)'); } for (let z = 0.43; z < 1.1; z += 0.075) { p.box(-0.6, z, 0.6, z + 0.034, 'rgba(60,8,20,.45)'); p.box(-0.6, z + 0.053, 0.6, z + 0.058, 'rgba(255,150,140,.5)'); } p.fold('#410e21'); p.buttons('#f4d9b0', 0.92, 0.52, 5); p.jeans('#17233f'); } },
        'Magnate': { wear: 'long trousers collar', shine: 1, top: '#ffb01f', legs: '#ffb01f', trim: '#ffd43a', print: function (p) { p.suit({ shirt: '#fff0a8', tie: '#d3151b', lapel: '#ffd43a', edge: '#b86a00', pocket: '#fcfcfc' }); p.jeans('#b86a00'); } },
        'Mime': { wear: 'long trousers', top: '#eef0f7', legs: '#1b1e29', print: function (p) { for (let z = 0.47; z < 1.05; z += 0.085) p.box(-0.32, z, 0.32, z + 0.032, '#2c374a'); p.sides(function (s) { for (let x = 0.36; x < 0.76; x += 0.085) p.box(s * x - 0.016, 0.6, s * x + 0.016, 1.15, '#2c374a'); }); p.jeans('#0a0b0f'); } },
        'NFT Artist': { wear: 'long mini pearls', top: '#f8f1c0', legs: '#424556', print: function (p) { p.fold('#f2c26f'); p.buttons('#f2c26f', 0.90, 0.50, 5); p.cuffs(0.735, '#fcfce9', 0.04); } },
        'NFT Degen': { wear: 'long trousers hood cords shoes', top: '#262934', legs: '#14a08b', trim: '#2d303d', print: function (p) { p.front(function () { p.poly([[-0.17, 0.50], [0.17, 0.50], [0.11, 0.66], [-0.11, 0.66]], '#1f222c'); p.line([[-0.17, 0.50], [-0.11, 0.66], [0.11, 0.66], [0.17, 0.50]], '#14161f', 0.010); }); p.hem('#1c1f25'); p.cuffs(0.735, '#1c1f25', 0.045); p.box(-0.5, -0.05, 0.5, 0.015, '#63d6b2'); } },
        'Nice Suit Guy': { wear: 'long trousers collar', top: '#424556', legs: '#424556', trim: '#5f6069', print: function (p) { p.suit({ shirt: '#777883', lapel: '#353845', edge: '#1e2228', low: 0.58 }); p.front(function () { for (let z = 0.64; z < 0.95; z += 0.07) p.dot(0, z, 0.0115, '#f0f0f4'); }); p.jeans('#1e2228'); } },
        'Night Club Owner': { wear: 'long trousers collar', top: '#500fab', legs: '#500fab', trim: '#6c3fc4', print: function (p) { p.suit({ shirt: '#8f78d0', lapel: '#400c89', edge: '#2d1374', open: true }); p.jeans('#2d1374'); } },
        'Nurse': { wear: 'short trousers', top: '#1fb0ff', legs: '#1fb0ff', print: function (p) { p.front(function () { p.bare([[-0.14, 1.12], [0.14, 1.12], [0, 0.86]]); p.line([[-0.145, 1.03], [0, 0.85], [0.145, 1.03]], '#1664c5', 0.016); p.box(0.07, 0.56, 0.22, 0.572, '#1664c5'); }); p.jeans('#1664c5'); } },
        'Philosopher': { wear: 'tank skirt', top: '#f6f6f6', legs: '#f6f6f6', print: function (p) { for (let k = 0; k < 7; k++) p.line([[-0.30 + k * 0.03, 0.98 - k * 0.03], [0.0 + k * 0.05, 0.70 - k * 0.02], [0.32, 0.62 - k * 0.05]], '#d3d5dd', 0.009); for (let x = -0.3; x < 0.35; x += 0.08) p.line([[x, 0.40], [x * 1.1, 0.0]], '#dcdde4', 0.009); const s = p.back ? 1 : -1; p.bare([[-s * 0.02, 1.15], [-s * 0.60, 1.15], [-s * 0.60, 0.70], [-s * 0.26, 0.78]]); p.front(function () { p.dot(-0.20, 0.955, 0.052, '#e0a500'); p.dot(-0.20, 0.955, 0.038, '#ffe23a'); }); } },
        'Pilot': { wear: 'short trousers collar', top: '#fcfcfc', legs: '#1b1e29', trim: '#fcfcfc', print: function (p) { p.sides(function (s) { p.line([[s * 0.21, 0.99], [s * 0.38, 0.965]], '#14161f', 0.085); [0.25, 0.295, 0.34].forEach(function (x) { p.line([[s * x, 1.02], [s * (x - 0.004), 0.93]], '#ffd800', 0.014); }); }); p.fold('#c3cbdb'); p.buttons('#ffc400', 0.92, 0.52, 5); p.belt('#424556', '#c3cbdb'); p.jeans('#0a0b0f'); } },
        'Pimp': { wear: 'long trousers collar', top: '#783bac', legs: '#783bac', trim: '#ff9a1f', print: function (p) { p.suit({ shirt: '#783bac', lapel: '#ff9a1f', edge: '#4a2474', open: true }); p.front(function () { p.sides(function (s) { [[0.20, 0.97], [0.16, 0.90], [0.185, 0.84], [0.12, 0.80], [0.09, 0.73], [0.23, 0.92]].forEach(function (a) { p.ring(s * a[0], a[1], 0.014, '#7c3a00', 0.009); }); }); }); p.jeans('#4a2474'); } },
        'Play Boy': { wear: 'long trousers skirt collar', top: '#e31b38', legs: '#e31b38', under: '#252a32', trim: '#bf0b25', print: function (p) { p.front(function () { p.bare([[-0.13, 1.12], [0.13, 1.12], [0.02, 0.78]]); p.line([[-0.15, 1.05], [0.03, 0.76], [0.08, 0.44]], '#990018', 0.030); p.line([[0.15, 1.05], [0.02, 0.77]], '#990018', 0.030); p.poly([[-0.02, 0.40], [0.10, 0.40], [0.14, 0.12], [0.06, 0.12]], '#990018'); }); p.box(-0.5, 0.425, 0.5, 0.50, '#990018'); } },
        'Raver': { wear: 'tank trousers', top: '#a7ed00', legs: '#585651', print: function (p) { p.front(function () { p.sides(function (s) { p.line([[s * 0.12 - 0.045, 0.82], [s * 0.12 + 0.045, 0.73]], '#0a5d45', 0.020); p.line([[s * 0.12 - 0.045, 0.73], [s * 0.12 + 0.045, 0.82]], '#0a5d45', 0.020); }); p.line([[-0.12, 0.63], [-0.06, 0.60], [0, 0.63], [0.06, 0.60], [0.12, 0.63]], '#0a5d45', 0.018); p.bare([[0.11, 0.15], [0.24, 0.17], [0.23, 0.13], [0.12, 0.12]]); p.bare([[-0.23, 0.10], [-0.12, 0.11], [-0.13, 0.07], [-0.22, 0.065]]); }); p.jeans('#32222e'); } },
        'Rockstar': { wear: 'tank trousers', top: '#252a32', legs: '#6c6ff0', print: function (p) { p.front(function () { p.text('ROCK', 0, 0.865, 0.105, '#e9ecf4'); p.dot(0, 0.725, 0.062, '#e9ecf4'); p.box(-0.034, 0.64, 0.034, 0.70, '#e9ecf4'); p.sides(function (s) { p.dot(s * 0.024, 0.72, 0.017, '#252a32'); p.line([[s * 0.10, 0.63], [-s * 0.10, 0.56]], '#e9ecf4', 0.018); }); p.bare([[0.11, 0.16], [0.24, 0.18], [0.23, 0.13], [0.12, 0.12]]); }); p.jeans('#3d2e93'); } },
        'Sailor': { wear: 'long trousers collar', top: '#fcfcfc', legs: '#fcfcfc', trim: '#29126c', print: function (p) { const navy = '#29126c'; if (p.back) { p.box(-0.25, 0.80, 0.25, 1.15, navy); p.line([[-0.22, 0.95], [-0.22, 0.83], [0.22, 0.83], [0.22, 0.95]], '#fcfcfc', 0.011); } else { p.sides(function (s) { p.poly([[s * 0.12, 1.12], [s * 0.30, 1.04], [s * 0.20, 0.90], [0, 0.79], [0, 0.84]], navy); p.line([[s * 0.275, 1.01], [s * 0.185, 0.915], [0.0, 0.81]], '#fcfcfc', 0.009); p.poly([[0, 0.83], [s * 0.075, 0.62], [s * 0.02, 0.64]], navy); }); p.dot(0, 0.815, 0.034, navy); } p.cuffs(0.735, '#29126c', 0.022); p.jeans('#c3cbdb'); } },
        'Salesman': { wear: 'short trousers collar', top: '#85a3c7', legs: '#888c78', trim: '#9ab5d6', print: function (p) { p.fold('#676cad'); p.front(function () { p.poly([[-0.036, 1.02], [0.036, 1.02], [0.022, 0.95], [0.046, 0.60], [0, 0.555], [-0.046, 0.60], [-0.022, 0.95]], '#323751'); }); p.belt('#453c3c', '#c3cbdb'); p.jeans('#585651'); } },
        'Software Engineer': { wear: 'short trousers collar', top: '#1664c5', legs: '#be8420', trim: '#1664c5', print: function (p) { p.scatter(-0.6, 0.45, 0.6, 1.1, 0.11, function (x, z, n) { p.dot(x, z, 0.030, n % 2 ? '#104a92' : '#1257ad'); }); p.front(function () { p.poly([[-0.07, 1.12], [0.07, 1.12], [0.055, 0.43], [-0.055, 0.43]], '#1fa2f5'); }); p.jeans('#793d1e'); } },
        'Sports Bettor': { wear: 'long trousers collar', top: '#7d1715', legs: '#7d1715', trim: '#f4f1e6', print: function (p) { p.suit({ shirt: '#f4f1e6', lapel: '#931f1c', edge: '#34121b', pocket: '#f4f1e6', open: true }); p.cuffs(0.742, '#f4f1e6', 0.025); p.jeans('#34121b'); } },
        'Sports Card Collector': { wear: 'long trousers', top: '#1fb0ff', legs: '#1664c5', print: function (p) { p.front(function () { p.line([[-0.15, 1.05], [0.06, 0.80], [0.17, 1.05]], '#14161f', 0.014); p.box(0.0, 0.62, 0.13, 0.80, '#ff2245'); p.box(0.02, 0.64, 0.11, 0.72, '#ffd0d6'); p.text('SSoW', 0.065, 0.765, 0.045, '#fcfcfc'); }); p.jeans('#0c376c'); p.box(-0.5, -0.05, 0.5, 0.018, '#7fd4f5'); } },
        'Student': { wear: 'short shorts pack', top: '#a3ad1b', legs: '#706e66', trim: '#3d2e93', print: function (p) { p.sides(function (s) { p.line([[s * 0.21, 1.1], [s * 0.235, 0.80], [s * 0.27, 0.60]], '#3d2e93', 0.052); }); p.front(function () { p.dot(0, 0.72, 0.090, '#ffe822'); p.sides(function (s) { p.dot(s * 0.03, 0.745, 0.012, '#14161f'); }); p.line([[-0.045, 0.70], [-0.02, 0.675], [0.02, 0.675], [0.045, 0.70]], '#14161f', 0.012); }); p.jeans('#424556'); } },
        'Stylist': { wear: 'short trousers collar', top: '#f1c9c4', legs: '#17a78d', trim: '#f1c9c4', print: function (p) { for (let z = 0.45, n = 0; z < 1.1; z += 0.040, n++) for (let x = -0.6 + (n % 2) * 0.05; x < 0.6; x += 0.10) p.line([[x, z], [x + 0.04, z]], '#fb9585', 0.010); p.front(function () { p.poly([[-0.09, 1.12], [0.09, 1.12], [0.075, 0.43], [-0.075, 0.43]], '#424556'); p.sides(function (s) { p.line([[s * 0.17, 1.08], [s * 0.125, 0.85], [s * 0.13, 0.50]], '#1fa2f5', 0.026); }); }); p.jeans('#0a5d45'); } },
        'Sun Dress': { wear: 'tank skirt', top: '#ffc21f', legs: '#ffc21f', print: function (p) { p.scatter(-0.5, 0, 0.5, 0.98, 0.12, function (x, z, n) { const c = n % 2 ? '#ff2245' : '#ff8f8f'; p.line([[x - 0.018, z], [x + 0.018, z]], c, 0.013); p.line([[x, z - 0.018], [x, z + 0.018]], c, 0.013); }); p.bare([[-0.17, 1.15], [0.17, 1.15], [0.17, 0.90], [-0.17, 0.90]]); p.sides(function (s) { p.bare([[s * 0.215, 1.15], [s * 0.60, 1.15], [s * 0.60, 0.70], [s * 0.30, 0.78], [s * 0.215, 0.90]]); }); } },
        'Surfer': { wear: 'long trousers rollneck', top: '#1e2228', legs: '#1e2228', trim: '#14161f', print: function (p) { const y = '#ffe822'; p.sides(function (s) { p.box(Math.min(s * 0.44, s * 0.54), 0.6, Math.max(s * 0.44, s * 0.54), 1.15, y); p.line([[s * 0.10, 1.02], [s * 0.20, 0.90], [s * 0.27, 0.80], [s * 0.25, 0.62], [s * 0.20, 0.43]], y, 0.013); p.line([[s * 0.72, 0.7], [s * 0.72, 1.05]], y, 0.014); }); p.front(function () { p.line([[-0.10, 0.725], [0.10, 0.725], [0.10, 0.80], [-0.10, 0.80], [-0.10, 0.725]], y, 0.010); p.line([[-0.07, 0.75], [-0.045, 0.78], [-0.02, 0.75], [0.005, 0.78], [0.03, 0.75], [0.06, 0.78]], y, 0.011); }); } },
        'Tech CEO': { wear: 'tank skirt', top: '#f2c01a', legs: '#f2c01a', print: function (p) { for (let k = 0; k < 8; k++) p.line([[-0.34, 0.99 - k * 0.055], [0, 0.90 - k * 0.052], [0.34, 0.97 - k * 0.060]], '#c98a0a', 0.010); for (let x = -0.3; x < 0.35; x += 0.085) p.line([[x, 0.41], [x * 1.1, 0.0]], '#d99a10', 0.010); } },
        'Trust Fund Kid': { wear: 'long trousers collar', top: '#d77e4b', legs: '#1b1e29', trim: '#b15c51', print: function (p) { p.scatter(-0.8, 0.45, 0.8, 1.1, 0.07, function (x, z) { p.line([[x - 0.012, z - 0.010], [x, z + 0.004], [x + 0.012, z - 0.010]], '#c26f40', 0.008); }); p.suit({ shirt: '#f4f1e6', lapel: '#b15c51', edge: '#793d4e', open: true }); p.jeans('#0a0b0f'); } },
        'Vacationer': { wear: 'short shorts collar', top: '#ff7a72', legs: '#888c78', trim: '#ff7a72', print: function (p) { p.scatter(-0.6, 0.45, 0.6, 1.1, 0.105, function (x, z, n) { const c = n % 2 ? '#ffeb69' : '#ffb3a8'; for (let k = 0; k < 5; k++) p.line([[x, z], [x + Math.cos(k * 1.257 + n) * 0.034, z + Math.sin(k * 1.257 + n) * 0.034]], c, 0.014); }); p.front(function () { p.poly([[-0.065, 1.12], [0.065, 1.12], [0.05, 0.43], [-0.05, 0.43]], '#ff5a5a'); }); p.jeans('#453c3c'); } },
        'Venture Capitalist': { wear: 'long trousers collar', top: '#aba7be', legs: '#aba7be', trim: '#444250', print: function (p) { p.suit({ shirt: '#444250', tie: '#4a1fa8', lapel: '#bdb9cf', edge: '#6b6880', button: '#444250' }); p.jeans('#6b6880'); } }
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
        [false, true].forEach(function (back) {
            g.save();
            g.beginPath();
            g.rect(0, back ? c.height / 2 : 0, c.width, c.height / 2);
            g.clip();
            g.setTransform(k, 0, 0, -k, size / 2, (back ? c.height : c.height / 2) - 0.05 * k);
            const p = pen(g, back);
            p.box(-1.05, 0.425, 1.05, 1.2, o.top);
            p.box(-1.05, -0.06, 1.05, 0.425, o.legs || skin);
            if (o.print) o.print(p);
            g.restore();
        });
        return cache[key] = c;
    }

    R.outfits = { all: OUTFITS, picture: picture };
})(typeof globalThis !== 'undefined' ? globalThis : this);
