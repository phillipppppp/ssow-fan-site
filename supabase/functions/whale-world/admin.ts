// ============================================================
// Whale World's admin page (world/admin.html): names, the list of
// reserved names, and the emergency switch.
//
//   admin_login     { password } → a pass that lasts 2 hours
//   admin_town      is the gate open, how many are in town
//   admin_close     { closed }
//   admin_find      { whale } or { name } → players. For a whale also
//                   its owner right now and who walks with it.
//   admin_names     { offset? } → all names, the newest first
//   admin_hide      { wallet, hidden }: others see “Whale” instead
//   admin_reset     { wallet, name }: this name is taken away for good,
//                   and the player picks a new one. When it is not the
//                   player's name any more, nothing happens.
//   admin_give      { wallet, whale?, name, badge }: also a reserved one
//   admin_badge     { wallet, badge }
//   admin_list      the reserved names, and those that were taken away
//   admin_list_add  { name, inside } → who has such a name already
//   admin_list_drop { name }      admin_unban { id }
//
// The password is the WORLD_ADMIN_PASSWORD secret, only for this page.
// It works like the other admin pages of the site: compared in constant
// time, never logged, kept or sent back. A pass is "<expiry in ms>.<HMAC
// of it>", keyed from the password mixed with a server-only key: a new
// password signs everybody out. Tries are counted before the password
// is checked, 5 an hour from one network and 30 in all; a right one
// gives its try back.
//
// This is the only place that sends wallet addresses out, because the
// owner has to give a name to the right one.
// ============================================================

import { address } from './message.ts';
import * as Names from './names.ts';

// deno-lint-ignore no-explicit-any
type Any = any;

const PASSWORD_MIN = 16, PASS_MS = 2 * 3600000, HOUR = 3600000;
const PER_NETWORK = 5, TOTAL = 30;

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
    ownersOf: (whales: number[]) => Promise<Map<number, string | null>>;
    printOfNetwork: (network: string) => Promise<string>;
    password: () => string | undefined; serverKey: () => string | undefined;
}) {
    const { run, now, No } = o, iso = (t: number) => new Date(t).toISOString();
    const bad = (text: string) => new No(400, 'bad', text), nobody = () => new No(404, 'nobody', 'This player has no name yet.');

    /* off until the secret is set, at least 16 characters long (and the server's key is there) */
    function secret() {
        const pw = o.password(), key = o.serverKey();
        if (typeof pw !== 'string' || pw.length < PASSWORD_MIN || typeof key !== 'string' || key.length < PASSWORD_MIN) throw new No(503, 'off', 'The admin page isn’t set up yet.');
        return { pw, key };
    }
    const sign = async (s: { pw: string; key: string }, until: string) => b64url(await hmac(await hmac(enc.encode(s.key), 'whale-world admin pass|' + s.pw), 'pass|' + until));

    async function login(b: Any, network: string) {
        const s = secret(), t = now(), slot = iso(Math.floor(t / HOUR) * HOUR), who = await o.printOfNetwork(network);
        const may = await run('ww_count', { p_what: 'admin', p_who: who, p_slot: slot, p_most: PER_NETWORK })
            && await run('ww_count', { p_what: 'admin', p_who: '*', p_slot: slot, p_most: TOTAL });
        if (!may) throw new No(429, 'slow_down', 'Too many tries. Wait for the next hour.');
        if (!same(await digest(typeof b.password === 'string' ? b.password : ''), await digest(s.pw))) throw new No(401, 'signed_out', 'Wrong password.');
        for (const one of [who, '*']) await run('ww_uncount', { p_what: 'admin', p_who: one, p_slot: slot });
        const until = t + PASS_MS;
        return { pass: until + '.' + await sign(s, String(until)), expires: until };
    }
    async function check(b: Any) {
        const s = secret(), t = now(), m = typeof b.pass === 'string' && b.pass.length < 100 ? /^(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(b.pass) : null;
        const good = m && same(enc.encode(await sign(s, m[1])), enc.encode(m[2])) && Number(m[1]) > t && Number(m[1]) <= t + PASS_MS + 60000;
        if (!good) throw new No(401, 'signed_out', 'Please sign in again.');
    }

    /* ---------- what a request may hold ---------- */

    function wallet(v: unknown): string { const w = address(v); if (!w) throw bad('That is not a wallet address.'); return w; }
    function whale(v: unknown): number { if (!Number.isInteger(v) || (v as number) < 0 || (v as number) > 9999) throw bad('Whale numbers go from 0 to 9999.'); return v as number; }
    function formOf(v: unknown): string { const r = Names.check(v, [], true); if ('why' in r) throw bad(r.says); return r.name; }
    const offset = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < 1000000 ? v : 0);
    const players = (args: Any) => run('ww_admin_players', { p_whale: null, p_wallets: null, p_text: null, p_read: null, p_look: null, p_offset: 0, p_now: iso(now()), ...args });

    const ACTIONS: Record<string, (b: Any) => Promise<unknown>> = {
        admin_town: async () => ({ now: now(), ...await run('ww_admin_town', { p_now: iso(now()) }) }),
        admin_close: async (b) => { await run('ww_mark', { p_what: 'closed', p_at: b.closed === true ? iso(now()) : null }); return { ok: true }; },

        admin_find: async (b) => {
            if (b.whale === undefined) {
                if (typeof b.name !== 'string' || !b.name.trim() || b.name.length > 40) throw bad('Type a whale number or a part of a name.');
                const k = Names.keys(b.name.normalize('NFKC'));                    // also what only looks like it
                return { now: now(), ...await players({ p_text: b.name.trim(), p_read: k.read || null, p_look: k.look || null }) };
            }
            const n = whale(b.whale), owner = (await o.ownersOf([n]).catch(() => new Map<number, string | null>())).get(n) ?? null;
            const here = await run('ww_admin_seat', { p_whale: n, p_now: iso(now()) });
            return { now: now(), whale: n, owner, here, ...await players({ p_whale: n, p_wallets: [owner, here].filter(Boolean) }) };
        },
        admin_names: async (b) => ({ now: now(), ...await players({ p_offset: offset(b.offset) }) }),

        admin_hide: async (b) => { if (!await run('ww_admin_hide', { p_wallet: wallet(b.wallet), p_hidden: b.hidden !== false })) throw nobody(); return { ok: true }; },
        admin_reset: async (b) => {
            if (typeof b.name !== 'string' || !b.name) throw bad('Which name?');
            const state = await run('ww_admin_reset', { p_wallet: wallet(b.wallet), p_name: b.name });
            if (state === 'changed') throw new No(409, 'changed', 'This player has just changed the name. Please look at the new one first.');
            if (state !== 'ok') throw nobody();
            return { ok: true };
        },
        admin_badge: async (b) => { if (!await run('ww_admin_badge', { p_wallet: wallet(b.wallet), p_badge: b.badge === true })) throw nobody(); return { ok: true }; },
        admin_give: async (b) => {
            const name = formOf(b.name), k = Names.keys(name);
            const r = await run('ww_admin_give', {
                p_wallet: wallet(b.wallet), p_whale: b.whale === undefined || b.whale === null ? null : whale(b.whale),
                p_name: name, p_read: k.read, p_look: k.look, p_badge: b.badge === true, p_now: iso(now())
            });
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
