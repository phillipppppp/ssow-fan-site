// ============================================================
// Whale World's gate: the SSoW indexer knows which whales a wallet has,
// staked ones too.
//
//   createIndexer({ login }).whalesOf(wallet, may)
//       → { whales: their numbers, staked: those of them that are staked },
//         or null: it does not know, is too slow, too
//         busy, too far behind, or there is no login. Never an error.
//         Of more than 600 whales in one wallet these are the first 600.
//   createIndexer({ login }).atOnce(wallet, may)
//       → the same with one question only: null also when there are more
//         whales in it than one answer has
//   createIndexer({ login }).behind(may)
//       → are its news older than an hour, but still good enough?
//
// Its lists don't say how old they are. Every five minutes it is asked
// how far it has read (index-status). Its lists count while that is not
// more than three days ago; from an hour on the page says that new trades
// can take longer. With news of the last hour all is as usual again.
//
// may() counts the questions: the indexer allows 60 a minute. When it is
// away (two questions in a row without an answer) or had too many, nobody
// asks for half a minute, so that not every player has to wait for it.
// The login is a secret on the server and goes nowhere else
// (WORLD_INDEXER_USER and WORLD_INDEXER_PASSWORD). Our log says why there
// was no list, but never for which wallet.
// ============================================================

import { Away, readUpTo } from './read.ts';

export const OG = '0x88091012eedf8dba59d08e27ed7b22008f5d6fe5';      // the original whales on Ethereum
const HOME = 'https://indexer.secretsocietyofwhales.com';
const PATIENCE = 6000, TOGETHER = 20000;     // ms for one question, and for all pages of a wallet
const PAGES = 30;                            // of 20 whales
const QUIET = 30000;                         // ms without a question when it is away
const BEHIND = 3600000, TOO_FAR = 72 * BEHIND;      // ms: older news than this we call old; and older than that don't count
const AGAIN = 300000;                        // ms between two looks at how old the news are
const NEEDS = ['ownership', 'tenure', 'vault'];
const BIG = 2000000;                         // bytes

// deno-lint-ignore no-explicit-any
type Any = any;

export type Found = { whales: number[]; staked: number[] };
type Get = (path: string, about?: Record<string, string>) => Promise<Any>;
type May = () => Promise<boolean>;

export function createIndexer(o: {
    login: () => { user?: string; password?: string }; now?: () => number; patience?: number; together?: number;
    ask?: (url: string, init: RequestInit) => Promise<Response>;
}) {
    const ask = o.ask ?? fetch, now = o.now ?? Date.now;
    let state = { at: -Infinity, chain: null as string | null, old: false };      // chain: what it calls Ethereum; null: its news are too old to count
    let quiet = 0, missed = 0;               // until then nobody asks; so many questions in a row had no answer
    const noAnswer = (busy = false) => { if (++missed > 1 || busy) quiet = now() + QUIET; };

    function getter(login: string, may: May, all: AbortSignal): Get {
        return async (path, about = {}) => {
            all.throwIfAborted();
            if (!await may()) throw new Away('asked often enough for this minute');
            const url = new URL(HOME + path);
            Object.entries(about).forEach(([k, v]) => url.searchParams.set(k, v));
            let res: Response;
            try { res = await ask(url.href, { headers: { authorization: login, accept: 'application/json' }, signal: AbortSignal.any([all, AbortSignal.timeout(o.patience ?? PATIENCE)]), redirect: 'error' }); }
            catch (e) { if (!all.aborted) noAnswer(); throw e; }
            if (res.status === 429 || res.status >= 500) noAnswer(res.status === 429); else missed = 0;
            if (!res.ok) { await res.body?.cancel(); throw new Away('HTTP ' + res.status); }
            return JSON.parse(await readUpTo(res, BIG));
        };
    }

    async function upToDate(get: Get): Promise<string | null> {
        if (now() - state.at < AGAIN) return state.chain;
        const pair = (await get('/api/v1/index-status')).pairs.find((p: Any) => String(p.contract_address).toLowerCase() === OG);
        const since = (age: number) => NEEDS.every((name) => pair.classes.some((c: Any) =>
            c.data_class === name && c.initial_indexing_complete === true && Date.parse(c.last_refreshed_at ?? '') >= now() - age));
        const good = since(TOO_FAR);
        state = { at: now(), chain: good ? String(pair.chain) : null, old: good && !since(BEHIND) };
        return state.chain;
    }

    async function pages(wallet: string, get: Get, most: number): Promise<Found & { all: boolean }> {
        const chain = await upToDate(get), out = new Set<number>(), staked = new Set<number>();
        if (!chain) throw new Away('its news are too old');
        let cursor: string | null = null;
        for (let n = 0; n === 0 || (cursor && n < most); n++) {
            const page = await get('/api/v1/wallets/' + wallet + '/tokens', { chain, contract_address: OG, ...(cursor ? { continuation_cursor: cursor } : {}) });
            /* not_yet_observed: what it has not read to the end yet */
            if (!Array.isArray(page.data) || !Array.isArray(page.not_yet_observed) || page.not_yet_observed.length) throw new Away('it has not read everything yet');
            for (const one of page.data) {
                if (one?.chain !== chain || String(one.contract_address).toLowerCase() !== OG) continue;
                if (!Number.isInteger(one.token_id) || one.token_id < 0 || one.token_id > 9999) continue;
                out.add(one.token_id);
                if (one.staked === true) staked.add(one.token_id);
            }
            cursor = page.continuation_cursor || null;
        }
        const sorted = (all: Set<number>) => [...all].sort((a, b) => a - b);
        return { whales: sorted(out), staked: sorted(staked), all: !cursor };
    }

    async function asks<T>(may: May = () => Promise.resolve(true), what: (get: Get) => Promise<T>): Promise<T | null> {
        const { user, password } = o.login();
        if (!user || !password || now() < quiet) return null;
        const login = 'Basic ' + btoa(String.fromCharCode(...new TextEncoder().encode(user + ':' + password)));
        const stop = new AbortController(), timer = setTimeout(() => stop.abort(new Away('too many pages, or too slow')), o.together ?? TOGETHER);
        try { return await what(getter(login, may, stop.signal)); } catch (e) {
            console.error('No whales from the indexer:', e instanceof Away ? e.message : (e as Error)?.name);
            return null;
        } finally { clearTimeout(timer); }
    }

    const list = (wallet: string, may?: May, most = PAGES) => asks(may, (get) => pages(wallet, get, most));
    const found = (it: Found | null): Found | null => it && { whales: it.whales, staked: it.staked };
    async function whalesOf(wallet: string, may?: May): Promise<Found | null> { return found(await list(wallet, may)); }
    async function atOnce(wallet: string, may?: May): Promise<Found | null> { const it = await list(wallet, may, 1); return it?.all ? found(it) : null; }

    const behind = async (may?: May) => await asks(may, async (get) => { await upToDate(get); return state.old; }) === true;

    return { whalesOf, atOnce, behind };
}
export type Indexer = ReturnType<typeof createIndexer>;
