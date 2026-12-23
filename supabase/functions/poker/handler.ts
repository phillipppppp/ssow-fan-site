// ============================================================
// poker handler — the dealer for Cigar Lounge tables.
//
// One endpoint, POST { action, ... }:
//   wallet  a wallet's OG whales, from OpenSea (the key stays here)
//   legend  which of a wallet's OG whales hold a Staff or a Trident
//           (Whale Pool's Legendary cues): its whales from OpenSea, each
//           whale's traits from the collection's IPFS metadata, cached
//   create  host a table: settings + your name and avatar -> code, seat key
//   join    take a seat at a table that hasn't started
//   leave   give your seat back (before the start only)
//   start   host only, two or more seated
//   act     fold / check / call / raise, on your turn
//   me      your own two cards (nobody else's, ever)
//   back    stop sitting out
//   tick    let the clock run: time-outs, sitting-out players, next hand
//   state   the public table, for a first load or a missed update
//   settings  host only, before the start: change the settings
//   pause   host only: stop / restart the blind clock (no new hands while stopped)
//   rebuy   a busted player buys back in (or says no thanks), within REBUY_MS
//   addon   the one-time top-up, offered for the level after the rebuys end
//
// Advanced settings (settings.adv, checked by PokerStructure.clean) are
// optional: a table without them is dealt exactly as before. With them,
// the structure (every level's blinds and ante, breaks, rebuys, add-on,
// late registration, the action timer and time bank) is worked out at
// the start for the players there and saved with the table, so every
// browser shows the same levels. The level always comes from ONE clock:
// the start time minus any pauses, read on the server.
//
// Tournaments (create with seats: 'tournament'): one link, up to
// T_MAX players. At the start everyone is drawn into tables: one table
// of six seats for six or fewer, else tables of up to nine; each table
// deals on its own, all on one blind clock. Between a
// table's hands the dealer pays out finishing places for anyone who
// busted, moves a player (whoever would post the big blind next) to
// the shortest table when that table is two or more short, and breaks
// the shortest table once everyone left fits round fewer tables, until
// one final table remains. A whole tournament is ONE pk_tables row, so
// every move between tables is saved in a single version-checked write.
// The same actions work on it; a seat key finds your table and seat.
// On several tables it is "split": pk_public holds the slim tournament
// (who sits where, places, the clock) and each table has its own row in
// pk_public_tables, so a move goes only to that table's browsers. A page
// that sends split: 1 (and watch: <table no>) gets answers in that shape.
//
// Every hand is shuffled with the system's secure random generator, one
// fresh draw per step (PokerEngine.secureDeck): there is no seed to find,
// save or send. Never pass startHand a seeded generator here.
//
// The deck and every hole card live only in pk_tables, which no
// browser can read. Everything a browser may see is projected into
// pk_public (and pushed over Realtime) by publicView() below, from
// PokerEngine.view(table, -1): hole cards there are face-down until
// the showdown.
//
// There is no server process between requests, so the clock only
// moves when somebody calls: every browser at the table calls tick
// when it sees a deadline pass. Ticks are idempotent and decided by
// the server's own clock, so a browser can't cheat the timer.
//
// ../_shared/poker-engine.js is a copy of the site's file, refreshed
// by tools/sync-backend.js before deploy.
// ============================================================

import '../_shared/poker-engine.js';
import '../_shared/poker-structure.js';

// deno-lint-ignore no-explicit-any
const E = (globalThis as any).PokerEngine;
// the advanced settings: presets, limits, the blind schedule and its clock
// (a copy of the site's poker-structure.js, so page and dealer agree)
// deno-lint-ignore no-explicit-any
const PS = (globalThis as any).PokerStructure;

// deno-lint-ignore no-explicit-any
type Any = any;

