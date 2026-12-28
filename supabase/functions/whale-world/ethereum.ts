// ============================================================
// Whale World's gate: what Ethereum itself says about the original
// whales. It is asked when the SSoW indexer is behind or away
// (proof.ts). Only reading, from free public servers: no key, no
// transaction. They get to see the address of a wallet, nothing else.
//
//   owners(whales)      whose whale is it right now, and is it staked?
//                       Whoever holds it, or whoever staked it at the
//                       Cigar Club. Not in the answer: nobody can tell.
//                       This decides who walks as a whale: two servers
//                       have to say the same, otherwise a third one
//                       decides. If that is not possible it is an Away.
//   holdings(wallet)    the whales in a wallet, without staked ones
//   stakedBy(wallet)    those that it has staked. It needs the list of
//                       all staked whales, which is kept for a while
//     These two only make lists. One server is enough for them, and
//     owners() has the last word.
//
// The staking contract writes a pair of whales down under the first
// one only. Both belong to the same player, so ask for them together.
//
// Many questions go into one (Multicall3). When all servers are too
// busy, it tries once more a moment later.
// ============================================================

import { OG } from './indexer.ts';
import { Away, readUpTo } from './read.ts';

const CLUB = '0x75ae4d64df4d08e5067ca7820583ef5d63d13474';
const MANY = '0xca11bde05977b3631167028862be2a173976ca11';

const OWNER_OF = '0x6352211e', BALANCE_OF = '0x70a08231', NTH_OF = '0x2f745c59';
const WITH_ORCA = '0xabc5108d', WITH_WHALE = '0xb4134c73';

/* Tried out on 2026-12-29 with ten big questions at once: the first three answered them all, the others are spares, in this order */
const SERVERS = ['https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org', 'https://eth.blockrazor.xyz', 'https://ethereum.public.blockpi.network/v1/rpc/public', 'https://rpc.mevblocker.io', 'https://gateway.tenderly.co/public/mainnet'], GOOD = 3;
const PATIENCE = 4000;                       // ms for one server
const LONG = 12000;                         // ms: after that no other server is asked, because the page waits 45 seconds
const AGAIN = 6000, PAUSE = 500;             // ms: when no server could answer sooner than this, once more after a pause of one to two of these
const KEPT = 600000;                         // ms: how long the list of all staked whales is good. It only gives hints
const AT_ONCE = 400;                         // questions in one request
const FEW = 12;                              // whales asked for right away; who has more costs a second request
const MOST = 1000;                           // whales of one wallet
const BIG = 4000000;                         // bytes: no honest answer is longer

type Question = [to: string, data: string];
type Answer = string | null;                 // without 0x; null: this question failed
export type Ask = (server: string, body: string, signal: AbortSignal) => Promise<unknown>;
export type Whose = { owner: string; staked: boolean };

const word = (v: string | number) => (typeof v === 'number' ? v.toString(16) : v.slice(2).toLowerCase()).padStart(64, '0');
const at = (h: string, i: number) => { const w = h.slice(64 * i, 64 * i + 64); if (!/^[0-9a-f]{64}$/.test(w)) throw new Error('the answer ends too early'); return w; };
const int = (h: string, i: number) => { const n = BigInt('0x' + at(h, i)); if (n > 0xffffffffn) throw new Error('a number that can’t be right'); return Number(n); };
const upTo = (most: number, h: string, i = 0) => { const n = int(h, i); if (n > most) throw new Error('a number that can’t be right'); return n; };
const whaleIn = (h: string, i = 0) => upTo(9999, h, i), howMany = (h: string) => upTo(10000, h);
/* a list with a hole in it is no list */
const there = (a: Answer): string => { if (a === null) throw new Error('an answer is missing'); return a; };
const who = (h: string, i: number) => '0x' + at(h, i).slice(24);
const NOBODY = '0x' + '0'.repeat(40);

function chunks<T>(all: T[], size: number): T[][] {
    const out = [];
    for (let i = 0; i < all.length; i += size) out.push(all.slice(i, i + size));
    return out;
}

