/* ============================================================
   Whale Royale — the match on screen: camera, drawing, minimap.

       Royale.game.watch(pod)              the sea behind the menus
       Royale.game.play({ me, others })    a match, as whale `me`
       Royale.game.pause(true / false)

   The rules are in sim.js and run 60 times a second whatever the
   screen does; this file only draws what they say: in 3D through
   sea3d.js where the device can, otherwise flat on a canvas.
   ============================================================ */

(function (root) {
    'use strict';
    const R = root.Royale = root.Royale || {};
    const D = R.data, M = R.map, A = R.art, SIM = R.sim;

    const FEET = 31;                    /* a whale's waterline, below its middle */
    const WAKES = 90;                   /* at most this many ripples and puffs at once */

    let canvas, g, mini, miniG, miniMap, els;
    let W = 0, H = 0, zoom = 1, ratio = 1;
    let game = null, whales = [], commands = [];
    let mode = 'off', paused = false, last = 0, owed = 0, clock = 0, frames = 0;
    let quality = 'auto', slow = 0, three = false, level = 'high', guess = 'high';
    const LEVELS = ['low', 'medium', 'high'];
    const cam = { x: M.SIZE / 2, y: M.SIZE / 2 };
    const view = { x0: 0, y0: 0, x1: 0, y1: 0 };
    const wakes = [];
    const stack = [];                   /* what's on screen, back to front */
    let wakeAt = 0, stale = false;

    /* ---------- screen size and sharpness ---------- */

    function topRatio() {
        const most = Math.min(window.devicePixelRatio || 1, 2);
        return quality === 'low' ? 1 : quality === 'medium' ? Math.min(most, 1.5) : most;
    }

    function size() {
        W = window.innerWidth;
        H = window.innerHeight;
        /* whales stay 65 to 80 pixels; only a huge screen zooms in, so it can't see half the map */
        zoom = Math.max(0.85, Math.min(1.03, Math.sqrt(W * H / (1280 * 720))), W / 1900, H / 1150);
        canvas.width = Math.round(W * ratio);
        canvas.height = Math.round(H * ratio);
        stale = true;                    /* resizing wipes the canvas */
        if (three) R.sea3d.size();
    }

    /* "auto" trades sharpness for smoothness on a phone that can't keep up */
    function watchSpeed(dt) {
        if (quality !== 'auto' || clock < 3) return;           /* the first seconds of a match always stutter */
        if (three) {                                            /* in 3D, a level down: fewer shadows and waves */
            slow = dt > 1 / 42 ? slow + 1 : Math.max(0, slow - 0.5);
            if (slow > 45 && level !== 'low') { level = LEVELS[LEVELS.indexOf(level) - 1]; R.sea3d.level(level); slow = 0; }
            return;
        }
        if (ratio <= 1) return;
        slow = dt > 1 / 42 ? slow + 1 : Math.max(0, slow - 0.5);
        if (slow > 45) { ratio = Math.max(1, ratio - 0.5); slow = 0; size(); }
    }

    /* ---------- whales ---------- */

    function label(text, mine) {
        const c = document.createElement('canvas');
        const font = '400 34px "Lilita One", "Arial Rounded MT Bold", sans-serif';
        let x = c.getContext('2d');
        x.font = font;
        c.width = Math.ceil(x.measureText(text).width) + 20;
        c.height = 50;
        x = c.getContext('2d');
        x.font = font;
        x.textBaseline = 'middle';
        x.lineJoin = 'round';
        x.lineWidth = 9;
        x.strokeStyle = A.INK;
        x.strokeText(text, 10, 26);
        x.fillStyle = mine ? '#ffcd5e' : '#fffaf1';
        x.fillText(text, 10, 26);
        return c;
    }

    function cast(list) {
        whales = list.map(function (w, i) {
            return { look: w, label: label('#' + w.id, mode === 'play' && i === 0), face: 1, by: 0, x: 0, y: 0 };
        });
    }

    function drawWhale(w, p, t) {
        const s = w.look.sprite;
        if (!s) return;
        const wet = p.ground !== M.SAND;
        const go = Math.min(1, Math.sqrt(p.vx * p.vx + p.vy * p.vy) / 200);
        const side = Math.cos(p.aim);
        if (Math.abs(side) > 0.12) w.face = side > 0 ? 1 : -1;

        const beat = Math.sin(t * 10 + p.i * 1.7), calm = Math.sin(t * 2.2 + p.i);
        const fy = w.y + FEET;
        const size = D.whale.size;
        A.stamp(g, wet ? 'rippleBack' : 'puffBack', w.x, fy, 1);
        g.save();
        g.translate(w.x, fy + 3 + calm * 1.2 + beat * 2 * go);
        g.rotate(p.vx / 4200);
        g.scale(w.face * (1 + beat * 0.035 * go), 1 - beat * 0.045 * go);
        g.drawImage(s.img, -s.w * size / 2, -s.h * size, s.w * size, s.h * size);
        g.restore();
        if (wet) A.stamp(g, 'rippleFront', w.x, fy + 2, 0.9 + calm * 0.02);
        else A.stamp(g, 'puffFront', w.x, fy + 2, 0.82);
    }

    function drawLabel(w) {
        const s = w.look.sprite;
        if (!s) return;
        const h = 18, wide = h * w.label.width / w.label.height;
        g.drawImage(w.label, w.x - wide / 2, w.by - s.h * D.whale.size - h - 2, wide, h);
    }

    /* ---------- ripples and sand left behind ---------- */

    function leaveWakes(t) {
        if (t < wakeAt) return;
        wakeAt = t + 0.13;
        game.players.forEach(function (p, i) {
            const w = whales[i];
            if (!w.look.sprite || p.ground === M.DOCK || p.vx * p.vx + p.vy * p.vy < 4000 || !seen(w.x, w.y, 60)) return;
            if (wakes.length >= WAKES) wakes.shift();
            wakes.push({ x: w.x - p.vx * 0.08, y: w.y + FEET - p.vy * 0.05, born: t, wet: p.ground !== M.SAND });
        });
    }

    function drawWakes(t) {
        for (let i = wakes.length - 1; i >= 0; i--) {
            const k = wakes[i], age = (t - k.born) / (k.wet ? 1.1 : 0.55);
            if (age >= 1) { wakes.splice(i, 1); continue; }
            g.globalAlpha = (1 - age) * (k.wet ? 0.5 : 0.75);
            g.beginPath();
            if (k.wet) {
                g.ellipse(k.x, k.y, 24 + age * 32, 7 + age * 10, 0, 0, Math.PI * 2);
                g.strokeStyle = A.colors.foam;
                g.lineWidth = 3;
                g.stroke();
            } else {
                g.arc(k.x, k.y - age * 8, 7 + age * 10, 0, Math.PI * 2);
                g.fillStyle = A.colors.wet;
                g.fill();
            }
        }
        g.globalAlpha = 1;
    }

    /* ---------- one frame ---------- */

    function seen(x, y, r) { return x + r > view.x0 && x - r < view.x1 && y + r > view.y0 && y - r < view.y1; }
    function backToFront(a, b) { return a.by - b.by; }

    /* things that would hide your whale turn see-through */
    function fade(s, hidden) {
        s.fade = (s.fade === undefined ? 1 : s.fade) + ((hidden ? 0.35 : 1) - (s.fade === undefined ? 1 : s.fade)) * 0.18;
        return s.fade;
    }

    const RISE = { palm: 6, rock: 14, searock: 14, hut: 54, crate: 25, barrel: 17 };
    M.solids.forEach(function (s) { s.by = s.y + RISE[s.kind]; });

    function drawSolid(s, hero) {
        if (s.kind === 'rock' || s.kind === 'searock') A.stamp(g, s.kind, s.x, s.y, s.r / 38);
        else if (s.kind === 'palm') A.stamp(g, 'palmTrunk', s.x, s.y, 1);
        else if (s.kind === 'hut') {
            g.globalAlpha = fade(s, hero && Math.abs(hero.x - s.x) < 112 && hero.y < s.y - 20 && hero.y > s.y - 150);
            A.stamp(g, 'hut', s.x, s.y, 1);
            g.globalAlpha = 1;
        } else A.stamp(g, s.kind, s.x, s.y, 1);
    }

    function draw(t, part) {
        const hero = mode === 'play' ? whales[0] : null;
        stale = false;
        game.players.forEach(function (p, i) {
            const w = whales[i];
            w.x = p.px + (p.x - p.px) * part;
            w.y = p.py + (p.y - p.py) * part;
            w.by = w.y + FEET;
            w.p = p;
        });
        if (three && hero) { R.sea3d.draw(t, part); return; }
        if (hero) {
            cam.x = hero.x;
            cam.y = hero.y;
        } else {                         /* a slow tour behind the menus */
            cam.x = M.SIZE / 2 + Math.cos(t * 0.05) * 260;
            cam.y = M.SIZE / 2 + 170 + Math.sin(t * 0.07) * 200;
        }
        view.x0 = cam.x - W / zoom / 2; view.x1 = cam.x + W / zoom / 2;
        view.y0 = cam.y - H / zoom / 2; view.y1 = cam.y + H / zoom / 2;

        const k = zoom * ratio;
        g.setTransform(k, 0, 0, k, -view.x0 * k, -view.y0 * k);
        g.globalAlpha = 1;
        A.ground(g, view, t);
        A.buoys(g, view, t);
        leaveWakes(t);
        drawWakes(t);

        stack.length = 0;
        for (const s of M.solids) if (seen(s.x, s.y, 160)) stack.push(s);
        for (const w of whales) if (seen(w.x, w.y, 90)) stack.push(w);
        stack.sort(backToFront);
        for (const s of stack) { if (s.kind) drawSolid(s, hero); else drawWhale(s, s.p, t); }
        for (const s of stack) {
            if (s.kind !== 'palm') continue;
            const sway = Math.sin(t * 1.1 + s.x) * 2;
            g.globalAlpha = fade(s, hero && Math.abs(hero.x - s.x - 13) < 75 && hero.y > s.y - 135 && hero.y < s.y + 5);
            A.stamp(g, 'palmTop', s.x + sway, s.y, 1);
            g.globalAlpha = 1;
        }
        if (!hero) return;
        for (const s of stack) if (!s.kind) drawLabel(s);
        pointer(hero);
    }

    /* where you're aiming */
    function pointer(w) {
        const a = game.players[0].aim;
        g.save();
        g.translate(w.x + Math.cos(a) * 66, w.y + Math.sin(a) * 66);
        g.rotate(a);
        g.beginPath();
        g.moveTo(11, 0); g.lineTo(-7, -9); g.lineTo(-3, 0); g.lineTo(-7, 9);
        g.closePath();
        g.lineJoin = 'round';
        g.lineWidth = 5;
        g.strokeStyle = A.INK;
        g.stroke();
        g.fillStyle = '#ffcd5e';
        g.fill();
        g.restore();
    }

    function drawMini() {
        const s = mini.width, k = s / M.SIZE, p = whales[0];
        miniG.drawImage(miniMap, 0, 0);
        miniG.lineWidth = 3;
        miniG.strokeStyle = 'rgba(255, 250, 241, 0.9)';
        if (three) {                     /* the camera leans, so what it sees is wider at the top */
            const f = R.sea3d.footprint();
            miniG.beginPath();
            f.forEach(function (c, i) { if (i) miniG.lineTo(c.x * k, c.y * k); else miniG.moveTo(c.x * k, c.y * k); });
            miniG.closePath();
            miniG.save();
            miniG.clip(new Path2D('M0 0H' + s + 'V' + s + 'H0Z'));
            miniG.stroke();
            miniG.restore();
        } else miniG.strokeRect(view.x0 * k, view.y0 * k, (view.x1 - view.x0) * k, (view.y1 - view.y0) * k);
        miniG.beginPath();
        miniG.arc(p.x * k, p.y * k, 8, 0, Math.PI * 2);
        miniG.fillStyle = '#ffcd5e';
        miniG.fill();
        miniG.strokeStyle = A.INK;
        miniG.lineWidth = 4;
        miniG.stroke();
    }

    /* ---------- the loop ---------- */

    function tick() {
        for (let i = 0; i < game.players.length; i++) {
            const p = game.players[0];
            commands[i] = mode === 'play' && i === 0
                ? (three ? R.input.read(p.x, p.y, R.sea3d.toMap) : R.input.read((p.x - view.x0) * zoom, (p.y - view.y0) * zoom))
                : R.bots.think(game, i);
        }
        SIM.step(game, commands);
    }

    function frame(now) {
        requestAnimationFrame(frame);
        if (mode === 'off') return;
        const dt = (now - last) / 1000;
        if (mode === 'watch' && dt < 1 / 32) return;             /* the menus' backdrop runs at half speed */
        last = now;
        if (document.hidden) return;
        if (paused) { if (stale) draw(clock, 1); return; }
        if (mode === 'play') watchSpeed(dt);
        const step = Math.min(dt, 0.1);                          /* after a hiccup, carry on from here */
        clock += step;
        owed += step;
        while (owed >= SIM.DT) { tick(); owed -= SIM.DT; }
        draw(clock, owed / SIM.DT);
        if (mode === 'play' && frames % 6 === 0) drawMini();
        frames++;
        if (els.fps && !els.fps.hidden && frames % 20 === 0) els.fps.textContent = Math.round(1 / Math.max(dt, 0.001)) + ' fps';
    }

    function begin(how, list, seed, made) {
        if (three) R.sea3d.stop();
        mode = how;
        clock = 0;
        slow = 0;
        paused = false;
        owed = 0;
        wakes.length = 0;
        wakeAt = 0;
        last = performance.now();
        game = SIM.create({ seed: seed, players: list.map(function (w) { return { whale: w.id }; }) });
        commands = [];
        cast(list);
        if (how === 'watch') gather();
        if (three && how === 'play') R.sea3d.start(game, whales.map(function (w) { return { id: w.look.id, label: w.label }; }), made);
    }

    /* behind the menus, everyone hangs out around the middle island */
    function gather() {
        game.players.forEach(function (p, i) {
            const a = i * 2.4, d = 310 + (i * 97) % 270;
            const x = M.SIZE / 2 + Math.cos(a) * d * 1.3, y = M.SIZE / 2 + 170 + Math.sin(a) * d * 0.8;
            if (M.clear(x, y, D.whale.radius)) { p.x = p.px = x; p.y = p.py = y; p.ground = M.terrain(x, y); }
        });
    }

    function setup(parts) {
        els = parts;
        canvas = parts.canvas;
        g = canvas.getContext('2d', { alpha: false });
        mini = parts.mini;
        miniG = mini.getContext('2d');
        A.build();
        miniMap = A.minimap(mini.width);
        three = !!parts.three && R.sea3d.setup(parts.three);
        ratio = topRatio();
        size();
        window.addEventListener('resize', size);
        requestAnimationFrame(frame);
    }

    R.game = {
        setup: setup,
        watch: function (pod) { begin('watch', pod.whales, 7); },
        play: function (o) { begin('play', [o.me].concat(o.others), Math.floor(Math.random() * 1e9), o.made); R.input.reset(); },
        stop: function () { mode = 'off'; if (three) R.sea3d.stop(); },
        pause: function (on) { paused = !!on; last = performance.now(); R.input.reset(); },
        /* 'auto', 'high', 'medium' or 'low'; auto starts at the level this device looks able for */
        quality: function (q, start) {
            quality = q;
            guess = start || guess;
            level = q === 'auto' ? guess : q;
            slow = 0;
            ratio = topRatio();
            if (three) R.sea3d.level(level);
            if (canvas) size();
        },
        three: function () { return three; },
        /* for tests */
        peek: function () { return { mode: mode, paused: paused, game: game, whales: whales, view: view, zoom: zoom, ratio: ratio, frames: frames, three: three, level: level }; }
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);
