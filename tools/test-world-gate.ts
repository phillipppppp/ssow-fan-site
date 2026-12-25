// ============================================================
// Whale World: tests for the gate and the usernames, the server's
// side (supabase/functions/whale-world).
//
//     npx deno@2 run -A tools/test-world-gate.ts [part of a name, or 2/4: the second quarter]
//
// Real signatures from pretend wallets, a real database in memory
// (dev-backend.ts), a pretend Ethereum and a pretend indexer that can
// be slow, wrong or gone. Nothing here goes to the internet.
// ============================================================

import { secp256k1 } from 'npm:@noble/curves@1.9.7/secp256k1';
import { keccak_256 } from 'npm:@noble/hashes@1.8.0/sha3';
import * as Message from '../supabase/functions/whale-world/message.ts';
import { createChain } from '../supabase/functions/whale-world/chain.ts';
import { createIndexer } from '../supabase/functions/whale-world/indexer.ts';
import * as Names from '../supabase/functions/whale-world/names.ts';
import { checkName as whallion } from '../supabase/functions/whallion/names.ts';
import { createHandler } from '../supabase/functions/whale-world/handler.ts';
import { createRequire } from 'node:module';
import { makeLocalDb } from './dev-backend.ts';
import { pretendEthereum } from './world-ethereum.ts';

// deno-lint-ignore no-explicit-any
type Any = any;

const only = Deno.args[0] ?? '', share = /^(\d+)\/(\d+)$/.exec(only);
let passed = 0, failed = 0, nr = 0;
async function test(name: string, run: () => unknown) {
    if (share ? nr++ % Number(share[2]) !== Number(share[1]) - 1 : !name.includes(only)) return;
    const from = performance.now();
    try { await run(); passed++; console.log('ok    ' + name + (performance.now() - from > 1500 ? '   (' + Math.round((performance.now() - from) / 100) / 10 + ' s)' : '')); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String((e as Error).stack ?? e).split('\n').slice(0, 6).join('\n        ')); }
}
/* the order of the fields does not count: the database has its own */
const sorted = (_: string, v: Any) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);
function same(is: unknown, should: unknown, what = '') {
    const a = JSON.stringify(is, sorted), b = JSON.stringify(should, sorted);
    if (a !== b) throw new Error((what ? what + ': ' : '') + 'is ' + a + '\n        should be ' + b);
}
function yes(is: unknown, what: string) { if (!is) throw new Error(what); }

async function fails(run: () => Promise<unknown>, what: string) { try { await run(); } catch { return; } throw new Error(what); }

/* ---------- pretend wallets with real keys ---------- */

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const bytes = (h: string) => Uint8Array.from(h.replace(/^0x/, '').match(/../g) ?? [], (x) => parseInt(x, 16));
function hashOf(text: string) {
    const body = new TextEncoder().encode(text), head = new TextEncoder().encode('\x19Ethereum Signed Message:\n' + body.length), all = new Uint8Array(head.length + body.length);
    all.set(head);
    all.set(body, head.length);
    return keccak_256(all);
}
function wallet(seed: string) {
    const key = keccak_256(new TextEncoder().encode('whale world test ' + seed));
    const address = '0x' + hex(keccak_256(secp256k1.getPublicKey(key, false).slice(1)).slice(12));
    const sign = (text: string, v = 27) => {
        const s = secp256k1.sign(hashOf(text), key);
        return '0x' + hex(s.toCompactRawBytes()) + (s.recovery + v).toString(16).padStart(2, '0');
    };
    return { key, address, sign };
}

/* ---------- the message and the signature ---------- */

await test('message: addresses are read in any spelling and written as the standard wants (EIP-55)', () => {
    for (const a of ['0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed', '0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359', '0xdbF03B407c01E7cD3CBea99509d93f8DDDC8C6FB', '0xD1220A0cf47c7B9Be7A2E6BA89F429762e7b9aDb']) {
        same(Message.address(a), a.toLowerCase());
        same(Message.address('0x' + a.slice(2).toUpperCase()), a.toLowerCase());
        same(Message.checksum(a.toLowerCase()), a);
    }
    for (const bad of [null, 7, '', '0x', '0x123', '5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed', '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAeg', ' 0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed', '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed\n']) same(Message.address(bad), null, String(bad));
});

await test('message: the text is word for word the one in the plan', () => {
    const text = Message.text({ host: 'ssow-fan-site.vercel.app', uri: 'https://ssow-fan-site.vercel.app/world/', wallet: '0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed', nonce: 'abcDEF0123456789', at: Date.UTC(2026, 11, 30, 12, 0, 0, 345), until: Date.UTC(2026, 11, 30, 12, 5, 0, 345) });
    same(text.split('\n'), [
        'ssow-fan-site.vercel.app wants you to sign in with your Ethereum account:',
        '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed',
        '',
        'Enter Whale World on the SSoW fan site. This is free. It is not a transaction and gives nobody access to your wallet.',
        '',
        'URI: https://ssow-fan-site.vercel.app/world/',
        'Version: 1',
        'Chain ID: 1',
        'Nonce: abcDEF0123456789',
        'Issued At: 2026-12-30T12:00:00.345Z',
        'Expiration Time: 2026-12-30T12:05:00.345Z'
    ]);
});

await test('message: a number that works once is long, plain and never the same', () => {
    const many = Array.from({ length: 200 }, () => Message.nonce());
    yes(many.every((n) => /^[0-9A-Za-z]{24}$/.test(n)), 'letters and digits only: ' + many[0]);
    same(new Set(many).size, 200);
});

await test('signature: a known one from the web3.js handbook', () => {
    const signature = '0xb91467e570a6466aa9e9876cbcd013baba02900b8979d43fe208a4a4f339f5fd6007e74cd82e037b800186422fc2da167c747ef045e5d18a5f5d4300f8e1a0291c';
    same(Message.signer('Some data', signature), '0x2c7536e3605d9c16a7a3d7b1898e529396a65c23');
    yes(Message.signer('Some data.', signature) !== '0x2c7536e3605d9c16a7a3d7b1898e529396a65c23', 'another text gives another signer');
});

await test('signature: every wallet writes the last byte its own way', () => {
    for (const name of ['a', 'b', 'c', 'd', 'e', 'f']) {
        const w = wallet(name), text = 'Hello ' + name + ' \u{1F40B}';
        same(Message.signer(text, w.sign(text)), w.address);
        same(Message.signer(text, w.sign(text, 0)), w.address, '0 or 1 at the end');
        same(Message.signer(text, w.sign(text).toUpperCase().replace('0X', '0x')), w.address, 'capital letters');
    }
});

await test('signature: anything that is not one gives null, and never an error', () => {
    const w = wallet('a'), good = w.sign('x');
    const wrong: Any[] = [null, undefined, 5, {}, '', '0x', good.slice(0, -2), good + '00', good.slice(0, -2) + '05', good.slice(0, -2) + '1d', '0x' + '00'.repeat(65), '0x' + 'ff'.repeat(64) + '1b', 'zz' + good.slice(2), good.slice(2), '0x' + 'ab'.repeat(3000)];
    for (const bad of wrong) same(Message.signer('x', bad), null, String(bad).slice(0, 30));
});

/* ---------- Ethereum ---------- */

const A = wallet('A').address, B = wallet('B').address, C = wallet('C').address, D = wallet('D').address;
const chainOf = (eth: ReturnType<typeof pretendEthereum>) => createChain({ ask: eth.ask, servers: eth.servers, patience: 60 });
const pairs = (m: Map<number, string | null>) => [...m].map((x) => x.join(' '));

await test('chain: who owns a whale, also a staked one', async () => {
    const eth = pretendEthereum();
    eth.owner.set(0, A);
    eth.owner.set(5915, B);
    eth.guard(3, C);
    eth.stake(10, 20, D);
    const chain = chainOf(eth);
    same(pairs(await chain.owners([0, 5915, 3, 10, 777], new Map())), ['0 ' + A, '5915 ' + B, '3 ' + C, '10 ' + D, '777 ']);
    same(pairs(await chain.owners([20], new Map([[20, 10]]))), ['20 ' + D], 'the second whale of a pair, when we know the first one');
    same(pairs(await chain.owners([20], new Map())), [], 'without that it is unknown, which is not the same as nobody');
    same(pairs(await chain.owners([20], new Map([[20, 3]]))), [], 'and not by a wrong hint');
    eth.unstake(10);
    eth.stake(20, 30, A);
    same(pairs(await chain.owners([10, 20], new Map([[20, 10]]))), ['10 ' + D, '20 ' + A], 'staked again by somebody else');
});

await test('chain: two servers have to say the same, a third one decides', async () => {
    for (let liar = 0; liar < 4; liar++) for (let run = 0; run < 6; run++) {
        const eth = pretendEthereum();
        for (let n = 0; n < 5; n++) eth.owner.set(n, A);
        eth.mood.set(eth.servers[liar], (e) => ({ ...e, owner: new Map([...e.owner, [2, B]]) }));
        same(pairs(await chainOf(eth).owners([0, 1, 2, 3], new Map())), ['0 ' + A, '1 ' + A, '2 ' + A, '3 ' + A], 'server ' + liar + ' lies');
    }
});

await test('chain: servers that are down, slow, busy or broken are passed over', async () => {
    for (const mood of ['down', 'slow', 'busy', 'broken'] as const) for (let gone = 0; gone < 4; gone++) {
        const eth = pretendEthereum();
        eth.owner.set(1, A);
        eth.mood.set(eth.servers[gone], mood);
        eth.mood.set(eth.servers[(gone + 1) % 4], mood);
        same(pairs(await chainOf(eth).owners([1], new Map())), ['1 ' + A], mood + ' ' + gone);
    }
});

await test('chain: with only one server left nobody is sure, so it fails', async () => {
    const eth = pretendEthereum();
    eth.owner.set(1, A);
    [0, 1, 2].forEach((n) => eth.mood.set(eth.servers[n], 'down'));
    await fails(() => chainOf(eth).owners([1], new Map()), 'one server alone must not be enough');
    const split = pretendEthereum();
    [A, B, C, D].forEach((who, n) => split.mood.set(split.servers[n], (e) => ({ ...e, owner: new Map([[1, who]]) })));
    await fails(() => chainOf(split).owners([1], new Map()), 'four different answers must not be enough');
});

await test('chain: the whales of a wallet, none, a few and a lot', async () => {
    const eth = pretendEthereum(), many = Array.from({ length: 280 }, (_, i) => 3000 + i);
    eth.owner.set(0, A);
    eth.owner.set(17, A);
    many.forEach((n) => eth.owner.set(n, B));
    const r = await chainOf(eth).holdings([A, B, C]);
    same(r.get(A), [0, 17]);
    same(r.get(B), many);
    same(r.get(C), []);
    yes(eth.asked.length <= 3, 'few questions: ' + eth.asked.length);
    [0, 1, 2].forEach((n) => eth.mood.set(eth.servers[n], 'down'));
    same((await chainOf(eth).holdings([A])).get(A), [0, 17], 'one server is enough for the list');
});

