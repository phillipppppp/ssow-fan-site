// ============================================================
// whale-2048 handler — the server half of Whale 2048.
//
// One endpoint, POST { action, ... }:
//   start    a new game: a ticket with the first 32 tiles
//   save     the game's moves so far; replayed here to get the score,
//            and answered with the next 32 tiles
//   claim    pick your name and avatar for the leaderboard
//   board    the all-time top 20, plus where you stand
//   contest  the contest that's on (or just over, or next), its top
//            10, and where you stand
//   admin_*  the contest admin page: see admin.ts
//
// The browser never reports a score. It plays the tiles this
// function hands out and sends the moves; this function replays them
// with the same whale-2048-sim.js the page plays and records only
// what the replay says.
//
// The tiles come from a secret kept for each game (deck.ts). The page
// gets the next 32 at a time, and only for moves it has already sent,
// so nobody can look further ahead or take back what they've played.
// A save must say how long each move took. A ticket runs out after 30
// minutes without a save, or a day; the game then ends at its last
// saved score. Games that look played by a program are kept but left
// off the all-time board; on a contest board they, and very high
// scores, wait until someone has looked at them.
//
// Players are identified by a random key their browser keeps; only
// its SHA-256 reaches the database. No wallet address ever comes
// here: the page asks the poker function which whales a wallet
// holds, and sends only the whale's number.
//
// ../_shared/whale-2048-sim.js is a copy of the site's file,
// refreshed by tools/sync-backend.js before deploy.
// ============================================================

import '../_shared/whale-2048-sim.js';
import { createAdmin } from './admin.ts';
import { deckTiles, newDeckKey } from './deck.ts';

// deno-lint-ignore no-explicit-any
type Any = any;
// deno-lint-ignore no-explicit-any
const Sim = (globalThis as any).Whale2048;

const HOURLY_GAME_CAP = 60;
const BOARD_SIZE = 20;
const CONTEST_SIZE = 10;
const MAX_GAP_MS = 600000;            // gaps are clipped to ten minutes by the page
const WINDOW = 32;                    // tiles the page may hold past the last saved move
const IDLE_MS = 30 * 60000;           // a ticket runs out after this long without a save
const MAX_GAME_MS = 24 * 3600000;     // and after a day whatever happens
const PACE_PER_S = 20;                // no hand makes more moves a second than this
const CLOCK_SLACK_MS = 10000;         // how far the page's times may run past ours
const MAX_BODY = 1000000;             // the longest game there can be fits in this
const MAX_ADMIN_BODY = 8192;

/* Avatars, exactly as at the Cigar Lounge: an OG whale (by number) or
   one of our pfps. The browser says which; the picture is looked up
   here, from OpenSea, so nobody can slip a link onto the board. */
const OG = { contract: '0x88091012eedf8dba59d08e27ed7b22008f5d6fe5' };
const ALT_PFPS = 6;
const IMAGE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const IMAGE_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(seadn\.io|opensea\.io|openseauserdata\.com)\//;

