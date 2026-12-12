// ============================================================
// whallion handler — the server half of Whallion's Daily Dive.
//
// One endpoint, POST { action, key, ... } (key: the browser's key):
//   today   today's dive number, when it resets, your finished dive
//   start   starts (or resumes) your Daily Dive: the prompt and its deadline
//   answer  { dive, step, text }: the outcome; a near miss keeps the prompt open
//   next    { dive, step }: the next prompt and its clock, or done
//   result  { dive }: your finished dive, with a rarer answer per prompt
//   name    { name, avatar? }: your board name (once you've finished a dive or
//           run) and, optionally, your whale: { kind: 'og', id } or { kind: 'alt', v }
//   board   { day? }: that day's top 20 and your place, with each picture
//
// Unlimited Dive (version 2): as many runs of 7 as you like, from a pack
// (mixed, general, ocean, crypto, ssow), never a prompt on or before its
// Daily day, no repeats until most of the pack is seen:
//   run         { pack }: starts (or resumes) your run: the prompt and its deadline
//   run_answer  { run, step, text }   run_next { run, step }   run_result { run }
//
// Pearls: a finished Daily pays 15 + 1 per 10 m, a finished run 5 + 1 per
// 25 m (the first 3 runs each UTC day). The result carries a claim id; the
// page adds the Pearls once (pearls.js). An inhumanly fast dive pays nothing.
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

