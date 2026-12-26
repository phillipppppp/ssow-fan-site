// ============================================================
// Whale World's gate: logging in with Discord.
//
// The player logs in on Discord's own page, never here. We ask for two
// things only, and Discord shows them to the player ("scopes"):
//   identify             who you are: ID and names, without the e-mail
//   guilds.members.read  what you are in a server. We only ever ask
//                        about the SSoW server, for the roles there.
// No bot, no messages, no friends, no list of your servers.
//
//   address({ uri, state, challenge })  where the login begins
//   login({ code, proof, uri })         what Discord sent back → { token,
//                  until }, or null: too old, used already, not from this
//                  browser, or the player allowed less than we need
//   who(token)     { id, name, shown }, or null: the token is over
//   member(token)  { state, nick }: 'holder' has the role, 'member' is
//                  in the server without it, 'stranger' is not in the
//                  server, 'signed_out' means the token is over
//   bye(token)     gives back what the player allowed. Discord ends all
//                  logins of this player with it, on every device.
//                  Never an error.
//
// No answer, or a strange one, is an Away: it must never count as "has
// no role". Its message is for our log: which question, and what came
// back, but nothing about the player. (Discord can also refuse us for
// what others do: many programs ask from the same address as our
// server. Then the log says HTTP 429 at the very first login.)
// Off: something is wrong with the four secrets. The log says which
// one, never what is in it.
//
// Checked in Discord's documentation on 2026-12-26. What it doesn't say
// is how it answers for somebody who isn't in the server: we take
// "Unknown Guild", "Unknown Member" and "Missing Access" for that. Any
// other number goes to the log, and counts as no answer.
// ============================================================

import { readUpTo } from './read.ts';

const HOST = 'https://discord.com', API = HOST + '/api/v10', TOKEN = HOST + '/api/oauth2/token';
const SCOPES = ['identify', 'guilds.members.read'];
const AGENT = 'DiscordBot (https://deno.com, 2.0)';                      // the form Discord wants: which program asks. It is no bot
const PATIENCE = 6000;                       // ms for one question
const SHORT = 2000;                          // ms: when Discord is busy for no longer than this, we ask once more
const LONG = 600000, UNSAID = 60000;         // ms: how long we stay quiet when it wants no logins: this at the most, and this when it doesn't say
const BIG = 200000;                          // bytes: no honest answer is longer
const NO_ACCESS = 50001, UNKNOWN = [10004, 10007];           // Discord's numbers for "Missing Access", "Unknown Guild" and "Unknown Member"

// deno-lint-ignore no-explicit-any
type Any = any;
export type Settings = { client: string; secret: string; server: string; role: string };
export type Member = { state: 'holder' | 'member' | 'stranger' | 'signed_out'; nick: string | null };

export class Away extends Error {}
export class Off extends Error {}

export const isId = (v: unknown): v is string => typeof v === 'string' && /^\d{15,20}$/.test(v) && v.length <= 20;
const SECRETS: [keyof Settings, string, (v: string, all: Settings) => boolean][] = [
    ['client', 'WORLD_DISCORD_CLIENT_ID', isId],
    ['secret', 'WORLD_DISCORD_CLIENT_SECRET', (v) => /^[\x20-\x7e]{16,200}$/.test(v)],
    ['server', 'WORLD_DISCORD_SERVER_ID', isId],
    ['role', 'WORLD_DISCORD_ROLE_ID', (v, all) => isId(v) && v !== all.server]      // the role with the number of the server is @everyone
];

/* a name for our own pages: no signs that do something, no halves of letters, not endless */
function tidy(v: unknown): string | null {
    const text = typeof v === 'string' ? Array.from(v.replace(/[\p{Cc}\p{Cs}]/gu, '')).slice(0, 40).join('') : '';
    return text || null;
}

