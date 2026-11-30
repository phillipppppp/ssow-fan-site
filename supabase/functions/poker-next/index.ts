// poker-next — a TEST copy of the Cigar Lounge dealer.
//
// Only poker.html?backend=next talks to it (the Vercel preview of the
// advanced tournament settings), so the live `poker` function keeps
// running the published code until the owner says "publish it". It is
// the same handler on the same database (pk_tables / pk_public).
//
// After publishing (deploying `poker` from this code), delete it:
//   npx supabase@2.119.0 functions delete poker-next --project-ref brinxceqiczxanmxvoph
// and remove this folder plus [functions.poker-next] in config.toml.

import { createClient } from 'npm:@supabase/supabase-js@2.117.2';
import { createHandler } from '../poker/handler.ts';

const db = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } }
);

Deno.serve(createHandler(db));
