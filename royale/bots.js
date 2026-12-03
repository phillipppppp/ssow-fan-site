/* ============================================================
   Whale Royale — the bots.

       const cmd = Royale.bots.think(game, i);

   A bot looks at the game and sends the same kind of command a
   person does. For now they only potter about; looting and
   fighting come with the bots milestone.
   ============================================================ */

(function (root) {
    'use strict';
    const R = root.Royale = root.Royale || {};
    const M = R.map;

    const minds = new WeakMap();        /* game -> one memory per player */

    function think(game, i) {
        if (!minds.has(game)) minds.set(game, []);
        const all = minds.get(game);
        const p = game.players[i];
        const m = all[i] || (all[i] = { x: p.x, y: p.y, until: 0, cmd: { mx: 0, my: 0, aim: p.aim } });
        if (game.tick >= m.until) {
            /* swim somewhere close by, or rest a moment */
            const rest = Math.random() < 0.4;
            const a = Math.random() * Math.PI * 2, d = 120 + Math.random() * 260;
            m.x = rest ? p.x : Math.max(200, Math.min(M.SIZE - 200, p.x + Math.cos(a) * d));
            m.y = rest ? p.y : Math.max(200, Math.min(M.SIZE - 200, p.y + Math.sin(a) * d));
            m.until = game.tick + 60 + Math.random() * 180;
        }
        const dx = m.x - p.x, dy = m.y - p.y, d = Math.sqrt(dx * dx + dy * dy);
        if (d < 30) { m.cmd.mx = 0; m.cmd.my = 0; return m.cmd; }
        m.cmd.mx = dx / d * 0.55;
        m.cmd.my = dy / d * 0.55;
        m.cmd.aim = Math.atan2(dy, dx);
        return m.cmd;
    }

    R.bots = { think: think };
})(typeof globalThis !== 'undefined' ? globalThis : this);
