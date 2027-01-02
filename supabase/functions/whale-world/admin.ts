// ============================================================
// Whale World's admin page (world/admin.html): names, the list of
// reserved names, the reported messages, and the switches.
//
//   admin_login     { password } → a pass that lasts 2 hours
//   admin_town      is the gate open, do only checked whales count, how
//                   many are in town. broke: the snowballs were on,
//                   and turned themselves off
//   admin_close     { closed }
//   admin_check     { on }: only whales in checked wallets count from
//                   now on. Not while something it needs doesn't work:
//                   nobody could get in any more
//   admin_together  { mode }: do whales see each other? off, testers
//                   or everybody. late: Cloudflare didn't hear us; then
//                   the last ones are out when their passes are over
//   admin_tester    { id, tester }
//   admin_chat      { mode }: the chat, a switch of its own. late: as above,
//                   then it is over within 7 minutes
//   admin_snow      { mode }: the snowballs, a switch of their own. late:
//                   as above
//   admin_quiet     { id, time }: hour, day, week or ever: this player may
//                   only read in the chat until then; null: may write
//                   again. late: it counts within 5 minutes
//   admin_reports   the messages that players have reported
//   admin_report_drop { message }: seen, throw it away
//   admin_find      { whale }, or { name }: a part of the name in town
//                   or at Discord (also with an @ before it), or { id }:
//                   the number of the Discord account → players
//   admin_names     { offset? } → all names, the newest first
//   admin_hide      { id, hidden }: others see “Whale” instead
//   admin_reset     { id, name }: this name is taken away for good,
//                   and the player picks a new one. When it is not the
//                   player's name any more, nothing happens.
//   admin_give      { id, name, badge }: also a reserved one, to
//                   somebody who has logged in at least once
//   admin_badge     { id, badge }
//   admin_list      the reserved names, and those that were taken away
//   admin_list_add  { name, inside } → who has such a name already
//   admin_list_drop { name }      admin_unban { id }
//
// The password is the WORLD_ADMIN_PASSWORD secret, only for this page.
// It works like the other admin pages of the site: compared in constant
// time, never logged, kept or sent back. A pass is "<expiry in ms>.<HMAC
// of it>", keyed from the password mixed with a server-only key: a new
// password signs everybody out. Tries are counted before the password
// is checked, 5 an hour from one network and 600 in all; a right one
// gives its try back. 600 are far too few to guess 16 random letters,
// and too many for a stranger with a few networks who only wants to
// keep the owner out.
//
// This is the only place that sends Discord names and whale numbers of
// players out, because the owner has to find the right one. Wallets never
// go out, only how many a player has.
// ============================================================

import { isId } from './discord.ts';
import * as Names from './names.ts';
import { isMode, type Room } from './room.ts';

// deno-lint-ignore no-explicit-any
type Any = any;

const QUIET: Record<string, number> = { hour: 3600000, day: 24 * 3600000, week: 7 * 24 * 3600000 }, EVER = 253402300799000;      // the year 9999

