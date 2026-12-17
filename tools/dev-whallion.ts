// ============================================================
// A local stand-in for the Whallion backend.
//
//     node tools/whallion-bank.js sql      (writes the private bank.sql)
//     npx deno@2 run -A tools/dev-whallion.ts
//
// Runs the real whallion handler against a real Postgres (PGlite,
// in-process, every migration applied) on http://localhost:8790,
// with the bank loaded from originals/whallion/out/bank.sql.
// Open whallion.html?backend=local to play against it. Nothing
// touches the live project; data is gone when this stops.
//
// WHALLION_NOW=2027-03-05T23:59:30Z starts the clock there (it
// still runs), for trying midnight without waiting for it.
// POST /__clock {"add": ms} moves it on while it runs (for tests);
// it answers with the new time. Local only: not in the function.
//
// The admin page (whallion-admin.html?backend=local) takes the
// WHALLION_ADMIN_PASSWORD of the terminal this runs in (a test password
// of 16+ characters, never the live one); without it the page stays off.
// ============================================================

import { makeLocalDb } from './dev-backend.ts';
import { createHandler } from '../supabase/functions/whallion/handler.ts';

const { pg, client } = await makeLocalDb();
const bankFile = new URL('../originals/whallion/out/bank.sql', import.meta.url);
try {
    await pg.exec(await Deno.readTextFile(bankFile));
    const n = (await pg.query('select count(*)::int as n from wh_prompts where use = \'daily\'')).rows[0] as { n: number };
    console.log('bank loaded: ' + n.n + ' Daily prompts');
} catch (e) {
    console.error('No bank loaded (' + (e as Error).message + '). Run: node tools/whallion-bank.js sql');
    Deno.exit(1);
}

const start = Deno.env.get('WHALLION_NOW');
let shift = start ? Date.parse(start) - Date.now() : 0;
const port = Number(Deno.env.get('PORT') ?? 8790);
// the admin pass key's server-only part: random each time this starts (passes end with it)
const devKey = crypto.randomUUID() + crypto.randomUUID();
const handle = createHandler(client, { now: () => Date.now() + shift, adminPepper: () => devKey });
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type', 'content-type': 'application/json' };
Deno.serve({ port, onListen: () => console.log(`Whallion dev backend on http://localhost:${port}`) }, async (req) => {
    if (new URL(req.url).pathname !== '/__clock') return handle(req);
    if (req.method === 'POST') shift += Number((await req.json().catch(() => ({}))).add) || 0;
    return new Response(JSON.stringify({ now: Date.now() + shift }), { headers: cors });
});
