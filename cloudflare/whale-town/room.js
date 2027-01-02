/* ============================================================
   Whale World — the room where whales see each other walk.

       const room = createRoom({ now, map, speed, look, wake, seats, rules, seal });
       room.turn('everybody');             'off' (it begins with that), 'testers' or 'everybody'
       room.talk('everybody');             the same for the chat, a switch of its own; false: it can't be on, there are no rules. at: when that was said
       room.quiet(who, until, at);          the owner: this player may only read until then
       const seat = room.come(line, pass);  somebody comes in; null: not now, and the line is closed
       room.hear(seat, text);               what they say about where they are
       room.spend(seat)                     they say anything else: false when that was too much
       room.renew(seat, pass);              a new pass: also another name, another whale, hidden or not
       room.snow('everybody', at);          the same for snowballs, see snow.js; it begins with 'off' too. false: it can't be on, there are no limits
       room.snows()                         how the snowballs really are: 'off' also when they broke
       room.gone(seat);                     their line is over
       room.tick();                         sends what is new to everybody, and looks who has to leave

   No Cloudflare in here: worker.js does that part. A line has send(text)
   and close(code). `pass` has been opened and is real. look(number) →
   { art, traits }. wake() is called when a tick is due. seats: only for
   a try at home with more whales than really fit in. rules: what may be
   said, see chat-rules.js; without them there is no chat. winter(ms): is there snow on the ground? limits: of the snowballs, see snow.js; without them there are none. broke(): something went wrong in the snowballs, and they are off until room.snow() turns them on again. seal(report) →
   promise of a text that only our login server can read; without it
   nothing can be reported.

   What a player says:     [x * 10, y * 10, way, walking], or { say: text }, or { report: number of a message },
                           or { ping: 1 } (are you still there?), or { missed: 1 } (what was said while I was away?)
                           or { scoop: 1 or 0 } (I begin to pick up snow, or let go), or { throw: [x * 10, y * 10] },
                           or { hits: 1 or 0 } (snowballs can hit me, or not)
   What a player hears:    in    [[id, name, badge, x, y, way, walking]]
                           at    [[id, x, y, way, walking]]
                           name  [[id, name, badge]]
                           look  [[id, picture, traits]]
                           out   [id]
                           back  1: we did not believe your last step
                           chat  may you write? 'write', 'read' (you hide), 'muted', 'off'; nothing at all while it is off
                           said  [[number of the message, id or 0 for yourself, name, badge, text]]
                           report [[number, the sealed report, or null: we don't remember that message any more]]
                           pong  1: yes, I am
                           missed [[number, 1 when it is your own, else 0, name, badge, text]], the oldest first, or null: we don't know
                                 that you were here just now, or you have asked already. With it always comes
                                 chat, also when it is off
                           snow  [may you?, how many balls you have, so many of your messages about snow are worked in, are you still picking up?,
                                 seconds until you may throw, can you be hit?];
                                 nothing at all while it is off
                           pace  how quickly you may throw: [so many quick ones, ms between them, ms between the slow ones after that, ms of rest
                                 until a quick one comes back]. It comes when snowballs begin for you
                           throw [[id, x, y]]: somebody throws a ball there
                           hit   [[id, word, x, y, id of who threw it]]: it hits somebody. An id is 0 for yourself, and '' for somebody who isn't there or hides by now; word: see WORDS in snow.js
                           no    why your message was not passed on: see chat-rules.js, or 'often', 'read', 'muted', 'off'
   An id is made up anew each time somebody comes in. The number of a
   whale, and who a player is, never leave this file, except sealed in a
   report. Only in here we remember a message for a while (KEEP), so that
   somebody can report it and nobody can make one up. Who isn't there
   doesn't hear it, with one exception (BACK): whoever was in town just
   before, and lost the line or looked elsewhere, can ask for the last
   minutes. Never for anything from before they came. Whatever goes wrong
   with a message, the line stays open and walking goes on.
   ============================================================ */

