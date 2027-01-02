// ============================================================
// The games' servers: what players get to know about each other.
//
//     npx deno@2 run -A tools/test-games.ts [part of a name, or 2/4: the second quarter]
//
// Whale Road from the first name to the score list, and what the
// poker tables, the pool tables and Whale 2048 show of a player.
// The real servers on a real database in memory (dev-backend.ts),
// with a pretend OpenSea. Nothing here goes to the internet.
// ============================================================

import { createRequire } from 'node:module';
import { createHandler as w2048 } from '../supabase/functions/whale-2048/handler.ts';
import { createHandler as poker } from '../supabase/functions/poker/handler.ts';
import { createHandler as pool } from '../supabase/functions/pool/handler.ts';
import { createHandler as road } from '../supabase/functions/whale-road/handler.ts';
import { makeLocalDb, migration } from './dev-backend.ts';

// deno-lint-ignore no-explicit-any
type Any = any;

const only = Deno.args[0] ?? '', share = /^(\d+)\/(\d+)$/.exec(only);
let passed = 0, failed = 0, nr = 0;
async function test(name: string, run: () => unknown) {
    if (share ? nr++ % Number(share[2]) !== Number(share[1]) - 1 : !name.includes(only)) return;
    try { await run(); passed++; console.log('ok    ' + name); } catch (e) {
        failed++;
        console.log('FAIL  ' + name + '\n        ' + String((e as Error).stack ?? e).split('\n').slice(0, 5).join('\n        '));
    }
}
/* the order of the fields does not count: the database has its own */
const sorted = (_: string, v: Any) => (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);
function same(is: unknown, should: unknown, what = '') {
    const a = JSON.stringify(is, sorted), b = JSON.stringify(should, sorted);
    if (a !== b) throw new Error((what ? what + ': ' : '') + 'is ' + a + '\n        should be ' + b);
}
function yes(is: unknown, what: string) { if (!is) throw new Error(what); }

