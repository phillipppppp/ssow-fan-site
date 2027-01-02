/* ============================================================
   Whale World — snowballs in the room: who has how many, and who
   throws one. room.js asks here; a mistake in here never stops the
   walking or the chat, because room.js catches it.

       const snow = createSnow({ now, map, winter, limits });     winter(ms): is there any snow? see winterOf(). limits: see limitsOf()
       snow.came(who);  snow.left(who);      a player comes and goes; the balls wait for a while
       snow.scoop(who, at, yes);             begins to pick up snow, or lets go. at: { x, y, still } where we know they are
       snow.moved(who);                      whoever takes a step stops picking up
       snow.toss(who, at, to, alone) → { x, y, way }     where the ball lands, or null: no ball, too soon, or not in the game.
                                             alone: nobody else sees it, so it hits nobody
       snow.set(who, yes);                   may snowballs hit them? Who says no can't throw either
       snow.has(who) → { balls, holds, wait, open }      how many, are they still picking up, seconds until they may throw, may they be hit?
       snow.land(bodies) → [{ who, by, word, x, y }]     who is hit right now. bodies: [{ who, x, y }], everybody who can be seen, y with the steps they stand on
       snow.busy()                           is there a ball in the air?
       snow.pace → [fast, quick, slow, back]  how quickly somebody may throw, for the page
       snow.tick();                          forgets who is long gone

   Only our own clock counts here. A page says when somebody begins and
   lets go, never how many balls there are.
   ============================================================ */

const HOUR = 3600000, MINUTE = 60000;
/* the rules that everybody sees while playing, the same as on the page (world/snow.js): balls in one slot; so many with one handful;
   ms from one handful to the next; art pixels that a ball flies at most */
export const RULES = { most: 99, once: 5, every: 600, reach: 220 };

/* The limits are private, like the lists of bad words: at Cloudflare in SNOW_LIMITS, at home where tools/world-snow.js looks. Without them
   there are no snowballs. All of them are numbers:
       fast, quick, slow, back    so many throws can come quickly, then slowly: ms between two of them; ms of rest until one more can come quickly.
                                  The page hears these four from the room
       spare, early               so many more, and so many ms too early, may one come after a slow connection
       hold, late, picks          ms: a pick-up nobody ends is over then; so much a message may come too early; so many pick-ups a minute
       wait                       ms without a throw after the setting has changed
       safe, hits                 ms after a hit until the next one counts; so many a minute
       half, high, low            art pixels: a ball that lands on the body of a whale hits it: beside, above and below its feet
       ahead                      ms: we look who is hit so long before the ball lands, because the news takes that long
       shot                       art pixels: a hit from so far away is a whale shot
       keep                       ms: so long the balls wait for somebody who lost the line */
const NAMES = ['fast', 'quick', 'slow', 'back', 'spare', 'early', 'hold', 'late', 'picks', 'wait', 'safe', 'hits', 'half', 'high', 'low', 'ahead', 'shot', 'keep'];
/* text → the limits, or null: one is missing, or is no number */
export function limitsOf(text) {
    let l = null;
    try { l = JSON.parse(text); } catch (e) { return null; }
    return l && typeof l === 'object' && NAMES.every((n) => Number.isInteger(l[n]) && l[n] >= 0) && l.fast > 0 && l.quick > 0 && l.back > 0 && l.slow >= l.quick ? Object.fromEntries(NAMES.map((n) => [n, l[n]])) : null;
}

/* the words of a hit, by their place in the list; the last one is for a hit from far away */
export const WORDS = ['HIT!', 'SPLAT!', 'BONK!', 'POOF!', 'WHALE SHOT!'];
/* so many ms a ball flies: the same sum as on the page */
export const flight = (far) => 260 + far * 1.3;
const turned = (dx, dy) => Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 1 : 0) : dy < 0 ? 3 : 2;       /* right, left, down, up, like on the line */

/* Is there snow anywhere on earth right now? Everybody sees the season of their own clock. sky: world/sky.js */
export const winterOf = (sky) => (t) => [-12, 0, 14].some((h) => sky.snow(new Date(t + h * HOUR)));

