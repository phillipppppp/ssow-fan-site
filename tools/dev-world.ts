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
// own (world-discord.html). PEOPLE below are its test accounts. OpenSea
// and the SSoW indexer are pretend ones too (world-opensea.ts, .html),
// with the made-up WALLETS below.
//
// --real, with the three numbers of our app, our server and the holder
// role: the real Discord instead, with your own account. It sends you
// back to http://localhost:8080 only, because that address is in the
// app. The secret of the app is not here and not needed for this
// (withoutSecret); on the real site the server always sends it. OpenSea
// and the indexer are the real ones then too, with the key and the login
// from tools/world-login.ps1: world-phone.js hands them over in the
// environment, under the names they have in Supabase. When all of them
// are there, only checked whales count from the start.
//
// Whales see each other here too: world-room.ts is our room at
// Cloudflare, with the same rules. It begins with off, like the real one;
// the switch is on the admin page. --crowd turns it on, with 20 pretend
// whales in it, and nobody has to log in: the page gets a visit of a
// test account that is ready to walk (try.js asks for it). This computer
// gets the first one, every other device the second. --chat: they also
// talk, and so can you. That needs the lists of words (world-words.js).
//
// --live: for tests of the real addresses (test-address.js, whose browser
// believes it is there). The gate and the room then let in exactly the
// addresses that they let in online, and the login leads to discord.com.
//
// POST /dev { does, ... } is what that page and the test panel (try.js)
// can do:
//   people                    → the test accounts
//   agree { address, id }     → this account says yes on Discord's page
//                               (id: null, Cancel) → where it leads
//   role { yes, id? }         → gives or takes the holder role; without
//                               an id from whoever logged in last
//   crowd                     → { key } of a visit, only with --crowd
//   ready { n }               → { key } of a visit with a checked whale and
//                               a name, of the first (0) or second (1)
//                               test account
//   talk { mode }             → the chat off, for testers or everybody
//   snow { mode }             → the same for the snowballs
//   broken                    the snowballs break in the room, as soon as somebody touches snow
//   nick { id, nick }         → another name in the SSoW server
//   discord { down }          → Discord doesn't answer any more; the same
//                               with opensea and indexer
//   wallets                   → the test wallets, with their bios
//   bio { wallet, bio }       → writes it into the profile at OpenSea
//   whales { wallet, whales } → other whales in there: bought, or sold
//   check { on }              → the owner's switch: only checked whales
//   clock { add } or { set }  → the server's clock, ms ahead of now
//   back                      → everything as it was
// With the real Discord only the clock and the switch can be turned.
// ============================================================

import { createDiscord } from '../supabase/functions/whale-world/discord.ts';
import { createEthereum } from '../supabase/functions/whale-world/ethereum.ts';
import { createHandler } from '../supabase/functions/whale-world/handler.ts';
import { createIndexer } from '../supabase/functions/whale-world/indexer.ts';
import { createOpenSea } from '../supabase/functions/whale-world/opensea.ts';
import { createProof } from '../supabase/functions/whale-world/proof.ts';
import { makeLocalDb } from './dev-backend.ts';
import { APP, pretendDiscord, withoutSecret } from './world-discord.ts';
import { pretendEthereum } from './world-ethereum.ts';
import { KEY, LOGIN, pretendWallets, type Wallet } from './world-opensea.ts';
import { CROWD, homeRoom } from './world-room.ts';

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

/* made up as well, with numbers of real whales */
const WALLETS: [wallet: string, what: string, it: Wallet][] = [
    ['0x' + '1a'.repeat(20), 'has three OG whales', { bio: 'Just a whale who likes to swim.', whales: [4203, 5714, 7790] }],
    ['0x' + '2b'.repeat(20), 'has one OG whale', { bio: '', whales: [8541] }],
    ['0x' + '3c'.repeat(20), 'has 64 OG whales', { bio: '', whales: Array.from({ length: 64 }, (_, n) => 100 + n * 37) }],
    ['0x' + '4d'.repeat(20), 'has no OG whale', { bio: '', whales: [] }],
    ['0x' + '5e'.repeat(20), 'has one OG whale, but no profile at OpenSea yet', { bio: null, whales: [2804] }],
    ['0x' + '6f'.repeat(20), 'has one OG whale, but is private at OpenSea', { bio: '', whales: [592], secret: true }],
    ['0x' + '7a'.repeat(20), 'has 200 OG whales', { bio: '', whales: Array.from({ length: 200 }, (_, n) => 30 + n * 49) }]
];

let ahead = 0, last = PEOPLE[0].id;
const now = () => Date.now() + ahead;
const pretend = pretendDiscord(now), sea = pretendWallets(now);
function asBefore() {
    WALLETS.forEach(([wallet, , it]) => sea.wallets.set(wallet, { ...it }));
    sea.opensea.mood = sea.indexer.mood = 'good';
    PEOPLE.forEach((p) => pretend.people.set(p.id, { id: p.id, username: p.username, global_name: p.shown, nick: null, roles: p.roles }));
    pretend.mood = 'good';
    ahead = 0;
}
asBefore();

