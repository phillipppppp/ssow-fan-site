// ============================================================
// Whale World: tests for the gate and the usernames, the server's
// side (supabase/functions/whale-world).
//
//     npx deno@2 run -A tools/test-world-gate.ts [part of a name, or 2/4: the second quarter]
//
// A pretend Discord (world-discord.ts), a real database in memory
// (dev-backend.ts), and a pretend OpenSea and indexer
// (world-opensea.ts), which can be slow, wrong or gone. Nothing here
// goes to the internet.
// ============================================================

import { createDiscord } from '../supabase/functions/whale-world/discord.ts';
import { createEthereum } from '../supabase/functions/whale-world/ethereum.ts';
import { createIndexer } from '../supabase/functions/whale-world/indexer.ts';
import * as Names from '../supabase/functions/whale-world/names.ts';
import { createOpenSea } from '../supabase/functions/whale-world/opensea.ts';
import { createProof } from '../supabase/functions/whale-world/proof.ts';
import { Away, Off } from '../supabase/functions/whale-world/read.ts';
import { checkName as whallion } from '../supabase/functions/whallion/names.ts';
import { createHandler } from '../supabase/functions/whale-world/handler.ts';
import { seal, unseal } from '../supabase/functions/whale-world/pass.js';
import { createRequire } from 'node:module';
import { makeLocalDb } from './dev-backend.ts';
import { APP, challenge, type Person, pretendDiscord, withoutSecret } from './world-discord.ts';
import { pretendEthereum } from './world-ethereum.ts';
import { KEY, LOGIN, pretendWallets, type Wallet } from './world-opensea.ts';

// deno-lint-ignore no-explicit-any
type Any = any;

const only = Deno.args[0] ?? '', share = /^(\d+)\/(\d+)$/.exec(only);
let passed = 0, failed = 0, nr = 0;
async function test(name: string, run: () => unknown) {
    if (share ? nr++ % Number(share[2]) !== Number(share[1]) - 1 : !name.includes(only)) return;
    const from = performance.now();
    let wrong: Any = null;
    const log = await logged(async () => { try { await run(); } catch (e) { wrong = e ?? 'nothing'; } });      /* what the server writes into its log only matters when a test fails */
    if (!wrong) { passed++; console.log('ok    ' + name + (performance.now() - from > 1500 ? '   (' + Math.round((performance.now() - from) / 100) / 10 + ' s)' : '')); return; }
    failed++;
    console.log('FAIL  ' + name + '\n        ' + String(wrong.stack ?? wrong).split('\n').slice(0, 6).join('\n        ') + (log ? '\n        the log: ' + log.slice(0, 500) : ''));
}
/* the order of the fields does not count: the database has its own */
const sorted = (_: string, v: Any) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);
function same(is: unknown, should: unknown, what = '') {
    const a = JSON.stringify(is, sorted), b = JSON.stringify(should, sorted);
    if (a !== b) throw new Error((what ? what + ': ' : '') + 'is ' + a + '\n        should be ' + b);
}
function yes(is: unknown, what: string) { if (!is) throw new Error(what); }
/* it has to end with this kind of error, and no other */
async function ends(kind: new (...a: Any[]) => Error, run: () => unknown, what = '') {
    try { await run(); } catch (e) { if (e instanceof kind) return; throw e; }
    throw new Error(what + ': should end with ' + kind.name);
}
/* what goes to the server's log meanwhile */
async function logged(run: () => unknown): Promise<string> {
    const usual = console.error;
    let text = '';
    console.error = (...a) => { text += a.join(' ') + '\n'; };
    try { await run(); } finally { console.error = usual; }
    return text;
}

/* ---------- Discord ---------- */

const URI = 'https://ssow-fan-site.vercel.app/world/', NOW = Date.UTC(2026, 11, 30, 12), PROOF = 'ab'.repeat(32), OTHER_ROLE = '900000000000000009';

function discordOf(roles: string[] | null = [OTHER_ROLE, APP.role], more: Any = {}) {
    const d = pretendDiscord(() => NOW), p: Person = { id: '700000000000000001', username: 'deez.nuts', global_name: 'Deez', nick: 'Deez the Whale', roles };
    d.people.set(p.id, p);
    return { d, p, discord: createDiscord({ settings: () => APP, ask: d.ask, now: () => NOW, patience: 60, ...more }) };
}
type Setup = ReturnType<typeof discordOf>;
/* goes to Discord and comes back with a code */
const codeOf = async (x: Setup, uri = URI, proof = PROOF) => new URL(x.d.agree(x.discord.address({ uri, state: 'st', challenge: await challenge(proof) }), x.p.id)).searchParams.get('code')!;
const tokenOf = async (x: Setup) => (await x.discord.login({ code: await codeOf(x), proof: PROOF, uri: URI }))!.token;
/* a server that has just started and remembers nothing */
const discordFor = (x: Setup) => createDiscord({ settings: () => APP, ask: x.d.ask, now: () => NOW, patience: 60 });

await test('discord: we ask who you are and for your roles in one server, and for nothing else', () => {
    const url = new URL(discordOf().discord.address({ uri: URI, state: 'abc', challenge: 'xyz' }));
    same(url.origin + url.pathname, 'https://discord.com/oauth2/authorize');
    same(Object.fromEntries(url.searchParams), { client_id: APP.client, response_type: 'code', redirect_uri: URI, scope: 'identify guilds.members.read', state: 'abc', code_challenge: 'xyz', code_challenge_method: 'S256', prompt: 'consent' });
});

await test('discord: a code works once, with its own proof, and for the address it was made for', async () => {
    const x = discordOf(), code = await codeOf(x), go = async (c: string, more = {}) => (await x.discord.login({ code: c, proof: PROOF, uri: URI, ...more }))?.until ?? null;
    same(await go(code), NOW + 7 * 86400000);
    same(await go(code), null, 'a second time');
    same(await go(await codeOf(x), { proof: 'cd'.repeat(32) }), null, 'somebody else’s proof');
    same(await go(await codeOf(x), { uri: 'https://phillipppppp.github.io/ssow-fan-site/world/' }), null, 'the other address');
    same(await go('made-up-code'), null);
});

await test('discord: holder, in the server without the role, or not in the server', async () => {
    for (const [roles, state] of [[[OTHER_ROLE, APP.role], 'holder'], [[OTHER_ROLE], 'member'], [[], 'member'], [null, 'stranger']] as [string[] | null, string][]) {
        const x = discordOf(roles), token = await tokenOf(x);
        same(await x.discord.who(token), { id: x.p.id, name: 'deez.nuts', shown: 'Deez' });
        same(await x.discord.member(token), { state, nick: roles ? 'Deez the Whale' : null });
        same(x.d.asked.map((q) => q.method + ' ' + q.path), ['POST /api/oauth2/token', 'GET /api/v10/users/@me', 'GET /api/v10/users/@me/guilds/' + APP.server + '/member'], 'only the SSoW server, never the list of all servers');
    }
    const x = discordOf(), token = await tokenOf(x);
    x.d.mood = (url: URL) => url.pathname.endsWith('/member') ? Response.json({ message: 'Missing Access', code: 50001 }, { status: 403 }) : null;
    same((await x.discord.member(token)).state, 'stranger', 'the other way to say that somebody is not there');
    const says = async (status: number, code: number) => { x.d.mood = () => Response.json({ message: 'No.', code }, { status }); return (await x.discord.member(token)).state; };
    same([await says(404, 10004), await says(404, 10007)], ['stranger', 'stranger'], 'unknown server, unknown member');
    for (const [status, code] of [[404, 0], [404, 20001], [403, 0], [400, 50035]]) {
        let text = '';
        try { await says(status, code); } catch (e) { if (e instanceof Away) text = e.message; }
        same(text, 'which roles: HTTP ' + status + ', number ' + code, 'any other number is no answer, and our log gets to know it');
    }
});

await test('discord: whoever took the permission back is signed out, and so is whoever we give it back for', async () => {
    const x = discordOf(), token = await tokenOf(x), second = await tokenOf(x);
    await x.discord.bye(token);
    same([await x.discord.who(token), (await x.discord.member(token)).state, (await x.discord.member(second)).state], [null, 'signed_out', 'signed_out'], 'Discord ends all of them together');
    x.d.mood = 'down';
    await x.discord.bye(token);
});

await test('discord: no answer is not a “no”', async () => {
    const x = discordOf(), token = await tokenOf(x), code = await codeOf(x);
    const odd = (status: number, body: string) => () => new Response(body, { status });
    const moods: [string, Any][] = [['down', 'down'], ['slow', 'slow'], ['busy', 'busy'], ['broken', 'broken'], ['a page for people', odd(200, '<html>')], ['blocked', odd(403, 'error code: 1015')], ['not found, for people', odd(404, '<html>')],
        ['nothing in it', odd(200, '{}')], ['null', odd(200, 'null')], ['a list', odd(200, '[]')], ['far too long', odd(200, JSON.stringify({ id: x.p.id, username: 'x', roles: [APP.role], access_token: 'x'.repeat(30), pad: 'x'.repeat(3000000) }))], ['an error of its own', odd(500, '{"message":"x","code":0}')]];
    for (const [what, mood] of moods) {
        x.d.mood = mood;
        await ends(Away, () => discordFor(x).login({ code, proof: PROOF, uri: URI }), 'login, ' + what);
        await ends(Away, () => x.discord.who(token), 'who, ' + what);
        await ends(Away, () => x.discord.member(token), 'member, ' + what);
    }
    x.d.mood = odd(200, JSON.stringify({ id: 'x', username: 'deez' }));
    await ends(Away, () => x.discord.who(token), 'an ID that is none');
    x.d.mood = odd(200, JSON.stringify({ roles: APP.role }));
    await ends(Away, () => x.discord.member(token), 'roles that are no list');
});

await test('discord: the reason for no answer says what it was, and nothing about the player', async () => {
    const x = discordOf(), token = await tokenOf(x), code = await codeOf(x);
    const why = async (mood: Any, run: () => Promise<unknown> = () => x.discord.member(token)) => { x.d.mood = mood; try { await run(); } catch (e) { return (e as Error).message; } return 'an answer'; };
    const full = () => new Response('<html>', { status: 429, headers: { 'retry-after': '3600' } }), login = () => x.discord.login({ code, proof: PROOF, uri: URI });
    const all: [string, RegExp][] = [
        [await why('down'), /member: TypeError/], [await why('slow'), /member: TimeoutError/], [await why('broken'), /member: HTTP 502$/], [await why(full), /member: HTTP 429, wait 3600 s$/],
        [await why(() => new Response('<html>' + token)), /member: HTTP 200/], [await why(() => new Response('{"access_token":"' + token)), /member: HTTP 200/], [await why(() => Response.json([token])), /member: HTTP 200/],
        [await why(() => Response.json({ id: x.p.id, username: 5 }), () => x.discord.who(token)), /HTTP 200/], [await why(() => Response.json({ access_token: 5, scope: token }), login), /HTTP 200/],
        [await why(full, login), /oauth2\/token: HTTP 429, wait 3600 s$/], [await why('good', login), /oauth2\/token: .*no logins/]
    ];
    for (const [text, like] of all) yes(like.test(text) && ![token, code, x.p.id, APP.server].some((secret) => text.includes(secret)), text + ' is not like ' + like);
});

await test('discord: when it is busy for a moment, it is asked once more', async () => {
    const x = discordOf(), token = await tokenOf(x);
    let n = 0;
    const busy = (times: number, wait: string) => () => (++n <= times ? new Response('{}', { status: 429, headers: { 'retry-after': wait } }) : null);
    x.d.mood = busy(1, '0.01');
    same([(await x.discord.member(token)).state, n], ['holder', 2]);
    n = 0; x.d.mood = busy(5, '0.01');
    await ends(Away, () => x.discord.member(token));
    same(n, 2, 'not a third time');
    n = 0; x.d.mood = busy(1, '9');
    await ends(Away, () => x.discord.member(token));
    same(n, 1, 'nobody waits for so long');
});

await test('discord: when it wants no logins for a while, we ask for none, and look up the others as always', async () => {
    let time = NOW;
    const x = discordOf(undefined, { now: () => time }), token = await tokenOf(x), heard = () => x.d.asked.splice(0).length;
    const full = (wait: string | null) => (url: URL) => (url.pathname.endsWith('/token') ? new Response('{}', { status: 429, headers: wait === null ? {} : { 'retry-after': wait } }) : null);
    const no = async () => { const code = await codeOf(x); await ends(Away, () => x.discord.login({ code, proof: PROOF, uri: URI }), 'a login while Discord wants none'); };
    heard();
    x.d.mood = full('30');
    await no(); await no(); await no();
    same(heard(), 1, 'asked once, not three times');
    x.d.mood = 'good';
    same([(await x.discord.member(token)).state, (await x.discord.who(token))!.name], ['holder', 'deez.nuts']);
    time += 29000; heard(); await no(); same(heard(), 0, 'not a second too early');
    time += 1000; yes(await tokenOf(x), 'and then it works again');
    for (const [wait, most] of [['86400', 600000], [null, 60000]] as [string | null, number][]) {
        x.d.mood = full(wait); await no(); x.d.mood = 'good';
        time += most - 1; await no();
        time += 1; yes(await tokenOf(x), wait + ': never longer than ' + most / 60000 + ' minutes');
    }
    let n = 0;
    x.d.mood = (url) => (n++ ? null : full('0.01')(url));
    yes(await tokenOf(x), 'a wait that nobody notices is over at once');
});

await test('discord: without the right settings it is off, asks nobody, and names the wrong one in the log', async () => {
    const d = pretendDiscord(() => NOW), SECRET: Record<string, string> = { client: 'WORLD_DISCORD_CLIENT_ID', secret: 'WORLD_DISCORD_CLIENT_SECRET', server: 'WORLD_DISCORD_SERVER_ID', role: 'WORLD_DISCORD_ROLE_ID' };
    for (const [field, values] of Object.entries({ client: [undefined, '', 'my app', '12'], secret: [undefined, '', 'short'], server: [undefined, 'SSoW', '1234567890123456789012'], role: [undefined, '@Holder', APP.server] })) for (const value of values) {
        const off = createDiscord({ settings: () => ({ ...APP, [field]: value }), ask: d.ask });
        const text = await logged(async () => {
            await ends(Off, () => off.address({ uri: URI, state: 's', challenge: 'c' }), field + ' ' + value);
            await ends(Off, () => off.login({ code: 'x'.repeat(30), proof: PROOF, uri: URI }), field + ' ' + value);
        });
        yes(text.includes(SECRET[field]) && !(value && text.includes(value)), 'the log says ' + text);
    }
    same(d.asked.length, 0);
    const x = discordOf(undefined, { settings: () => ({ client: ' ' + APP.client + '\n', secret: APP.secret + ' ', server: APP.server + '\r\n', role: '\t' + APP.role }) });
    same((await x.discord.member(await tokenOf(x))).state, 'holder', 'blanks from copying do no harm');
});

await test('discord: a wrong client secret is our mistake, not the player’s', async () => {
    const x = discordOf(), wrong = createDiscord({ settings: () => ({ ...APP, secret: 'an old client secret' }), ask: x.d.ask }), code = await codeOf(x);
    const text = await logged(() => ends(Off, () => wrong.login({ code, proof: PROOF, uri: URI })));
    yes(text.includes('WORLD_DISCORD_CLIENT_SECRET') && !text.includes('an old client secret'), text);
});

await test('discord: with fewer permissions than we need there is no login', async () => {
    const x = discordOf(), less = new URL(x.discord.address({ uri: URI, state: 's', challenge: await challenge(PROOF) }));
    less.searchParams.set('scope', 'identify');
    const code = new URL(x.d.agree(less.href, x.p.id)).searchParams.get('code')!;
    same(await x.discord.login({ code, proof: PROOF, uri: URI }), null);
    same(x.d.tokens.size, 0, 'and it is given back');
});

await test('discord: on your own computer it takes a login without the secret, when the proof is right', async () => {
    const x = discordOf(), heard: Any[] = [], none = 'this is not the secret of the app';
    const ask = withoutSecret(APP.client, (url, init) => { heard.push([new URL(url).pathname, new Headers(init.headers).get('authorization')]); return x.d.ask(url, init); });
    const home = createDiscord({ settings: () => ({ ...APP, secret: none }), ask, now: () => NOW }), at = 'http://localhost:8080/world/';
    same(await home.login({ code: await codeOf(x, at), proof: 'cd'.repeat(32), uri: at }), null, 'with a wrong proof');
    const pass = await home.login({ code: await codeOf(x, at), proof: PROOF, uri: at });
    same([(await home.who(pass!.token))!.name, (await home.member(pass!.token)).state], ['deez.nuts', 'holder']);
    same(heard.map((h) => h[0].split('/').pop() + ' ' + (h[1] ?? 'nothing').split(' ')[0]), ['token nothing', 'token nothing', '@me Bearer', 'member Bearer']);
    /* the real server always sends the secret, and Discord refuses a wrong one */
    await logged(() => ends(Off, async () => createDiscord({ settings: () => ({ ...APP, secret: none }), ask: x.d.ask, now: () => NOW }).login({ code: await codeOf(x), proof: PROOF, uri: URI })));
});

await test('discord: on the real site the secret is always needed: what does without it stays in tools/', async () => {
    const at = new URL('../supabase/functions/whale-world/', import.meta.url), files = [...Deno.readDirSync(at)].map((f) => f.name);
    for (const f of files) {
        const text = Deno.readTextFileSync(new URL(f, at));
        yes(!/withoutSecret|world-discord|world-opensea|pretend|tools\/|--real/.test(text.replace(/\/\/.*$/gm, '')), f);
        for (const [, from] of text.matchAll(/from '([^']+)'/g)) yes(/^((\.\/[a-z]+|\.\.\/whallion\/names)\.ts|\.\/pass\.js|npm:@supabase\/supabase-js@[\d.]+)$/.test(from), f + ' takes something from ' + from);
    }
    const index = Deno.readTextFileSync(new URL('index.ts', at));
    yes(/secret: secret\('WORLD_DISCORD_CLIENT_SECRET'\)/.test(index) && !/\bask\b/.test(index), 'the real server asks Discord itself, with the secret');
    for (const secret of ['', undefined, 'too short']) {
        const x = discordOf(), d = createDiscord({ settings: () => ({ ...APP, secret }), ask: x.d.ask, now: () => NOW });
        await logged(() => ends(Off, () => Promise.resolve(d.address({ uri: URI, state: 'a', challenge: 'b' })))); await logged(() => ends(Off, () => d.login({ code: 'x', proof: PROOF, uri: URI })));
        same(x.d.asked.length, 0, 'and Discord is not even asked');
    }
});

await test('discord: names come in as they are, without anything that is no letter for a page', async () => {
    const x = discordOf(), token = await tokenOf(x);
    const named = async (username: Any, global_name: Any) => { x.d.mood = () => new Response(JSON.stringify({ id: x.p.id, username, global_name })); const w = await x.discord.who(token); return [w!.name, w!.shown]; };
    same(await named('deez', 'Dëez 🐋 <b>'), ['deez', 'Dëez 🐋 <b>']);
    same(await named('de\u0000ez\n', '\ud83d'), ['deez', null]);
    same(await named('x'.repeat(500), '🐋'.repeat(500)), ['x'.repeat(40), '🐋'.repeat(40)]);
    same(await named('deez', 5), ['deez', null]);
});

await test('discord: every question goes to discord.com only, and follows nobody anywhere else', async () => {
    const x = discordOf(), inits: Any[] = [], ask = x.d.ask;
    const discord = createDiscord({ settings: () => APP, now: () => NOW, ask: (url, init) => { inits.push([new URL(url).origin, init.redirect, !!init.signal]); return ask(url, init); } });
    const pass = await discord.login({ code: await codeOf(x), proof: PROOF, uri: URI });
    await discord.who(pass!.token); await discord.member(pass!.token); await discord.bye(pass!.token);
    same(inits, Array(4).fill(['https://discord.com', 'error', true]));
    same(x.d.asked.map((q) => q.head.get('user-agent')).filter((agent) => !agent || /ssow|whale|phillipp/i.test(agent)), [], 'and the name of the program says nothing about us');
});

/* ---------- the SSoW indexer ---------- */

/* its real answers look like this (looked at on 2026-12-26 with the owner's login) */
const OG = '0x88091012eedf8dba59d08e27ed7b22008f5d6fe5', A = '0x' + 'a1'.repeat(20), B = '0x' + 'b2'.repeat(20);
const held = (id: number, more: Any = {}) => ({ chain: 'ethereum', contract_address: OG, slug: 'og-whales', token_id: id, staked: false, held_since: '2023-01-01T00:00:00Z', freshness: { source: 'ethereum', observed_at: null, block_number: 26708882, cursor: null, marker: null, provider: 'x' }, ...more });
const sheet = (tokens: Any[], next?: string, unknown: Any[] = []) => ({ data: tokens, not_yet_observed: unknown, ...(next ? { continuation_cursor: next } : {}) });
const part = (name: string, at: string, done = true) => ({ data_class: name, initial_indexing_complete: done, indexed_up_to: { block_number: 26708882 }, last_refreshed_at: at });
const NEWS = '2026-12-30T11:58:00Z';                                   /* two minutes old */
const state = (more: Any = {}, chain = 'ethereum') => ({ pairs: [{ chain: 'optimism', contract_address: '0x' + '2'.repeat(40), classes: [] },
    { chain, contract_address: OG, classes: Object.values({ ownership: part('ownership', NEWS), tenure: part('tenure', NEWS), vault: part('vault', NEWS), floor: part('floor', '2026-12-01T00:00:00Z', false), ...more }) }] });
/* pages: what it answers for a wallet, one after the other, or a function that throws. status: what it says about itself */
function indexerOf(pages: (Any | ((signal: AbortSignal) => Promise<Any>))[], more: Any = {}, status: Any = state()) {
    const asked: { url: URL; login: string | null }[] = [], about: string[] = [];
    const real = createIndexer({
        login: () => ({ user: 'me', password: 'secret word' }), patience: 60, now: () => Date.UTC(2026, 11, 30, 12), ...more,
        ask: async (url: string, init: RequestInit) => {
            const own = url.endsWith('/api/v1/index-status');
            if (own) about.push(url); else asked.push({ url: new URL(url), login: new Headers(init.headers).get('authorization') });
            const say = own ? status : pages[asked.length - 1];
            const answer = typeof say === 'function' ? await say(init.signal as AbortSignal) : say;
            return answer instanceof Response ? answer : new Response(JSON.stringify(answer), { status: 200 });
        }
    });
    /* most tests here only care for the numbers */
    const indexer = { whalesOf: async (...a: Parameters<typeof real.whalesOf>) => (await real.whalesOf(...a))?.whales ?? null, atOnce: async (...a: Parameters<typeof real.atOnce>) => (await real.atOnce(...a))?.whales ?? null };
    return { real, indexer, asked, about };
}

await test('indexer: asks with its login for one wallet, one collection, one chain', async () => {
    const { indexer, asked } = indexerOf([sheet([held(7), held(5, { staked: true })])]);
    same(await indexer.whalesOf(A), [5, 7]);
    same(asked.length, 1);
    same(asked[0].url.origin + asked[0].url.pathname, 'https://indexer.secretsocietyofwhales.com/api/v1/wallets/' + A + '/tokens');
    same([asked[0].url.searchParams.get('chain'), asked[0].url.searchParams.get('contract_address')], ['ethereum', OG]);
    same(asked[0].login, 'Basic ' + btoa('me:secret word'));
});

await test('indexer: says which of them are staked, and only when it is sure', async () => {
    const all = [sheet([held(7), held(5, { staked: true }), held(9, { staked: 'yes' })], 'x'), sheet([held(3, { staked: true }), held(5, { staked: true })])];
    same(await indexerOf(all).real.whalesOf(A), { whales: [3, 5, 7, 9], staked: [3, 5], old: false });
    same(await indexerOf(all.slice(1)).real.atOnce(A), { whales: [3, 5], staked: [3, 5], old: false });
    same(await indexerOf([sheet([])]).real.whalesOf(A), { whales: [], staked: [], old: false });
});

