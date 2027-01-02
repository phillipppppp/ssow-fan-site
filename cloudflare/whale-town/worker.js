/* ============================================================
   Whale World — our server at Cloudflare, where checked holders see
   each other walk, and can chat. One room for the whole square, 20 whales at most.

       GET  /walk     a line (WebSocket) into the room. The pass comes as its second "protocol": so it is in no address and in no log
       POST /switch   an order from our login server: off, testers or everybody, the same for the chat and the snowballs, or who may only read in the chat.
                      Or a question: are the snowballs still on? 200: yes, 410: no, they broke

   Everything else is refused, and so is everybody without a good pass,
   before the room gets to know about it. Without SECRET it is off.
   The rules of the room are in room.js. What people say is not kept and
   not in a log. WORDS_FILIPINO and WORDS_ENGLISH are the lists of bad
   words, private like SECRET (tools/world-words.js): without both of
   them the chat can't be turned on (409), and walking goes on. SNOW_LIMITS is
   private too, and the same goes for the snowballs without it. When all of this is away or its
   free limit is used up, the town goes on without other whales.
   ============================================================ */

import { DurableObject } from 'cloudflare:workers';
import Town from '../../world/map.js';
import Game from '../../world/game.js';
import Sky from '../../world/sky.js';
import { seal, unseal } from '../../supabase/functions/whale-world/pass.js';
import { createRoom } from './room.js';
import { limitsOf, winterOf } from './snow.js';
import { createRules } from './chat-rules.js';
import { lookOf } from './look.js';

const PROTOCOL = 'whale-town', MINUTE = 60000, TICK = 200, ROUND = 5000;
const no = (status) => new Response(null, { status });

/* a pass as our login server makes it, or null */
async function passOf(env, text) {
    const p = await unseal(env.SECRET, 'walk', text);
    return p && typeof p.who === 'string' && p.who && typeof p.name === 'string' && p.name && p.name.length <= 32 && Number.isInteger(p.whale) && p.whale >= 0 && p.whale <= 9999
        && Number.isFinite(p.at) && Number.isFinite(p.until) && p.until > Date.now() ? p : null;
}
const passIn = (req) => { const [first, text, more] = (req.headers.get('Sec-WebSocket-Protocol') || '').split(',').map((s) => s.trim()); return first === PROTOCOL && text && more === undefined ? text : ''; };
const isMode = (v) => ['off', 'testers', 'everybody'].includes(v);
/* { mode }, { chat }, { snow }, { still }, or { who, quiet: until when } */
const orderOf = async (env, text) => {
    const o = await unseal(env.SECRET, 'switch', text), good = o && (isMode(o.mode) || isMode(o.chat) || isMode(o.snow) || isMode(o.still) || typeof o.who === 'string' && !!o.who && Number.isFinite(o.quiet));
    return good && Math.abs(Date.now() - o.at) < 2 * MINUTE ? o : null;
};
const rulesOf = (env) => { try { return [env.WORDS_FILIPINO, env.WORDS_ENGLISH].every((l) => typeof l === 'string' && createRules([l])) ? createRules([env.WORDS_FILIPINO, env.WORDS_ENGLISH]) : null; } catch { return null; } };

export default {
    async fetch(req, env) {
        const { pathname } = new URL(req.url), room = () => env.SQUARE.get(env.SQUARE.idFromName('square'), { locationHint: 'apac' });
        if (pathname === '/walk' && req.method === 'GET' && req.headers.get('Upgrade') === 'websocket') {
            if (!String(env.HOMES || '').split(' ').includes(req.headers.get('Origin') || 'nowhere') || !await passOf(env, passIn(req))) return no(403);
            return await room().fetch(req);
        }
        if (pathname === '/switch' && req.method === 'POST') {
            if (Number(req.headers.get('Content-Length') ?? 1e9) > 1000) return no(403);
            const text = await req.text();
            return await orderOf(env, text) ? await room().fetch(req.url, { method: 'POST', body: text }) : no(403);
        }
        return no(404);
    }
};