/* ---------- the gate ---------- */

const { client, pg } = await makeLocalDb();
const HOME = real ? /^http:\/\/localhost:8080$/ : /^http:\/\/(localhost|127(\.\d+){3}|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2})(:\d+)?$/;
const home = (origin: string) => (HOME.test(origin) ? origin + '/world/' : null);
/* --live: no list of our own for the gate, so its real one counts; for the room the one it gets at Cloudflare */
const live = Deno.args.includes('--live') && !real, HOMES: string[] = live ? /"HOMES": "([^"]*)"/.exec(Deno.readTextFileSync(new URL('../cloudflare/whale-town/wrangler.jsonc', import.meta.url)))![1].split(' ') : [];
const password = Deno.env.get('WORLD_ADMIN_PASSWORD') ?? 'local-' + crypto.randomUUID().slice(0, 13), serverKey = crypto.randomUUID() + crypto.randomUUID();
const secrets = real ? Deno.env.toObject() : { OPENSEA_API_KEY: KEY, WORLD_INDEXER_USER: LOGIN.user, WORLD_INDEXER_PASSWORD: LOGIN.password } as Record<string, string>;
const checks = !!(real && secrets.OPENSEA_API_KEY && secrets.WORLD_INDEXER_USER && secrets.WORLD_INDEXER_PASSWORD);
const turn = (on: boolean) => client.rpc('ww_mark', { p_what: 'checked', p_at: on ? new Date(now()).toISOString() : null });
await turn(checks);
/* the pretend Ethereum knows the same wallets as the pretend indexer, but its news are never old */
const eth = pretendEthereum(), inWallets = () => { const w = pretendEthereum(); sea.wallets.forEach((x, a) => x.whales.forEach((n, i) => i % 2 ? w.guard(n, a) : w.owner.set(n, a))); return w; };
const awake = (on: boolean) => eth.servers.forEach((s) => eth.mood.set(s, on ? inWallets : 'down'));
awake(true);
const proof = createProof({
    opensea: createOpenSea({ key: () => secrets.OPENSEA_API_KEY, now, ...(real ? {} : { ask: sea.opensea.ask }) }),
    indexer: createIndexer({ login: () => ({ user: secrets.WORLD_INDEXER_USER, password: secrets.WORLD_INDEXER_PASSWORD }), now, ...(real ? {} : { ask: sea.indexer.ask }) }),
    ethereum: createEthereum(real ? {} : { ask: eth.ask, servers: eth.servers, pause: 50, now })
});
const discord = createDiscord(real ? { settings: () => real, ask: withoutSecret(real.client), now } : { settings: () => APP, ask: pretend.ask, now });
const crowded = Deno.args.includes('--crowd') && !real, room = homeRoom({ now, home: live ? (origin: string) => (HOMES.includes(origin) ? origin : null) : home, crowd: crowded });
const handle = createHandler(client, {
    now, ...(live ? {} : { home }), proof, room: live ? { ...room.deps, url: () => 'https://whale-town.ssow-town.workers.dev' } : room.deps, password: () => password, serverKey: () => serverKey,
    /* the pretend login begins on our own page instead of Discord's */
    discord: real || live ? discord : { ...discord, address: (x) => new URL(x.uri).origin + '/discord' + new URL(discord.address(x)).search }
});

/* ---------- with --crowd: a visit that is ready to walk ---------- */

