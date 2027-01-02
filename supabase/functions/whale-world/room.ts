// The way to the room at Cloudflare where whales see each other
// (cloudflare/whale-town). We make the passes for it and turn it on and
// off, the same for its chat and the snowballs; how the whales walk and what they say never
// comes by here. Only a message that somebody reports does.
//
// When something is missing or broken there is no pass, and the player
// walks alone, as if this didn't exist.

import { isSecret, seal, unseal } from './pass.js';

const PASS = 7 * 60000;                      // a new one comes with every beat, which is every 5 minutes
const PATIENCE = 6000;
const REPORT = 4000, FRESH = 5 * 60000;      // characters of a sealed report; so long it is good
export type Mode = 'off' | 'testers' | 'everybody';
/* a message as the room heard it. who and by: the made-up words for the two players */
export type Report = { number: string; text: string; said: number; who: string; name: string; by: string };
export const isMode = (v: unknown): v is Mode => v === 'off' || v === 'testers' || v === 'everybody';

export function createRoom(o: { secret: () => string | undefined; url: () => string | undefined; ask?: (url: string, init: RequestInit) => Promise<Response>; now: () => number }) {
    const ask = o.ask ?? fetch;
    /* where it is, or null while it isn't set up. http only at home. */
    function at(): { url: string; secret: string } | null {
        const url = o.url(), secret = o.secret();
        return isSecret(secret) && typeof url === 'string' && /^(https:\/\/[\w.-]+|http:\/\/(localhost|127\.0\.0\.1|10(\.\d+){3}|192\.168(\.\d+){2}):\d+)$/.test(url) ? { url, secret: secret! } : null;
    }
    return {
        ready: () => at() !== null,
        /* who: a made-up word for the player, always the same one. The others don't get to know it, or anything else than the name and the badge. */
        async pass(who: string, is: Record<string, unknown>) {
            const room = at(), now = o.now();
            return room && { url: room.url, pass: await seal(room.secret, 'walk', { ...is, who, at: now, until: now + PASS }) };
        },
        /* a reported message that this player got from the room just now, or null */
        async report(text: unknown, by: string): Promise<Report | null> {
            const room = at(), r = room && await unseal(room.secret, 'report', text, REPORT);
            return r && r.by === by && r.who !== by && [r.number, r.text, r.who, r.name].every((v) => typeof v === 'string' && v) && Number.isFinite(r.said) && Math.abs(o.now() - r.at) < FRESH ? r : null;
        },
        /* did it hear us? */
        turn: async (mode: Mode) => await order({ mode }) === 200,
        /* the chat. words: it can't, because it has no lists of bad words */
        async talk(mode: Mode): Promise<'ok' | 'words' | 'away'> { const said = await order({ chat: mode }); return said === 200 ? 'ok' : said === 409 ? 'words' : 'away'; },
        /* the snowballs. limits: it can't, because nobody told it the limits */
        async snow(mode: Mode): Promise<'ok' | 'limits' | 'away'> { const said = await order({ snow: mode }); return said === 200 ? 'ok' : said === 409 ? 'limits' : 'away'; },
        /* Are they really on? false: no, they broke in the room. Also true when nobody answers. */
        still: async (mode: Mode) => await order({ still: mode }) !== 410,
        /* this player may only read until then, from now on. The next passes say it too */
        quiet: async (who: string, until: number) => await order({ who, quiet: until }) === 200
    };
    /* → what it answered, 0: nothing */
    async function order(what: Record<string, unknown>): Promise<number> {
        const room = at();
        if (!room) return 0;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const late = new Promise<number>((done) => { timer = setTimeout(() => done(0), PATIENCE); });
        const said = (async () => {
            const res = await ask(room.url + '/switch', { method: 'POST', body: await seal(room.secret, 'switch', { ...what, at: o.now() }), signal: AbortSignal.timeout(PATIENCE), redirect: 'error' });
            await res.body?.cancel();
            return res.status;
        })().catch(() => 0);
        try { return await Promise.race([said, late]); } finally { clearTimeout(timer); }
    }
}
export type Room = ReturnType<typeof createRoom>;
