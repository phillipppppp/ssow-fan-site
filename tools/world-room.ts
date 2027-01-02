// ============================================================
// Whale World's room at Cloudflare, on your own computer: the same rules
// (cloudflare/whale-town/room.js), without Cloudflare. Only for
// tools/dev-world.ts. tools/test-world-cloud.mjs tests the real program.
//
//     const room = homeRoom({ now, home, crowd });
//     room.deps          for the gate: the secret, the address, and who hears the switch
//     room.walk(req)     a line of a page (WebSocket)
//     room.fill()        20 pretend whales come in and walk around
//     room.chatter()     they say something now and then, and answer you
//
// crowd: there is room for you and your phone beside the 20. How the
// whales look comes from the public IPFS servers and is kept on this
// computer, outside of the project. WORLD_IPFS: other servers, for tests.
// ============================================================

import { createRequire } from 'node:module';
import { createRoom } from '../cloudflare/whale-town/room.js';
import { limitsOf, winterOf } from '../cloudflare/whale-town/snow.js';
import { createRules } from '../cloudflare/whale-town/chat-rules.js';
import { lookOf } from '../cloudflare/whale-town/look.js';
import { seal, unseal } from '../supabase/functions/whale-world/pass.js';

const require = createRequire(import.meta.url), Town = require('../world/map.js'), Game = require('../world/game.js'), Sky = require('../world/sky.js'), Words = require('./world-words.js'), Limits = require('./world-snow.js');
const KEPT = (Deno.env.get('LOCALAPPDATA') ?? Deno.env.get('TMPDIR') ?? '/tmp') + '/whale-world/looks';
const OTHER = Deno.env.get('WORLD_IPFS');
const TICK = 200, MINUTE = 60000, PAUSE = 400;

/* made-up names, and whales that are nobody's in particular: with fire, lasers, hats and none of it */
export const CROWD: [name: string, whale: number][] = [
    ['Salty Anchor', 2076], ['Bubbles', 100], ['Bibingka', 137], ['Captain Finn', 4890], ['Kuya Balyena', 174], ['mo', 211], ['Moonlit Harbour', 2804], ['Sir Splash', 248], ['Tita Tide', 285], ['Coral', 2837],
    ['Big Blue', 322], ['Nori', 359], ['Harpo', 9435], ['Lola Laguna', 396], ['Pearl Diver', 433], ['Krill Bill', 8429], ['Old Barnacle', 470], ['Seafoam', 507], ['Taho', 5172], ['WW 1234567890123', 544]
];

const LINES = [
    'gm whales 🐳', 'Kumusta kayo?', 'Anyone up for a game of Whale Pool?', 'I love this fountain', 'Magandang gabi po!', 'haha nice hat', 'Who is at the Cigar Lounge?', 'brb, getting coffee ☕', 'Ang ganda dito', 'My whale has lasers, yours too?',
    'Happy to be here with all of you', 'lol', 'Did you see the boat over there by the quay? I could look at it all day, it is so pretty.', 'Tara, poker tayo mamaya', 'See you at the New Year party! 🎆', 'The snow is falling ❄️', 'wen harbour?', 'Sige, ingat!'
];
const ANSWERS = ['Hi {}! 👋', 'gm {}', 'Welcome {}!', 'haha', 'So true, {}', 'Kumusta {}!', 'Nice to see you, {}'];

async function look(number: number) {
    if (OTHER) return await lookOf(number, OTHER);
    const file = KEPT + '/' + number + '.json';
    try { return JSON.parse(await Deno.readTextFile(file)); } catch { /* not yet */ }
    const one = await lookOf(number);
    try { await Deno.mkdir(KEPT, { recursive: true }); await Deno.writeTextFile(file, JSON.stringify(one)); } catch { /* then it is fetched again next time */ }
    return one;
}
/* one after the other: the public servers don't like many questions at once */
let busy: Promise<unknown> = Promise.resolve();
const inTurn = (number: number) => { const mine = busy.then(() => look(number)); busy = mine.catch(() => {}).then(() => new Promise((r) => setTimeout(r, PAUSE / 4))); return mine; };