const BOARD = '20270104000000_whale_road_board.sql';
const hex = (n: number, size = 64) => n.toString(16).padStart(size, '0');
const wallet = (n: number) => '0x' + hex(n, 40);
async function sha256(text: string) {
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

type Db = Awaited<ReturnType<typeof makeLocalDb>>;
const asker = (pg: Db['pg']) => async (sql: string, values: unknown[] = []) => (await pg.query(sql, values)).rows as Any[];
/* a server that answers like the real one, over HTTP */
const caller = (handle: (req: Request) => Promise<Response>) => async (body: Any) => {
    const r = await handle(new Request('http://server/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));
    return { status: r.status, ...(await r.json()) } as Any;
};
/* something a browser asks the database itself, without our servers */
async function asBrowser(pg: Db['pg'], sql: string) {
    await pg.exec('set role anon');
    try { return (await pg.query(sql)).rows as Any[]; } catch (e) { return 'no: ' + (e as Error).message; } finally { await pg.exec('reset role'); }
}
/* every name of a field and every value, however deep */
function inside(v: Any, out: string[] = []): string[] {
    if (Array.isArray(v)) v.forEach((x) => inside(x, out));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { out.push(k); inside(x, out); }
    else out.push(String(v));
    return out;
}

/* ---------- Whale Road: the database file, on a database in use ---------- */

/* three players by wallet and two by name, with coins, things, runs, scores and sign-ins: like before the file */
async function inUse() {
    const { pg, client } = await makeLocalDb({ before: BOARD, live: true }), q = asker(pg);
    const later = new Date(Date.now() + 9 * 86400000).toISOString();
    const people = [['Bluefin', 1, 240, 2, 0, 1, 311], ['Blubber_7', 2, 31, 0, 1, 0, 52], ['NoRunYet', 3, 25, 0, 0, 0, 0], ['GuestOne', 0, 77, 1, 1, 1, 204], ['GuestTwo', 0, 25, 0, 0, 0, 9]] as const;
    let n = 0;
    for (const [name, w, coins, shield, dash, magnet, score] of people) {
        n++;
        const id = (await q('insert into wr_players (username, wallet, guest_key_hash, coins, shield, dash, magnet) values ($1, $2, $3, $4, $5, $6, $7) returning id',
            [name, w ? wallet(w) : null, w ? null : await sha256(hex(n)), coins, shield, dash, magnet]))[0].id;
        await q('insert into wr_sessions (token_hash, player_id, expires_at) values ($1, $2, $3)', [await sha256(hex(100 + n)), id, later]);
        if (!score) continue;
        const run = (await q('insert into wr_runs (player_id, seed, sim_version, whale_id, finished_at, score, coins, ticks, suspect) values ($1, 7, 1, $2, now(), $3, 5, 900, false) returning id', [id, w ? 9000 + w : null, score]))[0].id;
        await q('insert into wr_leaderboard (player_id, username, wallet, whale_id, score, run_id, updated_at) values ($1, $2, $3, $4, $5, $6, $7)', [id, name, w ? wallet(w) : null, w ? 9000 + w : null, score, run, '2026-12-0' + n + 'T10:00:00Z']);
    }
    return { pg, client, q };
}
const KEPT = {
    players: 'select * from wr_players order by username', runs: 'select * from wr_runs order by id',
    scores: 'select player_id, username, score, run_id, updated_at from wr_leaderboard order by score desc'
};
const look = async (q: ReturnType<typeof asker>) => Object.fromEntries(await Promise.all(Object.entries(KEPT).map(async ([k, sql]) => [k, await q(sql)])));

await test('road, database: names, coins, power-ups, runs and scores stay as they are', async () => {
    const { pg, q } = await inUse(), before = await look(q);
    yes(before.players.length === 5 && before.scores.length === 4, 'there is something to keep');
    await pg.exec(await migration(BOARD));
    same(await look(q), before);
    await pg.exec(await migration(BOARD));
    same(await look(q), before, 'a second time');
});

await test('road, database: sign-ins by wallet end, the others stay', async () => {
    const { pg, q } = await inUse(), who = 'select p.username from wr_sessions s join wr_players p on p.id = s.player_id order by 1';
    same((await q(who)).map((r) => r.username), ['Blubber_7', 'Bluefin', 'GuestOne', 'GuestTwo', 'NoRunYet']);
    await pg.exec(await migration(BOARD));
    same((await q(who)).map((r) => r.username), ['GuestOne', 'GuestTwo']);
});

await test('road, database: a browser can read a name and a score, and nothing that belongs to a wallet', async () => {
    const { pg, q } = await inUse();
    await pg.exec(await migration(BOARD));
    same(await asBrowser(pg, 'select username, score from wr_leaderboard order by score desc limit 2'), [{ username: 'Bluefin', score: 311 }, { username: 'GuestOne', score: 204 }]);
    same((await asBrowser(pg, 'select score from wr_leaderboard limit 1') as Any[]).length, 1, 'what the daily check asks');
    same((await asBrowser(pg, 'select player_id, username, score, updated_at from wr_leaderboard') as Any[]).length, 4);
    for (const no of ['select * from wr_leaderboard', 'select run_id from wr_leaderboard', 'select wallet from wr_leaderboard', 'select whale_id from wr_leaderboard', 'select 1 from wr_players', 'select 1 from wr_runs', 'select 1 from wr_sessions',
        'update wr_leaderboard set score = 1', 'delete from wr_leaderboard', `insert into wr_leaderboard (player_id, username, score, run_id) values (gen_random_uuid(), 'x', 1, gen_random_uuid())`,
        `select wr_finish(gen_random_uuid(), gen_random_uuid(), 1, 1, 1, false, '{}')`]) yes(/^no: (permission denied|column .* does not exist)/.test(String(await asBrowser(pg, no))), no + ' → ' + JSON.stringify(await asBrowser(pg, no)));
    same((await q(`select column_name as c from information_schema.columns where table_name = 'wr_leaderboard' order by 1`)).map((r) => r.c), ['player_id', 'run_id', 'score', 'updated_at', 'username'], 'the columns there are');
});

await test('road, database: live updates go on, with the same four columns', async () => {
    const { pg, q } = await inUse();
    await pg.exec(await migration(BOARD));
    same((await q(`select tablename as t from pg_publication_tables where pubname = 'supabase_realtime' order by 1`)).map((r) => r.t), ['pk_public', 'pk_public_tables', 'pl_public', 'wr_leaderboard']);
    /* Supabase sends a column only when the reader may see it, and needs to read the key */
    for (const role of ['anon', 'authenticated']) {
        same((await q(`select a.attname as c from pg_attribute a where a.attrelid = 'public.wr_leaderboard'::regclass and a.attnum > 0 and not a.attisdropped and has_column_privilege($1, a.attrelid, a.attname, 'SELECT') order by 1`, [role])).map((r) => r.c), ['player_id', 'score', 'updated_at', 'username'], role);
    }
    same((await q(`select a.attname as c from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey) where i.indrelid = 'public.wr_leaderboard'::regclass and i.indisprimary`)).map((r) => r.c), ['player_id']);
});

await test('poker and pool, database: a stored game shows whales as pictures, and is the same otherwise', async () => {
    const { pg, client, q } = await inUse();
    const pic = 'https://i2c.seadn.io/a/picture.png', og = { name: 'Bluefin', avatar: { kind: 'og', id: 7313 }, image: pic, whale: 7313, sittingOut: false }, alt = { name: 'Plain', avatar: { kind: 'alt', v: 3 }, image: 'images/pfp/whale-3.svg', whale: 0, sittingOut: true };
    const table = { code: 'AAAA', version: 4, status: 'playing', players: [og, null, alt], table: { pot: 7313 } }, cup = { kind: 'tournament', code: 'BBBB', version: 9, entrants: [alt, og], tables: [] }, open = { code: 'CCCC', players: [] };
    for (const t of [table, cup, open]) await client.rpc('pk_create', { p_code: t.code, p_state: t, p_public: t });
    const match = { kind: 'match', code: 'DDDD', players: [{ name: 'Bluefin', avatar: { kind: 'og', id: 7313 }, image: pic, cue: 'house' }, null], match: null };
    await q('insert into pl_tables (code, version, state) values ($1, 1, $2)', ['DDDD', JSON.stringify(match)]);
    await q('insert into pl_public (id, code, version, data) values ($1, $2, 1, $3), ($4, $2, 1, $5)', ['DDDD:main', 'DDDD', JSON.stringify(match), 'DDDD:m0_0', JSON.stringify({ id: 'm0_0', seats: [0, 1] })]);
    const state = await q('select * from pk_tables order by code');
    for (let twice = 0; twice < 2; twice++) {
        await pg.exec(await migration(BOARD));
        const shown = (p: Any) => p && Object.fromEntries(Object.entries({ ...p, avatar: p.avatar.kind === 'og' ? { kind: 'og' } : p.avatar }).filter(([k]) => k !== 'whale'));
        same((await q('select code, version, data from pk_public order by code')), [
            { code: 'AAAA', version: 1, data: { ...table, players: [og, null, alt].map(shown) } }, { code: 'BBBB', version: 1, data: { ...cup, entrants: [alt, og].map(shown) } }, { code: 'CCCC', version: 1, data: open }]);
        same((await q('select id, version, data from pl_public order by id')), [{ id: 'DDDD:m0_0', version: 1, data: { id: 'm0_0', seats: [0, 1] } }, { id: 'DDDD:main', version: 1, data: { ...match, players: match.players.map(shown) } }]);
    }
    same(await q('select * from pk_tables order by code'), state, 'what only the server reads');
});

await test('poker and pool, database: an odd stored game stays as it is and stops nothing', async () => {
    const { pg, client, q } = await inUse();
    const odd: Any[] = [{ players: null, entrants: null }, { players: 'x' }, { players: 5 }, { players: {} }, { players: [null, 'x', 7] }, {}, { players: null, entrants: [{ name: 'A', avatar: { kind: 'og', id: 7313 }, whale: 7313 }, { name: 'B' }, { name: 'C', avatar: 'og' }] }];
    const after = [...odd.slice(0, -1), { players: null, entrants: [{ name: 'A', avatar: { kind: 'og' } }, { name: 'B' }, { name: 'C', avatar: 'og' }] }];
    for (let i = 0; i < odd.length; i++) {
        await client.rpc('pk_create', { p_code: 'ODD' + i, p_state: {}, p_public: odd[i] });
        await q('insert into pl_tables (code, version, state) values ($1, 1, $2)', ['ODD' + i, '{}']);
        await q('insert into pl_public (id, code, version, data) values ($1, $2, 1, $3)', ['ODD' + i + ':main', 'ODD' + i, JSON.stringify(odd[i])]);
    }
    for (let twice = 0; twice < 2; twice++) {
        await pg.exec(await migration(BOARD));
        for (const place of ['pk_public', 'pl_public']) same((await q('select data from ' + place + ' order by code')).map((r) => r.data), after, place);
    }
});

/* ---------- Whale Road: the server ---------- */

const Sim = createRequire(import.meta.url)('../game-sim.js');
/* the keys of somebody who walks up with an eye on the traffic: a run with a score */
function walk(seed: number) {
    const inputs: [number, string][] = [];
    let best = Sim.replay({ seed, loadout: {}, inputs });
    for (let t = 20; inputs.length < 12; t += 31 + (inputs.length % 5) * 7) {
        const next = Sim.replay({ seed, loadout: {}, inputs: [...inputs, [t, 'u']] });
        if (next.ticks <= t) break;
        inputs.push([t, 'u']);
        best = next;
    }
    return { inputs, ...best };
}
async function roadServer(data?: Awaited<ReturnType<typeof inUse>>) {
    const { pg, client } = data ?? await makeLocalDb();
    if (data) await pg.exec(await migration(BOARD));
    const call = caller(road(client)), q = asker(pg);
    return {
        pg, q, call, client,
        /* plays a run to its end, as slowly as a person */
        async play(token: string, more: Any = {}) {
            const t = await call({ action: 'start', token, loadout: {}, ...more });
            if (t.status !== 200) return t;
            const run = walk(t.seed);
            await q(`update wr_runs set started_at = now() - interval '5 minutes' where id = $1`, [t.runId]);
            return { ticket: t, run, ...(await call({ action: 'finish', token, runId: t.runId, inputs: run.inputs, clientScore: run.score })) };
        }
    };
}
const PAUSED = /signing in with a wallet is paused/, SAFE = /your name, \$CIGAR and scores are safe/;

await test('road: a wallet does not sign anybody in, known or new, with or without a name', async () => {
    const S = await roadServer(await inUse()), before = await look(S.q), signIns = await S.q('select * from wr_sessions order by 1');
    for (const body of [{ wallet: wallet(1) }, { wallet: wallet(1), username: 'Bluefin' }, { wallet: wallet(1).toUpperCase().replace('0X', '0x') }, { wallet: wallet(77) }, { wallet: wallet(77), username: 'NewName' }, { wallet: 'nonsense' }, {}, { username: 'NewName', guestKey: hex(5) }]) {
        const r = await S.call({ action: 'claim', kind: 'wallet', ...body });
        yes(r.status === 403 && PAUSED.test(r.error) && SAFE.test(r.error) && !r.token && !r.player, JSON.stringify(body) + ' → ' + JSON.stringify(r));
    }
    same([await look(S.q), await S.q('select * from wr_sessions order by 1')], [before, signIns], 'nothing is written');
});

await test('road: a wallet sent along with a name is not looked at', async () => {
    const S = await roadServer(await inUse()), r = await S.call({ action: 'claim', username: 'Newcomer', guestKey: hex(900), wallet: wallet(1) });
    same([r.status, Object.keys(r).sort(), r.player], [200, ['player', 'status', 'token'], { username: 'Newcomer', coins: 25, items: { shield: 0, dash: 0, magnet: 0 } }]);
    same((await S.q(`select wallet, coins from wr_players where username = 'Newcomer'`)), [{ wallet: null, coins: 25 }]);
});

await test('road: an old saved sign-in by wallet does nothing any more', async () => {
    const S = await roadServer(await inUse()), before = await look(S.q), id = (await S.q(`select id from wr_players where username = 'Bluefin'`))[0].id;
    const ticket = (await S.q('insert into wr_runs (player_id, seed, sim_version) values ($1, 7, $2) returning id', [id, Sim.VERSION]))[0].id;
    const tries = async (token: string, why: RegExp) => {
        for (const body of [{ action: 'me' }, { action: 'buy', item: 'shield' }, { action: 'start', loadout: { shield: true } }, { action: 'finish', runId: ticket, inputs: [[20, 'u']] }]) {
            const r = await S.call({ token, ...body });
            yes(r.status === 401 && why.test(r.error) && Object.keys(r).length === 2, body.action + ' → ' + JSON.stringify(r));
        }
    };
    await tries(hex(101), /claim your name again/);                 /* its sign-in is gone from the database */
    await S.q(`insert into wr_sessions (token_hash, player_id, expires_at) values ($1, $2, now() + interval '9 days')`, [await sha256(hex(101)), id]);
    await tries(hex(101), PAUSED);                                  /* and it would not help if it were still there */
    await S.q('delete from wr_runs where id = $1', [ticket]);
    same(await look(S.q), before, 'nothing is spent, played or changed');
});

await test('road: the name of a player by wallet stays theirs', async () => {
    const S = await roadServer(await inUse());
    for (const username of ['Bluefin', 'bluefin', 'BLUEFIN']) same(await S.call({ action: 'claim', username, guestKey: hex(901) }), { status: 409, error: 'that name is taken' }, username);
    same((await S.call({ action: 'claim', username: 'SomeoneElse', guestKey: hex(901) })).status, 200);
    same(await S.call({ action: 'claim', username: 'BLUEFIN', guestKey: hex(901) }), { status: 409, error: 'that name is taken' }, 'nor by renaming');
    same((await S.q(`select username::text as n, wallet, coins from wr_players where username = 'Bluefin'`)), [{ n: 'Bluefin', wallet: wallet(1), coins: 240 }]);
});

await test('road: a player by name plays on with an old sign-in, and with the key of their browser', async () => {
    const S = await roadServer(await inUse()), me = { username: 'GuestOne', coins: 77, items: { shield: 1, dash: 1, magnet: 1 } };
    same(await S.call({ action: 'me', token: hex(104) }), { status: 200, player: me });
    const back = await S.call({ action: 'claim', kind: 'guest', username: 'GuestOne', guestKey: hex(4) });
    same([back.status, back.player], [200, me]);
    const run = await S.play(back.token);
    same([run.status, run.score, run.best, run.flagged, run.balance], [200, run.run.score, Math.max(204, run.run.score), false, 77 + run.coins]);
});

await test('road: from a first name to the score list', async () => {
    const S = await roadServer(await inUse()), key = hex(902);
    const first = await S.call({ action: 'claim', kind: 'guest', username: 'Fresh_Fin', guestKey: key }), token = first.token;
    yes(/^[0-9a-f]{64}$/.test(token), 'a sign-in');
    const run = await S.play(token);
    yes(run.status === 200 && run.score > 0 && run.best === run.score && !run.flagged && run.rank >= 1, JSON.stringify(run));
    same((await S.call({ action: 'board' })).rows.filter((r: Any) => r.username === 'Fresh_Fin'), [{ username: 'Fresh_Fin', score: run.score }]);
    same(await S.call({ action: 'finish', token, runId: run.ticket.runId, inputs: [] }), { status: 404, error: 'that run ticket isn’t valid' }, 'once only');
    await S.q(`update wr_players set coins = 100 where username = 'Fresh_Fin'`);
    same(await S.call({ action: 'buy', token, item: 'shield' }), { status: 200, coins: 100 - Sim.PRICES.shield, items: { shield: 1, dash: 0, magnet: 0 } });
    same((await S.call({ action: 'start', token, loadout: { shield: true } })).loadout, { shield: true, dash: false, magnet: false });
    same((await S.call({ action: 'start', token, loadout: { shield: true } })).error, 'you don’t have those power-ups');
    same((await S.call({ action: 'claim', kind: 'guest', username: 'Other_Fin', guestKey: key })).player.username, 'Other_Fin');
    same((await S.call({ action: 'board' })).rows.filter((r: Any) => /_Fin$/.test(r.username)), [{ username: 'Other_Fin', score: run.score }], 'the list follows a new name');
    same([(await S.call({ action: 'claim', username: 'ab', guestKey: key })).status, (await S.call({ action: 'claim', username: 'Good_Name', guestKey: 'short' })).status, (await S.call({ action: 'me', token: 'x' })).status, (await S.call({ action: 'what' })).status], [400, 400, 401, 400]);
});

await test('road: a run that is sent in faster than anybody can play it stays off the list', async () => {
    const S = await roadServer(await inUse()), token = (await S.call({ action: 'claim', username: 'TooFast', guestKey: hex(906) })).token;
    const t = await S.call({ action: 'start', token, loadout: {} }), run = walk(t.seed), r = await S.call({ action: 'finish', token, runId: t.runId, inputs: run.inputs });
    same([r.status, r.flagged, r.best], [200, true, null]);
    same(await S.q('select suspect, score from wr_runs where id = $1', [t.runId]), [{ suspect: true, score: run.score }], 'the server knows it');
    yes(!(await S.call({ action: 'board' })).rows.some((x: Any) => x.username === 'TooFast'), 'not in the list');
    same((await S.q(`select count(*)::int as n from wr_leaderboard where username = 'TooFast'`))[0].n, 0);
});

await test('road: a run belongs to the one who started it', async () => {
    const S = await roadServer(await inUse()), one = (await S.call({ action: 'claim', username: 'Starter', guestKey: hex(907) })).token, other = (await S.call({ action: 'claim', username: 'Taker', guestKey: hex(908) })).token;
    const t = await S.call({ action: 'start', token: one, loadout: {} }), run = walk(t.seed), send = (token: string) => S.call({ action: 'finish', token, runId: t.runId, inputs: run.inputs });
    await S.q(`update wr_runs set started_at = now() - interval '5 minutes' where id = $1`, [t.runId]);
    same(await send(other), { status: 404, error: 'that run ticket isn’t valid' });
    const id = (await S.q(`select id from wr_players where username = 'Taker'`))[0].id;
    yes(/not yours/.test((await S.client.rpc('wr_finish', { p_run: t.runId, p_player: id, p_score: 999, p_coins: 9, p_ticks: 9, p_suspect: false, p_tells: {} })).error?.message), 'the database says no too');
    same((await S.q(`select coins from wr_players where username = 'Taker'`)), [{ coins: 25 }]);
    same((await send(one)).best, run.score, 'and the one who started it finishes it');
});

await test('road: when something breaks inside, a player hears nothing of it', async () => {
    const quiet = console.error, call = caller(road({ from() { throw new Error('the words of the database'); } }));
    console.error = () => {};
    try { same(await call({ action: 'board' }), { status: 500, error: 'something went wrong' }); } finally { console.error = quiet; }
});

await test('road: a whale sent along with a run is not kept', async () => {
    const S = await roadServer(), token = (await S.call({ action: 'claim', username: 'OldPage', guestKey: hex(903) })).token;
    const run = await S.play(token, { whaleId: 7313, whale: 7313, whale_id: 7313 });
    same(Object.keys(run.ticket).sort(), ['loadout', 'runId', 'seed', 'status', 'version']);
    same(await S.q('select whale_id from wr_runs'), [{ whale_id: null }]);
});

await test('road: nobody gets a wallet or a whale number, whatever they ask', async () => {
    const S = await roadServer(await inUse()), token = (await S.call({ action: 'claim', username: 'Curious', guestKey: hex(904) })).token;
    const played = await S.play(token);
    delete played.run;                                              /* ours, not an answer */
    const answers = [await S.call({ action: 'board' }), await S.call({ action: 'board', wallet: wallet(1), select: '*' }), await S.call({ action: 'me', token }), played, await S.call({ action: 'claim', username: 'Bluefin', guestKey: hex(904) }), await S.call({ action: 'claim', kind: 'wallet', wallet: wallet(1) })];
    for (const r of answers[0].rows) same(Object.keys(r).sort(), ['score', 'username']);
    same(answers[0].rows.slice(0, 2), [{ username: 'Bluefin', score: 311 }, { username: 'GuestOne', score: 204 }], 'the scores of players by wallet are still in the list');
    const all = inside(answers);
    for (const no of ['wallet', 'whale_id', 'whaleId', 'kind', 'player_id', 'run_id', '9001', '9002']) yes(!all.includes(no), no);
    yes(!all.some((x) => /0x[0-9a-f]{6}/i.test(x)), 'no address');
});

await test('road: it still works when the database is not changed yet', async () => {
    const data = await inUse(), call = caller(road(data.client));
    same((await call({ action: 'board' })).rows[0], { username: 'Bluefin', score: 311 });
    yes(PAUSED.test((await call({ action: 'claim', kind: 'wallet', wallet: wallet(1) })).error), 'by wallet');
    yes(PAUSED.test((await call({ action: 'me', token: hex(101) })).error), 'by an old sign-in');
    const token = (await call({ action: 'claim', username: 'InBetween', guestKey: hex(905) })).token, t = await call({ action: 'start', token, loadout: {} }), run = walk(t.seed);
    await data.q(`update wr_runs set started_at = now() - interval '5 minutes' where id = $1`, [t.runId]);
    same((await call({ action: 'finish', token, runId: t.runId, inputs: run.inputs })).best, run.score);
});

/* ---------- the other games ---------- */

const PIC = 'https://i2c.seadn.io/a/the-picture.png', NUMBER = 7313, OWN = { kind: 'og', id: NUMBER }, PFP = { kind: 'alt', v: 2 };
const opensea = () => Promise.resolve({ nft: { display_image_url: PIC } });
/* nobody finds the number in here, and the picture is there */
function pictureOnly(v: unknown, what: string) {
    const all = inside(v);
    yes(all.includes(PIC), what + ': the picture is there');
    yes(!all.includes('whale'), what + ': no field for the number');
    yes(!all.some((x) => x.includes(String(NUMBER))), what + ': no number');
}

await test('poker: a table shows your whale and your name, not its number', async () => {
    const { pg, client } = await makeLocalDb(), call = caller(poker(client, { opensea })), q = asker(pg);
    const c = await call({ action: 'create', lounge: 2, seats: 4, name: 'Bluefin', avatar: OWN, chips: 1500, speed: 'turbo' });
    const j = await call({ action: 'join', lounge: 2, code: c.code, name: 'Plain', avatar: PFP });
    same([c.status, j.status], [200, 200]);
    const seats = (r: Any) => r.table.players.filter(Boolean).map((p: Any) => [p.name, p.avatar, p.image]);
    same(seats(j), [['Bluefin', { kind: 'og' }, PIC], ['Plain', PFP, 'images/pfp/whale-2.svg']]);
    await call({ action: 'start', lounge: 2, code: c.code, key: c.key });
    for (const [what, r] of Object.entries({ create: c, join: j, state: await call({ action: 'state', lounge: 2, code: c.code }), me: await call({ action: 'me', lounge: 2, code: c.code, key: c.key }) })) if (r.table) pictureOnly(r.table, what);
    const row = (await asBrowser(pg, 'select * from pk_public') as Any[])[0];
    pictureOnly(row.data, 'the public table');
    same(row.data.status, 'playing');
    same((await q('select state from pk_tables'))[0].state.players.filter(Boolean)[0].avatar, OWN, 'the server remembers it');
});

await test('poker: tournaments too, small ones and ones with more tables', async () => {
    for (const n of [4, 20]) {
        const { pg, client } = await makeLocalDb(), call = caller(poker(client, { opensea }));
        const c = await call({ action: 'create', lounge: 2, seats: 'tournament', name: 'Bluefin', avatar: OWN, chips: 1500, speed: 'turbo' });
        for (let i = 1; i < n; i++) same((await call({ action: 'join', lounge: 2, code: c.code, name: 'Bot' + i, avatar: i % 2 ? OWN : PFP })).status, 200);
        same((await call({ action: 'start', lounge: 2, code: c.code, key: c.key })).status, 200);
        const whole = await call({ action: 'state', lounge: 2, code: c.code }), part = await call({ action: 'state', lounge: 2, code: c.code, split: 1, watch: 1 });
        for (const r of [whole, part]) same([r.table.entrants.length, r.table.entrants[0].avatar, r.table.entrants[2].avatar], [n, { kind: 'og' }, PFP]);
        pictureOnly(whole, 'whole, ' + n);
        pictureOnly(part, 'in parts, ' + n);
        pictureOnly((await asBrowser(pg, 'select * from pk_public') as Any[]).map((r) => r.data), 'the public tournament, ' + n);
        const tables = await asBrowser(pg, 'select * from pk_public_tables') as Any[];
        same(tables.length > 1, n === 20, 'more tables');
        yes(!inside(tables.map((r) => r.data)).some((x) => x === 'avatar' || x === 'whale'), 'a table of a tournament has no people in it');
    }
});

await test('pool: matches and tournaments show your whale and your name, not its number', async () => {
    const { pg, client } = await makeLocalDb(), call = caller(pool(client, { opensea }));
    for (const mode of [{ kind: 'match' }, { kind: 'tournament' }]) {
        const c = await call({ action: 'create', name: 'Bluefin', avatar: OWN, cue: 'house', ...mode });
        same(c.status, 200, JSON.stringify(c));
        const j = await call({ action: 'join', code: c.code, name: 'Plain', avatar: PFP, cue: 'house' }), s = await call({ action: 'state', code: c.code });
        const people = (r: Any) => (r.main.players || r.main.entrants).filter(Boolean).map((p: Any) => [p.name, p.avatar, p.image]);
        for (const r of [j, s]) same(people(r), [['Bluefin', { kind: 'og' }, PIC], ['Plain', PFP, 'images/pfp/whale-2.svg']], mode.kind);
        pictureOnly([c, j, s], mode.kind);
        pictureOnly((await asBrowser(pg, `select * from pl_public where code = '${c.code}'`) as Any[]).map((r) => r.data), 'the public ' + mode.kind);
    }
    same((await asker(pg)('select state from pl_tables order by created_at limit 1'))[0].state.players[0].avatar, OWN, 'the server remembers it');
});

await test('2048: the score list and the contest show your whale and your name, not its number', async () => {
    const { pg, client } = await makeLocalDb(), call = caller(w2048(client, { opensea })), q = asker(pg);
    const contest = (await q(`insert into w2_contests (name, starts_at, ends_at) values ('A test', now() - interval '1 day', now() + interval '1 day') returning id`))[0].id;
    for (const [name, avatar, key, score] of [['Bluefin', OWN, hex(1), 5000], ['Plain', PFP, hex(2), 900]] as const) {
        const r = await call({ action: 'claim', key, name, avatar });
        same([r.status, r.avatar], [200, avatar], 'your own');
        const run = (await q('insert into w2_runs (player_id, seed, version, score, top) select id, 1, 2, $2, 9 from w2_players where name = $1 returning id, player_id', [name, score]))[0];
        await q('insert into w2_board (player_id, name, avatar, image, score, top, run_id) select id, name, avatar, image, $2, 9, $3 from w2_players where name = $1', [name, score, run.id]);
        await q(`insert into w2_entries (contest_id, run_id, player_id, name, score, top, saved_at, last_at, moves_n, status) values ($1, $2, $3, $4, $5, 9, now(), now(), 300, 'ok')`, [contest, run.id, run.player_id, name, score]);
    }
    const board = await call({ action: 'board', key: hex(2) }), week = await call({ action: 'contest', key: hex(2) }), stranger = [await call({ action: 'board' }), await call({ action: 'contest' })];
    for (const r of [board, week, ...stranger]) same([r.status, r.rows.map((x: Any) => [x.name, x.avatar, x.image, x.score])], [200, [['Bluefin', { kind: 'og' }, PIC, 5000], ['Plain', PFP, 'images/pfp/whale-2.svg', 900]]]);
    same([board.rows[1].you, board.you.name, week.rows[1].you, week.you.rank, week.contest.name], [true, 'Plain', true, 2, 'A test'], 'the rest is as before');
    pictureOnly([board, week, ...stranger], 'everything it says');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
Deno.exit(failed ? 1 : 0);
