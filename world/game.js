/* ============================================================
   Whale World — walking around.

       const me = WorldGame.whale(478, 608);
       WorldGame.step(me, { x: 1, y: 0 }, 16, map);     one moment later

   `me` knows where it stands (x, y) and how high (up: on steps), which
   way it goes and how long it has been walking or standing. It walks as
   far as the map lets it: along walls it slides, round small things it
   finds its own way.

   No page and no drawing in here: world.js puts the game together, and
   tools/test-world-town.js checks these rules.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.WorldGame = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const SPEED = 100;                   /* art pixels per second */
    const PACE = 60;                     /* above this speed the steps get quicker too */
    const STEP = 2;                      /* it never moves further than this without looking */
    const ROUND = 14;                    /* how far it goes aside to pass a small thing */
    const CLIMB = 0.08;                  /* art pixels up or down per ms, on steps */

    function whale(x, y) { return { x: x, y: y, up: 0, way: 'right', view: 'right', move: 'idle', ms: 0 }; }

    /* one move along x or y; when it is blocked by just a corner, it goes round it */
    function go(me, dx, dy, map, alone) {
        if (map.free(me.x + dx, me.y + dy)) { me.x += dx; me.y += dy; return true; }
        if (!alone) return false;
        const far = Math.abs(dx + dy);
        for (let side = STEP; side <= ROUND; side += STEP) {
            for (const s of [side, -side]) {
                const sx = dx ? 0 : s, sy = dx ? s : 0;
                if (!map.free(me.x + sx + dx, me.y + sy + dy) || !map.free(me.x + sx + Math.sign(dx) * STEP, me.y + sy + Math.sign(dy) * STEP)) continue;
                const one = Math.min(far, side), ax = Math.sign(sx) * one, ay = Math.sign(sy) * one;
                if (map.free(me.x + ax, me.y + ay)) { me.x += ax; me.y += ay; return true; }
            }
        }
        /* the last bit up to the wall */
        for (let bit = far / 2; bit > 0.2; bit /= 2) {
            const bx = Math.sign(dx) * bit, by = Math.sign(dy) * bit;
            if (map.free(me.x + bx, me.y + by)) { me.x += bx; me.y += by; }
        }
        return false;
    }

    /* `way`: where to, from 0 to 1 long. `ms`: how much time has passed. */
    function step(me, way, ms, map) {
        const push = Math.min(1, Math.hypot(way.x, way.y));
        let moved = false;
        if (push > 0) {
            const angle = Math.hypot(way.x, way.y), far = SPEED * push * ms / 1000, n = Math.max(1, Math.ceil(far / STEP));
            const dx = way.x / angle * far / n, dy = way.y / angle * far / n;
            me.way = Math.abs(way.x) > 0.35 * angle ? (way.x > 0 ? 'right' : 'left') : (way.y > 0 ? 'down' : 'up');
            for (let i = 0; i < n; i++) {
                const a = Math.abs(dx) > 1e-9 && go(me, dx, 0, map, Math.abs(dy) < Math.abs(dx) * 0.4), b = Math.abs(dy) > 1e-9 && go(me, 0, dy, map, Math.abs(dx) < Math.abs(dy) * 0.4);
                if (!a && !b) break;
                moved = true;
            }
        }
        const high = map.up ? map.up(me.x, me.y) : 0;
        me.up += Math.max(-CLIMB * ms, Math.min(CLIMB * ms, high - me.up));
        const move = moved ? 'walk' : 'idle';
        if (move !== me.move) { me.move = move; me.ms = 0; }
        me.ms += ms * (moved ? Math.max(1, SPEED * push / PACE) : 1);
        return me;
    }

    /* ---------- footprints in the snow ---------- */

    const FADE = 9000;                   /* ms until a footprint is gone */
    const FOOT = 300;                    /* a foot comes down after every third picture of the walk */

    function prints() {
        const list = [];
        let last = -1, side = 0;
        return {
            list: list,
            /* `snowy`: is there snow where it walks now? */
            walk: function (me, now, snowy) {
                while (list.length && now - list[0].at >= FADE) list.shift();
                if (me.move !== 'walk') { last = -1; return; }
                const foot = Math.floor(me.ms / FOOT);
                if (foot === last) return;
                last = foot;
                side = 1 - side;
                if (snowy === false) return;
                const along = me.way === 'left' || me.way === 'right';
                list.push({ x: me.x + (along ? (side ? 3 : -3) : side ? 8 : -8), y: me.y + (along ? (side ? 1 : -3) : 0), side: side, left: me.view === 'left', at: now });
            },
            strength: function (p, now) { return Math.max(0, Math.min(1, 1 - (now - p.at) / FADE)); }
        };
    }

    return { SPEED: SPEED, FADE: FADE, whale: whale, step: step, prints: prints };
});
