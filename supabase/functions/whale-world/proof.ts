// ============================================================
// Whale World's gate: how does a player show that a wallet is theirs,
// and which whales are in it?
//
//   code()               a new code, like WhaleWorld-7K2M-9QXP
//   shows(wallet, code)  is it in the bio of this wallet's profile at
//                        OpenSea? Only who can log in there with the
//                        wallet can write it. 'yes', 'no', 'nobody'
//                        (there is no profile) or 'other' (see
//                        opensea.ts). No answer: Away or Off
//   whalesOf(wallet, may)  the numbers of the original whales in it,
//                        staked ones too, or null: nobody can tell now.
//                        may() counts the questions (indexer.ts)
//   atOnce(wallet, may)  the same with one question only: null also when
//                        there are too many for one answer
//   behind(may)          are those numbers old? Then a new trade can be missing
//   problems(may)        asks both once. → what doesn't work, in words
//                        for the owner; an empty list: everything does
//
// This is the one place that knows how a wallet is proven. The handler
// keeps what comes out of it (ww_wallets). One day the SSoW indexer may
// know which wallets belong to a Discord account. Then this file gets
// one more question, walletsOf(discord), the handler keeps those
// wallets at the login, and nobody needs a code any more.
// ============================================================

import { type Indexer, OG } from './indexer.ts';
import type { OpenSea } from './opensea.ts';
import { Off } from './read.ts';

const SIGNS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';                       // no 0 and O, no 1, I and L
const NAME = 'WhaleWorld';                                             // so that everybody sees what the code is for
type May = () => Promise<boolean>;

/* capital letters, blanks and dashes make no difference: phones like to change them */
const plain = (text: string) => text.normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '');

export function createProof(o: { opensea: OpenSea; indexer: Indexer }) {
    function code(): string {
        let out = '';
        while (out.length < 8) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < 248 && out.length < 8) out += SIGNS[b % 31];
        return NAME + '-' + out.slice(0, 4) + '-' + out.slice(4);
    }
    async function shows(wallet: string, code: string): Promise<'yes' | 'no' | 'nobody' | 'other'> {
        const it = await o.opensea.bio(wallet);
        return it.state !== 'ok' ? it.state : plain(it.bio).includes(plain(code)) ? 'yes' : 'no';
    }
    async function problems(may: May): Promise<string[]> {
        /* asks for the contract of the whales: that is nobody's wallet */
        const [opensea, indexer] = await Promise.all([o.opensea.bio(OG).then(() => null, (e) => e), o.indexer.whalesOf(OG, may)]), out: string[] = [];
        if (opensea) out.push(opensea instanceof Off ? 'The secret OPENSEA_API_KEY is missing or not right.' : 'OpenSea doesn’t answer right now.');
        if (!indexer) out.push('The SSoW indexer doesn’t answer, or its login is missing or not right (the secrets WORLD_INDEXER_USER and WORLD_INDEXER_PASSWORD).');
        return out;
    }
    return { code, shows, whalesOf: o.indexer.whalesOf, atOnce: o.indexer.atOnce, behind: o.indexer.behind, problems };
}
export type Proof = ReturnType<typeof createProof>;
