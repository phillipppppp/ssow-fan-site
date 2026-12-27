/* ============================================================
   Whale World — zooming: close, normal and far.

       const zoom = WorldZoom.start('normal');
       zoom.set(WorldZoom.levels(width, height, dpr, map));    when the window changes
       zoom.next();   zoom.by(1);   zoom.by(-1);               the Z key, + and -
       zoom.step(16)                                           one moment later: how big an art pixel is now

   In each view an art pixel is a whole number of screen pixels, so all of
   them are equally big and sharp. Only on the way from one view to the
   next, and between two fingers, it is something in between.

   listen() at the end brings the keys, the mouse wheel, the buttons and
   two fingers. Everything above it is plain sums, for
   tools/test-world-zoom.js.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.WorldZoom = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const NAMES = ['far', 'normal', 'close'];
    const LEAST = [360, 330];            /* the normal view shows at least so much of the town, in art pixels ... */
    const SMALL = [320, 280];            /* ... on a small window a bit less, or the whales would be tiny */
    const GLIDE = 260;                   /* ms from one view to the next */
    const ENOUGH = 1.15;                 /* two fingers that move apart (or together) more than this want another view */

    /* w, h: the window in CSS pixels; dpr: how many screen pixels make one of those; map: how big it is.
       How many screen pixels an art pixel gets in each view. Where the far view would show more than the whole map, it is the normal one. */
    function levels(w, h, dpr, map) {
        const wide = w * dpr, high = h * dpr, fits = function (least) { return Math.floor(Math.min(wide / least[0], high / least[1])); };
        const most = Math.max(1, Math.ceil(Math.max(wide / map.w, high / map.h) - 0.001));
        const normal = Math.max(most, fits(LEAST), fits(SMALL) >= 2 ? 2 : 1);
        return { far: Math.max(most, Math.min(normal, Math.round(normal * 0.55))), normal: normal, close: normal + Math.max(1, Math.ceil(normal * 0.66)) };
    }

    /* the canvas for that: how many art pixels fill the window */
    function fit(w, h, dpr, pixel) { return { pixel: pixel, w: Math.ceil(w * dpr / pixel - 0.001), h: Math.ceil(h * dpr / pixel - 0.001) }; }

    /* ---------- which view, and the way there ---------- */

    function start(name) {
        let wish = NAMES.includes(name) ? name : 'normal', steps = { far: 1, normal: 1, close: 1 };
        let now = 0, from = 0, ms = 0, held = 0;             /* now: the zoom of this moment; held: the one where two fingers began, or 0 */

        /* the views that this screen really has */
        const list = function () { return NAMES.filter(function (n) { return n === 'normal' || steps[n] !== steps.normal; }); };
        const level = function () { return list().includes(wish) ? wish : 'normal'; };
        const go = function (n) { wish = n; from = now; ms = 0; };
        const at = function (d) { const all = list(), i = all.indexOf(level()) + d; return all[i]; };

        return {
            level: level,
            wish: function () { return wish; },
            set: function (l) { steps = l; now = from = steps[level()]; ms = GLIDE; held = 0; },
            can: function (d) { return !!at(d); },
            by: function (d) { const n = at(d); if (!n) return false; go(n); return true; },
            next: function () { const all = list(); go(at(-1) || all[all.length - 1]); },
            hold: function () { held = now; },
            pinch: function (ratio) { if (held) now = Math.max(steps.far, Math.min(steps.close, held * ratio)); },
            /* the fingers are gone: to the nearest view, but at least one further when they clearly wanted that */
            drop: function () {
                if (!held) return;
                const all = list(), far = function (n) { return Math.abs(Math.log(now / steps[n])); }, was = level(), moved = now / held;
                let to = all.reduce(function (a, b) { return far(b) < far(a) ? b : a; });
                if (to === was && moved > ENOUGH) to = at(1) || was;
                if (to === was && moved < 1 / ENOUGH) to = at(-1) || was;
                held = 0;
                go(to);
            },
            step: function (past, calm) {
                const to = steps[level()];
                if (held || now === to) return now;
                ms += past;
                const k = calm ? 1 : Math.min(1, ms / GLIDE), soft = k * k * (3 - 2 * k);
                now = k === 1 ? to : from * Math.pow(to / from, soft);
                return now;
            }
        };
    }

    /* ---------- the mouse wheel ----------
       wheel()(how far, when) says 1 for closer, -1 for further away, 0 for nothing yet. One click of a wheel is
       enough; the many small moves of a touchpad are put together first. */
    const CLICK = 50, PAUSE = 250, WAIT = 140;
    function wheel() {
        let sum = 0, last = -Infinity, free = -Infinity;
        return function (delta, now) {
            if (now - last > PAUSE) sum = 0;
            last = now;
            if (now < free) return 0;
            sum += delta;
            if (Math.abs(sum) < CLICK) return 0;
            const way = sum < 0 ? 1 : -1;
            sum = 0;
            free = now + WAIT;
            return way;
        };
    }

    /* ---------- keys ---------- */

    function typing(e) { const t = e.target || {}; return /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName || '') || !!t.isContentEditable; }

    /* the key with this letter on it, wherever it is on the keyboard: just pressed, alone, and not while you type. A slider is not typing. */
    function letter(e, which) { return String(e.key).toLowerCase() === which && !e.repeat && !e.isComposing && !e.ctrlKey && !e.metaKey && !e.altKey && (!typing(e) || e.target.type === 'range'); }

    /* on a French keyboard Z is the one that walks up */
    function isZ(e) { return letter(e, 'z') && e.code !== 'KeyW'; }

    /* ---------- on the page ----------
       o: { zoom, town: the canvas, closer, further: the two buttons, scrolls: what may scroll by itself, as a selector, changed: called after every new view } */
    function listen(o) {
        const zoom = o.zoom, turn = wheel(), fingers = new Map();
        const done = function (yes) { if (yes !== false) o.changed(); };
        const apart = function () { const p = Array.from(fingers.values()); return Math.max(1, Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y)); };
        let wide = 0;

        window.addEventListener('keydown', function (e) { if (isZ(e)) { zoom.next(); done(); } });
        o.closer.addEventListener('click', function () { done(zoom.by(1)); });
        o.further.addEventListener('click', function () { done(zoom.by(-1)); });

        /* With Ctrl held down, or two fingers on a touchpad, the browser would make the whole page bigger. */
        window.addEventListener('wheel', function (e) {
            if (!e.ctrlKey && e.target.closest && e.target.closest(o.scrolls)) return;
            e.preventDefault();
            const way = turn(e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1) * (e.ctrlKey ? 4 : 1), performance.now());
            if (way) done(zoom.by(way));
        }, { passive: false });

        o.town.addEventListener('pointerdown', function (e) {
            if (e.pointerType !== 'touch' || fingers.size === 2) return;
            fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (fingers.size === 2) { wide = apart(); zoom.hold(); }
        });
        window.addEventListener('pointermove', function (e) {
            if (!fingers.has(e.pointerId)) return;
            fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (fingers.size === 2) zoom.pinch(apart() / wide);
        });
        ['pointerup', 'pointercancel'].forEach(function (what) {
            window.addEventListener(what, function (e) { if (fingers.size === 2 && fingers.has(e.pointerId)) { zoom.drop(); done(); } fingers.delete(e.pointerId); });
        });

        /* Safari on a Mac says it in its own way, and on an iPhone the page must not grow */
        window.addEventListener('gesturestart', function (e) { e.preventDefault(); if (!fingers.size) zoom.hold(); });
        window.addEventListener('gesturechange', function (e) { e.preventDefault(); if (!fingers.size) zoom.pinch(e.scale); });
        window.addEventListener('gestureend', function (e) { e.preventDefault(); if (!fingers.size) { zoom.drop(); done(); } });
    }

    return { levels: levels, fit: fit, start: start, wheel: wheel, typing: typing, letter: letter, isZ: isZ, listen: listen };
});
