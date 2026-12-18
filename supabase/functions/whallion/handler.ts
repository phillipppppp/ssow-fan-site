// ============================================================
// whallion handler — the server half of Whallion's Daily Dive.
//
// One endpoint, POST { action, key, ... } (key: the browser's key):
//   today   today's dive number and theme, when it resets, your finished dive
//   start   starts (or resumes) your Daily Dive: the prompt and its deadline
//   answer  { dive, step, text }: the outcome; a near miss keeps the prompt open
//   next    { dive, step }: the next prompt and its clock, or done
//   result  { dive }: your finished dive, with a rarer answer per prompt
//   name    { name, avatar? }: your board name (once you've finished a dive or
//           run) and, optionally, your whale: { kind: 'og', id } or { kind: 'alt', v }
//           (the name you already have, say from a 1v1, takes a whale without a dive)
//   board   { day? }: that day's top 20 and your place, with each picture
//
// Unlimited Dive (version 2): as many runs of 7 as you like, from a pack
// (mixed, general, ocean, crypto, ssow), never a prompt on or before its
// Daily day, no repeats until most of the pack is seen:
//   run         { pack }: starts (or resumes) your run: the prompt and its deadline
//   run_answer  { run, step, text }   run_next { run, step }   run_result { run }
//
// 1v1, best of 3 (version 2): a challenge link, the same 21 prompts for both,
// each player's rounds played whenever they like, answers hidden until both
// have finished a round, first to 2 wins, 48 hours:
//   duel_new    { name? }: makes a challenge (a name is needed to make or accept one)
//   duel        { duel }: the 1v1 as you may see it (a stranger sees only who and the score)
//   duel_join   { duel, name? }: accepts it (the first other player)
//   duel_play   { duel }: starts (or resumes) your next round
//   duel_answer { round, step, text }   duel_next { round, step }
// Recent 1v1s: today's reply carries the last 10 1v1s played to the end (the
// names, the score and when; never an answer), leaving out hidden names as the
// board does. Nothing is posted anywhere else.
//
// The admin page (whallion-admin.html): admin_login { password } checks the
// WHALLION_ADMIN_PASSWORD secret and gives a pass for 2 hours; admin_list,
// admin_approve, admin_reject, admin_unreject, admin_players, admin_hide and
// admin_pool need it (see "the admin page" below). A request over 8 KB is refused.
//
// Pearls: a finished Daily pays 15 + 1 per 10 m, a finished run 5 + 1 per
// 25 m (the first 3 runs each UTC day), a 1v1 played to the end 50 to the
// winner and 10 to the loser (the first 3 each UTC day). The result carries a
// claim id; the page adds the Pearls once (pearls.js). An inhumanly fast dive
// pays nothing.
//
// The answer lists never leave this function. It sends one prompt's
// text at a time, keeps every clock itself, and checks each answer
// with the same whallion-match.js the page loads. A reply names only
// the answer the player gave; once a dive is over, its results add
// one example a tier rarer per prompt (one tier, not the rarest, so
// a throwaway dive can't list the day's Whallions for a second try).
//
// Players are a random key their browser keeps; only its SHA-256
// reaches the database. A dive's network is a hash of the IP address
// with a salt that's replaced every day, so it can't be traced back.
// Busy networks and inhumanly fast dives are flagged, never blocked.
//
// ../_shared/whallion-match.js and whale-2048-sim.js (the name rule
// every board shares, which names.ts adds Whallion's word filter to)
// are copies of the site's files, refreshed by tools/sync-backend.js
// before deploy.
// ============================================================

import '../_shared/whallion-match.js';
import { checkName } from './names.ts';

// deno-lint-ignore no-explicit-any
type Any = any;
const M = (globalThis as Any).WhallionMatch;

const TIME = 25000;            // a prompt's clock
const GRACE = 2000;            // on top, for the trip over the network
const HOLD = 1500;             // with hold, the next prompt opens this long after a final answer (the page's result pause)
const PROMPTS = 7;
const NET_CAP = 30;            // dives one network starts in a day before the rest are flagged
const NET_LIMIT = 300;        // new Daily Dives one network can start in a day (protects the shared free plan)
const FAST_MS = 600;           // a dive with every answer faster than this is flagged
const RESUME_MS = 600000;      // yesterday's unfinished dive resumes up to 10 minutes after its last move
const BOARD = 20;
const DAY = 86400000;
const MAX_SAID = 80;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PACKS = ['mixed', 'general', 'ocean', 'crypto', 'ssow'];
const RUN_LIMIT = 600;         // Unlimited runs one network can start in a day (protects the shared free plan)
const RUNS_PAID = 3;           // Unlimited runs that pay Pearls, per player per UTC day
const SIZE_MS = 600000;        // the pool size is worked out again every 10 minutes
const DUEL_MS = 48 * 3600000;  // a 1v1 runs 48 hours from when it's made
const SETTLE_MS = 300000;      // a round already going gets 5 more minutes after that
const DUEL_LIMIT = 100;        // 1v1 challenges one network can make in a day (protects the shared free plan)
const DUEL_OPEN = 5;           // challenges nobody has accepted yet, per player
const DUELS_PAID = 3;          // finished 1v1s that pay Pearls, per player per UTC day
const DUEL_WIN = 50, DUEL_LOSE = 10;
const RECENT_PER_HOUR = 20;    // 1v1s that join Recent 1v1s an hour, so a script can't flood it
const RECENT = 10;             // Recent 1v1s on the home screen
const RECENT_MS = 60000;       // a function keeps that list for a minute
const DUEL_LIST = 6;           // your 1v1s on the home screen
const MAX_BODY = 8192;         // a request over 8 KB is refused before it's read
const ADMIN_MIN = 16;          // the admin password: at least 16 characters, or the admin page stays off
const PASS_MS = 2 * 3600000;   // an admin pass lasts 2 hours
const ADMIN_PER_NET = 5;       // admin sign-in tries an hour from one network
const ADMIN_TOTAL = 30;        // and from everyone together (a forged address can't get round this one)
const ADMIN_PAGE = 50;         // rows per page on the admin page
const ALIASES = 10;            // other spellings an approved answer can have

/* "Use my whale", exactly as in Whale 2048: an OG whale (by number) or one of
   our pfps. The browser says which; the picture is looked up here, from
   OpenSea, so nobody can slip a link onto the board. */
const OG = { contract: '0x88091012eedf8dba59d08e27ed7b22008f5d6fe5' };
const ALT_PFPS = 6;
const IMAGE_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(seadn\.io|opensea\.io|openseauserdata\.com)\//;

/* a small seeded random, so the same day, prompt and tier always
   show the same rarer example */
function seeded(text: string) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () {
        h = (h + 0x6D2B79F5) | 0;
        let t = Math.imul(h ^ (h >>> 15), 1 | h);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);
const dayStr = (v: Any) => (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10);
const msOf = (v: Any) => (v instanceof Date ? v.getTime() : Date.parse(v));
const iso = (t: number) => new Date(t).toISOString();
const points = (tier: number) => M.TIERS[tier - 1].points as number;

/* what someone typed, safe to store: whole characters, no control
   characters (Postgres refuses NUL), at most 80. It's cut before it's
   cleaned, so a huge text is never scanned whole (a character is at most
   2 code units, so the first 160 hold the first 80 characters). */
export function cleanSaid(raw: unknown) {
    const s = (typeof raw === 'string' ? raw.slice(0, MAX_SAID * 2) : '').toWellFormed().replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ');
    return Array.from(s).slice(0, MAX_SAID).join('');
}

/* ---------- the admin password and its pass ----------
   The password is the WHALLION_ADMIN_PASSWORD secret. It's compared in constant
   time (as SHA-256 digests) and never logged or sent back. A pass is
   "<expiry in ms>.<HMAC-SHA256 of it>", keyed from the password mixed with a
   server-only key (the function's service key), so changing the secret signs
   everyone out and a pass that leaks can't be used to test password guesses
   offline. */
const enc = new TextEncoder();
async function digest(text: string) {
    return new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}
function same(a: Uint8Array, b: Uint8Array) {
    if (a.length !== b.length) return false;
    let d = 0;
    for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
    return d === 0;
}
function b64url(u: Uint8Array) {
    return btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function hmac(key: BufferSource, text: string) {
    const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(text)));
}
async function passSig(password: string, serverKey: string, exp: string) {
    return b64url(await hmac(await hmac(enc.encode(serverKey), 'whallion admin pass|' + password), 'pass|' + exp));
}