/* aggregate3((address target, bool allowFailure, bytes callData)[]), and back: (bool success, bytes returnData)[] */
function pack(all: Question[]): string {
    let heads = '', tails = '';
    for (const [to, data] of all) {
        const body = data.slice(2);
        heads += word(32 * all.length + tails.length / 2);
        tails += word(to) + word(1) + word(96) + word(body.length / 2) + body.padEnd(Math.ceil(body.length / 64) * 64, '0');
    }
    return '0x82ad56cb' + word(32) + word(all.length) + heads + tails;
}
function unpack(raw: unknown, count: number): Answer[] {
    if (typeof raw !== 'string' || !raw.startsWith('0x')) throw new Error('no answer');
    const h = raw.slice(2).toLowerCase();
    const list = int(h, 0) / 32 + 1;
    if (int(h, list - 1) !== count) throw new Error('not as many answers as questions');
    return Array.from({ length: count }, (_, k) => {
        const one = list + int(h, list + k) / 32, body = one + int(h, one + 1) / 32, size = int(h, body) * 2, from = (body + 1) * 64;
        if (h.length < from + size) throw new Error('the answer ends too early');
        return int(h, one) === 1 && size ? h.slice(from, from + size) : null;
    });
}

async function overHttp(server: string, body: string, signal: AbortSignal): Promise<unknown> {
    const res = await fetch(server, { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal, redirect: 'error' });
    if (!res.ok) { await res.body?.cancel(); throw new Error('HTTP ' + res.status); }
    return JSON.parse(await readUpTo(res, BIG));
}