await test('chain: the list of all staked whales', async () => {
    const eth = pretendEthereum();
    for (let n = 0; n < 900; n += 2) eth.stake(n, n + 1, n % 3 ? A : B);
    for (let n = 1000; n < 1100; n++) eth.guard(n, C);
    const list = await chainOf(eth).staked(), by = new Map(list.map((x) => [x.whale, x]));
    same(list.length, 1000);
    same(by.get(4), { whale: 4, owner: A, first: 4 });
    same(by.get(5), { whale: 5, owner: A, first: 4 });
    same(by.get(1), { whale: 1, owner: B, first: 0 });
    same(by.get(1050), { whale: 1050, owner: C, first: 1050 });
    yes(eth.asked.every((x) => x.calls <= 400), 'no question is too big for a free server');
});

await test('chain: a server that leaves something out, or names impossible numbers, is passed over', async () => {
    const world = () => { const eth = pretendEthereum(); for (let n = 0; n < 60; n += 2) eth.stake(n, n + 1, A); for (let n = 100; n < 130; n++) eth.owner.set(n, B); return eth; };
    const right = await chainOf(world()).staked(), wrong = (e: Any) => ({ ...e, owner: new Map([...e.owner, [70000, '0x75ae4d64df4d08e5067ca7820583ef5d63d13474'], [70001, B]]) });
    const crowd = (e: Any) => ({ ...e, owner: new Map([...e.owner, ...Array.from({ length: 10001 }, (_, n) => [n + 200, n % 2 ? B : '0x75ae4d64df4d08e5067ca7820583ef5d63d13474']), ...Array.from({ length: 20002 }, (_, n) => [n + 20000, n % 2 ? B : '0x75ae4d64df4d08e5067ca7820583ef5d63d13474'])]) });
    const far = (e: Any) => ({ ...e, pair: new Map([...e.pair].map(([w, p]) => [w, { ...p, other: 70000 }])) });
    for (const mood of ['holes', wrong, crowd, far] as Any[]) for (let one = 0; one < 4; one++) {
        const eth = world();
        eth.mood.set(eth.servers[one], mood);
        same(await chainOf(eth).staked(), right, 'the list of staked whales');
        if (mood === far) continue;
        same((await chainOf(eth).holdings([B])).get(B)!.length, 30, 'the whales of a wallet');
        if (mood !== wrong) same([...await chainOf(eth).balances([B, C, A, D])].map((x) => x[1]), [30, 0, 0, 0], 'how many');
    }
});

await test('chain: a download that never ends is stopped', async () => {
    let sent = 0;
    const server = Deno.serve({ port: 0, hostname: '127.0.0.1', onListen() {} }, () => new Response(new ReadableStream({ pull(c) { if (++sent > 60) c.close(); else c.enqueue(new Uint8Array(1 << 20).fill(97)); } })));
    await fails(() => createChain({ servers: ['http://127.0.0.1:' + server.addr.port] }).isContract(A), 'that is no answer');
    await server.shutdown();
    yes(sent < 30, 'read ' + sent + ' MB');
});

await test('chain: cold wallets, from both versions of delegate.xyz', async () => {
    const eth = pretendEthereum(), chain = chainOf(eth), other = '0x' + '9'.repeat(40);
    const cold = ['1', '2', '3', '4', '5', '6', '7'].map((n) => wallet('cold' + n).address);
    eth.let('v2', cold[0], A);
    eth.let('v2', cold[1], A, { type: 2, contract: '0x88091012eedf8dba59d08e27ed7b22008f5d6fe5' });
    eth.let('v2', cold[2], A, { type: 3, contract: '0x88091012eedf8dba59d08e27ed7b22008f5d6fe5', id: 8 });
    eth.let('v1', cold[3], A);
    eth.let('v2', cold[4], A, { type: 2, contract: other });                             /* for another collection */
    eth.let('v2', cold[5], A, { rights: '0x' + '7'.repeat(64) });                        /* only for something special */
    eth.let('v2', cold[6], B);                                                           /* for somebody else */
    eth.let('v2', A, A);
    eth.let('v1', cold[0], A);                                                           /* in both books */
    same((await chain.vaults(A)).sort(), [cold[0], cold[1], cold[2], cold[3]].sort());
    same(await chain.vaults(D), []);
    same(await chain.delegated([
        { wallet: A, owner: cold[0], whale: 1 }, { wallet: A, owner: cold[1], whale: 1 }, { wallet: A, owner: cold[2], whale: 8 }, { wallet: A, owner: cold[2], whale: 9 },
        { wallet: A, owner: cold[3], whale: 1 }, { wallet: A, owner: cold[4], whale: 1 }, { wallet: A, owner: cold[5], whale: 1 }, { wallet: A, owner: cold[6], whale: 1 }, { wallet: cold[0], owner: A, whale: 1 }
    ]), [true, true, true, false, true, false, false, false, false]);
});

await test('chain: thousands of empty delegations do not hide the real one', async () => {
    const eth = pretendEthereum(), cold = wallet('cold').address;
    for (let n = 0; n < 1500; n++) eth.let(n % 2 ? 'v1' : 'v2', '0x' + (n + 1).toString(16).padStart(40, '0'), A);
    eth.let('v2', cold, A);
    const list = await chainOf(eth).vaults(A);
    yes(list.includes(cold), 'the real one is in the list');
    eth.owner.set(5, cold);
    eth.asked.length = 0;
    same([...await chainOf(eth).balances(list)].filter((x) => x[1]), [[cold, 1]]);
    yes(eth.asked.every((x) => x.calls <= 400), 'no question is too big');
});

await test('chain: contract wallets are told apart from normal ones', async () => {
    const eth = pretendEthereum();
    eth.code.set(A, '0x6080604052');
    eth.code.set(B, '0xef0100' + '12'.repeat(20));                                       /* a normal wallet with extras (EIP-7702): it signs as always */
    same([await chainOf(eth).isContract(A), await chainOf(eth).isContract(B), await chainOf(eth).isContract(C)], [true, false, false]);
});

/* ---------- the SSoW indexer ---------- */

/* its real answers look like this (looked at on 2026-12-26 with the owner's login) */
const OG = '0x88091012eedf8dba59d08e27ed7b22008f5d6fe5';
const held = (id: number, more: Any = {}) => ({ chain: 'ethereum', contract_address: OG, slug: 'og-whales', token_id: id, staked: false, held_since: '2023-01-01T00:00:00Z', freshness: { source: 'ethereum', observed_at: null, block_number: 26708882, cursor: null, marker: null, provider: 'x' }, ...more });
const sheet = (tokens: Any[], next?: string, unknown: Any[] = []) => ({ data: tokens, not_yet_observed: unknown, ...(next ? { continuation_cursor: next } : {}) });
const part = (name: string, at: string, done = true) => ({ data_class: name, initial_indexing_complete: done, indexed_up_to: { block_number: 26708882 }, last_refreshed_at: at });
const NEWS = '2026-12-30T11:58:00Z';                                   /* two minutes old */
const state = (more: Any = {}, chain = 'ethereum') => ({ pairs: [{ chain: 'optimism', contract_address: '0x' + '2'.repeat(40), classes: [] },
    { chain, contract_address: OG, classes: Object.values({ ownership: part('ownership', NEWS), tenure: part('tenure', NEWS), vault: part('vault', NEWS), floor: part('floor', '2026-12-01T00:00:00Z', false), ...more }) }] });
/* pages: what it answers for a wallet, one after the other, or a function that throws. status: what it says about itself */
function indexerOf(pages: (Any | ((signal: AbortSignal) => Promise<Any>))[], more: Any = {}, status: Any = state()) {
    const asked: { url: URL; login: string | null }[] = [], about: string[] = [];
    const indexer = createIndexer({
        user: 'me', password: 'secret word', patience: 60, now: () => Date.UTC(2026, 11, 30, 12), ...more,
        ask: async (url: string, init: RequestInit) => {
            const own = url.endsWith('/api/v1/index-status');
            if (own) about.push(url); else asked.push({ url: new URL(url), login: new Headers(init.headers).get('authorization') });
            const say = own ? status : pages[asked.length - 1];
            const answer = typeof say === 'function' ? await say(init.signal as AbortSignal) : say;
            return answer instanceof Response ? answer : new Response(JSON.stringify(answer), { status: 200 });
        }
    });
    return { indexer, asked, about };
}

await test('indexer: asks with its login for one wallet, one collection, one chain', async () => {
    const { indexer, asked } = indexerOf([sheet([held(7), held(5, { staked: true })])]);
    same(await indexer.whalesOf(A), [5, 7]);
    same(asked.length, 1);
    same(asked[0].url.origin + asked[0].url.pathname, 'https://indexer.secretsocietyofwhales.com/api/v1/wallets/' + A + '/tokens');
    same([asked[0].url.searchParams.get('chain'), asked[0].url.searchParams.get('contract_address')], ['ethereum', OG]);
    same(asked[0].login, 'Basic ' + btoa('me:secret word'));
});

await test('indexer: a login with any letters works', async () => {
    const { indexer, asked } = indexerOf([sheet([])], { password: 'wörd 鯨' });
    same(await indexer.whalesOf(A), [], 'an empty list is an answer');
    same(new TextDecoder().decode(bytes(hex(Uint8Array.from(atob(asked[0].login!.slice(6)), (c) => c.charCodeAt(0))))), 'me:wörd 鯨');
});

