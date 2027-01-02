// ============================================================
// whale-world handler: the gate of Whale World, for OG whale
// holders only, and their usernames.
//
// Whoever has the holder role in the SSoW Discord may come in. The
// server's own bot gives that role to people whose OG whale it has
// checked.
//
// The owner has a switch (admin_check). Off: players type the number of
// their whale in, and it counts as "not verified". On: only whales in
// wallets that the player has proven to be theirs count. For that they
// paste the address and put a code from us into their bio at OpenSea for
// a moment. Nobody connects a wallet or signs anything here.
//
// One endpoint, POST { action, ... }:
//   login     → { address, state, proof }: the page keeps the last two
//             and goes to that address, Discord's own page (discord.ts)
//   sign_in   { code, proof }: back from Discord → a key for this
//             device, for 7 days. Without the role: no_role.
//   enter     { key, whale? } → a ticket for your place in town. whale:
//             the number of your whale; it is kept. Without a whale and
//             a name nobody gets a ticket.
//   beat      { key, ticket } → every 5 minutes: "still here"
//   name      { key, name } → pick or change the name
//   wallet_code   { key, wallet } → the code for this wallet, for 15
//             minutes. It only works for this player
//   wallet_check  { key }: is it in the bio? Then the wallet is theirs,
//             and the code can go again
//   wallet_look   { key }: looks up which whales are in there now
//   wallet_drop   { key, wallet }
//   unseen    { key, unseen }: true: the others don't see your whale
//   report    { key, report }: a message from the chat, as the room has
//             sealed it for this player. It is kept for 30 days
//   sign_out  { key, everywhere? }: only here, or on all devices
//   admin_*   the admin page: see admin.ts
//
// One Discord account is one player. Discord is asked again for the
// role at the door, and every ten minutes in town: whoever lost it is
// out on all devices. When Discord doesn't answer, nobody new gets in,
// and its last answer counts for an hour.
//
// The whales in the wallets are looked up with the code, and again at the
// door and in town when the last look is an hour old: whoever sold the
// whale needs another one. When the indexer doesn't answer, its last
// answer goes on counting, for two days at the most.
//
// Nothing the page says about roles, names or the time is believed. Two
// players may walk with the same whale, but one wallet belongs to one
// player: whoever proved it last.
//
// While the owner's switch for it is on, enter, beat and unseen also
// answer `town`: { url, pass } for the room at Cloudflare where whales
// see each other (room.ts), only for players with a checked whale. The
// chat goes through there too, and has a switch of its own. The pass is sealed. What others get to see is the name, the badge and
// what the whale looks like.
//
// Every refusal has a short `why`. The page has its own words for it
// (world/gate.js). Discord names, Discord IDs, wallets and whale numbers
// never go out to other players. Keys, tickets and internet addresses reach the
// database only as fingerprints, and the token of Discord only locked
// with the key of the device.
// ============================================================

import { createAdmin } from './admin.ts';
import type { Discord } from './discord.ts';
import * as Names from './names.ts';
import type { Proof } from './proof.ts';
import { Away, Off } from './read.ts';
import { createRoom } from './room.ts';

// deno-lint-ignore no-explicit-any
type Any = any;
type Visit = { id: string; player: string; token: string; as: string; checked_at: number };
export type Fail = Error & { status: number; why: string; extra?: Record<string, unknown> };

/* The addresses of the site, and where Discord sends the players back to. Exactly the same ones are in the settings of the app at Discord,
   and, without the path, in HOMES of cloudflare/whale-town/wrangler.jsonc. */
const HOMES: Record<string, string> = {
    'https://whaleverse.xyz': 'https://whaleverse.xyz/world/',
    'https://ssow-fan-site.vercel.app': 'https://ssow-fan-site.vercel.app/world/',
    'https://phillipppppp.github.io': 'https://phillipppppp.github.io/ssow-fan-site/world/'
};

