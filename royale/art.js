/* ============================================================
   Whale Royale — all the art that isn't a whale.

   Flat cartoon shapes with ink outlines, in calm colours so the
   whales stand out. Everything is drawn in code, in two parts:

     - "pictures": palms, rocks, huts... each drawn once into its
       own little canvas, then stamped wherever it's needed
     - the sea, islands and docks, drawn as shapes every frame

   To use real artwork instead: load an image and call
       art.replace('palmTop', image)
   It's stretched over the same area as the drawing it replaces.
   ============================================================ */

(function (root) {
    'use strict';
    const R = root.Royale = root.Royale || {};
    const M = R.map;

    const INK = '#1d1b20';              /* for whales, loot and anything that matters */
    const LINE = '#5a4f47';             /* the scenery's outline: softer, so it stays in the background */
    const C = {
        beyond: '#5d93a6', deep: '#6fa8ba', mid: '#80bcc0', shallow: '#97d2c6', foam: '#e8f6ef',
        shoreline: '#8a7346', wet: '#dcc695', sand: '#eedfb8', grass: '#bccf9c', grassEdge: '#a3ba84',
        plank: '#c79f6e', plankDark: '#a67f50', trunk: '#a9794b', trunkDark: '#87592f',
        leaf: '#8db583', leafDark: '#74a06f', rock: '#a3adb1', rockLight: '#c0c8ca', rockDark: '#828d92',
        thatch: '#dcb968', thatchDark: '#b98f43', wall: '#c9a079', wallDark: '#9c7350', crate: '#cf9f62', crateLight: '#e3bd85',
        coral: '#e0887a', gold: '#f4b740'
    };

    const SHARP = 2;                    /* pictures are drawn at twice their size */
    const pictures = {};

    /* a picture covers the box x0, y0 .. x1, y1 around its anchor point */
    function picture(name, x0, y0, x1, y1, draw) {
        const c = document.createElement('canvas');
        c.width = Math.ceil((x1 - x0) * SHARP);
        c.height = Math.ceil((y1 - y0) * SHARP);
        const g = c.getContext('2d');
        g.scale(SHARP, SHARP);
        g.translate(-x0, -y0);
        g.lineJoin = 'round';
        g.lineCap = 'round';
        g.strokeStyle = LINE;
        draw(g);
        pictures[name] = { img: c, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }

    function stamp(g, name, x, y, k) {
        const s = pictures[name];
        g.drawImage(s.img, x + s.x * k, y + s.y * k, s.w * k, s.h * k);
    }

    function replace(name, image) { if (pictures[name]) pictures[name].img = image; }

    function shape(g, pts, fill, line) {
        g.beginPath();
        pts.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); });
        g.closePath();
        if (fill) { g.fillStyle = fill; g.fill(); }
        if (line) { g.lineWidth = line; g.stroke(); }
    }

    function oval(g, x, y, rx, ry, fill, line) {
        g.beginPath();
        g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        if (fill) { g.fillStyle = fill; g.fill(); }
        if (line) { g.lineWidth = line; g.stroke(); }
    }

    /* ---------- the pictures ---------- */

    function rock(g, sea) {
        const pts = [[-40, 10], [-36, -14], [-18, -34], [10, -37], [33, -21], [41, 6], [31, 25], [4, 31], [-26, 27]];
        if (sea) {
            oval(g, 0, 18, 52, 22, 'rgba(232, 246, 239, 0.75)');
            oval(g, 0, 17, 44, 17, C.shallow);
        } else oval(g, 3, 24, 44, 13, 'rgba(110, 84, 40, 0.22)');
        shape(g, pts, C.rock);
        shape(g, [[-40, 10], [-36, -14], [-18, -34], [10, -37], [4, -16], [-16, -6]], C.rockLight);
        shape(g, [[31, 25], [41, 6], [33, -21], [20, 4], [4, 31]], C.rockDark);
        shape(g, pts, null, 4);
    }

    function leaf(g, angle, len, fill) {
        const tx = Math.cos(angle) * len, ty = Math.sin(angle) * len * 0.72 + 12;
        const nx = -Math.sin(angle) * 17, ny = Math.cos(angle) * 12;
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(tx * 0.5 + nx, ty * 0.45 + ny - 12, tx, ty);
        g.quadraticCurveTo(tx * 0.5 - nx, ty * 0.45 - ny - 4, 0, 0);
        g.fillStyle = fill;
        g.fill();
        g.lineWidth = 3.5;
        g.stroke();
        g.beginPath();
        g.moveTo(tx * 0.16, ty * 0.12 - 2);
        g.quadraticCurveTo(tx * 0.5, ty * 0.45 - 8, tx * 0.82, ty * 0.8);
        g.lineWidth = 1.6;
        g.globalAlpha = 0.35;
        g.stroke();
        g.globalAlpha = 1;
    }

    function build() {
        if (pictures.rock) return;
        picture('rock', -50, -44, 50, 42, function (g) { rock(g, false); });
        picture('searock', -56, -44, 56, 44, function (g) { rock(g, true); });

        picture('palmTrunk', -40, -84, 44, 20, function (g) {
            oval(g, 4, 6, 30, 10, 'rgba(110, 84, 40, 0.25)');
            g.beginPath();
            g.moveTo(-10, 6);
            g.quadraticCurveTo(-7, -38, 8, -80);
            g.lineTo(18, -78);
            g.quadraticCurveTo(8, -36, 11, 6);
            g.quadraticCurveTo(0, 12, -10, 6);
            g.fillStyle = C.trunk;
            g.fill();
            g.lineWidth = 3.5;
            g.stroke();
            g.strokeStyle = C.trunkDark;
            g.lineWidth = 2.5;
            [-8, -22, -36, -50].forEach(function (y) { const x = -y * 0.13; g.beginPath(); g.moveTo(x - 6, y); g.quadraticCurveTo(x + 1, y + 4, x + 7, y); g.stroke(); });
        });
        /* the leaves are separate, so they can fade when you swim under them */
        picture('palmTop', -82, -152, 108, -8, function (g) {
            g.translate(13, -80);
            [-1.95, -1.2, -2.7, -0.5, 3.35, 0.2, 2.5, 0.95, 1.75].forEach(function (a, i) { leaf(g, a, i < 3 ? 62 : 72, i % 2 ? C.leaf : C.leafDark); });
            oval(g, -5, 4, 7, 7, C.trunkDark, 3);
            oval(g, 8, 5, 7, 7, C.trunk, 3);
        });

        picture('hut', -112, -112, 112, 72, function (g) {
            oval(g, 4, 54, 100, 15, 'rgba(110, 84, 40, 0.22)');
            shape(g, [[-86, -20], [86, -20], [86, 54], [-86, 54]], C.wall);
            g.strokeStyle = C.wallDark;
            g.lineWidth = 2.5;
            for (let x = -62; x < 86; x += 24) { g.beginPath(); g.moveTo(x, -14); g.lineTo(x, 52); g.stroke(); }
            g.strokeStyle = LINE;
            shape(g, [[-86, -20], [86, -20], [86, 54], [-86, 54]], null, 4);
            shape(g, [[-18, 54], [-18, 8], [18, 8], [18, 54]], '#6b4930', 3.5);
            shape(g, [[42, 10], [68, 10], [68, 32], [42, 32]], '#8fc0c4', 3.5);
            shape(g, [[-68, 10], [-42, 10], [-42, 32], [-68, 32]], '#8fc0c4', 3.5);
            shape(g, [[-106, -4], [-72, -98], [72, -98], [106, -4], [80, 4], [54, -3], [27, 5], [0, -3], [-27, 5], [-54, -3], [-80, 4]], C.thatch);
            g.strokeStyle = C.thatchDark;
            g.lineWidth = 2.5;
            for (let k = -5; k <= 5; k++) { g.beginPath(); g.moveTo(k * 12, -88); g.lineTo(k * 17, -12); g.stroke(); }
            g.strokeStyle = LINE;
            shape(g, [[-106, -4], [-72, -98], [72, -98], [106, -4], [80, 4], [54, -3], [27, 5], [0, -3], [-27, 5], [-54, -3], [-80, 4]], null, 4);
        });

        picture('crate', -34, -44, 36, 36, function (g) {
            oval(g, 2, 26, 30, 8, 'rgba(110, 84, 40, 0.25)');
            shape(g, [[-25, -36], [25, -36], [25, -8], [-25, -8]], C.crateLight, 3.5);
            shape(g, [[-25, -8], [25, -8], [25, 26], [-25, 26]], C.crate, 3.5);
            g.lineWidth = 3;
            g.beginPath(); g.moveTo(-18, -2); g.lineTo(18, 20); g.moveTo(18, -2); g.lineTo(-18, 20); g.stroke();
        });

        picture('barrel', -26, -40, 28, 28, function (g) {
            oval(g, 2, 17, 23, 8, 'rgba(60, 40, 20, 0.3)');
            g.beginPath();
            g.moveTo(-17, -24);
            g.quadraticCurveTo(-24, -4, -17, 16);
            g.quadraticCurveTo(0, 24, 17, 16);
            g.quadraticCurveTo(24, -4, 17, -24);
            g.closePath();
            g.fillStyle = C.coral;
            g.fill();
            g.lineWidth = 3.5;
            g.stroke();
            oval(g, 0, -24, 17, 7, '#eba698', 3.5);
            g.lineWidth = 3;
            g.beginPath(); g.moveTo(-20, -4); g.quadraticCurveTo(0, 5, 20, -4); g.stroke();
        });

        picture('buoy', -16, -24, 16, 16, function (g) {
            oval(g, 0, 8, 13, 5, 'rgba(232, 246, 239, 0.6)');
            oval(g, 0, -2, 10, 11, C.coral, 3);
            g.fillStyle = C.foam;
            g.fillRect(-9, -5, 18, 6);
            oval(g, 0, -2, 10, 11, null, 3);
        });

        /* under each whale: a ripple in the water (or a puddle on a dock), a puff
           of sand on land.
           The front half is drawn over the whale, hiding the flat edge where
           its portrait ends. */
        picture('rippleBack', -62, -20, 62, 24, function (g) {
            oval(g, 0, 2, 56, 15, 'rgba(232, 246, 239, 0.45)');
            oval(g, 0, 2, 46, 11, 'rgba(60, 120, 135, 0.28)');
        });
        picture('rippleFront', -62, -14, 62, 26, function (g) {
            g.beginPath();
            g.ellipse(0, 0, 47, 12, 0, 0.02, Math.PI - 0.02);
            for (let k = 0; k < 6; k++) g.quadraticCurveTo(-47 + 94 * (k + 0.5) / 6, -5 + (k % 2) * 3, -47 + 94 * (k + 1) / 6, 0);
            g.fillStyle = C.foam;
            g.fill();
            g.strokeStyle = 'rgba(70, 130, 145, 0.75)';
            g.lineWidth = 2;
            g.beginPath();
            g.ellipse(0, 0, 47, 12, 0, 0.1, Math.PI - 0.1);
            g.stroke();
            g.strokeStyle = C.foam;
            g.beginPath();
            g.ellipse(0, 4, 56, 15, 0, 0.5, Math.PI - 0.5);
            g.stroke();
        });
        picture('puffBack', -62, -20, 62, 24, function (g) { oval(g, 0, 4, 52, 13, 'rgba(120, 90, 40, 0.25)'); });
        picture('puffFront', -62, -18, 62, 26, function (g) {
            g.beginPath();
            const lumps = [[-45, 0, 5], [-36, 2, 8], [-25, 4, 9], [-13, 6, 9], [0, 6, 10], [13, 6, 9], [25, 4, 9], [36, 2, 8], [45, 0, 5]];
            lumps.forEach(function (l) { g.moveTo(l[0] + l[2], l[1]); g.arc(l[0], l[1], l[2], 0, Math.PI * 2); });
            g.strokeStyle = C.shoreline;
            g.lineWidth = 3;
            g.stroke();
            g.fillStyle = '#e6d3a3';
            g.fill();
        });

        roundEdges();
    }

    /* ---------- the stand-in whale: only when a picture won't load at all ---------- */

    const BODY = 'M22 132 C22 92 58 70 100 72 C142 74 160 104 156 134 C152 166 120 180 84 178 C48 176 22 160 22 132 Z';
    const TAIL = 'M146 128 C166 120 172 98 186 86 C182 108 194 118 198 112 C192 136 170 148 148 146 Z';
    const BELLY = 'M30 146 C52 166 112 170 150 148 C140 170 112 180 84 178 C58 176 38 166 30 146 Z';

    function defaultWhale(g, size) {
        g.save();
        const k = size / 190;
        g.scale(-k, k);
        g.translate(-194, -16);                 /* the drawing faces left; whales here face right */
        g.lineJoin = 'round';
        g.lineCap = 'round';
        g.strokeStyle = INK;
        g.lineWidth = 6;
        [[TAIL, '#4f7bb0'], [BODY, '#4f7bb0'], [BELLY, '#d9e6f2']].forEach(function (s) {
            const p = new Path2D(s[0]);
            g.fillStyle = s[1];
            g.fill(p);
            g.stroke(p);
        });
        g.stroke(new Path2D('M44 132 Q62 146 84 136'));
        oval(g, 68, 112, 8, 8, INK);
        oval(g, 70.5, 109.5, 2.6, 2.6, '#fff');
        g.translate(101, 60);
        g.rotate(-0.17);
        g.fillStyle = INK;
        g.fillRect(-33, 0, 66, 10);
        g.fillRect(-19, -34, 38, 36);
        g.fillStyle = C.gold;
        g.fillRect(-19, -8, 38, 8);
        g.restore();
    }

    /* ---------- the sea and the islands ---------- */

    let isles = [];

    function smooth(pts) {
        const p = new Path2D();
        const n = pts.length;
        const mid = function (a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
        const start = mid(pts[n - 1], pts[0]);
        p.moveTo(start[0], start[1]);
        for (let i = 0; i < n; i++) {
            const m = mid(pts[i], pts[(i + 1) % n]);
            p.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
        }
        p.closePath();
        return p;
    }

    function roundEdges() {
        isles = M.islands.map(function (isle) {
            const ring = function (grow) { return smooth(M.outline(isle, grow, 36)); };
            return {
                x: isle.x, y: isle.y, reach: isle.reach + 70,
                mid: ring(M.SHALLOWS + 55), shallow: ring(M.SHALLOWS), foam: ring(13),
                shore: ring(0), sand: ring(-16), grass: isle.grass ? ring(-isle.r * 0.42) : null
            };
        });
    }

    /* view: { x0, y0, x1, y1 } in map units. t: seconds. */
    function ground(g, view, t) {
        g.fillStyle = C.beyond;
        g.fillRect(view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0);
        const E = M.EDGE, S = M.SIZE;
        const x0 = Math.max(view.x0, E), y0 = Math.max(view.y0, E);
        const x1 = Math.min(view.x1, S - E), y1 = Math.min(view.y1, S - E);
        g.fillStyle = C.deep;
        if (x1 > x0 && y1 > y0) g.fillRect(x0, y0, x1 - x0, y1 - y0);

        const seen = isles.filter(function (i) { return i.x + i.reach > view.x0 && i.x - i.reach < view.x1 && i.y + i.reach > view.y0 && i.y - i.reach < view.y1; });
        g.fillStyle = C.mid;
        seen.forEach(function (i) { g.fill(i.mid); });
        g.fillStyle = C.shallow;
        seen.forEach(function (i) { g.fill(i.shallow); });
        waves(g, view, t);

        g.lineJoin = 'round';
        seen.forEach(function (i) {
            g.strokeStyle = C.foam;
            g.globalAlpha = 0.55 + 0.2 * Math.sin(t * 1.3 + i.x);
            g.lineWidth = 9 + 4 * Math.sin(t * 1.3 + i.x);
            g.stroke(i.foam);
            g.globalAlpha = 1;
            g.fillStyle = C.wet;
            g.fill(i.shore);
            g.strokeStyle = C.shoreline;
            g.lineWidth = 4;
            g.stroke(i.shore);
            g.fillStyle = C.sand;
            g.fill(i.sand);
            if (i.grass) {
                g.fillStyle = C.grass;
                g.fill(i.grass);
                g.strokeStyle = C.grassEdge;
                g.lineWidth = 3;
                g.stroke(i.grass);
            }
        });
        M.docks.forEach(function (d) { if (d.x < view.x1 + 20 && d.x + d.w > view.x0 - 20 && d.y < view.y1 + 30 && d.y + d.h > view.y0 - 20) dock(g, d); });
    }

    /* little drifting wave marks: one path for all of them */
    const GAP = 190;
    function waves(g, view, t) {
        g.beginPath();
        for (let gy = Math.floor(view.y0 / GAP); gy <= view.y1 / GAP; gy++) {
            for (let gx = Math.floor(view.x0 / GAP); gx <= view.x1 / GAP; gx++) {
                const h = Math.abs(Math.sin(gx * 127.1 + gy * 311.7) * 43758.5) % 1;
                const x = (gx + 0.2 + h * 0.6) * GAP + Math.sin(t * 0.5 + h * 20) * 10;
                const y = (gy + 0.2 + (h * 7.3 % 1) * 0.6) * GAP;
                const w = 13 + h * 8;
                g.moveTo(x - w, y);
                g.quadraticCurveTo(x - w / 2, y - 7, x, y);
                g.quadraticCurveTo(x + w / 2, y + 7, x + w, y);
            }
        }
        g.strokeStyle = 'rgba(232, 246, 239, 0.38)';
        g.lineWidth = 3;
        g.lineCap = 'round';
        g.stroke();
    }

    function dock(g, d) {
        g.fillStyle = 'rgba(40, 90, 105, 0.28)';
        g.fillRect(d.x + 6, d.y + 12, d.w, d.h);
        g.fillStyle = C.plank;
        g.fillRect(d.x, d.y, d.w, d.h);
        g.beginPath();
        if (d.w > d.h) for (let x = d.x + 24; x < d.x + d.w - 6; x += 24) { g.moveTo(x, d.y + 3); g.lineTo(x, d.y + d.h - 3); }
        else for (let y = d.y + 24; y < d.y + d.h - 6; y += 24) { g.moveTo(d.x + 3, y); g.lineTo(d.x + d.w - 3, y); }
        g.strokeStyle = C.plankDark;
        g.lineWidth = 2.5;
        g.stroke();
        g.strokeStyle = LINE;
        g.lineWidth = 4;
        g.strokeRect(d.x, d.y, d.w, d.h);
    }

    /* the buoy line around the map */
    function buoys(g, view, t) {
        const E = M.EDGE, S = M.SIZE, step = 120;
        function at(x, y) { if (x > view.x0 - 20 && x < view.x1 + 20 && y > view.y0 - 20 && y < view.y1 + 30) stamp(g, 'buoy', x, y + Math.sin(t * 2 + x + y) * 2, 1); }
        for (let k = E; k <= S - E; k += step) { at(k, E); at(k, S - E); at(E, k); at(S - E, k); }
    }

    /* the whole map, small */
    function minimap(size) {
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const g = c.getContext('2d');
        const k = size / M.SIZE;
        g.scale(k, k);
        g.fillStyle = C.deep;
        g.fillRect(0, 0, M.SIZE, M.SIZE);
        g.fillStyle = C.shallow;
        isles.forEach(function (i) { g.fill(i.shallow); });
        isles.forEach(function (i) {
            g.fillStyle = C.sand;
            g.fill(i.shore);
            if (i.grass) { g.fillStyle = C.grass; g.fill(i.grass); }
            g.strokeStyle = INK;
            g.lineWidth = 14;
            g.stroke(i.shore);
        });
        g.fillStyle = C.plankDark;
        M.docks.forEach(function (d) { g.fillRect(d.x, d.y, d.w, d.h); });
        return c;
    }

    R.art = {
        INK: INK, colors: C,
        build: build, stamp: stamp, replace: replace, pictures: pictures,
        ground: ground, buoys: buoys, minimap: minimap, defaultWhale: defaultWhale
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);