import { createWays } from './ways.js';
import { createSnow } from './snow.js';

const MINUTE = 60000;
export const LIMITS = {
    seats: 20,
    size: 1200,                          /* characters in one message; a new pass is the longest */
    often: 8, burst: 40,                 /* messages a second, and so many at once after a bad connection */
    first: 10000,                        /* ms to say where you are */
    trust: 6000,                         /* ms of walking that can come at once, after a bad connection */
    strikes: 20, out: 10 * MINUTE,       /* steps a minute that nobody can walk; then you are out for so long */
    comes: 12,                           /* times a minute that one player can come in */
    again: 15000                         /* ms until we ask for a look once more */
};
/* messages: so many ms between two, so many a minute, and so many tries a minute; text on the line (one sign can be 12 long there) */
export const TALK = { pause: 3000, most: 10, tries: 20, size: 2600 };
export const KEEP = { most: 400, ms: 30 * MINUTE };      /* so many messages, and so long, for reports */
/* coming back: away for no longer than this you are still the one who was here, and get what was said in the last minutes, so many at most */
export const BACK = { away: 30 * MINUTE, ms: 10 * MINUTE, most: 30 };
const PASS = 10 * MINUTE;                                /* by then every pass from before is over */
/* why a line is closed. The page tells some of them apart: after 4001, 4008 and 4010 it doesn't come back by itself. */
export const CODES = { silent: 4000, elsewhere: 4001, nonsense: 4002, full: 4003, over: 4004, cheat: 4008, often: 4009, off: 4010 };
const MODES = ['off', 'testers', 'everybody'];

