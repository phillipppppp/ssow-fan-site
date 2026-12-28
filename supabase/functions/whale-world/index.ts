// Entry point on Supabase: the real database, the real Discord, and
// the shared handler. Everything interesting is in handler.ts, so it
// can also run against a local Postgres in tests (tools/dev-world.ts).
//
// Secrets, only here and in Supabase:
//   WORLD_DISCORD_CLIENT_ID, WORLD_DISCORD_CLIENT_SECRET
//   WORLD_DISCORD_SERVER_ID, WORLD_DISCORD_ROLE_ID
//                          without one of these four nobody can log in
//   WORLD_ADMIN_PASSWORD   without it the admin page stays off
//   OPENSEA_API_KEY        the one that the other games use too
//   WORLD_INDEXER_USER, WORLD_INDEXER_PASSWORD
//                          our login at the SSoW indexer. Without these
//                          three the switch for checked whales stays off
//   WORLD_TOWN_SECRET, WORLD_TOWN_URL
//                          the room at Cloudflare where whales see each
//                          other. Without these two everybody walks alone

import { createClient } from 'npm:@supabase/supabase-js@2.117.2';
import { createDiscord } from './discord.ts';
import { createEthereum } from './ethereum.ts';
import { createHandler } from './handler.ts';
import { createIndexer } from './indexer.ts';
import { createOpenSea } from './opensea.ts';
import { createProof } from './proof.ts';

const secret = (name: string) => Deno.env.get(name) || undefined;
const db = createClient(secret('SUPABASE_URL') ?? '', secret('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });

Deno.serve(createHandler(db, {
    discord: createDiscord({
        settings: () => ({ client: secret('WORLD_DISCORD_CLIENT_ID'), secret: secret('WORLD_DISCORD_CLIENT_SECRET'), server: secret('WORLD_DISCORD_SERVER_ID'), role: secret('WORLD_DISCORD_ROLE_ID') })
    }),
    proof: createProof({
        opensea: createOpenSea({ key: () => secret('OPENSEA_API_KEY') }),
        indexer: createIndexer({ login: () => ({ user: secret('WORLD_INDEXER_USER'), password: secret('WORLD_INDEXER_PASSWORD') }) }),
        ethereum: createEthereum()
    }),
    room: { secret: () => secret('WORLD_TOWN_SECRET'), url: () => secret('WORLD_TOWN_URL') },
    password: () => secret('WORLD_ADMIN_PASSWORD'),
    serverKey: () => secret('SUPABASE_SERVICE_ROLE_KEY')
}));