await test('indexer: a login with any letters works', async () => {
    const { indexer, asked } = indexerOf([sheet([])], { login: () => ({ user: 'me', password: 'wörd 鯨' }) });
    same(await indexer.whalesOf(A), [], 'an empty list is an answer');
    same(new TextDecoder().decode(Uint8Array.from(atob(asked[0].login!.slice(6)), (c) => c.charCodeAt(0))), 'me:wörd 鯨');
});

await test('indexer: reads all pages, but not more than thirty', async () => {
    const one = indexerOf([sheet([held(1)], 'offset:20'), sheet([held(2)])]);
    same(await one.indexer.whalesOf(A), [1, 2]);
    same(one.asked[1].url.searchParams.get('continuation_cursor'), 'offset:20');
    const endless = indexerOf(Array.from({ length: 50 }, (_, n) => sheet([held(n)], 'again')));
    same(await endless.indexer.whalesOf(A), Array.from({ length: 30 }, (_, n) => n), 'whoever has more than 600 whales has these for sure');
    same(endless.asked.length, 30);
});

await test('indexer: with one question, the whole list or nobody knows yet', async () => {
    const at = async (...all: Any[]) => { const x = indexerOf(all); return [await x.indexer.atOnce(A), x.asked.length]; };
    same(await at(sheet([held(2), held(1)])), [[1, 2], 1]);
    same(await at(sheet([])), [[], 1], 'no whale in there');
    same(await at(sheet([held(1)], 'offset:20'), sheet([held(2)])), [null, 1], 'there are more');
    same(await at(sheet([], 'offset:20'), sheet([held(2)])), [null, 1], 'an empty page is not an empty list');
    same(await at(new Response('', { status: 500 })), [null, 1]);
});

await test('indexer: only original whales on Ethereum count', async () => {
    const r = await indexerOf([sheet([held(1), held(2, { chain: 'optimism' }), held(3, { contract_address: '0x' + '1'.repeat(40) }), held(10000), held(-1), held('5' as Any), held(1), { token_id: 9 }, null, held(6, { contract_address: OG.toUpperCase().replace('0X', '0x') })])]).indexer.whalesOf(A);
    same(r, [1, 6]);
});

await test('indexer: when it does not know, it says so and never throws', async () => {
    const wrong: Any[] = [
        new Response('no', { status: 401 }), new Response('busy', { status: 429 }), new Response('<html>', { status: 200 }), new Response('x'.repeat(3000000)), {}, { detail: 'x' }, null, [held(1)], { data: 'x' },
        sheet([held(1)], undefined, [{ chain: 'ethereum', contract_address: OG }]), sheet([], undefined, ['ethereum']), { data: [] },
        () => { throw new TypeError('nobody there'); },
        (signal: AbortSignal) => new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason)))
    ];
    for (const one of wrong) same(await indexerOf([one]).indexer.whalesOf(A), null, String(JSON.stringify(one)).slice(0, 60));
    same(await indexerOf([sheet([held(1)], 'x'), new Response('', { status: 500 })]).indexer.whalesOf(A), null, 'half a list is no list');
});

await test('indexer: when its news are older than an hour, its list says that it is old', async () => {
    const list = async (status: Any) => { const r = await indexerOf([sheet([held(1)])], {}, status).real.whalesOf(A); return r && [r.whales, r.old]; };
    same(await list(state()), [[1], false]);
    same(await list(state({ vault: part('vault', '2026-12-30T11:01:00Z') })), [[1], false], 'almost an hour is fine');
    await logged(async () => {
        for (const name of ['ownership', 'tenure', 'vault']) for (const one of [part(name, '2026-12-30T10:59:00Z'), part(name, '2026-12-01T00:00:00Z'), part(name, NEWS, false), part('other', NEWS), { ...part(name, NEWS), last_refreshed_at: null }]) same(await list(state({ [name]: one })), [[1], true], name + ' ' + JSON.stringify(one));
        for (const no of [new Response('', { status: 500 }), {}, { pairs: [] }, null]) same(await list(no), null);
    });
    let time = Date.UTC(2026, 11, 30, 12), at = '2026-12-29T12:00:00Z'; const x = indexerOf([sheet([held(1)]), sheet([held(1)])], { now: () => time }, () => Promise.resolve(state({ ownership: part('ownership', at) })));
    const log = await logged(async () => same((await x.real.whalesOf(A))?.old, true)); yes(/behind/.test(log) && !log.includes(A), log);
    at = '2026-12-30T12:04:00Z'; time += 5 * 60000 + 1; same((await x.real.whalesOf(A))?.old, false, 'up to date again, by itself');
});

await test('indexer: how up to date it is, is asked once in five minutes', async () => {
    let time = Date.UTC(2026, 11, 30, 12);
    const { indexer, about } = indexerOf(Array.from({ length: 9 }, () => sheet([held(1)])), { now: () => time });
    await indexer.whalesOf(A); await indexer.whalesOf(B); same(about.length, 1);
    time += 299000; await indexer.whalesOf(A); same(about.length, 1);
    time += 2000; await indexer.whalesOf(A); same(about.length, 2);
});

await test('indexer: it finds out by itself what the indexer calls Ethereum', async () => {
    const { indexer, asked } = indexerOf([sheet([held(8, { chain: 'eth-mainnet' })])], {}, state({}, 'eth-mainnet'));
    same(await indexer.whalesOf(A), [8]);
    same(asked[0].url.searchParams.get('chain'), 'eth-mainnet');
});

await test('indexer: all pages together must not take too long', async () => {
    const slow = (n: number) => () => new Promise((ok) => setTimeout(() => ok(sheet([held(n)], 'more')), 40));
    const { indexer, asked } = indexerOf([slow(1), slow(2), slow(3), slow(4)], { together: 100 });
    same(await indexer.whalesOf(A), null);
    yes(asked.length <= 3, 'it stops asking');
});

await test('indexer: when it is away, nobody waits for it again and again', async () => {
    let time = Date.UTC(2026, 11, 30, 12);
    const never = (signal: AbortSignal) => new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason)));
    const { indexer, asked } = indexerOf([never, never, sheet([held(1)])], { now: () => time });
    same([await indexer.whalesOf(A), await indexer.whalesOf(A), await indexer.whalesOf(B), asked.length], [null, null, null, 2]);
    time += 29999;
    same([await indexer.whalesOf(A), asked.length], [null, 2]);
    time += 1;
    same(await indexer.whalesOf(A), [1], 'after half a minute it is asked again');
});

await test('indexer: one failure alone keeps nobody waiting, two in a row or “too many questions” do', async () => {
    const no = (status: number) => new Response('', { status }), good = () => sheet([held(1)]), gone = () => { throw new TypeError('nobody there'); };
    const says = async (...all: Any[]) => { const x = indexerOf(all), out: string[] = []; for (let n = 0; n < all.length; n++) { const had = x.asked.length, r = await x.indexer.whalesOf(A); out.push(x.asked.length === had ? 'quiet' : r ? 'good' : 'no'); } return out.join(' '); };
    same(await says(no(500), good(), good()), 'no good good');
    same(await says(no(500), no(503), good()), 'no no quiet');
    same(await says(gone, gone, good()), 'no no quiet');
    same(await says(gone, good(), no(500), good()), 'no good no good', 'a good answer in between begins a new count');
    same(await says(no(429), good()), 'no quiet');
    same(await says(no(404), no(404), no(404), good()), 'no no no good', 'then it is there, and only knows nothing');
});

await test('indexer: our log says why there was no list, and never for which wallet', async () => {
    const why = (one: Any, status: Any = state()) => logged(() => indexerOf([one], {}, status).indexer.whalesOf(A));
    for (const [text, like] of [[await why(new Response(A, { status: 503 })), /HTTP 503/], [await why(() => { throw new TypeError(A); }), /TypeError/], [await why(new Response('{"data":"' + A)), /SyntaxError/], [await why(sheet([], undefined, [A])), /not read everything/]] as [string, RegExp][]) yes(like.test(text) && !text.includes(A) && !text.includes('secret word'), text + ' is not like ' + like);
});

await test('indexer: without a login, or when it was asked too often, nobody is asked', async () => {
    const none = indexerOf([sheet([held(1)])], { login: () => ({ user: undefined, password: 'x' }) });
    same([await none.indexer.whalesOf(A), none.asked.length, none.about.length], [null, 0, 0]);
    const full = indexerOf([sheet([held(1)])]);
    let left = 0;
    const may = () => Promise.resolve(left-- > 0);
    same([await full.indexer.whalesOf(A, may), full.asked.length, full.about.length], [null, 0, 0]);
    left = 5;
    same(await full.indexer.whalesOf(A, may), [1], 'and in the next minute it is asked again, at once');
    same(left, 3, 'every question counts, also the one about itself');
});

/* ---------- OpenSea, and the code in the bio ---------- */

const C = '0x' + 'c3'.repeat(20), D = '0x' + 'd4'.repeat(20);
function openseaOf(more: Any = {}) {
    const p = pretendWallets(() => NOW), W = (wallet: string, w: Partial<Wallet>) => p.wallets.set(wallet, { bio: '', whales: [], ...w });
    W(A, { bio: 'Just a whale.' });
    return { p, W, opensea: createOpenSea({ key: () => KEY, ask: p.opensea.ask, now: () => NOW, patience: 60, ...more }) };
}

await test('opensea: asks with our key for one wallet, and follows nobody anywhere else', async () => {
    const heard: Any[] = [], { p, opensea } = openseaOf({ ask: (url: string, init: RequestInit) => { heard.push([url, new Headers(init.headers).get('x-api-key'), init.method ?? 'GET', init.redirect, !!init.signal]); return p.opensea.ask(url, init); } });
    same(await opensea.bio(A), { state: 'ok', bio: 'Just a whale.' });
    same(heard, [['https://api.opensea.io/api/v2/accounts/' + A + '?include=wallets', KEY, 'GET', 'error', true]]);
});

await test('opensea: only the bio of a profile that this wallet belongs to counts', async () => {
    const { p, W, opensea } = openseaOf();
    W(B, { of: A }); W(C, { of: A, secret: true }); W(D, { bio: null });
    same(await opensea.bio(B), { state: 'ok', bio: 'Just a whale.' }, 'a second wallet of the same profile');
    same((await opensea.bio(C)).state, 'other', 'OpenSea does not show that this one belongs to it');
    same([(await opensea.bio(D)).state, (await opensea.bio('0x' + 'e5'.repeat(20))).state], ['nobody', 'nobody']);
    const says = async (body: Any) => { p.opensea.mood = () => Response.json(body); return await opensea.bio(A); };
    same((await says({ address: B, username: A, bio: 'x', wallets: [B] })).state, 'other', 'somebody who calls themselves like this wallet');
    for (const wallets of [[A], [B, A], ['0x' + 'A1'.repeat(20)]]) same(await says({ address: B, wallets, bio: 'x' }), { state: 'ok', bio: 'x' }, JSON.stringify(wallets));
    for (const bio of [undefined, null, '', 5, {}]) same(await says({ address: A, wallets: [A], bio }), { state: 'ok', bio: '' }, 'an empty bio');
});

/* People can also watch a wallet of somebody else. OpenSea never puts those into the list, and private ones neither. Whose bio comes
   with such an answer nobody knows, so that bio proves nothing, also when the answer is about exactly the wallet we asked for. */
await test('opensea: only the wallets count that OpenSea lists itself, or people could take a wallet by watching it', async () => {
    const { p, W, opensea } = openseaOf();
    W(B, { bio: 'the thief' }); W(A, { watched: B });
    same((await opensea.bio(A)).state, 'other', 'somebody else only watches it');
    W(A, { bio: 'x', secret: true });
    same((await opensea.bio(A)).state, 'other', 'their only wallet, but a private one');
    const says = async (wallets: Any) => { p.opensea.mood = () => Response.json({ address: A, bio: 'x', wallets }); return (await opensea.bio(A)).state; };
    for (const wallets of [[], [B], [null, 5, {}], [[A, B]], [A + '1'], [{ address: A, watched: true }]]) same(await says(wallets), 'other', JSON.stringify(wallets));
    for (const wallets of [undefined, null, A, { 0: A }]) { const text = await logged(async () => same(await says(wallets), 'other', JSON.stringify(wallets))); yes(/list of wallets/.test(text) && !text.includes(A), 'our log says that there was no list: ' + text); }
});

await test('opensea: no answer is not a “no”, and the reason says nothing about the player', async () => {
    const { p, opensea } = openseaOf(), odd = (status: number, body: string) => () => new Response(body, { status });
    const moods: [string, Any][] = [['down', 'down'], ['slow', 'slow'], ['a page for people', odd(200, '<html>' + A)], ['blocked', odd(403, 'error code: 1015')], ['broken', odd(500, '{"errors":["x"]}')], ['closed', odd(503, '')], ['what we never ask', odd(400, '{"errors":["' + A + '"]}')],
        ['nothing in it', odd(200, '{}')], ['null', odd(200, 'null')], ['a list', odd(200, '[]')], ['half of it', odd(200, '{"address":"' + A)], ['far too long', odd(200, JSON.stringify({ address: A, wallets: [A], bio: 'x'.repeat(3000000) }))]];
    for (const [what, mood] of moods) {
        p.opensea.mood = mood;
        let text = '';
        try { await opensea.bio(A); } catch (e) { if (e instanceof Away) text = e.message; }
        yes(text && !text.includes(A) && !text.includes(KEY) && !text.includes('whale'), what + ': ' + text);
        same(p.opensea.asked.splice(0).length, 1, what + ': one question, and no second one in another way');
    }
});

await test('opensea: when it wants no questions for a while, we ask none', async () => {
    let time = NOW;
    const { p, opensea } = openseaOf({ now: () => time }), heard = () => p.opensea.asked.splice(0).length;
    const no = () => ends(Away, () => opensea.bio(A), 'while OpenSea wants no questions');
    const full = (wait: string | null) => () => new Response('{}', { status: 429, headers: wait === null ? {} : { 'retry-after': wait } });
    for (const [wait, most] of [['30', 30000], ['86400', 600000], [null, 60000], ['soon', 60000]] as [string | null, number][]) {
        p.opensea.mood = full(wait); await no(); p.opensea.mood = 'good';
        await no();
        time += most - 1; await no();
        same(heard(), 1, wait + ': asked once');
        time += 1; same((await opensea.bio(A)).state, 'ok', wait + ': and then it works again');
        heard();
    }
});

await test('opensea: without a good key it is off, and the log names the secret, but never says what is in it', async () => {
    for (const key of [undefined, '', '  ', 'a key', 'x'.repeat(300)]) {
        const { p, opensea } = openseaOf({ key: () => key }), text = await logged(() => ends(Off, () => opensea.bio(A), String(key)));
        yes(text.includes('OPENSEA_API_KEY') && !(key?.trim() && text.includes(key)), text);
        same(p.opensea.asked.length, 0);
    }
    const { opensea } = openseaOf({ key: () => 'an-old-key-of-ours' }), text = await logged(() => ends(Off, () => opensea.bio(A)));
    yes(text.includes('OPENSEA_API_KEY') && !text.includes('an-old-key-of-ours') && !text.includes(A), text);
    same((await openseaOf({ key: () => ' ' + KEY + '\r\n' }).opensea.bio(A)).state, 'ok', 'blanks from copying do no harm');
});

/* ---------- Ethereum itself ---------- */

const C2 = '0x' + 'c3'.repeat(20), D2 = '0x' + 'd4'.repeat(20);
const ethOf = (eth: ReturnType<typeof pretendEthereum>, more: Any = {}) => createEthereum({ ask: eth.ask, servers: eth.servers, patience: 60, pause: 5, ...more });
const whose = (m: Map<number, { owner: string; staked: boolean }>) => [...m].sort((a, b) => a[0] - b[0]).map(([w, x]) => w + ' ' + x.owner + (x.staked ? ' staked' : ''));

await test('ethereum: who owns a whale, also a staked one', async () => {
    const eth = pretendEthereum(); eth.owner.set(0, A); eth.owner.set(5915, B); eth.guard(3, C2); eth.stake(10, 20, D2);
    same(whose(await ethOf(eth).owners([0, 5915, 3, 10, 20, 777])), ['0 ' + A, '3 ' + C2 + ' staked', '10 ' + D2 + ' staked', '20 ' + D2 + ' staked', '5915 ' + B]);
    same(whose(await ethOf(eth).owners([20])), [], 'the second whale of a pair alone: nobody can tell, so nobody walks with it');
    eth.unstake(10); eth.stake(20, 30, A);
    same(whose(await ethOf(eth).owners([10, 20])), ['10 ' + D2, '20 ' + A + ' staked'], 'staked again by somebody else');
    eth.pair.set(40, { other: 20, owner: B }); eth.owner.set(40, '0x75ae4d64df4d08e5067ca7820583ef5d63d13474');
    same(whose(await ethOf(eth).owners([20, 40])), ['40 ' + B + ' staked'], 'two records with different owners: nobody can tell');
    for (let n = 1000; n < 1500; n++) eth.owner.set(n, B);
    eth.asked.length = 0; same((await ethOf(eth).owners(Array.from({ length: 500 }, (_, n) => 1000 + n))).size, 500); yes(eth.asked.every((x) => x.calls <= 400), 'no question is too big for a free server');
});

await test('ethereum: two servers have to say the same, a third one decides, and one alone is not enough', async () => {
    for (let liar = 0; liar < 4; liar++) for (let run = 0; run < 6; run++) {
        const eth = pretendEthereum(); for (let n = 0; n < 5; n++) eth.owner.set(n, A);
        eth.mood.set(eth.servers[liar], (e) => ({ ...e, owner: new Map([...e.owner, [2, B]]) }));
        same(whose(await ethOf(eth).owners([0, 1, 2, 3])), ['0 ' + A, '1 ' + A, '2 ' + A, '3 ' + A], 'server ' + liar + ' lies');
    }
    const eth = pretendEthereum(); eth.owner.set(1, A); [0, 1, 2].forEach((n) => eth.mood.set(eth.servers[n], 'down'));
    await ends(Away, () => ethOf(eth).owners([1]), 'one server'); same(await ethOf(eth).holdings(A), [1], 'but it is enough for a list');
    const split = pretendEthereum(); [A, B, C2, D2].forEach((w, n) => split.mood.set(split.servers[n], (e) => ({ ...e, owner: new Map([[1, w]]) })));
    await ends(Away, () => ethOf(split).owners([1]), 'four different answers');
});

await test('ethereum: servers that are down, slow, busy or broken are passed over', async () => {
    for (const mood of ['down', 'slow', 'busy', 'broken'] as const) for (let gone = 0; gone < 4; gone++) {
        const eth = pretendEthereum();
        eth.owner.set(1, A);
        eth.mood.set(eth.servers[gone], mood);
        eth.mood.set(eth.servers[(gone + 1) % 4], mood);
        same(whose(await ethOf(eth).owners([1])), ['1 ' + A], mood + ' ' + gone);
    }
});

await test('ethereum: when all are too busy it tries once more a moment later', async () => {
    const eth = pretendEthereum(); eth.owner.set(1, A); let n = 0;
    const slowly = { ask: (s: string, b: string, g: AbortSignal) => ++n <= 4 ? Promise.reject(new Error('HTTP 429')) : eth.ask(s, b, g) };
    same(await ethOf(eth, slowly).holdings(A), [1]); same(n, 5);
    n = -1000; eth.servers.forEach((s) => eth.mood.set(s, 'busy')); await ends(Away, () => ethOf(eth, slowly).holdings(A), 'not for ever'); same(n, -992);
});

await test('ethereum: the whales of a wallet, none, a few and a lot, and nobody leaves one out', async () => {
    const eth = pretendEthereum(), many = Array.from({ length: 280 }, (_, i) => 3000 + i);
    eth.owner.set(0, A); eth.owner.set(17, A); many.forEach((n) => eth.owner.set(n, B));
    same([await ethOf(eth).holdings(A), await ethOf(eth).holdings(B), await ethOf(eth).holdings(C2)], [[0, 17], many, []]); yes(eth.asked.length <= 4, 'few questions: ' + eth.asked.length);
    for (let one = 0; one < 4; one++) { const e = pretendEthereum(); many.forEach((n) => e.owner.set(n, B)); e.mood.set(e.servers[one], 'holes'); same((await ethOf(e).holdings(B)).length, 280); }
});

await test('ethereum: who has staked, with one question for all who come at the same time', async () => {
    const eth = pretendEthereum(); for (let n = 0; n < 900; n += 2) eth.stake(n, n + 1, n % 3 ? A : B); for (let n = 1000; n < 1100; n++) eth.guard(n, C2);
    let time = 0; const e = ethOf(eth, { now: () => time }), all = await Promise.all([e.stakedBy(A), e.stakedBy(B), e.stakedBy(C2), e.stakedBy(D2)]);
    same(all.map((x) => x.length), [600, 300, 100, 0]); const asked = eth.asked.length; yes(asked <= 9, asked + ' questions'); yes(eth.asked.every((x) => x.calls <= 400), 'no question is too big');
    time = 600000; await e.stakedBy(A); same(eth.asked.length, asked); time++; await e.stakedBy(A); same(eth.asked.length, 2 * asked, 'again after ten minutes');
    time += 600001; eth.servers.forEach((s) => eth.mood.set(s, 'down')); await ends(Away, () => e.stakedBy(A), 'nobody there'); eth.servers.forEach((s) => eth.mood.delete(s)); same((await e.stakedBy(C2)).length, 100, 'a failure is not kept');
});

/* both together */
function proofOf() {
    const x = openseaOf(), eth = pretendEthereum(), indexer = createIndexer({ login: () => LOGIN, ask: x.p.indexer.ask, now: () => NOW, patience: 60 });
    return { ...x, eth, proof: createProof({ opensea: x.opensea, indexer, ethereum: ethOf(eth) }) };
}

await test('code: easy to read, never the same, and found in the bio however it was typed', async () => {
    const { W, proof } = proofOf(), codes = Array.from({ length: 400 }, () => proof.code());
    for (const code of codes) yes(/^WhaleWorld-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/.test(code), code);
    same(new Set(codes).size, 400);
    same(new Set(codes.join('').replace(/WhaleWorld-/g, '').replace(/-/g, '')).size, 31, 'every letter comes up');
    const code = 'WhaleWorld-7K2M-9QXP', is = async (bio: string, c = code) => { W(A, { bio }); return await proof.shows(A, c); };
    for (const bio of [code, 'Just a whale. ' + code, code + '!', 'whaleworld-7k2m-9qxp', 'Whale World 7K2M 9QXP', 'WhaleWorld–7K2M–9QXP', 'my\nbio\nWhaleWorld-7K2M-\n9QXP 🐋', 'WhaleWorld-2222-2222 WhaleWorld-7K2M-9QXP']) same(await is(bio), 'yes', bio);
    for (const bio of ['', 'Just a whale.', 'WhaleWorld-7K2M', '7K2M-9QXP', 'WhaleWorld-7K2M-9QXQ', 'WhaleWorld-7K2M-x-9QXP', 'WhaleWorld-9QXP-7K2M']) same(await is(bio), 'no', bio);
    W(B, { bio: null }); W(C, { of: A, secret: true });
    same([await proof.shows(B, code), await proof.shows(C, code)], ['nobody', 'other']);
});