export function createRoom(o) {
    const now = o.now, ways = createWays(o.map), seats = new Map();      /* who → seat */
    const comes = new Map(), banned = new Map(), looks = new Map();      /* who → times; who → until when; number → its look */
    const most = o.seats || LIMITS.seats;
    const talks = new Map();                                             /* who → { said, tried }: times of the last minute */
    const quiets = new Map();                                            /* who → { until, at }: what the owner said since their pass was made */
    const stays = new Map();                                             /* who → { from, left }: in town since when, and since when away, or null */
    let said = [];                                                       /* [{ number, at, who, name, badge, text, few }], the oldest first */
    let mode = 'off', chat = 'off', chatAt = 0, balls = 'off', ballsAt = 0;
    const snow = o.limits ? createSnow({ now, map: o.map, winter: o.winter, limits: o.limits }) : null;

    const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('');
    const lets = (m, pass) => m === 'everybody' || m === 'testers' && pass.tester === true, allowed = (pass) => lets(mode, pass);
    /* The pass says it too: so the chat also ends when nobody could tell us. What is newer counts. */
    const chats = (pass) => lets(chat, pass) && (pass.talk !== false || chatAt >= pass.at);
    const quietOf = (pass) => { const q = quiets.get(pass.who); return q && q.at >= pass.at ? q.until : pass.quiet; };
    const voice = (s) => !chats(s.pass) ? 'off' : quietOf(s.pass) > now() ? 'muted' : s.pass.unseen ? 'read' : 'write';
    const wake = () => { if (o.wake) o.wake(); };
    const plays = (s) => lets(balls, s.pass) && (s.pass.snow !== false || ballsAt >= s.pass.at);       /* the pass says it too, like for the chat */
    const seen = (s) => s.placed && !s.pass.unseen;                      /* do the others see this one? */
    const card = (s) => [s.id, s.pass.name, s.pass.badge === true, s.x, s.y, s.way, s.walking];

    function close(s, code) {
        if (seats.get(s.pass.who) === s) { seats.delete(s.pass.who); const stay = stays.get(s.pass.who); if (stay) stay.left = now(); snowy(() => snow.left(s.pass.who)); }
        if (s.open) { s.open = false; if (seen(s)) tell('out', s.id, s); }
        try { s.line.close(code); } catch (e) { /* it is over already */ }
        wake();
    }
    /* everybody but `s` gets to know this with the next tick */
    function tell(what, news, s) {
        for (const one of seats.values()) if (one !== s) (one.news[what] = one.news[what] || []).push(news);
        wake();
    }

    /* ---------- coming in ---------- */

    /* counts it, and says whether it was not too often. Showing up again counts too: the others have to load the look once more. */
    function mayCome(who) {
        const t = now(), times = (comes.get(who) || []).filter((at) => at > t - MINUTE).concat(t);
        comes.set(who, times.slice(-LIMITS.comes - 1));
        return times.length <= LIMITS.comes;
    }

    function come(line, pass) {
        const t = now(), no = (code) => { try { line.close(code); } catch (e) { /* gone */ } return null; };
        if (!allowed(pass)) return no(CODES.off);
        if (pass.until <= t) return no(CODES.over);
        if (banned.get(pass.who) > t) return no(CODES.cheat);
        if (!mayCome(pass.who)) return no(CODES.often);
        const before = seats.get(pass.who);
        if (!before && seats.size >= most) return no(CODES.full);
        if (before) close(before, CODES.elsewhere);
        const s = { line, pass, id: newId(), open: true, at: t, placed: false, x: 0, y: 0, way: 0, walking: 0, moved: false, turned: false, news: {}, words: LIMITS.burst, spoke: t, far: 0, walked: t, strikes: [], wants: false, voice: 'off', plays: false, snows: 0 };
        seats.set(pass.who, s);
        snowy(() => snow.came(pass.who));
        const stay = stays.get(pass.who);
        s.back = !!stay && (stay.left === null || t - stay.left <= BACK.away);
        if (s.back) stay.left = null; else stays.set(pass.who, { from: t, left: null });
        for (const one of seats.values()) if (one !== s && seen(one)) { push(s, 'in', card(one)); showLook(one, s); }
        wake();
        return s;
    }
    function push(s, what, news) { (s.news[what] = s.news[what] || []).push(news); }

    /* somebody becomes visible: the others get the card now, and the look as soon as it is there */
    function appear(s) { tell('in', card(s), s); s.moved = false; fetchLook(s); for (const one of seats.values()) if (one !== s) showLook(s, one); }
    function vanish(s) { tell('out', s.id, s); }

    /* ---------- looks ---------- */

    function showLook(of, to) { const l = looks.get(of.pass.whale); if (l && l.ready) push(to, 'look', [of.id, l.ready.art, l.ready.traits]); }
    function fetchLook(s) {
        const n = s.pass.whale, t = now(), l = looks.get(n);
        if (l && (l.ready || l.busy || l.next > t)) return;
        const mine = { ready: null, busy: true, next: 0 };
        looks.set(n, mine);
        Promise.resolve().then(() => o.look(n)).then((ready) => {
            if (!ready) throw new Error('no look');
            mine.ready = ready;
            for (const of of seats.values()) if (of.pass.whale === n && seen(of)) for (const to of seats.values()) if (to !== of) showLook(of, to);
        }).catch(() => { mine.next = now() + LIMITS.again; }).finally(() => { mine.busy = false; wake(); });
    }

    /* ---------- what they say ---------- */

    function spend(s) {
        if (!s.open) return false;
        const t = now();
        s.words = Math.min(LIMITS.burst, s.words + (t - s.spoke) / 1000 * LIMITS.often) - 1;
        s.spoke = t;
        if (s.words < 0) close(s, CODES.often);
        return s.open;
    }
    function hear(s, text) {
        if (!spend(s)) return;
        if (typeof text === 'string' && text.startsWith('{"say":')) { say(s, text); return; }
        if (typeof text === 'string' && text.startsWith('{"report":')) { report(s, text); return; }
        if (typeof text === 'string' && /^\{"(scoop|throw|hits)":/.test(text)) { snowball(s, text); return; }
        if (text === '{"ping":1}') { s.news.pong = 1; wake(); return; }
        if (text === '{"missed":1}') { s.news.missed = missed(s); s.back = false; s.news.chat = s.voice = voice(s); wake(); return; }      /* once on every line, the page asks no more */
        const m = read(text);
        if (m) step(s, m, now()); else close(s, CODES.nonsense);
    }
    /* a step, or null when it is anything else */
    function read(text) {
        if (typeof text !== 'string' || text.length > 40) return null;
        let m;
        try { m = JSON.parse(text); } catch (e) { return null; }
        if (!Array.isArray(m) || m.length !== 4 || !m.every(Number.isInteger)) return null;
        const [x, y, way, walking] = m;
        return x >= 0 && y >= 0 && x <= o.map.w * 10 && y <= o.map.h * 10 && way >= 0 && way <= 3 && (walking === 0 || walking === 1) ? { x, y, way, walking } : null;
    }
    function step(s, m, t) {
        /* so far it can have come since the last step that we believed */
        const speed = o.speed * 1.1 / 1000, slack = 6;
        s.far = Math.min(s.far + (t - s.walked) * speed, LIMITS.trust * speed);
        s.walked = t;
        const to = { x: m.x / 10, y: m.y / 10 };
        if (!ways.stands(to.x, to.y)) { if (s.placed) strike(s, t); return; }
        if (s.placed) {
            const far = ways.far({ x: s.x / 10, y: s.y / 10 }, to, s.far + slack);
            if (far === null) { strike(s, t); return; }
            s.far -= far;                                                    /* the slack is there once, not with every step */
        }
        const news = !s.placed || s.x !== m.x || s.y !== m.y || s.way !== m.way || s.walking !== m.walking, first = !s.placed;
        if (m.walking || s.x !== m.x || s.y !== m.y) snowy(() => snow.moved(s.pass.who));
        Object.assign(s, m, { placed: true });
        if (first) { if (!s.pass.unseen) appear(s); } else if (news && !s.pass.unseen) { s.moved = true; wake(); }
    }
    function strike(s, t) {
        s.strikes = s.strikes.filter((at) => at > t - MINUTE).concat(t);
        if (s.strikes.length > LIMITS.strikes) { banned.set(s.pass.who, t + LIMITS.out); close(s, CODES.cheat); return; }
        s.news.back = 1;
        wake();
    }

    /* ---------- snowballs: whatever goes wrong in there, walking and the chat go on ---------- */

    function snowy(does) {
        if (!snow) return null;
        try { return does(); } catch (e) {
            if (balls !== 'off') { balls = 'off'; try { if (o.broke) o.broke(); } catch (e2) { /* off all the same */ } wake(); }
            return null;
        }
    }
    function snowball(s, text) {
        const m = /^\{"(?:scoop":([01])|throw":\[(\d{1,5}),(\d{1,5})\]|hits":([01]))\}$/.exec(text), to = m && m[2] !== undefined ? { x: m[2] / 10, y: m[3] / 10 } : null;
        if (!m || to && (to.x > o.map.w || to.y > o.map.h)) { close(s, CODES.nonsense); return; }
        const at = s.placed ? { x: s.x / 10, y: s.y / 10, still: !s.walking } : null, who = s.pass.who;
        s.snows++;
        if (plays(s)) snowy(() => {
            if (m[4]) { snow.set(who, m[4] === '1'); return; }
            if (!to) { snow.scoop(who, at, m[1] === '1'); return; }
            const lands = snow.toss(who, at, to, !seen(s));
            /* the whale turns to where it throws: the page sends no step for that. Only who has snowballs too gets to know it */
            if (lands && s.way !== lands.way) { s.way = lands.way; s.turned = true; }
            /* who hides throws only for themselves: a ball would show where they are */
            if (lands && seen(s)) for (const one of seats.values()) if (one !== s && plays(one)) push(one, 'throw', [s.id, Math.round(lands.x * 10), Math.round(lands.y * 10)]);
        });
        tellSnow(s);
    }
    /* balls that land now: who is hit, everybody gets to know */
    function land() {
        const bodies = [...seats.values()].filter((s) => seen(s) && plays(s)).map((s) => ({ who: s.pass.who, x: s.x / 10, y: s.y / 10 - (o.map.up ? o.map.up(s.x / 10, s.y / 10) : 0) }));
        for (const h of snow.land(bodies)) {
            const hit = seats.get(h.who), by = seats.get(h.by);
            for (const one of seats.values()) if (plays(one)) push(one, 'hit', [one === hit ? 0 : hit.id, h.word, Math.round(h.x * 10), Math.round(h.y * 10), one === by ? 0 : by && seen(by) ? by.id : '']);      /* who hides by now stays unknown */
        }
    }
    function tellSnow(s) {
        const p = plays(s) ? snowy(() => snow.has(s.pass.who)) : null;
        s.news.snow = p ? [1, p.balls, s.snows, p.holds ? 1 : 0, p.wait, p.open ? 1 : 0] : [0, 0, s.snows, 0, 0, 1];
        wake();
    }

    /* ---------- the chat ---------- */

    function say(s, line) {
        let m = null;
        try { m = line.length <= TALK.size ? JSON.parse(line) : null; } catch (e) { /* nonsense */ }
        if (!m || typeof m.say !== 'string' || Object.keys(m).length !== 1) { close(s, CODES.nonsense); return; }
        const no = heard(s, m.say);
        if (no) { s.news.no = no; wake(); }
    }
    /* passes it on, or says why not */
    function heard(s, raw) {
        const t = now(), may = voice(s);
        if (may !== 'write') return may;
        if (!s.placed) return 'off';
        const mine = talks.get(s.pass.who) || { said: [], tried: [] }, recent = (at) => at > t - MINUTE;
        talks.set(s.pass.who, mine);
        mine.said = mine.said.filter(recent);
        mine.tried = mine.tried.filter(recent);
        if (mine.tried.length >= TALK.tries || mine.said.length >= TALK.most || t - mine.said.at(-1) < TALK.pause) return 'often';
        mine.tried.push(t);
        let r = null;
        try { r = o.rules.check(raw); } catch (e) { return 'off'; }
        if (r.why || typeof r.text !== 'string') return r.why || 'off';
        mine.said.push(t);
        const number = newId();
        said.push({ number, at: t, who: s.pass.who, name: s.pass.name, badge: s.pass.badge === true, text: r.text, few: chat === 'testers' || mode === 'testers' });      /* few: only testers could hear it */
        if (said.length > KEEP.most) said.shift();
        for (const one of seats.values()) if (chats(one.pass)) push(one, 'said', [number, one === s ? 0 : s.id, s.pass.name, s.pass.badge === true, r.text]);
        wake();
        return null;
    }

    /* What was said in the last minutes, for somebody who was here just before and has come back. Not what somebody wrote who is muted
       by now, and what testers said among themselves only for testers. */
    function missed(s) {
        if (!s.back || voice(s) === 'off') return null;
        const t = now(), from = Math.max(stays.get(s.pass.who).from, t - BACK.ms);
        const shut = (who) => { const one = seats.get(who), q = quiets.get(who); return (one ? quietOf(one.pass) : q && q.until) > t; };
        return said.filter((m) => m.at > from && !shut(m.who) && (!m.few || s.pass.tester === true)).slice(-BACK.most).map((m) => [m.number, m.who === s.pass.who ? 1 : 0, m.name, m.badge, m.text]);
    }

    /* The player gets the message sealed and takes it to our login server. Only one who was here when it was said, or just before, can have its number. */
    function report(s, line) {
        const m = /^\{"report":"([0-9a-f]{12})"\}$/.exec(line);
        if (!m) { close(s, CODES.nonsense); return; }
        const t = now(), one = voice(s) === 'off' || !o.seal ? null : said.find((x) => x.number === m[1] && x.at > t - KEEP.ms && x.who !== s.pass.who);
        const answer = (sealed) => { if (!s.open) return; push(s, 'report', [m[1], sealed]); wake(); };
        if (!one) { answer(null); return; }
        Promise.resolve().then(() => o.seal({ number: one.number, text: one.text, said: one.at, who: one.who, name: one.name, by: s.pass.who, at: t })).then(answer, () => answer(null));
    }

    function renew(s, pass) {
        if (!s.open) return;
        if (pass.who !== s.pass.who) { close(s, CODES.nonsense); return; }
        if (!allowed(pass)) { close(s, CODES.off); return; }
        const old = s.pass, was = seen(s);
        if (pass.at <= old.at) return;
        if (s.placed && !pass.unseen && (!was || pass.whale !== old.whale) && !mayCome(pass.who)) { close(s, CODES.often); return; }
        wake();
        if (was && (pass.unseen || pass.whale !== old.whale)) { vanish(s); s.id = newId(); s.pass = pass; if (!pass.unseen) appear(s); return; }
        s.pass = pass;
        if (!was && seen(s)) { appear(s); return; }
        if (was && (pass.name !== old.name || pass.badge !== old.badge)) tell('name', [s.id, pass.name, pass.badge === true], s);
    }

    /* ---------- the tick ---------- */

    function tick() {
        const t = now();
        for (const s of [...seats.values()]) {
            if (s.pass.until <= t) close(s, CODES.over);
            else if (!s.placed && t - s.at > LIMITS.first) close(s, CODES.silent);
            else if (seen(s)) fetchLook(s);
        }
        snowy(land);
        const moved = [...seats.values()].filter((s) => (s.moved || s.turned) && seen(s));
        for (const s of [...seats.values()]) {
            if (voice(s) !== s.voice) s.news.chat = s.voice = voice(s);
            if (plays(s) !== s.plays) { s.plays = plays(s); tellSnow(s); if (s.plays) s.news.pace = snow.pace; }
            const at = moved.filter((m) => m !== s && (m.moved || plays(s))).map((m) => [m.id, m.x, m.y, m.way, m.walking]), news = s.news;
            if (at.length) news.at = at;
            if (!Object.keys(news).length) continue;
            s.news = {};
            try { s.line.send(JSON.stringify(news)); } catch (e) { close(s, 1011); }
        }
        for (const s of seats.values()) s.moved = s.turned = false;
        snowy(() => { snow.tick(); if (snow.busy()) wake(); });
        for (const [who, until] of banned) if (until <= t) banned.delete(who);
        for (const [who, times] of comes) if (times.at(-1) <= t - MINUTE) comes.delete(who);
        while (said.length && said[0].at <= t - KEEP.ms) said.shift();
        for (const [who, stay] of stays) if (stay.left !== null && stay.left < t - BACK.away) stays.delete(who);
        for (const [who, q] of quiets) if (q.at <= t - PASS) quiets.delete(who);
        for (const [who, mine] of talks) if (!mine.tried.length || mine.tried.at(-1) <= t - MINUTE) talks.delete(who);
    }

    return {
        come, hear, spend, renew, tick,
        nonsense(s) { if (s.open) close(s, CODES.nonsense); },
        gone(s) { if (s.open) close(s, 1000); },
        turn(to) { mode = MODES.includes(to) ? to : 'off'; for (const s of [...seats.values()]) if (!allowed(s.pass)) close(s, CODES.off); },
        talk(to, at = now()) { chat = MODES.includes(to) && o.rules ? to : 'off'; chatAt = at; if (chat === 'off') said = []; wake(); return chat === to || !MODES.includes(to); },
        quiet(who, until, at = now()) { const q = quiets.get(who); if (!q || q.at < at) quiets.set(who, { until, at }); wake(); },
        snow(to, at = now()) { balls = MODES.includes(to) && snow ? to : 'off'; ballsAt = at; wake(); return balls === to || !MODES.includes(to); },
        snows: () => balls, talks: () => chat, mode: () => mode, size: () => seats.size
    };
}
