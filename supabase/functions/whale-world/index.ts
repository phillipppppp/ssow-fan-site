// Entry point on Supabase: the real database, the real Ethereum, the
// SSoW indexer with its login, and the shared handler. Everything
// interesting is in handler.ts, so it can also run against a local
// Postgres in tests (tools/dev-world.ts).
//
// Secrets: SSOW_INDEXER_USER and SSOW_INDEXER_PASSWORD (without them
// Ethereum alone answers), WORLD_ADMIN_PASSWORD (without it the admin
// page stays off).

import { createClient } from 'npm:@supabase/supabase-js@2.117.2';
import { createHandler } from './handler.ts';
import { createIndexer } from './indexer.ts';

const secret = (name: string) => Deno.env.get(name) || undefined;
const db = createClient(secret('SUPABASE_URL') ?? '', secret('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });

/* the indexer allows 60 questions a minute, we ask 40 at the most */
async function may(): Promise<boolean> {
    const minute = new Date(Math.floor(Date.now() / 60000) * 60000).toISOString();
    return (await db.rpc('ww_count', { p_all: [{ what: 'indexer', who: '*', slot: minute, most: 40 }] })).data === true;
}

Deno.serve(createHandler(db, {
    indexer: createIndexer({ user: secret('SSOW_INDEXER_USER'), password: secret('SSOW_INDEXER_PASSWORD'), may }),
    password: () => secret('WORLD_ADMIN_PASSWORD'),
    serverKey: () => secret('SUPABASE_SERVICE_ROLE_KEY')
}));