export function createHandler(db: Any, deps: {
    now?: () => number; opensea?: (path: string) => Promise<Any>;
    contestPassword?: () => string | undefined; serverKey?: () => string | undefined;
} = {}) {
    const now = deps.now ?? (() => Date.now());
    const opensea = deps.opensea ?? openseaGet;

    const CORS = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Max-Age': '86400'
    };

    class Fail extends Error {
        status: number;
        extra?: Record<string, unknown>;
        constructor(status: number, message: string, extra?: Record<string, unknown>) {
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

    /* a database function that gives one value: the local stand-in wraps it in a row */
    function scalar(data: Any, fn: string) {
        if (Array.isArray(data) && data.length === 1 && data[0] && typeof data[0] === 'object' && fn in data[0]) return data[0][fn];
        return data;
    }

    const asJson = (v: Any) => (typeof v === 'string' ? JSON.parse(v) : v);
    const iso = (t: number) => new Date(t).toISOString();

    function num(v: unknown) {
        return v === null || v === undefined ? null : Number(v);
    }

    async function me(kh: string) {
        const { data, error } = await db.rpc('w2_me', { p_key_hash: kh });
        if (error) throw new Fail(500, 'could not look you up');
        return first(data);
    }

    /* ---------- avatars ---------- */

    function cleanAvatar(a: Any) {
        if (a && a.kind === 'og') {
            const id = Number(a.id);
            if (!Number.isInteger(id) || id < 1 || id > 10000) throw new Fail(400, 'that isn’t an OG whale number');
            return { kind: 'og', id };
        }
        if (!a || a.kind === 'alt') {
            const v = a ? Number(a.v) : 0;
            if (!Number.isInteger(v) || v < 0 || v >= ALT_PFPS) throw new Fail(400, 'unknown pfp');
            return { kind: 'alt', v };
        }
        throw new Fail(400, 'unknown avatar');
    }

    function safeImage(url: unknown): string | null {
        return typeof url === 'string' && IMAGE_HOSTS.test(url) ? url : null;
    }

    /* a player's whale, for the others: the page needs its picture, not its number */
    function shown(a: Any) {
        const v = asJson(a);
        return v && v.kind === 'og' ? { kind: 'og' } : v;
    }

    /* the picture for an OG whale; shares the Cigar Lounge's cache */
    async function avatarImage(a: Any): Promise<string | null> {
        if (a.kind === 'alt') return 'images/pfp/whale-' + a.v + '.svg';
        const k = 'img:og:' + a.id;
        const { data } = await db.from('pk_cache').select('data, fetched_at').eq('key', k).maybeSingle();
        if (data) {
            const age = now() - new Date(data.fetched_at).getTime();
            const hit = typeof data.data === 'string' ? JSON.parse(data.data) : data.data;
            if (age >= 0 && age < IMAGE_TTL_MS && hit && safeImage(hit.image)) return hit.image;
        }
        try {
            const j = await opensea('/api/v2/chain/ethereum/contract/' + OG.contract + '/nfts/' + a.id);
            const image = safeImage(j && j.nft && (j.nft.display_image_url || j.nft.image_url));
            if (image) await db.rpc('pk_cache_put', { p_key: k, p_data: { image } });
            return image;
        } catch {
            return null;                 // the board shows a pfp until next time
        }
    }

    /* ---------- actions ---------- */

    async function start(b: Any) {
        const kh = await keyHash(b.key);
        const deckKey = newDeckKey();
        const { data, error } = await db.rpc('w2_start_v2', {
            p_key_hash: kh, p_deck_key: deckKey, p_version: Sim.VERSION, p_hourly_cap: HOURLY_GAME_CAP, p_now: iso(now())
        });
        if (error) {
            if (/too many/.test(error.message)) throw new Fail(429, 'that’s a lot of games this hour — take a breather');
            throw new Fail(500, 'could not start a game');
        }
        const row = first(data);
        return { runId: row.run_id, version: Sim.VERSION, from: 0, tiles: deckTiles(deckKey, 0, WINDOW), now: iso(now()) };
    }

    /* how long each move took, one number a move: a save without them isn't taken */
    function timing(raw: unknown, count: number): number[] {
        if (!Array.isArray(raw) || raw.length !== count || !raw.every((g) => typeof g === 'number' && Number.isFinite(g))) {
            throw new Fail(400, 'This game’s timing is missing — reload the page.');
        }
        return raw.map((g: number) => Math.max(0, Math.min(MAX_GAP_MS, Math.round(g))));
    }

    /* what gives a program away, on top of Sim.judge.
       clock: the page's times add up to more than really went by.
       pace: a budget of 32 moves (all a page can make without hearing from us) that
       fills up again at 20 a second; a slow save followed by a quick one never empties it. */
    function judge(run: Any, count: number, gaps: number[], t: number) {
        const started = new Date(run.started_at).getTime();
        const reasons: string[] = Sim.judge(count, gaps, t - started);
        const before = asJson(run.tells) ?? {};
        let pace: number | undefined;
        if (run.deck_key) {
            if (gaps.reduce((a, g) => a + g, 0) > t - started + CLOCK_SLACK_MS) reasons.push('clock');
            // Sim.judge leaves out gaps of 0. This page never sends them, so here they count as too fast.
            if (count >= 150 && gaps.filter((g) => g < 45).length > count / 2) reasons.push('burst');
            const since = Math.max(0, t - new Date(run.touched_at).getTime());
            const left = typeof before.pace === 'number' ? before.pace : WINDOW;
            pace = Math.min(WINDOW, left + since / 1000 * PACE_PER_S) - (count - run.moves.length);
            if (pace < 0) reasons.push('pace');
            pace = Math.round(Math.max(0, pace) * 100) / 100;
        }
        // once flagged, a game stays flagged
        const old: string[] = Array.isArray(before.reasons) ? before.reasons : [];
        return { reasons: [...new Set([...old, ...reasons])], pace };
    }

    async function save(b: Any) {
        const kh = await keyHash(b.key);
        const moves = b.moves;
        if (typeof moves !== 'string' || !/^[UDLR]*$/.test(moves) || moves.length > Sim.MAX_MOVES) throw new Fail(400, 'bad move log');
        const gaps = timing(b.gaps, moves.length);
        const final = b.final === true;
        const t = now();

        const player = await me(kh);
        if (!player) throw new Fail(404, 'that game ticket isn’t valid');
        const { data: run } = await db.from('w2_runs')
            .select('id, player_id, seed, version, deck_key, started_at, touched_at, saved_at, finished_at, moves, score, top, suspect, tells')
            .eq('id', String(b.runId ?? ''))
            .maybeSingle();
        if (!run || run.player_id !== player.player_id) throw new Fail(404, 'that game ticket isn’t valid');
        const timedOut = () => new Fail(410, 'This game timed out. Its last saved score was kept.', { expired: true, score: run.score });
        // where you stand, for a save that changes nothing
        const standing = { score: run.score, top: run.top, best: num(player.best), rank: num(player.rank), named: !!player.name, flagged: !!run.suspect, contest: null };
        if (run.finished_at) {
            if ((asJson(run.tells) ?? {}).expired) throw timedOut();
            // the last save again (its answer got lost): the same answer
            if (moves === run.moves) return { ...standing, over: true, from: 2 + moves.length, tiles: [] };
            throw new Fail(409, 'that game is already over');
        }
        // a game from before the decks (VERSION 1) plays on from its seed until it times out
        const deck = Number(run.version) === Sim.VERSION && run.deck_key;
        if (!deck && Number(run.version) !== 1) throw new Fail(409, 'the game was updated — reload the page');

        const last = new Date(run.touched_at ?? run.saved_at ?? run.started_at).getTime();
        if (t - last > IDLE_MS || t - new Date(run.started_at).getTime() > MAX_GAME_MS) {
            const { error } = await db.rpc('w2_close', { p_run: run.id, p_player: player.player_id });
            if (error) throw new Fail(500, 'could not close that game');
            throw timedOut();
        }

        // tiles used so far (two to start, one a move), and the ones the page may have next
        const used = 2 + moves.length;
        const tiles = deck ? deckTiles(run.deck_key, 0, used + WINDOW) : null;
        const next = tiles ? { from: used, tiles: tiles.slice(used) } : {};

        // an older save arriving late: keep what we have
        if (moves.length < run.moves.length) {
            if (!run.moves.startsWith(moves)) throw new Fail(409, 'that isn’t the same game');
            return { ...standing, ...next, stale: true };
        }
        if (!moves.startsWith(run.moves)) throw new Fail(409, 'that isn’t the same game');

        let result: Any;
        try {
            result = tiles ? Sim.replayDeck((i: number) => tiles[i], moves) : Sim.replay(Number(run.seed), moves);
        } catch {
            throw new Fail(400, 'bad move log');
        }
        if (result.noops) throw new Fail(400, 'bad move log');

        const { reasons, pace } = judge(run, result.count, gaps, t);
        const over = result.over;
        const { data, error } = await db.rpc('w2_save_v2', {
            p_run: run.id, p_player: player.player_id, p_moves: moves, p_score: result.score, p_top: result.top,
            p_final: final || over, p_suspect: reasons.length > 0,
            p_tells: {
                reasons, pace, elapsedMs: t - new Date(run.started_at).getTime(), moves: result.count,
                claimed: typeof b.clientScore === 'number' ? b.clientScore : null
            },
            p_gaps: gaps.join(','), p_now: iso(t)
        });
        if (error) {
            if (/not the same game/.test(error.message)) throw new Fail(409, 'that isn’t the same game');
            if (/already over/.test(error.message)) throw new Fail(409, 'that game is already over');
            console.error('w2_save_v2', error.message);
            throw new Fail(500, 'could not save that game');
        }
        const row = first(data);

        // reasons stay here: no point teaching a bot what gave it away
        return {
            score: result.score,
            top: result.top,
            over,
            best: num(row && row.best),
            rank: num(row && row.rank),
            named: !!(row && row.named),
            flagged: reasons.length > 0,
            contest: asJson(row && row.contest) ?? null,
            ...(over || final ? { ...next, ...(tiles ? { tiles: [] } : {}) } : next)
        };
    }

    async function claim(b: Any) {
        const kh = await keyHash(b.key);
        const checked = Sim.checkName(b.name);
        if (checked.error) throw new Fail(400, checked.error);
        const avatar = cleanAvatar(b.avatar);
        const image = await avatarImage(avatar);
        const { data, error } = await db.rpc('w2_claim_v2', { p_key_hash: kh, p_name: checked.name, p_avatar: avatar, p_image: image, p_now: iso(now()) });
        if (error) {
            const locked = /name locked until (\S+)/.exec(error.message ?? '');
            if (locked) throw new Fail(409, 'You can change your name after the contest ends.', { until: locked[1] });
            if (error.code === '23505') throw new Fail(409, 'That name is taken — try another.');
            throw new Fail(500, 'could not save your name');
        }
        const row = first(data);
        return { name: checked.name, avatar, image, best: num(row && row.best), top: num(row && row.top), rank: num(row && row.rank) };
    }

    async function board(b: Any) {
        const { data, error } = await db.from('w2_board')
            .select('player_id, name, avatar, image, score, top, updated_at')
            .order('score', { ascending: false })
            .order('updated_at', { ascending: true })
            .limit(BOARD_SIZE);
        if (error) throw new Fail(500, 'could not load the leaderboard');
        let you: Any = null;
        if (b.key) {
            const p = await me(await keyHash(b.key));
            if (p) you = { id: p.player_id, name: p.name, avatar: p.avatar, image: p.image, best: num(p.best), top: num(p.top), rank: num(p.rank) };
        }
        const rows = (data ?? []).map((r: Any) => ({
            name: r.name,
            avatar: shown(r.avatar),
            image: r.image,
            score: r.score,
            top: r.top,
            you: !!(you && r.player_id === you.id)
        }));
        if (you) delete you.id;
        return { rows, you };
    }

    async function contest(b: Any) {
        const kh = b.key ? await keyHash(b.key) : null;
        const { data, error } = await db.rpc('w2_contest_view', { p_key_hash: kh, p_size: CONTEST_SIZE, p_now: iso(now()) });
        if (error) throw new Fail(500, 'could not load the contest');
        const view = asJson(scalar(data, 'w2_contest_view'));
        if (view && Array.isArray(view.rows)) view.rows = view.rows.map((r: Any) => ({ ...r, avatar: shown(r.avatar) }));
        return view;
    }

    const ACTIONS: Record<string, (b: Any) => Promise<unknown>> = { start, save, claim, board, contest };

    const admin = createAdmin({
        db, now, Fail, value: (data: Any, fn: string) => scalar(data, fn),
        password: deps.contestPassword ?? (() => Deno.env.get('W2048_CONTEST_PASSWORD')),
        serverKey: deps.serverKey ?? (() => Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'))
    });

    /* the request, or null when it's too big (stops reading as soon as it is) */
    async function readBody(req: Request): Promise<string | null> {
        if (Number(req.headers.get('content-length')) > MAX_BODY) return null;
        if (!req.body) return '';
        const reader = req.body.getReader();
        const words = new TextDecoder();
        let text = '', n = 0;
        for (;;) {
            const { done, value } = await reader.read();
            if (done) return text + words.decode();
            n += value.byteLength;
            if (n > MAX_BODY) { await reader.cancel().catch(() => {}); return null; }
            text += words.decode(value, { stream: true });
        }
    }

    return async function handle(req: Request): Promise<Response> {
        if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
        if (req.method !== 'POST') return reply(405, { error: 'POST only' });
        let body: Any, size = 0;
        try {
            const text = await readBody(req);
            if (text === null) return reply(413, { error: 'too big' });
            size = text.length;
            body = JSON.parse(text);
        } catch {
            return reply(400, { error: 'bad request' });
        }
        const action = body && typeof body === 'object' && typeof body.action === 'string' ? body.action : '';
        const isAdmin = action.startsWith('admin_');
        if (isAdmin && size > MAX_ADMIN_BODY) return reply(413, { error: 'too big' });
        if (!isAdmin && !Object.hasOwn(ACTIONS, action)) return reply(400, { error: 'unknown action' });
        try {
            const answer = isAdmin ? await admin(body, req) : await ACTIONS[action](body);
            return answer === undefined ? reply(400, { error: 'unknown action' }) : reply(200, answer);
        } catch (e) {
            if (e instanceof Fail) return reply(e.status, { error: e.message, ...(e.extra ?? {}) });
            console.error(e);
            return reply(500, { error: 'something went wrong' });
        }
    };
}

/* OpenSea's API, with the key from the project's secrets (the same one
   the poker function uses). The key never leaves the server. */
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