/* the way in that a player goes, without the pages: Discord, the code in the bio, a whale, a name */
async function ready(n: number) {
    const [person, wallet, whale, name] = [[PEOPLE[0], WALLETS[0][0], 5714, 'You'], [PEOPLE[1], WALLETS[1][0], 8541, 'Your phone']][n] as [typeof PEOPLE[0], string, number, string];
    const ask = async (action: string, more = {}) => {
        const r = await handle(new Request('http://127.0.0.1/', { method: 'POST', headers: { Origin: live ? HOMES[0] : 'http://127.0.0.1:8080', 'X-Forwarded-For': '10.0.0.' + (n + 1) }, body: JSON.stringify({ action, ...more }) })), b = await r.json();
        if (!r.ok && b.why !== 'name_first') throw new Error(action + ': ' + (b.why ?? r.status));
        return b;
    };
    await turn(true);
    const login = await ask('login'), code = new URL(pretend.agree(login.address, person.id)).searchParams.get('code'), { key } = await ask('sign_in', { code, proof: login.proof });
    walletAt(wallet).bio = (await ask('wallet_code', { key, wallet })).own.code.code;
    await ask('wallet_check', { key, wallet });
    await ask('enter', { key, whale });
    await ask('name', { key, name });
    /* you are a tester, your phone is not: so you see what “testers” means */
    if (crowded && !n) await pg.query('update ww_players set tester = true where discord = $1', [person.id]);
    return key as string;
}
const visits: Promise<string>[] = [], visit = async (n: 0 | 1) => ({ key: await (visits[n] ??= ready(n)) });
if (crowded) { await client.rpc('ww_together', { p_mode: 'everybody', p_now: new Date(now()).toISOString() }); room.fill(await crowd()); }
/* The pretend whales are players too, so that you can report them, and mute them on the admin page. */
async function crowd() {
    const whos: string[] = [];
    for (const [i, [name, whale]] of CROWD.entries()) {
        const id = '9000000000000002' + String(i).padStart(2, '0'), print = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('whale-world room|' + serverKey + '|' + id)));
        whos.push(Array.from(print, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 24));
        await pg.query('insert into ww_players (discord, handle, name, name_read, name_look, whale, room, at, checked_at, seen_at, first_at, changed_at) values ($1, $2, $3, $4, $4, $5, $6, $7, $7, $7, $7, $7)', [id, 'pretend.whale.' + (i + 1), name.slice(0, 16), 'pretend ' + i, whale, whos[i], new Date(now())]);
    }
    return whos;
}
const throws = crowded && room.snow('everybody');
if (throws) await client.rpc('ww_snow_set', { p_mode: 'everybody', p_now: new Date(now()).toISOString() });
const talks = crowded && Deno.args.includes('--chat') ? room.chatter() : null;
if (talks) await client.rpc('ww_chat_set', { p_mode: 'everybody', p_now: new Date(now()).toISOString() });

/* ---------- the pretend page and the test panel ---------- */

function account(id: string) {
    const p = pretend.people.get(id);
    if (!p) throw new Error('no such test account');
    return p;
}

function walletAt(address: string) {
    const it = sea.wallets.get(address);
    if (!it) throw new Error('no such test wallet');
    return it;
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
    /* a page that has one of the two visits already keeps it */
    async crowd(b) { return !crowded ? { key: null } : b.key && (await Promise.all(visits)).includes(b.key) ? { key: b.key } : await visit(b.mine ? 0 : 1); },
    ready: (b) => visit(b.n ? 1 : 0),
    async talk(b) { const on = room.talk(b.mode); await client.rpc('ww_chat_set', { p_mode: on ? b.mode : 'off', p_now: new Date(now()).toISOString() }); return { on }; },
    broken() { room.broken(); return { ok: true }; },
    async snow(b) { const on = room.snow(b.mode); await client.rpc('ww_snow_set', { p_mode: on ? b.mode : 'off', p_now: new Date(now()).toISOString() }); return { on }; },
    nick(b) { account(b.id).nick = b.nick; return true; },
    discord(b) { pretend.mood = b.down === true ? 'down' : 'good'; return { down: b.down === true }; },
    opensea(b) { sea.opensea.mood = b.down === true ? 'down' : 'good'; return { down: b.down === true }; },
    indexer(b) { sea.indexer.mood = b.down === true ? 'down' : 'good'; sea.indexer.hours = b.hours ?? 0; awake(b.down !== true); return { down: b.down === true }; },
    wallets: () => WALLETS.map(([wallet, what]) => ({ wallet, what, bio: walletAt(wallet).bio })),
    bio(b) { walletAt(b.wallet).bio = b.bio === null ? null : String(b.bio); return true; },
    whales(b) { walletAt(b.wallet).whales = b.whales; return true; },
    async check(b) { await turn(b.on === true); return { on: b.on === true }; },
    clock(b) { ahead = b.set === undefined ? ahead + Number(b.add) : Number(b.set); return { ahead }; },
    async back() { asBefore(); await turn(checks); return true; }
};

Deno.serve({
    port, hostname: '127.0.0.1',
    onListen: (at) => console.log('ready ' + JSON.stringify({ port: at.port, password, checks, talks, throws }))
}, async (req) => {
    if (new URL(req.url).pathname === '/walk') return await room.walk(req);
    if (new URL(req.url).pathname !== '/dev') return await handle(req);
    const say = (status: number, o: unknown) => Response.json(o, { status });
    if (req.method !== 'POST' || !home(req.headers.get('origin') ?? '')) return say(403, { error: 'only from the test panel' });
    try {
        const b = await req.json();
        b.mine = /^(::1|127(\.\d+){3})$/.test(req.headers.get('x-forwarded-for') ?? '');
        if (real && !['clock', 'back', 'check'].includes(b.does)) return say(400, { error: 'this time it is the real Discord' });
        return Object.hasOwn(DOES, b.does) ? say(200, await DOES[b.does](b)) : say(400, { error: 'unknown' });
    } catch (e) { return say(400, { error: (e as Error).message }); }
});

/* started by world-phone.js or a test: stops together with it */
if (Deno.args.includes('--with-parent')) (async () => { for await (const _ of Deno.stdin.readable) { /* nothing to read */ } Deno.exit(); })();
