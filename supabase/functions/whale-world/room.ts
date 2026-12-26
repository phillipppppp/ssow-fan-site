// The way to the room at Cloudflare where whales see each other
// (cloudflare/whale-town). We make the passes for it and turn it on and
// off; how the whales walk never comes by here.
//
// When something is missing or broken there is no pass, and the player
// walks alone, as if this didn't exist.

import { isSecret, seal } from './pass.js';

const PASS = 7 * 60000;                      // a new one comes with every beat, which is every 5 minutes
const PATIENCE = 6000;
export type Mode = 'off' | 'testers' | 'everybody';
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
        /* did it hear us? */
        async turn(mode: Mode): Promise<boolean> {
            const room = at();
            if (!room) return false;
            let timer: ReturnType<typeof setTimeout> | undefined;
            const late = new Promise<false>((done) => { timer = setTimeout(() => done(false), PATIENCE); });
            const said = (async () => {
                const res = await ask(room.url + '/switch', { method: 'POST', body: await seal(room.secret, 'switch', { mode, at: o.now() }), signal: AbortSignal.timeout(PATIENCE), redirect: 'error' });
                await res.body?.cancel();
                return res.ok;
            })().catch(() => false);
            try { return await Promise.race([said, late]); } finally { clearTimeout(timer); }
        }
    };
}
export type Room = ReturnType<typeof createRoom>;