export function createHandler(db: Any, deps: { now?: () => number; netLimit?: number; runLimit?: number; opensea?: (path: string) => Promise<Any> } = {}) {
    const now = deps.now ?? (() => Date.now());
    const netLimit = deps.netLimit ?? NET_LIMIT;
    const runLimit = deps.runLimit ?? RUN_LIMIT;
    const opensea = deps.opensea ?? openseaGet;
    let size: { day: string; at: number; value: Any } | null = null;

    const CORS = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS'
    };

    class Fail extends Error {
        status: number;
        constructor(status: number, message: string) {
            super(message);
            this.status = status;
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

    /* what someone typed, safe to store: whole characters, no control
       characters (Postgres refuses NUL), at most 80 */
    function cleanSaid(raw: unknown) {
        const s = (typeof raw === 'string' ? raw : '').toWellFormed().replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ');
        return Array.from(s).slice(0, MAX_SAID).join('');
    }

    /* the first address in x-forwarded-for is the player's, as the
       edge saw it; only ever used hashed, and only to flag */
    function clientIp(req: Request) {
        const xff = req.headers.get('x-forwarded-for');
        const ip = (xff ? xff.split(',')[0] : req.headers.get('x-real-ip') ?? '').trim();
        return ip || null;
    }

    /* ---------- days, players, dives ---------- */

    async function theDay(day: string) {
        const row = first(await rpc('wh_new_day', { p_day: day }));
        if (!row) throw new Fail(503, 'no Daily Dive today');
        return { day: dayStr(row.day), number: Number(row.number) };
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

    /* a Daily dive (wh_dives) or an Unlimited run (wh_runs, which has a pack) */
    function shape(row: Any) {
        const answers = typeof row.answers === 'string' ? JSON.parse(row.answers) : (row.answers ?? []);
        const isRun = row.pack !== undefined && row.pack !== null;
        return {
            isRun, pack: isRun ? String(row.pack) : null,
            id: String(row.id), player: String(row.player_id), day: dayStr(row.day), prompts: row.prompts as string[],
            step: Number(row.step), issued: msOf(row.issued_at), touched: msOf(row.touched_at), tried: row.tried ?? null,
            answers: answers as Any[], depth: Number(row.depth), rarest: row.rarest === null || row.rarest === undefined ? null : Number(row.rarest),
            total: Number(row.total_ms), finished: row.finished_at !== null && row.finished_at !== undefined,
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

    async function own(b: Any, player: string) {
        if (typeof b.dive !== 'string' || !UUID.test(b.dive)) throw new Fail(404, 'no such dive');
        const { data, error } = await db.from('wh_dives').select('*').eq('id', b.dive).eq('player_id', player).maybeSingle();
        if (error) throw new Fail(500, 'something went wrong');
        if (!data) throw new Fail(404, 'no such dive');
        return shape(data);
    }

    async function ownRun(b: Any, player: string) {
        if (typeof b.run !== 'string' || !UUID.test(b.run)) throw new Fail(404, 'no such run');
        const { data, error } = await db.from('wh_runs').select('*').eq('id', b.run).eq('player_id', player).maybeSingle();
        if (error) throw new Fail(500, 'something went wrong');
        if (!data) throw new Fail(404, 'no such run');
        return shape(data);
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
       table, a run's from the real counts so far */
    async function bundle(dive: Dive, ids: string[]): Promise<Any[]> {
        let list = dive.isRun
            ? scalar(await rpc('wh_run_bundle', { p_ids: ids }), 'wh_run_bundle')
            : scalar(await rpc('wh_bundle', { p_ids: ids, p_day: dive.day }), 'wh_bundle');
        if (typeof list === 'string') list = JSON.parse(list);
        return (list ?? []).map((p: Any) => ({
            ...p,
            answers: (p.answers ?? []).map((a: Any) => ({ ...a, id: Number(a.id), tier: Number(a.tier), s: Number(a.s) }))
        }));
    }

    async function promptText(id: string) {
        const { data, error } = await db.from('wh_prompts').select('text').eq('id', id).maybeSingle();
        if (error || !data) throw new Fail(500, 'something went wrong');
        return String(data.text);
    }

    async function view(dive: Dive, t: number) {
        const out: Any = dive.isRun ? { run: dive.id, pack: dive.pack } : { dive: dive.id };
        return Object.assign(out, {
            step: dive.step, total: PROMPTS, prompt: { text: await promptText(dive.prompts[dive.step]) },
            endsAt: dive.issued + TIME, depth: dive.depth, now: t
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
            : scalar(await rpc('wh_save_dive', { ...common, p_count: c.count ?? null, ...log }), 'wh_save_dive');
        if (v === null || v === undefined) throw new Fail(409, 'Your dive changed in another tab. Try again.');
        Object.assign(dive, next, { version: Number(v), touched: t });
        if (c.flag && !dive.flagged) dive.flagged = c.flag;
    }

    /* the prompt is over (time ran out or they moved on): record a miss
       if it has no answer, then issue the next prompt, or finish */
    async function advance(dive: Dive, t: number) {
        let c: Any = {};
        if (!dive.answers[dive.step]) {
            const kind = t - dive.issued > TIME ? 'late' : 'blank';
            c = record(dive, { said: '', key: '', kind, answer_id: null, name: null, tier: null, points: 0, share: null }, t);
        }
        if (c.finished || dive.step >= PROMPTS - 1) {
            /* the Pearls claim is made as it finishes, so the daily cap counts every finished run */
            if (c.finished) { await save(dive, c, t); await pearlsFor(dive); }
            return { done: true, now: t };
        }
        await save(dive, { ...c, step: dive.step + 1, issued: t, tried: null }, t);
        return await view(dive, t);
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

    /* each prompt's outcome, with one rarer answer (a run's examples are seeded by the run) */
    async function answersOf(dive: Dive) {
        const prompts = await bundle(dive, dive.prompts);
        const byId = new Map(prompts.map((p) => [p.id, p]));
        const seed = dive.isRun ? dive.id : dive.day;
        return dive.answers.map((e: Any, i: number) => {
            const p = byId.get(dive.prompts[i]);
            return {
                prompt: p ? p.text : '', said: e.said, kind: e.kind, tier: e.tier, points: e.points,
                name: e.name ?? null, ms: e.ms, rarer: p ? rarer(seed, p, e.tier || 0) : null
            };
        });
    }

    /* Pearls for a finished dive or run: one claim each, made once. A fast one, a run left
       for another pack, or one without a single right answer pays nothing; after 3 paying
       runs in a UTC day a run pays 0. */
    async function pearlsFor(dive: Dive) {
        if (!dive.finished || dive.flagged === 'fast' || dive.flagged === 'left') return null;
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
        const place = scalar(await rpc('wh_place', { p_day: dive.day, p_player: dive.player }), 'wh_place');
        return {
            number: number ?? await numberOf(dive.day), day: dive.day, depth: dive.depth,
            place: place === null || place === undefined || (Array.isArray(place) && !place.length) ? null : Number(place),
            answers: await answersOf(dive),
            pearls: await pearlsFor(dive)
        };
    }

    async function runResultOf(run: Dive) {
        return { run: run.id, pack: run.pack, depth: run.depth, left: run.flagged === 'left', answers: await answersOf(run), pearls: await pearlsFor(run) };
    }

    /* what Unlimited can play today, in all and per pack (worked out every 10 minutes) */
    async function poolSize(day: string, t: number) {
        if (size && size.day === day && t - size.at < SIZE_MS) return size.value;
        let v = scalar(await rpc('wh_pool_size', { p_day: day }), 'wh_pool_size');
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
        const d = await theDay(day);
        const p = await findPlayer(kh);
        let played = null, active = null;
        const unlimited: Any = { answered: 0, paid: 0, perDay: RUNS_PAID, active: null };
        if (p) {
            const mine = await diveOn(p.id, day);
            if (mine && mine.finished) played = await resultOf(mine, d.number);
            const live = await current(p.id, t);
            if (live && !live.finished) active = live.day === day ? d.number : await numberOf(live.day);
            unlimited.answered = p.answered;
            const { data, error } = await db.from('wh_claims').select('pearls').eq('player_id', p.id).eq('day', day).eq('source', 'unlimited');
            if (error) throw new Fail(500, 'something went wrong');
            unlimited.paid = (data ?? []).filter((c: Any) => Number(c.pearls) > 0).length;
            const run = await openRun(p.id);
            if (run) unlimited.active = { run: run.id, pack: run.pack };
        }
        return {
            number: d.number, day, resetsAt: Date.parse(day) + DAY, now: t, played, active, name: p ? p.name : null,
            size: await poolSize(day, t), unlimited
        };
    }

    async function start(b: Any, req: Request) {
        const kh = await keyHash(b.key);
        const t = now(), day = dayOf(t);
        await theDay(day);
        const known = await findPlayer(kh);
        let dive = known ? await current(known.id, t) : null;
        if (!dive) {
            const ip = clientIp(req);
            const salt = ip ? scalar(await rpc('wh_salt_for', { p_day: day }), 'wh_salt_for') : null;
            const net = ip && salt ? await sha256(salt + '|' + ip) : null;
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
        const p = await needPlayer(b);
        return await answerIn(await own(b, p.id), b);
    }

    /* an answer to a Daily dive or a run */
    async function answerIn(dive: Dive, b: Any) {
        const t = now();
        const said = cleanSaid(b.text);
        const k = M.key(said);
        const step = Number.isInteger(b.step) ? b.step : dive.step;
        const done = dive.answers[step];
        if (done) {
            // the same answer again (a retry after a lost reply) gets the same outcome
            if (done.key === k) return outcome(done, dive, t);
            throw new Fail(409, 'This prompt is already answered.');
        }
        if (dive.finished || step !== dive.step) throw new Fail(409, 'This prompt is over.');

        const [prompt] = await bundle(dive, [dive.prompts[step]]);
        if (!prompt) throw new Fail(500, 'something went wrong');
        let entry: Any;
        if (t - dive.issued > TIME + GRACE) {
            entry = { said, key: k, kind: 'late', answer_id: null, name: null, tier: null, points: 0, share: null };
        } else {
            const m = M.match(M.index(prompt), said);
            const a = m.kind === 'answer' ? prompt.answers.find((x: Any) => x.id === m.id) : null;
            if (!a) return await tryAgain(dive, prompt, m.kind === 'answer' ? 'unlisted' : m.kind, said, k, t);
            entry = { said, key: k, kind: 'answer', answer_id: a.id, name: a.name, tier: a.tier, points: points(a.tier), share: a.s };
        }
        // rarity counts are added by the database when a Daily dive finishes unflagged (wh_count_finished);
        // a run's right answers only add to the player's Unlimited count
        const c: Any = record(dive, entry, t);
        if (dive.isRun && entry.kind === 'answer') c.answered = true;
        await save(dive, c, t);
        if (c.finished) await pearlsFor(dive);
        return outcome(entry, dive, t);
    }

    /* not a right answer: the prompt stays open until a right answer or the clock.
       `tried` holds the last such key: a near miss sent twice is taken as unlisted,
       and an unlisted key ('=' + key) is logged once, however often it's sent.
       On a letter prompt a wrong first letter ('letter') is never logged. */
    async function tryAgain(dive: Dive, prompt: Any, kind: string, said: string, k: string, t: number) {
        const seen = dive.tried;
        if (kind === 'spell' && (seen === k || seen === '=' + k)) kind = 'unlisted';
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
        const p = await needPlayer(b);
        return await nextIn(await own(b, p.id), b);
    }

    async function nextIn(dive: Dive, b: Any) {
        const t = now();
        if (dive.finished) return { done: true, now: t };
        // a repeat (or a stale tab) gets the prompt that's on now
        if (Number.isInteger(b.step) && b.step !== dive.step) return await view(dive, t);
        return await advance(dive, t);
    }

    async function result(b: Any) {
        const p = await needPlayer(b);
        const dive = await own(b, p.id);
        if (!dive.finished) throw new Fail(409, 'This dive isn’t finished yet.');
        return await resultOf(dive);
    }

    /* ---------- Unlimited Dive ---------- */

    async function run(b: Any, req: Request) {
        if (typeof b.pack !== 'string' || !PACKS.includes(b.pack)) throw new Fail(400, 'unknown pack');
        const kh = await keyHash(b.key);
        const t = now(), day = dayOf(t);
        const p = (await findPlayer(kh)) ?? first(await rpc('wh_player', { p_key_hash: kh }));
        if (!p) throw new Fail(500, 'something went wrong');
        /* a run left untouched for 10 minutes isn't resumed: it ends as left */
        const stale = await openRun(p.id);
        if (stale && t - stale.touched > RESUME_MS) await save(stale, { finished: true, flag: 'left' }, t);
        const ip = clientIp(req);
        const salt = ip ? scalar(await rpc('wh_salt_for', { p_day: day }), 'wh_salt_for') : null;
        const net = ip && salt ? await sha256(salt + '|' + ip) : null;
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
        const p = await needPlayer(b);
        return await answerIn(await ownRun(b, p.id), b);
    }

    async function runNext(b: Any) {
        const p = await needPlayer(b);
        return await nextIn(await ownRun(b, p.id), b);
    }

    async function runResult(b: Any) {
        const p = await needPlayer(b);
        const r = await ownRun(b, p.id);
        if (!r.finished) throw new Fail(409, 'This dive isn’t finished yet.');
        return await runResultOf(r);
    }

    async function name(b: Any) {
        const kh = await keyHash(b.key);
        const p = await findPlayer(kh);
        if (!p || !(await hasFinished(p.id))) throw new Fail(409, 'Finish a dive first, then pick a name.');
        const avatar = b.avatar !== undefined && b.avatar !== null ? cleanAvatar(b.avatar) : null;
        const c = checkName(b.name);
        if (c.error) throw new Fail(400, c.error);
        const { error } = await db.rpc('wh_set_name', { p_key_hash: kh, p_name: c.name });
        if (error) {
            if (error.code === '23505') throw new Fail(409, 'That name is taken.');
            console.error('wh_set_name', error.message);
            throw new Fail(500, 'something went wrong');
        }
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
            if (typeof b.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.day) || isNaN(Date.parse(b.day)) || b.day > today) throw new Fail(400, 'bad day');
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

    const ACTIONS: Record<string, (b: Any, req: Request) => Promise<unknown>> = {
        today, start, answer, next, result, name, board,
        run, run_answer: runAnswer, run_next: runNext, run_result: runResult
    };

    return async function handle(req: Request): Promise<Response> {
        if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
        if (req.method !== 'POST') return reply(405, { error: 'POST only' });
        let body: Any;
        try {
            body = await req.json();
        } catch {
            return reply(400, { error: 'bad request' });
        }
        const fn = body && typeof body === 'object' && Object.hasOwn(ACTIONS, body.action) ? ACTIONS[body.action] : null;
        if (!fn) return reply(400, { error: 'unknown action' });
        try {
            return reply(200, await fn(body, req));
        } catch (e) {
            if (e instanceof Fail) return reply(e.status, { error: e.message });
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
