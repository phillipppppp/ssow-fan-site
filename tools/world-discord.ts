// ============================================================
// Whale World: a pretend Discord, for the tests and for playing on
// your own computer (dev-world.ts). It answers the few questions of the
// gate as the real one does (docs.discord.com, "OAuth2" and "User"):
//
//   a login code works once, for ten minutes, for one address, and only
//   with the proof that belongs to it (PKCE); a token works for seven
//   days, or until the player or the app takes it back.
//
//   const d = pretendDiscord(now)
//   d.people        everybody who has an account. roles: null means
//                   that they are not in the SSoW server
//   d.agree(address, id)  the player says yes on Discord's page (id:
//                   null, they press Cancel) → where Discord sends them
//   d.ask           instead of fetch
//   d.asked         every question it heard
//   d.mood          'good', or 'down', 'slow', 'busy', 'broken', or a
//                   function that answers instead (null: as usual)
//
// And for the real Discord on your own computer, where the secret of
// the app must never be:
//
//   withoutSecret(client, ask)  asks as "ask" does, but leaves the
//                   secret out. Discord gives a login to an app without
//                   it too, when the proof is right. Only for tests at
//                   home: on the real site the server always sends it.
// ============================================================

/* these numbers belong to nobody */
export const APP = { client: '900000000000000001', secret: 'pretend client secret', server: '900000000000000002', role: '900000000000000003' };
export type Person = { id: string; username: string; global_name: string | null; nick: string | null; roles: string[] | null };
type Own = (url: URL, init: RequestInit) => Response | null | Promise<Response | null>;
type Ask = (address: string, init: RequestInit) => Promise<Response>;

const MINUTE = 60000, DAY = 86400000;
const enc = new TextEncoder();
const letters = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = () => letters(crypto.getRandomValues(new Uint8Array(24))).replace(/[-_]/g, 'x');
export const challenge = async (proof: string) => letters(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(proof))));

export function withoutSecret(client: string, ask: Ask = fetch): Ask {
    return (address, init) => {
        if (!new URL(address).pathname.startsWith('/api/oauth2/token')) return ask(address, init);
        const headers = new Headers(init.headers), body = new URLSearchParams(init.body as string);
        headers.delete('authorization');
        body.set('client_id', client);
        return ask(address, { ...init, headers, body: body.toString() });
    };
}

