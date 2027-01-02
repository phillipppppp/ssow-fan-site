// ============================================================
// whale-road handler — the server half of Whale Road.
//
// One endpoint, POST { action, ... }:
//   claim   pick a username, kept by a secret key in the browser
//   me      who am I, coins, power-ups
//   buy     spend coins on a power-up
//   start   issue a run ticket: a fresh seed, power-ups spent
//   finish  replay the run from its key presses, judge it, score it
//
// The browser never reports a score. It sends the key presses; this
// function replays them with the same game-sim.js the page plays,
// and records only what the replay says. Runs that look like bots
// are kept but hidden from the board.
//
// ../_shared/*.js are copies of the site's game-sim.js and
// game-rules.js, refreshed by tools/sync-backend.js before deploy.
// ============================================================

import '../_shared/game-sim.js';
import '../_shared/game-rules.js';

// deno-lint-ignore no-explicit-any
const Sim = (globalThis as any).WhaleSim;
// deno-lint-ignore no-explicit-any
const Rules = (globalThis as any).WhaleRules;

// deno-lint-ignore no-explicit-any
export function createHandler(db: any) {
    const SESSION_DAYS = 30;
    const HOURLY_RUN_CAP = 120;
    const TICKET_MAX_AGE_MS = 3 * 60 * 60 * 1000;
    const MAX_INPUTS = 25000;
    const PAUSED = 'signing in with a wallet is paused — your name, $CIGAR and scores are safe. Reload the page to play under another name for now';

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
        return new Response(JSON.stringify(body), {
            status,
            headers: { ...CORS, 'content-type': 'application/json' }
        });
    }

    async function sha256(text: string) {
        const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
        return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }

    function randomHex(bytes: number) {
        const a = crypto.getRandomValues(new Uint8Array(bytes));
        return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
    }

    const FIELDS = 'id, username, coins, shield, dash, magnet';

    // what you get to know about yourself
    // deno-lint-ignore no-explicit-any
    function yourself(p: any) {
        return {
            username: p.username,
            coins: p.coins,
            items: { shield: p.shield, dash: p.dash, magnet: p.magnet }
        };
    }

    async function newSession(playerId: string) {
        const token = randomHex(32);
        const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
        const { error } = await db.from('wr_sessions').insert({
            token_hash: await sha256(token),
            player_id: playerId,
            expires_at: expires
        });
        if (error) throw new Fail(500, 'could not start a session');
        return token;
    }

    async function playerFromToken(token: unknown) {
        if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) throw new Fail(401, 'sign in first');
        const { data } = await db
            .from('wr_sessions')
            .select('expires_at, wr_players(' + FIELDS + ', wallet)')
            .eq('token_hash', await sha256(token))
            .maybeSingle();
        // deno-lint-ignore no-explicit-any
        const row = data as any;
        if (!row || new Date(row.expires_at).getTime() < Date.now() || !row.wr_players) {
            throw new Fail(401, 'your session expired — claim your name again');
        }
        if (row.wr_players.wallet) throw new Fail(401, PAUSED);
        return row.wr_players;
    }

    // ---------- actions ----------

    // Names. Yours is kept by a secret key in your browser, which nobody
    // else has, so you may also rename. Signing in with a wallet is
    // paused. Players from then keep everything they have (name, coins,
    // power-ups, scores), and nobody else can take their name.
    // deno-lint-ignore no-explicit-any
    async function claim(body: any) {
        if (body.kind === 'wallet') throw new Fail(403, PAUSED);

        const username = String(body.username ?? '');
        const why = Rules.checkName(username);
        if (why) throw new Fail(400, why);
        const key = String(body.guestKey ?? '');
        if (!/^[0-9a-f]{64}$/.test(key)) throw new Fail(400, 'bad guest key');
        const hash = await sha256(key);
        const { data: existing } = await db.from('wr_players').select(FIELDS).eq('guest_key_hash', hash).maybeSingle();

        let player = existing;
        if (existing && existing.username.toLowerCase() !== username.toLowerCase()) {
            const { data, error } = await db.from('wr_players').update({ username }).eq('id', existing.id).select(FIELDS).single();
            if (error) throw new Fail(409, error.code === '23505' ? 'that name is taken' : 'could not rename');
            player = data;
            await db.from('wr_leaderboard').update({ username }).eq('player_id', existing.id);
        } else if (!existing) {
            const { data, error } = await db.from('wr_players').insert({ username, guest_key_hash: hash }).select(FIELDS).single();
            if (error) throw new Fail(409, error.code === '23505' ? 'that name is taken' : 'could not create your player');
            player = data;
        }

        return { token: await newSession(player.id), player: yourself(player) };
    }

    // deno-lint-ignore no-explicit-any
    async function buy(body: any) {
        const player = await playerFromToken(body.token);
        const item = String(body.item ?? '');
        const price = Sim.PRICES[item];
        if (!price) throw new Fail(400, 'no such power-up');
        const { data, error } = await db.rpc('wr_buy', { p_player: player.id, p_item: item, p_price: price });
        if (error) throw new Fail(500, 'the shop is shut — try again');
        // deno-lint-ignore no-explicit-any
        const row = (data as any[])?.[0];
        if (!row) throw new Fail(402, 'not enough $CIGAR');
        return { coins: row.coins, items: { shield: row.shield, dash: row.dash, magnet: row.magnet } };
    }

    // deno-lint-ignore no-explicit-any
    async function start(body: any) {
        const player = await playerFromToken(body.token);
        const lo = body.loadout ?? {};
        const loadout = { shield: lo.shield === true, dash: lo.dash === true, magnet: lo.magnet === true };

        const seed = crypto.getRandomValues(new Uint32Array(1))[0];
        const { data, error } = await db.rpc('wr_start', {
            p_player: player.id, p_seed: seed, p_version: Sim.VERSION,
            p_shield: loadout.shield, p_dash: loadout.dash, p_magnet: loadout.magnet,
            p_whale: null, p_hourly_cap: HOURLY_RUN_CAP
        });
        if (error) throw new Fail(429, /too many/.test(error.message) ? 'too many runs this hour — take a breather' : /power-ups/.test(error.message) ? 'you don’t have those power-ups' : 'could not start a run');
        // deno-lint-ignore no-explicit-any
        const row = (data as any[])[0];
        return { runId: row.run_id, seed, version: Sim.VERSION, loadout };
    }

    // deno-lint-ignore no-explicit-any
    async function finish(body: any) {
        const player = await playerFromToken(body.token);
        const inputs = body.inputs;
        if (!Array.isArray(inputs) || inputs.length > MAX_INPUTS) throw new Fail(400, 'bad input log');

        const { data: run } = await db
            .from('wr_runs')
            .select('id, seed, sim_version, shield, dash, magnet, started_at, finished_at')
            .eq('id', String(body.runId ?? ''))
            .eq('player_id', player.id)
            .maybeSingle();
        if (!run || run.finished_at) throw new Fail(404, 'that run ticket isn’t valid');
        if (run.sim_version !== Sim.VERSION) throw new Fail(409, 'the game was updated mid-run — reload the page');

        const elapsed = Date.now() - new Date(run.started_at).getTime();
        if (elapsed > TICKET_MAX_AGE_MS) throw new Fail(410, 'that run ticket expired');

        // deno-lint-ignore no-explicit-any
        let result: any;
        try {
            result = Sim.replay({
                seed: Number(run.seed),
                loadout: { shield: run.shield, dash: run.dash, magnet: run.magnet },
                inputs
            });
        } catch {
            throw new Fail(400, 'bad input log');
        }

        const reasons: string[] = Rules.judge(result.tells, result.ticks, elapsed, Sim.TICK_HZ);
        const suspect = reasons.length > 0;
        // a run computed faster than real time earns nothing at all
        const coins = reasons.indexOf('fast-forward') >= 0 ? 0 : result.coins;

        const { data, error } = await db.rpc('wr_finish', {
            p_run: run.id, p_player: player.id, p_score: result.score, p_coins: coins,
            p_ticks: result.ticks, p_suspect: suspect,
            p_tells: { ...result.tells, reasons, elapsedMs: elapsed, death: result.death, claimed: body.clientScore ?? null }
        });
        if (error) throw new Fail(409, 'that run was already counted');
        // deno-lint-ignore no-explicit-any
        const row = (data as any[])[0];

        // reasons stay server-side: no point teaching a bot what gave it away
        return {
            score: result.score,
            coins,
            balance: row.coins,
            best: row.best,
            rank: row.rank === null ? null : Number(row.rank),
            flagged: suspect
        };
    }

    // Top 20, best first; ties go to whoever got there first. A name and a
    // score: that is all anybody gets to know about another player.
    async function board() {
        const { data, error } = await db
            .from('wr_leaderboard')
            .select('username, score')
            .order('score', { ascending: false })
            .order('updated_at', { ascending: true })
            .limit(20);
        if (error) throw new Fail(500, 'could not load the leaderboard');
        return { rows: data ?? [] };
    }

    return async function handle(req: Request): Promise<Response> {
        if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
        if (req.method !== 'POST') return reply(405, { error: 'POST only' });

        try {
            const body = await req.json();
            switch (body?.action) {
                case 'claim': return reply(200, await claim(body));
                case 'me': return reply(200, { player: yourself(await playerFromToken(body.token)) });
                case 'buy': return reply(200, await buy(body));
                case 'start': return reply(200, await start(body));
                case 'finish': return reply(200, await finish(body));
                case 'board': return reply(200, await board());
                default: return reply(400, { error: 'unknown action' });
            }
        } catch (err) {
            if (err instanceof Fail) return reply(err.status, { error: err.message });
            console.error(err);
            return reply(500, { error: 'something went wrong' });
        }
    };
}
