/* ============================================================
   Whale World — walking around.

       const me = WorldGame.whale(478, 608);
       WorldGame.step(me, { x: 1, y: 0 }, 16, map);     one moment later

   `me` knows where it stands (x, y) and how high (up: on steps), which
   way it goes and how long it has been walking or standing. It walks as
   far as the map lets it: along walls it slides, round small things it
   finds its own way.

   The birds of the square live here too: birds() below.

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
        return legs(me, moved, SPEED * push, ms, map);
    }

    /* how high it stands now, and its legs: does it walk, and how fast (art pixels per second)? */
    function legs(me, moved, speed, ms, map) {
        const high = map.up ? map.up(me.x, me.y) : 0;
        me.up += Math.max(-CLIMB * ms, Math.min(CLIMB * ms, high - me.up));
        const move = moved ? 'walk' : 'idle';
        if (move !== me.move) { me.move = move; me.ms = 0; }
        me.ms += ms * (moved ? Math.max(1, speed / PACE) : 1);
        return me;
    }

    /* ---------- footprints in the snow ---------- */

    const FADE = 9000;                   /* ms until a footprint is gone */
    const FOOT = 300;                    /* a foot comes down after every third picture of the walk */

    function prints() {
        const list = [], feet = new WeakMap();      /* whale -> { last, side } of its steps */
        return {
            list: list,
            /* `snowy`: is there snow where it walks now? */
            walk: function (me, now, snowy) {
                while (list.length && now - list[0].at >= FADE) list.shift();
                if (!feet.has(me)) feet.set(me, { last: -1, side: 0 });
                const its = feet.get(me);
                if (me.move !== 'walk') { its.last = -1; return; }
                const foot = Math.floor(me.ms / FOOT);
                if (foot === its.last) return;
                its.last = foot;
                const side = its.side = 1 - its.side;
                if (snowy === false) return;
                const along = me.way === 'left' || me.way === 'right';
                list.push({ x: me.x + (along ? (side ? 3 : -3) : side ? 8 : -8), y: me.y + (along ? (side ? 1 : -3) : 0), side: side, left: me.view === 'left', at: now });
            },
            strength: function (p, now) { return Math.max(0, Math.min(1, 1 - (now - p.at) / FADE)); }
        };
    }

    /* ---------- birds ----------
       They sit, look round and peck. When a whale comes close they fly off, away from it, until they are far off the
       screen. After a while they come back to their own spot, but only when nobody is near it.

           const flock = WorldGame.birds(map.birds);
           flock.step(whales, 16);           one moment later
           flock.list                        { kind, x, y, high, left, on, state } of each bird: high above y, looking to the left?

       What sits high above the street, on a roof, stays there. */

    /* the names of their pictures: they look to the left, with an R behind the name to the right */
    const BIRDS = { dove: { sit: 'dove', look: 'dovePeck', up: 'doveUp', down: 'doveDown' }, gull: { sit: 'gull', look: 'gullLook', up: 'gullUp', down: 'gullDown' } };
    const SHY = 62, ALONE = 160;         /* closer than this and it flies; it comes back when nobody is this close */
    const FLIGHT = 4200, REST = 6000;    /* ms in the air, and at least so long away */
    const FAR = 700, HIGH = 380;         /* so far to the side and so high it is gone */
    const SAFE = 100;                    /* on something as high as this nobody comes close */

    function birds(spots) {
        const list = spots.map(function (s, i) {
            return { kind: s.kind, x: s.x, y: s.y, high: 0, left: !s.right, on: s.on === undefined ? s.y : s.on, home: s.x, state: 'sit', ms: i * 1370, side: 1, from: null };
        });
        const near = function (b, x, far, whales) { return whales.some(function (w) { return Math.hypot(w.x - x, w.y - b.on) < far; }); };

        function one(b, whales, ms, i) {
            b.ms += ms;
            /* in the air it looks at the spot where it wants to land */
            const spot = b.state === 'back' ? b.home : b.x;
            if ((b.state === 'sit' || b.state === 'back') && b.on - b.y < SAFE && near(b, spot, SHY, whales)) {
                const who = whales.find(function (w) { return Math.hypot(w.x - spot, w.y - b.on) < SHY; });
                b.side = b.x < who.x ? -1 : 1;
                b.left = b.side < 0;
                b.from = { x: b.x, high: b.high };
                b.state = 'off';
                b.ms = 0;
            }
            if (b.state === 'off') {
                const k = Math.min(1, b.ms / FLIGHT);
                b.x = b.from.x + b.side * FAR * Math.pow(k, 1.3);
                b.high = b.from.high + HIGH * Math.pow(k, 1.1);
                if (k === 1) { b.state = 'away'; b.ms = 0; }
            } else if (b.state === 'away') {
                if (b.ms > REST + i % 5 * 900 && !near(b, b.home, ALONE, whales)) { b.state = 'back'; b.ms = 0; b.left = b.side > 0; }
            }
            if (b.state === 'back') {
                const k = Math.max(0, 1 - b.ms / FLIGHT);
                b.x = b.home + b.side * FAR * Math.pow(k, 1.3);
                b.high = HIGH * Math.pow(k, 1.4);
                if (!k) { b.state = 'sit'; b.x = b.home; b.high = 0; b.ms = i * 1370; }
            }
        }
        return { list: list, step: function (whales, ms) { list.forEach(function (b, i) { one(b, whales, ms, i); }); } };
    }

    /* which picture a bird shows now */
    function pose(b) {
        const p = BIRDS[b.kind], now = b.state === 'sit' ? (Math.floor(b.ms / 420) % 11 < (b.kind === 'dove' ? 3 : 2) ? (b.kind === 'gull' || Math.floor(b.ms / 210) % 2 ? 'look' : 'sit') : 'sit') : Math.floor(b.ms / 105) % 2 ? 'down' : 'up';
        return p[now] + (b.left ? '' : 'R');
    }

    return { SPEED: SPEED, FADE: FADE, BIRDS: BIRDS, whale: whale, step: step, legs: legs, prints: prints, birds: birds, pose: pose };
});
