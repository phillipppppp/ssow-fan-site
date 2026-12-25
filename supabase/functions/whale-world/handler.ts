// ============================================================
// whale-world handler: the gate of Whale World, for OG whale
// holders only, and their usernames.
//
// One endpoint, POST { action, ... }:
//   ask       { wallet } → the message to sign (message.ts)
//   sign_in   { nonce, signature } → a key for this device, for 7 days
//   whales    { key } → your whales, staked ones and cold wallets too
//   enter     { key, whale, from? } → a ticket for the place of this
//             whale. Whether it is yours is checked on Ethereum, and
//             without a name nobody gets one.
//   beat      { key, whale, ticket } → every 5 minutes: "still here"
//   name      { key, whale, ticket?, name } → pick or change the name.
//             Before the first visit there is no ticket yet: then it
//             is checked on Ethereum that the whale is yours.
//   sign_out  { key, everywhere? }: only here, or on all devices
//   admin_*   the admin page: see admin.ts
//
// Nothing the page says about whales, names or the time is believed.
// The only thing a player proves is the wallet, with one free
// signature. Then: Ethereum says whose whale it is (chain.ts), the
// database who has the place and the name (ww_ functions in the
// migration), and this file the time.
//
// Once in ten minutes, one of the "still here" requests also checks
// all whales in town together on Ethereum.
//
// Every refusal has a short `why`. The page has its own words for it
// (world/gate.js). Wallet addresses never go out to players; keys,
// tickets and internet addresses reach the database only as
// fingerprints.
//
// Later ways in (sir Champ's codes) only need another way to get a
// visit: everything after sign_in stays as it is.
// ============================================================

import { createAdmin } from './admin.ts';
import { Away, type Chain, createChain, type Staked } from './chain.ts';
import type { Indexer } from './indexer.ts';
import * as Message from './message.ts';
import * as Names from './names.ts';

// deno-lint-ignore no-explicit-any
type Any = any;
type Visit = { id: string; wallet: string; whales: Any; whales_at: number | null };
export type Fail = Error & { status: number; why: string; extra?: Record<string, unknown> };

/* the two addresses of the site; a message is always for one of them */
const HOMES: Record<string, { host: string; uri: string }> = {
    'https://ssow-fan-site.vercel.app': { host: 'ssow-fan-site.vercel.app', uri: 'https://ssow-fan-site.vercel.app/world/' },
    'https://phillipppppp.github.io': { host: 'phillipppppp.github.io', uri: 'https://phillipppppp.github.io/ssow-fan-site/world/' }
};

const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const ASK_LASTS = 5 * MINUTE;                // the same number is in ww_ask_take
const VISIT_LASTS = 7 * DAY;
const LIST_LASTS = 2 * MINUTE;               // your whales are not looked up again before
const CHECK_EVERY = 10 * MINUTE;
const STAKED_LASTS = HOUR;                   // the list of staked whales
const COLD = 10;                             // cold wallets of one player
const MOST_WHALES = 1000;
const FLOOD = 240, FLOOD_ALL = 3000;         // requests a minute from one network, and from all; counted before the database is asked
const BODY = 8192;                           // bytes
/* How often: [so many times, in this time]. Everybody together, one wallet, and one network with all its wallets. A whole
   neighbourhood can share one network on the phone, and a stranger may want to keep others out: so what many people share is
   over soon, and one network never gets everything there is. Who is inside already, and was checked in the last ten minutes,
   needs none of the last three. */
type Most = [most: number, within: number];
const LIMITS = {
    ask: { all: [600, MINUTE], network: [20, MINUTE] },
    sign_in: { all: [600, MINUTE], network: [20, MINUTE] },
    whales: { all: [120, MINUTE], wallet: [60, HOUR], network: [50, 10 * MINUTE] },
    enter: { wallet: [120, HOUR] },
    name: { wallet: [60, HOUR] },
    beat: { wallet: [240, HOUR] },
    /* Ethereum is asked: is it a contract wallet, is a whale from your own list still yours, and is any other whale yours? */
    contract: { all: [60, MINUTE] },
    own: { all: [300, MINUTE], network: [60, MINUTE] },
    other: { all: [120, MINUTE], wallet: [10, HOUR], network: [60, HOUR] }
} as Record<string, { all?: Most; wallet?: Most; network?: Most }>;
type Count = { what: string; who: string; slot: string; most: number };
const IDEAS = 3;

