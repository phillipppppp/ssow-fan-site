// ============================================================
// whallion handler — the server half of Whallion's Daily Dive.
//
// One endpoint, POST { action, key, ... } (key: the browser's key):
//   today   today's dive number, when it resets, your finished dive
//   start   starts (or resumes) your Daily Dive: the prompt and its deadline
//   answer  { dive, step, text }: the outcome; a near miss keeps the prompt open
//   next    { dive, step }: the next prompt and its clock, or done
//   result  { dive }: your finished dive, with a rarer answer per prompt
//   name    { name }: your board name, once you've finished a dive
//   board   { day? }: that day's top 20 and your place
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

export function createHandler(db: Any, deps: { now?: () => number; netLimit?: number } = {}) {
    const now = deps.now ?? (() => Date.now());
    const netLimit = deps.netLimit ?? NET_LIMIT;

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
    async function findPlayer(kh: string): Promise<{ id: string; name: string | null } | null> {
        const { data, error } = await db.from('wh_players').select('id, name').eq('key_hash', kh).maybeSingle();
        if (error) throw new Fail(500, 'something went wrong');
        return data ? { id: data.id, name: data.name === null || data.name === undefined ? null : String(data.name) } : null;
    }

    async function needPlayer(b: Any) {
        const p = await findPlayer(await keyHash(b.key));
        if (!p) throw new Fail(404, 'no such dive');
        return p;
    }

    function shape(row: Any) {
        const answers = typeof row.answers === 'string' ? JSON.parse(row.answers) : (row.answers ?? []);
        return {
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

    async function hasFinished(player: string) {
        const { data, error } = await db.from('wh_dives').select('finished_at').eq('player_id', player);
        if (error) throw new Fail(500, 'something went wrong');
        return (data ?? []).some((r: Any) => r.finished_at !== null && r.finished_at !== undefined);
    }

    /* the prompts with their answers, tiers from that day's fixed table */
    async function bundle(ids: string[], day: string): Promise<Any[]> {
        let list = scalar(await rpc('wh_bundle', { p_ids: ids, p_day: day }), 'wh_bundle');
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
        return {
            dive: dive.id, step: dive.step, total: PROMPTS, prompt: { text: await promptText(dive.prompts[dive.step]) },
            endsAt: dive.issued + TIME, depth: dive.depth, now: t
        };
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
        const v = scalar(await rpc('wh_save_dive', {
            p_id: dive.id, p_version: dive.version, p_step: next.step, p_issued_at: iso(next.issued), p_tried: next.tried,
            p_answers: next.answers, p_depth: next.depth, p_rarest: next.rarest, p_total_ms: next.total, p_finished: next.finished,
            p_flag: c.flag ?? null, p_now: iso(t), p_count: c.count ?? null,
            p_log_prompt: c.log ? c.log.prompt : null, p_log_key: c.log ? c.log.key : null, p_log_example: c.log ? c.log.example : null
        }), 'wh_save_dive');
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
            if (c.finished) await save(dive, c, t);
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

    async function resultOf(dive: Dive, number?: number) {
        const prompts = await bundle(dive.prompts, dive.day);
        const byId = new Map(prompts.map((p) => [p.id, p]));
        const place = scalar(await rpc('wh_place', { p_day: dive.day, p_player: dive.player }), 'wh_place');
        return {
            number: number ?? await numberOf(dive.day), day: dive.day, depth: dive.depth,
            place: place === null || place === undefined || (Array.isArray(place) && !place.length) ? null : Number(place),
            answers: dive.answers.map((e: Any, i: number) => {
                const p = byId.get(dive.prompts[i]);
                return {
                    prompt: p ? p.text : '', said: e.said, kind: e.kind, tier: e.tier, points: e.points,
                    name: e.name ?? null, ms: e.ms, rarer: p ? rarer(dive.day, p, e.tier || 0) : null
                };
            })
        };
    }

    /* ---------- actions ---------- */

    async function today(b: Any) {
        const kh = await keyHash(b.key);
        const t = now(), day = dayOf(t);
        const d = await theDay(day);
        const p = await findPlayer(kh);
        let played = null, active = null;
        if (p) {
            const mine = await diveOn(p.id, day);
            if (mine && mine.finished) played = await resultOf(mine, d.number);
            const live = await current(p.id, t);
            if (live && !live.finished) active = live.day === day ? d.number : await numberOf(live.day);
        }
        return { number: d.number, day, resetsAt: Date.parse(day) + DAY, now: t, played, active, name: p ? p.name : null };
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
        }
        if (dive.finished) return { done: true, now: t };
        if (dive.answers[dive.step]) return await advance(dive, t);
        return await view(dive, t);
    }

    async function answer(b: Any) {
        const t = now();
        const p = await needPlayer(b);
        const dive = await own(b, p.id);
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

        const [prompt] = await bundle([dive.prompts[step]], dive.day);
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
        // rarity counts are added by the database when the dive finishes unflagged (wh_count_finished)
        const c: Any = record(dive, entry, t);
        await save(dive, c, t);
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
        const t = now();
        const p = await needPlayer(b);
        const dive = await own(b, p.id);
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

    async function name(b: Any) {
        const kh = await keyHash(b.key);
        const p = await findPlayer(kh);
        if (!p || !(await hasFinished(p.id))) throw new Fail(409, 'Finish a dive first, then pick a name.');
        const c = checkName(b.name);
        if (c.error) throw new Fail(400, c.error);
        const { error } = await db.rpc('wh_set_name', { p_key_hash: kh, p_name: c.name });
        if (error) {
            if (error.code === '23505') throw new Fail(409, 'That name is taken.');
            console.error('wh_set_name', error.message);
            throw new Fail(500, 'something went wrong');
        }
        return { name: c.name };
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
                you = { place: Number(place), name: me.name, depth: mine.depth, marks: mine.answers.map((e: Any) => e.tier || 0) };
            }
        }
        return {
            day,
            rows: rows.map((r: Any) => ({
                name: String(r.name), depth: Number(r.depth),
                marks: typeof r.marks === 'string' ? JSON.parse(r.marks) : r.marks,
                you: !!(me && String(r.player_id) === me.id)
            })),
            you
        };
    }

    const ACTIONS: Record<string, (b: Any, req: Request) => Promise<unknown>> = { today, start, answer, next, result, name, board };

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