export function createEthereum(o: { ask?: Ask; servers?: string[]; patience?: number; pause?: number; now?: () => number } = {}) {
    const ask = o.ask ?? overHttp, servers = o.servers ?? SERVERS, patience = o.patience ?? PATIENCE, pause = o.pause ?? PAUSE, now = o.now ?? Date.now;

    async function rpc(server: string, method: string, params: unknown[]): Promise<unknown> {
        const stop = new AbortController(), timer = setTimeout(() => stop.abort(new Error('too slow')), patience);
        try {
            const r = await ask(server, JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), stop.signal) as { result?: unknown };
            if (!r || r.result === undefined || r.result === null) throw new Error('no answer');
            return r.result;
        } finally { clearTimeout(timer); }
    }
    const put = async (server: string, all: Question[]) => all.length ? unpack(await rpc(server, 'eth_call', [{ to: MANY, data: pack(all) }, 'latest']), all.length) : [];

    /* a line of servers, the good ones first and in a new order every time; next(does) goes to the next one until it works */
    function line() {
        const rest = servers.map((s, i) => ({ s, k: i < GOOD ? Math.random() : i })).sort((a, b) => a.k - b.k).map((x) => x.s), from = Date.now();
        return async function next<T>(does: (server: string) => Promise<T>): Promise<T> {
            for (;;) {
                const server = rest.shift();
                if (!server || Date.now() - from > LONG) throw new Away('no Ethereum server answers');
                try { return await does(server); } catch { /* the next one */ }
            }
        };
    }

    /* does it, and once more after a pause when that failed quickly: then the servers were only busy */
    async function patiently<T>(does: () => Promise<T>): Promise<T> {
        const from = Date.now();
        try { return await does(); } catch (e) { if (!(e instanceof Away) || Date.now() - from > AGAIN) throw e; }
        await new Promise((ok) => setTimeout(ok, pause * (1 + Math.random())));
        return await does();
    }

    /* what two servers say, or two of three */
    async function agreed(all: Question[]): Promise<Answer[]> {
        const next = line(), read = (server: string) => put(server, all);
        const [a, b] = await Promise.all([next(read), next(read)]);
        if (a.every((x, i) => x === b[i])) return a;
        const c = await next(read);
        return a.map((x, i) => {
            if (x === b[i] || x === c[i]) return x;
            if (b[i] === c[i]) return b[i];
            throw new Away('the Ethereum servers don’t agree');
        });
    }

    /* (uint16 other, address owner, uint256 since) */
    function stake(answer: Answer) {
        if (!answer) return null;
        const owner = who(answer, 1);
        return owner === NOBODY ? null : { other: whaleIn(answer), owner };
    }

    async function owners(whales: number[]): Promise<Map<number, Whose>> {
        const out = new Map<number, Whose>(), seconds = new Map<number, Set<string>>(), rows: { w: number; names: Set<string> }[] = [];
        const parts = await Promise.all(chunks(whales, Math.floor(AT_ONCE / 3)).map(async (part) => ({
            part, r: await patiently(() => agreed(part.flatMap((w): Question[] => [[OG, OWNER_OF + word(w)], [CLUB, WITH_ORCA + word(w)], [CLUB, WITH_WHALE + word(w)]])))
        })));
        for (const { part, r } of parts) part.forEach((w, i) => {
            const [held, orca, pair] = r.slice(3 * i, 3 * i + 3), holder = held ? who(held, 0) : NOBODY;
            if (holder === NOBODY) return;
            if (holder !== CLUB) { out.set(w, { owner: holder, staked: false }); return; }
            try {
                const a = stake(orca), b = stake(pair);
                rows.push({ w, names: new Set([a?.owner, b?.owner].filter((x) => x !== undefined)) });
                if (b) seconds.set(b.other, (seconds.get(b.other) ?? new Set()).add(b.owner));
            } catch { /* nobody can tell */ }
        });
        for (const { w, names } of rows) {
            const all = new Set([...names, ...seconds.get(w) ?? []]);
            if (all.size === 1) out.set(w, { owner: [...all][0], staked: true });            // two records with different owners: nobody can tell
        }
        return out;
    }

    /* the number and the list come from the same server: another one may know more or fewer */
    const holdings = (wallet: string): Promise<number[]> => patiently(() => line()(async (server) => {
        const nth = (n: number): Question => [OG, NTH_OF + word(wallet) + word(n)], first = await put(server, [[OG, BALANCE_OF + word(wallet)], ...Array.from({ length: FEW }, (_, n) => nth(n))]);
        const count = Math.min(MOST, howMany(there(first[0]))), all = first.slice(1, 1 + count).map((x) => whaleIn(there(x)));
        for (const some of chunks(Array.from({ length: Math.max(0, count - FEW) }, (_, n) => n + FEW), AT_ONCE)) all.push(...(await put(server, some.map(nth))).map((x) => whaleIn(there(x))));
        return all.sort((x, y) => x - y);
    }));

    /* whale → who staked it */
    const allStaked = (): Promise<Map<number, string>> => patiently(() => line()(async (server) => {
        const [count] = await put(server, [[OG, BALANCE_OF + word(CLUB)]]), here = new Set<number>(), out = new Map<number, string>();
        await Promise.all(chunks(Array.from({ length: howMany(there(count)) }, (_, n) => n), AT_ONCE).map(async (part) => {
            (await put(server, part.map((n): Question => [OG, NTH_OF + word(CLUB) + word(n)]))).forEach((x) => here.add(whaleIn(there(x))));
        }));
        await Promise.all(chunks([...here], AT_ONCE / 2).map(async (part) => {
            const r = await put(server, part.flatMap((w): Question[] => [[CLUB, WITH_ORCA + word(w)], [CLUB, WITH_WHALE + word(w)]]));
            part.forEach((w, i) => {
                const orca = stake(there(r[2 * i])), pair = stake(there(r[2 * i + 1]));
                if (orca) out.set(w, orca.owner); else if (pair) [w, pair.other].forEach((n) => out.set(n, pair.owner));
            });
        }));
        return out;
    }));
    let kept: { at: number; list: Promise<Map<number, string>> } | null = null;             // one question for all who come at the same time
    async function stakedBy(wallet: string): Promise<number[]> {
        if (!kept || now() - kept.at > KEPT) kept = { at: now(), list: allStaked() };
        const mine = kept;
        try { return [...await mine.list].filter((x) => x[1] === wallet).map((x) => x[0]); } catch (e) { if (kept === mine) kept = null; throw e; }
    }

    return { owners, holdings, stakedBy };
}
export type Ethereum = ReturnType<typeof createEthereum>;
