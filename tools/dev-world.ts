// ============================================================
// Whale World's gate on your own computer.
//
//     npx deno@2 run -A tools/dev-world.ts [--pretend] [--port=8790]
//
// You don't have to start it by hand: tools/world-phone.js does. It
// runs the real gate (supabase/functions/whale-world) with a database
// in memory. When it stops, all names are gone. Nothing touches the
// live project.
//
// Your own wallet works here like on the site: the real Ethereum says
// which whales are yours. For everything you can't try with it there
// are test wallets (WALLETS below), with whales that are locked in a
// bridge to another chain and so belong to no player.
//
// --pretend: only the pretend Ethereum, nothing goes to the internet.
//
// POST /dev { does, ... } are the buttons of the test panel (try.js):
//   wallets                    → the test wallets
//   sign { wallet, text }      → what such a wallet signs (text in hex)
//   clock { add } or { set }   → the server's clock, ms ahead of now
//   sell { whale }             → a test whale goes to somebody else
//   back                       → all test whales where they were
//   ethereum { down }          → nobody can look up whales
// ============================================================

import { secp256k1 } from 'npm:@noble/curves@1.9.7/secp256k1';
import { keccak_256 } from 'npm:@noble/hashes@1.8.0/sha3';
import { type Chain, createChain } from '../supabase/functions/whale-world/chain.ts';
import { createHandler } from '../supabase/functions/whale-world/handler.ts';
import { createIndexer } from '../supabase/functions/whale-world/indexer.ts';
import * as Message from '../supabase/functions/whale-world/message.ts';
import { makeLocalDb } from './dev-backend.ts';
import { pretendEthereum } from './world-ethereum.ts';

const pretend = Deno.args.includes('--pretend');
const port = Number(Deno.args.find((a) => a.startsWith('--port='))?.slice(7) ?? 8790);

/* ---------- test wallets: their keys are no secret, and never hold anything ---------- */

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const enc = new TextEncoder();
function wallet(id: string, name: string) {
    const key = keccak_256(enc.encode('whale world dev wallet ' + id));
    return { id, name, key, address: '0x' + hex(keccak_256(secp256k1.getPublicKey(key, false).slice(1)).slice(12)) };
}
const WALLETS = [wallet('one', 'One whale'), wallet('many', '40 whales'), wallet('mixed', 'Staked and cold'), wallet('none', 'No whale')];
const [one, many, mixed] = WALLETS, cold = wallet('cold', 'Cold'), other = wallet('other', 'Somebody else');
const MANY = [5714, 7790, 592, 1093, 1302, 1400, 1461, 1472, 1490, 1729, 1730, 1931, 2108, 2110, 2116, 2224, 2397, 2714, 2716, 2981, 3055, 3175, 3455, 3465, 3466, 3542, 3583, 3586, 3592, 3727, 3728, 3730, 3733, 3743, 3744, 3745, 3778, 3889, 3956, 3960];
const eth = pretendEthereum();
function asBefore() {
    [eth.owner, eth.orca, eth.pair].forEach((m) => m.clear());
    eth.v2.length = 0;
    eth.owner.set(4203, one.address);
    MANY.forEach((n) => eth.owner.set(n, many.address));
    eth.owner.set(8541, mixed.address);
    eth.stake(450, 559, mixed.address);
    eth.owner.set(4032, cold.address);
    eth.let('v2', cold.address, mixed.address);
}
asBefore();
const TEST = new Set(eth.owner.keys()), testers = new Set([...WALLETS, cold, other].map((w) => w.address));

/* ---------- Ethereum: the real one, and the pretend one for the test whales and wallets ---------- */

const fake = createChain({ ask: eth.ask, servers: eth.servers }), real = createChain();
const ofTest = (w: string) => testers.has(w.toLowerCase());
const both: Chain = {
    ...real,
    async owners(whales, firsts) {
        const mine = whales.filter((n) => TEST.has(n)), rest = whales.filter((n) => !TEST.has(n));
        return new Map([...(mine.length ? await fake.owners(mine, firsts) : []), ...(rest.length ? await real.owners(rest, firsts) : [])]);
    },
    delegated: (all) => Promise.all(all.map(async (a) => (await (ofTest(a.wallet) ? fake : real).delegated([a]))[0])),
    async holdings(wallets) {
        const mine = wallets.filter(ofTest), rest = wallets.filter((w) => !ofTest(w));
        return new Map([...(mine.length ? await fake.holdings(mine) : []), ...(rest.length ? await real.holdings(rest) : [])]);
    },
    async balances(wallets) {
        const mine = wallets.filter(ofTest), rest = wallets.filter((w) => !ofTest(w));
        return new Map([...(mine.length ? await fake.balances(mine) : []), ...(rest.length ? await real.balances(rest) : [])]);
    },
    staked: async () => [...await fake.staked(), ...(await real.staked()).filter((s) => !TEST.has(s.whale))],
    vaults: (w) => (ofTest(w) ? fake : real).vaults(w),
    isContract: (w) => (ofTest(w) ? fake : real).isContract(w)
};