await test('indexer: reads all pages, but not more than five', async () => {
    const one = indexerOf([sheet([held(1)], 'offset:20'), sheet([held(2)])]);
    same(await one.indexer.whalesOf(A), [1, 2]);
    same(one.asked[1].url.searchParams.get('continuation_cursor'), 'offset:20');
    const endless = indexerOf(Array.from({ length: 50 }, () => sheet([held(1)], 'again')));
    same(await endless.indexer.whalesOf(A), null);
    same(endless.asked.length, 5, 'a hundred whales; for more, Ethereum is asked');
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

await test('indexer: its list counts only while it is up to date', async () => {
    const list = (status: Any) => indexerOf([sheet([held(1)])], {}, status).indexer.whalesOf(A), old = '2026-12-30T10:55:00Z';
    same(await list(state()), [1]);
    same(await list(state({ vault: part('vault', '2026-12-30T11:15:00Z') })), [1], 'three quarters of an hour is fine');
    for (const name of ['ownership', 'tenure', 'vault']) {
        same(await list(state({ [name]: part(name, old) })), null, name + ' is more than an hour behind');
        same(await list(state({ [name]: part(name, NEWS, false) })), null, name + ' was never finished');
        same(await list(state({ [name]: part('other', NEWS) })), null, name + ' is missing');
        same(await list(state({ [name]: { ...part(name, NEWS), last_refreshed_at: null } })), null, name + ' has no time');
    }
    for (const no of [new Response('', { status: 500 }), {}, { pairs: [] }, null]) same(await list(no), null);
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
    const { indexer, asked } = indexerOf([slow(1), slow(2), slow(3), slow(4)], { patience: 100 });
    same(await indexer.whalesOf(A), null);
    yes(asked.length <= 3, 'it stops asking');
});

await test('indexer: without a login, or when it was asked too often, nobody is asked', async () => {
    const none = indexerOf([sheet([held(1)])], { user: undefined });
    same([await none.indexer.whalesOf(A), none.asked.length, none.about.length], [null, 0, 0]);
    const full = indexerOf([sheet([held(1)])], { may: () => Promise.resolve(false) });
    same([await full.indexer.whalesOf(A), full.asked.length, full.about.length], [null, 0, 0]);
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
        '\u0650 \u0650', '\u0652.\u0652', '. \u0650', '\u0e3a \u0e3a', '9\u0650']) same(whyOf(bad), 'signs', JSON.stringify(bad));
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
        'SSoW', 'ssow', '5S0W', 'S.S.o.W', 'SSoVV', 'SSoW Team', 'ssowteam', 'Team', 'Support', 'SSoW Support', 'Champ', 'Ch4mp', 'CHAMP', 'Chaamp', 'Champ1', 'Champ 01', 'Champ_', 'The Champ', 'The Real Champ', 'therealchamp', 'realchamp', 'Sir Champ', 'sirchamp', 'S1rChamp', 'ChampOfficial', 'Doc', 'D0C', 'Mr Doc', 'Dooc', 'СНАМР', 'ΤΕΑΜ', 'adrnin', 'Whale World', 'deeznutsron'];
    no.forEach((n) => same(whyOf(n), 'reserved', n));
    const r = Names.check('Ch4mp', LIST);
    yes('why' in r && r.says.includes('“Champ”') && r.says.includes('SSoW team'), 'and it says why: ' + JSON.stringify(r));
});

await test('names: and everybody else can pick what they want', () => {
    for (const n of ['Champion', 'Champs Elysees', 'Champ Whale', 'Doctor', 'Doc Martin', 'Modern', 'Modest Mouse', 'Teamo', 'Supporter', 'Docile', 'Steam', 'Amod', 'SSoW Mike', 'Officer', 'Staffy', 'Realist', 'Sir Deez', 'The Real Deez', 'Mike', 'Commodore', 'Badminton', 'Madmin']) same(whyOf(n), 'ok ' + n, n);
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
    for (const raw of [...TRIES, '\ufdfa'.repeat(100), 'a.b c_d e-f g.h.', 'M.o.d A.d.m.i.n S']) {
        const from = performance.now();
        for (let i = 0; i < 3; i++) Names.ideas(raw, LIST);
        const took = (performance.now() - from) / 3;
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
let clock = START, eth = pretendEthereum(), known: ((w: string) => number[] | null) | null = null, indexerAsked = 0, password: string | undefined = PASSWORD;
let waiting: Promise<unknown>[] = [], handle: (req: Request) => Promise<Response>;
const replies: { action: string; text: string }[] = [];

/* a new day: empty tables, a new pretend Ethereum, a new server */
async function fresh() {
    await pg.exec('truncate ww_asks, ww_seats, ww_staked, ww_counts, ww_state, ww_players, ww_old_names, ww_visits');
    await pg.exec('delete from ww_reserved');
    for (const r of LIST) await pg.query('insert into ww_reserved (name, inside) values ($1, $2)', [r.name, r.inside]);
    clock = START;
    eth = pretendEthereum();
    known = null;
    indexerAsked = 0;
    password = PASSWORD;
    restart();
}
function restart() {
    waiting = [];
    handle = createHandler(client, {
        now: () => clock, chain: chainOf(eth), later: (p: Promise<unknown>) => { waiting.push(p); },
        indexer: { whalesOf: (w: string) => { indexerAsked++; return Promise.resolve(known ? known(w) : null); } },
        password: () => password, serverKey: () => SERVER_KEY
    });
}
async function call(action: string, body: Any = {}, o: { origin?: string | null; ip?: string; cf?: string } = {}): Promise<Any> {
    const headers: Record<string, string> = { 'content-type': 'text/plain', 'x-forwarded-for': (o.ip ?? '203.0.113.7') + ', 10.0.0.1' };
    if (o.origin !== null) headers.origin = o.origin ?? SITE;
    if (o.cf) headers['cf-connecting-ip'] = o.cf;
    const res = await handle(new Request('https://x.test/functions/v1/whale-world', { method: 'POST', headers, body: JSON.stringify({ action, ...body }) }));
    const text = await res.text();
    replies.push({ action, text });
    await Promise.allSettled(waiting.splice(0));                /* what goes on in the background is done before the next step */
    return { status: res.status, ...JSON.parse(text) };
}
type Wallet = ReturnType<typeof wallet>;
/* somebody who has been here before and has a name; with { isNew: true } the first visit */
async function signIn(w: Wallet, o: { origin?: string | null; ip?: string; isNew?: boolean } = {}): Promise<string> {
    const T = 'T' + w.address.slice(2, 10);
    if (!o.isNew) await pg.query("insert into ww_players (wallet, name, name_read, name_look, first_at, changed_at) values ($1, $2, $3, $3, $4, $4) on conflict do nothing", [w.address, T, T.toLowerCase(), new Date(clock - 90 * DAY).toISOString()]);
    const a = await call('ask', { wallet: w.address }, o), r = await call('sign_in', { nonce: /Nonce: (\w+)/.exec(a.message)?.[1], signature: w.sign(a.message) }, o);
    if (!r.key) throw new Error('did not get in: ' + JSON.stringify([a, r]));
    return r.key;
}
async function into(w: Wallet, whale: number, key?: string) {
    const k = key ?? await signIn(w), r = await call('enter', { key: k, whale });
    if (!r.ticket) throw new Error('no place for #' + whale + ': ' + JSON.stringify(r));
    return { key: k, ticket: r.ticket as string, whale, you: r.you };
}
/* the first visit: signed in, a whale chosen, but no name yet and so no place in town */
const guest = async (w: Wallet, whale: number) => ({ key: await signIn(w, { isNew: true }), whale, ticket: undefined as string | undefined });
const beat = (p: { key: string; ticket?: string; whale: number }) => call('beat', { key: p.key, ticket: p.ticket, whale: p.whale });
const name = (p: { key: string; ticket?: string; whale: number }, n: Any) => call('name', { key: p.key, ticket: p.ticket, whale: p.whale, name: n });
const rows = async (sql: string, args: Any[] = []) => (await pg.query(sql, args)).rows as Any[];
const [a, b, c, d] = ['A', 'B', 'C', 'D'].map(wallet), cold = wallet('cold');

await test('database: no browser can read, write or call anything of it', async () => {
    const tables = await rows("select c.relname, c.relrowsecurity as rls, has_table_privilege('anon', c.oid, 'select, insert, update, delete') or has_table_privilege('authenticated', c.oid, 'select, insert, update, delete') as open, has_table_privilege('service_role', c.oid, 'select, insert, update, delete') as ours from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and c.relname like 'ww\\_%'");
    same(tables.length, 9);
    tables.forEach((x) => same([x.rls, x.open, x.ours], [true, false, true], x.relname));
    const functions = await rows("select p.proname, p.prosecdef as definer, p.proconfig::text as config, has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute') as open, has_function_privilege('service_role', p.oid, 'execute') as ours from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'ww\\_%'");
    yes(functions.length > 30, 'all functions: ' + functions.length);
    functions.forEach((x) => same([x.definer, x.config.includes('search_path=public'), x.open, x.ours], [true, true, false, true], x.proname));
    const counters = await rows("select c.relname, has_sequence_privilege('anon', c.oid, 'usage, select, update') or has_sequence_privilege('authenticated', c.oid, 'usage, select, update') as open from pg_class c where c.relkind = 'S' and c.relname like 'ww\\_%'");
    same([counters.length > 0, counters.some((x) => x.open)], [true, false]);
    const links = await rows("select conname from pg_constraint where contype = 'f' and (conrelid::regclass::text like 'ww\\_%') <> (confrelid::regclass::text like 'ww\\_%')");
    same(links, [], 'no link to a table of another game');
});

await test('database: the reserved names it begins with are the ones in names.ts', async () => {
    const again = await makeLocalDb();
    same((await again.pg.query('select name, inside from ww_reserved order by lower(name)')).rows, [...LIST].sort((x, y) => x.name.toLowerCase() < y.name.toLowerCase() ? -1 : 1));
    await again.pg.close();
});

await test('gate: ask, sign, see your whales, go in, stay', async () => {
    await fresh();
    eth.owner.set(5915, a.address);
    eth.owner.set(7, a.address);
    eth.owner.set(8, b.address);
    const ask = await call('ask', { wallet: Message.checksum(a.address) });
    const nonce = /Nonce: (\w+)/.exec(ask.message)![1];
    same(ask.message, Message.text({ host: 'ssow-fan-site.vercel.app', uri: SITE + '/world/', wallet: a.address, nonce, at: START, until: START + 5 * M }));
    clock += 20 * S;
    const r = await call('sign_in', { nonce, signature: a.sign(ask.message) });
    same([r.status, /^[0-9a-f]{64}$/.test(r.key), r.until], [200, true, clock + 7 * DAY]);
    const mine = await call('whales', { key: r.key });
    same(mine.whales, [{ n: 7, how: 'own' }, { n: 5915, how: 'own' }]);
    const no = await call('enter', { key: r.key, whale: 5915 });
    same([no.status, no.why, no.ticket], [409, 'name_first', undefined], 'nobody walks around without a name');
    same((await call('name', { key: r.key, whale: 5915, name: 'Deez' })).status, 200);
    const e = await call('enter', { key: r.key, whale: 5915 });
    same([e.status, e.whale, /^[0-9a-f]{64}$/.test(e.ticket), e.you, e.now], [200, 5915, true, { name: 'Deez', hidden: false, badge: false, next: null, fix: clock + H }, clock]);
    clock += 5 * M;
    same((await beat({ key: r.key, ticket: e.ticket, whale: 5915 })).status, 200);
});

await test('gate: on our second address the message names that one', async () => {
    await fresh();
    const m = (await call('ask', { wallet: a.address }, { origin: PAGES })).message;
    yes(m.startsWith('phillipppppp.github.io wants you to sign in') && m.includes('URI: https://phillipppppp.github.io/ssow-fan-site/world/\n'), m);
});

await test('gate: a message works once, for five minutes, on one address and for one wallet', async () => {
    await fresh();
    const go = async (change: (x: { nonce: string; signature: string }) => Any, o = {}, later = 0) => {
        const ask = await call('ask', { wallet: a.address }), nonce = /Nonce: (\w+)/.exec(ask.message)![1];
        clock += later;
        const r = await call('sign_in', change({ nonce, signature: a.sign(ask.message) }), o);
        return r.why ?? (r.key ? 'in' : 'odd');
    };
    same(await go((x) => x), 'in');
    let used: Any;
    same(await go((x) => (used = x)), 'in');
    same((await call('sign_in', used)).why, 'old_ask', 'a second time');
    same(await go((x) => x, {}, 5 * M + 1), 'old_ask', 'too late');
    same(await go((x) => x, {}, 5 * M - S), 'in', 'just in time');
    same(await go((x) => x, { origin: PAGES }), 'old_ask', 'asked on one address, signed for the other');
    same(await go((x) => ({ ...x, signature: b.sign('anything') })), 'bad_signature', 'another wallet');
    same(await go((x) => ({ ...x, nonce: 'A'.repeat(24) })), 'old_ask', 'a number we never gave');
    for (const nonce of [undefined, null, 5, '', "' or 1=1 --", 'x'.repeat(5000)]) same(await go((x) => ({ ...x, nonce })), 'old_ask');
    const ask = await call('ask', { wallet: a.address }), number = /Nonce: (\w+)/.exec(ask.message)![1];
    same((await call('sign_in', { nonce: number, signature: a.sign(ask.message.replace('Whale World', 'Whale W0rld')) })).why, 'bad_signature', 'another text');
    same((await call('sign_in', { nonce: number, signature: a.sign(ask.message) })).why, 'old_ask', 'after a wrong signature the number is used up');
    for (const w of [undefined, '', '0x12', 'vitalik.eth', a.address + '0']) same((await call('ask', { wallet: w })).status, 400);
});

await test('gate: contract wallets get told that they can not sign here', async () => {
    await fresh();
    eth.code.set(a.address, '0x6080');
    const ask = async () => /Nonce: (\w+)/.exec((await call('ask', { wallet: a.address })).message)![1];
    same((await call('sign_in', { nonce: await ask(), signature: b.sign('x') })).why, 'contract');
    same((await call('sign_in', { nonce: await ask(), signature: '0x' + 'ab'.repeat(200) })).why, 'contract');
    eth.code.clear();
    same((await call('sign_in', { nonce: await ask(), signature: '0x' + 'ab'.repeat(200) })).why, 'contract', 'one that is not on the chain yet writes long signatures too');
    same((await call('sign_in', { nonce: await ask(), signature: b.sign('x') })).why, 'bad_signature');
    eth.servers.forEach((s) => eth.mood.set(s, 'down'));
    same((await call('sign_in', { nonce: await ask(), signature: b.sign('x') })).why, 'bad_signature', 'also when nobody can look it up');
});

await test('gate: the database never sees a key, a ticket or an internet address', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    const p = await into(a, 1);
    await name(p, 'Deez');
    const all = JSON.stringify([await rows('select * from ww_visits'), await rows('select * from ww_seats'), await rows('select * from ww_counts'), await rows('select * from ww_players')]);
    for (const secret of [p.key, p.ticket, '203.0.113.7']) yes(!all.includes(secret), 'found in the database: ' + secret);
});

await test('gate: seven days, or until you sign out', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    const p = await into(a, 1);
    clock += 7 * DAY - M;
    same((await call('enter', { key: p.key, whale: 1 })).status, 200);
    clock += 2 * M;
    same((await call('enter', { key: p.key, whale: 1 })).why, 'signed_out');
    const q = await into(a, 1);
    same((await call('sign_out', { key: q.key })).status, 200);
    same([(await beat(q)).why, (await call('whales', { key: q.key })).why], ['signed_out', 'signed_out']);
    same(await rows('select whale from ww_seats'), [], 'the place is free');
    for (const key of [undefined, null, '', 'x', 'f'.repeat(64), a.address, { a: 1 }]) same((await call('whales', { key })).why, 'signed_out');
});

await test('gate: sign out everywhere ends the visits on all your devices, and only yours', async () => {
    await fresh();
    [a, b].forEach((w, n) => eth.owner.set(n + 1, w.address));
    const phone = await into(a, 1), computer = await signIn(a), other = await into(b, 2);
    same((await call('sign_out', { key: computer, everywhere: true })).status, 200);
    same([(await beat(phone)).why, (await call('whales', { key: computer })).why, (await beat(other)).status], ['signed_out', 'signed_out', 200]);
    same((await call('sign_out', { key: 'f'.repeat(64), everywhere: true })).status, 200);
    same((await beat(other)).status, 200);
});

await test('whales: the indexer is asked first, Ethereum when it does not know or finds nothing', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    eth.owner.set(2, a.address);
    eth.guard(3, a.address);
    eth.stake(10, 11, a.address);
    eth.owner.set(99, b.address);
    known = () => [1, 2, 3];
    const whales = async (w: Wallet) => (await call('whales', { key: await signIn(w) })).whales?.map((x: Any) => x.n + ' ' + x.how);
    same(await whales(a), ['1 own', '2 own', '3 staked'], 'as the indexer says');
    known = null;
    same(await whales(a), ['1 own', '2 own', '3 staked', '10 staked', '11 staked'], 'from Ethereum');
    known = () => [];
    same(await whales(a), ['1 own', '2 own', '3 staked', '10 staked', '11 staked'], 'nobody is sent away because of the indexer alone');
    same(await whales(c), [], 'no whale');
});

