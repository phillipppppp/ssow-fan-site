// Entry point on Supabase: the real database, the real Discord, and
// the shared handler. Everything interesting is in handler.ts, so it
// can also run against a local Postgres in tests (tools/dev-world.ts).
//
// Secrets, only here and in Supabase:
//   WORLD_DISCORD_CLIENT_ID, WORLD_DISCORD_CLIENT_SECRET
//   WORLD_DISCORD_SERVER_ID, WORLD_DISCORD_ROLE_ID
//                          without one of these four nobody can log in
//   WORLD_ADMIN_PASSWORD   without it the admin page stays off

import { createClient } from 'npm:@supabase/supabase-js@2.117.2';
import { createDiscord } from './discord.ts';
import { createHandler } from './handler.ts';

const secret = (name: string) => Deno.env.get(name) || undefined;
const db = createClient(secret('SUPABASE_URL') ?? '', secret('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });

Deno.serve(createHandler(db, {
    discord: createDiscord({
        settings: () => ({ client: secret('WORLD_DISCORD_CLIENT_ID'), secret: secret('WORLD_DISCORD_CLIENT_SECRET'), server: secret('WORLD_DISCORD_SERVER_ID'), role: secret('WORLD_DISCORD_ROLE_ID') })
    }),
    password: () => secret('WORLD_ADMIN_PASSWORD'),
    serverKey: () => secret('SUPABASE_SERVICE_ROLE_KEY')
}));