/* "nobody can look up whales": all servers are away */
let away = false;
const nowhere = createChain({ ask: () => Promise.reject(new Error('away')), servers: ['https://away.test'], patience: 50 });
const usual = pretend ? fake : both;
const chain = Object.fromEntries(Object.keys(usual).map((k) => [k, (...a: unknown[]) => {
    const from = (away ? nowhere : usual) as unknown as Record<string, (...a: unknown[]) => unknown>;
    return from[k](...a);
}])) as unknown as Chain;

/* ---------- the gate ---------- */

const { client } = await makeLocalDb();
let ahead = 0;
const now = () => Date.now() + ahead;
const HOME = /^http:\/\/(localhost|127(\.\d+){3}|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2})(:\d+)?$/;
const home = (origin: string) => HOME.test(origin) ? { host: origin.slice(7), uri: origin + '/world/' } : null;
const user = Deno.env.get('SSOW_INDEXER_USER'), word = Deno.env.get('SSOW_INDEXER_PASSWORD');
const password = Deno.env.get('WORLD_ADMIN_PASSWORD') ?? 'local-' + crypto.randomUUID().slice(0, 13), serverKey = crypto.randomUUID() + crypto.randomUUID();
let asked: number[] = [];
const indexer = pretend || !user ? undefined : createIndexer({
    user, password: word,
    may: () => { asked = asked.filter((t) => t > Date.now() - 60000); return Promise.resolve(asked.length < 40 && !!asked.push(Date.now())); }
});
const handle = createHandler(client, { now, chain, home, password: () => password, serverKey: () => serverKey, ...(indexer ? { indexer: { whalesOf: (w: string) => (ofTest(w) ? Promise.resolve(null) : indexer.whalesOf(w)) } } : {}) });

/* ---------- the test panel ---------- */

// deno-lint-ignore no-explicit-any
const DOES: Record<string, (b: any) => unknown> = {
    wallets: () => WALLETS.map((w) => ({ id: w.id, name: w.name, address: Message.checksum(w.address) })),
    sign(b) {
        const w = WALLETS.find((x) => x.address === String(b.wallet).toLowerCase());
        if (!w) throw new Error('no such test wallet');
        const body = Uint8Array.from(String(b.text).replace(/^0x/, '').match(/../g) ?? [], (x) => parseInt(x, 16)), head = enc.encode('\x19Ethereum Signed Message:\n' + body.length);
        const s = secp256k1.sign(keccak_256(new Uint8Array([...head, ...body])), w.key);
        return '0x' + hex(s.toCompactRawBytes()) + (s.recovery + 27).toString(16);
    },
    clock(b) { ahead = b.set === undefined ? ahead + Number(b.add) : Number(b.set); return { ahead }; },
    sell(b) {
        if (!TEST.has(b.whale)) throw new Error('only test whales can be sold here');
        eth.unstake(b.whale);
        eth.owner.set(b.whale, other.address);
        return true;
    },
    back() { asBefore(); return true; },
    ethereum(b) { away = b.down === true; return { away }; }
};

Deno.serve({
    port, hostname: '127.0.0.1',
    onListen: (at) => console.log('ready ' + JSON.stringify({ port: at.port, password, indexer: !!indexer }))
}, async (req) => {
    if (new URL(req.url).pathname !== '/dev') return await handle(req);
    const say = (status: number, o: unknown) => Response.json(o, { status });
    if (req.method !== 'POST' || !home(req.headers.get('origin') ?? '')) return say(403, { error: 'only from the test panel' });
    try {
        const b = await req.json();
        return Object.hasOwn(DOES, b.does) ? say(200, await DOES[b.does](b)) : say(400, { error: 'unknown' });
    } catch (e) { return say(400, { error: (e as Error).message }); }
});

/* started by world-phone.js or a test: stops together with it */
if (Deno.args.includes('--with-parent')) (async () => { for await (const _ of Deno.stdin.readable) { /* nothing to read */ } Deno.exit(); })();