await test('proof: when the indexer is behind or away, Ethereum decides, and nobody has a whale that isn’t theirs', async () => {
    const { W, p, eth, proof } = proofOf(), none = () => Promise.resolve([] as number[]);
    W(A, { whales: [1, 2, 3, 10, 20] }); eth.owner.set(1, A); eth.owner.set(2, B); eth.guard(3, A); eth.stake(10, 20, A); eth.owner.set(7976, A);
    same(await proof.whalesOf(A), { whales: [1, 2, 3, 10, 20], staked: [2, 10] }, 'up to date: the indexer alone, as before'); same(eth.asked.length, 0);
    p.indexer.hours = 41; const now_ = proofOf(); now_.W(A, { whales: [1, 2, 3, 10, 20] }); now_.p.indexer.hours = 41; for (const k of ['owner', 'orca', 'pair'] as const) (now_.eth as Any)[k] = eth[k];
    const right = { whales: [1, 3, 10, 20, 7976], staked: [3, 10, 20] };
    await logged(async () => {
        same(await now_.proof.whalesOf(A), right, 'a new one is there, a sold one is gone'); same(await now_.proof.atOnce(A), right, 'and with the code');
        same(await now_.proof.whalesOf(B), { whales: [2], staked: [] }, 'the new owner has it');
        now_.p.indexer.mood = 'down'; same(await now_.proof.whalesOf(A), right, 'away: Ethereum alone knows the staked ones too');
        same(await now_.proof.whalesOf(B, undefined, () => Promise.resolve([1, 3, 10, 9999])), { whales: [2], staked: [] }, 'what the wallet once had proves nothing');
        same(await now_.proof.whalesOf(OG, undefined, none), { whales: [], staked: [] });
        now_.eth.servers.forEach((s) => now_.eth.mood.set(s, 'down')); const log = await logged(async () => same(await now_.proof.whalesOf(A), null, 'nobody can tell')); yes(/Ethereum/.test(log) && !log.includes(A), log);
        now_.p.indexer.mood = 'good'; same([await now_.proof.whalesOf(A), await now_.proof.atOnce(A)], [null, null], 'an old list alone is not enough');
    });
});

await test('proof: before the switch is turned on, it says what does not work yet', async () => {
    const may = () => Promise.resolve(true), OLD = { user: 'x', password: 'y' };
    const says = async (key: string | undefined, login: Any, change: (p: ReturnType<typeof pretendWallets>) => void = () => { /* nothing */ }, m = may) => {
        const p = pretendWallets(() => NOW);
        change(p);
        const proof = createProof({ opensea: createOpenSea({ key: () => key, ask: p.opensea.ask, now: () => NOW, patience: 60 }), indexer: createIndexer({ login: () => login, ask: p.indexer.ask, now: () => NOW, patience: 60 }), ethereum: ethOf(pretendEthereum(), { servers: [] }) });
        let list: string[] = [];
        const log = await logged(async () => { list = await proof.problems(m); });
        yes(!log.includes('pretend') && !/0x[0-9a-f]{40}/.test(log + list), log);
        return list.join(' | ');
    };
    same(await says(KEY, LOGIN), '');
    for (const [text, parts] of [[await says(undefined, LOGIN), ['OPENSEA_API_KEY']], [await says('an-old-key-of-ours', LOGIN), ['OPENSEA_API_KEY']], [await says(KEY, {}), ['WORLD_INDEXER_USER', 'WORLD_INDEXER_PASSWORD']], [await says(KEY, OLD), ['WORLD_INDEXER_USER']], [await says(undefined, {}), ['OPENSEA_API_KEY', 'WORLD_INDEXER_USER']],
        [await says(KEY, LOGIN, (p) => { p.opensea.mood = 'down'; }), ['OpenSea doesn’t answer']], [await says(KEY, LOGIN, (p) => { p.indexer.mood = 'down'; }), ['indexer doesn’t answer']]] as [string, string[]][]) for (const part of parts) yes(text.includes(part), part + ' is not in: ' + text);
});

/* ---------- names ---------- */

const LIST = Names.START;                                    /* the reserved names it begins with */
const whyOf = (name: Any) => { const r = Names.check(name, LIST); return 'why' in r ? r.why : 'ok ' + r.name; };

await test('names: 2 to 16 characters, tidy, and a fair choice of alphabets', () => {
    for (const good of ['Deez', 'de', 'Whale King 2804', 'Captain_Splash', 'J.R. Whale', 'Zoë', 'Đặng', 'Śledź', 'Кит', 'Φάλαινα', '鯨', 'くじら', 'クジラ', '고래', 'วาฬ', 'حوت', 'לווייתן', 'Whale 鯨', 'A1', 'İpek', 'Größe']) {
        if ([...good].length < 2) { same(whyOf(good), 'short', good); continue; }
        same(whyOf(good), 'ok ' + good.normalize('NFKC'), good);
    }
    same(whyOf('  Deez   Whale  '), 'ok Deez Whale');
    same(whyOf('\uff24\uff45\uff45\uff5a'), 'ok Deez', 'wide letters become plain ones');
    same([whyOf(''), whyOf('D'), whyOf(null), whyOf(5), whyOf({}), whyOf('   ')], ['short', 'short', 'short', 'short', 'short', 'short']);
    same([whyOf('a'.repeat(16)), whyOf('a'.repeat(17)), whyOf('b c '.repeat(5000))], ['ok ' + 'a'.repeat(16), 'long', 'long']);
});

await test('names: no tricks with signs, blanks, marks or mixed alphabets', () => {
    for (const bad of ['Deez!', '<b>hi</b>', 'a&b', '#5915', 'De\u200bez', 'De\u202eez', 'De\u00adez', 'Deez\u3164', '\u3164\u3164', '\u2800\u2800', 'Dee\u0301\u0302\u0303z', 'd\u0336e\u0336e\u0336z', '\u1d05\u1d07\u1d07\u1d22', 'ch\ua730mp', 'De\nez', '\u{1F40B}\u{1F40B}', 'a/b', '\ua4da\ua4e7\ua4ee\ua4df\ua4d1']) same(whyOf(bad), 'signs', JSON.stringify(bad));
    for (const bad of ['Dе' + 'ez', 'Кит Deez', 'αlpha', 'Кит Φάλ', 'حوت Deez']) same(whyOf(bad), 'mixed', bad);
    for (const bad of ['5915', '12', '__', '. .', '7 7']) same(whyOf(bad), 'letter', bad);
});

await test('names: the same word filter as Whallion, in English and Filipino', () => {
    const rude = ['fuck', 'Sh1t', 'F.U.C.K', 'fuuuck', 'ni99a', 'BigDick', 'big dick', 'Putangina', 'g4go', 'ulol', 'Tarantado', 'pakyu', 'bobo', 'a_s_s', 'p0rn king'];
    const fine = ['Dickens', 'Hancock', 'Moby Dick', 'Class', 'Scunthorpe', 'Assassin', 'Whale 455', 'Grape', 'Tilt', 'Bass', 'Pukey Whale'];
    rude.forEach((n) => { same(whyOf(n), 'rude', n); yes(whallion(n).error, n + ' is rude for Whallion too'); });
    fine.forEach((n) => { yes((whallion(n).error === 'Pick a friendlier name.') === (whyOf(n) === 'rude'), n + ': as in Whallion, but it is ' + whyOf(n)); });
    same(whyOf('ΝΑΖΙ'), 'rude', 'nor in letters that only look like ours');
    same(whyOf('Whallion'), 'ok Whallion', 'only our own list is reserved here');
});

await test('names: a rude word can not hide behind the length, or behind l and i', () => {
    for (const bad of ['Đick ææææææ', 'Đildo King æææ', 'ææææææ fuck æææ', 'ßßßßßß dick ßß', 'Shlt', 'Bltch', 'Nlgger', 'Dlck', 'big dlck', 'SIut', 'AsshoIe', 'BIowjob']) same(whyOf(bad), 'rude', bad);
    for (const good of ['Æææææææææææææææ', 'Little Bill', 'Lola', 'Bella', 'Phil', 'Turtle', 'Bottle', 'Lilly Pilly', 'Clip Clop', 'Atlas', 'Tilt', 'Title', 'Coldplay', 'Paul', 'Kill Bill', 'KISS', 'Lolo', 'Isla', 'Filipino', 'Luntian']) same(whyOf(good), 'ok ' + good, good);
});

await test('names: signs that only look like a letter are no letters', () => {
    for (const bad of ['SS\u3007W', 'M\u3007D', '\u3007fficial', 'Adm\u4e28n', 'Adm\u3021n', 'Champ\u4e36', 'Admin\u30fcSSoW', 'Team\u30fc', 'Tita T\u4e28de', '\u3007\u3007\u3007', '854\u4e28', '\u4e36\u4e36', '\u30fc\u30fc', 'Deez \u{20000}', '\u{201a2}\u{201a2}',
        '\u0421\u041d\u0410\u041c\u048e', '\u0421\u041d\u0410\u04cd\u0420', '\u04aa\u041d\u0410\u041c\u0420', '\u04ac\u0415\u0410\u041c', '\u0405\u0405\u043e\u0461',
        '\u0650 \u0650', '\u0652.\u0652', '. \u0650', '\u0e3a \u0e3a', '9\u0650',
        '\u1e9feez', 'Di\u1e9ck', '\u1e9d\u1e9d', '\u038b\u038d', 'Α\u03a2Ω', '\u1f16\u1f1e', '\u1f7e\u1fb5', '\u1fd4\u1fdc']) same(whyOf(bad), 'signs', JSON.stringify(bad));
    for (const good of ['ラーメン', 'スーパー', 'らーめん', '鯨一', 'Қайрат', 'Ґанок', 'Ўзбек', 'Јован', 'ปลาวาฬ', 'مُحَمد', 'सागर']) same(whyOf(good), 'ok ' + good.normalize('NFKC'), good);
});

await test('names: as people really write them, in other alphabets and in capitals', () => {
    for (const good of ['佐々木', '奈々', 'Җәмилә', 'พี่หมี', 'ศักดิ์', 'กุ้ง', 'हिंदी', 'सिंह', 'लड़का', 'ज़िंदगी', 'फ़ैज़', 'مُحَمَّد', 'ANAIS', 'Miss ANAIS', 'ANNALISA', 'ANNALISE', 'ADRIANUS', 'FLORIANUS', 'UNISEX', 'Henry VIII']) same(whyOf(good), 'ok ' + good.normalize('NFKC'), good);
    for (const water of ['น้ำ', 'น\u0e4d\u0e49\u0e32']) same(whyOf(water), 'ok น้ำ', 'however it was typed');
    for (const bad of ['\u3005\u3005', '\u3005木', 'Tita\u3005', '佐\u3005\u3005', 'พ\u0e35\u0e48\u0e48', 'พ\u0e48\u0e35', 'พ\u0e34\u0e35', 'ह\u0902\u0902', 'ह\u0902\u093f', 'ह\u093f\u0940', 'م\u064e\u064e', 'م\u064e\u0650\u062d']) same(whyOf(bad), 'signs', JSON.stringify(bad));
    for (const bad of ['AnaI', 'A-n-a-I', 'AnaI Whale', 'ANAL']) same(whyOf(bad), 'rude', bad);
});

await test('names: a staff word is found in every way of writing two words as one', () => {
    for (const bad of ['αδμιν', 'Αδμίν', 'ΜΟΔ', 'Admins', 'Mods', 'The Mods', 'Mike Admins', 'Moood', 'AcImin', 'ac1min', 'MocIerator', 'Moc1erator', 'M.o.d Mike', 'Mike m_o_d', 'Ad-min Mike', 'Offi cial Mike', 'Админ', 'АДМИН', 'Админ Майк', 'Модератор', 'МОД', 'Стафф', 'Чамп']) same(whyOf(bad), 'reserved', bad);
    for (const good of ['Mood', 'Big Mood', 'The Mood', 'Moods', 'Moody', 'Modes', 'Νίκος', 'Mo Deez', 'Ada Min', 'M.O. Drew', 'Мода', 'Модест', 'Комод', 'Адам', 'Тимур']) same(whyOf(good), 'ok ' + good, good);
    for (const bad of ['MODmike', 'ADMINmike', 'STAFFdeez', 'OFFICIALwhale', 'ADMINMike', 'Admin7Mike', 'Mod1Deez', 'Staff24Deez', 'Staff24deez', 'xXAdminXx', 'Mod鯨', '鯨Admin', 'aclmin', 'Moclerator', 'Mod Aclmin']) same(whyOf(bad), 'reserved', bad);
    for (const good of ['Modern', 'Mod3rn', 'MODERN', 'Modesto', 'Moddy', 'McDonald', 'DeLorean', 'Komodo', 'Staffan', 'Clock', 'Docker', 'Teammate', 'Champion', 'Commodore', 'Nomad 24', 'XXL Whale', 'DJ Whale', 'KingWhale2804', 'WHALEking']) same(whyOf(good), 'ok ' + good, good);
});

await test('names: who pretends to be staff or the team is stopped', () => {
    const no = ['admin', 'ADMIN', 'Adm1n', '4dmin', 'a d m i n', 'A.d.m.i.n', 'admin2', '_admin_', 'Admin Deez', 'DeezAdmin', 'Deez the Mod', 'mod', 'M0D', 'Mod Mike', 'ModMike', 'moderator', 'Official', '0ff1c1al', 'Officia1', 'offlcial', 'Official Whale', 'Staff', 'st4ff', 'Staaaff',
        'SSoW', 'ssow', '5S0W', 'S.S.o.W', 'SSoVV', 'SSoW Team', 'ssowteam', 'Team', 'Support', 'SSoW Support', 'Champ', 'Ch4mp', 'CHAMP', 'Chaamp', 'Champ1', 'Champ 01', 'Champ_', 'The Champ', 'The Real Champ', 'therealchamp', 'realchamp', 'Sir Champ', 'sirchamp', 'S1rChamp', 'ChampOfficial', 'Doc', 'D0C', 'Mr Doc', 'Dooc', 'СНАМР', 'ΤΕΑΜ', 'adrnin', 'Whale World', 'deeznutsron', 'Owner', '0wner', 'The Owner', 'SSoW Owner', 'Founder', 'F0under', 'Dev', 'D3v', 'The Dev', 'SSoW Dev'];
    no.forEach((n) => same(whyOf(n), 'reserved', n));
    const r = Names.check('Ch4mp', LIST);
    yes('why' in r && r.says.includes('“Champ”') && r.says.includes('SSoW team'), 'and it says why: ' + JSON.stringify(r));
});

await test('names: and everybody else can pick what they want', () => {
    for (const n of ['Champion', 'Champs Elysees', 'Champ Whale', 'Doctor', 'Doc Martin', 'Modern', 'Modest Mouse', 'Teamo', 'Supporter', 'Docile', 'Steam', 'Amod', 'SSoW Mike', 'Officer', 'Staffy', 'Realist', 'Sir Deez', 'The Real Deez', 'Mike', 'Commodore', 'Badminton', 'Madmin', 'Devon', 'Devin', 'Whale Owner', 'Boat Owner', 'Foundry', 'Devil Fish']) same(whyOf(n), 'ok ' + n, n);
});

await test('names: the owner can edit the list', () => {
    const list = [{ name: 'Santa', inside: false }, { name: 'Boss', inside: true }];
    const now = (n: string) => { const r = Names.check(n, list); return 'why' in r ? r.why : 'ok'; };
    same(['Champ', 'admin', 'Santa', '5anta', 'Santa Claus', 'Boss', 'Big Boss', 'Bossy'].map(now), ['ok', 'ok', 'reserved', 'reserved', 'ok', 'reserved', 'reserved', 'ok']);
});

await test('names: which names count as the same', () => {
    const like = (a: string, b: string) => { const x = Names.keys(a), y = Names.keys(b); return x.read === y.read || x.look === y.look; };
    for (const [a, b] of [['Deez', 'deez'], ['Deez', 'DEEZ'], ['Deez', 'D33z'], ['Deez', 'Dééz'], ['Deez', 'De_ez'], ['Deez', 'De ez'], ['Deez', '.Deez.'], ['Ian', 'lan'], ['Ian', '1an'], ['Brian', 'Br1an'], ['Bill', 'BiII'], ['Bill', 'Bi11'], ['Bob', 'B0b'], ['СОВА', 'COBA'], ['Łukasz', 'Lukasz'],
        ['Mermaid', 'Merrnaid'], ['Sammy', 'Sarnmy'], ['Wave Rider', 'VVave Rider'], ['Wave', 'vvave'], ['Wave', 'VvAVE'], ['Wave', 'vVave'], ['Deez', 'cleez'], ['Bude', 'Bucle'],
        ['Иван', 'иван'], ['ПЕТЯ', 'петя'], ['Борис', 'БОРИС'], ['ΝΙΚΟΣ', 'νικος'], ['ΜΑΡΙΑ', 'μαρια'], ['GROẞ', 'groß'], ['Groß', 'GROSS'], ['İpek', 'ipek'],
        ['علی', 'على'], ['แมว', 'เเมว'], ['カニ', '力二'], ['へのへの', 'ヘのヘの'], ['आम', 'अाम'], ['Қайрат', 'Кайрат'], ['Җан', 'Жан'], ['佐々木', '佐佐木'], ['محمد', 'مُحَمَّد'], ['हिंदी', 'हिँदी'], ['फैज', 'फ़ैज़']]) yes(like(a, b), a + ' and ' + b);
    for (const [a, b] of [['Deez', 'Dez'], ['Deez', 'Deezy'], ['Deez', 'Deez 2'], ['Lia', 'Ila'], ['Mail', 'Mali'], ['Ali', 'All'], ['Ian', 'Lan'], ['くじら', 'クジラ'], ['鯨', '鮫'], ['Кит', 'Кот'], ['حوت', 'حب'], ['Clan', 'Dan'], ['Kai', 'Kal'], ['Cloud', 'Doud'], ['พี', 'พี่'], ['नाना', 'नानी'], ['CLAN', 'Dan']]) yes(!like(a, b), a + ' and ' + b + ' are different');
});

const TRIES = ['Deez', 'deez', 'Champ', 'Ch4mp', 'admin', 'administrator', 'Mod Mike', 'SSoW', 'fuck', 'Fuck Whale', 'D', '', 'The Greatest Whale Of All', 'Supercalifragilistic', 'Deez!!', 'Ch@d', '\u{1F40B}', 'Dе' + 'ez', '5915', 'Кит', '鯨の歌', 'Sixteen letters!', 'Captain Splashes', 'The Real Champ', '\u3164\u3164', 'x'.repeat(4000), '!'.repeat(4000), 'a b '.repeat(1500), 'Deez Whale '.repeat(700), null];
for (const part of [0, 1, 2, 3]) await test('names: every idea is allowed, part ' + (part + 1), () => {
    for (const raw of TRIES.filter((_, i) => i % 4 === part) as string[]) for (let run = 0; run < 25; run++) {
        const list = Names.ideas(raw, LIST);
        yes(list.length >= 6, raw + ': enough to choose from, ' + list.length);
        for (const one of list) {
            const r = Names.check(one, LIST);
            yes(!('why' in r) && r.name === one, raw + ': "' + one + '" is not allowed itself');
            const mine = Names.keys(one), theirs = Names.keys(raw ?? '');
            yes(mine.read !== theirs.read && mine.look !== theirs.look, raw + ': "' + one + '" is the same name again');
        }
        same(new Set(list.map((x) => Names.keys(x).read)).size, list.length, raw + ': no idea twice');
    }
});

await test('names: none keeps the server busy for long', () => {
    Names.ideas('warm up', LIST);
    for (const raw of [...TRIES, '\ufdfa'.repeat(100), 'a.b c_d e-f g.h.', 'M.o.d A.d.m.i.n S', 'aB'.repeat(50), 'a b '.repeat(25), 'A.d.m.i.n '.repeat(10)]) {
        /* the best of three: what is slow is slow every time, but this computer may be busy with something else */
        let took = Infinity;
        for (let i = 0; i < 3; i++) { const from = performance.now(); Names.ideas(raw, LIST); took = Math.min(took, performance.now() - from); }
        yes(took < 120, '"' + (raw ?? '').slice(0, 20) + '" takes ' + Math.round(took) + ' ms');
    }
});

await test('names: every reason is friendly, and the first ideas are close', () => {
    for (const [raw, part] of [['Deez', 'deez'], ['Champ', 'champ'], ['Mod Mike', 'm'], ['Deez!!', 'deez'], ['Ch@d', 'chad'], ['Fuck Whale', 'whale'], ['Кит', 'Кит'], ['The Greatest Whale Of All', 'whale'], ['Captain Splashes', 'splashes']]) { const three = Names.ideas(raw, LIST).slice(0, raw.length > 20 ? 1 : 3); yes(three.every((x) => x.toLowerCase().includes(part.toLowerCase())), raw + ': the first ones are close: ' + three); }
    yes(Names.ideas('deez', LIST).slice(0, 3).every((x) => x === x.toLowerCase()), 'who writes small gets small ideas');
    for (const why of Names.WHYS) yes(/^[A-Z“].{8,120}[.]$/.test(Names.says(why, { name: 'Deez', other: 'Deezy', left: 3 * 86400000 })), why + ': ' + Names.says(why, { name: 'Deez', other: 'Deezy', left: 3 * 86400000 }));
});

await test('names: how long it still takes, in words', () => {
    const M = 60000, H = 60 * M, D_ = 24 * H;
    same([7 * D_, 3 * D_, 2 * D_ + H, 2 * D_, 47 * H, 24 * H + 1, 24 * H, 5 * H, H + 1, H, 30 * M, M, 1, 0].map(Names.wait),
        ['7 days', '3 days', '3 days', '2 days', '2 days', '2 days', '1 day', '5 hours', '2 hours', '1 hour', '30 minutes', '1 minute', '1 minute', '1 minute']);
});

/* ---------- the server, with a real database in memory ---------- */

const { pg, client } = await makeLocalDb();
const SITE = 'https://ssow-fan-site.vercel.app', PAGES = 'https://phillipppppp.github.io', PASSWORD = 'a long test password', SERVER_KEY = 'only the server knows this one';
const S = 1000, M = 60 * S, H = 60 * M, DAY = 24 * H, START = Date.UTC(2026, 11, 30, 4);
let clock = START, d = pretendDiscord(), w = pretendWallets(), ids = 0, password: string | undefined = PASSWORD, app: Any = APP, key: string | undefined = KEY;
let a: Person, b: Person, c: Person;                         /* three holders */
let waiting: Promise<unknown>[] = [], handle: (req: Request) => Promise<Response>;
const replies: { action: string; text: string }[] = [];