export function createSnow(o) {
    const L = o.limits, most = L.fast - 1 + L.spare;          /* the first throw is one of the quick ones too */
    let air = [];                        /* balls that fly: { by, x, y, far, at: when we look who is hit } */
    const random = o.random || Math.random;
    const all = new Map(), now = o.now, cold = o.winter || (() => false);      /* who → { balls, since, next, picks, last, quick, left } */
    const of = (who) => { if (!all.has(who)) all.set(who, { balls: 0, since: null, next: 0, picks: [], last: -Infinity, quick: most, left: null, open: true, wait: 0, hits: [] }); return all.get(who); };
    const lately = (times, t) => times.filter((at) => at > t - MINUTE);

    /* what they have picked up until now */
    function count(p, t) {
        if (p.since === null) return;
        const end = Math.min(t, p.since + L.hold);
        while (p.next <= end && p.balls < RULES.most) { p.balls = Math.min(RULES.most, p.balls + RULES.once); p.next += RULES.every; }
        if (p.balls === RULES.most || t > p.since + L.hold) p.since = null;
    }
    function stop(p, t) { count(p, t); p.since = null; }

    /* May this one be thrown now? Quick ones while there are some left, then slowly, and with every rest a few come back. One that comes a
       bit too early counts from when it should have come: so nobody gets more by being early. */
    function mayThrow(p, t) {
        const gap = t - p.last;
        if (gap >= L.slow) { p.quick = Math.min(most, p.quick + (gap - L.slow) / L.back); p.last = t; }
        else if (gap >= L.slow - L.early) p.last += L.slow;
        else if (gap >= L.quick - L.early && p.quick >= 1) { p.quick--; p.last = Math.max(t, p.last + L.quick); }
        else return false;
        return true;
    }

    return {
        pace: [L.fast, L.quick, L.slow, L.back],
        came(who) { of(who).left = null; },
        left(who) { const p = of(who), t = now(); stop(p, t); p.left = t; },
        scoop(who, at, yes) {
            const p = of(who), t = now();
            if (!yes) { stop(p, t + L.late); return; }
            stop(p, t);
            p.picks = lately(p.picks, t);
            if (!at || !at.still || !cold(t) || !o.map.snowy(at.x, at.y) || p.balls >= RULES.most || p.picks.length >= L.picks) return;
            p.picks.push(t);
            p.since = t;
            p.next = Math.max(p.next, t);                                    /* letting go and starting again is no quicker than holding */
            count(p, t + L.late);
        },
        moved(who) { const p = of(who); if (p.since !== null) stop(p, now()); },
        toss(who, at, to, alone) {
            const p = of(who), t = now();
            stop(p, t);
            if (!at || !p.balls || !cold(t) || !p.open || t < p.wait || !mayThrow(p, t)) return null;
            p.balls--;
            const dx = to.x - at.x, dy = to.y - at.y, far = Math.hypot(dx, dy), k = far > RULES.reach ? RULES.reach / far : 1;
            const lands = { x: at.x + dx * k, y: at.y + dy * k, way: turned(dx, dy) };
            if (!alone) air.push({ by: who, x: lands.x, y: lands.y, far: far * k, at: t + flight(far * k) - L.ahead });
            return lands;
        },
        set(who, yes) { const p = of(who); if (p.open !== yes) { p.open = yes; p.wait = now() + L.wait; } },
        busy: () => air.length > 0,
        land(bodies) {
            const t = now(), due = air.filter((b) => b.at <= t), hits = [];
            air = air.filter((b) => b.at > t);
            for (const b of due) {
                /* whoever stands in front is hit */
                const one = bodies.filter((w) => w.who !== b.by && of(w.who).open && Math.abs(b.x - w.x) <= L.half && b.y <= w.y + L.low && b.y >= w.y - L.high).sort((a, c) => c.y - a.y)[0];
                if (!one) continue;
                const p = of(one.who);
                p.hits = lately(p.hits, t);
                if (t - p.hits.at(-1) < L.safe || p.hits.length >= L.hits) continue;
                p.hits.push(t);
                hits.push({ who: one.who, by: b.by, word: b.far >= L.shot ? 4 : Math.floor(random() * 4), x: b.x, y: b.y });
            }
            return hits;
        },
        has(who) { const p = of(who); count(p, now()); return { balls: p.balls, holds: p.since !== null, wait: Math.max(0, Math.ceil((p.wait - now()) / 1000)), open: p.open }; },
        tick() { const t = now(); for (const [who, p] of all) if (p.left !== null && p.left < t - L.keep) all.delete(who); }
    };
}
