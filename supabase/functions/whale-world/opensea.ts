// ============================================================
// Whale World's gate: what is in the bio of a wallet's profile at
// OpenSea. Players show with it that a wallet is theirs (proof.ts).
//
//   createOpenSea({ key }).bio(wallet)
//       → { state: 'ok', bio }  what is written there now, maybe nothing
//         { state: 'nobody' }   this wallet has no profile there
//         { state: 'other' }    OpenSea doesn't say that this wallet
//                               belongs to the profile
//
// What counts is the list of wallets in the answer. OpenSea only puts
// those in that somebody has really linked to the profile and shows to
// everybody: never a private one, and never one that they only watch,
// which anybody can do with any wallet. The other things in the answer
// prove nothing, also not when they name the wallet we asked for:
// OpenSea also looks people up by a name they have picked.
//
// The list only comes with include=wallets. That answer is never a
// stored copy, so a new bio is there at once. Without it OpenSea would
// answer too, but with a copy that can be a minute and a half old and
// without the list: so there is no second way to ask.
//
// Our key is the one of all games of the site and of the Discord bot,
// and together they may only ask so much: the handler counts every
// question (LIMITS), and after "too many" nobody asks for a while.
//
// No answer, or a strange one, is an Away; without a good key it is Off.
//
// Read in OpenSea's documentation ("Get account") and measured with a
// real wallet on 2026-12-26: a new bio is there after 0 seconds, and a
// wallet without a profile is a 404.
// ============================================================

import { Away, Off, readUpTo } from './read.ts';

const API = 'https://api.opensea.io/api/v2/accounts/', SECRET = 'OPENSEA_API_KEY';
const PATIENCE = 6000;                       // ms for one question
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

    async function bio(wallet: string): Promise<Bio> {
        const key = String(o.key() ?? '').trim();
        if (!/^[\x21-\x7e]{12,200}$/.test(key)) throw off('Missing or not right');
        if (now() < quiet) throw new Away('it wants no questions right now');
        let status = 0, body: Any = null;
        try {
            const res = await ask(API + wallet + '?include=wallets', { headers: { 'x-api-key': key, accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(o.patience ?? PATIENCE) });
            status = res.status;
            if (status === 429) quiet = now() + Math.min(Number(res.headers.get('retry-after')) * 1000 || UNSAID, LONG);
            if (status === 200) body = JSON.parse(await readUpTo(res, BIG)); else await res.body?.cancel();
        } catch (e) { throw new Away(status ? 'HTTP ' + status + ' without an answer' : (e as Error)?.name); }       // the message of an error can have a piece of the answer in it
        if (status === 404) return { state: 'nobody' };
        if (status === 401) throw off('OpenSea does not take this key');
        if (status !== 200 || typeof body?.address !== 'string') throw new Away('HTTP ' + status + (status === 200 ? ' without a wallet' : ''));
        const listed = Array.isArray(body.wallets);
        if (!listed) console.error('OpenSea’s answer has no list of wallets, so it proves nothing.');       // for one player that may be right, for all of them OpenSea has changed something
        const theirs = listed && body.wallets.some((w: Any) => typeof w === 'string' && w.toLowerCase() === wallet);
        return theirs ? { state: 'ok', bio: typeof body.bio === 'string' ? body.bio : '' } : { state: 'other' };
    }

    return { bio };
}
export type OpenSea = ReturnType<typeof createOpenSea>;