function person(username: string, roles: string[] | null = [APP.role], more: Any = {}): Person {
    const p = { id: String(700000000000000000n + BigInt(++ids)), username, global_name: null, nick: null, roles, ...more };
    d.people.set(p.id, p);
    return p;
}
let eth = pretendEthereum();
/* a new day: empty tables, a new pretend Discord, a new server. Ethereum is away, but in the tests that are about it */
async function fresh() {
    eth = pretendEthereum(); eth.servers.forEach((s) => eth.mood.set(s, 'down'));
    await pg.exec('truncate ww_reports, ww_seats, ww_visits, ww_players, ww_counts, ww_state, ww_old_names, ww_wallets, ww_codes');
    await pg.exec('delete from ww_reserved');
    for (const r of LIST) await pg.query('insert into ww_reserved (name, inside) values ($1, $2)', [r.name, r.inside]);
    clock = START;
    d = pretendDiscord(() => clock);
    w = pretendWallets(() => clock);
    ids = 0;
    [a, b, c] = ['anna.sea', 'benthos', 'coralie'].map((n) => person(n));
    password = PASSWORD;
    app = APP;
    key = KEY;
    freshRoom();
    restart();
}
function restart(now = () => clock) {
    waiting = [];
    handle = createHandler(client, {
        now, discord: createDiscord({ settings: () => app, ask: (url, init) => d.ask(url, init), now, patience: 60 }), later: (p: Promise<unknown>) => { waiting.push(p); },
        proof: createProof({ opensea: createOpenSea({ key: () => key, ask: (url, init) => w.opensea.ask(url, init), now, patience: 60 }), indexer: createIndexer({ login: () => LOGIN, ask: (url, init) => w.indexer.ask(url, init), now, patience: 60 }), ethereum: createEthereum({ ask: eth.ask, servers: eth.servers, patience: 60, pause: 5, now }) }),
        password: () => password, serverKey: () => SERVER_KEY,
        room: { secret: () => room.secret, url: () => room.url, ask: (url, init) => room.ask(String(url), init) }
    });
}
/* the room at Cloudflare, a pretend one: it keeps the orders it gets */
const ROOM = 'https://whale-town.example.workers.dev', ROOM_SECRET = 'only for the tests of the gate, and nowhere else';
let room: { secret?: string; url?: string; orders: Any[]; ask: (url: string, init?: RequestInit) => Promise<Response> };
function freshRoom() {
    room = { secret: ROOM_SECRET, url: ROOM, orders: [], ask: async (url, init) => { room.orders.push({ url, ...await unseal(ROOM_SECRET, 'switch', init!.body as string) as Any }); return new Response(null, { status: 200 }); } };
}
async function call(action: string, body: Any = {}, o: { origin?: string | null; ip?: string | null; cf?: string } = {}): Promise<Any> {
    const headers: Record<string, string> = { 'content-type': 'text/plain', ...(o.ip === null ? {} : { 'x-forwarded-for': (o.ip ?? '203.0.113.7') + ', 10.0.0.1' }) };
    if (o.origin !== null) headers.origin = o.origin ?? SITE;
    if (o.cf) headers['cf-connecting-ip'] = o.cf;
    const res = await handle(new Request('https://x.test/functions/v1/whale-world', { method: 'POST', headers, body: JSON.stringify({ action, ...body }) }));
    const text = await res.text();
    replies.push({ action, text });
    for (const token of d.tokens.keys()) if (text.includes(token)) throw new Error('a token of Discord went out with ' + action);
    await Promise.allSettled(waiting.splice(0));                /* what goes on in the background is done before the next step */
    return { status: res.status, ...JSON.parse(text) };
}
type Where = { origin?: string | null; ip?: string };
/* to Discord and back, as the page does it */
async function logIn(p: Person, o: Where = {}): Promise<Any> {
    const l = await call('login', {}, o), back = new URL(d.agree(l.address, p.id)).searchParams;
    if (back.get('state') !== l.state) throw new Error('another state');
    return await call('sign_in', { code: back.get('code'), proof: l.proof }, o);
}
/* somebody who has been here before and has a name; with { isNew: true } the first visit */
async function signIn(p: Person, o: Where & { isNew?: boolean } = {}): Promise<string> {
    const r = await logIn(p, o), T = 'T' + p.id.slice(-8);
    if (!r.key) throw new Error('did not get in: ' + JSON.stringify(r));
    if (!o.isNew) await pg.query('update ww_players set name = $2, name_read = $3, name_look = $3, first_at = $4, changed_at = $4 where discord = $1 and first_at is null', [p.id, T, T.toLowerCase(), new Date(clock - 90 * DAY).toISOString()]);
    return r.key;
}
type Inside = { key: string; ticket?: string };
async function into(p: Person, key?: string, whale = 1): Promise<Inside & { you: Any; own: Any }> {
    const k = key ?? await signIn(p), r = await call('enter', { key: k, whale });
    if (!r.ticket) throw new Error('did not come in: ' + JSON.stringify(r));
    return { key: k, ticket: r.ticket, you: r.you, own: r.own };
}
/* the first visit: logged in, but no name yet and so no place in town */
const guest = async (p: Person): Promise<Inside> => ({ key: await signIn(p, { isNew: true }) });
const beat = (x: Inside) => call('beat', { key: x.key, ticket: x.ticket });
const name = (x: Inside, n: Any) => call('name', { key: x.key, name: n });
const rows = async (sql: string, args: Any[] = []) => (await pg.query(sql, args)).rows as Any[];
const count = async (table: string) => (await rows('select count(*)::int as n from ' + table))[0].n;
/* questions about roles that Discord has heard since the last look */
/* what only you get to know: nothing yet, or these */
const mine = (more: Any = {}) => ({ whale: null, verified: false, unseen: false, as: 'anna.sea', check: false, wallets: [], code: null, ...more });
const roleAsked = () => { const n = d.asked.filter((q) => q.path.endsWith('/member')).length; d.asked.length = 0; return n; };
const ELSEWHERE = { ip: '198.51.100.9' };

await test('database: no browser can read, write or call anything of it', async () => {
    const tables = await rows("select c.relname, c.relrowsecurity as rls, has_table_privilege('anon', c.oid, 'select, insert, update, delete') or has_table_privilege('authenticated', c.oid, 'select, insert, update, delete') as open, has_table_privilege('service_role', c.oid, 'select, insert, update, delete') as ours from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and c.relname like 'ww\\_%'");
    same(tables.map((t) => t.relname).sort(), ['ww_codes', 'ww_counts', 'ww_old_names', 'ww_players', 'ww_reports', 'ww_reserved', 'ww_seats', 'ww_state', 'ww_visits', 'ww_wallets']);
    tables.forEach((x) => same([x.rls, x.open, x.ours], [true, false, true], x.relname));
    const functions = await rows("select p.proname, p.prosecdef as definer, p.proconfig::text as config, has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute') as open, has_function_privilege('service_role', p.oid, 'execute') as ours from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'ww\\_%'");
    yes(functions.length > 25, 'all functions: ' + functions.length);
    functions.forEach((x) => same([x.definer, x.config.includes('search_path=public'), x.open, x.ours], [true, true, false, true], x.proname));
    const counters = await rows("select c.relname, has_sequence_privilege('anon', c.oid, 'usage, select, update') or has_sequence_privilege('authenticated', c.oid, 'usage, select, update') as open from pg_class c where c.relkind = 'S' and c.relname like 'ww\\_%'");
    same([counters.length > 0, counters.some((x) => x.open)], [true, false]);
    const links = await rows("select conname from pg_constraint where contype = 'f' and (conrelid::regclass::text like 'ww\\_%') <> (confrelid::regclass::text like 'ww\\_%')");
    same(links, [], 'no link to a table of another game');
});

await test('database: the reserved names it begins with are the ones in names.ts', async () => {
    const again = await makeLocalDb();
    same((await again.pg.query('select name, inside from ww_reserved order by lower(name)')).rows, [...LIST].sort((x, y) => x.name.toLowerCase() < y.name.toLowerCase() ? -1 : 1));
    /* from then on the list is the owner's: what is taken off doesn't come back when this file runs once more */
    await again.pg.exec("delete from ww_reserved where name = 'Doc'; update ww_reserved set inside = true where name = 'Team'");
    await again.pg.exec(await Deno.readTextFile(new URL('../supabase/migrations/20261226000000_whale_world.sql', import.meta.url)));
    same((await again.pg.query("select name, inside from ww_reserved where name in ('Doc', 'Team', 'Admin') order by name")).rows, [{ name: 'Admin', inside: true }, { name: 'Team', inside: true }]);
    await again.pg.close();
});

/* ---------- the way in ---------- */

await test('gate: log in with Discord, say your whale, pick a name, go in, stay', async () => {
    await fresh();
    const l = await call('login'), to = new URL(l.address);
    same([l.status, to.origin + to.pathname, to.searchParams.get('redirect_uri'), to.searchParams.get('state')], [200, 'https://discord.com/oauth2/authorize', SITE + '/world/', l.state]);
    same(to.searchParams.get('code_challenge'), await challenge(l.proof));
    yes(l.state !== l.proof && !l.address.includes(l.proof), 'the proof stays here');
    clock += 20 * S;
    const r = await call('sign_in', { code: new URL(d.agree(l.address, a.id)).searchParams.get('code'), proof: l.proof });
    same([r.status, /^[0-9a-f]{64}$/.test(r.key), r.until, r.you, r.own], [200, true, clock + 7 * DAY, { name: null, hidden: false, badge: false, next: null, fix: null }, mine()]);
    same((await call('enter', { key: r.key })).why, 'whale_first');
    const no = await call('enter', { key: r.key, whale: 5915 });
    same([no.status, no.why, no.ticket], [409, 'name_first', undefined], 'nobody walks around without a name');
    same([no.you.name, no.own], [null, mine({ whale: 5915 })], 'but the page gets to know which whale it is');
    same((await name(r, 'Deez')).status, 200);
    const e = await call('enter', { key: r.key });
    same([e.status, /^[0-9a-f]{64}$/.test(e.ticket), e.you, e.own, e.now], [200, true, { name: 'Deez', hidden: false, badge: false, next: null, fix: clock + H }, mine({ whale: 5915 }), clock], 'the number is known by now');
    clock += 5 * M;
    same((await beat({ key: r.key, ticket: e.ticket })).status, 200);
});

await test('gate: Discord brings you back to the address where you began', async () => {
    await fresh();
    same(new URL((await call('login', {}, { origin: PAGES })).address).searchParams.get('redirect_uri'), 'https://phillipppppp.github.io/ssow-fan-site/world/');
    same((await logIn(a, { origin: PAGES })).status, 200);
});

await test('addresses: the login and the room let in exactly the same ones, each leads back to its own town, and nothing that only looks like one', async () => {
    const source = Deno.readTextFileSync(new URL('../supabase/functions/whale-world/handler.ts', import.meta.url)), list = /const HOMES[^{]*\{([^}]*)\}/.exec(source)![1];
    const homes = [...list.matchAll(/'([^']+)': '([^']+)'/g)].map((m) => [m[1], m[2]]), room = /"HOMES": "([^"]*)"/.exec(Deno.readTextFileSync(new URL('../cloudflare/whale-town/wrangler.jsonc', import.meta.url)))![1].split(' ');
    same(homes, [['https://whaleverse.xyz', 'https://whaleverse.xyz/world/'], [SITE, URI], [PAGES, 'https://phillipppppp.github.io/ssow-fan-site/world/']]);
    same(room, homes.map((h) => h[0]), 'the room has the same list');
    for (const [origin, back] of homes) {
        await fresh();
        const l = await call('login', {}, { origin });
        same([l.status, new URL(l.address).searchParams.get('redirect_uri')], [200, back]);
        same((await logIn(a, { origin })).status, 200, origin);
    }
    for (const origin of ['http://whaleverse.xyz', 'https://www.whaleverse.xyz', 'https://x.whaleverse.xyz', 'https://whaleverse.xyz.evil.test', 'https://whaleverse.xyz:8443', 'https://WHALEVERSE.xyz', 'https://whaleverse.xyz/', 'https://evil-whaleverse.xyz', 'https://whaleverse.xyzz', 'whaleverse.xyz', '*', '__proto__', 'constructor']) same((await call('login', {}, { origin })).status, 403, origin);
});

await test('gate: a login works once, not for long, and only where it began', async () => {
    await fresh();
    const go = async (change: (x: { code: string; proof: string }) => Any, o: Where = {}, later = 0) => {
        const l = await call('login'), code = new URL(d.agree(l.address, a.id)).searchParams.get('code')!;
        clock += later;
        const r = await call('sign_in', change({ code, proof: l.proof }), o);
        return r.why ?? (r.key ? 'in' : 'odd');
    };
    let used: Any;
    same(await go((x) => (used = x)), 'in');
    same((await call('sign_in', used)).why, 'old_login', 'a second time');
    same(await go((x) => x, {}, 11 * M), 'old_login', 'too late');
    same(await go((x) => x, { origin: PAGES }), 'old_login', 'on the other address');
    same(await go((x) => ({ ...x, proof: 'ab'.repeat(32) })), 'old_login', 'a code from somebody else’s browser');
    same(await go((x) => ({ ...x, code: 'x'.repeat(30) })), 'old_login', 'a made-up code');
    d.asked.length = 0;
    for (const code of [undefined, null, 5, '', "' or 1=1 --", 'x'.repeat(5000), 'a&client_id=1', { a: 1 }]) same(await go((x) => ({ ...x, code })), 'old_login');
    for (const proof of [undefined, null, 5, '', 'short', 'x'.repeat(64), 'ab'.repeat(500)]) same(await go((x) => ({ ...x, proof })), 'old_login');
    same(d.asked.length, 0, 'what can not be right does not even get to Discord');
});

await test('gate: without the holder role nobody gets in, and we keep nothing about them', async () => {
    await fresh();
    const member = person('no.role', ['900000000000000009']), stranger = person('far.away', null);
    let r = await logIn(member);
    same([r.status, r.why, r.member, r.as, r.key], [403, 'no_role', true, 'no.role', undefined]);
    r = await logIn(stranger);
    same([r.status, r.why, r.member, r.as, r.key], [403, 'no_role', false, 'far.away', undefined]);
    same([await count('ww_players'), await count('ww_visits'), d.tokens.size], [0, 0, 0], 'and the permission is given back to Discord');
    member.roles!.push(APP.role);
    same((await logIn(member)).status, 200, 'verified in the meantime: in at the next try');
});

await test('gate: when Discord does not answer, nobody new gets in', async () => {
    await fresh();
    for (const part of ['/token', '/@me', '/member']) {
        d.mood = (url: URL) => { if (url.pathname.endsWith(part)) throw new TypeError('nobody there'); return null; };
        const log = await logged(async () => same((await logIn(a)).why, 'trouble', part));
        yes(log.includes('Discord') && log.includes(part + ': TypeError') && !log.includes(a.id), 'and our log says why: ' + log);
    }
    same([await count('ww_players'), await count('ww_visits')], [0, 0], 'and we keep nothing');
    d.mood = 'good';
    same((await logIn(a)).status, 200);
});

await test('gate: a login that breaks off in the middle leaves your other devices alone', async () => {
    await fresh();
    const phone = await into(a);
    d.mood = (url: URL) => { if (url.pathname.endsWith('/member')) throw new TypeError('nobody there'); return null; };
    same((await logIn(a, ELSEWHERE)).why, 'trouble');
    d.mood = 'good';
    clock += 11 * M;
    same((await beat(phone)).status, 200, 'Discord ends all logins of a player together, so nothing may be given back here');
});

await test('gate: before the settings are there the login says so', async () => {
    await fresh();
    app = { ...APP, client: undefined };
    await logged(async () => { const r = await call('login'); same([r.status, r.why], [503, 'off']); });
});

await test('gate: the database never sees a key, a ticket, a token of Discord or an internet address', async () => {
    await fresh();
    const x = await into(a), token = [...d.tokens.keys()][0];
    const all = JSON.stringify([await rows('select * from ww_visits'), await rows('select * from ww_seats'), await rows('select * from ww_counts'), await rows('select * from ww_players')]);
    for (const secret of [x.key, x.ticket!, token, btoa(token), '203.0.113.7']) yes(!all.includes(secret), 'found in the database: ' + secret);
    const hex = Array.from(new TextEncoder().encode(token), (n) => n.toString(16).padStart(2, '0')).join('');
    yes(!all.includes(hex), 'nor in another spelling');
    const other = await into(b), swap = (await rows('select token from ww_visits where player = $1', [b.id]))[0].token;
    await rows('update ww_visits set token = $1 where player = $2', [swap, a.id]);
    clock += 11 * M;
    same([(await beat(x)).why, (await beat(other)).status], ['signed_out', 200], 'a token only opens with the key of its own device');
});

await test('gate: seven days, or until you sign out', async () => {
    await fresh();
    const x = await into(a);
    clock += 7 * DAY - M;
    same((await call('enter', { key: x.key })).status, 200);
    clock += 2 * M;
    same((await call('enter', { key: x.key })).why, 'signed_out');
    const y = await into(a);
    same((await call('sign_out', { key: y.key })).status, 200);
    same([(await beat(y)).why, (await call('enter', { key: y.key })).why], ['signed_out', 'signed_out']);
    same(await count('ww_seats'), 0, 'the place is free');
    for (const key of [undefined, null, '', 'x', 'f'.repeat(64), a.id, { a: 1 }]) same((await call('enter', { key })).why, 'signed_out');
});

await test('gate: after seven days it is over, also when Discord would let it go on', async () => {
    await fresh();
    const x = await into(a);
    d.tokens.forEach((t) => { t.until += 30 * DAY; });
    clock += 7 * DAY - 1;
    same((await call('enter', { key: x.key })).status, 200);
    clock += 1;
    same((await call('enter', { key: x.key })).why, 'signed_out');
});

await test('gate: what went wrong inside stays inside', async () => {
    await fresh();
    const x = await into(a), rpc = client.rpc;
    for (const wrong of [() => Promise.resolve({ data: null, error: { code: '42P01', message: 'no table ww_hidden_thing' } }), () => { throw new Error('ww_hidden_thing is broken'); }]) {
        let r: Any;
        client.rpc = wrong as Any;
        const text = await logged(async () => { try { r = await beat(x); } finally { client.rpc = rpc; } });
        same(r, { status: 500, why: 'broken', error: 'Something went wrong on our side. Please try again.' });
        yes(text.includes('ww_hidden_thing'), 'but the log has it');
    }
});

await test('gate: sign out everywhere ends the visits on all your devices, and only yours', async () => {
    await fresh();
    const phone = await into(a), computer = await signIn(a), other = await into(b);
    same((await call('sign_out', { key: computer, everywhere: true })).status, 200);
    same([(await beat(phone)).why, (await call('enter', { key: computer })).why, (await beat(other)).status], ['signed_out', 'signed_out', 200]);
    same((await call('sign_out', { key: 'f'.repeat(64), everywhere: true })).status, 200);
    same((await beat(other)).status, 200);
});

await test('gate: with the last sign out the permission goes back to Discord too, but not before', async () => {
    await fresh();
    const phone = await into(a), computer = await signIn(a);
    await call('sign_out', { key: computer });
    clock += 11 * M;
    same([d.tokens.size, (await beat(phone)).status], [2, 200], 'the phone goes on');
    await call('sign_out', { key: phone.key });
    same(d.tokens.size, 0);
    await into(a); await signIn(a);
    await call('sign_out', { key: await signIn(a), everywhere: true });
    same(d.tokens.size, 0);
    const x = await into(a);
    d.mood = 'down';
    same((await call('sign_out', { key: x.key })).status, 200, 'also when Discord is away');
    same(await count('ww_visits'), 0);
});

/* ---------- one player ---------- */

await test('one Discord account, one player: the newest device is in', async () => {
    await fresh();
    const phone = await into(a), computer = await into(a);
    same([(await beat(phone)).why, (await beat(computer)).status], ['elsewhere', 200]);
    const again = await into(a, phone.key);
    same([(await beat(again)).status, (await beat(computer)).why], [200, 'elsewhere']);
    same([await count('ww_seats'), await count('ww_players')], [1, 1]);
    same((await call('beat', { key: again.key, ticket: computer.ticket })).why, 'elsewhere', 'a ticket belongs to its own device');
});

await test('one Discord account, one player: ten devices at the most, the oldest goes', async () => {
    await fresh();
    const keys: string[] = [];
    for (let n = 0; n < 11; n++) { clock += S; keys.push(await signIn(a)); }
    same([(await call('enter', { key: keys[0], whale: 1 })).why, (await call('enter', { key: keys[1], whale: 1 })).status, await count('ww_visits')], ['signed_out', 200, 10]);
});

await test('whale number: typed in, marked as not verified, and yours to change', async () => {
    await fresh();
    const key = await signIn(a);
    for (const odd of [null, -1, 10000, 1.5, '1', '1; drop table', [1], NaN, 1e9]) same((await call('enter', { key, whale: odd })).status, 400, String(odd));
    same((await call('enter', { key })).why, 'whale_first', 'nothing wrong was kept');
    same((await into(a, key, 0)).own, mine({ whale: 0 }));
    same((await into(a, key, 9999)).own.whale, 9999);
    same((await call('enter', { key: await signIn(a) })).own.whale, 9999, 'it is the same on the next device');
});

await test('whale number: two players may walk with the same whale', async () => {
    await fresh();
    const x = await into(a, undefined, 77), y = await into(b, undefined, 77);
    same([(await beat(x)).status, (await beat(y)).status, x.own.whale, y.own.whale], [200, 200, 77, 77]);
});

/* ---------- whales in checked wallets ---------- */

const W1 = '0x' + '11'.repeat(20), W2 = '0x' + '22'.repeat(20), W3 = '0x' + '33'.repeat(20);
/* what you get to see of a wallet: in the pretend indexer every second whale is staked */
const has = (address: string, whales: number[] | null) => ({ wallet: address, whales, staked: whales && whales.filter((_, i) => i % 2 === 1) });
const wallet = (address: string, whales: number[], more: Partial<Wallet> = {}) => w.wallets.set(address, { bio: 'Just a whale.', whales, ...more });
/* the owner turns the switch: only whales in checked wallets count (on), or whatever number is typed in */
const only_ = (on: boolean) => rows('select ww_mark($1, $2)', ['checked', on ? new Date(clock).toISOString() : null]);
const codeFor = (key: string, address: string) => call('wallet_code', { key, wallet: address });
const check = (key: string) => call('wallet_check', { key });
/* the whole way with one wallet: get a code, write it into the bio, check */
async function prove(key: string, address: string): Promise<Any> {
    const r = await codeFor(key, address);
    if (!r.own?.code) throw new Error('no code: ' + JSON.stringify(r));
    w.wallets.get(w.wallets.get(address)!.of ?? address)!.bio = 'Just a whale. ' + r.own.code.code;
    return await check(key);
}
/* wallets that OpenSea and the indexer were asked about since the last look */
const openseaAsked = () => w.opensea.asked.splice(0).length, indexerAsked = () => w.indexer.asked.splice(0).filter((x) => x.startsWith('0x')).length;

await test('wallets: with the switch off everything is as before, and nobody can use up our key', async () => {
    await fresh();
    wallet(W1, [77]);
    const x = await into(a, undefined, 77);
    same(x.own, mine({ whale: 77 }));
    for (const action of ['wallet_code', 'wallet_check', 'wallet_look']) { const r = await call(action, { key: x.key, wallet: W1 }); same([r.status, r.why, r.own.check], [409, 'not_now', false], action); }
    clock += 2 * H;
    await beat(x); await into(a, x.key);
    same([openseaAsked(), indexerAsked()], [0, 0]);
});

await test('wallets: paste one, get a code, write it into the bio, check, pick a whale, go in', async () => {
    await fresh(); await only_(true);
    wallet(W1, [9000, 77, 5915]);
    const key = await signIn(a);
    let r = await call('enter', { key });
    same([r.status, r.why, r.own], [409, 'whale_first', mine({ check: true })]);
    r = await codeFor(key, W1);
    same([r.status, r.own.code.wallet, /^WhaleWorld-\w{4}-\w{4}$/.test(r.own.code.code), r.own.code.until, r.now], [200, W1, true, clock + 15 * M, clock]);
    same(r.own.wallets, [], 'nothing is proven yet');
    same([(await check(key)).why, (await call('enter', { key, whale: 77 })).why], ['not_there', 'not_yours']);
    w.wallets.get(W1)!.bio += ' ' + r.own.code.code;
    clock += 14 * M;
    r = await check(key);
    same([r.status, r.own], [200, mine({ check: true, wallets: [{ ...has(W1, [77, 5915, 9000]), staked: [77] }] })]);
    w.wallets.get(W1)!.bio = 'Just a whale.';
    for (const other of [78, 0]) same((await call('enter', { key, whale: other })).why, 'not_yours', 'only the ones in there');
    const e = await call('enter', { key, whale: 5915 });
    same([e.status, e.own.whale, e.own.verified], [200, 5915, true], 'the code can be out of the bio by now');
    same((await beat({ key, ticket: e.ticket })).status, 200);
    same((await call('enter', { key: await signIn(a) })).own.verified, true, 'also on the next device, without another check');
});

await test('wallets: when the switch goes on, typed numbers are over, and when it goes off they count again', async () => {
    await fresh();
    wallet(W1, [5]);
    const x = await into(a, undefined, 77), y = await into(b, undefined, 78);
    await only_(true);
    same([(await beat(x)).why, (await beat(y)).why, await count('ww_seats')], ['whale_first', 'whale_first', 0], 'out at the next sign of life');
    let r = await call('enter', { key: x.key });
    same([r.why, r.own], ['whale_first', mine({ whale: 77, check: true })]);
    await prove(x.key, W1);
    same((await call('enter', { key: x.key })).why, 'whale_first', 'the old number is not in there');
    same((await call('enter', { key: x.key, whale: 5 })).status, 200);
    await only_(false);
    r = await call('enter', { key: y.key });
    same([r.status, r.own.whale, r.own.verified], [200, 78, false]);
    same((await call('enter', { key: x.key })).own.verified, true, 'what was checked stays checked');
    same((await call('enter', { key: x.key, whale: 6 })).own.verified, false);
});

