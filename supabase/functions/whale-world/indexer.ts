// ============================================================
// Whale World's gate: the SSoW indexer knows which whales a wallet has,
// staked ones too.
//
// NOT IN USE YET. The gate knows a player's Discord account, but not
// their wallets. As soon as something can tell which wallets belong to a
// Discord account, proof.ts asks here for the whales in them.
//
//   createIndexer({ user, password, may }).whalesOf(wallet)
//       → whale numbers, or null: it does not know, is too slow, too
//         busy, too far behind, or there is no login. Never an error.
//
// Its lists don't say how old they are. Every five minutes it is asked
// how far it has read (index-status): when that is more than an hour
// ago, its lists don't count, or a new whale would be missing.
//
// may() counts the questions: the indexer allows 60 a minute.
// The login is a secret on the server and goes nowhere else
// (SSOW_INDEXER_USER and SSOW_INDEXER_PASSWORD).
// ============================================================

import { readUpTo } from './read.ts';

export const OG = '0x88091012eedf8dba59d08e27ed7b22008f5d6fe5';      // the original whales on Ethereum
const HOME = 'https://indexer.secretsocietyofwhales.com';
const PATIENCE = 6000;                       // ms for everything together
const PAGES = 5;                             // of 20 whales. Seven holders have more: for them it does not know
const BEHIND = 3600000;                      // ms: older news than this don't count
const AGAIN = 300000;                        // ms between two looks at how old the news are
const NEEDS = ['ownership', 'tenure', 'vault'];
const BIG = 2000000;                         // bytes

// deno-lint-ignore no-explicit-any
type Any = any;

export function createIndexer(o: {
    user?: string; password?: string; may?: () => Promise<boolean>; now?: () => number; patience?: number;
    ask?: (url: string, init: RequestInit) => Promise<Response>;
}) {
    const ask = o.ask ?? fetch, may = o.may ?? (() => Promise.resolve(true)), now = o.now ?? Date.now;
    const login = o.user && o.password ? 'Basic ' + btoa(String.fromCharCode(...new TextEncoder().encode(o.user + ':' + o.password))) : null;
    let state = { at: -Infinity, chain: null as string | null };      // chain: what it calls Ethereum; null: its news are too old

    async function get(path: string, about: Record<string, string>, signal: AbortSignal): Promise<Any> {
        signal.throwIfAborted();
        if (!await may()) throw new Error('asked often enough for this minute');
        const url = new URL(HOME + path);
        Object.entries(about).forEach(([k, v]) => url.searchParams.set(k, v));
        const res = await ask(url.href, { headers: { authorization: login!, accept: 'application/json' }, signal, redirect: 'error' });
        if (!res.ok) { await res.body?.cancel(); throw new Error('HTTP ' + res.status); }
        return JSON.parse(await readUpTo(res, BIG));
    }

    async function upToDate(signal: AbortSignal): Promise<string | null> {
        if (now() - state.at < AGAIN) return state.chain;
        const pair = (await get('/api/v1/index-status', {}, signal)).pairs.find((p: Any) => String(p.contract_address).toLowerCase() === OG);
        const good = NEEDS.every((name) => pair.classes.some((c: Any) =>
            c.data_class === name && c.initial_indexing_complete === true && Date.parse(c.last_refreshed_at ?? '') >= now() - BEHIND));
        state = { at: now(), chain: good ? String(pair.chain) : null };
        return state.chain;
    }

    async function pages(wallet: string, signal: AbortSignal): Promise<number[] | null> {
        const chain = await upToDate(signal), out = new Set<number>();
        if (!chain) return null;
        let cursor: string | null = null;
        for (let n = 0; n < PAGES; n++) {
            const page = await get('/api/v1/wallets/' + wallet + '/tokens', { chain, contract_address: OG, ...(cursor ? { continuation_cursor: cursor } : {}) }, signal);
            /* not_yet_observed: what it has not read to the end yet */
            if (!Array.isArray(page.data) || !Array.isArray(page.not_yet_observed) || page.not_yet_observed.length) return null;
            for (const one of page.data) {
                if (one?.chain !== chain || String(one.contract_address).toLowerCase() !== OG) continue;
                if (Number.isInteger(one.token_id) && one.token_id >= 0 && one.token_id <= 9999) out.add(one.token_id);
            }
            cursor = page.continuation_cursor || null;
            if (!cursor) return [...out].sort((a, b) => a - b);
        }
        return null;
    }

    async function whalesOf(wallet: string): Promise<number[] | null> {
        if (!login) return null;
        const stop = new AbortController(), timer = setTimeout(() => stop.abort(new Error('too slow')), o.patience ?? PATIENCE);
        try { return await pages(wallet, stop.signal); } catch { return null; } finally { clearTimeout(timer); }
    }

    return { whalesOf };
}
export type Indexer = ReturnType<typeof createIndexer>;