await test('whales: from cold wallets too, through delegate.xyz', async () => {
    await fresh();
    eth.owner.set(5, cold.address);
    eth.stake(20, 21, cold.address);
    eth.owner.set(6, a.address);
    eth.owner.set(9, b.address);
    eth.let('v2', cold.address, a.address);
    const p = await signIn(a);
    same((await call('whales', { key: p })).whales, [{ n: 5, how: 'cold' }, { n: 6, how: 'own' }, { n: 20, how: 'cold' }, { n: 21, how: 'cold' }]);
    for (const n of [5, 6, 20, 21]) same((await call('enter', { key: p, whale: n })).status, 200, '#' + n);
    same((await call('enter', { key: p, whale: 9 })).why, 'not_yours');
    for (let n = 0; n < 700; n++) eth.let(n % 2 ? 'v1' : 'v2', '0x' + (n + 5).toString(16).padStart(40, '0'), a.address);
    clock += 3 * M;
    same((await call('whales', { key: p })).whales.length, 4, 'hundreds of empty delegations change nothing');
});

await test('whales: the list is kept for two minutes, and is only a list', async () => {
    await fresh();
    eth.owner.set(5, a.address);
    const key = await signIn(a);
    same((await call('whales', { key })).whales.length, 1);
    eth.owner.set(5, b.address);
    eth.asked.length = 0;
    same((await call('whales', { key })).whales.length, 1);
    same(eth.asked.length, 0, 'nobody was asked again');
    same((await call('enter', { key, whale: 5 })).why, 'not_yours', 'but at the gate the truth counts');
    clock += 2 * M + 1;
    same((await call('whales', { key })).whales, []);
});

await test('whales: when nobody can be asked, it says so instead of "no whale"', async () => {
    await fresh();
    eth.servers.forEach((s) => eth.mood.set(s, 'down'));
    const key = await signIn(a);
    same((await call('whales', { key })).why, 'trouble');
    known = () => [4];
    same((await call('whales', { key })).whales, [{ n: 4, how: 'own' }], 'the list can come from the indexer');
    same((await call('enter', { key, whale: 4 })).why, 'trouble', 'but nobody gets in unchecked');
});

await test('enter: only with a whale that is really yours, whatever the indexer says', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    eth.owner.set(2, b.address);
    known = () => [1, 2, 3];
    const key = await signIn(a), go = async (whale: Any) => { const r = await call('enter', { key, whale }); return r.why ?? r.status; };
    same([await go(1), await go(2), await go(3)], [200, 'not_yours', 'not_yours']);
    for (const odd of [undefined, null, -1, 10000, 1.5, '1', '1; drop table', [1], NaN, 1e9]) same((await call('enter', { key, whale: odd })).status, 400, String(odd));
    eth.mood.set(eth.servers[0], (e) => ({ ...e, owner: new Map([[2, a.address]]) }));
    for (let i = 0; i < 8; i++) same(await go(2), 'not_yours', 'one lying server is not enough');
});

await test('enter: a staked whale, also the second one of a pair, also one staked a minute ago', async () => {
    await fresh();
    eth.guard(3, a.address);
    const key = await signIn(a);
    same((await call('enter', { key, whale: 3 })).status, 200);
    clock += 11 * M;
    eth.stake(50, 40, a.address);
    same((await call('enter', { key, whale: 50 })).status, 200);
    same((await call('enter', { key, whale: 40 })).status, 200, 'our list did not know this pair yet');
    const other = await signIn(b);
    same((await call('enter', { key: other, whale: 40 })).why, 'not_yours');
});

await test('enter: staked just now, while the list of staked whales is being looked at by others', async () => {
    await fresh();
    eth.guard(3, a.address);
    const key = await signIn(a), other = createHandler(client, { now: () => clock, chain: chainOf(eth), later: (p: Promise<unknown>) => { waiting.push(p); }, serverKey: () => SERVER_KEY });
    clock += 11 * M;
    eth.stake(50, 40, a.address);
    const r = await Promise.all([call('ask', { wallet: b.address }), call('ask', { wallet: b.address }), call('enter', { key, whale: 40 }), call('ask', { wallet: b.address })]);
    same(r[2].status, 200, 'others only looked whether it is old');
    /* another copy of the server reads the list at this moment */
    clock += 11 * M;
    eth.unstake(50);
    eth.stake(70, 71, a.address);
    await rows('select ww_mark($1, $2)', ['staking', new Date(clock).toISOString()]);
    const list = await chainOf(eth).staked();
    const later = new Promise((ok) => setTimeout(ok, 1200)).then(() => rows('select ww_staked_put($1, $2)', [JSON.stringify(list), new Date(clock).toISOString()]));
    const e = await other(new Request('https://x.test/', { method: 'POST', headers: { origin: SITE }, body: JSON.stringify({ action: 'enter', key, whale: 71 }) }));
    await later;
    same(e.status, 200, 'waits for the other one instead of saying no');
});

await test('one whale, one player: the newest device of the same person is in', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    const phone = await into(a, 1), computer = await into(a, 1);
    same([(await beat(phone)).why, (await beat(computer)).status], ['elsewhere', 200]);
    const again = await into(a, 1, phone.key);
    same([(await beat(again)).status, (await beat(computer)).why], [200, 'elsewhere']);
    same((await rows('select count(*)::int as n from ww_seats'))[0].n, 1);
});

await test('gate: the clock goes on while the gate is thinking', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    const key = await signIn(a), other = createHandler(client, { now: () => (clock += 7), chain: chainOf(eth), serverKey: () => SERVER_KEY });
    for (let n = 0; n < 3; n++) { const r = await (await other(new Request('https://x.test/', { method: 'POST', headers: { origin: SITE }, body: JSON.stringify({ action: 'enter', key, whale: 1 }) }))).json(); yes(r.ticket, n + ': ' + r.why); if (n === 1) clock += 11 * M; }
});