await test('codes: one for 15 minutes, for one player and one wallet, and it works once', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1]); wallet(W2, [2]);
    const x = await signIn(a), y = await signIn(b), get = async (key: string, address: string) => (await codeFor(key, address)).own.code;
    const one = await get(x, W1);
    clock += 10 * M;
    same(await get(x, W1), one, 'whoever asks again gets the same one, with the time that is left');
    const theirs = await get(y, W1);
    yes(theirs.code !== one.code, 'another player has another one');
    w.wallets.get(W1)!.bio = theirs.code;
    same((await check(x)).why, 'not_there', 'and with it the wallet is not mine');
    const two = await get(x, W2);
    yes(two.code !== one.code, 'another wallet too');
    w.wallets.get(W1)!.bio = one.code;
    same((await check(x)).why, 'not_there', 'the last wallet counts');
    same((await call('enter', { key: x })).own.code, two, 'and it is still there after a reload');
    const third = await get(x, W1);
    yes(third.code !== one.code, 'the first code is over');
    w.wallets.get(W1)!.bio = third.code;
    clock += 15 * M;
    let r = await check(x);
    same([r.status, r.why, r.own.code], [409, 'code_over', null], 'fifteen minutes');
    const fourth = await get(x, W1);
    yes(fourth.code !== third.code && fourth.until === clock + 15 * M, 'a new one');
    w.wallets.get(W1)!.bio = fourth.code;
    clock += 15 * M - 1;
    same((await check(x)).status, 200, 'until the last moment');
    r = await check(x);
    same([r.why, r.own.wallets.length], ['code_over', 1], 'it works once, and the wallet stays');
    same((await rows('select player from ww_codes')).map((o) => o.player), [b.id]);
});

await test('codes: when a player asks for another one while OpenSea is still thinking, only the newest counts', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1]); wallet(W2, [2]);
    const x = await signIn(a), one = (await codeFor(x, W1)).own.code;
    w.wallets.get(W1)!.bio = one.code;
    w.opensea.mood = async () => { w.opensea.mood = 'good'; await codeFor(x, W2); return null; };
    const r = await check(x);
    same([r.why, r.own.wallets, r.own.code?.wallet], ['code_over', [], W2], 'and it is not lost');
});

await test('codes: the database takes a code only for the wallet it was made for', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1]);
    const x = await signIn(a), code = (await codeFor(x, W1)).own.code.code, add = async (player: string, address: string, c: string) => (await rows('select ww_wallet_add($1, $2, $3, 10, $4) as r', [player, address, c, new Date(clock).toISOString()]))[0].r;
    await signIn(b);
    same([await add(a.id, W2, code), await add(b.id, W1, code), await add(a.id, W1, code + 'x'), await count('ww_wallets')], ['over', 'over', 'over', 0]);
    same([await add(a.id, W1, code), await count('ww_wallets')], ['ok', 1]);
});

await test('codes: a wallet has to look like one, and capitals make no difference', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1]); wallet('0x' + 'ab'.repeat(20), [2]);
    const key = await signIn(a);
    for (const odd of [undefined, null, 5, '', 'deez.eth', W1.slice(0, -1), W1 + '1', ' ' + W1, W1.replace('0x', ''), '0x' + 'zz'.repeat(20), { a: 1 }, [W1], W1 + '/../../x']) { const r = await call('wallet_code', { key, wallet: odd }); same([r.status, r.why], [400, 'wallet'], String(odd)); }
    same([openseaAsked(), indexerAsked()], [0, 0]);
    same((await codeFor(key, '0x' + 'aB'.repeat(20))).own.code.wallet, '0x' + 'ab'.repeat(20));
});

await test('wallets: one without an OG whale says so before you do anything for it', async () => {
    await fresh(); await only_(true);
    wallet(W1, []);
    const key = await signIn(a), r = await codeFor(key, W1);
    same([r.status, r.why, r.own.code, openseaAsked()], [409, 'no_whales', null, 0]);
    same((await codeFor(key, W2)).why, 'no_whales', 'nor one that nobody has ever heard of');
});

await test('wallets: several of them, up to ten, and each can go again', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1, 2]); wallet(W2, [3]);
    const key = await signIn(a);
    await prove(key, W1);
    let r = await prove(key, W2);
    same(r.own.wallets, [has(W1, [1, 2]), has(W2, [3])]);
    same((await call('enter', { key, whale: 3 })).status, 200);
    openseaAsked();
    r = await codeFor(key, W1);
    same([r.status, r.own.code, openseaAsked()], [200, null, 0], 'a wallet that is checked needs no other code');
    r = await call('wallet_drop', { key, wallet: W2 });
    same([r.status, r.own.wallets, r.own.verified], [200, [has(W1, [1, 2])], false]);
    same((await call('enter', { key })).why, 'whale_first', 'its whales are gone too');
    same((await call('enter', { key, whale: 2 })).status, 200);
    for (let n = 1; n < 10; n++) { const more = '0x' + String(n).repeat(2).padStart(40, 'f'); wallet(more, [100 + n]); clock += H; same((await prove(key, more)).status, 200, String(n)); }
    r = await codeFor(key, W2);
    same([r.status, r.why, r.own.wallets.length], [409, 'full', 10]);
    same((await call('wallet_drop', { key, wallet: W3 })).status, 200, 'one that is not there');
    await only_(false);
    same((await call('wallet_drop', { key, wallet: W1 })).own.wallets.length, 9, 'also with the switch off');
});

await test('wallets: the tenth can not come in twice at the same moment', async () => {
    await fresh(); await only_(true);
    const key = await signIn(a);
    for (let n = 0; n < 9; n++) await rows('insert into ww_wallets (wallet, player, at) values ($1, $2, $3)', ['0x' + String(n).padStart(40, 'e'), a.id, new Date(clock).toISOString()]);
    wallet(W1, [1]);
    const r = await codeFor(key, W1);
    await rows('insert into ww_wallets (wallet, player, at) values ($1, $2, $3)', [W3, a.id, new Date(clock).toISOString()]);
    w.wallets.get(W1)!.bio = r.own.code.code;
    same([(await check(key)).why, await count('ww_wallets')], ['full', 10]);
});

await test('wallets: one belongs to one Discord account: whoever proved it last', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1]); wallet(W2, [2]);
    const x = await signIn(a), y = await signIn(b);
    await prove(x, W1);
    const inside = await into(a, x, 1);
    same((await call('enter', { key: y, whale: 1 })).why, 'not_yours');
    const r = await prove(y, W1);
    same([r.status, r.own.wallets, await count('ww_wallets')], [200, [has(W1, [1])], 1]);
    yes(!JSON.stringify(r).includes(a.id) && !JSON.stringify(r).includes('anna'), 'without a word about who had it');
    const out = await beat(inside);
    same([out.why, (await call('enter', { key: x })).own.wallets], ['whale_first', []], 'and the other one is out');
    same((await call('wallet_drop', { key: x, wallet: W1 })).status, 200);
    same(await count('ww_wallets'), 1, 'nobody can take away a wallet of somebody else');
    same((await prove(x, W1)).status, 200, 'with a new code it can come back');
    same((await rows('select player from ww_wallets')).map((o) => o.player), [a.id]);
});

await test('wallets: the profile at OpenSea may be missing, or belong to another wallet', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1], { bio: null }); wallet(W2, [2], { of: W3, secret: true }); wallet(W3, []);
    const key = await signIn(a);
    await codeFor(key, W1);
    same((await check(key)).why, 'no_profile');
    let r = await codeFor(key, W2);
    w.wallets.get(W3)!.bio = r.own.code.code;
    same((await check(key)).why, 'other_wallet', 'OpenSea does not say that it belongs to it');
    w.wallets.get(W2)!.secret = false;
    r = await check(key);
    same([r.status, r.own.wallets], [200, [has(W2, [2])]], 'and now it does');
});

await test('wallets: nobody gets a wallet by watching it at OpenSea', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1]); wallet(W2, []);
    const key = await signIn(a), r = await codeFor(key, W1);
    Object.assign(w.wallets.get(W1)!, { watched: W2 });
    w.wallets.get(W2)!.bio = r.own.code.code;
    same([(await check(key)).why, await count('ww_wallets')], ['other_wallet', 0]);
});

await test('wallets: when OpenSea does not answer, the code stays good, and the log says why', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1]);
    const k = await signIn(a), r = await codeFor(k, W1);
    w.wallets.get(W1)!.bio = r.own.code.code;
    for (const mood of ['down', 'slow', () => new Response('<html>' + W1, { status: 502 })] as Any[]) {
        w.opensea.mood = mood;
        const log = await logged(async () => { const no = await check(k); same([no.status, no.why], [503, 'opensea']); });
        yes(log.includes('OpenSea') && !log.includes(W1) && !log.includes(r.own.code.code) && !log.includes(a.id), log);
    }
    w.opensea.mood = 'good';
    key = 'an-old-key-of-ours';
    const log = await logged(async () => same((await check(k)).why, 'opensea', 'our mistake, not the player’s'));
    yes(log.includes('OPENSEA_API_KEY') && !log.includes(key), log);
    key = KEY;
    same((await check(k)).status, 200, 'and then it works again');
});

await test('wallets: when the indexer does not answer, the check still counts, and the whales come later', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1, 2]);
    const key = await signIn(a);
    w.indexer.mood = 'down';
    let r = await prove(key, W1);
    same([r.status, r.own.wallets], [200, [has(W1, null)]]);
    same((await call('enter', { key, whale: 1 })).why, 'not_yours', 'but nobody walks around with a whale that nobody could look up');
    w.indexer.mood = 'good';
    clock += 31 * S;
    r = await call('wallet_look', { key });
    same([r.status, r.own.wallets], [200, [has(W1, [1, 2])]]);
    same((await call('enter', { key, whale: 1 })).status, 200);
    w.indexer.mood = 'down';
    for (let n = 0; n < 5; n++) { clock += 5 * H; same((await call('enter', { key: await signIn(a) })).status, 200, 'its last answer goes on counting'); }
});

await test('wallets: while the indexer is behind, new players get in, new trades show, and a sold whale is out', async () => {
    await fresh(); await only_(true); eth.mood.clear(); w.indexer.hours = 41;
    wallet(W1, [1, 2]); wallet(W2, []); wallet(W3, [5]); eth.owner.set(1, W1); eth.guard(2, W1); eth.owner.set(7976, W1); eth.owner.set(5, W2);
    await logged(async () => {
        const key = await signIn(a); let r = await prove(key, W1); const mine = { wallet: W1, whales: [1, 2, 7976], staked: [2] };
        same([r.status, r.own.wallets, 'old' in r], [200, [mine], false]); const x = await into(a, key, 7976);
        const kb = await signIn(b); r = await call('wallet_code', { key: kb, wallet: W3 }); same([r.status, r.why], [409, 'no_whales'], 'the old list has it, but it is sold');
        r = await prove(kb, W2); same(r.own.wallets, [{ wallet: W2, whales: [5], staked: [] }], 'the indexer doesn’t know the new owner yet'); same((await call('enter', { key: kb, whale: 7976 })).why, 'not_yours');
        for (let n = 0; n < 50; n++) { clock += H; same((await beat(x)).status, 200, 'you keep your whale, hour ' + n); }
        eth.owner.set(7976, W2); clock += H + S; r = await beat(x); same([r.status, r.why], [409, 'whale_first'], 'sold: out at the next look');
        same((await call('enter', { key, whale: 2 })).status, 200, 'and the staked one is still there');
        w.indexer.mood = 'down'; clock += H + S; r = await call('wallet_look', { key }); same(r.own.wallets, [{ wallet: W1, whales: [1, 2], staked: [2] }], 'also when the indexer doesn’t answer at all');
        w.indexer.mood = 'good'; w.indexer.hours = 0; clock += H; eth.asked.length = 0; r = await call('wallet_look', { key }); same([r.own.wallets, eth.asked.length], [[has(W1, [1, 2])], 0], 'up to date again: the indexer alone');
    });
});

await test('wallets: thirty new players at the same moment', async () => {
    await fresh(); await only_(true); eth.mood.clear(); w.indexer.hours = 41; const they: string[] = [], at = (i: number) => '0x' + (i + 16).toString(16).padStart(40, '7');
    for (let i = 0; i < 30; i++) { they.push(await signIn(person('rush' + i), { ip: '203.0.113.' + (i + 20) } as Any)); wallet(at(i), i % 3 ? [] : [100 + i]); if (i % 3) eth.owner.set(100 + i, at(i)); else eth.guard(100 + i, at(i)); }
    await logged(async () => { const all = await Promise.all(they.map((key, i) => prove(key, at(i)))); all.forEach((r, i) => same([r.status, r.own.wallets[0].whales], [200, [100 + i]], 'player ' + i)); });
    yes(eth.asked.length <= 130, eth.asked.length + ' questions to Ethereum');
});

await test('wallets: when nobody could look for two days, the old list is over, and it comes back with the next answer', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1, 2]); wallet(W2, [7]);
    const key = await signIn(a);
    await prove(key, W1);
    const x = await into(a, key, 1);
    w.indexer.mood = 'down';
    const beats = async (hours: number) => { let r: Any; for (let n = 0; n < hours; n++) { clock += H; r = await beat(x); if (r.status !== 200) return [n + 1, r.why, r.own.wallets]; } return [hours, r.why]; };
    await logged(async () => {
        same(await beats(47), [47, undefined], 'almost two days');
        same(await beats(9), [2, 'whale_first', [has(W1, null)]], 'a whale that was sold in the meantime doesn’t walk on for ever');
        same((await call('enter', { key })).why, 'whale_first');
    });
    w.indexer.mood = 'good';
    clock += M;
    const back = await call('enter', { key });
    same([back.status, back.own.whale, back.own.wallets], [200, 1, [has(W1, [1, 2])]], 'and with the next answer everything is as before');
});

await test('wallets: the whales are looked up with the code, so the check needs no other question', async () => {
    await fresh(); await only_(true);
    const many = Array.from({ length: 45 }, (_, n) => n * 5);
    wallet(W1, [1, 2]); wallet(W2, many);
    const key = await signIn(a);
    indexerAsked();
    let r = await codeFor(key, W1);
    same([indexerAsked(), r.own.wallets, Object.keys(r.own.code)], [1, [], ['code', 'until', 'wallet']], 'and before the check nobody gets to know them');
    w.wallets.get(W1)!.bio = r.own.code.code;
    clock += 14 * M;
    r = await check(key);
    same([r.own.wallets, indexerAsked()], [[has(W1, [1, 2])], 0]);
    same([(await call('enter', { key, whale: 2 })).status, indexerAsked()], [200, 0]);
    r = await codeFor(key, W2);
    same(indexerAsked(), 1, 'of a long list only the first page');
    w.wallets.get(W2)!.bio = r.own.code.code;
    r = await check(key);
    same([r.own.wallets[1].whales, indexerAsked()], [many, 3], 'and all of it once the wallet is theirs');
    clock += 47 * M;
    same([(await call('enter', { key })).status, indexerAsked()], [200, 1], 'an hour after the question, not after the check');
});

await test('wallets: of two lists the newer one counts', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1]);
    const x = await signIn(a), y = await signIn(b);
    const mineIs = async (key: string, whales: number[], what = '') => same((await call('enter', { key })).own.wallets, [has(W1, whales)], what);
    let r = await codeFor(x, W1);
    clock += M;
    w.wallets.get(W1)!.whales = [1, 2];
    same((await codeFor(x, W1)).own.code, r.own.code, 'the same code, but a new list');
    w.wallets.get(W1)!.bio = r.own.code.code;
    await check(x); await mineIs(x, [1, 2]);
    r = await codeFor(y, W1);                                /* the other one has a newer list by now than the one that came with this code */
    clock += 2 * M;
    w.wallets.get(W1)!.whales = [3];
    await call('wallet_look', { key: x });
    w.wallets.get(W1)!.bio = r.own.code.code;
    w.indexer.mood = 'down';
    await logged(async () => { await check(y); await mineIs(y, [3]); });
    w.indexer.mood = 'good';
    clock += 5 * M;
    w.wallets.get(W1)!.whales = [4];
    await prove(x, W1); await mineIs(x, [4], 'and now the one with the code is newer');
    w.indexer.mood = 'down';
    clock += M;
    await logged(async () => { await prove(y, W1); await mineIs(y, [4], 'a code without a list takes nothing away'); });
    /* two questions for the same code at once: the slower answer is the older one */
    wallet(W2, [7]); w.indexer.mood = 'good'; clock += M;
    r = await codeFor(x, W2);
    await rows('select ww_code_new($1, $2, $3, 10, $4, $5, $6, $7)', [a.id, W2, 'another', new Date(clock).toISOString(), new Date(clock + 15 * M).toISOString(), '[8]', new Date(clock - S).toISOString()]);
    w.wallets.get(W2)!.bio = r.own.code.code;
    same((await check(x)).own.wallets, [has(W2, [7])]);
});

await test('wallets: a list counts from the question on, also when the answer took long', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1]);
    const key = await signIn(a), late = () => { clock += 5 * M; w.indexer.mood = 'good'; return null; }, at = async () => Number((await rows('select extract(epoch from looked_at) * 1000 as at from ww_wallets'))[0].at) - START;
    w.indexer.mood = late;
    await prove(key, W1);
    same([clock - START, await at()], [5 * M, 0], 'with the code');
    clock += 2 * H;
    w.indexer.mood = late;
    same((await call('enter', { key, whale: 1 })).status, 200);
    same([clock - START, await at()], [2 * H + 10 * M, 2 * H + 5 * M], 'at the door');
});

await test('wallets: a new whale is there when you look again, and a sold one is gone', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1, 2]); wallet(W2, [7]);
    const key = await signIn(a);
    await prove(key, W1); await prove(key, W2);
    const x = await into(a, key, 2);
    w.wallets.get(W1)!.whales = [1, 3];
    clock += 30 * S; indexerAsked();
    same([(await call('wallet_look', { key })).own.wallets[0].whales, indexerAsked()], [[1, 2], 0], 'just looked up');
    clock += 31 * S;
    same([(await call('wallet_look', { key })).own.wallets, indexerAsked()], [[has(W1, [1, 3]), has(W2, [7])], 2]);
    const out = await beat(x);
    same([out.why, out.own.verified, out.own.wallets[0].whales.includes(2)], ['whale_first', false, false], 'number 2 was sold, and the answer brings the new list');
    same((await call('enter', { key, whale: 3 })).status, 200);
});

await test('wallets: at the door and in town they are looked up again after an hour, and not more often', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1, 2]);
    const key = await signIn(a);
    await prove(key, W1);
    const x = await into(a, key, 2);
    w.wallets.get(W1)!.whales = [1];
    indexerAsked();
    for (let n = 0; n < 11; n++) { clock += 5 * M; same((await beat(x)).status, 200); }
    await into(a, key, 2);
    same(indexerAsked(), 0);
    clock += 5 * M + 1;
    const y = await call('enter', { key });
    same([y.why, y.own.wallets, indexerAsked()], ['whale_first', [has(W1, [1])], 1]);
    const z = await into(a, key, 1);
    w.wallets.get(W1)!.whales = [];
    clock += H + 1;
    same([(await beat(z)).why, await count('ww_seats')], ['whale_first', 0], 'also on a long walk');
});

await test('wallets: an answer of the indexer that was asked earlier never beats a newer one', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1]);
    const key = await signIn(a);
    await prove(key, W1);
    await rows('select ww_looked($1, $2, $3, $4)', [a.id, W1, '[5]', new Date(clock - S).toISOString()]);
    await rows('select ww_looked($1, $2, $3, $4)', [b.id, W1, '[6]', new Date(clock + S).toISOString()]);
    same((await call('enter', { key })).own.wallets[0].whales, [1], 'nor does one for a player who has lost the wallet in the meantime');
});

await test('wallets: somebody with very many whales', async () => {
    await fresh(); await only_(true);
    const many = Array.from({ length: 145 }, (_, n) => n * 3);
    wallet(W1, many);
    const key = await signIn(a), r = await prove(key, W1);
    same(r.own.wallets[0].whales, many);
    same((await call('enter', { key, whale: 432 })).status, 200);
});

await test('wallets: two very big ones that need more questions than a minute has get their new lists one after the other', async () => {
    await fresh(); await only_(true);
    const many = (from: number) => Array.from({ length: 420 }, (_, n) => from + n);       /* 21 pages each */
    wallet(W1, many(0)); wallet(W2, many(5000));
    const key = await signIn(a), how = async () => (await rows('select cardinality(whales) as n from ww_wallets order by wallet')).map((r) => r.n);
    clock = Math.ceil(clock / M) * M;
    await prove(key, W2); clock += 10 * M; await prove(key, W1);
    await into(a, key, 5);
    same(await how(), [420, 420]);
    clock += DAY;
    w.wallets.get(W1)!.whales.pop(); w.wallets.get(W2)!.whales.pop();
    await logged(async () => {
        const x = await into(a, key, 5);
        same(await how(), [420, 419], 'at the door: the one whose last look is older');
        clock += 5 * M;
        same([(await beat(x)).status, await how()], [200, [419, 419]], 'and the other one with the next sign of life');
    });
});

await test('wallets: when the indexer is slow nobody waits for all of them, and the others come first the next time', async () => {
    await fresh(); await only_(true);
    const key = await signIn(a), all = Array.from({ length: 10 }, (_, n) => '0x' + String(n + 10).repeat(20));
    for (const [n, one] of all.entries()) { wallet(one, [n + 1]); await prove(key, one); clock += 10 * S; }
    await into(a, key, 1);
    clock += H + 2 * M;
    const from = clock, news = async () => (await rows('select wallet from ww_wallets where looked_at >= $1 order by wallet', [new Date(from).toISOString()])).map((r) => all.indexOf(r.wallet));
    w.indexer.mood = () => { clock += 4 * S; return null; };
    same([(await call('enter', { key })).status, (clock - from) / S, await news()], [200, 12, [0, 1]], 'after ten seconds it begins with no other one');
    for (let n = 0; n < 4; n++) { clock += 2 * H; await call('enter', { key }); same((await news()).length, 4 + 2 * n, 'the ones that have waited longest, also when all of them are due again'); }
});

await test('wallets: one that the indexer says nothing about does not hold up the others', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1]); wallet(W2, [7]);
    const key = await signIn(a);
    await prove(key, W1); await prove(key, W2);
    await into(a, key, 7);
    w.indexer.mood = (url) => (url.pathname.includes(W1) ? new Response('', { status: 404 }) : null);
    w.wallets.get(W2)!.whales = [7, 8];
    clock += H + M;
    await logged(async () => same((await call('enter', { key })).own.wallets, [has(W1, [1]), has(W2, [7, 8])]));
});

await test('wallets: without the role, a visit or an open gate there is no code and no check', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1]);
    const ACTIONS = ['wallet_code', 'wallet_check', 'wallet_look', 'wallet_drop'], x = await signIn(a);
    await codeFor(x, W1);
    for (const action of ACTIONS) for (const key of [undefined, 'f'.repeat(64)]) same((await call(action, { key, wallet: W1 })).why, 'signed_out', action);
    await rows('select ww_mark($1, $2)', ['closed', new Date(clock).toISOString()]);
    for (const action of ACTIONS) same((await call(action, { key: x, wallet: W1 })).why, 'closed', action);
    await rows('select ww_mark($1, null)', ['closed']);
    a.roles = [];
    clock += 11 * M;
    same([(await check(x)).why, openseaAsked()], ['no_role', 0]);
});

await test('wallets: nothing about them gets to anybody else, nor into our log', async () => {
    await fresh(); await only_(true);
    wallet(W1, [4711]); wallet(W2, [4712]);
    const x = await signIn(a), y = await signIn(b);
    const log = await logged(async () => {
        await prove(x, W1); await into(a, x, 4711); await codeFor(x, W2);
        const from = replies.length;
        await prove(y, W2); await into(b, y, 4712); await codeFor(y, W1); await check(y); await call('wallet_look', { key: y }); await call('enter', { key: y, whale: 4711 });
        const text = replies.slice(from).map((r) => r.text).join('\n');
        yes(!text.includes(a.id) && !text.includes('anna'), 'a word about the other player');
        same(replies.slice(from).filter((r) => r.text.includes(W1)).map((r) => r.action), ['wallet_code', 'wallet_check', 'wallet_look', 'enter'], 'only the one they typed in themselves');
    });
    yes(!/0x[0-9a-f]{40}|WhaleWorld-|471[12]/i.test(log), log);
});