const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const VISIT_LASTS = 7 * DAY;                 // as long as a token of Discord
const AT_THE_DOOR = 2 * MINUTE, IN_TOWN = 10 * MINUTE;      // how old Discord's last answer about the role may be
const AWAY = HOUR;                           // and how old while Discord doesn't answer
const CODE_LASTS = 15 * MINUTE, WALLETS = 10;                // a code for the bio; wallets of one player
const LOOK = HOUR, LOOK_NOW = MINUTE;        // how old the last look into the wallets may be, at the door and in town, and when the player wants to see the newest
const TOO_OLD = 2 * DAY;                     // and how old while neither the indexer nor Ethereum answers
const LOOKING = 10000;                       // ms: after that we begin with no other wallet. One can take 20 seconds, and the page waits 45
const INDEXER = 40;                          // questions a minute. The indexer allows 60
const FLOOD = 240, FLOOD_ALL = 3000;         // requests a minute from one network, and from all; counted before the database is asked
const BODY = 8192;                           // bytes
/* How often: [so many times, in this time]. Everybody together, one player, and one network. A whole neighbourhood can share one
   network on the phone, and a stranger may want to keep others out: so what many people share is over soon, and one network never
   gets everything there is. A login that gets in gives back what it counted: only the others fill up the hour of a network.
   A check costs one question at OpenSea with our key, and all games of the site together may ask it 120 times a minute. The page
   looks again by itself, four times in a minute, and more often when somebody goes back and forth. Codes and looks cost the indexer
   some questions. The looks at the door and in town are ours: they are free for the player, so there is one in a minute.
   The order counts: see ww_count. When two are full, the one that lasts longer has to come first. */
type Who = 'all' | 'player' | 'network';
const LIMITS: Record<string, [who: Who, most: number, within: number][]> = {
    sign_in: [['all', 600, MINUTE], ['network', 20, MINUTE], ['network', 60, HOUR]],
    enter: [['player', 120, HOUR]],
    name: [['player', 60, HOUR]],
    unseen: [['player', 60, HOUR]],
    report: [['all', 1000, DAY], ['player', 30, DAY], ['player', 10, HOUR]],
    beat: [['player', 240, HOUR]],
    code: [['player', 30, HOUR]],
    look: [['player', 60, HOUR]],
    check: [['all', 5000, DAY], ['all', 40, MINUTE], ['player', 120, DAY], ['player', 60, HOUR], ['player', 8, MINUTE]],
    indexer: [['all', INDEXER, MINUTE], ['player', 120, HOUR]],
    ours: [['player', 1, MINUTE]]
};
type Count = { what: string; who: string; slot: string; most: number };
const IDEAS = 3;

const WORDS: Record<string, string> = {
    closed: 'The town square is closed for a moment. Please come back a little later.',
    off: 'The login isn’t set up yet. Please come back a little later.',
    signed_out: 'Please log in again.',
    old_login: 'That login took too long, or it was used already. Please log in once more.',
    no_role: 'This Discord account doesn’t have the OG holder role.',
    whale_first: 'Please say first which whale you walk with.',
    name_first: 'Please pick a name first.',
    name_again: 'Your name can’t be used here any more. Please pick a new one.',
    not_now: 'Wallets aren’t checked right now. Just type the number of your whale.',
    not_yours: 'That whale isn’t in your checked wallets.',
    wallet: 'That is not a wallet address. It begins with 0x and has 42 characters.',
    no_whales: 'There is no OG whale in this wallet right now.',
    full: 'You have ' + WALLETS + ' wallets here already. Please remove one first.',
    code_over: 'That code is over. Please get a new one.',
    not_there: 'The code isn’t in your OpenSea bio yet.',
    no_profile: 'This wallet has no profile at OpenSea yet.',
    other_wallet: 'OpenSea doesn’t show that this wallet belongs to the profile.',
    opensea: 'OpenSea doesn’t answer right now. Please try again in a few minutes.',
    elsewhere: 'You just came in somewhere else.',
    gone: 'Please come in again.',
    trouble: 'Discord doesn’t answer right now. Please try again in a few minutes.',
    busy: 'It is very busy right now. Please try again in a minute.',
    slow_down: 'A lot comes from your network right now. Please try again in a minute, or use another one, like mobile data.',
    too_often: 'That was a lot in a short time. Please try again a little later, in an hour at the latest.',
    tomorrow: 'There were too many checks today. Please try again tomorrow.',
    too_late: 'This message can’t be reported any more.',
    broken: 'Something went wrong on our side. Please try again.'
};

