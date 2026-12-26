// ============================================================
// Whale World's gate: what is in the bio of a wallet's profile at
// OpenSea. Players show with it that a wallet is theirs (proof.ts).
//
//   createOpenSea({ key }).bio(wallet, may)
//       → { state: 'ok', bio }  what is written there now, maybe nothing
//         { state: 'nobody' }   this wallet has no profile there
//         { state: 'other' }    the profile belongs to another wallet,
//                               and OpenSea doesn't show this one in it
//
// It has two ways to answer, and both are tried if need be:
//   fast    with include=wallets. This answer is never a stored copy,
//           and it names all wallets that the player has linked to the
//           profile and shows to everybody. A new bio is there at once
//   normal  without it: a copy that can be a minute and a half old,
//           with only the main wallet in it. Only when the fast way
//           fails: when that one says "not there", this one can't know
//           more. It costs a second question, so may() has to say yes
//
// Our key is the one of all games of the site and of the Discord bot,
// and together they may only ask so much: the handler counts every
// question (LIMITS), and after "too many" nobody asks for a while.
//
// OpenSea also looks people up by a name they have picked. So what
// counts is which wallets its answer names, never which one we asked
// for.
//
// No answer, or a strange one, is an Away; without a good key it is Off.
//
// Read in OpenSea's documentation and measured with a real wallet on
// 2026-12-26: fast 0 seconds, normal 0, 34 and 39. A wallet without a
// profile is a 404.
// ============================================================

import { Away, Off, readUpTo } from './read.ts';

const API = 'https://api.opensea.io/api/v2/accounts/', SECRET = 'OPENSEA_API_KEY';
const PATIENCE = 6000;                       // ms for one question
const FAST = '?include=wallets', NORMAL = '';
const LONG = 600000, UNSAID = 60000;         // ms: how long we stay quiet when it wants no questions: this at the most, and this when it doesn't say
const BIG = 1000000;                         // bytes: no honest answer is longer

// deno-lint-ignore no-explicit-any
type Any = any;
export type Bio = { state: 'ok'; bio: string } | { state: 'nobody' | 'other' };

export function createOpenSea(o: {
    key: () => string | undefined; now?: () => number; patience?: number;
    ask?: (url: string, init: RequestInit) => Promise<Response>;
}) {
    const ask = o.ask ?? fetch, now = o.now ?? Date.now;
    let quiet = 0;                           // until then OpenSea wants no questions from us

    function off(why: string): Off { console.error('The check of wallets is off. ' + why + ': ' + SECRET); return new Off(SECRET); }

    async function look(wallet: string, way: string): Promise<Bio> {
        const key = String(o.key() ?? '').trim();
        if (!/^[\x21-\x7e]{12,200}$/.test(key)) throw off('Missing or not right');
        if (now() < quiet) throw new Away('it wants no questions right now');
        let status = 0, body: Any = null;
        try {
            const res = await ask(API + wallet + way, { headers: { 'x-api-key': key, accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(o.patience ?? PATIENCE) });
            status = res.status;
            if (status === 429) quiet = now() + Math.min(Number(res.headers.get('retry-after')) * 1000 || UNSAID, LONG);
            if (status === 200) body = JSON.parse(await readUpTo(res, BIG)); else await res.body?.cancel();
        } catch (e) { throw new Away(status ? 'HTTP ' + status + ' without an answer' : (e as Error)?.name); }       // the message of an error can have a piece of the answer in it
        if (status === 404) return { state: 'nobody' };
        if (status === 401) throw off('OpenSea does not take this key');
        if (status !== 200 || typeof body?.address !== 'string') throw new Away('HTTP ' + status + (status === 200 ? ' without a wallet' : ''));
        const named = [body.address, ...(Array.isArray(body.wallets) ? body.wallets : [])].map((w: Any) => String(w?.address ?? w).toLowerCase());
        return named.includes(wallet) ? { state: 'ok', bio: typeof body.bio === 'string' ? body.bio : '' } : { state: 'other' };
    }

    async function bio(wallet: string, may: () => Promise<boolean> = () => Promise.resolve(true)): Promise<Bio> {
        try { return await look(wallet, FAST); } catch (e) {
            if (!(e instanceof Away) || now() < quiet || !await may()) throw e;
            const it = await look(wallet, NORMAL).catch((e) => { if (e instanceof Away) return null; throw e; });
            if (!it || it.state === 'other') throw e;                        // it doesn't name the other wallets of a profile, so it can't say that
            console.error('OpenSea’s fast way doesn’t work, the normal one does.', e.message);
            return it;
        }
    }

    return { bio };
}
export type OpenSea = ReturnType<typeof createOpenSea>;