export function pretendDiscord(now: () => number = Date.now) {
    const people = new Map<string, Person>();
    const codes = new Map<string, { id: string; uri: string; challenge: string; scope: string; until: number }>(), tokens = new Map<string, { id: string; scope: string; until: number }>();
    const asked: { method: string; path: string; head: Headers; body: URLSearchParams }[] = [];
    const say = (status: number, body: unknown, head = {}) => Response.json(body, { status, headers: head });

    function agree(address: string, id: string | null): string {
        const q = new URL(address).searchParams, back = new URL(q.get('redirect_uri')!), add = (more: Record<string, string>) => Object.entries(more).forEach(([k, v]) => back.searchParams.set(k, v));
        if (q.get('client_id') !== APP.client || q.get('response_type') !== 'code' || q.get('code_challenge_method') !== 'S256') throw new Error('Discord does not know this app');
        if (id === null) add({ error: 'access_denied', error_description: 'The resource owner or authorization server denied the request' });
        else {
            const code = random();
            codes.set(code, { id, uri: q.get('redirect_uri')!, challenge: q.get('code_challenge')!, scope: q.get('scope')!, until: now() + 10 * MINUTE });
            add({ code });
        }
        add({ state: q.get('state')!, iss: 'https://discord.com' });
        return back.href;
    }

    async function token(body: URLSearchParams): Promise<Response> {
        const code = codes.get(body.get('code') ?? '');
        codes.delete(body.get('code') ?? '');
        if (body.get('grant_type') !== 'authorization_code' || !code || code.until < now() || code.uri !== body.get('redirect_uri') || code.challenge !== await challenge(body.get('code_verifier') ?? '')) return say(400, { error: 'invalid_grant', error_description: 'Invalid "code" in request.' });
        const access = random();
        tokens.set(access, { id: code.id, scope: code.scope, until: now() + 7 * DAY });
        return say(200, { token_type: 'Bearer', access_token: access, expires_in: 604800, refresh_token: random(), scope: code.scope });
    }

    async function answer(url: URL, init: RequestInit, head: Headers, body: URLSearchParams): Promise<Response> {
        if (url.origin !== 'https://discord.com') throw new Error('that is not Discord: ' + url.href);
        if (!/^DiscordBot \(https:\/\/[^ ,]+, \d[\d.]*\)/.test(head.get('user-agent') ?? '')) return new Response('error code: 1010', { status: 403 });
        if (url.pathname.startsWith('/api/oauth2/token')) {
            if (init.method !== 'POST' || head.get('content-type') !== 'application/x-www-form-urlencoded') return say(400, { error: 'invalid_request' });
            /* without the secret only a login with a proof, and nothing else */
            const none = !head.has('authorization') && url.pathname === '/api/oauth2/token' && body.get('client_id') === APP.client && body.get('grant_type') === 'authorization_code' && body.has('code_verifier');
            if (!none && head.get('authorization') !== 'Basic ' + btoa(APP.client + ':' + APP.secret)) return say(401, { error: 'invalid_client' });
            if (url.pathname === '/api/oauth2/token') return await token(body);
            if (url.pathname === '/api/oauth2/token/revoke') {
                const id = tokens.get(body.get('token') ?? '')?.id;
                [...tokens].forEach(([t, x]) => { if (x.id === id) tokens.delete(t); });      /* and with it all others that this player gave the app */
                return say(200, {});
            }
        }
        const t = tokens.get((head.get('authorization') ?? '').replace(/^Bearer /, '')), p = t && people.get(t.id);
        if (!t || !p || t.until < now()) return say(401, { message: '401: Unauthorized', code: 0 });
        const user = { id: p.id, username: p.username, global_name: p.global_name, discriminator: '0', avatar: null };
        if (url.pathname === '/api/v10/users/@me' && t.scope.includes('identify')) return say(200, user);
        const server = /^\/api\/v10\/users\/@me\/guilds\/(\d+)\/member$/.exec(url.pathname);
        if (server && t.scope.includes('guilds.members.read')) return server[1] === APP.server && p.roles ? say(200, { user, nick: p.nick, roles: p.roles, joined_at: '2023-01-01T00:00:00+00:00', pending: false, flags: 0 }) : say(404, { message: 'Unknown Guild', code: 10004 });
        return say(404, { message: '404: Not Found', code: 0 });
    }

    async function ask(address: string, init: RequestInit = {}): Promise<Response> {
        const url = new URL(address), head = new Headers(init.headers), body = new URLSearchParams(typeof init.body === 'string' ? init.body : init.body as URLSearchParams | undefined);
        asked.push({ method: init.method ?? 'GET', path: url.pathname, head, body });
        if (me.mood === 'down') throw new TypeError('nobody there');
        if (me.mood === 'slow') return await new Promise((_, no) => init.signal?.addEventListener('abort', () => no(init.signal!.reason)));
        if (me.mood === 'busy') return say(429, { message: 'You are being rate limited.', retry_after: 30, global: false }, { 'retry-after': '30' });
        if (me.mood === 'broken') return new Response('<html>Bad gateway</html>', { status: 502 });
        const own = typeof me.mood === 'function' ? await me.mood(url, init) : null;
        return own ?? await answer(url, init, head, body);
    }

    const me = { people, tokens, asked, agree, ask, mood: 'good' as 'good' | 'down' | 'slow' | 'busy' | 'broken' | Own };
    return me;
}
