// ============================================================
// Whale World's gate: the SSoW indexer, asked first for the list of
// a holder's whales. It knows staked whales too.
//
//   createIndexer({ user, password, may }).whalesOf(wallet)
//       → whale numbers, or null: it does not know, is too slow, too
//         busy, too far behind, or there is no login. Never an error.
//
// Only for the list. Whether a whale is really yours is always
// checked on Ethereum (chain.ts), so a wrong list lets nobody in.
//
// may() counts the questions: the indexer allows 60 a minute.
// The login is a secret on the server and goes nowhere else.
// ============================================================

import { OG } from './chain.ts';

const HOME = 'https://indexer.secretsocietyofwhales.com';
const PATIENCE = 4000;                       // ms for one page
const PAGES = 10;
const BEHIND = 3600000;                      // ms: older news than this don't count
const BIG = 2000000;                         // characters

// deno-lint-ignore no-explicit-any
type Any = any;

class No extends Error { constructor(public status: number) { super('HTTP ' + status); } }

/* looks through an answer, whatever it is wrapped in: the list of tokens, the address of the next page, and "I don't know yet" */
function read(page: Any) {
    const found = { list: null as Any[] | null, next: null as string | null, unknown: false };
    const look = (v: Any, depth: number) => {
        if (v === 'not_yet_observed') found.unknown = true;
        if (!v || typeof v !== 'object' || depth > 4) return;
        if (Array.isArray(v)) {
            if (!found.list && v.every((x) => x && typeof x === 'object' && 'token_id' in x)) found.list = v;
            return;
        }
        for (const [name, one] of Object.entries(v)) {
            if (name === 'continuation_cursor' && typeof one === 'string' && one) found.next = one;
            else look(one, depth + 1);
        }
    };
    look(page, 0);
    return found;
}

export function createIndexer(o: {
    user?: string; password?: string; may?: () => Promise<boolean>; now?: () => number; patience?: number;
    ask?: (url: string, init: RequestInit) => Promise<Response>;
}) {
    const ask = o.ask ?? fetch, may = o.may ?? (() => Promise.resolve(true)), now = o.now ?? Date.now;
    const login = o.user && o.password ? 'Basic ' + btoa(String.fromCharCode(...new TextEncoder().encode(o.user + ':' + o.password))) : null;
    let chain = 'ethereum';                  // what the indexer calls it; learn() asks when that is wrong

    async function get(path: string, about: Record<string, string>): Promise<Any> {
        if (!await may()) throw new Error('asked often enough for this minute');
        const url = new URL(HOME + path), stop = new AbortController(), timer = setTimeout(() => stop.abort(new Error('too slow')), o.patience ?? PATIENCE);
        Object.entries(about).forEach(([k, v]) => url.searchParams.set(k, v));
        try {
            const res = await ask(url.href, { headers: { authorization: login!, accept: 'application/json' }, signal: stop.signal, redirect: 'error' });
            const text = await res.text();
            if (!res.ok) throw new No(res.status);
            if (text.length > BIG) throw new Error('far too long');
            return JSON.parse(text);
        } finally { clearTimeout(timer); }
    }

    async function learn(): Promise<boolean> {
        const pair = (await get('/api/v1/index-status', {})).pairs.find((p: Any) => String(p.contract_address).toLowerCase() === OG);
        if (!pair || pair.chain === chain) return false;
        chain = String(pair.chain);
        return true;
    }

    async function pages(wallet: string): Promise<number[] | null> {
        const out = new Set<number>();
        let cursor: string | null = null;
        for (let n = 0; n < PAGES; n++) {
            const page = read(await get('/api/v1/wallets/' + wallet + '/tokens', { chain, contract_address: OG, ...(cursor ? { continuation_cursor: cursor } : {}) }));
            if (page.unknown || !page.list) return null;
            for (const one of page.list) {
                if (one.chain !== chain || String(one.contract_address).toLowerCase() !== OG) continue;
                if (!Number.isInteger(one.token_id) || one.token_id < 0 || one.token_id > 9999) continue;
                const seen = Date.parse(one.freshness?.observed_at ?? '');
                if (seen < now() - BEHIND) return null;
                out.add(one.token_id);
            }
            cursor = page.next;
            if (!cursor) return [...out].sort((a, b) => a - b);
        }
        return null;                         // more pages than anybody can have
    }

    async function whalesOf(wallet: string): Promise<number[] | null> {
        if (!login) return null;
        try { return await pages(wallet); }
        catch (e) {
            if (!(e instanceof No) || ![400, 404, 422].includes(e.status)) return null;
            try { return await learn() ? await pages(wallet) : null; } catch { return null; }
        }
    }

    return { whalesOf };
}
export type Indexer = ReturnType<typeof createIndexer>;