export class Square extends DurableObject {
    constructor(ctx, env) {
        super(ctx, env);
        this.timer = this.round = null;
        this.room = createRoom({ now: Date.now, map: Town, speed: Game.SPEED, look: (n) => this.look(n), wake: () => this.wake(), rules: rulesOf(env), winter: winterOf(Sky), limits: limitsOf(env.SNOW_LIMITS), broke: () => this.broke(), seal: (what) => seal(env.SECRET, 'report', what) });
        ctx.blockConcurrencyWhile(async () => { 
            this.order = await ctx.storage.get('order') || { mode: 'off', at: 0 };
            this.chat = await ctx.storage.get('chat') || { mode: 'off', at: 0 };
            this.snow = await ctx.storage.get('snow') || { mode: 'off', at: 0 };
            this.room.turn(this.order.mode);
            this.room.talk(this.chat.mode, this.chat.at);
            this.room.snow(this.snow.mode, this.snow.at);
        });
    }
    /* what is new goes out together, five times a second. While somebody is there, we look now and then who has to leave. */
    wake() {
        this.timer = this.timer || setTimeout(() => { this.timer = null; this.room.tick(); }, TICK);
        if (this.room.size() && !this.round) this.round = setInterval(() => { if (this.room.size()) this.room.tick(); else { clearInterval(this.round); this.round = null; } }, ROUND);
    }
    /* The snowballs broke: they stay off, also after a restart, until the owner turns them on again */
    broke() {
        this.snow = { mode: 'off', at: this.snow.at };
        this.ctx.waitUntil(this.ctx.storage.put('snow', this.snow));
    }
    /* once fetched, a look is kept: the public servers don't like to be asked again and again */
    async look(number) {
        const kept = await this.ctx.storage.get('look:' + number);
        if (kept) return kept;
        const look = await lookOf(number, this.env.IPFS);
        await this.ctx.storage.put('look:' + number, look);
        return look;
    }

    async fetch(req) {
        if (req.method === 'POST') {
            const order = await orderOf(this.env, await req.text());
            if (order && order.who) { this.room.quiet(order.who, order.quiet, order.at); return no(200); }
            if (order && order.still) return no(this.room.snows() === 'off' ? 410 : 200);     /* 410 only when they are really off */
            if (order && order.chat) {
                if (order.at <= this.chat.at) return no(403);
                if (order.chat !== 'off' && !this.room.talk(order.chat, order.at)) { this.room.talk(this.chat.mode, this.chat.at); return no(409); }
                this.chat = { mode: order.chat, at: order.at };
                this.room.talk(order.chat, order.at);
                await this.ctx.storage.put('chat', this.chat);
                return no(200);
            }
            if (order && order.snow) {
                if (order.at <= this.snow.at) return no(403);
                if (!this.room.snow(order.snow, order.at)) { this.room.snow(this.snow.mode, this.snow.at); return no(409); }
                this.snow = { mode: order.snow, at: order.at };
                await this.ctx.storage.put('snow', this.snow);
                return no(200);
            }
            if (!order || order.at <= this.order.at) return no(403);
            this.order = { mode: order.mode, at: order.at };
            this.room.turn(order.mode);
            await this.ctx.storage.put('order', this.order);
            return no(200);
        }
        const pass = await passOf(this.env, passIn(req)), mode = this.room.mode();
        if (!pass || mode === 'off' || mode === 'testers' && pass.tester !== true) return no(403);
        const [theirs, ours] = Object.values(new WebSocketPair());
        ours.accept();
        const seat = this.room.come(ours, pass);
        if (seat) {
            ours.addEventListener('message', (m) => this.hear(seat, m.data));
            ours.addEventListener('close', () => { this.room.gone(seat); try { ours.close(); } catch { /* it is closed */ } });
            ours.addEventListener('error', () => this.room.gone(seat));
        }
        return new Response(null, { status: 101, webSocket: theirs, headers: { 'Sec-WebSocket-Protocol': PROTOCOL } });
    }
    async hear(seat, data) {
        if (typeof data !== 'string' || !data.startsWith('{"pass":"')) { this.room.hear(seat, data); return; }
        if (!this.room.spend(seat)) return;
        let text = null;
        try { text = data.length <= 1200 ? JSON.parse(data).pass : null; } catch { /* nonsense */ }
        const pass = await passOf(this.env, text);
        if (pass) this.room.renew(seat, pass); else this.room.nonsense(seat);
    }
}
