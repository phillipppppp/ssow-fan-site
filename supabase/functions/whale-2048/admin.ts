// ============================================================
// Whale 2048's contest admin (whale-2048-admin.html).
//
//   admin_login          { password } → a pass that lasts 2 hours
//   admin_contests       every contest, with how many scores wait
//   admin_contest_put    { id?, name, startsAt, endsAt, reviewAt }: a new one, or a change
//   admin_contest_end    { id }      admin_contest_cancel { id }
//   admin_review         { status: 'held' | 'shown' | 'decided', contest?, offset? }
//   admin_decide         { contest, run, status: 'approved' | 'rejected' | 'held', score }
//   admin_disqualify     { contest, player, out }
//   admin_replay         { contest, run } → the moves, their times and the tiles used
//
// The password is the W2048_CONTEST_PASSWORD secret: contests only.
// It opens nothing else on the site, and no other admin password
// opens this. It's compared in constant time and never logged, kept
// or sent back. A pass is "<expiry in ms>.<HMAC of it>", keyed from
// the password mixed with a server-only key, so a new password signs
// everyone out and a leaked pass can't be used to test guesses.
// Tries are counted before the password is checked: 5 an hour from
// one network, 30 an hour in all; a right one gives its try back.
// ============================================================

import { deckTiles } from './deck.ts';

// deno-lint-ignore no-explicit-any
type Any = any;