export const TURN_MS = 25000;       // time to act
export const RESULT_MS = 4500;      // pause after a hand nobody showed down
export const SHOWDOWN_MS = 7000;    // pause to look at shown cards
export const REBUY_MS = 30000;      // how long a busted player has to press Rebuy
const SPEED_MIN: Record<string, number> = { turbo: 5, regular: 8, slow: 12 };
// which of the six seats a table of N uses, spread round the rail
const SLOTS: Record<number, number[]> = { 2: [0, 3], 3: [0, 2, 4], 4: [1, 2, 4, 5], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LOG_TAIL = 120;               // a hand's whole history, even a long raising war
export const T_MAX = 60;            // players in one tournament
const T_SEATS = 6;                  // seats round a small tournament's table (six or fewer at the start)
const T_BIG = 9;                    // seats round each table of a bigger tournament
const T_LOG_TAIL = 40;              // shorter hand logs: a tournament carries several tables
const T_SPREAD = [0, 3, 1, 4, 2, 5]; // where arrivals sit, spread round the rail
const T_SPREAD9 = [0, 5, 2, 7, 4, 8, 1, 6, 3];   // the same round nine seats
const T_CHIPS_MS = 30000;           // a split tournament's row gets new chip counts alone at most this often

/* Avatars. A player picks either one of their OG whales (by token id)
   or one of our own whale pfps. The browser only ever sends which one;
   the server finds the picture itself, so nobody can slip in a link. */
const OG = { contract: '0x88091012eedf8dba59d08e27ed7b22008f5d6fe5', slug: 'secretsocietyofwhales' };
const ALT_PFPS = 6;                 // images/pfp/whale-0.svg .. whale-5.svg
const WALLET_TTL_MS = 5 * 60 * 1000;
const IMAGE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const WALLET_PAGES = 5;             // 200 a page: plenty for any holder
const TRAITS_TTL_MS = 3650 * 24 * 60 * 60 * 1000;   // IPFS metadata never changes
/* the OG collection's metadata folder (tokenURI ipfs://<CID>/<id>), and gateways to read it */
const META_CID = 'QmdAxHGSCS2NftXn52WbumMn2ENMKXcmk55QgXbmWr86KL';
const META_GATEWAYS = ['https://ipfs.io/ipfs/', 'https://dweb.link/ipfs/', 'https://gateway.pinata.cloud/ipfs/', 'https://ipfs.filebase.io/ipfs/'];
/* OpenSea's own image servers — the only hosts a whale picture may come from */
const IMAGE_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(seadn\.io|opensea\.io|openseauserdata\.com)\//;

export function createHandler(db: Any, deps: { now?: () => number; opensea?: (path: string) => Promise<Any>; meta?: (id: number) => Promise<Any> } = {}) {
    const now = deps.now ?? (() => Date.now());
    const opensea = deps.opensea ?? openseaGet;
    const meta = deps.meta ?? ipfsMeta;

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

    /* ---------- small helpers ---------- */

    function newKey(): string {
        const b = new Uint8Array(24);
        crypto.getRandomValues(b);
        return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    function newCode(): string {
        const b = new Uint8Array(6);
        crypto.getRandomValues(b);
        return Array.from(b, (x) => CODE_CHARS[x % CODE_CHARS.length]).join('');
    }

    async function hash(key: string): Promise<string> {
        const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
        return Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, '0')).join('');
    }

    /* supabase-js returns a function's scalar as data; the local test
       stand-in returns rows. Accept both. */
    function scalar(data: Any): Any {
        if (Array.isArray(data)) return data.length ? Object.values(data[0])[0] : null;
        return data;
    }

    function cleanCode(raw: unknown): string {
        const c = String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (c.length !== 6) throw new Fail(400, 'table codes are 6 letters and numbers');
        return c;
    }

    function cleanName(raw: unknown): string {
        const n = String(raw ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').replace(/\s+/g, ' ').trim();
        if (n.length < 2 || n.length > 16) throw new Fail(400, 'pick a name of 2 to 16 characters');
        if (!/^[\p{L}\p{N} _.\-]+$/u.test(n)) throw new Fail(400, 'names can use letters, numbers, spaces and _ . -');
        return n;
    }

    /* { kind: 'og', id } or { kind: 'alt', v } — nothing else, and never a URL.
       (An older page sent just { whale: id }; that still means an OG whale.) */
    function cleanAvatar(b: Any) {
        const a = b && b.avatar ? b.avatar : (b && b.whale !== undefined ? { kind: 'og', id: b.whale } : { kind: 'alt', v: 0 });
        if (a.kind === 'og') {
            const id = Number(a.id);
            if (!Number.isInteger(id) || id < 1 || id > 10000) throw new Fail(400, 'that isn’t an OG whale number');
            return { kind: 'og', id };
        }
        if (a.kind === 'alt') {
            const v = Number(a.v);
            if (!Number.isInteger(v) || v < 0 || v >= ALT_PFPS) throw new Fail(400, 'unknown pfp');
            return { kind: 'alt', v };
        }
        throw new Fail(400, 'unknown avatar');
    }

    /* ---------- OpenSea, through a small cache ---------- */

    async function cacheGet(k: string, ttl: number) {
        const { data } = await db.from('pk_cache').select('data, fetched_at').eq('key', k).maybeSingle();
        if (!data) return null;
        const age = now() - new Date(data.fetched_at).getTime();
        if (!(age >= 0 && age < ttl)) return null;
        return typeof data.data === 'string' ? JSON.parse(data.data) : data.data;
    }

    async function cachePut(k: string, value: unknown) {
        await db.rpc('pk_cache_put', { p_key: k, p_data: value });
    }

    function safeImage(url: unknown): string | null {
        return typeof url === 'string' && IMAGE_HOSTS.test(url) ? url : null;
    }

    /* the picture for an avatar: ours for a pfp, OpenSea's for a whale */
    async function avatarImage(a: Any): Promise<string | null> {
        if (a.kind === 'alt') return 'images/pfp/whale-' + a.v + '.svg';
        const k = 'img:og:' + a.id;
        const hit = await cacheGet(k, IMAGE_TTL_MS);
        if (hit && hit.image) return hit.image;
        try {
            const j = await opensea('/api/v2/chain/ethereum/contract/' + OG.contract + '/nfts/' + a.id);
            const image = safeImage(j && j.nft && (j.nft.display_image_url || j.nft.image_url));
            if (image) await cachePut(k, { image });
            return image;
        } catch {
            return null;                 // the table shows a pfp until next time
        }
    }

    async function wallet(b: Any) {
        const address = String(b.address ?? '').trim().toLowerCase();
        if (!/^0x[0-9a-f]{40}$/.test(address)) throw new Fail(400, 'that doesn’t look like a wallet address');
        const k = 'wallet:' + await hash(address);
        const hit = await cacheGet(k, WALLET_TTL_MS);
        if (hit) return hit;
        const whales: Any[] = [];
        let next = '';
        try {
            for (let page = 0; page < WALLET_PAGES; page++) {
                const j = await opensea('/api/v2/chain/ethereum/account/' + address + '/nfts?collection=' + OG.slug +
                    '&limit=200' + (next ? '&next=' + encodeURIComponent(next) : ''));
                for (const n of (j && j.nfts) || []) {
                    const id = Number(n.identifier);
                    if (n.collection !== OG.slug || !Number.isInteger(id)) continue;
                    whales.push({ id, image: safeImage(n.display_image_url || n.image_url) });
                }
                next = j && j.next;
                if (!next) break;
            }
        } catch (e) {
            if (e instanceof Fail) throw e;
            throw new Fail(502, 'OpenSea isn’t answering right now');
        }
        whales.sort((x, y) => x.id - y.id);
        const out = { count: whales.length, whales };
        await cachePut(k, out);
        // each whale's picture is worth keeping too: joining a table then costs
        // nothing. Saved 25 at a time, so a 100-whale wallet doesn't wait in line.
        const pics = whales.filter((w) => w.image);
        for (let i = 0; i < pics.length; i += 25) {
            await Promise.all(pics.slice(i, i + 25).map((w) => cachePut('img:og:' + w.id, { image: w.image })));
        }
        return out;
    }

    /* ---------- Whale Pool: the Legendary cues ---------- */

    /* a whale's traits never change, so they're kept for a long time */
    async function ogTraits(id: number): Promise<Record<string, string> | null> {
        const k = 'traits:og:' + id;
        const hit = await cacheGet(k, TRAITS_TTL_MS);
        if (hit) return hit;
        let j: Any = null;
        try { j = await meta(id); } catch { j = null; }
        if (!j || !Array.isArray(j.attributes)) return null;
        const t: Record<string, string> = {};
        for (const a of j.attributes) t[String(a.trait_type)] = String(a.value);
        await cachePut(k, t);
        return t;
    }

    async function legend(b: Any) {
        const w = await wallet(b);
        const ids: number[] = (w.whales || []).map((x: Any) => x.id).slice(0, 1000);
        const staff: number[] = [];
        const trident: number[] = [];
        let unread = 0;
        for (let i = 0; i < ids.length; i += 20) {
            const part = ids.slice(i, i + 20);
            const got = await Promise.all(part.map(ogTraits));
            part.forEach((id, j) => {
                const t = got[j];
                if (!t) { unread++; return; }
                if (t.Fin === 'Staff') staff.push(id);
                if (t.Fin === 'Trident') trident.push(id);
            });
        }
        return { count: ids.length, staff, trident, unread };
    }

    function cleanSettings(b: Any) {
        let chips = Math.round(Number(b.chips) / 10) * 10;
        if (!Number.isFinite(chips)) chips = 1500;
        chips = Math.min(100000, Math.max(200, chips));
        const speed = SPEED_MIN[b.speed] ? String(b.speed) : 'regular';
        let seats = Math.floor(Number(b.seats));
        if (!(seats >= 2 && seats <= 6)) seats = 6;
        const out: Any = { chips, speed, seats };
        /* advanced settings: checked by the same code the page uses */
        if (b.adv && typeof b.adv === 'object') {
            const r = PS.clean(b.adv, 'online');
            if (r.errors.length) throw new Fail(400, r.errors[0]);
            out.adv = r.adv;
            out.chips = r.adv.chips;
        }
        return out;
    }

    /* ---------- the clock: one start time, minus pauses ---------- */

    /* the resolved structure (advanced tables, once started), else null */
    function structOf(st: Any) { return (st.settings && st.settings.structure) || null; }
    function turnMsOf(st: Any) { const S = structOf(st); return S ? S.turnMs : TURN_MS; }
    function paused(st: Any) { return !!(st.clock && st.clock.pausedAt); }
    /* play time so far: the clock stands still while paused */
    function elapsedOf(st: Any) {
        const c = st.clock || {};
        return (c.pausedAt || now()) - st.startedAt - (c.pausedMs || 0);
    }
    /* the server time at which play time reaches `elapsed` (when running) */
    function playAt(st: Any, elapsed: number) { return st.startedAt + ((st.clock && st.clock.pausedMs) || 0) + elapsed; }
    function waitOf(h: Any) { return h.result.showdown ? SHOWDOWN_MS : RESULT_MS; }
    function aliveCount(t: Any) {
        let n = 0;
        for (let s = 0; s < t.seats.length; s++) { const p = t.seats[s]; if (p && !p.out && p.stack > 0) n++; }
        return n;
    }
    function bustInfo(b: Any) { return b ? { until: b.until || 0, can: !!b.can, declined: !!b.declined } : null; }

    /* When this table next needs a tick: the turn clock, the end of a
       result, a break ending, or a rebuy window closing. 0 = nothing due. */
    function wakeOf(st: Any) {
        if (st.status !== 'playing' || !st.engine) return 0;
        const h = st.engine.hand;
        if (h && !h.result) return st.deadline || 0;
        const S = structOf(st);
        const c = S ? PS.at(S, elapsedOf(st)) : null;
        const holdEnd = paused(st) ? Infinity : (c && c.inBreak ? playAt(st, c.end) : 0);
        const due = h && h.result ? st.resultAt + waitOf(h) : now();
        let w = due;
        if (now() >= due) {
            /* between hands and held up: by a pause or break, or by a busted player still deciding */
            if (holdEnd) w = holdEnd;
            else if (S && aliveCount(st.engine) < 2) w = Infinity;
        }
        st.players.forEach((p: Any) => {
            if (p && p.bust && p.bust.can && !p.bust.declined) w = Math.min(w, p.bust.until);
        });
        return w === Infinity ? 0 : w;
    }

    /* ---------- the public projection ---------- */

    function publicView(st: Any) {
        if (isT(st)) return tPublic(st);
        let table = null;
        if (st.engine) {
            table = E.view(st.engine, -1);           // every hole card face-down until shown
            if (table.hand) table.hand.log = table.hand.log.slice(-LOG_TAIL);
        }
        const adv = !!st.settings.adv;
        const S = structOf(st);
        return {
            code: st.code,
            version: st.version,
            now: now(),
            status: st.status,
            settings: st.settings,
            host: st.host,
            players: st.players.map((p: Any) => p && Object.assign({
                name: p.name,
                avatar: p.avatar,
                image: p.image || null,
                whale: p.avatar && p.avatar.kind === 'og' ? p.avatar.id : 0,   // for pages from before avatars
                sittingOut: !!p.sittingOut
            }, adv ? { rebuys: p.rebuys || 0, addon: !!p.addon, bust: bustInfo(p.bust), bank: p.bank || 0, late: !!p.late } : {})),
            startedAt: st.startedAt || 0,
            deadline: st.deadline || 0,
            deadlineFrom: st.deadlineFrom || 0,
            bankSeat: st.bankSeat === undefined ? -1 : st.bankSeat,
            resultAt: st.resultAt || 0,
            clock: { pausedAt: (st.clock && st.clock.pausedAt) || 0, pausedMs: (st.clock && st.clock.pausedMs) || 0 },
            wake: wakeOf(st),
            levelMs: S ? S.levelMs : SPEED_MIN[st.settings.speed] * 60000,
            turnMs: turnMsOf(st),
            table
        };
    }

    /* ---------- storage ---------- */

    async function load(code: string) {
        const { data, error } = await db.from('pk_tables').select('code, version, state').eq('code', code).maybeSingle();
        if (error) throw new Fail(500, 'could not read the table');
        if (!data) throw new Fail(404, 'no table with that code (tables close after a day without play)');
        return data;
    }

    /* Read, change, save — and if someone saved in between, start over
       from their version. fn returns false for "nothing to save". */
    async function mutate(code: string, fn: (st: Any) => Any) {
        /* A tournament is one busy row: twenty people can press Join in the
           same second. Losers of a race wait a short random moment (longer
           each time) before trying again, so they don't collide again. */
        for (let attempt = 0; attempt < 14; attempt++) {
            if (attempt > 0) await new Promise((r) => setTimeout(r, 15 + Math.floor(Math.random() * 40 * Math.min(attempt, 6))));
            const row = await load(code);
            const st = row.state;
            const out = await fn(st);
            if (out === false) return { st, version: row.version, saved: false };
            st.version = row.version + 1;
            const { data, error } = isT(st) && st.split ? await saveSplit(code, row.version, st) : await db.rpc('pk_save', {
                p_code: code, p_version: row.version, p_state: st, p_public: publicView(st)
            });
            if (error) throw new Fail(500, 'could not save the table');
            if (scalar(data) === true) return { st, version: st.version, saved: true, out };
        }
        throw new Fail(409, 'the table is busy — try again');
    }

    /* a split tournament: the state, plus the tournament row and the table rows that changed.
       The tournament row goes to every player, so when only chip counts changed (a hand
       ended) it waits until T_CHIPS_MS since its last write; each table's own row has its
       chips live. Anything else (a bust, a move, a table, the clock) goes at once. */
    function saveSplit(code: string, version: number, st: Any) {
        const tour = tTour(st);
        const parts = [tour].concat(st.tables.map((_: Any, i: number) => tRow(st, i)));
        const sums = parts.map((p: Any) => sumOf(canon(p)));
        const core = sumOf(canon(Object.assign({}, tour, { entrants: tour.entrants.map((e: Any) => e && Object.assign({}, e, { stack: 0 })) })));
        const old = st.pubh || [];
        const writeTour = sums[0] !== old[0] && (core !== st.pubc || now() - (st.pubAt || 0) >= T_CHIPS_MS);
        if (writeTour) { st.pubc = core; st.pubAt = now(); }
        st.pubh = sums.map((x: string, i: number) => (i === 0 && !writeTour ? old[0] : x));
        const tables: Any[] = [];
        for (let i = 1; i < parts.length; i++) if (sums[i] !== old[i]) tables.push({ no: i, data: stamp(st, parts[i]) });
        return db.rpc('pk_save_t', {
            p_code: code, p_version: version, p_state: st, p_public: writeTour ? stamp(st, tour) : null, p_tables: tables
        });
    }

    async function seatOf(st: Any, key: unknown): Promise<number> {
        if (typeof key !== 'string' || key.length < 16) throw new Fail(401, 'not seated at this table');
        const h = await hash(key);
        const s = st.players.findIndex((p: Any) => p && p.keyHash === h);
        if (s < 0) throw new Fail(401, 'not seated at this table');
        return s;
    }

    /* ---------- the clock ---------- */

    function afterMove(st: Any) {
        const h = st.engine.hand;
        st.bankSeat = -1;
        if (h.result) {
            if (st.resultHand !== h.no) { st.resultAt = now(); st.resultHand = h.no; }
            st.deadline = 0;
            st.deadlineFrom = 0;
        } else {
            st.deadline = now() + turnMsOf(st);
            st.deadlineFrom = now();
        }
    }

    /* a player who acted while on their time bank pays for what they used */
    function spendBank(st: Any, s: number) {
        if (st.bankSeat !== s) return;
        const p = st.players[s];
        p.bank = Math.max(0, (p.bank || 0) - Math.max(0, now() - st.deadlineFrom));
    }

    /* (advanced tables with rebuys) busted players from the hand that just
       ended: a 30-second rebuy window, if the rebuy period is still on and
       they have rebuys left */
    function noteBusts(st: Any) {
        const t = st.engine;
        const S = structOf(st);
        if (!t.hold || !t.busts || !t.busts.length) return false;
        const c = PS.at(S, elapsedOf(st));
        let changed = false;
        for (const s of t.busts) {
            const p = st.players[s];
            if (!p || p.bust) continue;
            const can = PS.rebuyOpen(S, c.index) && (p.rebuys || 0) < S.rebuy.max;
            p.bust = { until: can ? now() + REBUY_MS : 0, can, declined: false };
            changed = true;
        }
        return changed;
    }

    /* (advanced tables, no hand running) add-ons that were waiting — chips
       on their way mean you're not out, even if the hand took all the rest —
       then this hand's busts, then the bust queue in finishing order:
       whoever's window closed is out */
    function between(st: Any) {
        const t = st.engine;
        const h = t.hand;
        let changed = false;
        st.players.forEach((p: Any, s: number) => {
            const seat = t.seats[s];
            if (!p || !p.addonDue || !seat || seat.out) return;
            if (seat.stack === 0) E.rebuy(t, s, p.addonDue); else seat.stack += p.addonDue;
            p.addonDue = 0;
            changed = true;
        });
        if (h && h.result && st.bustHand !== h.no) { st.bustHand = h.no; if (noteBusts(st)) changed = true; }
        while (t.hold && t.busts && t.busts.length) {
            const s = t.busts[0];
            const p = st.players[s];
            const b = p && p.bust;
            if (b && b.can && !b.declined && now() < b.until) break;
            E.eliminate(t, s);
            if (p) p.bust = null;
            changed = true;
        }
        return changed;
    }

    /* Run everything that's due: auto-moves for sitting-out players and
       anyone whose time ran out, then the next hand once the last one
       has been on screen long enough. Returns true if anything changed. */
    function settle(st: Any): boolean {
        if (st.status !== 'playing') return false;
        const t = st.engine;
        const S = structOf(st);
        let changed = false;
        for (let guard = 0; guard < 300; guard++) {
            const h = t.hand;
            if (!h || h.result) {
                if (S && between(st)) changed = true;
                if (h && h.result) {
                    if (now() < st.resultAt + waitOf(h)) break;
                }
                if (t.finished) { st.status = 'finished'; st.finishedAt = now(); changed = true; break; }
                if (paused(st)) break;                       // the host stopped the clock
                if (S) {
                    const c = PS.at(S, elapsedOf(st));
                    if (c.inBreak) break;                    // nobody deals in a break
                    if (aliveCount(t) < 2) break;            // waiting for a rebuy
                    t.levelIndex = c.index;
                    t.level = S.levels[c.index];
                    t.anteType = S.anteType;
                } else {
                    t.levelIndex = Math.floor(elapsedOf(st) / (SPEED_MIN[st.settings.speed] * 60000));
                }
                E.startHand(t);                              // a secure shuffle, no seed
                changed = true;
                if (t.finished) { st.status = 'finished'; st.finishedAt = now(); break; }
                afterMove(st);
                continue;
            }
            const s = h.toAct;
            const p = st.players[s];
            const late = now() >= st.deadline;
            /* out of time with seconds in the bank: the bank starts running */
            if (late && S && !p.sittingOut && (p.bank || 0) > 0 && st.bankSeat !== s) {
                st.bankSeat = s;
                st.deadlineFrom = st.deadline;
                st.deadline += p.bank;
                changed = true;
                continue;
            }
            if (!p.sittingOut && !late) break;
            const L = E.legal(t, s);
            const at = h.log.length;
            E.act(t, s, L.canCheck ? { type: 'check' } : { type: 'fold' });
            if (h.log[at]) h.log[at].auto = true;
            if (late && st.bankSeat === s) p.bank = 0;
            if (late && !p.sittingOut) {
                p.timeouts = (p.timeouts || 0) + 1;
                if (p.timeouts >= 2) p.sittingOut = true;
            }
            afterMove(st);
            changed = true;
        }
        return changed;
    }

    /* ---------- actions ---------- */

    async function create(b: Any) {
        if (b.seats === 'tournament' || b.kind === 'tournament') return tCreate(b);
        const settings = cleanSettings(b);
        const name = cleanName(b.name);
        const avatar = cleanAvatar(b);
        const image = await avatarImage(avatar);
        const key = newKey();
        const slot = SLOTS[settings.seats][0];
        const players = [null, null, null, null, null, null] as Any[];
        players[slot] = { name, avatar, image, keyHash: await hash(key), timeouts: 0, sittingOut: false };

        // the odd old table goes when a new one opens
        await db.rpc('pk_cleanup', {});

        for (let attempt = 0; attempt < 6; attempt++) {
            const code = newCode();
            const st = {
                code, version: 1, status: 'waiting', settings, host: slot, players,
                engine: null, createdAt: now(), startedAt: 0, deadline: 0, resultAt: 0, resultHand: 0
            };
            const { data, error } = await db.rpc('pk_create', { p_code: code, p_state: st, p_public: publicView(st) });
            if (error) throw new Fail(500, 'could not open a table');
            if (scalar(data) === true) return { code, seat: slot, key, table: publicView(st) };
        }
        throw new Fail(500, 'could not find a free table code — try again');
    }

    async function join(b: Any) {
        const code = cleanCode(b.code);
        const name = cleanName(b.name);
        const avatar = cleanAvatar(b);
        const image = await avatarImage(avatar);
        const key = newKey();
        const keyHash = await hash(key);
        const r = await mutate(code, (st: Any) => {
            /* late registration: an advanced game can still take players until its level N ends */
            const late = st.status === 'playing' && lateOpenNow(st);
            if (st.status !== 'waiting' && !late) throw new Fail(409, 'this game has already started');
            if (isT(st)) return late ? tLateJoin(st, { name, avatar, image, keyHash }) : tJoin(st, { name, avatar, image, keyHash });
            const lower = name.toLowerCase();
            if (st.players.some((p: Any) => p && p.name.toLowerCase() === lower)) throw new Fail(409, 'someone at this table already uses that name');
            const slot = SLOTS[st.settings.seats].find((s: number) => !st.players[s]);
            if (slot === undefined) throw new Fail(409, 'this table is full');
            st.players[slot] = { name, avatar, image, keyHash, timeouts: 0, sittingOut: false };
            if (late) {
                const S = structOf(st);
                Object.assign(st.players[slot], { bank: S.bankMs, rebuys: 0, late: true });
                /* the field just grew: anyone already out finishes one place lower */
                st.engine.seats.forEach((x: Any) => { if (x && x.out && x.place) x.place++; });
                /* sits in now, dealt in from the next hand */
                st.engine.seats[slot] = { id: 'p' + slot, name, stack: S.chips, out: false };
                settle(st);
            }
            return slot;
        });
        if (isT(r.st)) return Object.assign({ code, seat: -1, entrant: r.out, key }, viewFor(r.st, b));
        return { code, seat: r.out, key, table: publicView(r.st) };
    }

    async function leave(b: Any) {
        const code = cleanCode(b.code);
        const r = await mutate(code, async (st: Any) => {
            if (st.status !== 'waiting') throw new Fail(409, 'the game has started — you can sit out instead');
            if (isT(st)) return tLeave(st, await entrantOf(st, b.key));
            const s = await seatOf(st, b.key);
            st.players[s] = null;
            if (st.host === s) {
                const next = st.players.findIndex((p: Any) => p);
                if (next < 0) st.status = 'closed';
                else st.host = next;
            }
            return true;
        });
        return viewFor(r.st, b);
    }

    async function start(b: Any) {
        const code = cleanCode(b.code);
        const r = await mutate(code, async (st: Any) => {
            if (isT(st)) return tStart(st, await entrantOf(st, b.key));
            const s = await seatOf(st, b.key);
            if (st.host !== s) throw new Fail(403, 'only the host can start the game');
            if (st.status !== 'waiting') throw new Fail(409, 'this game has already started');
            const seated = st.players.filter(Boolean).length;
            if (seated < 2) throw new Fail(409, 'wait for at least one more player');
            /* advanced: the structure is worked out now, for the players here, and locked */
            const S = st.settings.adv ? PS.build(st.settings.adv, seated, 'online') : null;
            if (S) st.settings.structure = S;
            st.engine = E.createTable(st.players.map((p: Any, i: number) =>
                p ? { id: 'p' + i, name: p.name, stack: S ? S.chips : st.settings.chips } : null));
            if (S) {
                if (S.rebuy) st.engine.hold = true;
                st.players.forEach((p: Any) => { if (p) { p.bank = S.bankMs; p.rebuys = 0; } });
            }
            st.status = 'playing';
            st.startedAt = now();
            st.clock = { pausedAt: 0, pausedMs: 0 };
            settle(st);
            return true;
        });
        return viewFor(r.st, b);
    }

    /* host only, before the start: new settings for the same table (the seat count stays) */
    async function changeSettings(b: Any) {
        const code = cleanCode(b.code);
        const r = await mutate(code, async (st: Any) => {
            const me = isT(st) ? await entrantOf(st, b.key) : await seatOf(st, b.key);
            if (st.host !== me) throw new Fail(403, 'only the host can change the settings');
            if (st.status !== 'waiting') throw new Fail(409, 'the game has started — the settings are locked');
            const s = cleanSettings(Object.assign({}, b, { seats: isT(st) ? 6 : st.settings.seats }));
            st.settings = isT(st)
                ? Object.assign({ chips: s.chips, speed: s.speed, max: st.settings.max }, s.adv ? { adv: s.adv } : {})
                : Object.assign({ chips: s.chips, speed: s.speed, seats: st.settings.seats }, s.adv ? { adv: s.adv } : {});
            return true;
        });
        return viewFor(r.st, b);
    }

    function lateOpenNow(st: Any) {
        const S = structOf(st);
        return !!(S && S.late && PS.lateOpen(S, PS.at(S, elapsedOf(st)).index));
    }

    /* host only: stop or restart the clock. The hand being played finishes;
       no new hand is dealt and the blinds don't move while it's stopped. */
    async function pause(b: Any) {
        const code = cleanCode(b.code);
        const on = !!b.on;
        const r = await mutate(code, async (st: Any) => {
            const me = isT(st) ? await entrantOf(st, b.key) : await seatOf(st, b.key);
            if (st.host !== me) throw new Fail(403, 'only the host can pause the game');
            if (st.status !== 'playing') throw new Fail(409, 'the game is not running');
            const c = st.clock || (st.clock = { pausedAt: 0, pausedMs: 0 });
            if (on && !c.pausedAt) c.pausedAt = now();
            else if (!on && c.pausedAt) { c.pausedMs = (c.pausedMs || 0) + (now() - c.pausedAt); c.pausedAt = 0; }
            else return false;
            if (isT(st)) tSettle(st); else settle(st);
            return true;
        });
        return viewFor(r.st, b);
    }

    /* a busted player inside their rebuy window: take it (b.skip = no thanks) */
    async function rebuy(b: Any) {
        const code = cleanCode(b.code);
        const r = await mutate(code, async (st: Any) => {
            if (st.status !== 'playing') throw new Fail(409, 'the game is not running');
            if (isT(st)) return tRebuy(st, await entrantOf(st, b.key), !b.skip);
            const s = await seatOf(st, b.key);
            const S = structOf(st);
            const p = st.players[s];
            if (!S || !S.rebuy) throw new Fail(409, 'this table has no rebuys');
            if (!p.bust || !p.bust.can || p.bust.declined) throw new Fail(409, 'there’s no rebuy for you to take');
            if (now() >= p.bust.until) throw new Fail(409, 'the rebuy window has closed');
            if (b.skip) {
                p.bust.declined = true;
            } else {
                E.rebuy(st.engine, s, S.rebuy.chips);          // play chips, nothing else
                p.rebuys = (p.rebuys || 0) + 1;
                p.bust = null;
                p.timeouts = 0;
                p.sittingOut = false;
            }
            settle(st);
            return true;
        });
        return viewFor(r.st, b);
    }

    /* the one-time top-up, during the level after the rebuy period */
    async function addon(b: Any) {
        const code = cleanCode(b.code);
        const r = await mutate(code, async (st: Any) => {
            if (st.status !== 'playing') throw new Fail(409, 'the game is not running');
            if (isT(st)) return tAddon(st, await entrantOf(st, b.key));
            const s = await seatOf(st, b.key);
            const S = structOf(st);
            const p = st.players[s];
            const seat = st.engine.seats[s];
            if (!S || !S.addon) throw new Fail(409, 'this table has no add-on');
            if (!PS.addonOpen(S, PS.at(S, elapsedOf(st)).index)) throw new Fail(409, 'the add-on isn’t open right now');
            if (p.addon) throw new Fail(409, 'you’ve already taken the add-on');
            if (!seat || seat.out || p.bust) throw new Fail(409, 'you’re not in the game');
            p.addon = true;
            const h = st.engine.hand;
            /* in a hand that's still running: added when it ends */
            if (h && !h.result && h.dealt[s] && !h.folded[s]) p.addonDue = S.addon.chips;
            else seat.stack += S.addon.chips;
            settle(st);
            return true;
        });
        return viewFor(r.st, b);
    }

    async function act(b: Any) {
        const code = cleanCode(b.code);
        const type = String(b.type || '');
        if (!['fold', 'check', 'call', 'raise'].includes(type)) throw new Fail(400, 'unknown move');
        const r = await mutate(code, async (st: Any) => {
            if (st.status !== 'playing') throw new Fail(409, 'the game is not running');
            if (isT(st)) return tAct(st, await entrantOf(st, b.key), b, type);
            const s = await seatOf(st, b.key);
            /* a move after the clock ran out is too late — but the auto-move
               that replaced it still has to be saved, so report it, don't throw.
               (Heads-up, the big blind's auto-check deals the flop and it's the
               same player's turn again: the late click still doesn't count.) */
            const h0 = st.engine.hand;
            const wasMine = !!h0 && !h0.result && h0.toAct === s;
            const was = wasMine ? h0.log.length : 0;
            const moved = settle(st);
            const h = st.engine.hand;
            const tookMine = wasMine && h === h0 && h.log.slice(was).some((x: Any) => x.auto && x.seat === s);
            if (!h || h.result || h.toAct !== s || tookMine) {
                if (moved) return { late: true };
                throw new Fail(409, 'it is not your turn');
            }
            if (b.hand !== undefined && Number(b.hand) !== h.no) throw new Fail(409, 'that hand is over');
            try {
                E.act(st.engine, s, type === 'raise' ? { type, to: Number(b.to) } : { type });
            } catch (e) {
                throw new Fail(400, (e as Error).message);
            }
            st.players[s].timeouts = 0;
            spendBank(st, s);
            afterMove(st);
            settle(st);
            return true;
        });
        if (r.out && r.out.late) throw new Fail(409, 'your time ran out, so the dealer checked or folded for you');
        return viewFor(r.st, b);
    }

    async function back(b: Any) {
        const code = cleanCode(b.code);
        const r = await mutate(code, async (st: Any) => {
            if (isT(st)) {
                const e = st.entrants[await entrantOf(st, b.key)];
                if (!e.sittingOut && !e.timeouts) return false;
                e.sittingOut = false;
                e.timeouts = 0;
                return true;
            }
            const s = await seatOf(st, b.key);
            if (!st.players[s].sittingOut && !st.players[s].timeouts) return false;
            st.players[s].sittingOut = false;
            st.players[s].timeouts = 0;
            return true;
        });
        return viewFor(r.st, b);
    }

    async function tick(b: Any) {
        const code = cleanCode(b.code);
        const r = await mutate(code, (st: Any) => (isT(st) ? tSettle(st) : settle(st)) ? true : false);
        return Object.assign({ changed: r.saved }, viewFor(r.st, b));
    }

    async function me(b: Any) {
        const code = cleanCode(b.code);
        const row = await load(code);
        const st = row.state;
        if (isT(st)) return tMe(st, await entrantOf(st, b.key));
        const s = await seatOf(st, b.key);
        const h = st.engine && st.engine.hand;
        return {
            seat: s,
            host: st.host === s,
            hand: h ? h.no : 0,
            cards: h && h.dealt[s] ? h.holes[s] : null
        };
    }

    async function state(b: Any) {
        const row = await load(cleanCode(b.code));
        row.state.version = row.version;
        return viewFor(row.state, b);
    }

    /* ======================================================
       Tournaments: one link, several tables, down to a final one
       ====================================================== */

    function isT(st: Any) { return !!st && st.kind === 'tournament'; }
    /* seats round each of this tournament's tables (one that started before tables of nine: 6) */
    function seatsOf(st: Any) { return st.tseats || T_SEATS; }
    /* where n players sit at the start, spread round a table of size seats */
    function slotsFor(size: number, n: number) { return size === T_SEATS ? (SLOTS[n] || SLOTS[6]) : Array.from({ length: n }, (_, k) => Math.round(k * size / n)); }
    function spreadOf(size: number) { return size === T_SEATS ? T_SPREAD : T_SPREAD9; }
    function levelMsOf(st: Any) { const S = structOf(st); return S ? S.levelMs : SPEED_MIN[st.settings.speed] * 60000; }
    function seatAlive(seat: Any) { return !!seat && !seat.out && seat.stack > 0; }
    function entrantNo(seat: Any) { return Number(String(seat.id).slice(1)); }

    async function entrantOf(st: Any, key: unknown): Promise<number> {
        if (typeof key !== 'string' || key.length < 16) throw new Fail(401, 'not signed up for this tournament');
        const h = await hash(key);
        const i = st.entrants.findIndex((e: Any) => e && e.keyHash === h);
        if (i < 0) throw new Fail(401, 'not signed up for this tournament');
        return i;
    }

    /* chips an entrant holds right now: at a seat, or carried between tables */
    function stackOf(st: Any, e: Any) {
        if (!e || e.place > 1) return 0;
        if (e.moving) return e.carry || 0;
        const T = st.tables[e.table];
        const seat = T && e.seat >= 0 ? T.engine.seats[e.seat] : null;
        return seat ? seat.stack : 0;
    }

    /* the next moment any table (or a rebuy window) needs a tick; 0 = none */
    function tWake(st: Any) {
        if (st.status !== 'playing') return 0;
        let w = Infinity;
        st.tables.forEach((T: Any) => { const x = tableWake(st, T); if (x) w = Math.min(w, x); });
        const b = bustWake(st);
        if (b) w = Math.min(w, b);
        return w === Infinity ? 0 : w;
    }

    /* the next moment one table needs a tick (a turn running out, the next hand, a break ending); 0 = none */
    function tableWake(st: Any, T: Any) {
        if (st.status !== 'playing' || T.closed || T.idle) return 0;
        const h = T.engine.hand;
        if (h && !h.result) return T.deadline || now();
        const S = structOf(st);
        const c = S ? PS.at(S, elapsedOf(st)) : null;
        const holdEnd = paused(st) ? Infinity : (c && c.inBreak ? playAt(st, c.end) : 0);
        const due = h && h.result ? T.resultAt + waitOf(h) : now();
        const w = holdEnd && now() >= due ? holdEnd : due;
        return w === Infinity ? 0 : w;
    }

    /* the next rebuy window to close; 0 = none */
    function bustWake(st: Any) {
        if (st.status !== 'playing') return 0;
        let w = Infinity;
        (st.busts || []).forEach((ei: number) => {
            const b = st.entrants[ei] && st.entrants[ei].bust;
            if (b && b.can && !b.declined) w = Math.min(w, b.until);
        });
        return w === Infinity ? 0 : w;
    }

    /* chips as they stood when the hand began, so the tournament row stays the same through a hand */
    function chipsOf(st: Any, e: Any) {
        if (!e || e.place > 1) return 0;
        if (e.moving) return e.carry || 0;
        const T = st.tables[e.table];
        const seat = T && e.seat >= 0 ? T.engine.seats[e.seat] : null;
        if (!seat) return 0;
        const h = T.engine.hand;
        return seat.stack + (h && !h.result && h.dealt[e.seat] ? h.total[e.seat] : 0);
    }

    /* the slim tournament (pk_public when split): no table views, nothing that moves with every bet */
    function tTour(st: Any) {
        const adv = !!st.settings.adv;
        return {
            kind: 'tournament',
            split: true,
            code: st.code,
            status: st.status,
            settings: st.settings,
            host: st.host,
            entrants: st.entrants.map((e: Any) => e && Object.assign({
                name: e.name,
                avatar: e.avatar,
                image: e.image || null,
                whale: e.avatar && e.avatar.kind === 'og' ? e.avatar.id : 0,
                sittingOut: !!e.sittingOut,
                table: e.table,
                seat: e.moving ? -1 : e.seat,
                moving: !!e.moving,
                place: e.place || 0,
                stack: chipsOf(st, e)
            }, adv ? { rebuys: e.rebuys || 0, addon: !!e.addon, bust: bustInfo(e.bust), bank: e.bank || 0, late: !!e.late } : {})),
            tables: st.tables.map((T: Any, i: number) => ({ no: i + 1, closed: !!T.closed, final: !!T.final, idle: !!T.idle, waiting: T.pending.length })),
            moves: (st.moves || []).slice(-12),
            startedAt: st.startedAt || 0,
            finishedAt: st.finishedAt || 0,
            winner: st.winner === undefined ? -1 : st.winner,
            clock: { pausedAt: (st.clock && st.clock.pausedAt) || 0, pausedMs: (st.clock && st.clock.pausedMs) || 0 },
            wake: bustWake(st),
            levelMs: levelMsOf(st),
            turnMs: turnMsOf(st)
        };
    }

    /* one table of a split tournament (its row in pk_public_tables) */
    function tRow(st: Any, i: number) {
        const T = st.tables[i];
        let table = null;
        if (!T.closed) {
            table = E.view(T.engine, -1);
            if (table.hand) table.hand.log = table.hand.log.slice(-T_LOG_TAIL);
        }
        return {
            kind: 'table', no: i + 1, closed: !!T.closed, final: !!T.final, idle: !!T.idle, deadline: T.deadline || 0,
            deadlineFrom: T.deadlineFrom || 0, bankSeat: T.bankSeat === undefined ? -1 : T.bankSeat,
            resultAt: T.resultAt || 0, waiting: T.pending.length, wake: tableWake(st, T), table
        };
    }

    function stamp(st: Any, part: Any) { return Object.assign({ code: st.code, version: st.version, now: now() }, part); }

    /* what an answer carries: the public view; for a split tournament, a page that asks
       (split: 1) gets the slim tournament and the table it watches (watch: <table no>) */
    function viewFor(st: Any, b: Any) {
        if (!isT(st) || !st.split || !b || !b.split) return { table: publicView(st) };
        const w = Number(b.watch) - 1;
        return { table: stamp(st, tTour(st)), at: Number.isInteger(w) && w >= 0 && w < st.tables.length ? stamp(st, tRow(st, w)) : null };
    }

    /* JSON with every object's keys sorted: a part reads the same whether its state was just made or came back from the database (jsonb keeps its own key order) */
    function canon(v: Any): string {
        if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
        if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
        return '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
    }

    /* a short fingerprint of a public part, to write only the parts that changed */
    function sumOf(text: string) {
        let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
        for (let i = 0; i < text.length; i++) {
            const ch = text.charCodeAt(i);
            h1 = Math.imul(h1 ^ ch, 2654435761);
            h2 = Math.imul(h2 ^ ch, 1597334677);
        }
        h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
        h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
        return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36) + ':' + text.length;
    }

    function tPublic(st: Any) {
        const adv = !!st.settings.adv;
        return {
            kind: 'tournament',
            code: st.code,
            version: st.version,
            now: now(),
            status: st.status,
            settings: st.settings,
            host: st.host,
            entrants: st.entrants.map((e: Any) => e && Object.assign({
                name: e.name,
                avatar: e.avatar,
                image: e.image || null,
                whale: e.avatar && e.avatar.kind === 'og' ? e.avatar.id : 0,
                sittingOut: !!e.sittingOut,
                table: e.table,
                seat: e.moving ? -1 : e.seat,
                moving: !!e.moving,
                place: e.place || 0,
                stack: stackOf(st, e)
            }, adv ? { rebuys: e.rebuys || 0, addon: !!e.addon, bust: bustInfo(e.bust), bank: e.bank || 0, late: !!e.late } : {})),
            tables: st.tables.map((T: Any, i: number) => {
                let table = null;
                if (!T.closed) {
                    table = E.view(T.engine, -1);
                    if (table.hand) table.hand.log = table.hand.log.slice(-T_LOG_TAIL);
                }
                return {
                    no: i + 1, closed: !!T.closed, final: !!T.final, idle: !!T.idle, deadline: T.deadline || 0,
                    deadlineFrom: T.deadlineFrom || 0, bankSeat: T.bankSeat === undefined ? -1 : T.bankSeat,
                    resultAt: T.resultAt || 0, waiting: T.pending.length, table
                };
            }),
            moves: (st.moves || []).slice(-12),
            startedAt: st.startedAt || 0,
            finishedAt: st.finishedAt || 0,
            winner: st.winner === undefined ? -1 : st.winner,
            clock: { pausedAt: (st.clock && st.clock.pausedAt) || 0, pausedMs: (st.clock && st.clock.pausedMs) || 0 },
            wake: tWake(st),
            levelMs: levelMsOf(st),
            turnMs: turnMsOf(st),
            ...(st.split ? { split: true } : {})
        };
    }

    async function tCreate(b: Any) {
        const s = cleanSettings(b);
        const settings: Any = { chips: s.chips, speed: s.speed, max: T_MAX };
        if (s.adv) settings.adv = s.adv;
        const name = cleanName(b.name);
        const avatar = cleanAvatar(b);
        const image = await avatarImage(avatar);
        const key = newKey();
        const entrants = [{ name, avatar, image, keyHash: await hash(key), timeouts: 0, sittingOut: false, table: -1, seat: -1, place: 0 }];
        await db.rpc('pk_cleanup', {});
        for (let attempt = 0; attempt < 6; attempt++) {
            const code = newCode();
            const st = {
                code, version: 1, kind: 'tournament', status: 'waiting', settings, host: 0,
                entrants, tables: [], moves: [], createdAt: now(), startedAt: 0, finishedAt: 0
            };
            const { data, error } = await db.rpc('pk_create', { p_code: code, p_state: st, p_public: publicView(st) });
            if (error) throw new Fail(500, 'could not open a tournament');
            if (scalar(data) === true) return { code, seat: -1, entrant: 0, key, table: publicView(st) };
        }
        throw new Fail(500, 'could not find a free code — try again');
    }

    function tJoin(st: Any, who: Any) {
        const lower = who.name.toLowerCase();
        if (st.entrants.some((e: Any) => e && e.name.toLowerCase() === lower)) throw new Fail(409, 'someone in this tournament already uses that name');
        if (st.entrants.filter(Boolean).length >= st.settings.max) throw new Fail(409, 'this tournament is full (' + st.settings.max + ' players)');
        const e = { name: who.name, avatar: who.avatar, image: who.image, keyHash: who.keyHash, timeouts: 0, sittingOut: false, table: -1, seat: -1, place: 0 };
        /* reuse a slot someone left, so everyone else keeps their number */
        let i = st.entrants.findIndex((x: Any) => !x);
        if (i < 0) { i = st.entrants.length; st.entrants.push(e); } else st.entrants[i] = e;
        return i;
    }

    function tLeave(st: Any, i: number) {
        st.entrants[i] = null;
        if (st.host === i) {
            const next = st.entrants.findIndex((e: Any) => e);
            if (next < 0) st.status = 'closed';
            else st.host = next;
        }
        return true;
    }

    function tStart(st: Any, i: number) {
        if (st.host !== i) throw new Fail(403, 'only the host can start the tournament');
        if (st.status !== 'waiting') throw new Fail(409, 'this tournament has already started');
        const who = st.entrants.map((e: Any, k: number) => e ? k : -1).filter((k: number) => k >= 0);
        if (who.length < 2) throw new Fail(409, 'wait for at least one more player');
        /* the draw: shuffle, then deal players round the tables so sizes differ by one at most */
        for (let k = who.length - 1; k > 0; k--) {
            const j = E.secureBelow(k + 1);
            const t = who[k]; who[k] = who[j]; who[j] = t;
        }
        /* advanced: the structure is worked out now, for everyone signed up, and locked */
        const S = st.settings.adv ? PS.build(st.settings.adv, who.length, 'online') : null;
        if (S) {
            st.settings.structure = S;
            st.busts = [];
            who.forEach((k: number) => { const e = st.entrants[k]; e.bank = S.bankMs; e.rebuys = 0; });
        }
        const chips = S ? S.chips : st.settings.chips;
        const size = who.length <= T_SEATS ? T_SEATS : T_BIG;
        st.tseats = size;
        const n = Math.ceil(who.length / size);
        const groups: number[][] = Array.from({ length: n }, () => []);
        who.forEach((k: number, idx: number) => groups[idx % n].push(k));
        st.tables = groups.map((g: number[], t: number) => {
            const slots = slotsFor(size, g.length);
            const seats: Any[] = new Array(size).fill(null);
            g.forEach((k: number, j: number) => {
                const e = st.entrants[k];
                seats[slots[j]] = { id: 'e' + k, name: e.name, stack: chips };
                e.table = t;
                e.seat = slots[j];
            });
            return { engine: E.createTable(seats), deadline: 0, resultAt: 0, resultHand: 0, scoredHand: 0, closed: false, final: n === 1, pending: [] };
        });
        if (n > 1) st.split = true;
        st.status = 'playing';
        st.startedAt = now();
        st.clock = { pausedAt: 0, pausedMs: 0 };
        tSettle(st);
        return true;
    }

    function tAfterMove(st: Any, T: Any) {
        const h = T.engine.hand;
        T.bankSeat = -1;
        if (h.result) {
            if (T.resultHand !== h.no) { T.resultAt = now(); T.resultHand = h.no; }
            T.deadline = 0;
            T.deadlineFrom = 0;
        } else {
            T.deadline = now() + turnMsOf(st);
            T.deadlineFrom = now();
        }
    }

    /* a table for players who arrive when every table is full (late registration, rebuys) */
    function newTable(st: Any) {
        st.tables.push({ engine: E.createTable(new Array(seatsOf(st)).fill(null)), deadline: 0, resultAt: 0, resultHand: 0, scoredHand: 0, closed: false, final: false, pending: [] });
        if (st.tables.length > 1) st.split = true;
        return st.tables.length - 1;
    }

    /* where an arriving player sits: their own table if it has room, else the shortest */
    function arrivalTable(st: Any, prefer: number) {
        const T = st.tables[prefer];
        if (T && !T.closed && countAt(st, prefer) < seatsOf(st)) return prefer;
        const to = shortest(st, -1);
        return to >= 0 ? to : newTable(st);
    }

    /* the bust queue, front first: a window that closed (or a "no thanks")
       is out, in the order they busted. Then: is it over? */
    function tResolve(st: Any) {
        if (!st.busts || !st.busts.length) return false;
        let changed = false;
        while (st.busts.length) {
            const ei = st.busts[0];
            const e = st.entrants[ei];
            const b = e && e.bust;
            if (b && b.can && !b.declined && now() < b.until) break;
            st.busts.shift();
            if (!e) continue;
            e.place = st.entrants.filter((x: Any) => x && !x.place).length;
            e.bust = null;
            e.seat = -1;
            changed = true;
        }
        if (changed) tFinishIfDone(st);
        return changed;
    }

    function tFinishIfDone(st: Any) {
        if (st.busts && st.busts.length) return;          // someone may still buy back in
        const left = st.entrants.map((e: Any, k: number) => e && !e.place ? k : -1).filter((k: number) => k >= 0);
        if (left.length <= 1) {
            if (left.length === 1) { st.entrants[left[0]].place = 1; st.winner = left[0]; }
            st.status = 'finished';
            st.finishedAt = now();
            st.tables.forEach((x: Any) => { x.deadline = 0; });
        }
    }

    function tLateJoin(st: Any, who: Any) {
        const S = structOf(st);
        const i = tJoin(st, who);
        const e = st.entrants[i];
        Object.assign(e, { bank: S.bankMs, rebuys: 0, late: true });
        /* the field just grew: anyone already out finishes one place lower */
        st.entrants.forEach((x: Any) => { if (x && x.place) x.place++; });
        moveTo(st, i, S.chips, arrivalTable(st, -1), -1);
        tSettle(st);
        return i;
    }

    function tRebuy(st: Any, i: number, take: boolean) {
        const S = structOf(st);
        const e = st.entrants[i];
        if (!S || !S.rebuy) throw new Fail(409, 'this tournament has no rebuys');
        if (!e.bust || !e.bust.can || e.bust.declined) throw new Fail(409, 'there’s no rebuy for you to take');
        if (now() >= e.bust.until) throw new Fail(409, 'the rebuy window has closed');
        if (!take) {
            e.bust.declined = true;
        } else {
            st.busts = st.busts.filter((x: number) => x !== i);
            e.bust = null;
            e.rebuys = (e.rebuys || 0) + 1;
            e.timeouts = 0;
            e.sittingOut = false;
            moveTo(st, i, S.rebuy.chips, arrivalTable(st, e.table), e.table);   // play chips, nothing else
        }
        tResolve(st);
        tSettle(st);
        return true;
    }

    function tAddon(st: Any, i: number) {
        const S = structOf(st);
        const e = st.entrants[i];
        if (!S || !S.addon) throw new Fail(409, 'this tournament has no add-on');
        if (!PS.addonOpen(S, PS.at(S, elapsedOf(st)).index)) throw new Fail(409, 'the add-on isn’t open right now');
        if (e.addon) throw new Fail(409, 'you’ve already taken the add-on');
        if (e.place || e.bust) throw new Fail(409, 'you’re not in the tournament');
        e.addon = true;
        const T = e.table >= 0 ? st.tables[e.table] : null;
        const h = T && T.engine.hand;
        if (e.moving) e.carry = (e.carry || 0) + S.addon.chips;
        else if (h && !h.result && e.seat >= 0 && h.dealt[e.seat] && !h.folded[e.seat]) e.addonDue = S.addon.chips;   // after this hand
        else if (T && e.seat >= 0 && T.engine.seats[e.seat]) T.engine.seats[e.seat].stack += S.addon.chips;
        else e.addonDue = S.addon.chips;
        tSettle(st);
        return true;
    }

    /* busts at table i: finishing places across the whole tournament.
       Whoever started the hand with more finishes higher. */
    function tScore(st: Any, i: number) {
        const T = st.tables[i];
        const t = T.engine;
        const h = t.hand;
        const busted: number[] = [];
        for (let s = 0; s < t.seats.length; s++) {
            const seat = t.seats[s];
            if (h.dealt[s] && seat && seat.stack === 0) busted.push(s);
        }
        if (!busted.length) return;
        busted.sort((a, b) => h.total[a] - h.total[b]);
        /* with rebuys: everyone busted joins the queue; those still inside the
           rebuy period (with rebuys left) get a window, the rest go straight
           through it — in order, so places stay right if someone buys back */
        const S = structOf(st);
        if (S && S.rebuy) {
            const c = PS.at(S, elapsedOf(st));
            busted.forEach((s) => {
                const ei = entrantNo(t.seats[s]);
                const e = st.entrants[ei];
                const can = PS.rebuyOpen(S, c.index) && (e.rebuys || 0) < S.rebuy.max;
                e.bust = { until: can ? now() + REBUY_MS : 0, can, declined: false };
                e.addonDue = 0;
                e.seat = -1;
                st.busts.push(ei);
            });
            tResolve(st);
            return;
        }
        const alive = st.entrants.filter((e: Any) => e && !e.place).length;
        busted.forEach((s, k) => {
            const e = st.entrants[entrantNo(t.seats[s])];
            e.place = alive - k;
            e.seat = -1;
        });
        tFinishIfDone(st);
    }

    function countAt(st: Any, j: number) {
        const T = st.tables[j];
        let c = T.pending.length;
        /* everyone sitting there who hasn't busted: someone all-in mid-hand has no chips in front of them but still holds the seat */
        for (let s = 0; s < T.engine.seats.length; s++) { const seat = T.engine.seats[s]; if (seat && !seat.out) c++; }
        return c;
    }

    /* who would post the big blind in this table's next hand */
    function nextBigBlind(t: Any) {
        const ok = (s: number) => seatAlive(t.seats[s]);
        const n = t.seats.length;
        const next = (from: number) => {
            for (let k = 1; k <= n; k++) { const s = ((from + k) % n + n) % n; if (ok(s)) return s; }
            return -1;
        };
        let alive = 0;
        for (let s = 0; s < n; s++) if (ok(s)) alive++;
        const btn = next(t.button);
        const sb = alive === 2 ? btn : next(btn);
        return next(sb);
    }

    function moveTo(st: Any, ei: number, stack: number, to: number, from: number) {
        const e = st.entrants[ei];
        e.carry = stack;
        e.table = to;
        e.seat = -1;
        e.moving = true;
        st.tables[to].pending.push(ei);
        st.moves = (st.moves || []).concat([{ e: ei, from: from + 1, to: to + 1, at: now() }]).slice(-30);
    }

    /* the open table (other than i) with the fewest players and room left */
    function shortest(st: Any, i: number) {
        let best = -1;
        st.tables.forEach((T: Any, j: number) => {
            if (j === i || T.closed || countAt(st, j) >= seatsOf(st)) return;
            if (best < 0 || countAt(st, j) < countAt(st, best)) best = j;
        });
        return best;
    }

    function tRebalance(st: Any, i: number) {
        const open = st.tables.map((T: Any, j: number) => T.closed ? -1 : j).filter((j: number) => j >= 0);
        if (open.length <= 1) return false;
        const T = st.tables[i];
        const t = T.engine;
        const total = open.reduce((a: number, j: number) => a + countAt(st, j), 0);
        if (open.length > Math.ceil(total / seatsOf(st))) {
            /* everyone fits round one table fewer: the shortest table breaks (ties: the highest number) */
            const smallest = open.slice().sort((a: number, b: number) => countAt(st, a) - countAt(st, b) || b - a)[0];
            if (smallest !== i) return false;
            const going: Any[] = [];
            for (let s = 0; s < t.seats.length; s++) {
                if (seatAlive(t.seats[s])) going.push([entrantNo(t.seats[s]), t.seats[s].stack]);
                t.seats[s] = null;
            }
            T.pending.forEach((ei: number) => going.push([ei, st.entrants[ei].carry]));
            T.pending = [];
            T.closed = true;
            T.deadline = 0;
            going.forEach((g: Any) => {
                const to = shortest(st, i);
                if (to >= 0) moveTo(st, g[0], g[1], to, i);
            });
            return true;
        }
        /* evening up: this table sends players while it has two or more than the shortest */
        let changed = false;
        for (let guard = 0; guard < seatsOf(st); guard++) {
            const to = shortest(st, i);
            if (to < 0 || countAt(st, i) - countAt(st, to) < 2) break;
            const s = nextBigBlind(t);
            if (s < 0) break;
            const ei = entrantNo(t.seats[s]);
            const stack = t.seats[s].stack;
            t.seats[s] = null;
            moveTo(st, ei, stack, to, i);
            changed = true;
        }
        return changed;
    }

    /* between two of table i's hands: clear busted seats, even the
       tables up, then sit down whoever was moved here */
    function tBetween(st: Any, i: number) {
        const T = st.tables[i];
        const t = T.engine;
        let changed = false;
        for (let s = 0; s < t.seats.length; s++) {
            const seat = t.seats[s];
            if (seat && (seat.out || seat.stack <= 0)) { t.seats[s] = null; changed = true; }
        }
        if (tRebalance(st, i)) changed = true;
        if (T.closed) return true;
        while (T.pending.length) {
            const s = spreadOf(t.seats.length).find((x) => !t.seats[x]);
            if (s === undefined) break;
            const ei = T.pending.shift();
            const e = st.entrants[ei];
            t.seats[s] = { id: 'e' + ei, name: e.name, stack: e.carry, out: false };
            e.seat = s;
            e.satAfter = t.hand ? t.hand.no : 0;             // that hand's cards were someone else's (see tMe)
            e.carry = 0;
            e.moving = false;
            changed = true;
        }
        /* add-ons taken during the last hand */
        for (let s = 0; s < t.seats.length; s++) {
            const seat = t.seats[s];
            const e = seat && st.entrants[entrantNo(seat)];
            if (e && e.addonDue && !seat.out && seat.stack > 0) { seat.stack += e.addonDue; e.addonDue = 0; changed = true; }
        }
        const open = st.tables.filter((x: Any) => !x.closed).length;
        if (open === 1 && !T.final) { T.final = true; changed = true; }
        else if (open > 1 && T.final) { T.final = false; changed = true; }   // a table opened for late players
        return changed;
    }

    /* add-on chips waiting for a player at table i arrive as the hand ends —
       before busts are counted, so chips on their way mean you're not out */
    function tRescue(st: Any, i: number) {
        const t = st.tables[i].engine;
        for (let s = 0; s < t.seats.length; s++) {
            const seat = t.seats[s];
            const e = seat && st.entrants[entrantNo(seat)];
            if (!e || !e.addonDue) continue;
            if (seat.out) {                                  // the engine had just marked them out
                seat.out = false;
                delete seat.place;
                t.places = t.places.filter((x: number) => x !== s);
            }
            seat.stack += e.addonDue;
            e.addonDue = 0;
        }
    }

    function tSettleTable(st: Any, i: number) {
        const T = st.tables[i];
        if (T.closed) return false;
        const t = T.engine;
        let changed = false;
        for (let guard = 0; guard < 300 && st.status === 'playing'; guard++) {
            const h = t.hand;
            if (!h || h.result) {
                if (h && h.result) {
                    if (T.scoredHand !== h.no) {
                        T.scoredHand = h.no;
                        tRescue(st, i);
                        tScore(st, i);
                        changed = true;
                        if (st.status !== 'playing') break;
                    }
                    const wait = h.result.showdown ? SHOWDOWN_MS : RESULT_MS;
                    if (now() < T.resultAt + wait) break;
                }
                if (tBetween(st, i)) changed = true;
                if (T.closed) break;
                let alive = 0;
                for (let s = 0; s < t.seats.length; s++) if (seatAlive(t.seats[s])) alive++;
                if (alive < 2) {                             // waiting for players to be moved here
                    if (!T.idle) { T.idle = true; changed = true; }
                    break;
                }
                if (T.idle) { T.idle = false; changed = true; }
                if (paused(st)) break;                       // the host stopped the clock
                const S = structOf(st);
                if (S) {
                    const c = PS.at(S, elapsedOf(st));
                    if (c.inBreak) break;                    // nobody deals in a break
                    t.levelIndex = c.index;
                    t.level = S.levels[c.index];
                    t.anteType = S.anteType;
                } else {
                    t.levelIndex = Math.floor(elapsedOf(st) / levelMsOf(st));
                }
                t.finished = false;
                E.startHand(t);                              // a secure shuffle, no seed
                changed = true;
                tAfterMove(st, T);
                continue;
            }
            const s = h.toAct;
            const e = st.entrants[entrantNo(t.seats[s])];
            const late = now() >= T.deadline;
            /* out of time with seconds in the bank: the bank starts running */
            if (late && structOf(st) && !e.sittingOut && (e.bank || 0) > 0 && T.bankSeat !== s) {
                T.bankSeat = s;
                T.deadlineFrom = T.deadline;
                T.deadline += e.bank;
                changed = true;
                continue;
            }
            if (!e.sittingOut && !late) break;
            const L = E.legal(t, s);
            const at = h.log.length;
            E.act(t, s, L.canCheck ? { type: 'check' } : { type: 'fold' });
            if (h.log[at]) h.log[at].auto = true;
            if (late && T.bankSeat === s) e.bank = 0;
            if (late && !e.sittingOut) {
                e.timeouts = (e.timeouts || 0) + 1;
                if (e.timeouts >= 2) e.sittingOut = true;
            }
            tAfterMove(st, T);
            changed = true;
        }
        return changed;
    }

    /* run everything due at every table; a move can wake another table, so go round again */
    function tSettle(st: Any) {
        if (st.status !== 'playing') return false;
        let changed = false;
        if (tResolve(st)) changed = true;                     // rebuy windows that closed
        for (let pass = 0; pass < 4 && st.status === 'playing'; pass++) {
            let any = false;
            for (let i = 0; i < st.tables.length && st.status === 'playing'; i++) if (tSettleTable(st, i)) any = true;
            if (!any) break;
            changed = true;
        }
        return changed;
    }

    function tAct(st: Any, i: number, b: Any, type: string) {
        const e = st.entrants[i];
        const T0 = e.table >= 0 && !e.moving ? st.tables[e.table] : null;
        const h0 = T0 && T0.engine.hand;
        const wasMine = !!h0 && !h0.result && e.seat >= 0 && h0.toAct === e.seat;
        const was = wasMine ? h0.log.length : 0;
        const moved = tSettle(st);
        const T = e.table >= 0 ? st.tables[e.table] : null;
        const h = T && T.engine.hand;
        /* the dealer already moved for this player (their time ran out) */
        const tookMine = wasMine && h === h0 && h.log.slice(was).some((x: Any) => x.auto && x.seat === e.seat);
        if (e.place || e.moving || !h || h.result || h.toAct !== e.seat || tookMine) {
            if (moved) return { late: true };
            throw new Fail(409, e.place ? 'you’re out of this tournament' : 'it is not your turn');
        }
        if (b.hand !== undefined && Number(b.hand) !== h.no) throw new Fail(409, 'that hand is over');
        if (b.table !== undefined && Number(b.table) !== e.table + 1) throw new Fail(409, 'you’ve been moved to another table');
        try {
            E.act(T.engine, e.seat, type === 'raise' ? { type, to: Number(b.to) } : { type });
        } catch (err) {
            throw new Fail(400, (err as Error).message);
        }
        e.timeouts = 0;
        if (T.bankSeat === e.seat) e.bank = Math.max(0, (e.bank || 0) - Math.max(0, now() - T.deadlineFrom));
        tAfterMove(st, T);
        tSettle(st);
        return true;
    }

    function tMe(st: Any, i: number) {
        const e = st.entrants[i];
        const T = e.table >= 0 && !e.moving && !e.place ? st.tables[e.table] : null;
        const h = T && T.engine.hand;
        /* just moved here, no hand dealt since: the last hand's cards at this seat belong to whoever sat here before */
        const mine = !!h && e.seat >= 0 && h.dealt[e.seat] && h.no > (e.satAfter || 0);
        return {
            entrant: i,
            host: st.host === i,
            table: e.table >= 0 ? e.table + 1 : 0,
            seat: T ? e.seat : -1,
            moving: !!e.moving,
            place: e.place || 0,
            hand: h ? h.no : 0,
            cards: mine ? h.holes[e.seat] : null
        };
    }

    /* A page loaded before tables of nine (it doesn't send lounge: 2) can't draw one, so once such a
       tournament has started it is told to reload. Its poll shows a 404's text and stops; its seat
       lookup gets a 409, because on a 404 there it would forget the seat key it needs after the reload.
       Lobbies, 2–6 player tournaments and normal tables carry on as before for it. Today's page skips this read. */
    const RELOAD = 'The Cigar Lounge has been updated for bigger tournaments: reload this page to keep playing (your seat is kept).';
    async function oldPage(b: Any) {
        const st = (await load(cleanCode(b.code))).state;
        if (!isT(st) || seatsOf(st) <= T_SEATS) return;
        throw new Fail(b.action === 'state' ? 404 : 409, RELOAD);
    }

    const ACTIONS: Record<string, (b: Any) => Promise<unknown>> = {
        wallet, legend, create, join, leave, start, act, back, tick, me, state,
        settings: changeSettings, pause, rebuy, addon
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
        const fn = ACTIONS[body && body.action];
        if (!fn) return reply(400, { error: 'unknown action' });
        try {
            if (body.code && !(Number(body.lounge) >= 2)) await oldPage(body);
            return reply(200, await fn(body));
        } catch (e) {
            if (e instanceof Fail) return reply(e.status, { error: e.message });
            console.error(e);
            return reply(500, { error: 'something went wrong' });
        }
    };
}

/* one OG whale's metadata from IPFS: the first gateway that answers */
async function ipfsMeta(id: number): Promise<Any> {
    for (const g of META_GATEWAYS) {
        try {
            const res = await fetch(g + META_CID + '/' + id, { signal: AbortSignal.timeout(6000) });
            if (!res.ok) continue;
            return await res.json();
        } catch { /* the next gateway */ }
    }
    return null;
}

/* OpenSea's API, with the key from the function's secrets. The key never
   leaves the server: browsers only ever talk to this function. */
async function openseaGet(path: string): Promise<Any> {
    const key = Deno.env.get('OPENSEA_API_KEY');
    if (!key) throw new Error('no OpenSea key configured');
    const res = await fetch('https://api.opensea.io' + path, {
        headers: { 'x-api-key': key, accept: 'application/json' },
        signal: AbortSignal.timeout(10000)
    });
    if (res.status === 404) return { nfts: [], nft: null };
    if (!res.ok) throw new Error('OpenSea ' + res.status);
    return await res.json();
}
