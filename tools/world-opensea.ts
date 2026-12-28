// ============================================================
// Whale World: a pretend OpenSea and a pretend SSoW indexer, for the
// tests and for playing on your own computer (dev-world.ts). They
// answer the few questions of the gate as the real ones do:
//
//   OpenSea  /api/v2/accounts/{wallet}?include=wallets, with our key
//            (docs.opensea.io, "Get account"): the profile that this
//            wallet belongs to, with all wallets that it shows to
//            everybody, or 404
//   indexer  /api/v1/index-status and /api/v1/wallets/{wallet}/tokens,
//            with our login; 20 whales on a page
//
//   const p = pretendWallets(now)
//   p.wallets    wallet → { bio, whales }. bio: null means that there is
//                no profile. of: it belongs to the profile of that other
//                wallet. secret: OpenSea doesn't show whose it is.
//                watched: the profile of that other wallet only watches
//                this one. Nobody knows what the real OpenSea says about
//                those, so this one says the worst: the bio of whoever
//                watches it, as if it were theirs, but no wallets
//   p.opensea    { ask, asked, mood }: ask instead of fetch, asked: the
//                wallets it heard of, mood: 'good', 'down', 'slow',
//                'busy', or a function that answers instead (null: as usual)
//   p.indexer    the same, and hours: so old its news are
// ============================================================

/* they open nothing */
export const KEY = 'pretend-opensea-key', LOGIN = { user: 'pretend', password: 'pretend password' };
export const OG = '0x88091012eedf8dba59d08e27ed7b22008f5d6fe5';
export type Wallet = { bio: string | null; whales: number[]; of?: string; secret?: boolean; watched?: string };
type Own = (url: URL, init: RequestInit) => Response | null | Promise<Response | null>;
type Mood = 'good' | 'down' | 'slow' | 'busy' | Own;

const PAGE = 20;
const say = (status: number, body: unknown, head = {}) => Response.json(body, { status, headers: head });

export function pretendWallets(now: () => number = Date.now) {
    const wallets = new Map<string, Wallet>();

    function profile(url: URL, head: Headers): Response {
        if (url.origin !== 'https://api.opensea.io') throw new Error('that is not OpenSea: ' + url.href);
        if (head.get('x-api-key') !== KEY) return say(401, { errors: ['Invalid API key'] });
        const asked = /^\/api\/v2\/accounts\/(0x[0-9a-f]{40})$/i.exec(url.pathname)?.[1].toLowerCase() ?? '', w = wallets.get(asked), main = w?.watched ?? w?.of ?? asked, p = wallets.get(main);
        if (!w || !p || p.bio === null) return say(404, { errors: ['Account not found'] });
        const shown = w.secret || w.watched ? [] : [...wallets].filter(([a, x]) => (a === main || x.of === main) && !x.secret).map(([a]) => a);
        return say(200, {
            address: w.secret || w.watched ? asked : main, username: '', bio: p.bio, website: '', profile_image_url: '', banner_image_url: '', social_media_accounts: [], joined_date: '2023-01-01',
            ...(url.searchParams.get('include') === 'wallets' ? { wallets: shown } : {})
        });
    }

    function sheet(url: URL, head: Headers): Response {
        if (url.origin !== 'https://indexer.secretsocietyofwhales.com') throw new Error('that is not the indexer: ' + url.href);
        if (head.get('authorization') !== 'Basic ' + btoa(LOGIN.user + ':' + LOGIN.password)) return say(401, { detail: 'Not authenticated' });
        const news = new Date(now() - 120000 - indexer.hours * 3600000).toISOString();
        if (url.pathname === '/api/v1/index-status') return say(200, { pairs: [{ chain: 'ethereum', contract_address: OG, classes: ['ownership', 'tenure', 'vault'].map((data_class) => ({ data_class, initial_indexing_complete: true, last_refreshed_at: news })) }] });
        const wallet = /^\/api\/v1\/wallets\/(0x[0-9a-f]{40})\/tokens$/.exec(url.pathname)?.[1];
        if (!wallet || url.searchParams.get('contract_address') !== OG || url.searchParams.get('chain') !== 'ethereum') return say(404, { detail: 'Not Found' });
        const all = wallets.get(wallet)?.whales ?? [], from = Number((url.searchParams.get('continuation_cursor') ?? 'offset:0').split(':')[1]);
        return say(200, {
            data: all.slice(from, from + PAGE).map((token_id, i) => ({ chain: 'ethereum', contract_address: OG, slug: 'og-whales', token_id, staked: i % 2 === 1, held_since: '2023-01-01T00:00:00Z' })),
            not_yet_observed: [], ...(from + PAGE < all.length ? { continuation_cursor: 'offset:' + (from + PAGE) } : {})
        });
    }

    function server(answer: (url: URL, head: Headers) => Response) {
        const me = {
            asked: [] as string[], mood: 'good' as Mood,
            async ask(address: string, init: RequestInit = {}): Promise<Response> {
                const url = new URL(address);
                me.asked.push(/0x[0-9a-f]{40}/i.exec(url.pathname)?.[0] ?? url.pathname);
                if (me.mood === 'down') throw new TypeError('nobody there');
                if (me.mood === 'slow') return await new Promise((_, no) => init.signal?.addEventListener('abort', () => no(init.signal!.reason)));
                if (me.mood === 'busy') return say(429, { errors: ['Rate limit exceeded'] }, { 'retry-after': '30' });
                return (typeof me.mood === 'function' ? await me.mood(url, init) : null) ?? answer(url, new Headers(init.headers));
            }
        };
        return me;
    }
    const indexer = Object.assign(server(sheet), { hours: 0 });
    return { wallets, opensea: server(profile), indexer };
}
export type Pretend = ReturnType<typeof pretendWallets>;