await test('one whale, one player: a stranger can not find out who is in town', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    const x = await into(a, 1), key = await signIn(b), ticket = 'f'.repeat(64);
    same([(await call('beat', { key, whale: 1, ticket })).why, (await call('beat', { key, whale: 2, ticket })).why], ['gone', 'gone']);
    same([(await call('name', { key, whale: 1, ticket, name: 'Deez' })).why, (await call('name', { key, whale: 2, ticket, name: 'Deez' })).why], ['gone', 'gone']);
    same((await call('beat', { ...x, ticket })).why, 'elsewhere', 'only the same person hears that');
});

await test('one whale, one player: a check from a moment ago does not push the new owner out', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    const old = await into(a, 1);
    clock += M;
    const rpc = client.rpc;
    let once = true, next: Any;
    /* the whale is sold and the new owner comes in, exactly between the check and the sitting down */
    client.rpc = async (fn: string, args: Any) => {
        if (fn === 'ww_sit' && once) { once = false; eth.owner.set(1, b.address); next = await into(b, 1); }
        return await rpc.call(client, fn, args);
    };
    try { same((await call('enter', { key: old.key, whale: 1 })).why, 'not_yours'); } finally { client.rpc = rpc; }
    same((await beat(next)).status, 200, 'the new owner never noticed');
});

await test('one whale, one player: nor does an answer that is older than the sale', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    const key = await signIn(a), ask = eth.ask;
    let once = true, next: Any;
    /* Ethereum's answer for the old owner is on its way while the whale is sold and the new owner comes in */
    eth.ask = async (...x) => {
        const r = await ask(...x);
        if (once) { once = false; await Promise.resolve(); eth.owner.set(1, b.address); clock += S; next = await into(b, 1); clock += S; }
        return r;
    };
    restart();
    same((await call('enter', { key, whale: 1 })).why, 'not_yours');
    same((await beat(next)).status, 200, 'the new owner never noticed');
});

await test('checked again: a check counts from the question on, not from the answer', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    const x = await into(a, 1), ask = eth.ask;
    eth.ask = async (...y) => { const r = await ask(...y); clock += 2 * S; return r; };
    restart();
    const at = clock += 10 * M + 1;
    same((await beat(x)).status, 200);
    same((await rows('select extract(epoch from checked_at) * 1000 as at from ww_seats')).map((s) => Number(s.at)), [at]);
});

await test('one whale, one player: the owner first, then whoever came first', async () => {
    await fresh();
    eth.owner.set(1, cold.address);
    eth.let('v2', cold.address, a.address);
    eth.let('v1', cold.address, b.address);
    const first = await into(a, 1), second = await signIn(b);
    same((await call('enter', { key: second, whale: 1 })).why, 'somebody_here');
    same((await beat(first)).status, 200, 'and the first one stays');
    const owner = await into(cold, 1);
    same((await beat(first)).why, 'gone');
    same((await call('enter', { key: first.key, whale: 1 })).why, 'owner_here');
    clock += 12 * M + 1;
    same((await call('enter', { key: second, whale: 1 })).status, 200, 'twelve minutes without a sign of life: the place is free');
    same((await beat(owner)).why, 'gone');
});

await test('one whale, one player: with five whales five friends, and going on with another whale frees the first', async () => {
    await fresh();
    [1, 2, 3].forEach((n) => eth.owner.set(n, a.address));
    const x = await into(a, 1), y = await into(a, 2);
    same([(await beat(x)).status, (await beat(y)).status], [200, 200]);
    const r = await call('enter', { key: x.key, whale: 3, from: { whale: 1, ticket: x.ticket } });
    same(r.status, 200);
    same((await rows('select whale from ww_seats order by whale')).map((s) => s.whale), [2, 3]);
    same((await call('enter', { key: x.key, whale: 3, from: { whale: 2, ticket: 'f'.repeat(64) } })).status, 200);
    same((await rows('select whale from ww_seats order by whale')).map((s) => s.whale), [2, 3], 'nobody can throw others out like that');
});

await test('sold: the new owner is in at once, the old one is out', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    const old = await into(a, 1);
    eth.owner.set(1, b.address);
    clock += M;
    const next = await into(b, 1);
    same([(await beat(old)).why, (await beat(next)).status], ['gone', 200]);
    clock += 11 * M;
    same((await call('enter', { key: old.key, whale: 1 })).why, 'not_yours');
});

await test('checked again regularly: sold, or permission taken back', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    eth.owner.set(2, b.address);
    eth.owner.set(3, cold.address);
    eth.let('v2', cold.address, c.address);
    const x = await into(a, 1), y = await into(b, 2), z = await into(c, 3);
    await beat(x);
    eth.owner.set(1, d.address);
    eth.v2.length = 0;
    clock += 5 * M;
    same([(await beat(x)).status, (await beat(y)).status, (await beat(z)).status], [200, 200, 200], 'not yet');
    clock += 5 * M + 1;
    eth.asked.length = 0;
    same([(await beat(x)).why, (await beat(y)).status, (await beat(z)).why], ['sold', 200, 'taken_back']);
    same(eth.asked.length, 4, 'one common check for the whole town: two questions, each to two servers');
    clock += 5 * M;
    eth.asked.length = 0;
    await beat(y);
    same(eth.asked.length, 0, 'and not again before ten minutes are over');
});

await test('checked again: staking and unstaking your whale is no reason to go', async () => {
    await fresh();
    eth.owner.set(60, a.address);
    eth.owner.set(61, a.address);
    const x = await into(a, 61);
    await beat(x);
    eth.stake(60, 61, a.address);
    clock += 10 * M + 1;
    same((await beat(x)).status, 200, 'staked in the meantime');
    eth.unstake(60);
    clock += 10 * M + 1;
    same((await beat(x)).status, 200, 'and back again');
});

await test('checked again: when nobody can tell who staked it, that is not "sold"', async () => {
    await fresh();
    eth.stake(60, 61, a.address);
    const x = await into(a, 61);
    await beat(x);
    await rows('delete from ww_staked');
    eth.servers.forEach((s) => eth.mood.set(s, (e) => ({ ...e, pair: new Map() })));       /* the records are not to be had */
    for (let t = 0; t < 11; t++) { clock += 5 * M; same((await beat(x)).status, 200, (t + 1) * 5 + ' minutes'); }
    same((await call('enter', { key: await signIn(b), whale: 61 })).why, 'trouble', 'nor "not yours"');
    eth.mood.clear();
    clock += 3 * M;
    same((await beat(x)).status, 200);
    await fresh();
    eth.owner.set(1, a.address);
    const y = await into(a, 1);
    await beat(y);
    eth.owner.delete(1);
    clock += 10 * M + 1;
    same((await beat(y)).status, 200, 'an answer that is missing is no new owner');
});

await test('checked again: whoever was away for ten minutes is checked before going on', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    eth.owner.set(2, b.address);
    const x = await into(a, 1), y = await into(b, 2);
    clock += 6 * M;
    await rows('select ww_mark($1, $2)', ['checked', new Date(clock).toISOString()]);
    eth.owner.set(1, c.address);
    clock += 7 * M;                                          /* the common check is not due yet, and x was silent for 13 minutes */
    same([(await beat(x)).why, (await beat(y)).status], ['sold', 200]);
});

await test('checked again: when the database stumbles over a check, the next one is soon', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    const x = await into(a, 1);
    clock += 10 * M + 1;
    const rpc = client.rpc;
    client.rpc = (fn: string, args: Any) => fn === 'ww_checked' ? Promise.resolve({ data: null, error: { code: '40P01', message: 'deadlock detected' } }) : rpc.call(client, fn, args);
    const quiet = console.error;
    console.error = () => { /* expected */ };
    try { same((await beat(x)).status, 200); } finally { client.rpc = rpc; console.error = quiet; }
    eth.owner.set(1, b.address);
    clock += 2 * M + 1;
    same((await beat(x)).why, 'sold', 'after two minutes instead of ten');
});

await test('Ethereum is away: nobody new gets in, who is inside stays for an hour', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    eth.owner.set(2, b.address);
    const x = await into(a, 1), key = await signIn(b);
    await beat(x);
    eth.servers.forEach((s) => eth.mood.set(s, 'down'));
    for (let t = 0; t < 11; t++) { clock += 5 * M; same((await beat(x)).status, 200, (t + 1) * 5 + ' minutes'); }
    same((await call('enter', { key, whale: 2 })).why, 'trouble');
    clock += 6 * M;
    same((await beat(x)).why, 'trouble');
    eth.mood.clear();
    clock += 3 * M;
    same((await call('enter', { key: x.key, whale: 1 })).status, 200, 'and when it is back, so are you');
});

await test('coming back from a game is quick: a check from a moment ago is good enough', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    const x = await into(a, 1);
    eth.asked.length = 0;
    clock += 4 * M;
    same((await call('enter', { key: x.key, whale: 1 })).status, 200);
    same(eth.asked.length, 0);
    clock += 7 * M;
    eth.owner.set(1, b.address);
    same((await call('enter', { key: x.key, whale: 1 })).why, 'not_yours', 'but not an older one');
});

await test('a computer that slept: the place is still yours, or you come in again', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    const x = await into(a, 1);
    clock += 40 * M;
    same((await beat(x)).status, 200);
    clock += 3 * H;
    same((await beat(x)).status, 200, 'asked again first, then the place goes on');
    await pg.exec('delete from ww_seats');
    same((await beat(x)).why, 'gone');
    for (const odd of [{ ticket: 'f'.repeat(64) }, { ticket: undefined }, { whale: 2 }, { whale: 'x' }]) yes((await call('beat', { ...x, ...odd })).status >= 400, JSON.stringify(odd));
});

await test('the emergency switch closes the gate for everybody', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    const x = await into(a, 1);
    await rows('select ww_mark($1, $2)', ['closed', new Date(clock).toISOString()]);
    same([(await beat(x)).why, (await call('ask', { wallet: a.address })).why, (await call('enter', { key: x.key, whale: 1 })).why, (await call('whales', { key: x.key })).why], ['closed', 'closed', 'closed', 'closed']);
    await rows('select ww_mark($1, null)', ['closed']);
    same((await beat(x)).status, 200);
});

await test('limits: per network, per wallet, and 40 questions a minute for the indexer', async () => {
    await fresh();
    let n = 0;
    for (; n < 400; n++) if ((await call('ask', { wallet: a.address })).status !== 200) break;
    same(n, 20, 'asks from one network in a minute');
    same((await call('ask', { wallet: a.address })).why, 'slow_down');
    same((await call('ask', { wallet: a.address }, { ip: '198.51.100.9' })).status, 200, 'others are not held up');
    clock += M;
    same((await call('ask', { wallet: a.address })).status, 200, 'and it is over soon');
    const two = JSON.stringify([{ what: 'indexer', who: '*', slot: '2026-12-30T04:00:00Z', most: 2 }]);
    same((await rows('select ww_count($1) as x, ww_count($1) as y, ww_count($1) as z', [two]))[0], { x: true, y: true, z: false });
    await fresh();
    for (n = 0; n < 900; n++) if ((await call('whales', { key: 'f'.repeat(64) })).why === 'slow_down') break;
    yes(n >= 200 && n < 900, 'a flood is stopped before the database: ' + n);
    clock += M;
    same((await call('whales', { key: 'f'.repeat(64) })).why, 'signed_out');
});