export function createHandler(db: Any, deps: {
    discord: Discord; proof: Proof; now?: () => number; later?: (job: Promise<unknown>) => void;
    home?: (origin: string) => string | null;
    password?: () => string | undefined; serverKey?: () => string | undefined;
    room?: { secret: () => string | undefined; url: () => string | undefined; ask?: (url: string, init: RequestInit) => Promise<Response> };
}) {
    const now = deps.now ?? Date.now, discord = deps.discord, proof = deps.proof;
    const later = deps.later ?? ((job: Promise<unknown>) => { (globalThis as Any).EdgeRuntime?.waitUntil?.(job); });
    const home = deps.home ?? ((origin: string) => (Object.hasOwn(HOMES, origin) ? HOMES[origin] : null));
    const serverKey = deps.serverKey ?? (() => undefined);
    const room = createRoom({ secret: () => undefined, url: () => undefined, ...deps.room, now });

    class No extends Error implements Fail {
        constructor(public status: number, public why: string, message?: string, public extra?: Record<string, unknown>) { super(message ?? WORDS[why] ?? why); }
    }
    const bad = (text: string) => new No(400, 'bad', text);

    /* ---------- small helpers ---------- */

    const iso = (t: number) => new Date(t).toISOString();
    const enc = new TextEncoder(), hex = (b: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
    const secret = () => hex(crypto.getRandomValues(new Uint8Array(32)));
    const isSecret = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v) && v.length === 64;
    const sha = (text: string) => crypto.subtle.digest('SHA-256', enc.encode(text));
    const print = async (text: string) => hex(await sha(text));
    const inLetters = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

    /* The token of Discord is locked with the key of the device, which only the device has. So nobody can do anything with what is in
       the database, and the server only while the player is asking. */
    const lockOf = async (key: string) => await crypto.subtle.importKey('raw', await sha('whale-world token|' + key), 'AES-GCM', false, ['encrypt', 'decrypt']);
    async function locked(token: string, key: string): Promise<string> {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        return hex(iv) + hex(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await lockOf(key), enc.encode(token)));
    }
    async function unlocked(text: string, key: string): Promise<string | null> {
        const b = Uint8Array.from(text.match(/../g) ?? [], (x) => parseInt(x, 16));
        try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, await lockOf(key), b.slice(12))); } catch { return null; }
    }

    /* a function of the database: the local stand-in wraps a single value in a row */
    async function run(fn: string, args: Record<string, unknown> = {}): Promise<Any> {
        const { data, error } = await db.rpc(fn, args);
        if (error) { console.error(fn, error.code, error.message); throw new No(500, 'broken'); }
        const one = Array.isArray(data) && data.length === 1 && data[0] && typeof data[0] === 'object' && fn in data[0] ? data[0][fn] : data;
        return one === undefined || one === '' ? null : one;
    }

    /* The network a request comes from. The first address on its way can be made up by the visitor, the one that Cloudflare names
       can not. But that one only counts when the request really came through it. With IPv6 a home gets up to 65,536 networks: the first three groups name them all. */
    function networkOf(req: Request): string {
        const way = (req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || '').toLowerCase().split(',').map((s) => s.trim().slice(0, 45));
        const real = (req.headers.get('cf-connecting-ip') ?? '').trim().toLowerCase(), ip = real && way.includes(real) ? real : way[0] || real;
        if (!ip.includes(':') || ip.startsWith('::ffff:')) return ip || 'unknown';
        const [head, tail] = ip.split('::').map((s) => s.split(':').filter(Boolean)), gap = tail ? 8 - head.length - tail.length : 0;
        return [...head, ...Array(Math.max(0, gap)).fill('0'), ...(tail ?? [])].slice(0, 3).join(':');
    }
    async function printOfNetwork(network: string) {
        const key = await crypto.subtle.importKey('raw', enc.encode('whale-world network|' + (serverKey() ?? '')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
        return hex(await crypto.subtle.sign('HMAC', key, enc.encode(network))).slice(0, 32);
    }

    const crowd = { minute: 0, all: 0, seen: new Map<string, number>() };
    function noFlood(network: string) {
        const minute = Math.floor(now() / MINUTE);
        if (minute !== crowd.minute) { crowd.minute = minute; crowd.all = 0; crowd.seen.clear(); }
        const n = (crowd.seen.get(network) ?? 0) + 1;
        if (n > FLOOD || ++crowd.all > FLOOD_ALL) throw new No(429, n > FLOOD ? 'slow_down' : 'busy');
        crowd.seen.set(network, n);
    }
    /* Counts for everybody, the player (when there is one) and the network, or for none of them: who is refused uses up nothing.
       Everybody first: once that is full, a flood from many networks writes nothing new into the database. → what was counted */
    async function limit(what: string, network = '', player = ''): Promise<Count[]> {
        const t = now(), limits = LIMITS[what].filter(([whose]) => whose !== 'player' || player), who = { all: '*', player, network: limits.some(([whose]) => whose === 'network') ? await printOfNetwork(network) : '' };
        const counts = limits.map(([whose, most, within]) => ({ what: what + (within === DAY ? ' day' : within === HOUR ? ' hour' : ''), who: who[whose], slot: iso(Math.floor(t / within) * within), most }));
        const full = await run('ww_count', { p_all: counts });
        if (!full) return counts;
        const [whose, , within] = limits[full - 1];
        throw new No(429, within === DAY ? 'tomorrow' : whose === 'network' ? 'slow_down' : within === HOUR ? 'too_often' : 'busy');
    }

    async function visitOf(b: Any): Promise<Visit> {
        const visit = isSecret(b.key) ? await run('ww_visit', { p_key_hash: await print(b.key), p_now: iso(now()) }) : null;
        if (!visit) throw new No(401, 'signed_out');
        return visit;
    }
    async function isOpen() { if (await run('ww_when', { p_what: 'closed' })) throw new No(503, 'closed'); }

    /* ---------- Discord ---------- */

    async function orTrouble<T>(does: () => T | Promise<T>): Promise<T> {
        try { return await does(); } catch (e) {
            if (e instanceof Away) { console.error('No answer from Discord.', e.message); throw new No(503, 'trouble'); }
            if (e instanceof Off) throw new No(503, 'off');              // discord.ts has told our log why
            throw e;
        }
    }

    /* Has this player the role? Discord is asked again when its last answer is older than `age`. */
    async function holder(key: string, visit: Visit, age: number): Promise<void> {
        const asked = now(), last = Number(visit.checked_at), counts = (most: number) => last > asked - most && last <= asked + MINUTE;      // an answer from the future is none: a clock was wrong
        if (counts(age)) return;
        const token = await unlocked(visit.token, key);
        let member;
        try { member = token ? await orTrouble(() => discord.member(token)) : null; } catch (e) {
            if (e instanceof No && counts(AWAY)) return;                         // its last answer still counts
            throw e;
        }
        if (!token || !member || member.state === 'signed_out') {
            await run('ww_visit_end', { p_key_hash: await print(key), p_all: false, p_now: iso(now()) });
            throw new No(401, 'signed_out');
        }
        if (member.state !== 'holder') {
            later(discord.bye(token));
            await run('ww_role_lost', { p_player: visit.player, p_asked: iso(asked) });
            throw new No(403, 'no_role', undefined, { member: member.state === 'member', as: visit.as });
        }
        await run('ww_role', { p_player: visit.player, p_asked: iso(asked) });
    }

    /* ---------- wallets ---------- */

    /* do only checked whales count? */
    const checking = async () => await run('ww_when', { p_what: 'checked' }) !== null;
    /* does one more fit into this limit? Then it is counted */
    const fits = (what: string, player = '') => limit(what, '', player).then(() => true, () => false);
    /* One more question to the indexer? It counts for everybody, and for the player who wants to know something. What we have to know
       ourselves counts for nobody: or a player could use up their questions and go on with a whale that is sold. */
    const may = (player = '') => () => fits('indexer', player);

    /* Looks the whales in this player's wallets up again when the last look is older than `age`. One wallet after the other, the
       oldest look first: somebody with very many whales gets one list to the end, instead of a piece of each, and the others the next
       time. No answer: the last one goes on counting, until it is too old. An answer counts from the question on. theirs: it is the
       player who wants to know. */
    async function look(player: string, age: number, theirs = false): Promise<void> {
        const from = now(), wallets: string[] = await run('ww_to_look', { p_player: player, p_before: iso(from - age) });
        if (!wallets.length) return;
        let known = 0;
        for (const wallet of theirs || await fits('ours', player) ? wallets : []) {
            const asked = now();
            if (asked - from > LOOKING) break;
            const had = async () => (await aboutYou(player)).own.wallets.find((w: Any) => w.wallet === wallet)?.whales ?? [];
            const found = await proof.whalesOf(wallet, may(theirs ? player : ''), had);
            if (!found) continue;
            await run('ww_looked', { p_player: player, p_wallet: wallet, p_whales: found.whales, p_at: iso(asked), p_staked: found.staked });
            known++;
        }
        if (known < wallets.length) await run('ww_too_old', { p_player: player, p_before: iso(from - TOO_OLD) });
    }
    function walletOf(v: unknown): string {
        const wallet = typeof v === 'string' && v.length === 42 ? v.toLowerCase() : '';
        if (!/^0x[0-9a-f]{40}$/.test(wallet)) throw new No(400, 'wallet');
        return wallet;
    }
    /* what all questions about wallets begin with → the player */
    async function forWallets(b: Any): Promise<string> {
        const visit = await visitOf(b);
        await isOpen();
        await holder(b.key, visit, IN_TOWN);
        return visit.player;
    }
    async function onlyWhenChecking(player: string) { if (!await checking()) throw await refused('not_now', player); }

    /* ---------- in town ---------- */

    /* { you, own }: your name tag, and what only you get to know */
    const aboutYou = (player: string) => run('ww_you', { p_player: player, p_now: iso(now()) });
    /* the made-up word for a player in there, always the same one */
    const whoIs = async (player: string) => (await print('whale-world room|' + (serverKey() ?? '') + '|' + player)).slice(0, 24);
    /* The way into the room where whales see each other, or null. It is an extra: whatever goes wrong with it, you walk as before. */
    async function townOf(player: string) {
        try {
            const who = await whoIs(player), is = room.ready() ? await run('ww_room_pass', { p_player: player, p_room: who, p_now: iso(now()) }) : null;
            return is && await room.pass(who, is);
        } catch { return null; }
    }
    /* "no", with everything the page needs to go on */
    const refused = async (why: string, player: string) => new No(409, why, undefined, { ...await aboutYou(player), now: now() });

    /* three names that are free right now */
    async function ideasFor(raw: unknown, player: string, list: Names.Reserved[]): Promise<string[]> {
        const out: string[] = [];
        for (let n = 0; n < 4 && out.length < IDEAS; n++) {
            const some = Names.ideas(raw, list).filter((x) => !out.includes(x)).map((x) => ({ name: x, ...Names.keys(x) }));
            out.push(...await run('ww_names_free', { p_player: player, p_names: some, p_now: iso(now()) }));
        }
        return out.slice(0, IDEAS);
    }

    async function sweep() {
        const t = now();
        if (await run('ww_turn', { p_what: 'swept', p_before: iso(t - HOUR), p_now: iso(t) })) await run('ww_sweep', { p_now: iso(t) });
    }

    const ACTIONS: Record<string, (b: Any, at: { uri: string; network: string }) => Promise<unknown>> = {
        async login(_, at) {
            await isOpen();
            const state = secret(), kept = secret(), challenge = inLetters(await sha(kept));
            return { address: await orTrouble(() => discord.address({ uri: at.uri, state, challenge })), state, proof: kept, now: now() };
        },

        async sign_in(b, at) {
            await isOpen();
            if (typeof b.code !== 'string' || !/^[\w-]{10,200}$/.test(b.code) || !isSecret(b.proof)) throw new No(400, 'old_login');
            const counted = await limit('sign_in', at.network);
            later(sweep().catch(() => { /* the next one tries again */ }));
            const asked = now(), pass = await orTrouble(() => discord.login({ code: b.code, proof: b.proof, uri: at.uri }));
            if (!pass) throw new No(400, 'old_login');
            const [who, member] = await orTrouble(() => Promise.all([discord.who(pass.token), discord.member(pass.token)]));
            if (!who || member.state === 'signed_out') throw new No(400, 'old_login');
            if (member.state !== 'holder') {
                later(discord.bye(pass.token));
                await run('ww_role_lost', { p_player: who.id, p_asked: iso(asked) });
                throw new No(403, 'no_role', undefined, { member: member.state === 'member', as: who.name });
            }
            const key = secret(), until = Math.min(pass.until, now() + VISIT_LASTS);
            await run('ww_login', {
                p_player: who.id, p_handle: who.name, p_shown: who.shown, p_nick: member.nick, p_key_hash: await print(key), p_token: await locked(pass.token, key),
                p_asked: iso(asked), p_now: iso(now()), p_until: iso(until)
            });
            later(run('ww_uncount', { p_all: counted }).catch(() => { /* then this login has cost something */ }));
            return { key, until, ...await aboutYou(who.id), now: now() };
        },

        async enter(b, at) {
            const visit = await visitOf(b), whale = b.whale;
            await isOpen();
            await limit('enter', at.network, visit.player);
            if (whale !== undefined && (!Number.isInteger(whale) || whale < 0 || whale > 9999)) throw bad('Whale numbers go from 0 to 9999.');
            await holder(b.key, visit, AT_THE_DOOR);
            if (await checking()) await look(visit.player, LOOK);
            if (whale !== undefined && !await run('ww_whale_set', { p_player: visit.player, p_whale: whale })) throw await refused('not_yours', visit.player);
            const ticket = secret(), state = await run('ww_sit', { p_player: visit.player, p_visit: visit.id, p_ticket_hash: await print(ticket), p_now: iso(now()) });
            if (state === 'signed_out') throw new No(401, state);
            if (state !== 'ok') throw await refused(state, visit.player);        // something is still missing: a whale, or a name
            return { ticket, ...await aboutYou(visit.player), town: await townOf(visit.player), now: now() };
        },

        async beat(b, at) {
            const visit = await visitOf(b);
            await isOpen();
            await limit('beat', at.network, visit.player);
            if (!isSecret(b.ticket)) throw bad('There is no ticket.');
            await holder(b.key, visit, IN_TOWN);
            if (await checking()) await look(visit.player, LOOK);
            const state = await run('ww_beat', { p_player: visit.player, p_visit: visit.id, p_ticket_hash: await print(b.ticket), p_now: iso(now()) });
            if (state !== 'ok') throw await refused(state, visit.player);
            return { ...await aboutYou(visit.player), town: await townOf(visit.player), now: now() };
        },

        async unseen(b) {
            const visit = await visitOf(b);
            await isOpen();
            if (typeof b.unseen !== 'boolean') throw bad('Seen or not?');
            await limit('unseen', '', visit.player);
            await holder(b.key, visit, IN_TOWN);
            if (await checking()) await look(visit.player, LOOK);            // the answer has a new pass in it
            await run('ww_unseen', { p_player: visit.player, p_unseen: b.unseen });
            return { ...await aboutYou(visit.player), town: await townOf(visit.player), now: now() };
        },

        /* What was said, by whom and when comes from the room, not from the page. The one who said it gets to know nothing. */
        async report(b) {
            const visit = await visitOf(b);
            await isOpen();
            await limit('report', '', visit.player);
            const r = await room.report(b.report, await whoIs(visit.player));
            if (!r || !await run('ww_report', { p_by: visit.player, p_message: r.number, p_words: r.text, p_said: iso(r.said), p_room: r.who, p_name: r.name, p_now: iso(now()) })) throw new No(409, 'too_late');
            return { ok: true };
        },

        /* A wallet without a whale says so now, before the player does anything for it. When the indexer doesn't know, we go on. Its list
           stays with the code, and nobody gets to see it before the wallet is theirs. */
        async wallet_code(b) {
            const player = await forWallets(b), wallet = walletOf(b.wallet);
            await onlyWhenChecking(player);
            await limit('code', '', player);
            const asked = now(), found = await proof.atOnce(wallet, may(player));
            if (found?.whales.length === 0) throw await refused('no_whales', player);
            const state = await run('ww_code_new', {
                p_player: player, p_wallet: wallet, p_code: proof.code(), p_most: WALLETS, p_now: iso(now()), p_until: iso(now() + CODE_LASTS), p_whales: found && found.whales, p_asked: found && iso(asked), p_staked: found && found.staked
            });
            if (state === 'full') throw await refused(state, player);
            if (state === 'mine') await look(player, LOOK_NOW, true);
            return { ...await aboutYou(player), now: now() };
        },

        async wallet_check(b) {
            const player = await forWallets(b);
            await onlyWhenChecking(player);
            const open = await run('ww_code', { p_player: player, p_now: iso(now()) });
            if (!open) throw await refused('code_over', player);
            await limit('check', '', player);
            let is;
            try { is = await proof.shows(open.wallet, open.code); } catch (e) {
                if (e instanceof Away) console.error('No answer from OpenSea.', e.message); else if (!(e instanceof Off)) throw e;       // opensea.ts has told our log why it is off
                throw new No(503, 'opensea');
            }
            if (is !== 'yes') throw await refused({ no: 'not_there', nobody: 'no_profile', other: 'other_wallet' }[is], player);
            const state = await run('ww_wallet_add', { p_player: player, p_wallet: open.wallet, p_code: open.code, p_most: WALLETS, p_now: iso(now()) });
            if (state !== 'ok') throw await refused(state === 'full' ? state : 'code_over', player);
            await look(player, LOOK, true);                              // most lists have come with the code
            return { ...await aboutYou(player), now: now() };
        },

        async wallet_look(b) {
            const player = await forWallets(b);
            await onlyWhenChecking(player);
            await limit('look', '', player);
            await look(player, LOOK_NOW, true);
            return { ...await aboutYou(player), now: now() };
        },

        async wallet_drop(b) {
            const player = await forWallets(b);
            await run('ww_wallet_drop', { p_player: player, p_wallet: walletOf(b.wallet) });
            return { ...await aboutYou(player), now: now() };
        },

        async name(b, at) {
            const visit = await visitOf(b);
            await isOpen();
            await limit('name', at.network, visit.player);
            await holder(b.key, visit, IN_TOWN);
            const list: Names.Reserved[] = await run('ww_reserved_list'), raw = typeof b.name === 'string' ? b.name : '';
            const no = async (status: number, why: Names.Why, says: string, more = {}) =>
                new No(status, why, says, { ...(['early', 'same'].includes(why) ? {} : { ideas: await ideasFor(raw, visit.player, list) }), ...more });
            const good = Names.check(raw, list);
            if ('why' in good) throw await no(400, good.why, good.says);
            const k = Names.keys(good.name), r = await run('ww_name_set', { p_player: visit.player, p_name: good.name, p_read: k.read, p_look: k.look, p_now: iso(now()) });
            if (r.state !== 'ok') {
                const left = Number(r.next ?? r.until ?? 0) - now();
                throw await no(409, r.state, Names.says(r.state, { name: good.name, other: r.other, left }), r.next ? { next: Number(r.next), now: now() } : {});
            }
            return { ...await aboutYou(visit.player), now: now() };
        },

        async sign_out(b) {
            const last = isSecret(b.key) ? await run('ww_visit_end', { p_key_hash: await print(b.key), p_all: b.everywhere === true, p_now: iso(now()) }) : null;
            const token = last ? await unlocked(last, b.key) : null;
            if (token) later(discord.bye(token));
            return { ok: true };
        }
    };

    const admin = createAdmin({ run, now, No, printOfNetwork, room, whoIs, problems: () => proof.problems(may()), password: deps.password ?? (() => undefined), serverKey });

    /* ---------- the way in and out ---------- */

    async function bodyOf(req: Request): Promise<Any> {
        const parts: Uint8Array[] = [], from = req.body?.getReader();
        let size = 0, b: Any = null;
        for (let part = await from?.read(); part && !part.done; part = await from!.read()) {
            if ((size += part.value.length) > BODY) { from!.cancel().catch(() => { /* gone already */ }); throw new No(413, 'bad', 'That is too long.'); }
            parts.push(part.value);
        }
        try { b = JSON.parse(await new Blob(parts as BlobPart[]).text()); } catch { /* below */ }
        if (!b || typeof b !== 'object' || Array.isArray(b) || typeof b.action !== 'string') throw bad('That is not a question we know.');
        return b;
    }

    return async function handle(req: Request): Promise<Response> {
        const origin = req.headers.get('origin') ?? '', uri = home(origin);
        const reply = (status: number, body: unknown) => new Response(body === null ? null : JSON.stringify(body), {
            status, headers: {
                ...(uri ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-max-age': '86400' } : {}),
                vary: 'origin', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...(body === null ? {} : { 'content-type': 'application/json' })
            }
        });
        try {
            if (!uri) throw new No(403, 'bad', 'This only works on our own page.');
            if (req.method === 'OPTIONS') return reply(204, null);
            if (req.method !== 'POST') throw new No(405, 'bad', 'This only works on our own page.');
            const network = networkOf(req);
            noFlood(network);
            const b = await bodyOf(req);
            if (b.action.startsWith('admin_')) return reply(200, await admin(b, network));
            if (!Object.hasOwn(ACTIONS, b.action)) throw bad('That is not a question we know.');
            return reply(200, await ACTIONS[b.action](b, { uri, network }));
        } catch (e) {
            if (e instanceof No) return reply(e.status, { error: e.message, why: e.why, ...e.extra });
            console.error('whale-world', (e as Error)?.message);
            return reply(500, { error: WORDS.broken, why: 'broken' });
        }
    };
}
