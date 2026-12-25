/* ============================================================
   Whale World — the keys and the joystick.

       const input = WorldInput.listen({ stick: element });
       input.way()      { x, y }: where to walk, from 0 to 1 long

   Arrow keys or WASD on a computer. On a phone the joystick: `stick`
   is a round element with its knob inside.

   way() and stick() are plain sums, for tools/test-world-town.js.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./zoom.js'));
    else root.WorldInput = factory(root.WorldZoom);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Zoom) {
    'use strict';

    const KEYS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
    const REST = 6;                      /* this far from the middle the joystick does nothing yet */

    /* the keys that are down -> where to walk */
    function way(codes) {
        let x = 0, y = 0;
        codes.forEach(function (code) { const k = KEYS[code]; if (k) { x += k[0]; y += k[1]; } });
        x = Math.sign(x); y = Math.sign(y);
        return x && y ? { x: x * Math.SQRT1_2, y: y * Math.SQRT1_2 } : { x: x, y: y };
    }

    /* the knob is dx, dy away from the middle of a joystick with this radius */
    function stick(dx, dy, radius) {
        const far = Math.hypot(dx, dy);
        if (far <= REST) return { x: 0, y: 0 };
        const push = Math.min(1, (far - REST) / (radius - REST));
        return { x: dx / far * push, y: dy / far * push };
    }

    function listen(o) {
        const held = new Set();
        let push = { x: 0, y: 0 }, finger = null;

        window.addEventListener('keydown', function (e) {
            if (!KEYS[e.code] || e.ctrlKey || e.metaKey || e.altKey || Zoom.typing(e)) return;
            e.preventDefault();                                     /* or the page would scroll */
            held.add(e.code);
        });
        window.addEventListener('keyup', function (e) { held.delete(e.code); });
        const letGo = function () { held.clear(); release(); };
        window.addEventListener('blur', letGo);
        window.addEventListener('pagehide', letGo);                 /* through a door: the browser may keep this page as it is now */
        document.addEventListener('visibilitychange', function () { if (document.hidden) letGo(); });

        const knob = o.stick && o.stick.firstElementChild;
        function move(e) {
            const box = o.stick.getBoundingClientRect(), radius = box.width / 2 - 14;
            const dx = e.clientX - box.left - box.width / 2, dy = e.clientY - box.top - box.height / 2, far = Math.max(1, Math.hypot(dx, dy) / radius);
            push = stick(dx, dy, radius);
            knob.style.transform = 'translate(' + (dx / far).toFixed(1) + 'px,' + (dy / far).toFixed(1) + 'px)';
        }
        function release() {
            finger = null;
            push = { x: 0, y: 0 };
            if (knob) knob.style.transform = '';
        }
        if (o.stick) {
            o.stick.addEventListener('pointerdown', function (e) {
                if (finger !== null) return;
                e.preventDefault();
                finger = e.pointerId;
                o.stick.setPointerCapture(finger);
                move(e);
            });
            o.stick.addEventListener('pointermove', function (e) { if (e.pointerId === finger) move(e); });
            ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (what) { o.stick.addEventListener(what, function (e) { if (e.pointerId === finger) release(); }); });
            o.stick.addEventListener('contextmenu', function (e) { e.preventDefault(); });
        }
        return { way: function () { return finger === null ? way(Array.from(held)) : push; } };
    }

    return { way: way, stick: stick, listen: listen };
});