export function homeRoom(o: { now: () => number; home: (origin: string) => string | null; crowd: boolean }) {
    const rules = createRules(Words.read());
    const secret = crypto.randomUUID() + crypto.randomUUID();
    let bad = false;                     /* the snowballs break, to try what happens then */
    const room = createRoom({ now: Date.now, map: Town, speed: Game.SPEED, look: inTurn, seats: o.crowd ? CROWD.length + 10 : 0, rules, winter: (t: number) => { if (bad) throw new Error('broken on purpose'); return winterOf(Sky)(t); }, limits: limitsOf(Limits.read()),
        seal: (what: Record<string, number>) => { const late = o.now() - Date.now(); return seal(secret, 'report', { ...what, said: what.said + late, at: what.at + late }); } });
    if (o.crowd) room.turn('everybody');
    const timer = setInterval(() => room.tick(), TICK);
    Deno.unrefTimer(timer);

    /* The clock of the gate can be turned in the test panel, and the room at Cloudflare has its own: so what counts here is how long a pass is good for */
    // deno-lint-ignore no-explicit-any
    const passOf = async (text: unknown): Promise<any> => { const p = await unseal(secret, 'walk', text), late = o.now() - Date.now(); return p && { ...p, at: p.at - late, until: p.until - late, quiet: p.quiet && p.quiet - late }; };

    async function walk(req: Request) {
        const [first, text] = (req.headers.get('sec-websocket-protocol') ?? '').split(',').map((s) => s.trim()), pass = await passOf(text);
        if (first !== 'whale-town' || !pass || !o.home(req.headers.get('origin') ?? '') || room.mode() === 'off' || room.mode() === 'testers' && pass.tester !== true) return new Response(null, { status: 403 });
        const { socket, response } = Deno.upgradeWebSocket(req, { protocol: 'whale-town' });
        // deno-lint-ignore no-explicit-any
        let seat: any = null;
        socket.onopen = () => { seat = room.come({ send: (t: string) => socket.send(t), close: (c: number) => socket.close(c) }, pass); };
        socket.onmessage = async (m) => {
            if (!seat) return;
            if (typeof m.data !== 'string' || !m.data.startsWith('{"pass":"')) { room.hear(seat, m.data); return; }
            if (!room.spend(seat)) return;
            let next = null;
            try { next = await passOf(JSON.parse(m.data).pass); } catch { /* nonsense */ }
            if (next) room.renew(seat, next); else room.nonsense(seat);
        };
        socket.onclose = () => { if (seat) room.gone(seat); };
        socket.onerror = () => {};
        return response;
    }

    /* ---------- the pretend whales: they say where they are like a page does ---------- */

    // deno-lint-ignore no-explicit-any
    let crowd: any[] = [], heard = (_: string) => {};
    function fill(who?: string[]) {      /* who: the made-up words that stand for them */
        const any = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];
        /* where people meet: by the fountain, where everybody arrives, on the round floor and at the doors */
        const spots = [Town.start, Town.start, { x: 480, y: 660 }, { x: 960, y: 700 }, ...Town.doors.map((d: { back: { x: number; y: number } }) => d.back)];
        const place = () => { const s = any(spots); for (let n = 0; n < 40; n++) { const p = { x: s.x + (Math.random() - 0.5) * 300, y: s.y + (Math.random() - 0.5) * 130 }; if (Town.free(p.x, p.y)) return p; } return s; };
        /* where the real players are: the first pretend whale hears it like everybody */
        const names = new Set(CROWD.map((c) => c[0])), players = new Map<string, { x: number; y: number }>();
        const watch = (t: string) => {
            const m = JSON.parse(t);
            for (const p of m.in ?? []) if (!names.has(p[1])) players.set(p[0], { x: p[3] / 10, y: p[4] / 10 });
            for (const p of m.at ?? []) if (players.has(p[0])) players.set(p[0], { x: p[1] / 10, y: p[2] / 10 });
            for (const id of m.out ?? []) players.delete(id);
        };
        const all = CROWD.map(([name, whale], i) => {
            const p = place(), w = Game.whale(Math.round(p.x), Math.round(p.y));
            const pass = () => ({ who: who?.[i] ?? 'crowd ' + i, name, badge: i === 3, whale, unseen: false, tester: false, at: Date.now(), until: Date.now() + 7 * MINUTE });
            const seat = room.come({ send(t: string) { if (!i) { heard(t); watch(t); } }, close() {} }, pass());
            return { w, seat, pass, to: p, rest: 1000 + Math.random() * 6000, stuck: 0, said: '', plays: false };
        });
        crowd = all;
        /* every few seconds one of them comes near a player and throws at them, from near by or from far away */
        Deno.unrefTimer(setInterval(() => {
            const you = any([...players.values()]);
            if (!you) return;
            const far = (a: { w: { x: number; y: number } }) => Math.hypot(a.w.x - you.x, a.w.y - you.y), free = all.filter((a) => !a.plays), here = free.filter((a) => far(a) < 210 && far(a) > 40 && Town.snowy(a.w.x, a.w.y) && a.w.move !== 'walk');
            if (here.length) { play(any(here), you); return; }
            const next = free.sort((a, b) => far(a) - far(b))[0];
            for (let n = 0; next && n < 60; n++) { const p = { x: you.x + (Math.random() - 0.5) * 400, y: you.y + (Math.random() - 0.5) * 120 }, d = Math.hypot(p.x - you.x, p.y - you.y); if (d > 60 && d < 205 && Town.free(p.x, p.y) && Town.snowy(p.x, p.y)) { next.to = p; next.rest = 0; break; } }
        }, 8000));
        /* now and then one of them picks up snow and throws it at somebody near, or just away */
        // deno-lint-ignore no-explicit-any
        const play = (a: any, me?: { x: number; y: number }) => {
            const later = (ms: number, does: () => void) => Deno.unrefTimer(setTimeout(does, ms));
            a.plays = true;
            a.rest = 7000;
            later(400, () => room.hear(a.seat, '{"scoop":1}'));
            later(700, () => room.hear(a.seat, '{"scoop":0}'));
            for (let i = 0; i < 4; i++) later(1300 + i * 1300, () => {
                /* at the player where they are by now, and not every ball is a good one */
                const you = me && [...players.values()].find((p) => Math.hypot(p.x - a.w.x, p.y - a.w.y) < 215);
                const near = you ? [{ w: { x: you.x + (Math.random() - 0.5) * 50, y: you.y - 30 + (Math.random() - 0.5) * 30 } }] : all.filter((b) => b !== a && Math.hypot(b.w.x - a.w.x, b.w.y - a.w.y) < 200), to = near.length ? any(near).w : { x: a.w.x + (Math.random() - 0.5) * 300, y: a.w.y + (Math.random() - 0.5) * 120 };
                room.hear(a.seat, JSON.stringify({ throw: [to.x, to.y].map((v, k) => Math.round(Math.max(0, Math.min(k ? Town.h : Town.w, v)) * 10)) }));
            });
            later(6500, () => { a.plays = false; });
        };
        const WAYS = ['right', 'left', 'down', 'up'];
        let last = Date.now(), n = 0;
        Deno.unrefTimer(setInterval(() => {
            const now = Date.now(), past = Math.min(200, now - last);
            last = now;
            n++;
            for (const a of all) {
                const dx = a.to.x - a.w.x, dy = a.to.y - a.w.y, far = Math.hypot(dx, dy), x = a.w.x, y = a.w.y;
                if (a.rest > 0) { a.rest -= past; Game.step(a.w, { x: 0, y: 0 }, past, Town); }
                else if (far < 6 || a.stuck > 700) { a.rest = 1500 + Math.random() * 9000; a.stuck = 0; a.to = place(); Game.step(a.w, { x: 0, y: 0 }, past, Town); }
                /* like with the arrow keys: along the longer way first, then the rest */
                else { const long = Math.abs(dx) > 6 && (Math.abs(dy) <= 6 || a.w.way === 'right' || a.w.way === 'left' || Math.abs(dx) > Math.abs(dy) * 2); Game.step(a.w, long ? { x: Math.sign(dx), y: Math.abs(dy) > 40 ? Math.sign(dy) : 0 } : { x: 0, y: Math.sign(dy) }, past, Town); a.stuck = Math.hypot(a.w.x - x, a.w.y - y) < past * 0.02 ? a.stuck + past : 0; }
                if (a.rest > 5000 && !a.plays && Math.random() < 0.012 && Town.snowy(a.w.x, a.w.y)) play(a);
                if (n % 4) continue;
                const text = JSON.stringify([Math.round(a.w.x * 10), Math.round(a.w.y * 10), WAYS.indexOf(a.w.way), a.w.move === 'walk' ? 1 : 0]);
                if (text !== a.said) room.hear(a.seat, a.said = text);
            }
            if (n % 6000 === 0) for (const a of all) room.renew(a.seat, a.pass());      /* every five minutes */
        }, 50));
    }

    // deno-lint-ignore no-explicit-any
    function obey(order: any): number {
        const at = order.at - (o.now() - Date.now());
        if (order.who) room.quiet(order.who, order.quiet - (o.now() - Date.now()), at); else if (order.chat) return room.talk(order.chat, at) ? 200 : 409; else if (order.still) return room.snows() === 'off' ? 410 : 200; else if (order.snow) { bad = false; return room.snow(order.snow, at) ? 200 : 409; } else room.turn(order.mode);
        return 200;
    }

    /* like the messages of real players: they go through the same checks. false: the lists of words are not on this computer */
    function chatter() {
        if (!room.talk('everybody')) return false;
        const any = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)], names = new Set(CROWD.map((c) => c[0])), say = (a: { seat: unknown }, text: string) => room.hear(a.seat, JSON.stringify({ say: text }));
        const next = () => Deno.unrefTimer(setTimeout(() => { say(any(crowd), any(LINES)); next(); }, 3500 + Math.random() * 6000));
        next();
        heard = (t) => { for (const m of JSON.parse(t).said ?? []) if (!names.has(m[2])) Deno.unrefTimer(setTimeout(() => say(any(crowd), any(ANSWERS).replace('{}', m[2])), 1200 + Math.random() * 1800)); };
        return true;
    }

    return {
        walk, fill, chatter, talk: (mode: string) => room.talk(mode), snow: (mode: string): boolean => room.snow(mode), broken: () => { bad = true; },
        deps: {
            secret: () => secret, url: () => 'http://localhost:8080',      /* the page goes to where it came from itself: see world.js */
            ask: async (_: string, init: RequestInit) => { const order = await unseal(secret, 'switch', init.body); return new Response(null, { status: order ? obey(order) : 403 }); }
        }
    };
}