/* ---------- the role ---------- */

await test('role: looked up again regularly, and whoever lost it is out on all devices', async () => {
    await fresh();
    const x = await into(a), second = await signIn(a), y = await into(b);
    a.roles = [];
    clock += 9 * M;
    same([(await beat(x)).status, (await beat(y)).status], [200, 200], 'not yet');
    clock += M + 1;
    const r = await beat(x);
    same([r.status, r.why, r.member, r.as], [403, 'no_role', true, 'anna.sea']);
    same([(await call('enter', { key: second })).why, (await beat(y)).status], ['signed_out', 200]);
    same([await count('ww_visits'), await count('ww_seats'), d.tokens.size], [1, 1, 1], 'nothing of the visits is left');
    same((await rows('select name from ww_players where discord = $1', [a.id])).length, 1, 'but the name stays theirs');
    same((await logIn(a)).why, 'no_role');
    a.roles = [APP.role];
    same((await into(a)).you.name, 'T' + a.id.slice(-8), 'and with the role everything is back');
});

await test('role: a new login that finds no role any more puts the other devices out at once', async () => {
    await fresh();
    const phone = await into(a), other = await into(b);
    a.roles = [];
    clock += S;
    same((await logIn(a, ELSEWHERE)).why, 'no_role');
    same([(await beat(phone)).why, (await beat(other)).status, await count('ww_visits')], ['signed_out', 200, 1]);
});

await test('role: a last answer from the future is none (the clock of a server was wrong)', async () => {
    await fresh();
    const x = await into(a);
    roleAsked();
    await rows('update ww_players set checked_at = $1', [new Date(clock + 5 * DAY).toISOString()]);
    same([(await beat(x)).status, roleAsked()], [200, 1]);
    a.roles = [];
    same((await beat(x)).why, 'no_role');
});

await test('role: whoever left the server is out too', async () => {
    await fresh();
    const x = await into(a);
    a.roles = null;
    clock += 10 * M + 1;
    const r = await beat(x);
    same([r.why, r.member], ['no_role', false]);
});

await test('role: Discord is not asked more often than needed', async () => {
    await fresh();
    const x = await into(a);
    roleAsked();
    for (let n = 0; n < 9; n++) { clock += M; await beat(x); await name(x, 'Nobody!'); }
    same(roleAsked(), 0, 'nine minutes long nobody asks');
    clock += M;
    await beat(x); await beat(x); await name(x, 'Nobody!');
    same(roleAsked(), 1);
    clock += M;
    await call('enter', { key: x.key });
    same(roleAsked(), 0);
    clock += M + 1;
    await call('enter', { key: x.key }); await call('enter', { key: x.key });
    same(roleAsked(), 1, 'at the door after two minutes');
});

await test('role: whoever comes back after days is looked up before going in', async () => {
    await fresh();
    const x = await into(a);
    clock += 3 * DAY;
    a.roles = [];
    same((await call('enter', { key: x.key })).why, 'no_role');
    const y = await into(b);
    clock += 3 * DAY;
    b.roles = [];
    same([(await name(y, 'Santa')).why, (await call('beat', { key: y.key, ticket: y.ticket })).why], ['no_role', 'signed_out'], 'nor can they change the name');
});

await test('role: Discord is away: nobody new gets in, who is inside stays for an hour', async () => {
    await fresh();
    const x = await into(a);
    d.mood = 'down';
    for (let t = 0; t < 11; t++) { clock += 5 * M; same((await beat(x)).status, 200, (t + 1) * 5 + ' minutes'); }
    clock += 6 * M;
    same([(await beat(x)).why, (await call('enter', { key: x.key })).why], ['trouble', 'trouble']);
    d.mood = 'good';
    same((await beat(x)).status, 200, 'and when it is back, so are you');
});

await test('role: whoever takes the permission back at Discord has to log in again', async () => {
    await fresh();
    const x = await into(a), y = await into(b);
    [...d.tokens].forEach(([t, o]) => { if (o.id === a.id) d.tokens.delete(t); });
    clock += 10 * M + 1;
    same([(await beat(x)).why, (await beat(y)).status], ['signed_out', 200]);
    same([await count('ww_visits'), await count('ww_seats')], [1, 1], 'the visit and the place are gone');
    same((await into(a)).you.name, 'T' + a.id.slice(-8));
});

await test('role: an answer counts from the question on, and an old “no” never beats a newer “yes”', async () => {
    await fresh();
    const x = await into(a), ask = d.ask;
    d.ask = async (url, init) => { const r = await ask(url, init); clock += 2 * S; return r; };
    const at = clock += 10 * M + 1;
    same((await beat(x)).status, 200);
    same(Number((await rows('select extract(epoch from checked_at) * 1000 as at from ww_players'))[0].at), at);
    d.ask = ask;
    await rows('select ww_role_lost($1, $2)', [a.id, new Date(at - 1).toISOString()]);
    same((await beat(x)).status, 200, 'asked before the last good answer');
    await rows('select ww_role($1, $2)', [a.id, new Date(at - 5 * M).toISOString()]);
    same(Number((await rows('select extract(epoch from checked_at) * 1000 as at from ww_players'))[0].at), at, 'nor does an old “yes”');
    await rows('select ww_role_lost($1, $2)', [a.id, new Date(at + 1).toISOString()]);
    same((await beat(x)).why, 'signed_out');
});

await test('role: lost between the look-up and the going in, nobody is inside', async () => {
    await fresh();
    const x = await into(a), rpc = client.rpc;
    client.rpc = async (fn: string, args: Any) => {
        if (fn === 'ww_sit') await rpc.call(client, 'ww_role_lost', { p_player: a.id, p_asked: new Date(clock + 1).toISOString() });
        return await rpc.call(client, fn, args);
    };
    try { same((await call('enter', { key: x.key })).why, 'signed_out'); } finally { client.rpc = rpc; }
    same(await count('ww_seats'), 0);
});

/* ---------- in town ---------- */

await test('a computer that slept: the place is still yours, or you come in again', async () => {
    await fresh();
    const x = await into(a);
    clock += 5 * H;
    same((await beat(x)).status, 200, 'the role is looked up first, then the walk goes on');
    await pg.exec('delete from ww_seats');
    same((await beat(x)).why, 'gone');
    for (const ticket of [undefined, null, '', 5, 'x']) same((await call('beat', { key: x.key, ticket })).status, 400, String(ticket));
});

await test('gate: the clock goes on while the gate is thinking', async () => {
    await fresh();
    const key = await signIn(a);
    restart(() => (clock += 7));
    for (let n = 0; n < 3; n++) { const r = await call('enter', { key, whale: 1 }); yes(r.ticket, n + ': ' + r.why); if (n === 1) clock += 11 * M; }
});

await test('the emergency switch closes the gate for everybody', async () => {
    await fresh();
    const x = await into(a), l = await call('login'), code = new URL(d.agree(l.address, b.id)).searchParams.get('code');
    await rows('select ww_mark($1, $2)', ['closed', new Date(clock).toISOString()]);
    same([(await beat(x)).why, (await call('login')).why, (await call('sign_in', { code, proof: l.proof })).why, (await call('enter', { key: x.key })).why, (await name(x, 'Santa')).why], ['closed', 'closed', 'closed', 'closed', 'closed']);
    same((await call('sign_out', { key: x.key })).status, 200, 'you can always leave');
    await rows('select ww_mark($1, null)', ['closed']);
    same((await call('sign_in', { code, proof: l.proof })).status, 200, 'and that login is still good');
});

/* ---------- limits ---------- */

const used = async (what: string, who = '*') => (await rows('select coalesce(sum(n), 0)::int as n from ww_counts where what = $1 and who = $2', [what, who]))[0].n;
const fill = (what: string, n: number) => rows("insert into ww_counts (what, who, slot, n) values ($1, '*', $2, $3) on conflict (what, who, slot) do update set n = $3", [what, new Date(Math.floor(clock / M) * M).toISOString(), n]);
/* a login with a code that nobody ever gave: it costs one question at Discord */
const guess = (o: { ip?: string | null; cf?: string } = {}) => call('sign_in', { code: 'x'.repeat(30), proof: 'ab'.repeat(32) }, o);

await test('limits: per network and per player, and a flood is stopped before the database', async () => {
    await fresh();
    let n = 0;
    for (; n < 400; n++) if ((await guess()).why !== 'old_login') break;
    same(n, 20, 'logins from one network in a minute');
    same([(await guess()).why, (await guess(ELSEWHERE)).why], ['slow_down', 'old_login'], 'others are not held up');
    clock += M;
    same((await guess()).why, 'old_login', 'and it is over soon');
    clock += M;
    for (n = 0; n < 900; n++) if ((await call('enter', { key: 'f'.repeat(64) })).why === 'slow_down') break;
    yes(n >= 200 && n < 900, 'a flood is stopped: ' + n);
    clock += M;
    const x = await into(a), more = async (action: string, body: Any) => { let k = 0; for (; k < 400; k++) { if (k % 200 === 0) clock += M; if ((await call(action, { key: x.key, ...body })).why === 'too_often') break; } return k; };
    clock = Math.ceil(clock / H) * H;
    same([await more('beat', { ticket: 'f'.repeat(64) }), await more('name', { name: '!' }), await more('enter', {})], [240, 60, 120], '“still here”, names and coming in, by one player in an hour');
    same((await call('enter', { key: await signIn(b), whale: 1 })).status, 200, 'the others don’t notice');
    const r = await call('name', { key: x.key, name: 'Santa' });
    same([r.status, /hour/.test(r.error), /network/.test(r.error)], [429, true, false], 'another network would not help here: ' + r.error);
});

await test('limits: made-up logins from one network are over after sixty in an hour, and the others go on', async () => {
    await fresh();
    for (let minute = 0; minute < 3; minute++) {
        for (let n = 0; n < 20; n++) same((await guess()).why, 'old_login', minute + ' ' + n);
        clock += M;
    }
    same([(await guess()).why, (await guess(ELSEWHERE)).why], ['slow_down', 'old_login']);
    clock += H;
    same((await guess()).why, 'old_login', 'and in the next hour it goes on');
});

await test('limits: a login that gets in costs nothing, however many players share a network', async () => {
    await fresh();
    const network = async () => (await rows("select coalesce(sum(n), 0)::int as n from ww_counts where what like 'sign_in%'"))[0].n;
    for (let n = 0; n < 70; n++) same((await logIn(n % 2 ? a : b)).status, 200, n + ' in the same minute');
    same(await network(), 0);
    await logIn(person('no.role', []));
    same(await network(), 3, 'one that doesn’t get in counts: for everybody, for this minute and for this hour');
});

await test('limits: who is refused uses up nothing, so one network can not keep the others out', async () => {
    await fresh();
    for (let n = 0; n < 60; n++) await guess();
    same(await used('sign_in'), 20);
    await fill('sign_in', 600);
    for (let n = 0; n < 20; n++) { const r = await guess({ ip: '10.0.1.' + n }); same([r.why, /network/.test(r.error)], ['busy', false], 'another network would not help here: ' + r.error); }
    same(await count('ww_counts'), 3, 'and a flood from everywhere writes nothing new into the database');
    clock += M;
    same((await logIn(a)).status, 200, 'over after a minute at most');
});

await test('limits: checks cost our key at OpenSea, so there are only so many of them', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1]);
    const p = Array.from({ length: 4 }, (_, n) => person('many.' + n)), keys: string[] = [];
    for (const one of p) { const key = await signIn(one); keys.push(key); await codeFor(key, W1); }
    openseaAsked();
    /* so many checks until something else comes, and what that is; with minutes: a new minute whenever this one is full */
    const go = async (key: string, minutes = 1) => { let n = 0, r; for (;;) { if ((r = await check(key)).why === 'not_there') n++; else if (r.why === 'busy' && --minutes > 0) clock += M; else return [n, r.why, r.status]; } };
    clock = Math.ceil(clock / H) * H;
    for (const one of keys) await codeFor(one, W1);
    same([await go(keys[0]), await go(keys[1])], [[8, 'busy', 429], [8, 'busy', 429]], 'one player, in a minute: the others go on');
    await fill('check', 40);
    const full = await check(keys[2]);
    same([full.why, /network|hour/.test(full.error)], ['busy', false], 'everybody together, in a minute, and another network would not help: ' + full.error);
    clock += M;
    same(await go(keys[0], 9), [52, 'too_often', 429], 'one player, in an hour');
    same((await check(keys[1])).why, 'not_there', 'the others go on');
    same(openseaAsked(), 69, 'whoever is refused costs nothing');
    clock = Math.ceil(clock / H) * H; await codeFor(keys[0], W1);
    same(await go(keys[0], 9), [60, 'tomorrow', 429], 'and in a day');
    clock += H; await codeFor(keys[0], W1);
    same((await check(keys[0])).why, 'tomorrow');
    same((await rows("select n from ww_counts where what = 'check day' and who = '*'"))[0].n, 129);
    await rows("update ww_counts set n = 5000 where what = 'check day' and who = '*'");
    await codeFor(keys[2], W1);
    openseaAsked();
    const r = await check(keys[2]);
    same([r.status, r.why, openseaAsked()], [429, 'tomorrow', 0], 'everybody together, in a day');
    clock = Math.ceil(clock / DAY) * DAY;
    await codeFor(keys[0], W1);
    same((await check(keys[0])).why, 'not_there', 'and then it begins again');
});

await test('limits: codes and looks ask the indexer, so there are only so many of them too', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1]);
    const x = await signIn(a), y = await signIn(b);
    clock = Math.ceil(clock / H) * H;
    indexerAsked();
    let n = 0;
    for (; n < 90; n++) { if (n % 15 === 0) clock += M; if ((await codeFor(x, W1)).why === 'too_often') break; }
    same([n, indexerAsked()], [30, 30], 'one player, in an hour');
    clock += M;
    for (n = 0; n < 90; n++) if ((await call('wallet_look', { key: y })).why === 'too_often') break;
    same(n, 60);
    await prove(y, W1);
    clock += H;
    await rows("insert into ww_counts (what, who, slot, n) values ('indexer', '*', $1, 40)", [new Date(Math.floor(clock / M) * M).toISOString()]);
    w.wallets.get(W1)!.whales = [1, 2];
    indexerAsked();
    same([(await call('wallet_look', { key: y })).own.wallets[0].whales, indexerAsked()], [[1], 0], 'forty questions a minute for everybody: the last answer counts until then');
    clock += M;
    same((await call('wallet_look', { key: y })).own.wallets[0].whales, [1, 2]);
});

await test('limits: one player can not use up all questions to the indexer', async () => {
    await fresh(); await only_(true);
    wallet(W1, Array.from({ length: 200 }, (_, n) => n)); wallet(W2, [7777]);     /* ten pages, and one */
    const x = await signIn(a), y = await signIn(b);
    clock = Math.ceil(clock / H) * H;
    same((await prove(x, W1)).own.wallets[0].whales.length, 200);
    await logged(async () => { for (let n = 0; n < 40; n++) { clock += 61 * S; same((await call('wallet_look', { key: x })).own.wallets[0].whales.length, 200, 'the last list counts until then'); } });
    same(await used('indexer hour', a.id), 120, 'enough to look eleven times');
    indexerAsked(); clock += 61 * S;
    same([(await call('wallet_look', { key: x })).status, indexerAsked()], [200, 0], 'and then no more in this hour');
    same((await prove(y, W2)).own.wallets, [has(W2, [7777])], 'the others don’t notice');
    clock += H;
    await call('wallet_look', { key: x });
    same(indexerAsked(), 11, 'and in the next one it goes on');
});

await test('limits: nobody keeps a sold whale by using up their questions', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1, 2]);
    const x = await signIn(a);
    await prove(x, W1);
    const inside = await into(a, x, 2);
    w.wallets.get(W1)!.whales = [1];
    clock += H + 1;
    await rows("insert into ww_counts (what, who, slot, n) values ('indexer hour', $1, $2, 120)", [a.id, new Date(Math.floor(clock / H) * H).toISOString()]);
    await logged(async () => same((await call('wallet_look', { key: x })).own.wallets[0].whales, [1, 2], 'what they ask for themselves has to wait'));
    const before = await used('indexer hour', a.id);
    same([(await beat(inside)).why, await used('indexer hour', a.id)], ['whale_first', before], 'at the door and in town we look all the same, and that doesn’t count for them');
});

await test('limits: what we look up ourselves is free for the player, so it happens once a minute', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1, 2]);
    const key = await signIn(a), asked = () => w.indexer.asked.splice(0).length;
    await prove(key, W1);
    const x = await into(a, key, 1);
    clock = Math.ceil((clock + H) / M) * M + S; asked();
    w.indexer.mood = async () => { await new Promise((ok) => setTimeout(ok, 20)); return null; };
    const all = await Promise.all(Array.from({ length: 40 }, () => beat(x)));
    same([all.filter((r) => r.status === 200).length, asked()], [40, 2], 'forty signs of life at once, just when the wallet is due: how old its news are, and the wallet');
    same((await rows('select looked_at from ww_wallets'))[0].looked_at.getTime(), clock);
    w.indexer.mood = 'down';
    clock += H + 6 * M; asked();
    await logged(async () => {
        const many = async () => { for (let n = 0; n < 3; n++) same((await call('enter', { key })).status, 200, 'the last list counts'); return asked(); };
        same(await many(), 1, 'also when there was no answer');
        clock += M;
        same(await many(), 1, 'and a minute later it tries again');
        clock += 2 * DAY;
        await rows("insert into ww_counts (what, who, slot, n) values ('ours', $1, $2, 1)", [a.id, new Date(Math.floor(clock / M) * M).toISOString()]);
        same([(await call('enter', { key: await signIn(a) })).why, asked()], ['whale_first', 0], 'a list that is too old is over, also when it wasn’t our turn to look');
    });
});

await test('limits: one home with IPv6 is one network', async () => {
    await fresh();
    for (let i = 0; i < 20; i++) await guess({ ip: '2001:db8:1:' + (i * 13).toString(16) + ':' + i.toString(16) + '::' + (i + 1).toString(16) });
    for (const ip of ['2001:db8:1:2::ffff', '2001:db8:1::5', '2001:DB8:1:ffff:1:2:3:4']) same((await guess({ ip })).why, 'slow_down', ip);
    same((await guess({ ip: '2001:db8:2:2::1' })).why, 'old_login');
});

await test('limits: a made-up address in front does not help when Cloudflare names the real one', async () => {
    await fresh();
    const go = async (ip: string, cf: string) => (await guess({ ip, cf })).why;
    for (let i = 0; i < 20; i++) same(await go('10.9.8.' + i + ', 198.51.100.20', '198.51.100.20'), 'old_login');
    same(await go('10.9.8.77, 198.51.100.20', '198.51.100.20'), 'slow_down');
    same(await go('198.51.100.21', '198.51.100.21'), 'old_login', 'the neighbour is somebody else');
    /* the programs that run at Cloudflare itself all have this one address: together they are one network, whatever they make up */
    clock += M;
    for (let i = 0; i < 20; i++) same(await go('10.1.1.' + i + ', 2a06:98c0:3600::103', '2a06:98c0:3600::103'), 'old_login');
    same(await go('10.1.1.77, 2a06:98c0:3600::103', '2a06:98c0:3600::103'), 'slow_down', 'a program at Cloudflare');
    /* an address that the request did not come through is nobody's */
    clock += M;
    for (let i = 0; i < 25; i++) same(await go('10.1.2.' + i, '192.0.2.1'), 'old_login', 'not on the way ' + i);
    /* and an empty piece is no address, also when Cloudflare names none */
    clock += M;
    for (let i = 0; i < 20; i++) await go('198.51.100.30, ', '');
    same(await go('198.51.100.30', ''), 'slow_down', 'the first one still counts');
    /* without a way there is only the one that Cloudflare names */
    clock += M;
    for (let i = 0; i < 20; i++) await guess({ ip: null, cf: '198.51.100.50' });
    same([(await guess({ ip: null, cf: '198.51.100.50' })).why, (await guess({ ip: null, cf: '198.51.100.51' })).why], ['slow_down', 'old_login']);
});

await test('limits: made-up addresses do not help, and a flood from everywhere stops before the database', async () => {
    await fresh();
    for (let i = 0; i < 20; i++) await guess({ ip: '9'.repeat(200) + i });
    same((await guess({ ip: '9'.repeat(200) + 'x' })).why, 'slow_down', 'an address is never that long: the end does not count');
    clock += M;
    let n = 0, asked = 0;
    const rpc = client.rpc;
    client.rpc = (...x) => { asked++; return rpc.apply(client, x); };
    try { for (; n < 9000; n++) if ((await call('nothing', {}, { ip: '10.' + (n >> 16) + '.' + (n >> 8 & 255) + '.' + (n & 255) })).why === 'busy') break; } finally { client.rpc = rpc; }
    yes(n >= 2000 && n < 9000, 'stopped after ' + n);
    same(asked, 0);
});

await test('limits: a request that never ends is not read to the end', async () => {
    await fresh();
    let sent = 0;
    const body = new ReadableStream({ pull(c) { sent++; if (sent > 5000) c.close(); else c.enqueue(new Uint8Array(1024).fill(97)); } });
    const res = await handle(new Request('https://x.test/', { method: 'POST', headers: { origin: SITE }, body, duplex: 'half' } as Any));
    same(res.status, 413);
    yes(sent < 40, 'read ' + sent + ' KB');
});

await test('what is over is thrown away once in an hour, and nothing else', async () => {
    await fresh();
    const x = await into(a), idle = await signIn(b, { isNew: true }), named = await signIn(c);
    await call('sign_out', { key: named });
    await guess();
    clock += 25 * H;
    await signIn(person('sweeper'));
    same((await rows('select player from ww_seats')).length, 0, 'a place without a sign of life for a day');
    same([(await rows("select count(*)::int as n from ww_counts where slot < $1", [new Date(clock - 2 * H).toISOString()]))[0].n, (await call('enter', { key: x.key })).status], [0, 200], 'the visit goes on');
    clock += 6 * DAY;
    await signIn(person('sweeper2'));
    same([(await call('enter', { key: idle })).why, (await rows('select 1 from ww_visits where player = any($1)', [[a.id, b.id]])).length], ['signed_out', 0], 'after seven days the visits are over');
    same(await count('ww_players'), 5, 'the players stay');
    clock += 31 * DAY;
    await signIn(person('sweeper3'));
    same((await rows('select handle from ww_players order by handle')).map((p) => p.handle), ['anna.sea', 'coralie', 'sweeper', 'sweeper2', 'sweeper3'], 'but whoever never picked a name is forgotten after 30 days');
});

await test('codes that are over are thrown away, what counts for a day stays a day, and with a player their wallets go', async () => {
    await fresh(); await only_(true);
    wallet(W1, [1]); wallet(W2, [2]);
    const x = await signIn(a, { isNew: true });
    await prove(x, W1); await codeFor(x, W2);
    clock += 3 * H; await guess();
    same([await count('ww_codes'), await count('ww_wallets'), (await rows('select what from ww_counts order by what')).map((o) => o.what)], [0, 1, ['check day', 'check day', 'sign_in', 'sign_in', 'sign_in hour']]);
    clock += 25 * H; await guess();
    same((await rows("select 1 from ww_counts where what = 'check day'")).length, 0);
    clock += 31 * DAY; await guess();
    same([await count('ww_players'), await count('ww_wallets')], [0, 0]);
});

await test('what is over is thrown away also when nobody gets in', async () => {
    await fresh();
    await into(a);
    clock += 25 * H;
    await guess();
    same([await count('ww_seats'), (await rows('select count(*)::int as n from ww_counts where slot < $1', [new Date(clock - 2 * H).toISOString()]))[0].n], [0, 0]);
});