export function createDiscord(o: {
    settings: () => Partial<Settings>; now?: () => number; patience?: number;
    ask?: (url: string, init: RequestInit) => Promise<Response>;
}) {
    const ask = o.ask ?? fetch, now = o.now ?? Date.now;
    let quiet = 0;                           // until then Discord wants no logins from us. Who goes on asking is shut out for much longer

    function settings(): Settings {
        const given = o.settings(), all = Object.fromEntries(SECRETS.map(([field]) => [field, String(given[field] ?? '').trim()])) as Settings;
        const wrong = SECRETS.filter(([field, , good]) => !good(all[field], all)).map(([, name]) => name);
        if (wrong.length) { console.error('The Discord login is off. Missing or not right: ' + wrong.join(', ')); throw new Off('settings'); }
        return all;
    }

    /* one question; an answer that Discord itself would not give is none */
    async function question(url: string, init: RequestInit): Promise<{ status: number; body: Any }> {
        const away = (why: string) => new Away(new URL(url).pathname.replace(/\d{9,}/, '…') + ': ' + why);
        for (let again = false; ; again = true) {
            if (url === TOKEN && now() < quiet) throw away('it wants no logins right now');
            let status = 0, wait = NaN, body: Any = null;
            try {
                const res = await ask(url, { ...init, headers: { ...init.headers, 'user-agent': AGENT, accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(o.patience ?? PATIENCE) });
                status = res.status;
                if (status === 429) wait = Number(res.headers.get('retry-after') ?? NaN) * 1000;
                if (status === 429 || status >= 500) await res.body?.cancel(); else body = JSON.parse(await readUpTo(res, BIG));
            } catch (e) { throw away(status ? 'HTTP ' + status + ' without an answer' : (e as Error)?.name); }       // the message of an error can have a piece of the answer in it
            if (status === 429 || status >= 500) {
                const soon = wait >= 0 && wait <= SHORT;
                if (url === TOKEN && status === 429 && !soon) quiet = now() + Math.min(wait || UNSAID, LONG);
                if (again || !soon) throw away('HTTP ' + status + (wait > 0 ? ', wait ' + Math.ceil(wait / 1000) + ' s' : ''));
                await new Promise((ok) => setTimeout(ok, wait));
                continue;
            }
            if (!body || typeof body !== 'object' || Array.isArray(body)) throw away('HTTP ' + status + ' without an answer');
            return { status, body };
        }
    }
    const form = (url: string, s: Settings, fields: Record<string, string>) => question(url, {
        method: 'POST', body: new URLSearchParams(fields).toString(),
        headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: 'Basic ' + btoa(s.client + ':' + s.secret) }
    });
    const get = (path: string, token: string) => question(API + path, { method: 'GET', headers: { authorization: 'Bearer ' + token } });

    async function bye(token: string): Promise<void> {
        try { await form(TOKEN + '/revoke', settings(), { token, token_type_hint: 'access_token' }); } catch { /* it ends by itself in seven days */ }
    }

    return {
        address(x: { uri: string; state: string; challenge: string }): string {
            return HOST + '/oauth2/authorize?' + new URLSearchParams({
                client_id: settings().client, response_type: 'code', redirect_uri: x.uri, scope: SCOPES.join(' '), state: x.state,
                code_challenge: x.challenge, code_challenge_method: 'S256', prompt: 'consent'
            }).toString().replace(/\+/g, '%20');
        },

        async login(x: { code: string; proof: string; uri: string }): Promise<{ token: string; until: number } | null> {
            const s = settings(), { status, body } = await form(TOKEN, s, { grant_type: 'authorization_code', code: x.code, redirect_uri: x.uri, code_verifier: x.proof });
            if (status === 401 || body.error === 'invalid_client') { console.error('Discord does not take our login. Not right: WORLD_DISCORD_CLIENT_ID or WORLD_DISCORD_CLIENT_SECRET'); throw new Off('secret'); }
            if (status === 400 && typeof body.error === 'string') {
                if (body.error !== 'invalid_grant') console.error('Discord does not take this login:', body.error.slice(0, 60));
                return null;
            }
            const token = body.access_token, lasts = Number(body.expires_in) * 1000;
            if (status !== 200 || typeof token !== 'string' || !/^[\x21-\x7e]{10,4000}$/.test(token) || !(lasts > 0)) throw new Away('a login: HTTP ' + status + ' without a token');
            const may = String(body.scope ?? '').split(' ');
            if (SCOPES.every((one) => may.includes(one))) return { token, until: now() + lasts };
            await bye(token);
            return null;
        },

        async who(token: string): Promise<{ id: string; name: string; shown: string | null } | null> {
            const { status, body } = await get('/users/@me', token);
            if (status === 401) return null;
            const name = tidy(body.username);
            if (status !== 200 || !isId(body.id) || !name) throw new Away('who is it: HTTP ' + status + ' without a name');
            return { id: body.id, name, shown: tidy(body.global_name) };
        },

        async member(token: string): Promise<Member> {
            const s = settings(), { status, body } = await get('/users/@me/guilds/' + s.server + '/member', token);
            if (status === 401) return { state: 'signed_out', nick: null };
            if ((status === 404 && UNKNOWN.includes(body.code)) || (status === 403 && body.code === NO_ACCESS)) return { state: 'stranger', nick: null };
            if (status !== 200 || !Array.isArray(body.roles)) throw new Away('which roles: HTTP ' + status + ', number ' + Number(body.code));
            return { state: body.roles.includes(s.role) ? 'holder' : 'member', nick: tidy(body.nick) };
        },

        bye
    };
}
export type Discord = ReturnType<typeof createDiscord>;
