// ============================================================
// Whale World's gate on your own computer.
//
//     npx deno@2 run -A tools/dev-world.ts [--port=8790] [--real=client,server,role]
//
// You don't have to start it by hand: tools/world-phone.js does. It
// runs the real gate (supabase/functions/whale-world) with a database
// in memory. When it stops, all names are gone. Nothing touches the
// live project, and nothing goes to the internet.
//
// Discord is a pretend one here (world-discord.ts) with a page of its
// own (world-discord.html). PEOPLE below are its test accounts.
//
// --real, with the three numbers of our app, our server and the holder
// role: the real Discord instead, with your own account. It sends you
// back to http://localhost:8080 only, because that address is in the
// app. The secret of the app is not here and not needed for this
// (withoutSecret); on the real site the server always sends it.
//
// POST /dev { does, ... } is what that page and the test panel (try.js)
// can do:
//   people                    → the test accounts
//   agree { address, id }     → this account says yes on Discord's page
//                               (id: null, Cancel) → where it leads
//   role { yes, id? }         → gives or takes the holder role; without
//                               an id from whoever logged in last
//   nick { id, nick }         → another name in the SSoW server
//   discord { down }          → Discord doesn't answer any more
//   clock { add } or { set }  → the server's clock, ms ahead of now
//   back                      → roles, clock and Discord as they were
// With the real Discord only the clock can be turned.
// ============================================================

import { createDiscord } from '../supabase/functions/whale-world/discord.ts';
import { createHandler } from '../supabase/functions/whale-world/handler.ts';
import { makeLocalDb } from './dev-backend.ts';
import { APP, pretendDiscord, withoutSecret } from './world-discord.ts';

const given = (name: string) => Deno.args.find((a) => a.startsWith('--' + name + '='))?.slice(name.length + 3);
const port = Number(given('port') ?? 8790), numbers = given('real')?.split(',');
const real = numbers ? { client: numbers[0], server: numbers[1], role: numbers[2], secret: 'not on this computer' } : null;

/* they belong to nobody */
const PEOPLE = [
    { id: '900000000000000101', username: 'holder.one', shown: 'Holder Number One', roles: [APP.role], what: 'has the holder role' },
    { id: '900000000000000102', username: 'holder.two', shown: null, roles: [APP.role], what: 'has the holder role too' },
    { id: '900000000000000103', username: 'no.role', shown: null, roles: [], what: 'is in the server, without the role' },
    { id: '900000000000000104', username: 'not.in.server', shown: null, roles: null, what: 'is not in the server' }
];

let ahead = 0, last = PEOPLE[0].id;
const now = () => Date.now() + ahead;
const pretend = pretendDiscord(now);
function asBefore() {
    PEOPLE.forEach((p) => pretend.people.set(p.id, { id: p.id, username: p.username, global_name: p.shown, nick: null, roles: p.roles }));
    pretend.mood = 'good';
    ahead = 0;
}
asBefore();

/* ---------- the gate ---------- */

const { client } = await makeLocalDb();
const HOME = real ? /^http:\/\/localhost:8080$/ : /^http:\/\/(localhost|127(\.\d+){3}|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2})(:\d+)?$/;
const home = (origin: string) => (HOME.test(origin) ? origin + '/world/' : null);
const password = Deno.env.get('WORLD_ADMIN_PASSWORD') ?? 'local-' + crypto.randomUUID().slice(0, 13), serverKey = crypto.randomUUID() + crypto.randomUUID();
const discord = createDiscord(real ? { settings: () => real, ask: withoutSecret(real.client), now } : { settings: () => APP, ask: pretend.ask, now });
const handle = createHandler(client, {
    now, home, password: () => password, serverKey: () => serverKey,
    /* the pretend login begins on our own page instead of Discord's */
    discord: real ? discord : { ...discord, address: (x) => new URL(x.uri).origin + '/discord' + new URL(discord.address(x)).search }
});

/* ---------- the pretend page and the test panel ---------- */

function account(id: string) {
    const p = pretend.people.get(id);
    if (!p) throw new Error('no such test account');
    return p;
}

// deno-lint-ignore no-explicit-any
const DOES: Record<string, (b: any) => unknown> = {
    people: () => PEOPLE.map((p) => ({ id: p.id, username: p.username, what: p.what })),
    agree(b) {
        if (b.id !== null) last = b.id;
        return pretend.agree(b.address, b.id);
    },
    role(b) {
        const p = account(b.id ?? last);
        p.roles = b.yes === true ? [APP.role] : [];
        return { username: p.username };
    },
    nick(b) { account(b.id).nick = b.nick; return true; },
    discord(b) { pretend.mood = b.down === true ? 'down' : 'good'; return { down: b.down === true }; },
    clock(b) { ahead = b.set === undefined ? ahead + Number(b.add) : Number(b.set); return { ahead }; },
    back() { asBefore(); return true; }
};

Deno.serve({
    port, hostname: '127.0.0.1',
    onListen: (at) => console.log('ready ' + JSON.stringify({ port: at.port, password }))
}, async (req) => {
    if (new URL(req.url).pathname !== '/dev') return await handle(req);
    const say = (status: number, o: unknown) => Response.json(o, { status });
    if (req.method !== 'POST' || !home(req.headers.get('origin') ?? '')) return say(403, { error: 'only from the test panel' });
    try {
        const b = await req.json();
        if (real && b.does !== 'clock' && b.does !== 'back') return say(400, { error: 'this time it is the real Discord' });
        return Object.hasOwn(DOES, b.does) ? say(200, await DOES[b.does](b)) : say(400, { error: 'unknown' });
    } catch (e) { return say(400, { error: (e as Error).message }); }
});

/* started by world-phone.js or a test: stops together with it */
if (Deno.args.includes('--with-parent')) (async () => { for await (const _ of Deno.stdin.readable) { /* nothing to read */ } Deno.exit(); })();