await test('limits: whales of others can only be tried a few times, and that costs Ethereum little', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    eth.owner.set(2, b.address);
    const key = await signIn(a);
    for (let n = 0; n < 10; n++) same((await call('enter', { key, whale: 2 })).why, 'not_yours', String(n));
    eth.asked.length = 0;
    same((await call('enter', { key, whale: 2 })).why, 'slow_down');
    const g = { ...await guest(b, 1), ticket: undefined };
    for (let n = 0; n < 10; n++) same((await name(g, 'Deez')).why, 'not_yours', String(n));
    eth.asked.length = 0;
    same((await name(g, 'Deez')).why, 'slow_down');
    same(eth.asked.length, 0);
    clock += H;
    same((await call('enter', { key, whale: 1 })).status, 200);
    /* your own whales never count, nor does trouble */
    for (let n = 0; n < 15; n++) { clock += S; same((await call('enter', { key, whale: 1 })).status, 200); }
    clock += 11 * M;
    eth.servers.forEach((s) => eth.mood.set(s, 'down'));
    for (let n = 0; n < 15; n++) same((await call('enter', { key, whale: 1 })).why, 'trouble');
    eth.mood.clear();
    same((await call('enter', { key, whale: 1 })).status, 200);
});

/* how much of a limit is used up: by everybody together, or by one wallet */
const used = async (what: string, who = '*') => (await rows('select coalesce(sum(n), 0)::int as n from ww_counts where what = $1 and who = $2', [what, who]))[0].n;
const fill = (what: string, n: number) => rows("insert into ww_counts (what, who, slot, n) values ($1, '*', $2, $3) on conflict (what, who, slot) do update set n = $3", [what, new Date(Math.floor(clock / M) * M).toISOString(), n]);
const ELSEWHERE = { ip: '198.51.100.9' };

await test('limits: who is refused uses up nothing, so one network can not keep the others out', async () => {
    await fresh();
    for (const [what, body] of [['ask', { wallet: b.address }], ['sign_in', { nonce: 'x' }]] as [string, Any][]) {
        for (let n = 0; n < 60; n++) await call(what, body);
        same(await used(what), 20, what);
    }
    clock += M;
    const keys: string[] = [];
    for (let n = 0; n < 6; n++) keys.push(await signIn(wallet('free' + n)));
    for (let n = 0; n < 120; n++) await call('whales', { key: keys[n % 6] });
    same(await used('whales'), 6, 'a list from a moment ago costs nothing');
    clock += M;
    eth.owner.set(1, a.address);
    for (let n = 0; n < 130; n++) await call('enter', { key: keys[n % 6], whale: 1 });
    same(await used('other'), 60, 'tries that nobody asked Ethereum about');
});

await test('limits: a stranger in the same network can not lock you out', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    eth.owner.set(2, b.address);
    eth.owner.set(3, c.address);
    for (let w = 0; w < 6; w++) { const key = await signIn(wallet('free' + w)); for (let n = 0; n < 11; n++) await call('enter', { key, whale: 1 }); }
    const mine = await signIn(b), bare = await signIn(c);
    same((await call('whales', { key: mine })).whales.map((w: Any) => w.n), [2]);
    same((await call('enter', { key: mine, whale: 2 })).status, 200, 'a whale from your own list is no guess');
    same((await call('enter', { key: bare, whale: 3 })).why, 'slow_down', 'without the list nobody knows that yet');
    same(await used('other', c.address), 0, 'but that costs you nothing');
    same((await call('enter', { key: bare, whale: 3 }, ELSEWHERE)).status, 200, 'so from another network it works at once');
});

await test('limits: when a crowd comes, there is still room for everybody who has a list', async () => {
    await fresh();
    [a, b].forEach((w, n) => eth.owner.set(n, w.address));
    const key = await signIn(a, { isNew: true }), late = await signIn(b);
    await call('whales', { key });
    await fill('whales', 120);
    await fill('other', 120);
    same((await call('name', { key, whale: 0, name: 'Deez' })).status, 200);
    same((await call('enter', { key, whale: 0 })).status, 200);
    same(await used('own'), 2);
    same([(await call('whales', { key: late })).why, (await call('enter', { key: late, whale: 1 })).why], ['slow_down', 'slow_down'], 'the others wait');
    clock += M;
    same([(await call('whales', { key: late })).status, (await call('enter', { key: late, whale: 1 })).status], [200, 200], 'for a minute at most');
    await pg.exec('delete from ww_seats');
    await fill('own', 300);
    same((await call('enter', { key, whale: 0 })).why, 'slow_down', 'and Ethereum has an end too');
});

await test('limits: one holder with many wallets can not use up the room of the crowd', async () => {
    await fresh();
    eth.owner.set(1, cold.address);
    const keys: string[] = [];
    for (let n = 0; n < 8; n++) { const w = wallet('friend' + n); eth.let('v2', cold.address, w.address); keys.push(await signIn(w)); await call('whales', { key: keys[n] }); }
    for (let n = 0; n < 150; n++) await call('enter', { key: keys[n % 8], whale: 1 });
    same(await used('own'), 60, 'from one network in a minute');
});

await test('limits: a whale that was sold is no whale of your list any more', async () => {
    await fresh();
    [1, 2].forEach((n) => eth.owner.set(n, a.address));
    const key = await signIn(a), list = async () => (await call('whales', { key })).whales.map((w: Any) => w.n);
    same(await list(), [1, 2]);
    eth.owner.set(1, b.address);
    for (let n = 0; n < 3; n++) same((await call('enter', { key, whale: 1 })).why, 'not_yours');
    same([await used('own'), await used('other', a.address)], [1, 2], 'only the first try had the room of the known ones');
    same(await list(), [2]);
    same((await call('enter', { key, whale: 2 })).status, 200);
});

await test('limits: signatures that do not fit cost Ethereum little', async () => {
    await fresh();
    const tryIt = async () => { const q = await call('ask', { wallet: d.address }); eth.asked.length = 0; return [(await call('sign_in', { nonce: /Nonce: (\w+)/.exec(q.message)![1], signature: a.sign(q.message) })).why, eth.asked.length]; };
    eth.code.set(d.address, '0x6080');
    same(await tryIt(), ['contract', 1]);
    await fill('contract', 60);
    same(await tryIt(), ['bad_signature', 0]);
});

await test('limits: many wallets from one network do not help, and Ethereum has one budget for the door', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    let no = 0, last: Any;
    for (let w = 0; w < 12 && last?.why !== 'slow_down'; w++) { const key = await signIn(wallet('free' + w)); for (let n = 0; n < 9; n++) { last = await call('enter', { key, whale: 1 }); if (last.why !== 'not_yours') break; no++; } }
    same([no, last.why], [60, 'slow_down'], 'from one network in an hour');
    const key = await signIn(a, ELSEWHERE);
    same((await call('enter', { key, whale: 1 }, ELSEWHERE)).status, 200, 'others are not held up');
    await fill('other', 120);
    const inside = await into(a, 1, key).catch(() => null);
    yes(inside, 'who was just checked does not need the door');
    const late = await signIn(b, ELSEWHERE);
    same((await call('enter', { key: late, whale: 1 }, ELSEWHERE)).why, 'slow_down');
    clock += M;
    same((await call('enter', { key: late, whale: 1 }, ELSEWHERE)).why, 'not_yours');
});

await test('limits: "still here" with made-up tickets', async () => {
    await fresh();
    const key = await signIn(a);
    let n = 0;
    for (; n < 400; n++) { if (n % 200 === 0) clock += M; if ((await call('beat', { key, whale: 1, ticket: 'f'.repeat(64) })).why === 'slow_down') break; }
    same(n, 240);
});

await test('limits: a flood can not fill the database', async () => {
    await fresh();
    await fill('ask', 600);
    await fill('sign_in', 600);
    for (let n = 0; n < 20; n++) { same((await call('ask', { wallet: a.address }, { ip: '10.0.0.' + n })).why, 'slow_down'); same((await call('sign_in', {}, { ip: '10.0.1.' + n })).why, 'slow_down'); }
    same([(await rows('select count(*)::int as n from ww_counts'))[0].n, (await rows('select count(*)::int as n from ww_asks'))[0].n], [2, 0], 'nothing new is written');
    clock += H;
    /* what is thrown away, and when */
    eth.owner.set(1, a.address);
    eth.owner.set(3, c.address);
    const mine = await into(a, 1), none = await signIn(b), walks = await into(c, 3), sweep = () => rows('select ww_sweep($1)', [new Date(clock).toISOString()]);
    await call('whales', { key: mine.key });
    await call('whales', { key: none });
    clock += 3 * H + 1;
    await sweep();
    same([(await call('whales', { key: mine.key })).status, (await call('whales', { key: none })).why], [200, 'signed_out'], 'a visit without a whale lasts three hours');
    same((await beat(walks)).status, 200, 'but nobody is swept out of town, also not without a list');
    clock += 25 * H;
    await sweep();
    same((await rows('select wallet from ww_visits')).map((v) => v.wallet), [a.address], 'and when the place is gone, that visit goes too');
    same((await rows("select count(*)::int as n from ww_counts where slot < $1", [new Date(clock - 2 * H).toISOString()]))[0].n, 0);
});

await test('limits: one home with IPv6 is one network', async () => {
    await fresh();
    for (let i = 0; i < 20; i++) await call('ask', { wallet: a.address }, { ip: '2001:db8:1:' + (i * 13).toString(16) + ':' + i.toString(16) + '::' + (i + 1).toString(16) });
    for (const ip of ['2001:db8:1:2::ffff', '2001:db8:1::5', '2001:DB8:1:ffff:1:2:3:4']) same((await call('ask', { wallet: a.address }, { ip })).why, 'slow_down', ip);
    same((await call('ask', { wallet: a.address }, { ip: '2001:db8:2:2::1' })).status, 200);
});

await test('limits: a made-up address in front does not help when Cloudflare names the real one', async () => {
    await fresh();
    const ask = (ip: string, cf: string) => call('ask', { wallet: a.address }, { ip, cf });
    for (let i = 0; i < 20; i++) same((await ask('10.9.8.' + i + ', 198.51.100.20', '198.51.100.20')).status, 200);
    same((await ask('10.9.8.77, 198.51.100.20', '198.51.100.20')).why, 'slow_down');
    same((await ask('198.51.100.21', '198.51.100.21')).status, 200, 'the neighbour is somebody else');
    /* an address that everybody would share is nobody's: Cloudflare's own one, or one that the request did not come through */
    clock += M;
    for (let i = 0; i < 25; i++) same((await ask('10.1.1.' + i + ', 2a06:98c0:3600::103', '2a06:98c0:3600::103')).status, 200, 'its own ' + i);
    clock += M;
    for (let i = 0; i < 25; i++) same((await ask('10.1.2.' + i, '192.0.2.1')).status, 200, 'not on the way ' + i);
    /* and an empty piece is no address, also when Cloudflare names none */
    clock += M;
    for (let i = 0; i < 20; i++) await ask('198.51.100.30, ', '');
    same((await ask('198.51.100.30', '')).why, 'slow_down', 'the first one still counts');
});

