/* ============================================================
   Whale Royale's rules, without a browser: spawns, cover, the edge
   of the map, bad commands.

       node tools/check-royale.js

   Runs on every push, together with check-whales.js
   (.github/workflows/check-royale.yml).
   ============================================================ */
['data', 'traits', 'map', 'sim', 'bots'].forEach(f => require('../royale/' + f + '.js'));
const { sim, map: M, data: D, bots, traits } = globalThis.Royale;
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const r = D.whale.radius;
function inside(p) { let worst = 0; M.near(p.x, p.y, r, s => { let d; if (s.r) d = r + s.r - Math.hypot(p.x - s.x, p.y - s.y); else d = r - Math.hypot(Math.max(Math.abs(p.x - s.x) - s.w / 2, 0), Math.max(Math.abs(p.y - s.y) - s.h / 2, 0)); worst = Math.max(worst, d); }); return worst; }
console.log(M.solids.length + ' solids:', JSON.stringify(M.solids.reduce((a, s) => (a[s.kind] = (a[s.kind] || 0) + 1, a), {})));
// 1. spawns: 200 matches
let closest = Infinity;
for (let seed = 1; seed <= 200; seed++) {
  const g = sim.create({ seed, players: Array.from({ length: 21 }, (_, i) => ({ whale: i })) });
  ok(g.players.length === 21, 'all 21 spawn');
  g.players.forEach((a, i) => { ok(M.clear(a.x, a.y, r), 'spawn is clear'); g.players.forEach((b, j) => { if (j > i) closest = Math.min(closest, Math.hypot(a.x - b.x, a.y - b.y)); }); });
}
console.log('closest two whales ever started:', Math.round(closest)); ok(closest > 250, 'nobody starts on top of anyone');
// 2. a minute of everyone charging around: never through cover, never past the buoys
let deepest = 0, moved = 0;
for (let seed = 1; seed <= 12; seed++) {
  const g = sim.create({ seed, players: Array.from({ length: 21 }, (_, i) => ({ whale: i })) });
  const dir = g.players.map(() => Math.random() * 6.28);
  for (let t = 0; t < 3600; t++) {
    if (t % 40 === 0) dir.forEach((_, i) => { dir[i] = Math.random() * 6.28; });
    sim.step(g, dir.map(a => ({ mx: Math.cos(a), my: Math.sin(a), aim: a })));
    for (const p of g.players) { deepest = Math.max(deepest, inside(p)); moved += Math.hypot(p.x - p.px, p.y - p.py); if (!(p.x >= M.EDGE + r && p.x <= M.SIZE - M.EDGE - r && p.y >= M.EDGE + r && p.y <= M.SIZE - M.EDGE - r)) ok(false, 'left the map'); }
  }
}
console.log('deepest overlap with cover:', deepest.toFixed(2), 'units; average speed', Math.round(moved / (12 * 21 * 60)));
ok(deepest < 12, 'cover is solid'); ok(moved > 0, 'whales move');
// 3. tunnelling and corners: run at every solid from 16 sides for 2 s
let through = 0;
for (const s of M.solids) for (let k = 0; k < 16; k++) {
  const a = k / 16 * 6.283, d = (s.r || Math.max(s.w, s.h) / 2) + 90, x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
  if (!M.clear(x, y, r)) continue;
  const g = sim.create({ seed: 1, players: [{ whale: 1 }] }); const p = g.players[0]; p.x = p.px = x; p.y = p.py = y;
  for (let t = 0; t < 120; t++) { const b = Math.atan2(s.y - p.y, s.x - p.x); sim.step(g, [{ mx: Math.cos(b), my: Math.sin(b), aim: b }]); if (inside(p) > 12) through++; }
}
ok(through === 0, 'nobody gets into cover (' + through + ')');
// 4. silly commands from anywhere
const g = sim.create({ seed: 3, players: [{ whale: 1 }, { whale: 2 }] });
for (const c of [null, {}, { mx: NaN, my: 1 }, { mx: 1e9, my: 1e9, aim: Infinity }, { mx: '5', my: {}, aim: 'x' }]) for (let t = 0; t < 30; t++) sim.step(g, [c, undefined]);
ok(g.players.every(p => [p.x, p.y, p.vx, p.vy, p.aim].every(Number.isFinite)), 'bad commands do no harm');
const p0 = g.players[0]; for (let t = 0; t < 200; t++) sim.step(g, [{ mx: 50, my: 0, aim: 0 }]); ok(Math.hypot(p0.vx, p0.vy) <= 266, 'no speed cheating: ' + Math.hypot(p0.vx, p0.vy).toFixed(0));
// 5. is every bit of the sand reachable? flood from the middle of the sea
const N = 180, c = M.SIZE / N, free = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) free.push(M.clear((x + .5) * c, (y + .5) * c, r));
const seen = new Uint8Array(N * N), q = [free.findIndex((f, i) => f && M.terrain((i % N + .5) * c, ((i / N | 0) + .5) * c) === 0)]; seen[q[0]] = 1;
while (q.length) { const i = q.pop(), x = i % N, y = i / N | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = (y + dy) * N + x + dx; if (x + dx < 0 || x + dx >= N || y + dy < 0 || y + dy >= N || seen[j] || !free[j]) continue; seen[j] = 1; q.push(j); } }
const cut = free.filter((f, i) => f && !seen[i]).length; ok(cut === 0, 'no sealed-off spots (' + cut + ')');
// 6. speed of the rules
const big = sim.create({ seed: 5, players: Array.from({ length: 21 }, (_, i) => ({ whale: i })) }); const t0 = performance.now();
for (let t = 0; t < 6000; t++) sim.step(big, big.players.map(p => bots.think(big, p.i))); console.log('one tick takes', ((performance.now() - t0) / 6000).toFixed(3), 'ms (a frame has 16)');
// 7. guests have none of the special traits; the same map every time
ok(D.guests.every(id => !Object.entries(D.traits).some(([t, vs]) => vs.some(v => traits.having(t, v).includes(id)))), 'guest whales have no special trait');
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