await test('only our own pages may ask, and only in the right form', async () => {
    await fresh();
    for (const origin of [null, 'null', 'https://evil.test', 'http://ssow-fan-site.vercel.app', 'https://ssow-fan-site.vercel.app.evil.test', 'https://x.ssow-fan-site.vercel.app']) same((await call('login', {}, { origin })).status, 403, String(origin));
    const raw = async (init: RequestInit) => { const r = await handle(new Request('https://x.test/', { headers: { origin: SITE }, ...init })); return [r.status, r.headers.get('access-control-allow-origin')]; };
    same(await raw({ method: 'OPTIONS' }), [204, SITE]);
    same(await raw({ method: 'GET' }), [405, SITE]);
    same(await raw({ method: 'POST', body: 'not json' }), [400, SITE]);
    same(await raw({ method: 'POST', body: '[]' }), [400, SITE]);
    same(await raw({ method: 'POST', body: JSON.stringify({ action: 'login', more: 'x'.repeat(20000) }) }), [413, SITE]);
    same(await raw({ method: 'POST', body: '{"action":"constructor"}' }), [400, SITE]);
    same((await handle(new Request('https://x.test/', { method: 'OPTIONS', headers: { origin: 'https://evil.test' } }))).headers.get('access-control-allow-origin'), null);
});

/* ---------- usernames, the whole way ---------- */

await test('usernames: pick one, and it is there on every device and with every whale', async () => {
    await fresh();
    const g = await guest(a), r = await name(g, '  Deez ');
    same([r.status, r.you], [200, { name: 'Deez', hidden: false, badge: false, next: null, fix: clock + H }]);
    const x = await into(a, g.key);
    same((await into(a, await signIn(a), 2)).you.name, 'Deez');
    same((await into(a, x.key, 3)).you.name, 'Deez');
});

await test('usernames: none that looks like a link or a wallet', async () => {
    await fresh(); const x = await guest(a);
    for (const bad of ['ssow-claim.xyz', 'claim-ssow.com', 'discord.gg-abc', 'opensea.io', 'champ.eth', 'Whale.us', '0x7a5e1bc04d9f3a', '0X7A5E1', 'Mr.Whale']) { const r = await name(x, bad); same([r.status, r.why, /link/.test(r.error), r.ideas.length], [400, 'link', true, 3], bad); yes(r.ideas.every((i: string) => !/\.\S/.test(i)), 'the ideas: ' + r.ideas); }
    for (const bad of ['evilmint .xyz', 'evilmint. xyz', 'evil . com', 'evil dot com', 'evil_dot_com', 'evil-dot-com', 'Evil Dot C0m', 'evil .eth', 'evil .trading', 'www evil com', 'discord gg x7Kq9', 'Disc0rd GG abc', 'dc gg x7Kq9', 'discord com abc', 'bit ly 3xYz', 't me evil']) { const r = Names.check(bad, []) as Any; same(r.why, 'link', bad); yes(Names.ideas(bad, []).every((i) => 'name' in Names.check(i, [])), bad); }
    for (const good of ['Polka Dot', 'dot dot dot', 'Dot', 'Com Port', 'Discordia', 'GG WP', 'gg', 'Info Desk', 'St. Nick', 'A. Santos', 'Ma. Teresa', 'Jose M.', 'T.J.', 'So Me', 'Me Too', 'T Rex', 'Bit Lyrical', 'Sea_Lion']) same('name' in Names.check(good, []), true, good);
    for (const good of ['Mr. Whale', 'J. R. Whale', 'Whale v2.0', 'Whale.', '0xWhale']) same('name' in Names.check(good, []), true, good);
    same(Names.check('champ.eth', [], true), { name: 'champ.eth' }, 'the owner may give it');
});
await test('usernames: every name once, and capitals make no difference', async () => {
    await fresh();
    const x = await guest(a), y = await guest(b), z = await guest(c);
    await name(x, 'Deez');
    for (const [n, why, part] of [['Deez', 'taken', '“Deez”'], ['deez', 'taken', '“deez”'], ['DEEZ', 'taken', '“DEEZ”'], ['D33z', 'close', '“Deez”'], ['De-ez', 'close', '“Deez”']]) {
        const r = await name(y, n);
        same([r.status, r.why, r.error.includes(part), r.ideas.length], [409, why, true, 3], n);
        same(r.you, undefined);
    }
    const r = await name(y, 'deez');
    same((await name(y, r.ideas[0])).status, 200, 'an idea can be taken: ' + r.ideas[0]);
    yes(!(await name(z, 'deez')).ideas.includes(r.ideas[0]), 'and then it is no idea any more');
    same((await rows('select name from ww_players where name is not null')).length, 2);
});

await test('usernames: every reason comes with three free ideas, and nothing wrong is kept', async () => {
    await fresh();
    const x = await guest(a);
    for (const [n, why] of [['D', 'short'], ['', 'short'], [undefined, 'short'], [{ a: 1 }, 'short'], ['a'.repeat(17), 'long'], ['Deez!', 'signs'], ['5915', 'letter'], ['fuck', 'rude'], ['Champ', 'reserved'], ['Ch4mp', 'reserved'], ['Mod Mike', 'reserved']] as Any[]) {
        const r = await name(x, n);
        same([r.status, r.why, r.ideas.length, new Set(r.ideas).size], [400, why, 3, 3], String(n));
    }
    same(await rows('select name, first_at from ww_players'), [{ name: null, first_at: null }]);
});

await test('usernames: once in 7 days, by the clock of the server', async () => {
    await fresh();
    const g = await guest(a);
    await name(g, 'Deez');
    const x = await into(a, g.key);
    clock += H;
    let r = await name(x, 'Santa');
    same([r.status, r.why, r.next, r.error, r.ideas], [409, 'early', START + 7 * DAY, 'You can change your name again in 7 days.', undefined]);
    same((await beat(x)).you, { name: 'Deez', hidden: false, badge: false, next: START + 7 * DAY, fix: null });
    clock = START + 4 * DAY;
    r = await call('name', { ...x, name: 'Santa', now: START + 30 * DAY, at: 0 });
    same([r.why, r.error], ['early', 'You can change your name again in 3 days.'], 'what the page says about the time does not matter');
    clock = START + 7 * DAY - 1;
    same((await name(x, 'Santa')).why, 'early');
    clock += 1;
    const y = await into(a);
    same((await name(y, 'Santa')).you, { name: 'Santa', hidden: false, badge: false, next: clock + 7 * DAY, fix: null });
    clock += M;
    same((await name(y, 'Claus')).why, 'early', 'and now 7 days again, without another hour for typos');
    same((await name(y, 'Santa')).why, 'same');
});

await test('usernames: in the first hour typos can be fixed, five times', async () => {
    await fresh();
    const x = await guest(a);
    await name(x, 'Captian');
    clock += 59 * M;
    same((await name(x, 'Captain')).you, { name: 'Captain', hidden: false, badge: false, next: null, fix: START + H });
    for (const n of ['Captain A', 'Captain B', 'Captain C', 'Captain D']) same((await name(x, n)).status, 200, n);
    const r = await name(x, 'Captain E');
    same([r.why, r.next], ['early', START + 59 * M + 7 * DAY], 'the sixth one has to wait');
    same((await name(await guest(b), 'Captain B')).status, 200, 'a typo does not keep a name from others');
    same(await rows('select name from ww_old_names'), []);
    await fresh();
    const y = await guest(a);
    await name(y, 'Captian');
    clock += 60 * M;
    same((await name(y, 'Captain')).why, 'early', 'after an hour it is over');
});

await test('usernames: an old name rests for 30 days, but you can have your own back', async () => {
    await fresh();
    let x: Inside = await guest(a), y: Inside = await guest(b);
    await name(x, 'Deez');
    clock += 7 * DAY;
    [x, y] = [await into(a), await guest(b)];
    same((await name(x, 'Santa')).status, 200);
    const changed = clock;
    clock += 2 * DAY;
    const r = await name(y, 'd33z');
    same([r.status, r.why, r.error, r.ideas.length], [409, 'resting', 'Somebody was called “Deez” until a short while ago. That name is free again in 28 days.', 3]);
    clock = changed + 7 * DAY;
    x = await into(a);
    same((await name(x, 'Deez')).status, 200, 'back again');
    same((await rows("select name from ww_old_names")).map((o) => o.name), ['Santa'], 'now the other one rests');
    clock = changed + 7 * DAY + 30 * DAY - 1;
    y = await guest(b);
    same((await name(y, 'Santa')).why, 'resting');
    clock += 1;
    same((await name(y, 'Santa')).status, 200, 'after 30 days it is free for everybody');
});

await test('usernames: whose name was taken away is out at once, and back in with a new one', async () => {
    await fresh();
    const g = await guest(a);
    await name(g, 'Bad Word');
    const x = await into(a, g.key);
    await rows('select ww_admin_reset($1, $2)', [a.id, 'Bad Word']);
    same((await beat(x)).why, 'name_again');
    same(await count('ww_seats'), 0, 'the place is free');
    same((await call('enter', { key: x.key })).why, 'name_again');
    same((await name(g, 'Santa')).status, 200);
    same((await into(a, g.key)).you.name, 'Santa');
});

/* ---------- the admin page ---------- */

const login = async (pw = PASSWORD, ip = '192.0.2.1') => await call('admin_login', { password: pw }, { ip });
const admin = async (action: string, body = {}) => { const pass = (await login()).pass; return await call(action, { pass, ...body }); };

await test('admin: its own password, few tries, and a pass for two hours', async () => {
    await fresh();
    const r = await login();
    same([r.status, r.expires], [200, clock + 2 * H]);
    same((await call('admin_town', { pass: r.pass })).status, 200);
    for (const pass of [undefined, '', r.pass.slice(0, -1) + (r.pass.endsWith('A') ? 'B' : 'A'), (Number(r.pass.split('.')[0]) + 1) + '.' + r.pass.split('.')[1], { a: 1 }]) same((await call('admin_town', { pass })).status, 401);
    for (let n = 0; n < 5; n++) same((await login('wrong')).status, 401);
    same((await login()).status, 429, 'after five wrong ones not even the right one, for this hour');
    same((await login(PASSWORD, '192.0.2.2')).status, 200, 'from another network it still works');
    for (let n = 0; n < 60; n++) await login('wrong', '192.0.2.' + (50 + n));
    same((await login(PASSWORD, '192.0.2.200')).status, 200, 'a stranger with a few networks can not keep the owner out');
    await fill('admin', 600);
    same((await login(PASSWORD, '192.0.2.201')).status, 429, 'six hundred wrong ones from everywhere');
    clock += H;
    same((await login()).status, 200);
    clock += H + 1;
    same((await call('admin_town', { pass: r.pass })).status, 401, 'the pass is over');
    const s = await login();
    password = 'another long password';
    same((await call('admin_town', { pass: s.pass })).status, 401, 'a new password ends all passes');
    for (const none of [undefined, '', 'short']) { password = none; same((await login(none ?? '')).status, 503); }
});

await test('admin: nothing works without the pass', async () => {
    await fresh();
    for (const action of ['admin_town', 'admin_close', 'admin_find', 'admin_names', 'admin_hide', 'admin_reset', 'admin_give', 'admin_badge', 'admin_list', 'admin_list_add', 'admin_list_drop', 'admin_unban', 'admin_check', 'admin_together', 'admin_tester', 'admin_chat', 'admin_snow', 'admin_quiet', 'admin_reports', 'admin_report_drop']) same((await call(action, { id: a.id, name: 'x' })).status, 401, action);
});

await test('admin: find a player by the number of the whale, also when several have the same', async () => {
    await fresh();
    Object.assign(a, { global_name: 'Anna', nick: 'Anna of the Sea' });
    await name(await guest(a), 'Deez'); await name(await guest(b), 'Santa'); await name(await guest(c), 'Tita Tide');
    await into(a, undefined, 7); clock += S; await into(b, undefined, 7); await into(c, undefined, 8);
    let r = await admin('admin_find', { whale: 7 });
    same([r.total, r.rows.map((x: Any) => x.name).sort()], [2, ['Deez', 'Santa']]);
    const row = r.rows.find((x: Any) => x.name === 'Deez');
    same(row, { id: a.id, discord: { name: 'anna.sea', shown: 'Anna', nick: 'Anna of the Sea' }, name: 'Deez', hidden: false, badge: false, quiet: null, tester: false, whale: 7, verified: false, wallets: 0, changed: START, seen: START, checked: START, here: true });
    clock += 13 * M;
    r = await admin('admin_find', { whale: 8 });
    same(r.rows.map((x: Any) => [x.name, x.here]), [['Tita Tide', false]], 'twelve minutes without a sign of life: not in town any more');
    same((await admin('admin_find', { whale: 9 })).rows, []);
});

await test('admin: find a player by the name in town or at Discord, also before they have picked a name', async () => {
    await fresh();
    await name(await guest(a), 'Deez'); await name(await guest(b), 'Santa');
    Object.assign(c, { global_name: 'Cora 🐋', nick: 'The Great Reef' });
    await guest(c);
    const find = async (text: string) => (await admin('admin_find', { name: text })).rows.map((x: Any) => x.name ?? x.discord.name);
    for (const typed of ['eez', 'DEEZ', 'd33z', 'De ez', 'anna.sea', '@anna.sea', 'ANNA', ' anna ']) same(await find(typed), ['Deez'], typed);
    for (const typed of ['coralie', 'cora 🐋', 'great reef']) same(await find(typed), ['coralie'], typed);
    for (const typed of ['%', '_', 'nobody here']) same(await find(typed), [], typed);
    same((await admin('admin_find', { id: c.id })).rows.map((x: Any) => x.discord.name), ['coralie'], 'by the number of the Discord account');
    same((await admin('admin_find', { id: '700000000000009999' })).rows, []);
    await rows("update ww_players set name = 'ТОМАТ', name_read = $1, name_look = $2 where discord = $3", [Names.keys('ТОМАТ').read, Names.keys('ТОМАТ').look, b.id]);
    same(await find('TOMAT'), ['ТОМАТ'], 'what it looks like is enough');
    same((await admin('admin_names')).rows.map((x: Any) => x.name).sort(), ['Deez', 'ТОМАТ'], 'the list of all names has only players with one');
    for (const odd of [{}, { whale: 10000 }, { whale: 'x' }, { name: '' }, { name: '@' }, { name: 'x'.repeat(50) }, { id: 5 }, { id: 'anna' }]) same((await admin('admin_find', odd)).status, 400, JSON.stringify(odd));
    Object.assign(c, { username: 'new.reef' });
    await signIn(c);
    same([await find('coralie'), await find('new.reef')], [[], ['T' + c.id.slice(-8)]], 'a new name at Discord counts from the next login on');
});

await test('admin: the account with that very username comes first, whatever others call themselves', async () => {
    await fresh();
    await guest(c);
    for (const n of ['Coral One', 'Coral Two', 'Coral Six']) { clock += M; await name(await guest(person('poser.' + n.slice(6).toLowerCase(), [APP.role], { global_name: 'coralie', nick: '@coralie' })), n); }
    for (const typed of ['coralie', '@coralie', ' CORALIE ']) { const r = await admin('admin_find', { name: typed }); same([r.total, r.rows[0].id], [4, c.id], typed); }
});

await test('admin: hide a name, and show it again', async () => {
    await fresh();
    await name(await guest(a), 'Deez');
    const x = await into(a);
    same((await admin('admin_hide', { id: a.id, hidden: true })).status, 200);
    same((await beat(x)).you.hidden, true);
    clock += 7 * DAY;
    same((await name(await into(a), 'Santa')).you.hidden, true, 'a new name stays hidden until somebody has looked at it');
    same((await admin('admin_hide', { id: a.id, hidden: false })).status, 200);
    same((await into(a)).you.hidden, false);
    same((await admin('admin_hide', { id: b.id, hidden: true })).status, 404);
});

await test('admin: take a bad name away: the player picks a new one, and nobody can use the old one', async () => {
    await fresh();
    const x = await guest(a);
    await name(x, 'Bad Word');
    clock += 2 * H;
    same((await admin('admin_reset', { id: a.id })).status, 400, 'it has to say which name');
    const other = await admin('admin_reset', { id: a.id, name: 'Another' });
    same([other.status, other.why], [409, 'changed'], 'the player was faster and has a new name');
    same((await admin('admin_reset', { id: a.id, name: 'Bad Word' })).status, 200);
    const again = await name(x, 'badword');
    same([again.why, again.error, again.ideas.length], ['banned', 'The name “badword” can’t be used here.', 3]);
    same((await name(await guest(b), 'Bad Word')).why, 'banned');
    same((await name(x, 'Santa')).status, 200, 'without waiting 7 days');
    const list = (await admin('admin_list')).banned;
    same(list.map((o: Any) => o.name), ['Bad Word']);
    same((await admin('admin_unban', { id: list[0].id })).status, 200);
    same((await name(await guest(b), 'Bad Word')).status, 200, 'allowed again');
    same((await admin('admin_reset', { id: c.id, name: 'x' })).status, 404);
});

await test('admin: give a reserved name to the right player, with the gold badge', async () => {
    await fresh();
    const g = await guest(a), y = await guest(b);
    same((await admin('admin_give', { id: a.id, name: 'Champ', badge: true })).status, 200);
    same((await into(a, g.key)).you, { name: 'Champ', hidden: false, badge: true, next: START + 7 * DAY, fix: null }, 'there before the first walk');
    same((await name(y, 'Champ')).why, 'reserved');
    const r = await admin('admin_give', { id: b.id, name: 'Ch4mp', badge: false });
    same([r.status, r.error], [409, '“Ch4mp” looks too much like “Champ”, and somebody already has that name.']);
    same((await admin('admin_give', { id: b.id, name: 'x', badge: false })).status, 400);
    same((await admin('admin_give', { id: 'nobody', name: 'Doc', badge: false })).status, 400);
    same((await admin('admin_give', { id: c.id, name: 'Doc', badge: false })).status, 404, 'only to somebody who has logged in once');
    clock += 7 * DAY;
    same((await name(await into(a), 'Santa')).you, { name: 'Santa', hidden: false, badge: true, next: clock + 7 * DAY, fix: null }, 'the badge belongs to the player');
    same((await admin('admin_badge', { id: a.id, badge: false })).status, 200);
    same((await into(a)).you.badge, false);
    same((await admin('admin_give', { id: b.id, name: 'Champ', badge: true })).status, 200, 'a resting name can be given by the owner');
    same((await into(b)).you.name, 'Champ');
});

await test('admin: the list of reserved names', async () => {
    await fresh();
    await name(await guest(a), 'Santa');
    await into(a);
    same((await admin('admin_list')).list, [...LIST].sort((x, y) => x.name.toLowerCase() < y.name.toLowerCase() ? -1 : 1));
    const r = await admin('admin_list_add', { name: '5anta', inside: true });
    same([r.status, r.who], [200, [{ name: 'Santa', whale: 1 }]], 'and it says who has such a name already');
    const y = await guest(b);
    same([(await name(y, 'Santa')).why, (await name(y, 'Little Santa')).why], ['reserved', 'reserved']);
    same((await admin('admin_list_drop', { name: '5anta' })).status, 200);
    same((await name(y, 'Little Santa')).status, 200);
    same((await admin('admin_list_add', { name: '<b>', inside: false })).status, 400);
});

await test('admin: the emergency switch, and who is in town', async () => {
    await fresh();
    const x = await into(a);
    await guest(b);
    let t = await admin('admin_town');
    same([t.closed, t.check, t.here, t.names, t.players], [null, null, 1, 1, 2]);
    same((await admin('admin_close', { closed: true })).status, 200);
    same((await beat(x)).why, 'closed');
    t = await admin('admin_town');
    same(t.closed, clock);
    same((await admin('admin_close', { closed: false })).status, 200);
    same((await beat(x)).status, 200);
});

await test('admin: the switch for checked whales, off until the owner turns it on', async () => {
    await fresh();
    wallet(W1, [7]);
    const x = await into(a, undefined, 7);
    same((await admin('admin_town')).check, null);
    let r = await admin('admin_check', { on: true });
    same([r.status, (await admin('admin_town')).check], [200, clock]);
    same([(await beat(x)).why, (await prove(x.key, W1)).status, (await call('enter', { key: x.key })).status], ['whale_first', 200, 200]);
    r = await admin('admin_find', { whale: 7 });
    same(r.rows.map((o: Any) => [o.verified, o.wallets]), [[true, 1]]);
    yes(!JSON.stringify(r).includes(W1), 'not even the owner sees the wallet itself');
    r = await admin('admin_check', { on: false });
    same([r.status, (await admin('admin_town')).check], [200, null]);
    same((await call('enter', { key: await signIn(b), whale: 8 })).status, 200);
});

await test('admin: the switch can not go on while something for it does not work, but always off', async () => {
    await fresh();
    const tries = async () => { let r: Any; const log = await logged(async () => { r = await admin('admin_check', { on: true }); }); yes(!/0x[0-9a-f]{40}/.test(log + r.error), log); return [r.status, r.why, r.error]; };
    key = undefined;
    let [status, why, error] = await tries();
    same([status, why, (await admin('admin_town')).check], [409, 'not_ready', null]);
    yes(/OPENSEA_API_KEY/.test(error) && !/INDEXER/.test(error), error);
    key = KEY; w.indexer.mood = 'down'; restart();
    [status, why, error] = await tries();
    yes(status === 409 && /WORLD_INDEXER_USER/.test(error) && !/OPENSEA/.test(error), error);
    w.indexer.mood = 'good'; w.opensea.mood = 'down'; restart();
    [status, why, error] = await tries();
    yes(status === 409 && /OpenSea doesn’t answer/.test(error), error);
    w.opensea.mood = 'good';
    same((await admin('admin_check', { on: true })).status, 200);
    w.opensea.mood = w.indexer.mood = 'down';
    same((await admin('admin_check', { on: false })).status, 200);
});

/* ---------- what others get to know ---------- */

await test('no answer to a player says anything about another one', async () => {
    await fresh();
    Object.assign(a, { global_name: 'Anna Secret', nick: 'Nick Secret' });
    await name(await guest(a), 'Deez');
    const x = await into(a, undefined, 4711), y = await into(b, undefined, 4711), from = replies.length;
    await beat(y); await name(y, 'Deez'); await name(y, 'D33z'); await call('beat', { key: y.key, ticket: x.ticket }); await logIn(b); await call('enter', { key: y.key });
    const text = replies.slice(from).map((r) => r.text).join('\n');
    for (const secret of [a.id, 'anna.sea', 'Anna Secret', 'Nick Secret', x.key, x.ticket!]) yes(!text.includes(secret), 'it says ' + secret);
    const wrong = replies.filter((r) => !r.action.startsWith('admin_') && r.action !== 'login' && /\d{15,}/.test(r.text.replace(/"(key|ticket)":"\w+"|0x[0-9a-f]{40}/g, '')));
    same(wrong.slice(0, 3), [], 'and no number of a Discord account ever goes out');
    yes(replies.length > (only ? 5 : 300), 'looked at ' + replies.length);
});

/* ---------- the room where whales see each other ---------- */

const mode = async (to: string) => await run('ww_together', { p_mode: to, p_now: new Date(clock).toISOString() });
const run = async (fn: string, args: Any = {}) => { const r = await client.rpc(fn, args); if (r.error) throw new Error(r.error.message); return r.data; };
const opened = async (r: Any) => r.town && await unseal(ROOM_SECRET, 'walk', r.town.pass) as Any;
/* somebody in town with a whale that is checked */
async function checkedIn(p: Person, whale = 4203) {
    const k = await signIn(p);
    await pg.query('insert into ww_wallets (wallet, player, at, whales, looked_at) values ($1, $2, $3, $4, $3)', ['0x' + p.id.slice(-8).padStart(40, '0'), p.id, new Date(clock), [whale]]);
    const r = await call('enter', { key: k, whale });
    return { key: k, ticket: r.ticket, r };
}