await test('limits: made-up addresses do not help, and a flood from everywhere stops before the database', async () => {
    await fresh();
    for (let i = 0; i < 20; i++) await call('ask', { wallet: a.address }, { ip: '9'.repeat(200) + i });
    same((await call('ask', { wallet: a.address }, { ip: '9'.repeat(200) + 'x' })).why, 'slow_down', 'an address is never that long: the end does not count');
    clock += M;
    let n = 0, asked = 0;
    const rpc = client.rpc;
    client.rpc = (...x) => { asked++; return rpc.apply(client, x); };
    try { for (; n < 9000; n++) if ((await call('nothing', {}, { ip: '10.' + (n >> 16) + '.' + (n >> 8 & 255) + '.' + (n & 255) })).why === 'slow_down') break; } finally { client.rpc = rpc; }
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

await test('only our own pages may ask, and only in the right form', async () => {
    await fresh();
    for (const origin of [null, 'null', 'https://evil.test', 'http://ssow-fan-site.vercel.app', 'https://ssow-fan-site.vercel.app.evil.test', 'https://x.ssow-fan-site.vercel.app']) same((await call('ask', { wallet: a.address }, { origin })).status, 403, String(origin));
    const raw = async (init: RequestInit) => { const r = await handle(new Request('https://x.test/', { headers: { origin: SITE }, ...init })); return [r.status, r.headers.get('access-control-allow-origin')]; };
    same(await raw({ method: 'OPTIONS' }), [204, SITE]);
    same(await raw({ method: 'GET' }), [405, SITE]);
    same(await raw({ method: 'POST', body: 'not json' }), [400, SITE]);
    same(await raw({ method: 'POST', body: '[]' }), [400, SITE]);
    same(await raw({ method: 'POST', body: JSON.stringify({ action: 'ask', wallet: 'x'.repeat(20000) }) }), [413, SITE]);
    same(await raw({ method: 'POST', body: '{"action":"constructor"}' }), [400, SITE]);
    same((await handle(new Request('https://x.test/', { method: 'OPTIONS', headers: { origin: 'https://evil.test' } }))).headers.get('access-control-allow-origin'), null);
});

/* ---------- usernames, the whole way ---------- */

await test('usernames: pick one, and it is there on every device and with every whale', async () => {
    await fresh();
    [1, 2].forEach((n) => eth.owner.set(n, a.address));
    const g = await guest(a, 1), r = await name(g, '  Deez ');
    same([r.status, r.you], [200, { name: 'Deez', hidden: false, badge: false, next: null, fix: clock + H }]);
    const x = await into(a, 1, g.key);
    same((await into(a, 2)).you.name, 'Deez');
    same((await beat(x)).you.name, 'Deez');
});

await test('usernames: every name once, and capitals make no difference', async () => {
    await fresh();
    [a, b, c].forEach((w, n) => eth.owner.set(n, w.address));
    const x = await guest(a, 0), y = await guest(b, 1), z = await guest(c, 2);
    await name(x, 'Deez');
    for (const [n, why, part] of [['Deez', 'taken', '“Deez”'], ['deez', 'taken', '“deez”'], ['DEEZ', 'taken', '“DEEZ”'], ['D33z', 'close', '“Deez”'], ['De.ez', 'close', '“Deez”']]) {
        const r = await name(y, n);
        same([r.status, r.why, r.error.includes(part), r.ideas.length], [409, why, true, 3], n);
        same(r.you, undefined);
    }
    const r = await name(y, 'deez');
    same((await name(y, r.ideas[0])).status, 200, 'an idea can be taken: ' + r.ideas[0]);
    yes(!(await name(z, 'deez')).ideas.includes(r.ideas[0]), 'and then it is no idea any more');
    same((await rows('select name from ww_players order by name')).length, 2);
});

await test('usernames: every reason comes with three free ideas, and nothing wrong is kept', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    const x = await guest(a, 1);
    for (const [n, why] of [['D', 'short'], ['', 'short'], [undefined, 'short'], [{ a: 1 }, 'short'], ['a'.repeat(17), 'long'], ['Deez!', 'signs'], ['5915', 'letter'], ['fuck', 'rude'], ['Champ', 'reserved'], ['Ch4mp', 'reserved'], ['Mod Mike', 'reserved']] as Any[]) {
        const r = await name(x, n);
        same([r.status, r.why, r.ideas.length, new Set(r.ideas).size], [400, why, 3, 3], String(n));
    }
    same(await rows('select * from ww_players'), []);
});

await test('usernames: once in 7 days, by the clock of the server', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    const g = await guest(a, 1);
    await name(g, 'Deez');
    const x = await into(a, 1, g.key);
    clock += H;
    let r = await name(x, 'Santa');
    same([r.status, r.why, r.next, r.error, r.ideas], [409, 'early', START + 7 * DAY, 'You can change your name again in 7 days.', undefined]);
    same((await beat(x)).you, { name: 'Deez', hidden: false, badge: false, next: START + 7 * DAY, fix: null });
    clock = START + 4 * DAY;
    r = await call('name', { ...x, name: 'Santa', now: START + 30 * DAY, at: 0 });
    same([r.why, r.error], ['early', 'You can change your name again in 3 days.'], 'what the page says about the time does not matter');
    clock = START + 7 * DAY - 1;
    const back = await into(a, 1, x.key);
    same((await name(back, 'Santa')).why, 'early');
    clock += 1;
    const y = await into(a, 1);
    same((await name(y, 'Santa')).you, { name: 'Santa', hidden: false, badge: false, next: clock + 7 * DAY, fix: null });
    clock += M;
    same((await name(y, 'Claus')).why, 'early', 'and now 7 days again, without another hour for typos');
    same((await name(y, 'Santa')).why, 'same');
});

await test('usernames: in the first hour typos can be fixed, five times', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    const x = await guest(a, 1);
    await name(x, 'Captian');
    clock += 59 * M;
    same((await name(x, 'Captain')).you, { name: 'Captain', hidden: false, badge: false, next: null, fix: START + H });
    for (const n of ['Captain A', 'Captain B', 'Captain C', 'Captain D']) same((await name(x, n)).status, 200, n);
    const r = await name(x, 'Captain E');
    same([r.why, r.next], ['early', START + 59 * M + 7 * DAY], 'the sixth one has to wait');
    eth.owner.set(2, b.address);
    same((await name(await guest(b, 2), 'Captain B')).status, 200, 'a typo does not keep a name from others');
    same(await rows('select name from ww_old_names'), []);
    await fresh();
    eth.owner.set(1, a.address);
    const y = await guest(a, 1);
    await name(y, 'Captian');
    clock += 60 * M;
    same((await name(y, 'Captain')).why, 'early', 'after an hour it is over');
});

await test('usernames: an old name rests for 30 days, but you can have your own back', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    eth.owner.set(2, b.address);
    let x: Any = await guest(a, 1), y: Any = await guest(b, 2);
    await name(x, 'Deez');
    clock += 7 * DAY;
    [x, y] = [await into(a, 1), await guest(b, 2)];
    same((await name(x, 'Santa')).status, 200);
    const changed = clock;
    clock += 2 * DAY;
    const r = await name(y, 'd33z');
    same([r.status, r.why, r.error, r.ideas.length], [409, 'resting', 'Somebody was called “Deez” until a short while ago. That name is free again in 28 days.', 3]);
    clock = changed + 7 * DAY;
    x = await into(a, 1);
    same((await name(x, 'Deez')).status, 200, 'back again');
    same((await rows("select name from ww_old_names")).map((o) => o.name), ['Santa'], 'now the other one rests');
    clock = changed + 7 * DAY + 30 * DAY - 1;
    y = await guest(b, 2);
    same((await name(y, 'Santa')).why, 'resting');
    clock += 1;
    same((await name(y, 'Santa')).status, 200, 'after 30 days it is free for everybody');
});

await test('usernames: before you come in only with a whale that is yours, and then the name is there first', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    eth.owner.set(2, b.address);
    const x = await guest(a, 1);
    same((await name({ ...x, whale: 2 }, 'Deez')).why, 'not_yours');
    for (const odd of [undefined, null, -1, 10000, '1']) same((await name({ ...x, whale: odd as Any }, 'Deez')).status, 400, String(odd));
    for (const ticket of ['', null, 5, 'x']) same((await call('name', { ...x, ticket, name: 'Deez' })).status, 400, 'a broken ticket is not the same as none');
    eth.servers.forEach((s) => eth.mood.set(s, 'down'));
    same((await name(x, 'Deez')).why, 'trouble');
    eth.servers.forEach((s) => eth.mood.delete(s));
    same(await rows('select * from ww_players'), []);
    same((await call('enter', x)).why, 'name_first');
    same(await rows('select * from ww_seats'), [], 'no place is taken without a name');
    same((await name(x, 'Deez')).status, 200);
    same((await call('enter', x)).you.name, 'Deez');
});

await test('usernames: whose name was taken away is out at once, and back in with a new one', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    const g = await guest(a, 1);
    await name(g, 'Bad Word');
    const x = await into(a, 1, g.key);
    await rows('select ww_admin_reset($1, $2)', [a.address, 'Bad Word']);
    same((await beat(x)).why, 'name_again');
    same(await rows('select * from ww_seats'), [], 'the place is free');
    same((await call('enter', { key: x.key, whale: 1 })).why, 'name_again');
    same((await name(g, 'Santa')).status, 200);
    same((await into(a, 1, g.key)).you.name, 'Santa');
});

await test('usernames: in town only with the ticket that works', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    await name(await guest(a, 1), 'First');
    const key = await signIn(b);
    same((await call('name', { key, whale: 1, ticket: 'f'.repeat(64), name: 'Deez' })).why, 'gone');
    const old = await into(a, 1), x = await into(a, 1);
    same((await name(old, 'Deez')).why, 'elsewhere');
    same((await name(x, 'Deez')).status, 200);
    same((await call('name', { key, whale: 1, ticket: x.ticket, name: 'Santa' })).why, 'gone');
});

await test('usernames: a whale that wanders from wallet to wallet can not collect names', async () => {
    await fresh();
    const go = async (n: number) => { const w = wallet('wander' + n); eth.owner.set(1, w.address); return await name(await guest(w, 1), 'Name ' + 'abcdefgh'[n]); };
    for (let n = 0; n < 5; n++) same((await go(n)).status, 200);
    const r = await go(5);
    same([r.status, r.why, r.error], [409, 'many', 'This whale has already brought 5 new names to town this month. Please ask the team to give you one.']);
    clock += 30 * DAY + 1;
    same((await go(6)).status, 200);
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
    for (let n = 0; n < 25; n++) await login('wrong', '192.0.2.' + (50 + n));
    same((await login(PASSWORD, '192.0.2.200')).status, 429, 'thirty wrong ones from everywhere');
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
    for (const action of ['admin_town', 'admin_close', 'admin_find', 'admin_names', 'admin_hide', 'admin_reset', 'admin_give', 'admin_badge', 'admin_list', 'admin_list_add', 'admin_list_drop', 'admin_unban']) same((await call(action, { wallet: a.address, name: 'x' })).status, 401, action);
});

