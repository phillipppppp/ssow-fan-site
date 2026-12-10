/* ============================================================
   Copy the shared game files into the edge function's folder.

       node tools/sync-backend.js

   The server replays Whale Road runs with the exact game-sim.js
   the page plays, deals poker with the exact poker-engine.js the
   practice table uses, and replays Whale 2048 games with the
   exact whale-2048-sim.js, referees Whale Pool shots with the
   exact whale-pool-sim.js, and checks Whallion answers with the
   exact whallion-match.js, so the copies must never drift. Run
   this before every `supabase functions deploy`; it also refuses
   to let a stale copy sit there unnoticed (`--check`).
   ============================================================ */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SHARED = path.join(ROOT, 'supabase', 'functions', '_shared');
/* game-sim/game-rules: Whale Road's replays; poker-engine: the Cigar Lounge dealer;
   poker-structure: its tournament settings; whale-2048-sim: Whale 2048's replays;
   whale-pool-sim: Whale Pool's referee; whallion-match: Whallion's answer matcher */
const FILES = ['game-sim.js', 'game-rules.js', 'poker-engine.js', 'poker-structure.js', 'whale-2048-sim.js', 'whale-pool-sim.js', 'whallion-match.js'];
const checkOnly = process.argv.includes('--check');

fs.mkdirSync(SHARED, { recursive: true });
let stale = 0;
for (const name of FILES) {
    const src = fs.readFileSync(path.join(ROOT, name));
    const dest = path.join(SHARED, name);
    const same = fs.existsSync(dest) && fs.readFileSync(dest).equals(src);
    if (same) continue;
    stale++;
    if (checkOnly) console.error(name + ' differs from supabase/functions/_shared/' + name);
    else { fs.writeFileSync(dest, src); console.log('copied ' + name); }
}
if (checkOnly && stale) process.exit(1);
if (!stale) console.log('backend copies are up to date');