const PASSWORD_MIN = 16;
const PASS_MS = 2 * 3600000;
const PER_NET = 5, TOTAL = 30;
const PAGE = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const enc = new TextEncoder();
const digest = async (text: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text)));
function same(a: Uint8Array, b: Uint8Array) {
    if (a.length !== b.length) return false;
    let d = 0;
    for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
    return d === 0;
}
async function hmac(key: BufferSource, text: string) {
    const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(text)));
}
const b64url = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function createAdmin(o: {
    db: Any; now: () => number;
    password: () => string | undefined; serverKey: () => string | undefined;
    Fail: new (status: number, message: string) => Error;
    value: (data: Any, fn: string) => Any;
}) {
    const { db, now, Fail } = o;
    const iso = (t: number) => new Date(t).toISOString();

    /* a database function; what it raises as W2ADM is meant to be read by the admin */
    async function rpc(fn: string, args: Any) {
        const { data, error } = await db.rpc(fn, args);
        if (error) {
            if (error.code === 'W2ADM') throw new Fail(400, error.message);
            console.error(fn, error.message);
            throw new Fail(500, 'Something went wrong on the server. Try again.');
        }
        return o.value(data, fn);
    }

    /* off until the secret is set, at least 16 characters long (and the server key is there) */
    function secret() {
        const pw = o.password(), key = o.serverKey();
        if (typeof pw !== 'string' || pw.length < PASSWORD_MIN || typeof key !== 'string' || key.length < PASSWORD_MIN) {
            throw new Fail(503, 'The contest admin page isn’t set up yet.');
        }
        return { pw, key };
    }

    const sign = async (s: { pw: string; key: string }, exp: string) =>
        b64url(await hmac(await hmac(enc.encode(s.key), 'whale-2048 contest pass|' + s.pw), 'pass|' + exp));

    async function login(b: Any, req: Request) {
        const s = secret(), t = now();
        const xff = req.headers.get('x-forwarded-for');
        const ip = (xff ? xff.split(',')[0] : req.headers.get('x-real-ip') ?? '').trim();
        const net = ip ? b64url(await hmac(enc.encode(s.key), 'whale-2048 contest network|' + ip)) : 'unknown';
        const allowed = await rpc('w2_admin_attempt', { p_net: net, p_hour: iso(t), p_per_net: PER_NET, p_total: TOTAL });
        if (allowed !== true) throw new Fail(429, 'Too many tries. Wait for the next hour.');
        const given = typeof b.password === 'string' ? b.password : '';
        if (!same(await digest(given), await digest(s.pw))) throw new Fail(401, 'Wrong password.');
        await rpc('w2_admin_refund', { p_net: net, p_hour: iso(t) });
        const exp = t + PASS_MS;
        return { pass: exp + '.' + await sign(s, String(exp)), expires: exp };
    }

    async function check(b: Any) {
        const s = secret(), t = now();
        const m = typeof b.pass === 'string' ? /^(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(b.pass) : null;
        const good = m && same(enc.encode(await sign(s, m[1])), enc.encode(m[2])) && Number(m[1]) > t && Number(m[1]) <= t + PASS_MS + 60000;
        if (!good) throw new Fail(401, 'Please sign in again.');
    }

    /* ---------- what a request may hold ---------- */

    const LOST = 'That isn’t there any more. Reload the page.';
    function uuid(v: unknown) {
        if (typeof v !== 'string' || !UUID.test(v)) throw new Fail(400, LOST);
        return v;
    }
    function time(v: unknown) {
        const t = typeof v === 'string' && v.length <= 40 ? Date.parse(v) : NaN;
        if (!Number.isFinite(t) || t < 0 || t > 4102444800000) throw new Fail(400, 'Pick a start and an end.');
        return iso(t);
    }

    const ACTIONS: Record<string, (b: Any) => Promise<unknown>> = {
        admin_contests: async () => ({ now: now(), contests: await rpc('w2_admin_contests', { p_now: iso(now()) }) }),

        admin_contest_put: async (b) => {
            if (typeof b.name !== 'string' || b.name.length > 200) throw new Fail(400, 'Give it a name of 3 to 60 characters, without < > & or ".');
            if (!Number.isInteger(b.reviewAt) || b.reviewAt < 1 || b.reviewAt > 100000000) throw new Fail(400, 'The review line has to be a whole number, 1 or more.');
            return {
                id: await rpc('w2_admin_contest_put', {
                    p_id: b.id === undefined || b.id === null ? null : uuid(b.id), p_name: b.name,
                    p_starts: time(b.startsAt), p_ends: time(b.endsAt), p_review: b.reviewAt, p_now: iso(now())
                })
            };
        },
        admin_contest_end: async (b) => { await rpc('w2_admin_contest_end', { p_id: uuid(b.id), p_now: iso(now()) }); return { ok: true }; },
        admin_contest_cancel: async (b) => { await rpc('w2_admin_contest_cancel', { p_id: uuid(b.id), p_now: iso(now()) }); return { ok: true }; },

        admin_review: async (b) => {
            const offset = b.offset ?? 0;
            if (!['held', 'shown', 'decided'].includes(b.status) || !Number.isInteger(offset) || offset < 0 || offset > 100000) throw new Fail(400, LOST);
            const r = await rpc('w2_admin_entries', {
                p_status: b.status, p_contest: b.contest === undefined || b.contest === null ? null : uuid(b.contest),
                p_limit: PAGE, p_offset: offset, p_now: iso(now())
            });
            return { now: now(), total: r.total, rows: r.rows };
        },

        admin_decide: async (b) => {
            if (!['approved', 'rejected', 'held'].includes(b.status) || (b.status === 'approved' && !Number.isInteger(b.score))) throw new Fail(400, LOST);
            await rpc('w2_admin_decide', {
                p_contest: uuid(b.contest), p_run: uuid(b.run), p_status: b.status,
                p_score: b.status === 'approved' ? b.score : null, p_now: iso(now())
            });
            return { ok: true };
        },

        admin_disqualify: async (b) => {
            await rpc('w2_admin_disqualify', { p_contest: uuid(b.contest), p_player: uuid(b.player), p_out: b.out !== false, p_now: iso(now()) });
            return { ok: true };
        },

        /* the tiles a game used, never the key or the ones to come */
        admin_replay: async (b) => {
            const r = await rpc('w2_admin_run', { p_contest: uuid(b.contest), p_run: uuid(b.run) });
            if (!r || !r.deckKey) throw new Fail(400, LOST);
            return {
                version: r.version, moves: r.moves, score: r.score,
                gaps: r.gaps ? String(r.gaps).split(',').map(Number) : [],
                tiles: deckTiles(r.deckKey, 0, 2 + r.moves.length)
            };
        }
    };

    /* the answer to an admin_* action, or undefined when there's no such action */
    return async function admin(b: Any, req: Request): Promise<unknown> {
        if (b.action === 'admin_login') return await login(b, req);
        if (!Object.hasOwn(ACTIONS, b.action)) return undefined;
        await check(b);
        return await ACTIONS[b.action](b);
    };
}