const WORDS: Record<string, string> = {
    closed: 'The town square is closed for a moment. Please come back a little later.',
    signed_out: 'Please sign in again.',
    old_ask: 'That message is too old. Please start again.',
    bad_signature: 'That signature does not fit. Please try again.',
    contract: 'This kind of wallet can’t sign here.',
    not_yours: 'This whale is not in your wallet.',
    owner_here: 'The owner is walking with this whale right now.',
    somebody_here: 'Somebody else is walking with this whale right now.',
    elsewhere: 'Your whale just came in somewhere else.',
    sold: 'This whale has a new owner now.',
    taken_back: 'The cold wallet took its permission back.',
    gone: 'Please come in again.',
    name_first: 'Please pick a name first.',
    name_again: 'Your name can’t be used here any more. Please pick a new one.',
    trouble: 'We can’t look up your whale right now. Please try again in a few minutes.',
    slow_down: 'It is very busy right now. Please try again in a minute, or use another network, like mobile data.',
    broken: 'Something went wrong on our side. Please try again.'
};

export function createHandler(db: Any, deps: {
    now?: () => number; chain?: Chain; indexer?: Indexer; later?: (job: Promise<unknown>) => void;
    home?: (origin: string) => { host: string; uri: string } | null;
    password?: () => string | undefined; serverKey?: () => string | undefined;
} = {}) {
    const now = deps.now ?? Date.now, chain = deps.chain ?? createChain(), indexer = deps.indexer ?? { whalesOf: () => Promise.resolve(null) };
    const later = deps.later ?? ((job: Promise<unknown>) => { (globalThis as Any).EdgeRuntime?.waitUntil?.(job); });
    const home = deps.home ?? ((origin: string) => (Object.hasOwn(HOMES, origin) ? HOMES[origin] : null));
    const serverKey = deps.serverKey ?? (() => undefined);

    class No extends Error implements Fail {
        constructor(public status: number, public why: string, message?: string, public extra?: Record<string, unknown>) { super(message ?? WORDS[why] ?? why); }
    }
    const bad = (text: string) => new No(400, 'bad', text);

    /* ---------- small helpers ---------- */

    const iso = (t: number) => new Date(t).toISOString();
    const enc = new TextEncoder(), hex = (b: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
    const secret = () => hex(crypto.getRandomValues(new Uint8Array(32)));
    const isSecret = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v) && v.length === 64;
    const print = async (text: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(text)));

    /* a function of the database: the local stand-in wraps a single value in a row */
    async function run(fn: string, args: Record<string, unknown> = {}): Promise<Any> {
        const { data, error } = await db.rpc(fn, args);
        if (error) { console.error(fn, error.code, error.message); throw new No(500, 'broken'); }
        const one = Array.isArray(data) && data.length === 1 && data[0] && typeof data[0] === 'object' && fn in data[0] ? data[0][fn] : data;
        return one === undefined || one === '' ? null : one;
    }

    /* The network a request comes from. The first address on its way can be made up by the visitor, the one that Cloudflare names
       can not. But that one only counts when the request really came through it, and never when it is Cloudflare's own: all
       visitors would be one network then. With IPv6 a home gets up to 65,536 networks: the first three groups name them all. */
    function networkOf(req: Request): string {
        const way = (req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || '').toLowerCase().split(',').map((s) => s.trim().slice(0, 45));
        const real = (req.headers.get('cf-connecting-ip') ?? '').trim().toLowerCase(), ip = real && way.includes(real) && !real.startsWith('2a06:98c0:') ? real : way[0];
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
        if (n > FLOOD || ++crowd.all > FLOOD_ALL) throw new No(429, 'slow_down');
        crowd.seen.set(network, n);
    }
    /* Counts for everybody, the wallet and the network, or for none of them: who is refused uses up nothing. Everybody first:
       then a flood from many networks writes nothing new into the database. */
    async function limit(what: string, network: string, wallet = ''): Promise<Count[]> {
        const { all, wallet: one, network: near } = LIMITS[what], t = now(), counts: Count[] = [];
        const add = (who: string, [most, within]: Most) => counts.push({ what, who, slot: iso(Math.floor(t / within) * within), most });
        if (all) add('*', all);
        if (one) add(wallet, one);
        if (near) add(await printOfNetwork(network), near);
        if (!await run('ww_count', { p_all: counts })) throw new No(429, 'slow_down');
        return counts;
    }

    function whaleOf(v: unknown): number {
        if (!Number.isInteger(v) || (v as number) < 0 || (v as number) > 9999) throw bad('Whale numbers go from 0 to 9999.');
        return v as number;
    }
    async function visitOf(b: Any): Promise<Visit> {
        const visit = isSecret(b.key) ? await run('ww_visit', { p_key_hash: await print(b.key), p_now: iso(now()) }) : null;
        if (!visit) throw new No(401, 'signed_out');
        return visit;
    }
    async function isOpen() { if (await run('ww_when', { p_what: 'closed' })) throw new No(503, 'closed'); }

    /* Ethereum has no answer */
    async function orTrouble<T>(does: () => Promise<T>): Promise<T> {
        try { return await does(); } catch (e) {
            if (e instanceof Away) throw new No(503, 'trouble');
            throw e;
        }
    }

    /* ---------- whose whale is it ---------- */

    /* Reads the list of staked whales again when it is older than `age`; true when there is a new one. One request does it
       for everybody, the others wait for it, also when another copy of this server is at it. */
    let reading: Promise<boolean> | null = null;
    async function staked(age: number): Promise<boolean> {
        const isOld = async () => { const at = await run('ww_when', { p_what: 'staked' }); return at === null || Date.parse(at) <= now() - age; };
        if (!await isOld()) return false;
        return await (reading ??= readStaked(isOld).finally(() => { reading = null; }));
    }
    async function readStaked(isOld: () => Promise<boolean>): Promise<boolean> {
        if (!await run('ww_turn', { p_what: 'staking', p_before: iso(now() - MINUTE), p_now: iso(now()) })) {
            for (let n = 0; n < 10; n++) { await new Promise((ok) => setTimeout(ok, SECOND)); if (!await isOld()) return true; }
            return false;
        }
        try {
            const rows: Staked[] = await chain.staked();
            await run('ww_staked_put', { p_rows: rows, p_now: iso(now()) });
            return true;
        } catch (e) {
            await run('ww_mark', { p_what: 'staking', p_at: null });
            throw e;
        }
    }

    /* The owners right now; who is missing in the answer is not known. The second whale of a staked pair is only known through our list: when it is not in there yet, the list is read again. */
    async function ownersOf(whales: number[]): Promise<Map<number, string | null>> {
        const look = async (some: number[]) => {
            const firsts: Any[] = await run('ww_staked_first', { p_whales: some });
            return await chain.owners(some, new Map(firsts.map((f) => [f.whale, f.first])));
        };
        const owners = await look(whales), open = whales.filter((w) => !owners.has(w));
        if (open.length && await staked(MINUTE)) (await look(open)).forEach((owner, w) => owners.set(w, owner));
        return owners;
    }

    /* the owner whose whale this wallet may use: itself, or a cold wallet that named it at delegate.xyz */
    async function ownerFor(wallet: string, whale: number): Promise<string | null> {
        const owner = (await ownersOf([whale])).get(whale);
        if (owner === undefined) throw new Away('nobody can tell');
        if (!owner || owner === wallet) return owner;
        return (await chain.delegated([{ wallet, owner, whale }]))[0] ? owner : null;
    }

    /* The same at the door, where strangers can ask. A whale from your own list (we made it) is no guess, until it turns out that it
       is yours no more: then it leaves the list. Others can be tried only a few times, but those that are yours, or that nobody can
       tell, don't count. */
    async function atTheDoor(visit: Visit, whale: number, network: string): Promise<string> {
        const list: Any[] = Array.isArray(visit.whales) ? visit.whales : [], own = list.some((w) => w.n === whale), counts = await limit(own ? 'own' : 'other', network, visit.wallet);
        let owner: string | null | undefined;
        try { owner = await orTrouble(() => ownerFor(visit.wallet, whale)); }
        finally { if (!own && owner !== null) await run('ww_uncount', { p_all: counts.filter((c) => c.who !== '*') }); }
        if (owner) return owner;
        if (own) await run('ww_visit_whales', { p_visit: visit.id, p_whales: list.filter((w) => w.n !== whale), p_now: iso(Number(visit.whales_at)) });
        throw new No(403, 'not_yours');
    }

    /* Everybody in town at once, or only some of them. What is not right any more gets an end. Only another owner means
       "sold": a whale without an answer waits for the next check. */
    async function checkSeats(seats: { whale: number; wallet: string; owner: string }[]) {
        if (!seats.length) return;
        const asked = now(), owners = await ownersOf(seats.map((s) => s.whale)), known = seats.filter((s) => owners.get(s.whale)), right = seats.filter((s) => owners.get(s.whale) === s.owner);
        const cold = right.filter((s) => s.wallet !== s.owner), may = await chain.delegated(cold);
        await run('ww_checked', {
            p_asked: iso(asked),
            p_rows: known.map((s) => ({ ...s, ended: !right.includes(s) ? 'sold' : cold.includes(s) && !may[cold.indexOf(s)] ? 'taken_back' : null }))
        });
    }

    /* ---------- the list of your whales ---------- */

    async function listOf(wallet: string): Promise<{ n: number; how: string }[]> {
        const out = new Map<number, string>();
        const stakedOf = async (owners: string[]): Promise<{ whale: number; owner: string }[]> => await run('ww_staked_of', { p_owners: owners });
        let trouble: unknown = null;
        const attempt = async (does: () => Promise<void>) => { try { await does(); } catch (e) { if (!(e instanceof Away)) throw e; trouble = e; } };

        /* the list of staked whales is needed at once only when there is none */
        if (await run('ww_when', { p_what: 'staked' }) === null) await attempt(async () => { await staked(STAKED_LASTS); });
        else later(staked(STAKED_LASTS).catch(() => { /* the next one tries again */ }));

        const mine = async () => {
            const known = await indexer.whalesOf(wallet), own = known?.length ? known : (await chain.holdings([wallet])).get(wallet)!;
            const parked = new Set((await stakedOf([wallet])).map((s) => s.whale));
            own.forEach((n) => out.set(n, parked.has(n) ? 'staked' : 'own'));
            if (!known?.length) parked.forEach((n) => out.set(n, 'staked'));
        };
        const cold = async () => {
            const vaults = await chain.vaults(wallet);
            if (!vaults.length) return;
            const held = await chain.balances(vaults), parked = await stakedOf(vaults);
            const some = vaults.filter((v) => held.get(v) || parked.some((s) => s.owner === v)).slice(0, COLD);
            (await chain.holdings(some)).forEach((list) => list.forEach((n) => { if (!out.has(n)) out.set(n, 'cold'); }));
            parked.forEach((s) => { if (some.includes(s.owner) && !out.has(s.whale)) out.set(s.whale, 'cold'); });
        };
        await Promise.all([attempt(mine), attempt(cold)]);
        /* nothing at all: maybe it was staked just now */
        if (!out.size && !trouble) await attempt(async () => { if (await staked(CHECK_EVERY)) { await mine(); await cold(); } });
        if (!out.size && trouble) throw trouble;
        return [...out].map(([n, how]) => ({ n, how })).sort((a, b) => a.n - b.n).slice(0, MOST_WHALES);
    }

    /* ---------- in town ---------- */

    const youOf = (wallet: string) => run('ww_you', { p_wallet: wallet, p_now: iso(now()) });

    /* Is this ticket still the one that works? Also a sign of life, and from time to time the common check. */
    async function here(b: Any, visit: Visit): Promise<void> {
        const whale = whaleOf(b.whale), ticket = isSecret(b.ticket) ? await print(b.ticket) : null;
        if (!ticket) throw bad('There is no ticket.');
        const seat = await run('ww_seat', { p_whale: whale, p_visit: visit.id });
        const turn = await run('ww_turn', { p_what: 'checked', p_before: iso(now() - CHECK_EVERY), p_now: iso(now()) });
        const all: Any[] = turn ? await run('ww_town', { p_now: iso(now()) }) : [];
        /* after a long sleep a place is not in the common check */
        if (seat && seat.checked_at < now() - CHECK_EVERY && !all.some((s) => s.whale === whale)) all.push({ whale, wallet: visit.wallet, owner: seat.owner });
        try { await checkSeats(all); } catch (e) {
            if (!(e instanceof Away)) console.error('the common check', (e as Error)?.message);
            if (turn) await run('ww_mark', { p_what: 'checked', p_at: iso(now() - CHECK_EVERY + 2 * MINUTE) });          /* again in two minutes */
        }
        const state = await run('ww_beat', { p_whale: whale, p_visit: visit.id, p_ticket_hash: ticket, p_now: iso(now()) });
        if (state === 'unsure') throw new No(503, 'trouble');
        if (state !== 'ok') throw new No(409, state);
    }

    /* three names that are free right now */
    async function ideasFor(raw: unknown, wallet: string, list: Names.Reserved[]): Promise<string[]> {
        const out: string[] = [];
        for (let n = 0; n < 4 && out.length < IDEAS; n++) {
            const some = Names.ideas(raw, list).filter((x) => !out.includes(x)).map((x) => ({ name: x, ...Names.keys(x) }));
            out.push(...await run('ww_names_free', { p_wallet: wallet, p_names: some, p_now: iso(now()) }));
        }
        return out.slice(0, IDEAS);
    }

    const ACTIONS: Record<string, (b: Any, at: { home: { host: string; uri: string }; origin: string; network: string }) => Promise<unknown>> = {
        async ask(b, at) {
            const wallet = Message.address(b.wallet);
            if (!wallet) throw bad('That is not a wallet address.');
            await isOpen();
            await limit('ask', at.network);
            const nonce = Message.nonce(), t = now();
            await run('ww_ask_put', { p_nonce: nonce, p_wallet: wallet, p_origin: at.origin, p_now: iso(t) });
            /* while the wallet is open there is time for this */
            later((async () => {
                if (await run('ww_turn', { p_what: 'swept', p_before: iso(t - HOUR), p_now: iso(t) })) await run('ww_sweep', { p_now: iso(t) });
                await staked(STAKED_LASTS);
            })().catch(() => { /* the next one tries again */ }));
            return { message: Message.text({ ...at.home, wallet, nonce, at: t, until: t + ASK_LASTS }), now: t };
        },

        async sign_in(b, at) {
            await isOpen();
            await limit('sign_in', at.network);
            const nonce = typeof b.nonce === 'string' && /^[0-9A-Za-z]{24}$/.test(b.nonce) ? b.nonce : null;
            const ask = nonce ? await run('ww_ask_take', { p_nonce: nonce, p_now: iso(now()) }) : null;
            if (!ask || ask.origin !== at.origin) throw new No(400, 'old_ask');
            const asked = Number(ask.at), text = Message.text({ ...at.home, wallet: ask.wallet, nonce: nonce!, at: asked, until: asked + ASK_LASTS });
            if (Message.signer(text, b.signature) !== ask.wallet) {
                const long = typeof b.signature === 'string' && b.signature.length > 140, look = async () => { await limit('contract', at.network); return await chain.isContract(ask.wallet); };
                throw new No(400, long || await look().catch(() => false) ? 'contract' : 'bad_signature');
            }
            const key = secret(), until = now() + VISIT_LASTS;
            await run('ww_visit_put', { p_key_hash: await print(key), p_wallet: ask.wallet, p_now: iso(now()), p_until: iso(until) });
            return { key, until, now: now() };
        },

        async whales(b, at) {
            const visit = await visitOf(b);
            await isOpen();
            if (visit.whales && Number(visit.whales_at) > now() - LIST_LASTS) return { whales: visit.whales, now: now() };
            await limit('whales', at.network, visit.wallet);
            const whales = await orTrouble(() => listOf(visit.wallet));
            await run('ww_visit_whales', { p_visit: visit.id, p_whales: whales, p_now: iso(now()) });
            return { whales, now: now() };
        },

        async enter(b, at) {
            const visit = await visitOf(b), whale = whaleOf(b.whale);
            await isOpen();
            await limit('enter', at.network, visit.wallet);
            const seat = await run('ww_seat', { p_whale: whale, p_visit: visit.id });
            const ticket = secret(), from = b.from && isSecret(b.from.ticket) && Number.isInteger(b.from.whale) ? b.from : null;
            const prints = [await print(ticket), from ? await print(from.ticket) : null];
            /* checked: when Ethereum was asked. mine: that was not now, but when this place was checked the last time */
            const sit = (owner: string, checked: number, mine: boolean) => run('ww_sit', {
                p_whale: whale, p_visit: visit.id, p_wallet: visit.wallet, p_owner: owner, p_ticket_hash: prints[0],
                p_from: from ? from.whale : null, p_from_ticket: prints[1], p_checked: iso(checked), p_mine: mine, p_now: iso(now())
            });
            let state = seat && seat.checked_at > now() - CHECK_EVERY ? await sit(seat.owner, Number(seat.checked_at), true) : 'again';
            /* 'again': the place has changed hands since then, so the answer is too old */
            for (let n = 0; n < 3 && state === 'again'; n++) { const asked = now(); state = await sit(await atTheDoor(visit, whale, at.network), asked, false); }
            if (state === 'again') throw new No(503, 'trouble');
            if (state !== 'ok') throw new No(409, state);
            return { ticket, whale, you: await youOf(visit.wallet), now: now() };
        },

        async beat(b, at) {
            const visit = await visitOf(b);
            await isOpen();
            await limit('beat', at.network, visit.wallet);
            await here(b, visit);
            return { you: await youOf(visit.wallet), now: now() };
        },

        async name(b, at) {
            const visit = await visitOf(b);
            await isOpen();
            await limit('name', at.network, visit.wallet);
            const whale = whaleOf(b.whale);
            if (b.ticket === undefined) await atTheDoor(visit, whale, at.network); else await here(b, visit);
            const list: Names.Reserved[] = await run('ww_reserved_list'), raw = typeof b.name === 'string' ? b.name : '';
            const no = async (status: number, why: Names.Why, says: string, more = {}) =>
                new No(status, why, says, { ...(['early', 'same', 'many'].includes(why) ? {} : { ideas: await ideasFor(raw, visit.wallet, list) }), ...more });
            const good = Names.check(raw, list);
            if ('why' in good) throw await no(400, good.why, good.says);
            const k = Names.keys(good.name), r = await run('ww_name_set', { p_wallet: visit.wallet, p_whale: whale, p_name: good.name, p_read: k.read, p_look: k.look, p_now: iso(now()) });
            if (r.state !== 'ok') {
                const left = Number(r.next ?? r.until ?? 0) - now();
                throw await no(409, r.state, Names.says(r.state, { name: good.name, other: r.other, left }), r.next ? { next: Number(r.next), now: now() } : {});
            }
            return { you: await youOf(visit.wallet), now: now() };
        },

        async sign_out(b) {
            if (isSecret(b.key)) await run(b.everywhere === true ? 'ww_visit_end_all' : 'ww_visit_end', { p_key_hash: await print(b.key) });
            return { ok: true };
        }
    };

    const admin = createAdmin({ run, now, No, ownersOf, printOfNetwork, password: deps.password ?? (() => undefined), serverKey });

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
        const origin = req.headers.get('origin') ?? '', at = home(origin);
        const reply = (status: number, body: unknown) => new Response(body === null ? null : JSON.stringify(body), {
            status, headers: {
                ...(at ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-max-age': '86400' } : {}),
                vary: 'origin', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...(body === null ? {} : { 'content-type': 'application/json' })
            }
        });
        try {
            if (!at) throw new No(403, 'bad', 'This only works on our own page.');
            if (req.method === 'OPTIONS') return reply(204, null);
            if (req.method !== 'POST') throw new No(405, 'bad', 'This only works on our own page.');
            const network = networkOf(req);
            noFlood(network);
            const b = await bodyOf(req);
            if (b.action.startsWith('admin_')) return reply(200, await admin(b, network));
            if (!Object.hasOwn(ACTIONS, b.action)) throw bad('That is not a question we know.');
            return reply(200, await ACTIONS[b.action](b, { home: at, origin, network }));
        } catch (e) {
            if (e instanceof No) return reply(e.status, { error: e.message, why: e.why, ...e.extra });
            console.error('whale-world', (e as Error)?.message);
            return reply(500, { error: WORDS.broken, why: 'broken' });
        }
    };
}
