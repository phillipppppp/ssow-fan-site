/* ============================================================
   Whale World — can a whale have walked from here to there?

       const ways = createWays(map);
       ways.stands(x, y)                can a whale stand here?
       ways.far(from, to, most)         how far it is on foot, or null: no way, or farther than `most`

   In a straight line when nothing is in the way, else round what is:
   on a grid of the whole map, which is made when it is needed first.
   ============================================================ */

const CELL = 4, ROOT = Math.SQRT2;

export function createWays(map) {
    const w = Math.ceil(map.w / CELL), h = Math.ceil(map.h / CELL);
    let open = null, known = null, dist = null, turn = 0;

    function grid() {
        open = new Uint8Array(w * h);
        known = new Uint32Array(w * h);                /* in which search this spot was reached last */
        dist = new Float32Array(w * h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) open[y * w + x] = map.free(x * CELL, y * CELL) ? 1 : 0;
    }
    /* A step of a tenth is not exact, and right beside a wall that can be too close by a hair. */
    const stands = (x, y) => map.free(x, y) || [[0.1, 0], [-0.1, 0], [0, 0.1], [0, -0.1], [0.1, 0.1], [-0.1, 0.1], [0.1, -0.1], [-0.1, -0.1]].some((d) => map.free(x + d[0], y + d[1]));

    function straight(a, b) {
        const far = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(far / 2);
        for (let i = 1; i < n; i++) if (!stands(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n)) return null;
        return far;
    }
    /* the open spots of the grid around a place */
    function around(p) {
        const out = [], cx = Math.round(p.x / CELL), cy = Math.round(p.y / CELL);
        for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 2; x <= cx + 2; x++) if (x >= 0 && y >= 0 && x < w && y < h && open[y * w + x]) out.push(y * w + x);
        return out;
    }

    function far(a, b, most) {
        const air = Math.hypot(b.x - a.x, b.y - a.y);
        if (air > most) return null;
        if (straight(a, b) !== null) return air;
        if (!open) grid();
        turn++;
        const goal = new Set(around(b)), limit = most + 2 * CELL;
        /* spots in the order of how far they are: one box for each cell of distance */
        const boxes = [around(a)];
        boxes[0].forEach((i) => { known[i] = turn; dist[i] = 0; });
        for (let d = 0; d < boxes.length; d++) {
            for (const i of boxes[d] || []) {
                if (Math.floor(dist[i]) !== d) continue;
                if (goal.has(i)) return Math.max(air, Math.min(most, dist[i] * CELL));
                const x = i % w, y = (i - x) / w;
                for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                    const nx = x + dx, ny = y + dy, j = ny * w + nx, to = dist[i] + (dx && dy ? ROOT : 1);
                    if (!dx && !dy || nx < 0 || ny < 0 || nx >= w || ny >= h || !open[j] || to * CELL > limit || known[j] === turn && dist[j] <= to) continue;
                    known[j] = turn;
                    dist[j] = to;
                    (boxes[Math.floor(to)] = boxes[Math.floor(to)] || []).push(j);
                }
            }
        }
        return null;
    }
    return { stands, far };
}
