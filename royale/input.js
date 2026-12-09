/* ============================================================
   Whale Royale — keyboard, mouse and thumbs, turned into commands.

       Royale.input.attach(canvas, { move: element, aim: element });
       const cmd = Royale.input.read(x, y);      // x, y: your whale on screen
       const cmd = Royale.input.read(x, y, toMap);   // 3D: x, y on the map, and
                                                 // toMap(screenX, screenY) -> { x, y } on the map

   Desktop: WASD or arrows swim, the mouse aims.
   Phone: one thumb swims, the other aims. A stick jumps to
   wherever its thumb lands.
   ============================================================ */

(function (root) {
    'use strict';
    const R = root.Royale = root.Royale || {};

    const REACH = 52;                   /* how far a stick's knob travels */
    const DEAD = 0.16;                  /* smaller pushes than this are a resting thumb */
    const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };

    const held = {};
    const mouse = { x: 0, y: 0, used: false };
    const sticks = { move: null, aim: null };
    let swapped = false, aim = 0;

    function stick(el) { return { el: el, knob: el.firstElementChild, id: null, ox: 0, oy: 0, x: 0, y: 0 }; }

    function show(s) {
        const on = s.id !== null;
        s.el.classList.toggle('is-held', on);
        s.el.style.transform = on ? 'translate(' + s.dx + 'px,' + s.dy + 'px)' : '';
        s.knob.style.transform = on ? 'translate(' + s.x * REACH + 'px,' + s.y * REACH + 'px)' : '';
    }

    function drop(s) { if (s) { s.id = null; s.x = s.y = 0; show(s); } }

    function down(e) {
        if (e.pointerType === 'mouse') { mouse.used = true; mouse.x = e.clientX; mouse.y = e.clientY; return; }
        e.preventDefault();
        mouse.used = false;
        const left = e.clientX < window.innerWidth / 2;
        const s = left !== swapped ? sticks.move : sticks.aim;
        if (s.id !== null) return;
        s.id = e.pointerId;
        s.ox = e.clientX;
        s.oy = e.clientY;
        s.x = s.y = 0;
        const r = s.el.parentNode.getBoundingClientRect();
        s.dx = e.clientX - r.left - s.el.offsetLeft - s.el.offsetWidth / 2;
        s.dy = e.clientY - r.top - s.el.offsetTop - s.el.offsetHeight / 2;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
        show(s);
    }

    function moved(e) {
        if (e.pointerType === 'mouse') { mouse.used = true; mouse.x = e.clientX; mouse.y = e.clientY; return; }
        for (const s of [sticks.move, sticks.aim]) {
            if (s.id !== e.pointerId) continue;
            const dx = (e.clientX - s.ox) / REACH, dy = (e.clientY - s.oy) / REACH;
            const d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
            s.x = dx / d;
            s.y = dy / d;
            show(s);
        }
    }

    function up(e) { for (const s of [sticks.move, sticks.aim]) if (s.id === e.pointerId) drop(s); }

    /* let go of everything: a menu opened, or you left the tab */
    function reset() {
        Object.keys(held).forEach(function (k) { held[k] = false; });
        drop(sticks.move);
        drop(sticks.aim);
    }

    /* el: the canvas, or a list of them (the 2D sea and the 3D one) */
    function attach(el, parts) {
        [].concat(el).forEach(function (c) { c.addEventListener('pointerdown', down); });
        sticks.move = stick(parts.move);
        sticks.aim = stick(parts.aim);
        window.addEventListener('pointermove', moved);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
        window.addEventListener('keydown', function (e) {
            if (!KEYS[e.code] || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
            held[KEYS[e.code]] = true;
        });
        window.addEventListener('keyup', function (e) { if (KEYS[e.code]) held[KEYS[e.code]] = false; });
        window.addEventListener('blur', reset);
    }

    function push(s) { return Math.sqrt(s.x * s.x + s.y * s.y) > DEAD; }

    function read(x, y, toMap) {
        let mx = (held.right ? 1 : 0) - (held.left ? 1 : 0);
        let my = (held.down ? 1 : 0) - (held.up ? 1 : 0);
        if (push(sticks.move)) { mx = sticks.move.x; my = sticks.move.y; }
        if (push(sticks.aim)) aim = Math.atan2(sticks.aim.y, sticks.aim.x);
        else if (mouse.used) {
            const at = toMap ? toMap(mouse.x, mouse.y) : mouse;
            if (at && (at.x !== x || at.y !== y)) aim = Math.atan2(at.y - y, at.x - x);
        }
        else if (mx || my) aim = Math.atan2(my, mx);           /* no second thumb: look where you're going */
        return { mx: mx, my: my, aim: aim };
    }

    R.input = { attach: attach, read: read, reset: reset, swap: function (on) { swapped = !!on; } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