await test('room: off gives nobody a pass, and it begins with off', async () => {
    await fresh();
    const x = await checkedIn(a);
    same([x.r.status, x.r.town, (await call('beat', x)).town, (await admin('admin_town')).together], [200, null, null, 'off']);
});
await test('room: everybody with a checked whale gets a pass at the door and with every beat, and only our room can read it', async () => {
    await fresh(); await mode('everybody');
    const x = await checkedIn(a), p = await opened(x.r);
    same([x.r.town.url, Object.keys(p).sort()], [ROOM, ['at', 'badge', 'name', 'quiet', 'snow', 'talk', 'tester', 'unseen', 'until', 'who', 'whale'].sort()]);
    same([p.talk, p.quiet], [false, null], 'the chat is off');
    same([p.whale, p.at, p.until, p.unseen, p.badge], [4203, clock, clock + 7 * M, false, false]);
    yes(/^[0-9a-f]{24}$/.test(p.who) && !p.who.includes(a.id), 'who is a made-up word');
    yes(!x.r.town.pass.includes('4203') && await unseal('x'.repeat(40), 'walk', x.r.town.pass) === null, 'sealed');
    clock += 5 * M;
    const q = await opened(await call('beat', x));
    same([q.who, q.until], [p.who, clock + 7 * M]);
    yes((await opened((await checkedIn(b)).r)).who !== p.who, 'somebody else is somebody else');
});
await test('room: a typed whale that nobody has checked gets no pass, also when the check is off', async () => {
    await fresh(); await mode('everybody');
    const k = await signIn(a), r = await call('enter', { key: k, whale: 5 });
    same([r.status, r.own.verified, r.town], [200, false, null]);
});
await test('room: testers only', async () => {
    await fresh(); await mode('testers');
    const x = await checkedIn(a), y = await checkedIn(b);
    same([x.r.town, y.r.town], [null, null]);
    same((await admin('admin_tester', { id: a.id, tester: true })).status, 200);
    same([(await opened(await call('beat', x))).tester, (await call('beat', y)).town], [true, null]);
    same((await admin('admin_find', { id: a.id })).rows[0].tester, true);
    same((await admin('admin_tester', { id: a.id, tester: false })).status, 200); same((await call('beat', x)).town, null);
    same((await admin('admin_tester', { id: '900000000000009999', tester: true })).status, 404);
});
await test('room: a name that the admin has hidden is not in the pass either', async () => {
    await fresh(); await mode('everybody');
    const x = await checkedIn(a); await admin('admin_hide', { id: a.id }); same((await opened(await call('beat', x))).name, 'Whale');
});
await test('room: hiding yourself, and showing yourself again', async () => {
    await fresh(); await mode('everybody');
    const x = await checkedIn(a); same(x.r.own.unseen, false);
    clock += 1; let r = await call('unseen', { key: x.key, unseen: true }); same([r.status, r.own.unseen, (await opened(r)).unseen], [200, true, true]);
    clock += 1; same((await opened(await call('beat', x))).unseen, true, 'it stays');
    clock += 1; r = await call('unseen', { key: x.key, unseen: false }); same([r.own.unseen, (await opened(r)).unseen], [false, false]);
    for (const bad of [undefined, 'yes', 1, null]) same((await call('unseen', { key: x.key, unseen: bad })).status, 400);
    same((await call('unseen', { key: 'ab'.repeat(32), unseen: true })).status, 401);
    await mode('off'); r = await call('unseen', { key: x.key, unseen: true }); same([r.status, r.own.unseen, r.town], [200, true, null], 'also while it is off');
});
await test('room: hiding and showing yourself looks into the wallets too, so a sold whale gets no pass that way', async () => {
    await fresh(); await mode('everybody'); await only_(true);
    const x = await checkedIn(a); yes(await opened(x.r), 'a pass at the door'); wallet((await rows('select wallet from ww_wallets'))[0].wallet, []);
    clock += 30 * M; yes(await opened(await call('unseen', { key: x.key, unseen: true })), 'the last look still counts');
    clock += 31 * M; same((await call('unseen', { key: x.key, unseen: false })).town, null);
});
await test('room: hiding asks Discord for the role too, gives no pass while the square is closed, and only so many an hour', async () => {
    await fresh(); await mode('everybody'); let x = await checkedIn(a); clock += 11 * M; yes(await opened(await call('unseen', { key: x.key, unseen: true })), 'with the role');
    const roles = d.people.get(a.id)!.roles; try { d.people.get(a.id)!.roles = []; clock += 11 * M; const r = await call('unseen', { key: x.key, unseen: false }); yes(r.status !== 200 && !r.town, 'without the role: ' + r.status); } finally { d.people.get(a.id)!.roles = roles; }
    await fresh(); await mode('everybody'); x = await checkedIn(a); await admin('admin_close', { closed: true }); let r = await call('unseen', { key: x.key, unseen: true }); yes(r.status !== 200 && !r.town, 'closed: ' + r.status);
    await fresh(); await mode('everybody'); x = await checkedIn(a); let n = 0; for (let i = 0; i < 80; i++) { r = await call('unseen', { key: x.key, unseen: i % 2 === 0 }); if (r.status === 200) n++; } same([n <= 60, n > 20, r.status], [true, true, 429]);
});
await test('admin: a name that is reserved later stays with whoever has it: they log in, walk and keep it', async () => {
    await fresh(); await mode('everybody'); const x = await checkedIn(a); same((await name(x, 'champlification')).status, 200);
    for (const n of ['Champ', 'Sir Champ', 'champlification']) same((await admin('admin_list_add', { name: n, inside: true })).status, 200);
    clock += 1000; const k = await signIn(a), r = await call('enter', { key: k, whale: 4203 }); same([r.status, r.you.name, (await opened(r)).name], [200, 'champlification', 'champlification']); same((await call('beat', { key: k, ticket: r.ticket })).status, 200);
    clock += 40 * DAY; const later = await call('enter', { key: await signIn(a), whale: 4203 }); same([later.status, later.you.name], [200, 'champlification'], 'also much later');
});
await test('room: when anything about it is broken or missing, you walk as before', async () => {
    await fresh(); await mode('everybody');
    const x = await checkedIn(a);
    for (const how of [{ secret: undefined }, { secret: 'too short' }, { url: undefined }, { url: 'http://not.safe' }, { url: 'nonsense' }]) { freshRoom(); Object.assign(room, how); const r = await call('beat', x); same([r.status, r.town], [200, null], JSON.stringify(how)); }
    freshRoom(); await pg.exec('alter function ww_room_pass(text, text, timestamptz) rename to ww_gone');
    try { let r: Any; const log = await logged(async () => { r = await call('beat', x); }); same([r.status, r.town], [200, null]); yes(!log.includes(a.id), log); } finally { await pg.exec('alter function ww_gone(text, text, timestamptz) rename to ww_room_pass'); }
});
await test('admin: the switch for the room: testers, everybody, off', async () => {
    await fresh();
    let r = await admin('admin_together', { mode: 'testers' });
    same([r.status, (await admin('admin_town')).together], [200, 'testers']); same(room.orders, [{ url: ROOM + '/switch', mode: 'testers', at: clock }]);
    clock += 1; r = await admin('admin_together', { mode: 'everybody' }); same([r.status, r.late, (await admin('admin_town')).together, room.orders.at(-1)], [200, false, 'everybody', { url: ROOM + '/switch', mode: 'everybody', at: clock }]);
    clock += 1; r = await admin('admin_together', { mode: 'off' }); same([r.status, r.late, (await admin('admin_town')).together, room.orders.at(-1).mode], [200, false, 'off', 'off']);
    for (const bad of [undefined, 'on', true]) same((await admin('admin_together', { mode: bad })).status, 400);
});
await test('admin: when Cloudflare doesn’t answer, the room can’t go on, but it always goes off', async () => {
    await fresh();
    for (const ask of [() => Promise.reject(new Error('away')), () => Promise.resolve(new Response(null, { status: 403 })), () => new Promise<Response>(() => { /* never */ })]) {
        room.ask = ask; const r = await admin('admin_together', { mode: 'testers' }); same([r.status, r.why, (await admin('admin_town')).together], [409, 'not_ready', 'off']);
    }
    await mode('testers'); const r = await admin('admin_together', { mode: 'off' }); same([r.status, r.late, (await admin('admin_town')).together], [200, true, 'off']);
    freshRoom(); room.secret = undefined; same((await admin('admin_together', { mode: 'testers' })).status, 409); same((await admin('admin_together', { mode: 'off' })).status, 200);
});
/* ---------- the chat: its switch, mutes and reports ---------- */

await test('chat: its switch is its own, begins with off, and goes to testers, everybody and off', async () => {
    await fresh(); await mode('testers'); const x = await checkedIn(a); await admin('admin_tester', { id: a.id, tester: true });
    const now_ = async () => [(await admin('admin_town')).chat, (await admin('admin_town')).together, (await opened(await call('beat', x)))?.talk];
    same(await now_(), ['off', 'testers', false]); let r = await admin('admin_chat', { mode: 'testers' }); same(r.status, 200); same(room.orders, [{ url: ROOM + '/switch', chat: 'testers', at: clock }]); same(await now_(), ['testers', 'testers', true]);
    clock += 1; r = await admin('admin_chat', { mode: 'everybody' }); same([r.status, r.late, room.orders.at(-1)], [200, false, { url: ROOM + '/switch', chat: 'everybody', at: clock }]); same(await now_(), ['everybody', 'testers', true]);
    clock += 1; r = await admin('admin_chat', { mode: 'off' }); same([r.status, r.late, room.orders.at(-1).chat], [200, false, 'off']); same(await now_(), ['off', 'testers', false], 'whales still see each other');
    for (const bad of [undefined, 'on', 1]) same((await admin('admin_chat', { mode: bad })).status, 400);
});
await test('chat: testers only means that others get no chat, also when they see each other', async () => {
    await fresh(); await mode('everybody'); await run('ww_chat_set', { p_mode: 'testers', p_now: new Date(clock).toISOString() }); const x = await checkedIn(a), y = await checkedIn(b); await admin('admin_tester', { id: a.id, tester: true });
    same([(await opened(await call('beat', x))).talk, (await opened(await call('beat', y))).talk], [true, false]);
});
await test('chat: without the word lists or without Cloudflare it can’t go on, but it always goes off', async () => {
    await fresh(); await mode('testers');
    room.ask = () => Promise.resolve(new Response(null, { status: 409 })); let r = await admin('admin_chat', { mode: 'testers' }); same([r.status, (await admin('admin_town')).chat], [409, 'off']); yes(/lists of bad words/.test(r.error), r.error);
    for (const status of [403, 500]) { room.ask = () => Promise.resolve(new Response(null, { status })); r = await admin('admin_chat', { mode: 'testers' }); same(r.status, 409); yes(/Cloudflare doesn’t answer/.test(r.error), r.error); }
    await run('ww_chat_set', { p_mode: 'testers', p_now: new Date(clock).toISOString() }); room.ask = () => Promise.reject(new Error('away')); r = await admin('admin_chat', { mode: 'off' }); same([r.status, r.late, (await admin('admin_town')).chat, (await admin('admin_town')).together], [200, true, 'off', 'testers']);
});
await test('snow: its switch is its own, begins with off, goes to testers, everybody and off, and the pass says it too', async () => {
    await fresh(); await mode('everybody'); const x = await checkedIn(a), y = await checkedIn(b); await admin('admin_tester', { id: a.id, tester: true });
    const now_ = async () => { const t = await admin('admin_town'); return [t.snow, t.chat, t.together, (await opened(await call('beat', x)))?.snow, (await opened(await call('beat', y)))?.snow]; };
    same(await now_(), ['off', 'off', 'everybody', false, false]); let r = await admin('admin_snow', { mode: 'testers' }); same([r.status, r.late], [200, false]); same(room.orders.at(-1), { url: ROOM + '/switch', snow: 'testers', at: clock }); same(await now_(), ['testers', 'off', 'everybody', true, false]);
    clock += 1; r = await admin('admin_snow', { mode: 'everybody' }); same([r.status, room.orders.at(-1).snow], [200, 'everybody']); same(await now_(), ['everybody', 'off', 'everybody', true, true]);
    clock += 1; r = await admin('admin_snow', { mode: 'off' }); same([r.status, r.late, room.orders.at(-1).snow], [200, false, 'off']); same(await now_(), ['off', 'off', 'everybody', false, false], 'whales still see each other');
    for (const bad of [undefined, 'on', 1]) same((await admin('admin_snow', { mode: bad })).status, 400);
});
await test('snow: without its limits or without Cloudflare it can’t go on, but it always goes off', async () => {
    await fresh(); await mode('testers'); const is = async () => (await admin('admin_town')).snow;
    room.ask = () => Promise.resolve(new Response(null, { status: 409 })); let r = await admin('admin_snow', { mode: 'testers' }); same([r.status, await is()], [409, 'off']); yes(/limits for the snowballs/.test(r.error), r.error);
    for (const status of [403, 500]) { room.ask = () => Promise.resolve(new Response(null, { status })); r = await admin('admin_snow', { mode: 'everybody' }); same([r.status, await is()], [409, 'off']); yes(/Cloudflare doesn’t answer/.test(r.error), r.error); }
    await run('ww_snow_set', { p_mode: 'testers', p_now: new Date(clock).toISOString() }); room.ask = () => Promise.reject(new Error('away')); r = await admin('admin_snow', { mode: 'off' }); same([r.status, r.late, await is()], [200, true, 'off']);
});
await test('snow: when they broke in the room, the admin page hears that they are off; when nobody answers, or while they are off, it shows what was chosen', async () => {
    await fresh(); await mode('testers'); const is = async () => { const t = await admin('admin_town'); return [t.snow, t.broke]; }; same((await admin('admin_snow', { mode: 'everybody' })).status, 200);
    room.orders.length = 0; same(await is(), ['everybody', false]); same([room.orders.length, room.orders[0].still], [1, 'everybody']);
    room.ask = () => Promise.resolve(new Response(null, { status: 410 })); same(await is(), ['off', true]); for (const status of [403, 500]) { room.ask = () => Promise.resolve(new Response(null, { status })); same(await is(), ['everybody', false]); }
    room.ask = () => Promise.reject(new Error('away')); same(await is(), ['everybody', false]); room.ask = null; same((await admin('admin_snow', { mode: 'off' })).status, 200); room.orders.length = 0; same(await is(), ['off', false]); same(room.orders.length, 0);
});
await test('snow: the new file for the database can run twice and loses nothing', async () => {
    await fresh(); await mode('everybody'); await run('ww_snow_set', { p_mode: 'testers', p_now: new Date(clock).toISOString() }); await run('ww_chat_set', { p_mode: 'everybody', p_now: new Date(clock).toISOString() }); const x = await checkedIn(a);
    await pg.exec(await Deno.readTextFile(new URL('../supabase/migrations/20270103000000_whale_world_snow.sql', import.meta.url))); const t = await admin('admin_town'), p = await opened(await call('beat', x)); same([t.snow, t.chat, t.together, p.snow, p.talk, p.quiet, p.whale], ['testers', 'everybody', 'everybody', false, true, null, 4203]);
});
await test('chat: mute for a time, ban, and let them write again; the player can still walk', async () => {
    await fresh(); await mode('everybody'); const x = await checkedIn(a), who = (await opened(x.r)).who, quiet = async () => { const r = await call('beat', x); same(r.status, 200); return (await opened(r)).quiet; }, row = async () => (await admin('admin_find', { id: a.id })).rows[0].quiet;
    for (const [time, ms] of [['hour', H], ['day', 24 * H], ['week', 7 * 24 * H]] as [string, number][]) { const r = await admin('admin_quiet', { id: a.id, time }); same([r.status, r.late, room.orders.at(-1)], [200, false, { url: ROOM + '/switch', who, quiet: clock + ms, at: clock }]); same([await quiet(), await row()], [clock + ms, clock + ms]); }
    await admin('admin_quiet', { id: a.id, time: 'hour' }); clock += H; same([await quiet(), await row()], [null, null], 'it is over by itself');
    await admin('admin_quiet', { id: a.id, time: 'ever' }); clock += 400 * 24 * H; same(await row(), 253402300799000); same(room.orders.at(-1).quiet, 253402300799000); x.key = await signIn(a); x.r = await call('enter', { key: x.key }); x.ticket = x.r.ticket; same((await opened(x.r)).quiet, 253402300799000, 'also after a new login');
    same((await admin('admin_quiet', { id: a.id, time: null })).status, 200); same([await row(), room.orders.at(-1).quiet], [null, 0]);
    for (const bad of [undefined, 'year', 5, 'constructor']) same((await admin('admin_quiet', { id: a.id, time: bad })).status, 400, String(bad)); same((await admin('admin_quiet', { id: '900000000000009999', time: 'hour' })).status, 404);
    room.ask = () => Promise.reject(new Error('away')); same((await admin('admin_quiet', { id: a.id, time: 'hour' })).late, true); same(await row(), clock + H);
});
const NUMBER = 'ab12cd34ef56';
async function talkers() {
    await fresh(); await mode('everybody'); const x = await checkedIn(a), y = await checkedIn(b), wx = (await opened(x.r)).who, wy = (await opened(y.r)).who;
    const paper = (more = {}, secret = ROOM_SECRET, kind = 'report') => seal(secret, kind, { number: NUMBER, text: 'you <b>smell</b> 🐳', said: clock - 5000, who: wx, name: 'Old Name', by: wy, at: clock, ...more });
    return { x, y, wx, wy, paper, send: async (p: Inside | Any, more = {}, secret?: string, kind?: string) => await call('report', { key: p.key, report: await paper(more, secret, kind) }) };
}
await test('chat: a reported message is there with both names and the time, once, however many report it', async () => {
    const t = await talkers(); same((await admin('admin_reports')).rows, []); let r = await t.send(t.y); same([r.status, Object.keys(r).filter((k) => !['status'].includes(k))], [200, ['ok']]); clock += 1000; same((await t.send(t.y, { at: clock })).status, 200, 'twice does no harm');
    r = await admin('admin_reports'); same([r.total, r.rows.length], [1, 1]); const m = r.rows[0], me = (await rows('select name from ww_players where discord = $1', [b.id]))[0].name; same([m.message, m.words, m.said, m.at, m.as, m.by, m.player.id], [NUMBER, 'you <b>smell</b> 🐳', clock - 6000, clock - 1000, 'Old Name', [me], a.id]);
    same((await admin('admin_town')).reports, 1); same((await admin('admin_report_drop', { message: NUMBER })).status, 200); same([(await admin('admin_reports')).total, (await admin('admin_town')).reports], [0, 0]); same((await admin('admin_report_drop', {})).status, 400);
});
await test('chat: nobody can make up a report', async () => {
    const t = await talkers(), none = async (r: Any, what: string) => same([r.status, r.why, (await rows('select 1 from ww_reports')).length], [409, 'too_late', 0], what);
    await none(await t.send(t.y, {}, 'x'.repeat(40)), 'another secret'); await none(await t.send(t.y, {}, ROOM_SECRET, 'walk'), 'a pass is no report'); await none(await t.send(t.x), 'somebody else’s'); await none(await t.send(t.y, { who: t.wy }), 'yourself'); await none(await t.send(t.y, { at: clock - 6 * M }), 'too old'); await none(await t.send(t.y, { who: 'f'.repeat(24) }), 'nobody');
    for (const bad of [undefined, 5, '', 'x'.repeat(3000), 'x'.repeat(6000), t.x.r.town.pass]) { clock += H; await none(await call('report', { key: t.y.key, report: bad }), String(bad).slice(0, 9)); } same((await call('report', { key: 'ab'.repeat(32), report: await t.paper() })).status, 401);
    await none({ ...await call('report', { key: t.y.key, report: await t.paper({ text: '' }) }) }, 'no words');
});
await test('chat: a report counts only from the player it was made for, and not while the square is closed', async () => {
    const t = await talkers(), z = await checkedIn(c, 1), paper = await t.paper(); same([(await call('report', { key: z.key, report: paper })).status, (await rows('select 1 from ww_reports')).length], [409, 0]);
    await admin('admin_close', { closed: true }); same([(await call('report', { key: t.y.key, report: paper })).status, (await rows('select 1 from ww_reports')).length], [503, 0]); await admin('admin_close', { closed: false }); same((await call('report', { key: t.y.key, report: paper })).status, 200);
});
await test('chat: 10 reports an hour and 30 a day from one player', async () => {
    const t = await talkers(); const many = async () => { let n = 0; for (let i = 0; i < 12; i++) { const r = await t.send(t.y, { number: (clock * 100 + i).toString(16).padStart(12, '0').slice(-12), at: clock }); if (r.status === 200) n++; else same([r.status, ['too_often', 'tomorrow'].includes(r.why)], [429, true]); } return n; };
    clock += 24 * H - clock % (24 * H); t.y.key = await signIn(b); same(await many(), 10); clock += H; same(await many(), 10); clock += H; same(await many(), 10); clock += H; same(await many(), 0);
});
await test('chat: reports are gone after 30 days, and with the player', async () => {
    const t = await talkers(); await t.send(t.y); clock += 30 * 24 * H; same((await admin('admin_reports')).total, 1); await run('ww_sweep', { p_now: new Date(clock).toISOString() }); same((await rows('select 1 from ww_reports')).length, 1); clock += 1; same((await admin('admin_town')).reports, 0); await run('ww_sweep', { p_now: new Date(clock).toISOString() }); same((await rows('select 1 from ww_reports')).length, 0);
    const u = await talkers(); await u.send(u.y); await pg.query('delete from ww_players where discord = $1', [a.id]); same((await rows('select 1 from ww_reports')).length, 0);
});
await test('chat: a report says nothing about the other player, and the log names nobody', async () => {
    const t = await talkers(); let r: Any; const log = await logged(async () => { r = await t.send(t.y); await t.send(t.y, { who: 'x' }); }); yes(!JSON.stringify(r).includes(a.id) && !/smell|Old Name/.test(JSON.stringify(r) + log), log);
    same((await pg.query("select has_table_privilege('anon', 'public.ww_reports', 'select') or has_table_privilege('authenticated', 'public.ww_reports', 'insert') as may")).rows, [{ may: false }]);
});
await test('chat: the new file for the database can run twice, and what the login server before it needs is still there', async () => {
    const t = await talkers(); await t.send(t.y); await pg.exec(await Deno.readTextFile(new URL('../supabase/migrations/20261228000000_whale_world_chat.sql', import.meta.url))); same((await admin('admin_reports')).total, 1); same((await rows('select ww_town_pass($1) as is', [a.id]))[0].is.whale, 4203);
});
await test('room: no stranger can call its functions of the database', async () => {
    for (const f of ['ww_snow()', 'ww_snow_set(text, timestamptz)', 'ww_chat()', 'ww_chat_set(text, timestamptz)', 'ww_room_pass(text, text, timestamptz)', 'ww_report(text, text, text, timestamptz, text, text, timestamptz)', 'ww_admin_quiet(text, timestamptz)', 'ww_admin_reports(timestamptz)', 'ww_admin_report_drop(text)', 'ww_town_pass(text)', 'ww_together(text, timestamptz)', 'ww_unseen(text, boolean)', 'ww_admin_tester(text, boolean)', 'ww_mode()']) for (const who of ['anon', 'authenticated'])
        same((await pg.query("select has_function_privilege('" + who + "', 'public." + f + "', 'execute') as may")).rows, [{ may: false }], f);
});

await pg.close();

/* ---------- the page's own copy of the words (world/gate.js) ---------- */

const page = createRequire(import.meta.url);

await test('page: it counts days, hours and minutes in the same words as the server', () => {
    const { wait } = page('../world/gate.js');
    for (const ms of [0, 1, 59999, 60000, 60001, 3599999, 3600000, 3600001, 7200000, 86399999, 86400000, 86400001, 3 * 86400000, 604800000]) same(wait(ms), Names.wait(ms), String(ms));
});

await test('page: it has friendly words for every refusal', () => {
    const { WORDS } = page('../world/gate.js'), code = Deno.readTextFileSync(new URL('../supabase/functions/whale-world/handler.ts', import.meta.url));
    const whys = [...code.slice(code.indexOf('const WORDS'), code.indexOf('export function createHandler')).matchAll(/^ {4}(\w+): '/gm)].map((m) => m[1]);
    yes(whys.length > 10, 'found only ' + whys);
    for (const why of whys) yes(typeof WORDS[why] === 'string' && WORDS[why].length > 10, why);
    const { say } = page('../world/gate.js');
    same([say('no_role'), say('constructor'), say('toString'), say(undefined)], [WORDS.no_role, WORDS.broken, WORDS.broken, WORDS.broken], 'never anything else than these words');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed) Deno.exit(1);