await test('admin: find a player by the number of the whale', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    eth.owner.set(2, cold.address);
    eth.stake(30, 31, d.address);
    eth.let('v2', cold.address, b.address);
    for (const [w, n, called] of [[a, 1, 'Deez'], [b, 2, 'Santa']] as [Wallet, number, string][]) { await name(await guest(w, n), called); await into(w, n); }
    let r = await admin('admin_find', { whale: 1 });
    same([r.owner, r.here, r.rows.map((x: Any) => [x.wallet, x.name, x.whale, x.here])], [a.address, a.address, [[a.address, 'Deez', 1, true]]]);
    r = await admin('admin_find', { whale: 2 });
    same([r.owner, r.here, r.rows.map((x: Any) => x.name)], [cold.address, b.address, ['Santa']], 'the cold wallet and the one that walks');
    r = await admin('admin_find', { whale: 31 });
    same([r.owner, r.here, r.rows], [d.address, null, []], 'never been here, but the owner is known');
    eth.servers.forEach((s) => eth.mood.set(s, 'down'));
    r = await admin('admin_find', { whale: 1 });
    same([r.owner, r.rows.length], [null, 1], 'also without Ethereum');
    same((await admin('admin_find', { name: 'ee' })).rows.map((x: Any) => x.name), ['Deez']);
    same((await admin('admin_find', { name: '%' })).rows, []);
    for (const typed of ['DEEZ', 'd33z', 'De ez', 'D']) same((await admin('admin_find', { name: typed })).rows.map((x: Any) => x.name), ['Deez'], typed);
    await rows("update ww_players set name = 'ТОМАТ', name_read = $1, name_look = $2 where wallet = $3", [Names.keys('ТОМАТ').read, Names.keys('ТОМАТ').look, b.address]);
    same((await admin('admin_find', { name: 'TOMAT' })).rows.map((x: Any) => x.name), ['ТОМАТ'], 'what it looks like is enough');
    await rows("update ww_players set name = 'Santa', name_read = 'santa', name_look = 'santa' where wallet = $1", [b.address]);
    same((await admin('admin_names')).rows.map((x: Any) => x.name).sort(), ['Deez', 'Santa']);
    for (const odd of [{}, { whale: 10000 }, { whale: 'x' }, { name: '' }]) same((await admin('admin_find', odd)).status, 400);
});

await test('admin: hide a name, and show it again', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    await name(await guest(a, 1), 'Deez');
    const x = await into(a, 1);
    same((await admin('admin_hide', { wallet: a.address, hidden: true })).status, 200);
    same((await beat(x)).you.hidden, true);
    clock += 7 * DAY;
    same((await name(await into(a, 1), 'Santa')).you.hidden, true, 'a new name stays hidden until somebody has looked at it');
    same((await admin('admin_hide', { wallet: a.address, hidden: false })).status, 200);
    same((await into(a, 1)).you.hidden, false);
    same((await admin('admin_hide', { wallet: b.address, hidden: true })).status, 404);
});

await test('admin: take a bad name away: the player picks a new one, and nobody can use the old one', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    eth.owner.set(2, b.address);
    const x = await guest(a, 1);
    await name(x, 'Bad Word');
    clock += 2 * H;
    same((await admin('admin_reset', { wallet: a.address })).status, 400, 'it has to say which name');
    const other = await admin('admin_reset', { wallet: a.address, name: 'Another' });
    same([other.status, other.why], [409, 'changed'], 'the player was faster and has a new name');
    same((await admin('admin_reset', { wallet: a.address, name: 'Bad Word' })).status, 200);
    const again = await name(x, 'badword');
    same([again.why, again.error, again.ideas.length], ['banned', 'The name “badword” can’t be used here.', 3]);
    same((await name(await guest(b, 2), 'Bad Word')).why, 'banned');
    same((await name(x, 'Santa')).status, 200, 'without waiting 7 days');
    const list = (await admin('admin_list')).banned;
    same(list.map((o: Any) => o.name), ['Bad Word']);
    same((await admin('admin_unban', { id: list[0].id })).status, 200);
    same((await name(await guest(b, 2), 'Bad Word')).status, 200, 'allowed again');
    same((await admin('admin_reset', { wallet: c.address, name: 'x' })).status, 404);
});

await test('admin: give a reserved name to the right wallet, with the gold badge', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    eth.owner.set(2, b.address);
    same((await admin('admin_give', { wallet: a.address, whale: 1, name: 'Champ', badge: true })).status, 200);
    const x = await into(a, 1);
    same(x.you, { name: 'Champ', hidden: false, badge: true, next: START + 7 * DAY, fix: null }, 'there before the first visit');
    const y = await guest(b, 2);
    same((await name(y, 'Champ')).why, 'reserved');
    const r = await admin('admin_give', { wallet: b.address, whale: 2, name: 'Ch4mp', badge: false });
    same([r.status, r.error], [409, '“Ch4mp” looks too much like “Champ”, and somebody already has that name.']);
    same((await admin('admin_give', { wallet: b.address, whale: 2, name: 'x', badge: false })).status, 400);
    same((await admin('admin_give', { wallet: 'nobody', whale: 2, name: 'Doc', badge: false })).status, 400);
    clock += 7 * DAY;
    same((await name(await into(a, 1), 'Santa')).you, { name: 'Santa', hidden: false, badge: true, next: clock + 7 * DAY, fix: null }, 'the badge belongs to the wallet');
    same((await admin('admin_badge', { wallet: a.address, badge: false })).status, 200);
    same((await into(a, 1)).you.badge, false);
    same((await admin('admin_give', { wallet: b.address, whale: 2, name: 'Champ', badge: true })).status, 200, 'a resting name can be given by the owner');
    same((await into(b, 2)).you.name, 'Champ');
});

await test('admin: the list of reserved names', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    eth.owner.set(2, b.address);
    await name(await guest(a, 1), 'Santa');
    same((await admin('admin_list')).list, [...LIST].sort((x, y) => x.name.toLowerCase() < y.name.toLowerCase() ? -1 : 1));
    const r = await admin('admin_list_add', { name: '5anta', inside: true });
    same([r.status, r.who], [200, [{ name: 'Santa', whale: 1 }]], 'and it says who has such a name already');
    const y = await guest(b, 2);
    same([(await name(y, 'Santa')).why, (await name(y, 'Little Santa')).why], ['reserved', 'reserved']);
    same((await admin('admin_list_drop', { name: '5anta' })).status, 200);
    same((await name(y, 'Little Santa')).status, 200);
    same((await admin('admin_list_add', { name: '<b>', inside: false })).status, 400);
});

await test('admin: the emergency switch, and who is in town', async () => {
    await fresh();
    eth.owner.set(1, a.address);
    const x = await into(a, 1);
    let t = await admin('admin_town');
    same([t.closed, t.here, t.names], [null, 1, 1]);
    same((await admin('admin_close', { closed: true })).status, 200);
    same((await beat(x)).why, 'closed');
    t = await admin('admin_town');
    same(t.closed, clock);
    same((await admin('admin_close', { closed: false })).status, 200);
    same((await beat(x)).status, 200);
});

await test('no answer to a player ever has a wallet address in it, only their own message', () => {
    const wrong = replies.filter((r) => !r.action.startsWith('admin_') && r.action !== 'ask' && /0x[0-9a-f]{8}/i.test(r.text));
    same(wrong.slice(0, 3), []);
    yes(replies.length > (share ? 100 : 300), 'looked at ' + replies.length);
});

await pg.close();

/* ---------- the page's own copy of the words (world/wallet.js and world/gate.js) ---------- */

const page = createRequire(import.meta.url);

await test('page: only the exact message for this page and this wallet gets to the wallet', () => {
    const { fits } = page('../world/wallet.js'), w = wallet('A').address, at = Date.UTC(2026, 11, 30, 12), here = { host: 'ssow-fan-site.vercel.app', uri: 'https://ssow-fan-site.vercel.app/world/' };
    const make = (more = {}) => Message.text({ ...here, wallet: w, nonce: Message.nonce(), at, until: at + 300000, ...more }), good = make();
    same(fits(good, { ...here, wallet: w }), /Nonce: (.*)/.exec(good)![1], 'it gives the number of the message');
    same(fits(good, { ...here, wallet: Message.checksum(w) }), /Nonce: (.*)/.exec(good)![1]);
    const wrong: [string, string][] = [
        ['another wallet', make({ wallet: B })], ['another site', make({ host: 'evil.example' })], ['another page', make({ uri: 'https://ssow-fan-site.vercel.app/poker.html' })],
        ['something behind it', good + '\nI also give away my whales.'], ['a line in the middle', good.replace('Version: 1', 'Version: 1\nResources: x')], ['another word', good.replace('free', 'nice')],
        ['another chain', good.replace('Chain ID: 1', 'Chain ID: 10')], ['no number', good.replace(/Nonce: .*/, 'Nonce: ')], ['a strange number', good.replace(/Nonce: .*/, 'Nonce: a b')], ['no date', good.replace(/Issued At: .*/, 'Issued At: today')],
        ['a line at the start', '\n' + good], ['valid for a year', make({ until: at + 365 * 86400000 })], ['nothing', '']
    ];
    for (const [what, text] of wrong) same(fits(text, { ...here, wallet: w }), null, what);
    for (const odd of [null, undefined, 5, {}]) same(fits(odd, { ...here, wallet: w }), null);
});

await test('page: it counts days, hours and minutes in the same words as the server', () => {
    const { wait } = page('../world/gate.js');
    for (const ms of [0, 1, 59999, 60000, 60001, 3599999, 3600000, 3600001, 7200000, 86399999, 86400000, 86400001, 3 * 86400000, 604800000]) same(wait(ms), Names.wait(ms), String(ms));
});

await test('page: it has friendly words for every refusal', () => {
    const { WORDS } = page('../world/gate.js'), code = Deno.readTextFileSync(new URL('../supabase/functions/whale-world/handler.ts', import.meta.url));
    const whys = [...code.slice(code.indexOf('const WORDS'), code.indexOf('export function createHandler')).matchAll(/^    (\w+): '/gm)].map((m) => m[1]);
    yes(whys.length > 12, 'found only ' + whys);
    for (const why of whys) yes(typeof WORDS[why] === 'string' && WORDS[why].length > 10, why);
    const { say } = page('../world/gate.js');
    same([say('sold'), say('constructor'), say('toString'), say(undefined)], [WORDS.sold, WORDS.broken, WORDS.broken, WORDS.broken], 'never anything else than these words');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed) Deno.exit(1);
