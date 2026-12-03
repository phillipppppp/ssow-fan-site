/* ============================================================
   Whale Royale — the rules, with no screen attached.

       const game = Royale.sim.create({ seed, players: [{ whale }] });
       Royale.sim.step(game, commands);       // 60 times a second

   Players never move themselves: each one sends a command, and
   step() decides what happens. A command is

       { mx, my, aim }        which way to swim (-1 to 1), and the
                              angle it's looking (radians)

   People, bots and (later) players over the internet all send the
   same thing, so this file can move to a server as it is.
   ============================================================ */

(function (root) {
    'use strict';
    const R = root.Royale = root.Royale || {};
    const D = R.data, M = R.map;

    const HZ = 60;
    const DT = 1 / HZ;
    const SPEED = [];
    SPEED[M.DEEP] = D.whale.speed.deep;
    SPEED[M.SHALLOW] = D.whale.speed.shallow;
    SPEED[M.SAND] = D.whale.speed.sand;
    SPEED[M.DOCK] = D.whale.speed.dock;

    /* random spots, each as far as it can be from the others */
    function spawns(count, random) {
        const out = [];
        while (out.length < count) {
            let best = null, far = -1;
            for (let t = 0; t < 24 || !best; t++) {
                const x = Math.round(M.EDGE + 60 + random() * (M.SIZE - 2 * M.EDGE - 120));
                const y = Math.round(M.EDGE + 60 + random() * (M.SIZE - 2 * M.EDGE - 120));
                if (!M.clear(x, y, D.whale.radius + 12)) continue;
                let d = Infinity;
                for (const p of out) d = Math.min(d, (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y));
                if (d > far) { far = d; best = [x, y]; }
            }
            out.push(best);
        }
        return out;
    }

    function create(opts) {
        const random = M.dice(opts.seed || 1);
        const spots = spawns(opts.players.length, random);
        /* shuffled, so player 1 isn't always the first spot picked */
        for (let i = spots.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            const t = spots[i]; spots[i] = spots[j]; spots[j] = t;
        }
        return {
            tick: 0,
            random: random,
            players: opts.players.map(function (p, i) {
                const aim = random() * Math.PI * 2 - Math.PI;
                return {
                    i: i, whale: p.whale,
                    x: spots[i][0], y: spots[i][1], vx: 0, vy: 0, aim: aim,
                    px: spots[i][0], py: spots[i][1],           /* where it was one tick ago, for smooth drawing */
                    ground: M.terrain(spots[i][0], spots[i][1])
                };
            })
        };
    }

    /* never trust a command: it may come from anywhere */
    function num(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }

    function move(p, c) {
        let mx = num(c && c.mx), my = num(c && c.my);
        const len = Math.sqrt(mx * mx + my * my);
        if (len > 1) { mx /= len; my /= len; }
        if (c && typeof c.aim === 'number' && isFinite(c.aim)) p.aim = c.aim;

        const top = SPEED[p.ground];
        const k = Math.min(1, D.whale.grip * DT);
        p.vx += (mx * top - p.vx) * k;
        p.vy += (my * top - p.vy) * k;
        p.px = p.x;
        p.py = p.y;
        p.x += p.vx * DT;
        p.y += p.vy * DT;
    }

    /* slide along cover instead of sticking to it */
    function bump(p) {
        const r = D.whale.radius;
        M.near(p.x, p.y, r + 4, function (s) {
            let dx, dy, want;
            if (s.r) {
                dx = p.x - s.x; dy = p.y - s.y; want = r + s.r;
            } else {
                const hw = s.w / 2, hh = s.h / 2;
                const ox = p.x - s.x, oy = p.y - s.y;
                const cx = Math.max(-hw, Math.min(hw, ox)), cy = Math.max(-hh, Math.min(hh, oy));
                dx = ox - cx; dy = oy - cy; want = r;
                if (dx === 0 && dy === 0) {                       /* inside the box: out by the nearest side */
                    const px = hw - Math.abs(ox), py = hh - Math.abs(oy);
                    if (px < py) p.x += (ox < 0 ? -1 : 1) * (px + r); else p.y += (oy < 0 ? -1 : 1) * (py + r);
                    return;
                }
            }
            const d = Math.sqrt(dx * dx + dy * dy);
            if (d >= want) return;
            if (d === 0) { p.x += want; return; }
            p.x += dx / d * (want - d);
            p.y += dy / d * (want - d);
        });
        const lo = M.EDGE + r, hi = M.SIZE - M.EDGE - r;
        p.x = Math.max(lo, Math.min(hi, p.x));
        p.y = Math.max(lo, Math.min(hi, p.y));
    }

    /* whales nudge each other apart */
    function jostle(players) {
        const want = D.whale.radius * 2;
        for (let i = 0; i < players.length; i++) {
            for (let j = i + 1; j < players.length; j++) {
                const a = players[i], b = players[j];
                const dx = b.x - a.x, dy = b.y - a.y;
                if (Math.abs(dx) >= want || Math.abs(dy) >= want) continue;
                const d = Math.sqrt(dx * dx + dy * dy);
                if (d >= want || d === 0) continue;
                const push = (want - d) / 2;
                a.x -= dx / d * push; a.y -= dy / d * push;
                b.x += dx / d * push; b.y += dy / d * push;
            }
        }
    }

    /* commands[i] belongs to player i; a missing one means "do nothing" */
    function step(game, commands) {
        game.tick++;
        for (const p of game.players) move(p, commands[p.i]);
        jostle(game.players);
        for (const p of game.players) { bump(p); p.ground = M.terrain(p.x, p.y); }
    }

    R.sim = { HZ: HZ, DT: DT, create: create, step: step };
})(typeof globalThis !== 'undefined' ? globalThis : this);