const PASSWORD_MIN = 16, PASS_MS = 2 * 3600000, HOUR = 3600000;
const PER_NETWORK = 5, TOTAL = 600;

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
    run: (fn: string, args?: Record<string, unknown>) => Promise<Any>; now: () => number;
    No: new (status: number, why: string, message?: string) => Error;
    printOfNetwork: (network: string) => Promise<string>;
    problems: () => Promise<string[]>;                            // what keeps us from checking wallets, in words
    room: Room;
    whoIs: (player: string) => Promise<string>;                   // the made-up word for a player in the room
    password: () => string | undefined; serverKey: () => string | undefined;
}) {
    const { run, now, No } = o, iso = (t: number) => new Date(t).toISOString();
    const bad = (text: string) => new No(400, 'bad', text), nobody = () => new No(404, 'nobody', 'This player isn’t here any more, or has no name yet. Please search again.');

    /* off until the secret is set, at least 16 characters long (and the server's key is there) */
    function secret() {
        const pw = o.password(), key = o.serverKey();
        if (typeof pw !== 'string' || pw.length < PASSWORD_MIN || typeof key !== 'string' || key.length < PASSWORD_MIN) throw new No(503, 'off', 'The admin page isn’t set up yet.');
        return { pw, key };
    }
    const sign = async (s: { pw: string; key: string }, until: string) => b64url(await hmac(await hmac(enc.encode(s.key), 'whale-world admin pass|' + s.pw), 'pass|' + until));

    async function login(b: Any, network: string) {
        const s = secret(), t = now(), slot = iso(Math.floor(t / HOUR) * HOUR);
        const tries = [{ what: 'admin', who: '*', slot, most: TOTAL }, { what: 'admin', who: await o.printOfNetwork(network), slot, most: PER_NETWORK }];
        if (await run('ww_count', { p_all: tries })) throw new No(429, 'slow_down', 'Too many tries. Wait for the next hour.');
        if (!same(await digest(typeof b.password === 'string' ? b.password : ''), await digest(s.pw))) throw new No(401, 'signed_out', 'Wrong password.');
        await run('ww_uncount', { p_all: tries });
        const until = t + PASS_MS;
        return { pass: until + '.' + await sign(s, String(until)), expires: until };
    }
    async function check(b: Any) {
        const s = secret(), t = now(), m = typeof b.pass === 'string' && b.pass.length < 100 ? /^(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(b.pass) : null;
        const good = m && same(enc.encode(await sign(s, m[1])), enc.encode(m[2])) && Number(m[1]) > t && Number(m[1]) <= t + PASS_MS + 60000;
        if (!good) throw new No(401, 'signed_out', 'Please sign in again.');
    }

    /* ---------- what a request may hold ---------- */

    function id(v: unknown): string { if (!isId(v)) throw bad('That is not a Discord account.'); return v; }
    function whale(v: unknown): number { if (!Number.isInteger(v) || (v as number) < 0 || (v as number) > 9999) throw bad('Whale numbers go from 0 to 9999.'); return v as number; }
    function formOf(v: unknown): string { const r = Names.check(v, [], true); if ('why' in r) throw bad(r.says); return r.name; }
    const offset = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < 1000000 ? v : 0);
    const players = (args: Any) => run('ww_admin_players', { p_whale: null, p_id: null, p_text: null, p_read: null, p_look: null, p_offset: 0, p_now: iso(now()), ...args });

    const ACTIONS: Record<string, (b: Any) => Promise<unknown>> = {
        admin_town: async () => {
            const t = await run('ww_admin_town', { p_now: iso(now()) });
            /* the room turns the snowballs off by itself when something goes wrong in them */
            const broke = isMode(t.snow) && t.snow !== 'off' && o.room.ready() && !await o.room.still(t.snow);
            return { now: now(), ...t, ...broke ? { snow: 'off' } : {}, broke };
        },
        admin_close: async (b) => { await run('ww_mark', { p_what: 'closed', p_at: b.closed === true ? iso(now()) : null }); return { ok: true }; },
        admin_check: async (b) => {
            const wrong = b.on === true ? await o.problems() : [];
            if (wrong.length) throw new No(409, 'not_ready', 'The switch stays off, because nobody could get in now. ' + wrong.join(' '));
            await run('ww_mark', { p_what: 'checked', p_at: b.on === true ? iso(now()) : null });
            return { ok: true };
        },
        admin_together: async (b) => {
            if (!isMode(b.mode)) throw bad('Off, testers or everybody?');
            const set = () => run('ww_together', { p_mode: b.mode, p_now: iso(now()) });
            if (b.mode === 'off') { await set(); return { ok: true, late: o.room.ready() && !await o.room.turn('off') }; }      // first here: from now on nobody gets a pass
            if (!o.room.ready()) throw new No(409, 'not_ready', 'This isn’t set up yet. Nothing has changed.');
            if (!await o.room.turn(b.mode)) throw new No(409, 'not_ready', 'Cloudflare doesn’t answer right now. Nothing has changed, please try again in a minute.');
            await set();
            return { ok: true, late: false };
        },
        /* If this fails, whales still see each other walk. Off: from now on every pass says so too. */
        admin_chat: async (b) => {
            if (!isMode(b.mode)) throw bad('Off, testers or everybody?');
            const set = () => run('ww_chat_set', { p_mode: b.mode, p_now: iso(now()) });
            if (b.mode === 'off') { await set(); return { ok: true, late: o.room.ready() && await o.room.talk('off') !== 'ok' }; }
            if (!o.room.ready()) throw new No(409, 'not_ready', 'This isn’t set up yet. Nothing has changed.');
            const said = await o.room.talk(b.mode);
            if (said === 'words') throw new No(409, 'not_ready', 'The lists of bad words aren’t at Cloudflare yet. Nothing has changed.');
            if (said !== 'ok') throw new No(409, 'not_ready', 'Cloudflare doesn’t answer right now. Nothing has changed, please try again in a minute.');
            await set();
            return { ok: true, late: false };
        },
        /* The same for the snowballs. An older room, that doesn't know them yet, says no. */
        admin_snow: async (b) => {
            if (!isMode(b.mode)) throw bad('Off, testers or everybody?');
            const set = () => run('ww_snow_set', { p_mode: b.mode, p_now: iso(now()) });
            if (b.mode === 'off') { await set(); return { ok: true, late: o.room.ready() && await o.room.snow('off') !== 'ok' }; }
            if (!o.room.ready()) throw new No(409, 'not_ready', 'This isn’t set up yet. Nothing has changed.');
            const said = await o.room.snow(b.mode);
            if (said === 'limits') throw new No(409, 'not_ready', 'The limits for the snowballs aren’t at Cloudflare yet. Nothing has changed.');
            if (said !== 'ok') throw new No(409, 'not_ready', 'Cloudflare doesn’t answer right now. Nothing has changed, please try again in a minute.');
            await set();
            return { ok: true, late: false };
        },
        admin_quiet: async (b) => {
            const player = id(b.id), t = now(), ever = b.time === 'ever';
            if (b.time !== null && !ever && !(typeof b.time === 'string' && Object.hasOwn(QUIET, b.time))) throw bad('For how long?');
            const until = b.time === null ? 0 : ever ? EVER : t + QUIET[b.time];
            if (!await run('ww_admin_quiet', { p_player: player, p_until: ever ? 'infinity' : until ? iso(until) : null })) throw nobody();
            return { ok: true, late: o.room.ready() && !await o.room.quiet(await o.whoIs(player), until) };
        },
        admin_reports: async () => ({ now: now(), ...await run('ww_admin_reports', { p_now: iso(now()) }) }),
        admin_report_drop: async (b) => { if (typeof b.message !== 'string') throw bad('Which message?'); await run('ww_admin_report_drop', { p_message: b.message }); return { ok: true }; },
        admin_tester: async (b) => { if (!await run('ww_admin_tester', { p_player: id(b.id), p_tester: b.tester === true })) throw nobody(); return { ok: true }; },

        admin_find: async (b) => {
            if (b.whale !== undefined) return { now: now(), ...await players({ p_whale: whale(b.whale) }) };
            if (b.id !== undefined) return { now: now(), ...await players({ p_id: id(b.id) }) };
            const text = typeof b.name === 'string' && b.name.length <= 40 ? b.name.trim().replace(/^@/, '').trim() : '';
            if (!text) throw bad('Type a whale number or a part of a name.');
            const k = Names.keys(text.normalize('NFKC'));                          // in town also what only looks like it
            return { now: now(), ...await players({ p_text: text, p_read: k.read || null, p_look: k.look || null }) };
        },
        admin_names: async (b) => ({ now: now(), ...await players({ p_offset: offset(b.offset) }) }),

        admin_hide: async (b) => { if (!await run('ww_admin_hide', { p_player: id(b.id), p_hidden: b.hidden !== false })) throw nobody(); return { ok: true }; },
        admin_reset: async (b) => {
            if (typeof b.name !== 'string' || !b.name) throw bad('Which name?');
            const state = await run('ww_admin_reset', { p_player: id(b.id), p_name: b.name });
            if (state === 'changed') throw new No(409, 'changed', 'This player has just changed the name. Please look at the new one first.');
            if (state !== 'ok') throw nobody();
            return { ok: true };
        },
        admin_badge: async (b) => { if (!await run('ww_admin_badge', { p_player: id(b.id), p_badge: b.badge === true })) throw nobody(); return { ok: true }; },
        admin_give: async (b) => {
            const name = formOf(b.name), k = Names.keys(name);
            const r = await run('ww_admin_give', { p_player: id(b.id), p_name: name, p_read: k.read, p_look: k.look, p_badge: b.badge === true, p_now: iso(now()) });
            if (r.state === 'nobody') throw nobody();
            if (r.state !== 'ok') throw new No(409, r.state, Names.says(r.state, { name, other: r.other }));
            return { ok: true };
        },

        admin_list: async () => ({ list: await run('ww_reserved_list'), banned: await run('ww_admin_banned') }),
        admin_list_add: async (b) => {
            const name = formOf(b.name), inside = b.inside === true;
            await run('ww_admin_reserve', { p_name: name, p_inside: inside, p_now: iso(now()) });
            const all: { name: string; whale: number; badge: boolean }[] = await run('ww_admin_names');
            return { who: all.filter((p) => !p.badge && Names.reserved(p.name, [{ name, inside }])).slice(0, 50).map((p) => ({ name: p.name, whale: p.whale })) };
        },
        admin_list_drop: async (b) => { await run('ww_admin_unreserve', { p_name: typeof b.name === 'string' ? b.name : '' }); return { ok: true }; },
        admin_unban: async (b) => { if (!Number.isInteger(b.id)) throw bad('That isn’t there any more. Reload the page.'); await run('ww_admin_unban', { p_id: b.id }); return { ok: true }; }
    };

    return async function admin(b: Any, network: string): Promise<unknown> {
        if (b.action === 'admin_login') return await login(b, network);
        if (!Object.hasOwn(ACTIONS, b.action)) throw bad('That is not a question we know.');
        await check(b);
        return await ACTIONS[b.action](b);
    };
}
