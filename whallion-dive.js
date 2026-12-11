/* Whallion: the dive scene. A column of sea that darkens with depth,
   our pfp whale sinking through it, bubbles, and a splash on every
   answer. Under prefers-reduced-motion it draws still frames only.
     const scene = WhallionDive.create(canvas, { whale: 'images/pfp/whale-0.svg' });
     scene.start()      the whale hits the water
     scene.dive(m)      sink to m metres, with a splash
     scene.set(m)       jump to m metres (a resumed dive, the results) */
(function (root) {
    'use strict';
    const INK = '#1d1b20', PAPER = '#fffaf1';
    /* water colour by depth (metres) */
    const WATER = [[0, [131, 199, 179]], [120, [79, 155, 176]], [300, [47, 111, 143]], [500, [31, 63, 95]], [700, [20, 36, 58]], [1000, [10, 18, 30]]];

    function waterAt(d) {
        if (d <= WATER[0][0]) return WATER[0][1];
        for (let i = 1; i < WATER.length; i++) {
            if (d <= WATER[i][0]) {
                const a = WATER[i - 1], b = WATER[i], t = (d - a[0]) / (b[0] - a[0]);
                return [0, 1, 2].map(function (k) { return Math.round(a[1][k] + (b[1][k] - a[1][k]) * t); });
            }
        }
        return WATER[WATER.length - 1][1];
    }
    function rgb(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a == null ? 1 : a) + ')'; }

    function create(canvas, options) {
        options = options || {};
        const ctx = canvas.getContext('2d');
        const still = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const img = new Image();
        let W = 0, H = 0, dpr = 1, shown = 0, target = 0, clock = 0, last = 0, raf = 0, spawn = 0;
        const bubbles = [], snow = [], rings = [], drops = [];

        img.onload = function () { draw(); };
        img.src = options.whale || 'images/pfp/whale-0.svg';

        function scale() { return Math.max(1.4, H / 150); }          // pixels per metre
        function whaleY() { return H * 0.42; }
        function radius() { return Math.max(15, Math.min(56, H * 0.11)); }
        function yOf(depth) { return whaleY() + (depth - shown) * scale(); }

        function resize() {
            const r = canvas.getBoundingClientRect();
            dpr = Math.min(2, root.devicePixelRatio || 1);
            W = r.width; H = r.height;
            canvas.width = Math.max(1, Math.round(W * dpr));
            canvas.height = Math.max(1, Math.round(H * dpr));
            snow.length = 0;
            for (let i = 0; i < Math.round(W * H / 4000); i++) snow.push({ x: Math.random() * W, y: Math.random() * H, r: 0.6 + Math.random() * 1.4, v: 4 + Math.random() * 8 });
            draw();
        }

        function bubble(x, y, big) {
            bubbles.push({ x: x, y: y, r: (big ? 3 : 2) + Math.random() * (big ? 5 : 3), v: 38 + Math.random() * 40, p: Math.random() * 6.3 });
        }

        function update(dt) {
            const before = shown;
            shown += (target - shown) * (1 - Math.exp(-dt * 2.2));
            if (Math.abs(target - shown) < 0.05) shown = target;
            const moved = (shown - before) * scale();
            const surface = yOf(0), R = radius(), wx = W * 0.4, wy = whaleY();
            spawn += dt * (Math.abs(target - shown) > 1 ? 22 : 1.3);
            while (spawn >= 1) { spawn--; bubble(wx + (Math.random() - 0.5) * R, wy - R * 0.6, false); }
            for (let i = bubbles.length - 1; i >= 0; i--) {
                const b = bubbles[i];
                b.y -= b.v * dt + moved; b.p += dt * 3; b.x += Math.sin(b.p) * 0.4;
                if (b.y < Math.max(-10, surface)) bubbles.splice(i, 1);
            }
            snow.forEach(function (s) {
                s.y -= moved * 0.6 - s.v * dt * 0.2;
                if (s.y < 0) s.y += H; else if (s.y > H) s.y -= H;
            });
            for (let i = rings.length - 1; i >= 0; i--) { rings[i].t += dt; if (rings[i].t > 0.9) rings.splice(i, 1); }
            for (let i = drops.length - 1; i >= 0; i--) {
                const d = drops[i];
                d.vy += 520 * dt; d.x += d.vx * dt; d.y += d.vy * dt - moved;
                if (d.y > yOf(0) + 4) drops.splice(i, 1);
            }
        }

        function draw() {
            if (!W || !H) return;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            const k = scale(), top = shown - whaleY() / k, bottom = top + H / k, surface = yOf(0);

            // sky, then the sea column
            ctx.fillStyle = PAPER;
            ctx.fillRect(0, 0, W, H);
            const from = Math.max(0, surface);
            if (from < H) {
                const g = ctx.createLinearGradient(0, from, 0, H);
                for (let i = 0; i <= 4; i++) {
                    const d = Math.max(0, top) + (bottom - Math.max(0, top)) * i / 4;
                    g.addColorStop(i / 4, rgb(waterAt(d)));
                }
                ctx.fillStyle = g;
                ctx.fillRect(0, from, W, H - from);
            }

            // sun rays near the surface
            const rays = Math.max(0, 1 - Math.max(0, top) / 160);
            if (rays > 0 && from < H) {
                ctx.save();
                ctx.globalAlpha = 0.16 * rays;
                ctx.fillStyle = PAPER;
                for (let i = 0; i < 3; i++) {
                    const x = W * (0.15 + i * 0.3) + Math.sin(clock * 0.3 + i) * 10;
                    ctx.beginPath();
                    ctx.moveTo(x, from); ctx.lineTo(x + W * 0.08, from);
                    ctx.lineTo(x + W * 0.2, H); ctx.lineTo(x + W * 0.05, H);
                    ctx.fill();
                }
                ctx.restore();
            }

            // marine snow, the deeper the more of it
            const murk = Math.min(1, Math.max(0, top) / 220);
            if (murk > 0) {
                ctx.fillStyle = rgb([255, 250, 241], 0.5 * murk);
                snow.forEach(function (s) { if (s.y > surface) { ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.29); ctx.fill(); } });
            }

            // the surface, a wavy ink line
            if (surface > -8 && surface < H + 8) {
                ctx.beginPath();
                for (let x = 0; x <= W; x += 6) {
                    const y = surface + Math.sin(x / 22 + clock * 2) * 2.5;
                    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                }
                ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
            }

            // the depth ruler on the right
            const light = waterAt(Math.max(0, (top + bottom) / 2))[0] < 90;
            ctx.strokeStyle = light ? 'rgba(255,250,241,0.55)' : 'rgba(29,27,32,0.45)';
            ctx.fillStyle = light ? 'rgba(255,250,241,0.8)' : 'rgba(29,27,32,0.7)';
            ctx.lineWidth = 2;
            ctx.font = '800 11px Nunito, sans-serif';
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            for (let m = Math.max(10, Math.ceil(top / 10) * 10); m <= bottom; m += 10) {
                const y = yOf(m), long = m % 50 === 0;
                ctx.beginPath(); ctx.moveTo(W, y); ctx.lineTo(W - (long ? 16 : 8), y); ctx.stroke();
                if (m % 100 === 0 && H > 90) ctx.fillText(m + ' m', W - 20, y);
            }

            // bubbles
            ctx.lineWidth = 1.5;
            bubbles.forEach(function (b) {
                ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.29);
                ctx.fillStyle = 'rgba(255,250,241,0.18)'; ctx.fill();
                ctx.strokeStyle = 'rgba(255,250,241,0.85)'; ctx.stroke();
            });

            // the whale: a pfp token with an ink outline and a hard shadow
            const R = radius(), wx = W * 0.4, wy = whaleY() + (still ? 0 : Math.sin(clock * 1.6) * 3);
            const tilt = -Math.min(0.45, Math.max(0, target - shown) * 0.006);
            ctx.save();
            ctx.translate(wx, wy);
            ctx.rotate(tilt);
            ctx.beginPath(); ctx.arc(4, 4, R, 0, 6.29); ctx.fillStyle = INK; ctx.fill();
            ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.29); ctx.fillStyle = '#83c7b3'; ctx.fill();
            if (img.complete && img.naturalWidth) {
                ctx.save(); ctx.clip(); ctx.drawImage(img, -R, -R, R * 2, R * 2); ctx.restore();
            }
            ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
            ctx.restore();

            // splash rings and drops
            rings.forEach(function (r) {
                const p = r.t / 0.9;
                ctx.beginPath(); ctx.arc(wx, whaleY(), R * (1.1 + p * 1.6), 0, 6.29);
                ctx.lineWidth = 3 * (1 - p) + 0.5; ctx.strokeStyle = 'rgba(255,250,241,' + (1 - p) + ')'; ctx.stroke();
            });
            drops.forEach(function (d) {
                ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 6.29);
                ctx.fillStyle = PAPER; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
            });
        }

        function frame(now) {
            const dt = Math.min(0.05, (now - (last || now)) / 1000);
            last = now; clock += dt;
            update(dt);
            draw();
            raf = root.requestAnimationFrame(frame);
        }

        if (root.ResizeObserver) new root.ResizeObserver(resize).observe(canvas);
        root.addEventListener('resize', resize);
        resize();
        if (!still) raf = root.requestAnimationFrame(frame);

        /* off-screen, the sea stops (phone batteries); set() and dive() still draw */
        if (root.IntersectionObserver && !still) {
            new root.IntersectionObserver(function (seen) {
                const on = seen[seen.length - 1].isIntersecting;
                if (on && !raf) { last = 0; raf = root.requestAnimationFrame(frame); }
                if (!on && raf) { root.cancelAnimationFrame(raf); raf = 0; }
            }).observe(canvas);
        }

        function burst() {
            if (still) return;
            rings.push({ t: 0 });
            const R = radius();
            for (let i = 0; i < 14; i++) bubble(W * 0.4 + (Math.random() - 0.5) * R * 1.6, whaleY() + (Math.random() - 0.5) * R, true);
        }

        return {
            start: function () {
                if (still) { draw(); return; }
                const x = W * 0.4, y = yOf(0);
                for (let i = 0; i < 16; i++) drops.push({ x: x + (Math.random() - 0.5) * 20, y: y, r: 2 + Math.random() * 3.5, vx: (Math.random() - 0.5) * 220, vy: -120 - Math.random() * 200 });
                burst();
            },
            dive: function (m) { target = Math.max(0, m); if (still) { shown = target; draw(); } else burst(); },
            set: function (m) { shown = target = Math.max(0, m); bubbles.length = 0; draw(); },
            resize: resize
        };
    }

    root.WhallionDive = { create: create, waterAt: waterAt };
})(window);