export function createHandler(db: Any, deps: {
    now?: () => number; netLimit?: number; runLimit?: number; duelLimit?: number; recentPerHour?: number; recentMs?: number;
    opensea?: (path: string) => Promise<Any>;
    adminPassword?: () => string | undefined; adminPepper?: () => string | undefined; adminPerNet?: number; adminTotal?: number;
} = {}) {
    const now = deps.now ?? (() => Date.now());
    const netLimit = deps.netLimit ?? NET_LIMIT;
    const runLimit = deps.runLimit ?? RUN_LIMIT;
    const duelLimit = deps.duelLimit ?? DUEL_LIMIT;
    const recentPerHour = deps.recentPerHour ?? RECENT_PER_HOUR;
    const recentMs = deps.recentMs ?? RECENT_MS;
    const opensea = deps.opensea ?? openseaGet;
    // read when it's needed, so a changed secret takes effect at once
    const adminPassword = deps.adminPassword ?? (() => Deno.env.get('WHALLION_ADMIN_PASSWORD'));
    // the server-only key mixed into the pass key: the service key the function reaches the database with
    const adminPepper = deps.adminPepper ?? (() => Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));
    const adminPerNet = deps.adminPerNet ?? ADMIN_PER_NET;
    const adminTotal = deps.adminTotal ?? ADMIN_TOTAL;
    let size: { day: string; at: number; value: Any } | null = null;
    let recent: { at: number; value: Any[] } | null = null;
    const texts = new Map<string, { at: number; text: string }>();

    const CORS = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        // the page sends plain text, so browsers skip the pre-check; any that's still made is remembered
        'Access-Control-Max-Age': '7200'
    };

    class Fail extends Error {
        status: number;
        extra: Any;
        constructor(status: number, message: string, extra: Any = null) {
            super(message);
            this.status = status;
            this.extra = extra;
        }
    }

    function reply(status: number, body: unknown) {
        return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } });
    }

    async function sha256(text: string) {
        const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
        return Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, '0')).join('');
    }

    async function keyHash(raw: unknown) {
        if (typeof raw !== 'string' || !/^[0-9a-f]{64}$/.test(raw)) throw new Fail(400, 'bad player key');
        return await sha256(raw);
    }

    function first(data: Any) {
        return Array.isArray(data) ? (data[0] ?? null) : data;
    }

    /* Supabase returns a scalar function's value; the local stand-in
       returns it as a one-column row. Accept both. */
    function scalar(data: Any, fn: string) {
        if (Array.isArray(data) && data.length === 1 && data[0] && typeof data[0] === 'object' &&
            !Array.isArray(data[0]) && Object.keys(data[0]).length === 1 && fn in data[0]) return data[0][fn];
        return data;
    }

    async function rpc(fn: string, args: Any) {
        const { data, error } = await db.rpc(fn, args);
        if (error) {
            console.error(fn, error.message);
            throw new Fail(500, 'something went wrong');
        }
        return data;
    }

    /* the first address in x-forwarded-for is the player's, as the
       edge saw it; only ever used hashed, and only to flag */
    function clientIp(req: Request) {
        const xff = req.headers.get('x-forwarded-for');
        const ip = (xff ? xff.split(',')[0] : req.headers.get('x-real-ip') ?? '').trim();
        return ip || null;
    }

    /* the network a request comes from: its address hashed with today's salt (or null) */
    async function netOf(req: Request, day: string) {
        const ip = clientIp(req);
        const salt = ip ? scalar(await rpc('wh_salt_for', { p_day: day }), 'wh_salt_for') : null;
        return ip && salt ? await sha256(salt + '|' + ip) : null;
    }

    /* ---------- days, players, dives ---------- */

    /* the day's theme (milestone E): Monday ocean, Wednesday crypto, Friday ssow, Sunday
       philippines; null on a mixed day (or a day from before the themes) */
    const THEMES = ['ocean', 'crypto', 'ssow', 'philippines'];
    const themeOf = (v: unknown) => (typeof v === 'string' && THEMES.includes(v) ? v : null);

    /* the day's number and theme (made by wh_new_day the first time it's asked for); read
       without its rarity table, which is 25-75 KB */
    async function theDay(day: string) {
        const { data, error } = await db.from('wh_days').select('day, number, theme').eq('day', day).maybeSingle();
        if (error) throw new Fail(500, 'something went wrong');
        if (data) return { day: dayStr(data.day), number: Number(data.number), theme: themeOf(data.theme) };
        const row = first(await rpc('wh_new_day', { p_day: day }));
        if (!row) throw new Fail(503, 'no Daily Dive today');
        return { day: dayStr(row.day), number: Number(row.number), theme: themeOf(row.theme) };
    }

    async function numberOf(day: string) {
        const { data, error } = await db.from('wh_days').select('number').eq('day', day).maybeSingle();
        if (error || !data) throw new Fail(500, 'something went wrong');
        return Number(data.number);
    }

    /* read-only: looking at today never makes a player */
    async function findPlayer(kh: string): Promise<{ id: string; name: string | null; answered: number } | null> {
        const { data, error } = await db.from('wh_players').select('id, name, answered').eq('key_hash', kh).maybeSingle();
        if (error) throw new Fail(500, 'something went wrong');
        return data ? { id: data.id, name: data.name === null || data.name === undefined ? null : String(data.name), answered: Number(data.answered) || 0 } : null;
    }

    async function needPlayer(b: Any) {
        const p = await findPlayer(await keyHash(b.key));
        if (!p) throw new Fail(404, 'no such dive');
        return p;
    }

    /* a Daily dive (wh_dives), an Unlimited run (wh_runs, which has a pack)
       or a player's 1v1 round (wh_duel_rounds, which has a duel) */
    function shape(row: Any) {
        const answers = typeof row.answers === 'string' ? JSON.parse(row.answers) : (row.answers ?? []);
        const isRun = row.pack !== undefined && row.pack !== null;
        const isRound = row.duel_id !== undefined && row.duel_id !== null;
        const finished = row.finished_at !== null && row.finished_at !== undefined;
        return {
            isRun, pack: isRun ? String(row.pack) : null,
            isRound, duel: isRound ? String(row.duel_id) : null, n: isRound ? Number(row.round) : 0,
            id: String(row.id), player: String(row.player_id), day: dayStr(row.day), prompts: row.prompts as string[],
            step: Number(row.step), issued: msOf(row.issued_at), touched: msOf(row.touched_at), tried: row.tried ?? null,
            answers: answers as Any[], depth: Number(row.depth), rarest: row.rarest === null || row.rarest === undefined ? null : Number(row.rarest),
            total: Number(row.total_ms), finished, ended: finished ? msOf(row.finished_at) : null,
            flagged: row.flagged ?? null, version: Number(row.version)
        };
    }
    type Dive = ReturnType<typeof shape>;

    async function diveOn(player: string, day: string): Promise<Dive | null> {
        const { data, error } = await db.from('wh_dives').select('*').eq('player_id', player).eq('mode', 'daily').eq('day', day).maybeSingle();
        if (error) throw new Fail(500, 'something went wrong');
        return data ? shape(data) : null;
    }

    /* today's dive, or yesterday's if it's still being played across midnight */
    async function current(player: string, t: number) {
        const today = await diveOn(player, dayOf(t));
        if (today) return today;
        const before = await diveOn(player, dayOf(t - DAY));
        if (before && !before.finished && t - before.touched < RESUME_MS) return before;
        return null;
    }

    /* a dive (wh_dives), run (wh_runs) or round (wh_duel_rounds) of this player's, by the
       id in b[field]; anything else is "no such ..." */
    async function ownRow(b: Any, player: string, table: string, field: string, what: string) {
        if (typeof b[field] !== 'string' || !UUID.test(b[field])) throw new Fail(404, 'no such ' + what);
        const { data, error } = await db.from(table).select('*').eq('id', b[field]).eq('player_id', player).maybeSingle();
        if (error) throw new Fail(500, 'something went wrong');
        if (!data) throw new Fail(404, 'no such ' + what);
        return shape(data);
    }
    const own = (b: Any, player: string) => ownRow(b, player, 'wh_dives', 'dive', 'dive');
    const ownRun = (b: Any, player: string) => ownRow(b, player, 'wh_runs', 'run', 'run');
    const ownRound = (b: Any, player: string) => ownRow(b, player, 'wh_duel_rounds', 'round', 'round');

    /* the player and their dive, run or round, read at the same time (one wait instead of
       two), then checked to belong together; the same answers as needPlayer + own */
    async function playerAnd(b: Any, table: string, field: string, what: string) {
        const kh = await keyHash(b.key);
        if (typeof b[field] !== 'string' || !UUID.test(b[field])) { await needPlayer(b); throw new Fail(404, 'no such ' + what); }
        const [p, res] = await Promise.all([findPlayer(kh), db.from(table).select('*').eq('id', b[field]).maybeSingle()]);
        if (!p) throw new Fail(404, 'no such dive');
        if (res.error) throw new Fail(500, 'something went wrong');
        if (!res.data || String(res.data.player_id) !== p.id) throw new Fail(404, 'no such ' + what);
        return { p, row: shape(res.data) as Dive };
    }

    /* the row already read, then a fresh read for a retry (answerFresh) */
    function readOnce(row: Dive, again: () => Promise<Dive>) {
        let used = false;
        return async () => { if (used) return await again(); used = true; return row; };
    }

    /* the player's unfinished run, if any (it's always their latest) */
    async function openRun(player: string): Promise<Dive | null> {
        const { data, error } = await db.from('wh_runs').select('*').eq('player_id', player).order('started_at', { ascending: false }).limit(1).maybeSingle();
        if (error) throw new Fail(500, 'something went wrong');
        const r = data ? shape(data) : null;
        return r && !r.finished ? r : null;
    }

    /* a finished Daily dive, or a finished run that wasn't left for another pack */
    async function hasFinished(player: string) {
        const { data, error } = await db.from('wh_dives').select('finished_at').eq('player_id', player);
        if (error) throw new Fail(500, 'something went wrong');
        if ((data ?? []).some((r: Any) => r.finished_at !== null && r.finished_at !== undefined)) return true;
        const runs = await db.from('wh_runs').select('finished_at, flagged').eq('player_id', player).order('started_at', { ascending: false }).limit(50);
        if (runs.error) throw new Fail(500, 'something went wrong');
        return (runs.data ?? []).some((r: Any) => r.finished_at !== null && r.finished_at !== undefined && r.flagged !== 'left');
    }

    /* the prompts with their answers: a Daily's tiers come from that day's fixed
       table, a run's or a 1v1 round's (or with no dive) from the real counts so far */
    async function bundle(dive: Dive | null, ids: string[]): Promise<Any[]> {
        let list = !dive || dive.isRun || dive.isRound
            ? scalar(await rpc('wh_run_bundle', { p_ids: ids }), 'wh_run_bundle')
            : scalar(await rpc('wh_bundle', { p_ids: ids, p_day: dive.day }), 'wh_bundle');
        if (typeof list === 'string') list = JSON.parse(list);
        return (list ?? []).map((p: Any) => ({
            ...p,
            answers: (p.answers ?? []).map((a: Any) => ({ ...a, id: Number(a.id), tier: Number(a.tier), s: Number(a.s) }))
        }));
    }

    /* a prompt's text, kept by this copy of the function for 10 minutes (texts change only
       when the bank is uploaded) */
    async function promptText(id: string) {
        const t = now(), hit = texts.get(id);
        if (hit && t >= hit.at && t - hit.at < SIZE_MS) return hit.text;
        const { data, error } = await db.from('wh_prompts').select('text').eq('id', id).maybeSingle();
        if (error || !data) throw new Fail(500, 'something went wrong');
        texts.set(id, { at: t, text: String(data.text) });
        return String(data.text);
    }

    async function view(dive: Dive, t: number) {
        const out: Any = dive.isRun ? { run: dive.id, pack: dive.pack } : dive.isRound ? { round: dive.id, duel: dive.duel, n: dive.n } : { dive: dive.id };
        return Object.assign(out, {
            step: dive.step, total: PROMPTS, prompt: { text: await promptText(dive.prompts[dive.step]) },
            // a prompt issued with hold opens after the result pause (opensAt is later than now)
            opensAt: dive.issued, endsAt: dive.issued + TIME, depth: dive.depth, now: t
        });
    }

    /* an outcome goes into the dive; returns the dive's new totals */
    function record(dive: Dive, entry: Any, t: number) {
        entry.ms = Math.max(0, Math.min(t - dive.issued, TIME + GRACE));
        const answers = dive.answers.slice();
        answers[dive.step] = entry;
        const shares = answers.filter((e) => e.kind === 'answer' && typeof e.share === 'number').map((e) => e.share as number);
        const finished = dive.step === PROMPTS - 1;
        return {
            answers,
            depth: answers.reduce((x, e) => x + (e.points || 0), 0),
            rarest: shares.length ? Math.min(...shares) : null,
            total: answers.reduce((x, e) => x + (e.ms || 0), 0),
            finished,
            flag: finished && answers.every((e) => e.ms < FAST_MS) ? 'fast' : null
        };
    }

    const CHANGED = 'Your dive changed in another tab. Try again.';

    /* save if nobody saved the dive since it was read */
    async function save(dive: Dive, c: Any, t: number) {
        const next = {
            step: c.step ?? dive.step, issued: c.issued ?? dive.issued, tried: 'tried' in c ? c.tried : dive.tried,
            answers: c.answers ?? dive.answers, depth: c.depth ?? dive.depth, rarest: 'rarest' in c ? c.rarest : dive.rarest,
            total: c.total ?? dive.total, finished: !!c.finished || dive.finished
        };
        const common = {
            p_id: dive.id, p_version: dive.version, p_step: next.step, p_issued_at: iso(next.issued), p_tried: next.tried,
            p_answers: next.answers, p_depth: next.depth, p_rarest: next.rarest, p_total_ms: next.total, p_finished: next.finished,
            p_flag: c.flag ?? null, p_now: iso(t)
        };
        const log = { p_log_prompt: c.log ? c.log.prompt : null, p_log_key: c.log ? c.log.key : null, p_log_example: c.log ? c.log.example : null };
        /* a run's right answer adds to the player's Unlimited count; it never counts toward rarity */
        const v = dive.isRun
            ? scalar(await rpc('wh_save_run', { ...common, p_answered: !!c.answered, ...log }), 'wh_save_run')
            : dive.isRound
                ? scalar(await rpc('wh_save_round', { ...common, ...log }), 'wh_save_round')
                : scalar(await rpc('wh_save_dive', { ...common, p_count: c.count ?? null, ...log }), 'wh_save_dive');
        if (v === null || v === undefined) throw new Fail(409, CHANGED);
        // a 1v1 that ended while this answer was on its way: its rounds can't change any more
        if (dive.isRound && Number(v) === -1) throw new Fail(409, 'This 1v1 is over.');
        Object.assign(dive, next, { version: Number(v), touched: t });
        if (c.flag && !dive.flagged) dive.flagged = c.flag;
    }

    /* the prompt is over (time ran out or they moved on): record a miss
       if it has no answer, then issue the next prompt, or finish */
    async function advance(dive: Dive, t: number, hold = false) {
        let c: Any = {};
        if (!dive.answers[dive.step]) {
            const kind = t - dive.issued > TIME ? 'late' : 'blank';
            c = record(dive, { said: '', key: '', kind, answer_id: null, name: null, tier: null, points: 0, share: null }, t);
        }
        if (c.finished || dive.step >= PROMPTS - 1) {
            /* the Pearls claim is made as it finishes, so the daily cap counts every finished run */
            if (c.finished) { await save(dive, c, t); await onFinish(dive, t); }
            return doneOf(dive, t);
        }
        await save(dive, { ...c, step: dive.step + 1, issued: hold ? t + HOLD : t, tried: null }, t);
        return await view(dive, t);
    }

    /* with hold, a final answer's reply carries what comes next: the next prompt (issued in
       the same save, opening HOLD ms after the answer) or done. An answer that moved on
       without hold (an older page) has none: the page asks with next, as before. */
    async function held(out: Any, dive: Dive, step: number, t: number, b: Any) {
        if (b.hold !== true) return out;
        if (dive.finished) out.next = doneOf(dive, t);
        else if (dive.step === step + 1) out.next = await view(dive, t);
        return out;
    }

    function outcome(e: Any, dive: Dive, t: number) {
        const out: Any = { kind: e.kind, final: true, tier: e.tier, points: e.points, depth: dive.depth, logged: e.kind === 'unlisted' && !!e.key, now: t };
        if (e.name) out.name = e.name;
        return out;
    }

    /* one shown answer from the next tier up that has one, never above Orca: Blue Whale and
       Whallion answers stay secret all day, or throwaway dives could climb to them tier by tier */
    function rarer(day: string, prompt: Any, tier: number) {
        let next = 0;
        let options: Any[] = [];
        for (const a of prompt.answers) {
            if (a.hidden || a.tier <= tier || a.tier > 4) continue;
            if (!next || a.tier < next) { next = a.tier; options = [a]; } else if (a.tier === next) options.push(a);
        }
        if (!options.length) return null;
        return options[Math.floor(seeded(day + ':' + prompt.id + ':' + next)() * options.length)].name as string;
    }

    /* each prompt's outcome, with one rarer answer (a run's and a round's examples are
       seeded by the run or round) */
    async function answersOf(dive: Dive) {
        const prompts = await bundle(dive, dive.prompts);
        return answerRows(dive, new Map(prompts.map((p) => [p.id, p])));
    }

    function answerRows(dive: Dive, byId: Map<string, Any>) {
        const seed = dive.isRun || dive.isRound ? dive.id : dive.day;
        return dive.answers.map((e: Any, i: number) => {
            const p = byId.get(dive.prompts[i]);
            return {
                prompt: p ? p.text : '', said: e.said, kind: e.kind, tier: e.tier, points: e.points,
                name: e.name ?? null, ms: e.ms, rarer: p ? rarer(seed, p, e.tier || 0) : null,
                // approved on the admin page after the dive: what the prompt scored before ("Approved later")
                approved: !!e.approved, was: e.approved && typeof e.was === 'number' ? e.was : null
            };
        });
    }

    /* a finished dive pays its Pearls; a finished 1v1 round may end its 1v1 */
    async function onFinish(dive: Dive, t: number) {
        if (!dive.isRound) { await pearlsFor(dive); return; }
        const d = await duelRow(dive.duel as string);
        if (d) await settle(d, t);
    }

    function doneOf(dive: Dive, t: number) {
        return dive.isRound ? { done: true, duel: dive.duel, now: t } : { done: true, now: t };
    }

    /* Pearls for a finished dive or run: one claim each, made once. A fast one, a run left
       for another pack, or one without a single right answer pays nothing; after 3 paying
       runs in a UTC day a run pays 0. A 1v1 round pays nothing itself (its 1v1 does). */
    async function pearlsFor(dive: Dive) {
        if (dive.isRound || !dive.finished || dive.flagged === 'fast' || dive.flagged === 'left') return null;
        if (!dive.answers.some((a: Any) => a && a.kind === 'answer')) return null;
        const amount = dive.isRun ? 5 + Math.floor(dive.depth / 25) : 15 + Math.floor(dive.depth / 10);
        const row = first(await rpc('wh_claim', {
            p_player: dive.player, p_source: dive.isRun ? 'unlimited' : 'daily', p_ref: dive.id, p_day: dive.day,
            p_pearls: amount, p_cap: dive.isRun ? RUNS_PAID : null
        }));
        if (!row) throw new Fail(500, 'something went wrong');
        const got = Number(row.pearls);
        return got > 0 ? { amount: got, claim: String(row.id) } : { amount: 0, claim: null, capped: true };
    }

    async function resultOf(dive: Dive, number?: number) {
        const [placed, n, answers, pearls] = await Promise.all([
            rpc('wh_place', { p_day: dive.day, p_player: dive.player }), number ?? numberOf(dive.day), answersOf(dive), pearlsFor(dive)
        ]);
        const place = scalar(placed, 'wh_place');
        return {
            number: n, day: dive.day, depth: dive.depth,
            place: place === null || place === undefined || (Array.isArray(place) && !place.length) ? null : Number(place),
            answers, pearls
        };
    }

    async function runResultOf(run: Dive) {
        return { run: run.id, pack: run.pack, depth: run.depth, left: run.flagged === 'left', answers: await answersOf(run), pearls: await pearlsFor(run) };
    }

    /* what Unlimited can play today, in all and per pack: stored with the day (wh_day_size),
       and kept here for 10 minutes */
    async function poolSize(day: string, t: number) {
        if (size && size.day === day && t - size.at < SIZE_MS) return size.value;
        let v = scalar(await rpc('wh_day_size', { p_day: day }), 'wh_day_size');
        if (typeof v === 'string') v = JSON.parse(v);
        const num = (x: Any) => ({ prompts: Number(x.prompts), answers: Number(x.answers) });
        const packs: Any = {};
        for (const k of PACKS) packs[k] = num(v.packs[k]);
        size = { day, at: t, value: { ...num(v), packs } };
        return size.value;
    }

    /* ---------- avatars ---------- */

    function cleanAvatar(a: Any) {
        if (a && typeof a === 'object' && a.kind === 'og') {
            const id = typeof a.id === 'number' ? a.id : NaN;
            if (!Number.isInteger(id) || id < 1 || id > 10000) throw new Fail(400, 'that isn’t an OG whale number');
            return { kind: 'og', id };
        }
        if (a && typeof a === 'object' && a.kind === 'alt') {
            const v = typeof a.v === 'number' ? a.v : NaN;
            if (!Number.isInteger(v) || v < 0 || v >= ALT_PFPS) throw new Fail(400, 'unknown pfp');
            return { kind: 'alt', v };
        }
        throw new Fail(400, 'unknown avatar');
    }

    function safeImage(url: unknown): string | null {
        return typeof url === 'string' && IMAGE_HOSTS.test(url) ? url : null;
    }

    /* an OG whale's picture from OpenSea, or null (the board then shows a pfp) */
    async function avatarImage(a: Any): Promise<string | null> {
        if (a.kind === 'alt') return 'images/pfp/whale-' + a.v + '.svg';
        try {
            const j = await opensea('/api/v2/chain/ethereum/contract/' + OG.contract + '/nfts/' + a.id);
            return safeImage(j && j.nft && (j.nft.display_image_url || j.nft.image_url));
        } catch {
            return null;
        }
    }

    /* ---------- actions ---------- */

    async function today(b: Any) {
        const kh = await keyHash(b.key);
        const t = now(), day = dayOf(t);
        // the day and who this is, at the same time; then the bank size (it leaves out today's Daily
        // prompts, so only once the day is made) with the player's own things
        const [d, p, recentList] = await Promise.all([theDay(day), findPlayer(kh), recentDuels(t)]);
        const sized = poolSize(day, t);
        let played = null, active = null;
        const unlimited: Any = { answered: 0, paid: 0, perDay: RUNS_PAID, active: null };
        const duels: Any = { list: [], paid: 0, perDay: DUELS_PAID };
        if (p) {
            const [mine, before, claims, run, listed] = await Promise.all([
                diveOn(p.id, day), diveOn(p.id, dayOf(t - DAY)),
                db.from('wh_claims').select('pearls, source').eq('player_id', p.id).eq('day', day),
                openRun(p.id),
                rpc('wh_duel_list', { p_player: p.id, p_now: iso(t), p_limit: DUEL_LIST }),
                sized
            ]);
            if (claims.error) throw new Fail(500, 'something went wrong');
            // today's dive, or yesterday's if it's still being played across midnight (as current())
            const live = mine ?? (before && !before.finished && t - before.touched < RESUME_MS ? before : null);
            [played, active] = await Promise.all([
                mine && mine.finished ? resultOf(mine, d.number) : null,
                live && !live.finished ? (live.day === day ? d.number : numberOf(live.day)) : null
            ]);
            unlimited.answered = p.answered;
            const paid = (source: string) => (claims.data ?? []).filter((c: Any) => c.source === source && Number(c.pearls) > 0).length;
            unlimited.paid = paid('unlimited');
            if (run) unlimited.active = { run: run.id, pack: run.pack };
            duels.paid = paid('duel');
            let l = scalar(listed, 'wh_duel_list');
            if (typeof l === 'string') l = JSON.parse(l);
            duels.list = (l ?? []).map((x: Any) => duelItem(x, t));
        }
        duels.recent = recentList;
        const size = await sized;
        return {
            number: d.number, day, theme: d.theme, resetsAt: Date.parse(day) + DAY, now: t, played, active, name: p ? p.name : null,
            size, unlimited, duels
        };
    }

    async function start(b: Any, req: Request) {
        const kh = await keyHash(b.key);
        const t = now(), day = dayOf(t);
        await theDay(day);
        const known = await findPlayer(kh);
        let dive = known ? await current(known.id, t) : null;
        if (!dive) {
            const net = await netOf(req, day);
            /* a very busy network: no new Dives today (checked before anything is written) */
            if (net && Number(scalar(await rpc('wh_net_dives', { p_day: day, p_net: net }), 'wh_net_dives')) >= netLimit) {
                throw new Fail(429, 'Too many Dives from this network today. Please try again tomorrow.');
            }
            const p = known ?? first(await rpc('wh_player', { p_key_hash: kh }));
            if (!p) throw new Fail(500, 'something went wrong');
            const row = first(await rpc('wh_open_dive', { p_player: p.id, p_day: day, p_net: net, p_net_cap: NET_CAP, p_now: iso(t) }));
            if (!row) throw new Fail(500, 'something went wrong');
            dive = shape(row);
            /* your own Daily prompts won't come back to you in Unlimited straight away */
            await rpc('wh_mark_seen', { p_player: p.id, p_ids: dive.prompts });
        }
        if (dive.finished) return { done: true, now: t };
        if (dive.answers[dive.step]) return await advance(dive, t);
        return await view(dive, t);
    }

    async function answer(b: Any) {
        const { p, row } = await playerAnd(b, 'wh_dives', 'dive', 'dive');
        return await answerFresh(readOnce(row, () => own(b, p.id)), b);
    }

    /* an answer whose save lost a race (another save of the same dive came first: the
       original request when the page's resend arrives, or an approval re-scoring the dive)
       is worked out once more on a fresh read, instead of a 409 that would make the page
       skip a prompt that's still open. It's safe to repeat for the same text. */
    async function answerFresh(read: () => Promise<Dive>, b: Any) {
        try {
            return await answerIn(await read(), b);
        } catch (e) {
            if (!(e instanceof Fail) || e.message !== CHANGED) throw e;
        }
        return await answerIn(await read(), b);
    }

    /* an answer to a Daily dive or a run */
    async function answerIn(dive: Dive, b: Any) {
        const t = now();
        const said = cleanSaid(b.text);
        const k = M.key(said);
        const step = Number.isInteger(b.step) ? b.step : dive.step;
        const done = dive.answers[step];
        if (done) {
            // the same answer again (a retry after a lost reply) gets the same outcome, and the same next prompt
            if (done.key === k) return await held(outcome(done, dive, t), dive, step, t, b);
            throw new Fail(409, 'This prompt is already answered.');
        }
        if (dive.finished || step !== dive.step) throw new Fail(409, 'This prompt is over.');
        // a prompt held during the result pause isn't open yet: nothing counts before it opens
        if (t < dive.issued) throw new Fail(425, 'This prompt isn’t open yet.', { opensIn: dive.issued - t });

        const [prompt] = await bundle(dive, [dive.prompts[step]]);
        if (!prompt) throw new Fail(500, 'something went wrong');
        let entry: Any;
        if (t - dive.issued > TIME + GRACE) {
            entry = { said, key: k, kind: 'late', answer_id: null, name: null, tier: null, points: 0, share: null };
        } else {
            const m = M.match(M.index(prompt), said);
            const a = m.kind === 'answer' ? prompt.answers.find((x: Any) => x.id === m.id) : null;
            if (!a) return await tryAgain(dive, prompt, m.kind === 'answer' ? 'unlisted' : m.kind, said, k, t, b.resend === true);
            entry = { said, key: k, kind: 'answer', answer_id: a.id, name: a.name, tier: a.tier, points: points(a.tier), share: a.s };
        }
        // rarity counts are added by the database when a Daily dive finishes unflagged (wh_count_finished);
        // a run's right answers only add to the player's Unlimited count
        const c: Any = record(dive, entry, t);
        if (dive.isRun && entry.kind === 'answer') c.answered = true;
        // with hold, the final answer also moves on: the next prompt opens when the result pause ends
        if (b.hold === true && !c.finished) Object.assign(c, { step: dive.step + 1, issued: t + HOLD, tried: null });
        await save(dive, c, t);
        if (c.finished) await onFinish(dive, t);
        return await held(outcome(entry, dive, t), dive, step, t, b);
    }

    /* not a right answer: the prompt stays open until a right answer or the clock.
       `tried` holds the last such key: a near miss sent twice is taken as unlisted,
       and an unlisted key ('=' + key) is logged once, however often it's sent.
       On a letter prompt a wrong first letter ('letter') is never logged.
       A resend (the page sending the same answer again after a lost reply) gets
       the near miss again instead. */
    async function tryAgain(dive: Dive, prompt: Any, kind: string, said: string, k: string, t: number, resend = false) {
        const seen = dive.tried;
        if (kind === 'spell' && ((seen === k && !resend) || seen === '=' + k)) kind = 'unlisted';
        if (kind === 'spell' || kind === 'which') {
            if (seen !== k && seen !== '=' + k) await save(dive, { tried: k }, t);
        } else if (kind === 'unlisted' && k && seen !== '=' + k) {
            await save(dive, { tried: '=' + k, log: { prompt: prompt.id, key: k, example: said } }, t);
        }
        const out: Any = { kind, final: false, depth: dive.depth, logged: kind === 'unlisted' && !!k, now: t };
        if (kind === 'letter' && prompt.letter) out.letter = String(prompt.letter).toUpperCase();
        return out;
    }

    async function next(b: Any) {
        const { row } = await playerAnd(b, 'wh_dives', 'dive', 'dive');
        return await nextIn(row, b);
    }

    async function nextIn(dive: Dive, b: Any) {
        const t = now();
        if (dive.finished) return doneOf(dive, t);
        // a repeat (or a stale tab) gets the prompt that's on now
        if (Number.isInteger(b.step) && b.step !== dive.step) return await view(dive, t);
        // a prompt held during the result pause hasn't opened yet: never skip it
        if (t < dive.issued) return await view(dive, t);
        return await advance(dive, t, b.hold === true);
    }

    async function result(b: Any) {
        const { row: dive } = await playerAnd(b, 'wh_dives', 'dive', 'dive');
        if (!dive.finished) throw new Fail(409, 'This dive isn’t finished yet.');
        return await resultOf(dive);
    }

    /* ---------- Unlimited Dive ---------- */

    async function run(b: Any, req: Request) {
        if (typeof b.pack !== 'string' || !PACKS.includes(b.pack)) throw new Fail(400, 'unknown pack');
        const kh = await keyHash(b.key);
        const t = now(), day = dayOf(t);
        // the day's Daily prompts are picked first, so they're left out even in its first seconds
        // (if the Daily can't be made, there's nothing to leave out: carry on)
        await theDay(day).catch(() => null);
        const p = (await findPlayer(kh)) ?? first(await rpc('wh_player', { p_key_hash: kh }));
        if (!p) throw new Fail(500, 'something went wrong');
        /* a run left untouched for 10 minutes isn't resumed: it ends as left */
        const stale = await openRun(p.id);
        if (stale && t - stale.touched > RESUME_MS) await save(stale, { finished: true, flag: 'left' }, t);
        const net = await netOf(req, day);
        const { data, error } = await db.rpc('wh_run_start', { p_player: p.id, p_pack: b.pack, p_day: day, p_net: net, p_net_cap: runLimit, p_now: iso(t) });
        if (error) {
            if (/network limit/.test(error.message)) throw new Fail(429, 'Too many Unlimited Dives from this network today. Please try again tomorrow.');
            if (/fewer than 7/.test(error.message)) throw new Fail(503, 'This pack isn’t ready yet. Try another one.');
            console.error('wh_run_start', error.message);
            throw new Fail(500, 'something went wrong');
        }
        const row = first(data);
        if (!row) throw new Fail(500, 'something went wrong');
        const r = shape(row);
        if (r.answers[r.step]) return await advance(r, t);
        return await view(r, t);
    }

    async function runAnswer(b: Any) {
        const { p, row } = await playerAnd(b, 'wh_runs', 'run', 'run');
        return await answerFresh(readOnce(row, () => ownRun(b, p.id)), b);
    }

    async function runNext(b: Any) {
        const { row } = await playerAnd(b, 'wh_runs', 'run', 'run');
        return await nextIn(row, b);
    }

    async function runResult(b: Any) {
        const { row: r } = await playerAnd(b, 'wh_runs', 'run', 'run');
        if (!r.finished) throw new Fail(409, 'This dive isn’t finished yet.');
        return await runResultOf(r);
    }

    async function name(b: Any) {
        const kh = await keyHash(b.key);
        const p = await findPlayer(kh);
        const c = checkName(b.name);
        // only a new name needs a finished dive: a player named by a 1v1 can still save a whale under it
        const same = !!p && !c.error && p.name !== null && p.name === c.name;
        if (!p || (!same && !(await hasFinished(p.id)))) throw new Fail(409, 'Finish a dive first, then pick a name.');
        const avatar = b.avatar !== undefined && b.avatar !== null ? cleanAvatar(b.avatar) : null;
        if (c.error) throw new Fail(400, c.error);
        await setName(kh, c.name as string);
        if (!avatar) return { name: c.name };
        /* OpenSea not answering: the name still saves, with the first pfp until next time */
        const image = (await avatarImage(avatar)) ?? 'images/pfp/whale-0.svg';
        await rpc('wh_set_avatar', { p_key_hash: kh, p_avatar: avatar, p_image: image });
        return { name: c.name, image };
    }

    async function board(b: Any) {
        const t = now(), today = dayOf(t);
        let day = today;
        if (b.day !== undefined && b.day !== null) {
            // a real date (2026-02-31 isn't one), not after today
            const d = typeof b.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.day) ? new Date(b.day + 'T00:00:00Z') : null;
            if (!d || isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== b.day || b.day > today) throw new Fail(400, 'bad day');
            day = b.day;
        }
        const me = b.key !== undefined && b.key !== null ? await findPlayer(await keyHash(b.key)) : null;
        const rows = (await rpc('wh_board', { p_day: day, p_limit: BOARD })) ?? [];
        let you = null;
        if (me) {
            const mine = await diveOn(me.id, day);
            if (mine && mine.finished) {
                const place = scalar(await rpc('wh_place', { p_day: day, p_player: me.id }), 'wh_place');
                you = { place: Number(place), name: me.name, depth: mine.depth, marks: mine.answers.map((e: Any) => e.tier || 0), image: null as string | null };
            }
        }
        /* each player's picture ("Use my whale"); none: the page shows a pfp */
        const ids = rows.map((r: Any) => String(r.player_id)).concat(you && me ? [me.id] : []);
        let pics: Any = ids.length ? scalar(await rpc('wh_images', { p_ids: ids }), 'wh_images') : {};
        if (typeof pics === 'string') pics = JSON.parse(pics);
        pics = pics ?? {};
        if (you && me) you.image = pics[me.id] ?? null;
        return {
            day,
            rows: rows.map((r: Any) => ({
                name: String(r.name), depth: Number(r.depth),
                marks: typeof r.marks === 'string' ? JSON.parse(r.marks) : r.marks,
                you: !!(me && String(r.player_id) === me.id),
                image: pics[String(r.player_id)] ?? null
            })),
            you
        };
    }

    /* ---------- 1v1, best of 3 ---------- */

    type Side = 'host' | 'guest';

    function duelShape(row: Any) {
        return {
            id: String(row.id), mode: String(row.mode), host: String(row.host_id), guest: row.guest_id ? String(row.guest_id) : null,
            created: msOf(row.created_at), expires: msOf(row.expires_at),
            ended: row.ended_at !== null && row.ended_at !== undefined ? msOf(row.ended_at) : null,
            how: (row.how ?? null) as string | null, winner: row.winner_id ? String(row.winner_id) : null,
            hostWins: Number(row.host_wins), guestWins: Number(row.guest_wins),
            decided: row.posted_at !== null && row.posted_at !== undefined     // whether it joins Recent 1v1s was decided
        };
    }
    type Duel = ReturnType<typeof duelShape>;

    async function duelRow(id: string): Promise<Duel | null> {
        const { data, error } = await db.from('wh_duels').select('*').eq('id', id).maybeSingle();
        if (error) throw new Fail(500, 'something went wrong');
        return data ? duelShape(data) : null;
    }

    async function needDuel(b: Any): Promise<Duel> {
        const d = typeof b.duel === 'string' && UUID.test(b.duel) ? await duelRow(b.duel) : null;
        if (!d) throw new Fail(404, 'No such 1v1. Check the link.');
        return d;
    }

    async function roundsOf(id: string): Promise<Dive[]> {
        const { data, error } = await db.from('wh_duel_rounds').select('*').eq('duel_id', id);
        if (error) throw new Fail(500, 'something went wrong');
        return (data ?? []).map(shape);
    }

    /* a player's name and picture as someone else sees them: a hidden name is "A whale" */
    async function person(id: string, viewer: string | null) {
        const { data, error } = await db.from('wh_players').select('name, image, hidden').eq('id', id).maybeSingle();
        if (error) throw new Fail(500, 'something went wrong');
        const shown = !!data && (!data.hidden || id === viewer);
        return { name: shown && data.name ? String(data.name) : 'A whale', image: shown && data.image ? String(data.image) : null };
    }

    /* who wins a round both finished: the deeper dive, then the rarest single answer
       (the lower share of players), then the faster total time, then whoever finished first */
    function beats(h: Dive, g: Dive): [Side, string] {
        if (h.depth !== g.depth) return [h.depth > g.depth ? 'host' : 'guest', 'depth'];
        const hr = h.rarest ?? Infinity, gr = g.rarest ?? Infinity;
        if (hr !== gr) return [hr < gr ? 'host' : 'guest', 'rarest'];
        if (h.total !== g.total) return [h.total < g.total ? 'host' : 'guest', 'time'];
        return [(h.ended ?? 0) <= (g.ended ?? 0) ? 'host' : 'guest', 'first'];
    }

    /* the score from the rounds both have finished, in order, until someone has 2. At the
       end of the 48 hours (final), a round only one of them finished goes to that one. */
    function tally(duel: Duel, rounds: Dive[], final: boolean) {
        const done = (n: number, p: string | null) => rounds.find((r) => r.n === n && r.player === p && r.finished) ?? null;
        const out: { winner: Side | null; why: string | null }[] = [];
        let host = 0, guest = 0, onTime = false;
        for (let n = 1; n <= 3; n++) {
            let w: Side | null = null, why: string | null = null;
            const h = done(n, duel.host), g = done(n, duel.guest);
            if (host < 2 && guest < 2) {
                if (h && g) [w, why] = beats(h, g);
                else if (final && (h || g)) { w = h ? 'host' : 'guest'; why = 'forfeit'; onTime = true; }
            }
            if (w === 'host') host++;
            else if (w === 'guest') guest++;
            out.push({ winner: w, why });
        }
        return { rounds: out, host, guest, onTime };
    }

    /* the round a player may play next: 1 and 2 whenever they like (even before anyone
       accepts), 3 only once both have finished 1 and 2 and it's 1-1 */
    function nextRound(duel: Duel, rounds: Dive[], me: string) {
        const done = (n: number, p: string | null) => rounds.some((r) => r.n === n && r.player === p && r.finished);
        const them = me === duel.host ? duel.guest : duel.host;
        if (!done(1, me)) return 1;
        if (!done(2, me)) return 2;
        if (done(3, me) || !them || !done(1, them) || !done(2, them)) return null;
        const s = tally(duel, rounds, false);
        return s.host === 1 && s.guest === 1 ? 3 : null;
    }

    /* End the 1v1 if it's decided (someone has 2 wins) or its time is up. Only the call
       that ends it makes both players' Pearl claims and decides whether it joins Recent 1v1s. If a round
       finished while the result was being worked out, it's worked out again. */
    async function settle(duel: Duel, t: number, tries = 0): Promise<Duel> {
        if (duel.ended !== null) return duel;
        const final = t >= duel.expires + SETTLE_MS;
        let rounds: Dive[] = [];
        let how: string, winner: string | null = null, hw = 0, gw = 0, finished: number | null = null;
        if (!duel.guest) {
            if (!final) return duel;
            how = 'unjoined';
        } else {
            rounds = await roundsOf(duel.id);
            finished = rounds.filter((r) => r.finished).length;
            const s = tally(duel, rounds, final);
            hw = s.host;
            gw = s.guest;
            if (hw >= 2 || gw >= 2) {
                winner = hw >= 2 ? duel.host : duel.guest;
                how = s.onTime ? 'time' : 'played';
            } else if (final) how = 'expired';
            else return duel;
        }
        const ended = scalar(await rpc('wh_duel_end', {
            p_duel: duel.id, p_winner: winner, p_host_wins: hw, p_guest_wins: gw, p_how: how, p_now: iso(t), p_finished: finished
        }), 'wh_duel_end');
        const fresh = (await duelRow(duel.id)) ?? duel;
        // not ended, and nobody else ended it: a round finished meanwhile
        if (ended !== true && fresh.ended === null) return tries < 3 ? await settle(fresh, t, tries + 1) : fresh;
        if (ended === true && fresh.how === 'played') {
            // claimed now, so the daily cap counts every 1v1 a player finishes, opened or not
            await duelPearls(fresh, rounds, fresh.host);
            await duelPearls(fresh, rounds, fresh.guest as string);
            await duelListed(fresh, rounds, t);
        }
        return fresh;
    }

    async function claimRef(duel: string, player: string) {
        const h = await sha256('duel:' + duel + ':' + player);
        return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20, 32);
    }

    /* Pearls for a 1v1 played to the end: 50 to the winner, 10 to the loser, for the first 3
       a player finishes each UTC day. Nothing for a player with no right answer in it, or a
       round answered inhumanly fast. One claim per player, made once. */
    async function duelPearls(duel: Duel, rounds: Dive[], player: string) {
        if (duel.how !== 'played' || duel.ended === null) return { amount: 0, claim: null };
        const mine = rounds.filter((r) => r.player === player && r.finished);
        if (mine.some((r) => r.flagged === 'fast') || !mine.some((r) => r.answers.some((a: Any) => a && a.kind === 'answer'))) return { amount: 0, claim: null };
        const row = first(await rpc('wh_claim', {
            p_player: player, p_source: 'duel', p_ref: await claimRef(duel.id, player), p_day: dayOf(duel.ended),
            p_pearls: duel.winner === player ? DUEL_WIN : DUEL_LOSE, p_cap: DUELS_PAID
        }));
        if (!row) throw new Fail(500, 'something went wrong');
        const got = Number(row.pearls);
        return got > 0 ? { amount: got, claim: String(row.id) } : { amount: 0, claim: null, capped: true };
    }

    /* whether a 1v1 joins Recent 1v1s, decided once: played to the end with a right answer
       from each player (as for Pearls), no round answered inhumanly fast, and at most
       recentPerHour an hour */
    async function duelListed(duel: Duel, rounds: Dive[], t: number) {
        if (duel.how !== 'played' || !duel.winner || !duel.guest || rounds.some((r) => r.flagged === 'fast')) return;
        const answered = (p: string) => rounds.some((r) => r.player === p && r.finished && r.answers.some((a: Any) => a && a.kind === 'answer'));
        if (!answered(duel.host) || !answered(duel.guest)) return;
        if (scalar(await rpc('wh_duel_post', { p_duel: duel.id, p_now: iso(t), p_hour_cap: recentPerHour }), 'wh_duel_post') === true) recent = null;
    }

    /* Recent 1v1s for the home screen: the same for everyone, so a function keeps it for a
       minute (and drops it when it lists a 1v1 itself) */
    async function recentDuels(t: number) {
        if (recent && t >= recent.at && t - recent.at < recentMs) return recent.value;
        let l = scalar(await rpc('wh_duel_recent', { p_limit: RECENT }), 'wh_duel_recent');
        if (typeof l === 'string') l = JSON.parse(l);
        const value = (l ?? []).map((x: Any) => ({ winner: String(x.winner), loser: String(x.loser), score: [Number(x.won), Number(x.lost)], at: msOf(x.at) }));
        recent = { at: t, value };
        return value;
    }

    /* the other player's answers in a round you've both finished: the list's name for a
       right answer, never what they typed */
    function theirRows(r: Dive, byId: Map<string, Any>) {
        return r.answers.map((e: Any, i: number) => {
            const p = byId.get(r.prompts[i]);
            return { prompt: p ? p.text : '', kind: e.kind, tier: e.tier, points: e.points, name: e.name ?? null };
        });
    }

    /* A 1v1 as the caller may see it. A player sees their own rounds, and the other
       player's depth and answers only for rounds they've both finished. Anyone else
       sees who's playing and, once it's over, the score. */
    async function duelView(d: Duel, me: string | null, t: number) {
        const duel = await settle(d, t);
        const over = duel.ended !== null;
        const role: Side | null = me && me === duel.host ? 'host' : me && me === duel.guest ? 'guest' : null;
        const base = { duel: duel.id, mode: duel.mode, state: over ? 'over' : duel.guest ? 'on' : 'open', expiresAt: duel.expires, now: t };
        const sideOf = (id: string | null): Side | null => (id === null ? null : id === duel.host ? 'host' : 'guest');
        if (!role || !me) {
            return {
                ...base, role: null,
                host: await person(duel.host, null), guest: duel.guest ? await person(duel.guest, null) : null,
                canJoin: !over && !duel.guest && t < duel.expires,
                over: over ? { winner: sideOf(duel.winner), how: duel.how, score: [duel.hostWins, duel.guestWins] } : null
            };
        }
        const other = role === 'host' ? duel.guest : duel.host;
        const rounds = await roundsOf(duel.id);
        const s = tally(duel, rounds, duel.how === 'time' || duel.how === 'expired');
        const of = (n: number, p: string | null) => rounds.find((r) => r.n === n && r.player === p) ?? null;
        // one bundle for every round you've finished (the other player's rounds have the same prompts)
        const ids = [1, 2, 3].flatMap((n) => { const r = of(n, me); return r && r.finished ? r.prompts : []; });
        const byId = new Map<string, Any>((ids.length ? await bundle(null, ids) : []).map((p) => [p.id, p]));
        const list = [1, 2, 3].map((n) => {
            const a = of(n, me), b = of(n, other);
            const both = !!(a && a.finished && b && b.finished);
            const w = s.rounds[n - 1];
            return {
                n,
                you: { started: !!a, done: !!(a && a.finished), depth: a && a.finished ? a.depth : null, answers: a && a.finished ? answerRows(a, byId) : null },
                them: { done: !!(b && b.finished), depth: both ? (b as Dive).depth : null, answers: both ? theirRows(b as Dive, byId) : null },
                winner: w.winner === null ? null : w.winner === role ? 'you' : 'them',
                why: w.why
            };
        });
        const score = over ? [duel.hostWins, duel.guestWins] : [s.host, s.guest];
        if (role === 'guest') score.reverse();
        const going = over ? undefined : rounds.find((r) => r.player === me && !r.finished);
        // a listing the ending call couldn't decide (it stopped half way) is decided now
        if (over && duel.how === 'played' && !duel.decided) await duelListed(duel, rounds, t);
        return {
            ...base, role, you: await person(me, me), them: other ? await person(other, me) : null,
            score, rounds: list,
            next: over || t >= duel.expires ? null : nextRound(duel, rounds, me),
            playing: going ? going.n : null,
            over: over ? { winner: duel.winner === null ? null : duel.winner === me ? 'you' : 'them', how: duel.how } : null,
            pearls: over ? await duelPearls(duel, rounds, me) : null
        };
    }

    /* the name a new player gives to make or accept a 1v1 (the board's rules) */
    function nameFrom(raw: unknown) {
        if (raw === undefined || raw === null || (typeof raw === 'string' && !raw.trim())) throw new Fail(400, 'Pick a name first: the other player will see it.');
        const c = checkName(raw);
        if (c.error) throw new Fail(400, c.error);
        return c.name as string;
    }

    async function setName(kh: string, n: string) {
        const { error } = await db.rpc('wh_set_name', { p_key_hash: kh, p_name: n });
        if (error) {
            if (error.code === '23505') throw new Fail(409, 'That name is taken.');
            console.error('wh_set_name', error.message);
            throw new Fail(500, 'something went wrong');
        }
    }

    async function duelNew(b: Any, req: Request) {
        const kh = await keyHash(b.key);
        const t = now(), day = dayOf(t);
        // the day's Daily prompts are picked first, so they're left out even in its first seconds
        // (if the Daily can't be made, there's nothing to leave out: carry on)
        await theDay(day).catch(() => null);
        const known = await findPlayer(kh);
        const wanted = known && known.name ? null : nameFrom(b.name);
        const p = known ?? first(await rpc('wh_player', { p_key_hash: kh }));
        if (!p) throw new Fail(500, 'something went wrong');
        if (wanted) await setName(kh, wanted);
        const net = await netOf(req, day);
        const { data, error } = await db.rpc('wh_duel_new', {
            p_host: p.id, p_day: day, p_net: net, p_net_cap: duelLimit, p_open_cap: DUEL_OPEN, p_now: iso(t), p_ends: iso(t + DUEL_MS)
        });
        if (error) {
            if (/network limit/.test(error.message)) throw new Fail(429, 'Too many 1v1 challenges from this network today. Please try again tomorrow.');
            if (/too many open/.test(error.message)) throw new Fail(409, 'You have ' + DUEL_OPEN + ' challenges nobody has accepted yet. Send those links first, or wait for one to run out.');
            if (/fewer than 21/.test(error.message)) throw new Fail(503, '1v1s aren’t ready yet. Try again later.');
            console.error('wh_duel_new', error.message);
            throw new Fail(500, 'something went wrong');
        }
        const row = first(data);
        if (!row) throw new Fail(500, 'something went wrong');
        return await duelView(duelShape(row), String(p.id), t);
    }

    async function duelGet(b: Any) {
        const t = now();
        const d = await needDuel(b);
        const me = b.key !== undefined && b.key !== null ? await findPlayer(await keyHash(b.key)) : null;
        return await duelView(d, me ? me.id : null, t);
    }

    async function duelJoin(b: Any) {
        const kh = await keyHash(b.key);
        const t = now();
        let duel = await needDuel(b);
        const known = await findPlayer(kh);
        if (known && known.id === duel.guest) return await duelView(duel, known.id, t);
        if (known && known.id === duel.host) throw new Fail(409, 'That’s your own challenge. Send the link to a friend!');
        duel = await settle(duel, t);
        if (duel.ended !== null) throw new Fail(409, 'This 1v1 is over.');
        if (duel.guest) throw new Fail(409, 'Someone already accepted this challenge.');
        if (t >= duel.expires) throw new Fail(409, 'This challenge has run out of time.');
        const wanted = known && known.name ? null : nameFrom(b.name);
        const p = known ?? first(await rpc('wh_player', { p_key_hash: kh }));
        if (!p) throw new Fail(500, 'something went wrong');
        if (wanted) await setName(kh, wanted);
        const row = first(await rpc('wh_duel_join', { p_duel: duel.id, p_guest: p.id, p_now: iso(t) }));
        if (!row) {
            // someone else got there first (or this player, in another tab)
            const after = await duelRow(duel.id);
            if (after && after.guest === String(p.id)) return await duelView(after, String(p.id), t);
            throw new Fail(409, 'Someone already accepted this challenge.');
        }
        return await duelView(duelShape(row), String(p.id), t);
    }

    async function duelPlay(b: Any) {
        const t = now();
        let duel = await needDuel(b);
        const p = await findPlayer(await keyHash(b.key));
        if (!p || (p.id !== duel.host && p.id !== duel.guest)) throw new Fail(403, 'You’re not in this 1v1.');
        duel = await settle(duel, t);
        if (duel.ended !== null) throw new Fail(409, 'This 1v1 is over.');
        const rounds = await roundsOf(duel.id);
        // a round you started carries on (a prompt whose clock ran out counts as no answer)
        let r = rounds.find((x) => x.player === p.id && !x.finished) ?? null;
        if (!r) {
            if (t >= duel.expires) throw new Fail(409, 'This 1v1 has run out of time.');
            const n = nextRound(duel, rounds, p.id);
            if (!n) throw new Fail(409, 'Your next round isn’t open yet.');
            const row = first(await rpc('wh_round_open', { p_duel: duel.id, p_player: p.id, p_round: n, p_day: dayOf(t), p_now: iso(t) }));
            if (!row) throw new Fail(500, 'something went wrong');
            r = shape(row);
        }
        if (r.finished) return doneOf(r, t);
        if (r.answers[r.step]) return await advance(r, t);
        return await view(r, t);
    }

    /* a round takes answers until its 1v1 ends, and up to 5 minutes past the 48 hours */
    async function stillOn(r: Dive) {
        const d = await duelRow(r.duel as string);
        if (!d || d.ended !== null) throw new Fail(409, 'This 1v1 is over.');
        if (now() >= d.expires + SETTLE_MS) throw new Fail(409, 'This 1v1 has run out of time.');
    }

    async function duelAnswer(b: Any) {
        const { p, row } = await playerAnd(b, 'wh_duel_rounds', 'round', 'round');
        const read = readOnce(row, () => ownRound(b, p.id));
        return await answerFresh(async () => {
            const r = await read();
            await stillOn(r);
            return r;
        }, b);
    }

    async function duelNext(b: Any) {
        const { row: r } = await playerAnd(b, 'wh_duel_rounds', 'round', 'round');
        if (!r.finished) await stillOn(r);
        return await nextIn(r, b);
    }

    /* your 1v1s for the home screen, from wh_duel_list */
    function duelItem(x: Any, t: number) {
        const expires = msOf(x.expires_at), over = x.ended_at !== null && x.ended_at !== undefined;
        const them = x.them === null || x.them === undefined ? null : String(x.them);
        const state = over ? 'over' : t >= expires ? 'late' : them === null ? 'open' : 'on';
        const mine = Number(x.mine) || 0, theirs = Number(x.theirs) || 0;
        return {
            duel: String(x.id), them, host: !!x.host, state, expiresAt: expires,
            turn: (state === 'open' || state === 'on') && (mine < 2 || (mine === 2 && theirs >= 2 && them !== null)),
            won: over ? (x.won ?? null) : null, how: x.how ?? null,
            score: over ? [Number(x.mine_wins), Number(x.their_wins)] : null
        };
    }

    /* ---------- the admin page (whallion-admin.html) ----------
       admin_login { password }: a pass for 2 hours. Every other admin_* action
       needs { pass } and checks it before anything else:
         admin_list    { status: 'new' | 'done', search?, offset? }: logged answers to review,
                       or the latest decisions
         admin_approve { id, name, aliases?, tier, hidden? }: adds the answer (and re-scores
                       today's Daily dives that tried it, never lowering one)
         admin_reject  { id }      admin_unreject { id }: undoes a reject
         admin_players { search? }: today's board with hidden names, or a name search
         admin_hide    { player, hidden }      admin_pool: the unused Daily prompts */

    /* the admin page is off until the secret is set, at least 16 characters long (and the
       server key is there) */
    function adminSecret(): { pw: string; key: string } {
        const pw = adminPassword(), key = adminPepper();
        if (typeof pw !== 'string' || pw.length < ADMIN_MIN || typeof key !== 'string' || key.length < ADMIN_MIN) {
            throw new Fail(503, 'The admin page isn’t set up.');
        }
        return { pw, key };
    }

    async function requireAdmin(b: Any) {
        const { pw, key } = adminSecret();
        const t = now();
        const m = typeof b.pass === 'string' ? /^(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(b.pass) : null;
        let good = false;
        if (m) {
            const exp = Number(m[1]);
            good = same(enc.encode(await passSig(pw, key, m[1])), enc.encode(m[2])) && exp > t && exp <= t + PASS_MS + 60000;
        }
        if (!good) throw new Fail(401, 'Please sign in again.');
    }

    /* sign-in tries are counted before the password is checked (5 an hour from a
       network, 30 an hour in all); a right password gives its try back */
    async function adminLogin(b: Any, req: Request) {
        const { pw, key } = adminSecret();
        const t = now();
        const net = (await netOf(req, dayOf(t))) ?? 'unknown';
        const allowed = scalar(await rpc('wh_admin_attempt', { p_net: net, p_hour: iso(t), p_per_net: adminPerNet, p_total: adminTotal }), 'wh_admin_attempt');
        if (allowed !== true) throw new Fail(429, 'Too many tries. Wait for the next hour.');
        const given = typeof b.password === 'string' ? b.password : '';
        if (!same(await digest(given), await digest(pw))) throw new Fail(401, 'Wrong password.');
        await rpc('wh_admin_refund', { p_net: net, p_hour: iso(t) });
        const exp = t + PASS_MS;
        return { pass: exp + '.' + await passSig(pw, key, String(exp)), expires: exp };
    }

    /* a search: text, at most 80 characters */
    function cleanSearch(v: unknown) {
        if (v === undefined || v === null) return '';
        if (typeof v !== 'string' || v.length > MAX_SAID) throw new Fail(400, 'bad search');
        return cleanSaid(v).trim();
    }

    /* a name or spelling for an answer: whole characters, single spaces, 1 to 80 characters, a letter or digit */
    function cleanAnswerName(v: unknown, what: string) {
        if (typeof v !== 'string' || v.length > MAX_SAID * 2) throw new Fail(400, what + ' is too long (80 characters at most).');
        const s = v.toWellFormed().replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim();
        if (Array.from(s).length > MAX_SAID) throw new Fail(400, what + ' is too long (80 characters at most).');
        if (!M.key(s)) throw new Fail(400, what + ' needs a letter or a digit.');
        return s;
    }

    async function unlistedRow(id: unknown) {
        if (!Number.isInteger(id) || (id as number) < 1) throw new Fail(400, 'bad id');
        const { data, error } = await db.from('wh_unlisted').select('id, prompt_id, key, example, status').eq('id', id).maybeSingle();
        if (error) throw new Fail(500, 'something went wrong');
        if (!data) throw new Fail(404, 'No such answer. Reload the list.');
        return { id: Number(data.id), prompt: String(data.prompt_id), key: String(data.key), example: String(data.example), status: String(data.status) };
    }

    const asJson = (v: Any) => (typeof v === 'string' ? JSON.parse(v) : v);

    async function adminList(b: Any) {
        await requireAdmin(b);
        const status = b.status ?? 'new';
        if (status !== 'new' && status !== 'done') throw new Fail(400, 'unknown list');
        const search = cleanSearch(b.search);
        const offset = b.offset ?? 0;
        if (!Number.isInteger(offset) || offset < 0 || offset > 1000000) throw new Fail(400, 'bad page');
        const v = asJson(scalar(await rpc('wh_admin_list', { p_status: status, p_search: search, p_day: dayOf(now()), p_limit: ADMIN_PAGE, p_offset: offset }), 'wh_admin_list')) ?? {};
        const rows = (asJson(v.rows) ?? []).map((x: Any) => ({
            id: Number(x.id), prompt: String(x.prompt), text: String(x.text), pack: String(x.pack),
            letter: x.letter ? String(x.letter).toUpperCase() : null, names: !!x.names, retired: !!x.retired, today: !!x.today,
            key: String(x.key), example: String(x.example), count: Number(x.count) || 0, players: Number(x.players) || 0,
            firstSeen: msOf(x.first_seen), lastSeen: msOf(x.last_seen), status: String(x.status),
            decidedAt: x.decided_at ? msOf(x.decided_at) : null,
            answer: x.answer ? { name: String(x.answer.name), tier: Number(x.answer.tier) } : null
        }));
        return { rows, total: Number(v.total) || 0, page: ADMIN_PAGE, now: now() };
    }

    async function adminApprove(b: Any) {
        await requireAdmin(b);
        if (!Number.isInteger(b.id) || b.id < 1) throw new Fail(400, 'bad id');
        if (!Number.isInteger(b.tier) || b.tier < 1 || b.tier > 6) throw new Fail(400, 'The rarity must be Minnow (1) to Whallion (6).');
        const name = cleanAnswerName(b.name, 'The name');
        const rawAliases = b.aliases ?? [];
        if (!Array.isArray(rawAliases) || rawAliases.length > ALIASES) throw new Fail(400, 'Other spellings: a list of at most ' + ALIASES + '.');
        const aliases: string[] = [];
        for (const x of rawAliases) {
            const s = cleanAnswerName(x, 'Another spelling');
            if (s !== name && !aliases.includes(s)) aliases.push(s);
        }
        if (b.hidden !== undefined && b.hidden !== null && typeof b.hidden !== 'boolean') throw new Fail(400, 'bad hidden');
        const hidden = b.hidden === true;

        const row = await unlistedRow(b.id);
        if (row.status !== 'new') throw new Fail(409, 'This answer was already decided.');
        const [prompt] = await bundle(null, [row.prompt]);
        if (!prompt) throw new Fail(404, 'No such prompt.');
        const all = [name, ...aliases];
        const keys = [...new Set(all.map((x) => M.key(x) as string))];

        // a "starting with" prompt: the bank tool's rule (every spelling starts with the
        // letter; a person needs one of their names to, by first or last name)
        if (prompt.letter) {
            const l = String(prompt.letter).toLowerCase();
            const starts = (x: string) => (prompt.names ? M.nameInitials(x) : M.initials(x)).includes(l);
            if (prompt.names ? !all.some(starts) : !all.every(starts)) {
                throw new Fail(400, prompt.names ? 'On this prompt a first or last name must start with ' + l.toUpperCase() + '.'
                    : 'On this prompt every spelling must start with ' + l.toUpperCase() + '.');
            }
        }
        // a "which one?" or "doesn't count" word stays what it is (change those in the bank files)
        const marks = M.index({ answers: [], which: prompt.which ?? [], not: prompt.not ?? [] }).keys;
        for (const k of keys) {
            const hit = marks.get(k);
            if (hit) throw new Fail(409, hit.kind === 'which' ? 'That’s a “which one?” word on this prompt.' : 'That’s a “doesn’t count here” word on this prompt.');
        }
        // what the player typed has to be taken as this answer
        const alone = M.index({ answers: [{ id: -1, name, aliases }], letter: prompt.letter, names: prompt.names });
        if (M.match(alone, row.example).kind !== 'answer') {
            throw new Fail(400, 'What they typed wouldn’t match that name. Add it as another spelling.');
        }
        // the other logged answers waiting on this prompt that the matcher now takes as this one (typos)
        const waiting = await db.from('wh_unlisted').select('key, example').eq('prompt_id', row.prompt).eq('status', 'new').limit(5000);
        if (waiting.error) throw new Fail(500, 'something went wrong');
        const ix = M.index({ ...prompt, answers: prompt.answers.concat([{ id: -1, name, aliases }]) });
        const match = [row.key];
        for (const w of waiting.data ?? []) {
            const m = M.match(ix, String(w.example));
            if (m.kind === 'answer' && m.id === -1 && !match.includes(String(w.key))) match.push(String(w.key));
        }

        const { data, error } = await db.rpc('wh_approve', {
            p_prompt: row.prompt, p_name: name, p_aliases: aliases, p_keys: keys, p_tier: b.tier,
            p_hidden: hidden, p_match: match, p_day: dayOf(now())
        });
        if (error) {
            const msg = String(error.message);
            if (/is a bank answer/.test(msg)) throw new Fail(409, 'That’s already a bank answer of this prompt. Change it in the bank files.');
            if (/is already an answer/.test(msg)) throw new Fail(409, 'That’s already an answer of this prompt.');
            if (/another answer/.test(msg)) throw new Fail(409, 'One of those spellings already belongs to another answer.');
            if (/no such prompt/.test(msg)) throw new Fail(404, 'No such prompt.');
            console.error('wh_approve', msg);
            throw new Fail(500, 'something went wrong');
        }
        const n = scalar(data, 'wh_approve');
        return { rescored: Number(Array.isArray(n) ? n[0] : n) || 0, answer: { name, tier: b.tier } };
    }

    async function adminReject(b: Any) {
        await requireAdmin(b);
        const row = await unlistedRow(b.id);
        if (row.status !== 'new') throw new Fail(409, 'This answer was already decided.');
        await rpc('wh_reject', { p_prompt: row.prompt, p_key: row.key });
        return { rejected: true };
    }

    async function adminUnreject(b: Any) {
        await requireAdmin(b);
        const row = await unlistedRow(b.id);
        const v = scalar(await rpc('wh_unreject', { p_prompt: row.prompt, p_key: row.key }), 'wh_unreject');
        return { undone: v === true };
    }

    async function adminPlayers(b: Any) {
        await requireAdmin(b);
        const search = cleanSearch(b.search);
        const rows = asJson(scalar(await rpc('wh_admin_players', { p_day: dayOf(now()), p_search: search, p_limit: ADMIN_PAGE }), 'wh_admin_players')) ?? [];
        return {
            rows: rows.map((x: Any) => ({
                player: String(x.player), name: String(x.name), hidden: !!x.hidden,
                depth: x.depth === null || x.depth === undefined ? null : Number(x.depth), flagged: x.flagged ?? null
            }))
        };
    }

    async function adminHide(b: Any) {
        await requireAdmin(b);
        if (typeof b.player !== 'string' || !UUID.test(b.player)) throw new Fail(400, 'bad player');
        if (typeof b.hidden !== 'boolean') throw new Fail(400, 'bad hidden');
        const v = asJson(scalar(await rpc('wh_hide', { p_player: b.player, p_hidden: b.hidden }), 'wh_hide'));
        const x = Array.isArray(v) ? v[0] : v;
        if (!x) throw new Fail(404, 'No such player.');
        return { player: String(x.player), name: x.name === null || x.name === undefined ? null : String(x.name), hidden: !!x.hidden };
    }

    async function adminPool(b: Any) {
        await requireAdmin(b);
        const v = asJson(scalar(await rpc('wh_pool_left', {}), 'wh_pool_left')) ?? {};
        const th = v.themes ?? {};
        return {
            general: Number(v.general) || 0, ocean: Number(v.ocean) || 0, days: Number(v.days) || 0,
            themes: { crypto: Number(th.crypto) || 0, ssow: Number(th.ssow) || 0, philippines: Number(th.philippines) || 0 }
        };
    }

    const ACTIONS: Record<string, (b: Any, req: Request) => Promise<unknown>> = {
        today, start, answer, next, result, name, board,
        run, run_answer: runAnswer, run_next: runNext, run_result: runResult,
        duel_new: duelNew, duel: duelGet, duel_join: duelJoin, duel_play: duelPlay, duel_answer: duelAnswer, duel_next: duelNext,
        admin_login: adminLogin, admin_list: adminList, admin_approve: adminApprove, admin_reject: adminReject,
        admin_unreject: adminUnreject, admin_players: adminPlayers, admin_hide: adminHide, admin_pool: adminPool
    };

    /* the request body, or null when it's over 8 KB (stops reading as soon as it is) */
    async function readBody(req: Request): Promise<string | null> {
        const said = Number(req.headers.get('content-length'));
        if (Number.isFinite(said) && said > MAX_BODY) return null;
        if (!req.body) return '';
        const reader = req.body.getReader();
        const parts: Uint8Array[] = [];
        let n = 0;
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            n += value.byteLength;
            if (n > MAX_BODY) { await reader.cancel().catch(() => {}); return null; }
            parts.push(value);
        }
        const all = new Uint8Array(n);
        let o = 0;
        for (const p of parts) { all.set(p, o); o += p.byteLength; }
        return new TextDecoder().decode(all);
    }

    return async function handle(req: Request): Promise<Response> {
        if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
        if (req.method !== 'POST') return reply(405, { error: 'POST only' });
        let body: Any;
        try {
            const text = await readBody(req);
            if (text === null) return reply(413, { error: 'too big' });
            body = JSON.parse(text);
        } catch {
            return reply(400, { error: 'bad request' });
        }
        const fn = body && typeof body === 'object' && Object.hasOwn(ACTIONS, body.action) ? ACTIONS[body.action] : null;
        if (!fn) return reply(400, { error: 'unknown action' });
        try {
            return reply(200, await fn(body, req));
        } catch (e) {
            if (e instanceof Fail) return reply(e.status, { error: e.message, ...(e.extra ?? {}) });
            console.error(e);
            return reply(500, { error: 'something went wrong' });
        }
    };
}

/* OpenSea's API, with the key from the project's secrets (the same one
   the poker and whale-2048 functions use). The key never leaves the server. */
async function openseaGet(path: string): Promise<Any> {
    const key = Deno.env.get('OPENSEA_API_KEY');
    if (!key) throw new Error('no OpenSea key configured');
    const res = await fetch('https://api.opensea.io' + path, {
        headers: { 'x-api-key': key, accept: 'application/json' },
        signal: AbortSignal.timeout(10000)
    });
    if (res.status === 404) return { nft: null };
    if (!res.ok) throw new Error('OpenSea ' + res.status);
    return await res.json();
}
