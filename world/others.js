/* ============================================================
   Whale World — the other whales in the town.

       const others = WorldOthers.start({ me, map, add, remove, make, guest, shown });
       others.town(town);               the gate's answer: { url, pass } of the room where whales see each other, or null
       others.step(16);                 one moment later: says where you are, and lets the others walk
       others.rest();                   the page goes to sleep: say that you stand still
       others.pulse();                  every few seconds, also while nobody looks at the page: is the line still there?
       others.wake();                   you are back at the page: find out right now
       others.leave();                  you are out of town

   me() and map(): your whale, or null at the entrance, and the town.
   add(whale), remove(whale): somebody comes and goes, a whale as in
   game.js. make(picture, traits) → what draws it (whale-art.js).
   shown(): from now on the others can see you, unless you hide.
   chat: { may(voice), said(whale, message), no(why) }, see chat.js; the
   whale is null when it can't be seen yet. others.talk(text) says
   something: false when there is no line. others.report(number) asks the
   room for that message, sealed for our login server: it comes with
   chat.sealed(number, text), null when the room doesn't know it any more.
   chat.lost(yes): no line to the room, for longer than a moment; or it is
   back. chat.missed({ list, gap }) comes with every new line: what was
   said in the last minutes, or null when the room doesn't know that you
   were here just now; gap: so many ms you heard nothing, null for the
   first line of this page. pass(): please get a new pass, ours is too old.

   snow: { may(yes, balls, holds, wait, open, pace), threw(whale, x, y),
   struck(whale, word, x, y, by) }, see snow.js.
   others.hits(yes): snowballs can hit you. others.scoop(yes) begins to pick up snow or lets go, others.toss(x, y) throws; false when there is no line.

   A quiet line can be lost without a word: a router forgets it, a laptop
   sleeps, a phone is locked. So we ask now and then (PING), and without
   an answer we open a new one.

   The room is ours, at Cloudflare (cloudflare/whale-town, there you find
   what is said on the line). It only tells names and looks, no numbers
   of whales. Without it, or when the line breaks, you walk on alone:
   nothing in here ever stops the game or moves your own whale.

   Positions come five times a second, and not evenly. So a whale walks
   along the way it is told a little later than it really was (LATE),
   and a bit faster or slower to stay that far behind: that is smooth.

   No page in here: tools/test-world-others.mjs checks all of this.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./game.js'));
    else root.WorldOthers = factory(root.WorldGame);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Game) {
    'use strict';

    const WAYS = ['right', 'left', 'down', 'up'];                /* on the line a way is its place in here */
    const SAY = 200;                     /* ms: where you are, five times a second at most, and only when it is new */
    const LATE = 300, EVEN = 220;        /* ms: so far behind they walk; so slowly their speed changes */
    const FAR = 330;                     /* art pixels: who is farther behind than this, after a sleep of the page, is there at once */
    const COAST = 350;                   /* ms: the legs go on when the next position is late */
    const PLAIN = 5000;                  /* ms: without its look somebody shows up as a plain whale */
    const HOLD = 5000, FIRST = 1500;     /* ms: after a broken line the others stay so long; so long the room may take to say who is there */
    const ANSWER = 10000;                /* ms: a line that isn't open by then is broken */
    const TRIES = [2, 5, 15, 30, 60, 120];       /* seconds until the next try, one after the other; then only with a new pass */
    const GOOD = 30000, FULL = 5 * 60000;      /* ms: a line that held so long was a good one; until the next try when the room is full: each counts for the free plan */
    const PING = 20000, PONG = 8000, QUICK = 3000;       /* ms: after so much silence we ask; so long the room may take, and when you have just come back */
    const SLEPT = 15000;                 /* ms: after a longer break than this between two pulses the computer has slept */
    const LOST = 3000;                   /* ms without a line until you get to know it */
    const OLD = 6.5 * 60000;             /* ms: a pass is good for 7 minutes */
    const DOUBT = 600, DOUBTS = 10;      /* ms of silence after a step that the room doesn't believe; so many and we begin again */
    const MANY = 40, LOOKS = 60;         /* whales in town, and looks that are kept */
    /* why the room closes a line, see its room.js. After ASKS it doesn't come back by itself, only with the next pass */
    const CODES = { elsewhere: 4001, full: 4003, cheat: 4008, off: 4010 }, OVER = 4004, ASKS = [CODES.elsewhere, CODES.cheat, CODES.off];

    const VOICES = ['off', 'read', 'muted', 'write'];
    const isId = function (v) { return typeof v === 'string' && /^[0-9a-f]{12}$/.test(v); };
    const list = function (v) { return Array.isArray(v) ? v.filter(Array.isArray) : []; };

    function start(o) {
        const now = o.now || function () { return performance.now(); }, random = o.random || Math.random;
        const chat = o.chat || { may: function () {}, said: function () {}, no: function () {}, sealed: function () {}, lost: function () {}, missed: function () {} };
        const snow = o.snow || { may: function () {}, threw: function () {}, struck: function () {} };
        const time = o.time || Date.now;                         /* a clock that also goes on while the computer sleeps */
        const pass = o.pass || function () {};
        const open = o.open || function (url, words) { return new WebSocket(url, words); };
        const all = new Map();           /* id -> { w: the whale, path: where it goes, ... } */
        let way = null, since = 0;       /* the newest { url, pass }, and since when */
        let line = null;                 /* { ws, at, open: since when or 0, url, pass, told, first: nothing has been heard yet } */
        let beat = null;                 /* the last pulse, by that clock */
        let asks = false;                /* a new pass is on its way */
        let next = 0, tries = 0, waits = false;                  /* when it may try again; waits: only with a new pass */
        let hold = 0;                    /* until then the others stay after a broken line */
        let said = '', saidAt = 0, doubts = [];
        let heard = null;                /* when the room last said anything, by that clock; null: never on this visit */
        let plays = false;               /* the room: are there snowballs for you? */
        let gone = 0, tells = false;     /* without a line since when, or 0; do you know it? */

        /* ---------- the line ---------- */

        function town(t) {
            let url = null;
            try { url = t && typeof t.pass === 'string' && t.pass ? new URL('/walk', t.url) : null; } catch (e) { /* not an address */ }
            if (!url || !/^https?:$/.test(url.protocol)) { way = null; cut(); clear(); return; }
            url.protocol = url.protocol === 'http:' ? 'ws:' : 'wss:';
            way = { url: url.href, pass: t.pass };
            since = time();
            if (asks) { asks = false; if (!line) next = 0; }
            if (waits) { waits = false; tries = 0; next = 0; }
            if (line && line.open) renew();
        }
        function renew() {
            if (line.url !== way.url) { cut(); return; }
            if (line.pass === way.pass) return;
            line.pass = way.pass;
            line.ws.send(JSON.stringify({ pass: way.pass }));
        }
        function connect() {
            const mine = line = { ws: null, at: now(), open: 0, url: way.url, pass: way.pass, told: false, first: true, asked: 0, may: PONG, heard: time(), snows: 0 };
            if (!gone) gone = now();
            try { mine.ws = open(way.url, ['whale-town', way.pass]); } catch (e) { broken(0); return; }
            mine.ws.onopen = function () { if (line !== mine) return; mine.open = now(); mine.heard = time(); said = ''; saidAt = 0; doubts = []; if (way) renew(); if (line === mine) { say(); mine.ws.send('{"missed":1}'); } };
            mine.ws.onmessage = function (m) { if (line === mine) hear(m.data); };
            mine.ws.onclose = function (e) { if (line === mine) broken(e.code); };
        }
        function cut() {
            const l = line;
            line = null;
            if (l && l.ws) try { l.ws.close(); } catch (e) { /* it is over already */ }
        }
        function broken(code) {
            const l = line, t = now();
            cut();
            if (!gone) gone = t;
            if (code === OVER) since = -Infinity;                    /* the room says that our pass is too old, whatever our clock says */
            if (code === CODES.off) { gone = 0; chat.may('off'); }
            if (ASKS.includes(code)) { waits = true; clear(); return; }
            if (code === CODES.full) { next = t + FULL; clear(); return; }
            if (l.open && t - l.open > GOOD) tries = 0;
            if (tries >= TRIES.length) { waits = true; clear(); return; }
            next = t + TRIES[tries++] * 1000 * (0.8 + 0.4 * random());      /* not everybody at the same moment */
            if (!hold) hold = t + HOLD;
        }

        /* what a line needs, also while nobody looks at the page */
        function tend() {
            const t = now(), l = line;
            if (l && !l.open && t - l.at > ANSWER) broken(0);
            if (l && l === line && l.open) {
                if (l.asked && t - l.asked > l.may) { tries = 0; broken(0); next = t; }                /* it was good until now: don't wait */
                else if (!l.asked && quiet(l) > PING) ping(PONG);
            }
            if (!line && way && o.me()) { if (time() - since > OLD) { asks = true; pass(); } else if (!waits && t >= next) connect(); }
            if (gone && !tells && t - gone > LOST) chat.lost(tells = true);
        }
        const quiet = function (l) { return Math.abs(time() - l.heard); };
        function ping(may) { line.asked = now(); line.may = may; line.ws.send('{"ping":1}'); }
        function wake() {
            if (line && line.open && quiet(line) > 1000) { if (!line.asked) ping(QUICK); else line.may = Math.min(line.may, QUICK); }
            if (!line && !waits) next = Math.min(next, now());
            tend();
        }

        /* Every few seconds. Much later than that: the computer was asleep, and nobody tells the page. */
        function pulse() {
            const t = time(), slept = beat !== null && Math.abs(t - beat) > SLEPT;
            beat = t;
            if (slept) wake(); else tend();
        }

        /* where you are, when it is new. now_: also when it was just said */
        function say(now_, still) {
            const me = o.me(), t = now();
            if (!me || !line || !line.open || !now_ && t - saidAt < SAY || line.ws.bufferedAmount > 2000) return;
            if (doubts.length && t - doubts[doubts.length - 1] < DOUBT) return;
            const text = words(still);
            if (text === said) return;
            line.ws.send(text);
            said = text;
            saidAt = t;
        }

        function words(still) { const me = o.me(); return me ? JSON.stringify([Math.round(me.x * 10), Math.round(me.y * 10), Math.max(0, WAYS.indexOf(me.way)), me.move === 'walk' && !still ? 1 : 0]) : ''; }

        function talk(text) {
            if (!line || !line.open) return false;
            line.ws.send(JSON.stringify({ say: text }));
            return true;
        }

        function report(number) {
            if (!line || !line.open) return false;
            line.ws.send(JSON.stringify({ report: number }));
            return true;
        }

        /* Snow: first where you stand, because the room looks whether there is any. The room counts these in its
           answers: one from before the last says nothing new. */
        function white(what, where) {
            if (!line || !line.open) return false;
            if (where) say(true);
            line.snows++;
            line.ws.send(JSON.stringify(what));
            return true;
        }
        function scoop(yes) { return white({ scoop: yes ? 1 : 0 }, true); }
        function hits(yes) { return white({ hits: yes ? 1 : 0 }); }
        /* The room turns your whale by itself, so while you stand there is nothing more to say: that saves every second message */
        function toss(x, y) {
            const map = o.map(), on = function (v, most) { return Math.round(Math.max(0, Math.min(most, v)) * 10); }, now_ = words(), same = function (t) { return t.replace(/\d,(\d)]$/, '$1'); };
            if (!white({ 'throw': [on(x, map.w), on(y, map.h)] })) return false;
            if (said && same(said) === same(now_)) said = now_;
            return true;
        }

        /* ---------- what the room says ---------- */

        function hear(text) {
            let m = null;
            try { m = JSON.parse(text); } catch (e) { /* nonsense */ }
            if (!m || typeof m !== 'object') return;
            const gap = heard === null ? null : time() - heard;
            heard = time();
            line.heard = heard;
            line.asked = gone = 0;
            if (tells) chat.lost(tells = false);
            const here = list(m['in']);
            /* after a broken line: who isn't there any more? */
            if (line.first) { line.first = false; hold = 0; Array.from(all.keys()).forEach(function (id) { if (!here.some(function (c) { return c[0] === id; })) drop(id); }); }
            here.forEach(function (c) { come(c[0], c[1], c[2], c.slice(3)); });
            list(m.at).forEach(function (p) { go(all.get(p[0]), p.slice(1)); });
            list(m.name).forEach(function (n) { const one = all.get(n[0]); if (one) one.w.tag = tag(n[1], n[2]); });
            list(m.look).forEach(function (l) { if (all.has(l[0]) && typeof l[1] === 'string') look(all.get(l[0]), l[1], l[2]); });
            if (VOICES.includes(m.chat)) chat.may(m.chat);
            /* the news before the answer may have come first: what counts is how long it was quiet before this line */
            if (line.gap === undefined) { line.gap = gap; if (plays && !m.snow) snow.may(plays = false, 0); }
            if (m.missed !== undefined) chat.missed({ list: Array.isArray(m.missed) ? list(m.missed).map(old).filter(Boolean) : null, gap: line.gap });
            list(m.said).forEach(spoken);
            if (typeof m.no === 'string') chat.no(m.no);
            list(m.report).forEach(function (r) { chat.sealed(r[0], typeof r[1] === 'string' ? r[1] : null); });
            if (Array.isArray(m.pace) && m.pace.length === 4 && m.pace.every(function (n) { return Number.isInteger(n) && n > 0 && n < 60000; })) line.pace = m.pace;
            if (Array.isArray(m.snow) && m.snow.every(Number.isInteger) && (m.snow[2] === line.snows || !m.snow[0])) snow.may(plays = m.snow[0] === 1, Math.max(0, Math.min(99, m.snow[1])), m.snow[3] === 1, Math.max(0, Math.min(60, m.snow[4] || 0)), m.snow[5] !== 0, line.pace);
            list(m['throw']).forEach(function (b) { const one = all.get(b[0]), at = spot([b[1], b[2], 0, 0]); if (one && one.shows && at) snow.threw(one.w, at.x, at.y); });
            list(m.hit).forEach(function (h) {
                const who = function (id) { const one = all.get(id); return id === 0 ? o.me() : one && one.shows ? one.w : null; }, w = who(h[0]), at = spot([h[2], h[3], 0, 0]);
                if (w && at && Number.isInteger(h[1])) snow.struck(w, h[1], at.x, at.y, who(h[4]));
            });
            (Array.isArray(m.out) ? m.out : []).forEach(drop);
            if (m.back) {
                const t = now();
                doubts = doubts.filter(function (d) { return t - d < 15000; }).concat(t);
                said = '';
                if (doubts.length > DOUBTS) { cut(); next = t + 10000; hold = t + HOLD + 10000; }
            }
        }
        /* [number, id, name, badge, text]; the id is 0 when it is your own */
        function spoken(m) {
            const one = all.get(m[1]);
            if (m[1] !== 0 && !isId(m[1]) || typeof m[2] !== 'string' || typeof m[4] !== 'string') return;
            chat.said(m[1] === 0 ? o.me() : one ? one.w : null, { number: String(m[0]), name: m[2].slice(0, 32), badge: m[3] === true, text: m[4].slice(0, 400), mine: m[1] === 0 });
        }
        /* [number, 1 when it is your own, name, badge, text] */
        function old(m) { return typeof m[2] === 'string' && typeof m[4] === 'string' ? { number: String(m[0]), name: m[2].slice(0, 32), badge: m[3] === true, text: m[4].slice(0, 400), mine: m[1] === 1 } : null; }
        const tag = function (name, badge) { return { name: String(name).slice(0, 32), badge: badge === true }; };
        /* [x * 10, y * 10, way, walking] → a place on the map, or null */
        function spot(p) {
            const map = o.map(), x = p[0] / 10, y = p[1] / 10;
            return p.slice(0, 3).every(Number.isInteger) && x >= 0 && y >= 0 && x <= map.w && y <= map.h && WAYS[p[2]] ? { x: x, y: y, way: WAYS[p[2]], walks: p[3] === 1 } : null;
        }
        function come(id, name, badge, p) {
            const at = spot(p);
            if (!isId(id) || typeof name !== 'string' || !at) return;
            let one = all.get(id);
            if (!one) {
                if (all.size >= MANY) return;
                const w = Game.whale(at.x, at.y);
                one = { w: w, path: [], speed: 0, walks: at.walks, late: 0, since: now(), look: '', shows: false, gone: false };
                w.way = at.way;
                w.up = o.map().up ? o.map().up(at.x, at.y) : 0;
                all.set(id, one);
            } else go(one, p);
            one.w.tag = tag(name, badge);
        }
        function go(one, p) {
            const at = one && spot(p);
            if (!at) return;
            one.path.push(at);
            one.walks = at.walks;
        }
        function drop(id) {
            const one = all.get(id);
            if (!one) return;
            all.delete(id);
            one.gone = true;
            if (one.shows) o.remove(one.w);
        }
        function clear() { hold = 0; Array.from(all.keys()).forEach(drop); }

        /* ---------- looks: each is made once, and one after the other, because that takes a moment ---------- */

        const looks = new Map();         /* picture and traits -> promise of what draws it */
        let making = Promise.resolve();
        function look(one, art, traits) {
            const name = art + JSON.stringify(traits);
            one.look = name;
            if (!looks.has(name)) {
                const made = making.then(function () { return o.make(art, traits && typeof traits === 'object' ? traits : {}); });
                making = made.catch(function () { looks.delete(name); });
                looks.set(name, made);
                if (looks.size > LOOKS) looks.delete(looks.keys().next().value);
            }
            looks.get(name).then(function (whale) { if (!one.gone && one.look === name) wear(one, whale); }, function () { /* a plain whale then */ });
        }
        function wear(one, whale) {
            one.w.whale = whale;
            one.w.view = whale.turn(one.w.way, one.w.view);
            if (one.shows) return;
            one.shows = true;
            o.add(one.w);
        }

        /* ---------- walking ---------- */

        function walk(one, past) {
            const w = one.w, path = one.path, map = o.map();
            let left = 0, x = w.x, y = w.y;
            path.forEach(function (p) { left += Math.hypot(p.x - x, p.y - y); x = p.x; y = p.y; });
            if (left > FAR) { w.x = x; w.y = y; w.way = path[path.length - 1].way; path.length = 0; left = one.speed = 0; }
            /* As fast as it takes to be LATE behind. Who has stopped comes to the end at a walk and doesn't creep. */
            const want = one.walks ? left / LATE * 1000 : Math.max(left / LATE * 1000, one.speed, Game.SPEED * 0.6);
            one.speed = one.speed ? one.speed + (want - one.speed) * Math.min(1, past / EVEN) : want;
            let far = Math.min(left, one.speed * past / 1000);
            const moved = far > 0.001;
            while (path.length) {
                const p = path[0], d = Math.hypot(p.x - w.x, p.y - w.y);
                if (d > 0.01) w.way = p.way;
                if (d > far) { w.x += (p.x - w.x) / d * far; w.y += (p.y - w.y) / d * far; break; }
                far -= d;
                w.x = p.x; w.y = p.y; w.way = p.way;
                path.shift();
            }
            one.late = moved ? 0 : one.late + past;
            const legs = moved || one.walks && w.move === 'walk' && one.late < COAST;
            if (!legs) one.speed = 0;
            Game.legs(w, legs, one.speed, past, map);
            if (w.whale) w.view = w.whale.turn(w.way, w.view);
        }

        /* ---------- one moment ---------- */

        function step(past) {
            tend();
            const t = now(), l = line;
            if (l && l.open) {
                if (!l.told && t - l.open > 700) { l.told = true; o.shown(); }
                if (l.first && t - l.open > FIRST) { l.first = false; clear(); }       /* nobody is there */
                say();
            }
            if (hold && t > hold) clear();
            all.forEach(function (one) {
                if (!one.shows && t - one.since > PLAIN) wear(one, o.guest());
                walk(one, past);
            });
        }

        return {
            town: town, step: step, talk: talk, report: report, scoop: scoop, toss: toss, hits: hits,
            line: function () { return !!(line && line.open); },
            open: function () { return !!way; },                 /* is there a way into the room? */
            rest: function () { say(true, true); }, pulse: pulse, wake: wake,
            leave: function () { way = null; waits = asks = tells = plays = false; tries = 0; next = 0; gone = 0; heard = null; cut(); clear(); }
        };
    }

    return { start: start, WAYS: WAYS };
});
