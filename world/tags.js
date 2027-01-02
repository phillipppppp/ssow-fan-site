/* ============================================================
   Whale World — the names above the whales: only the name, never the
   number of the whale.

       const tags = WorldTags.start(element);
       whale.tag = { name: 'Deez', badge: false };     in game.js terms: any whale of the scene
       whale.says = { text, until };        what it says, and until when (performance.now): a bubble above its name
       tags.step(whales, view, sign, me, past)    after every picture; sign: the box of the sign at a door, or null; me: your whale

       WorldTags.tag()                  one tag by itself: { element, set({ name, badge }) }
       WorldTags.badge()                the small gold one for team members

   They are elements of the page and not part of the picture, so they
   have the same size in every view and are easy to read. A tag sits
   right above the hat, ears or flames of its whale (whale.high). Where
   names would lie on each other, those of the whales behind make room:
   up, or a bit to the side, whatever is nearer, slowly and without
   jumping. Yours never moves.
   ============================================================ */

(function () {
    'use strict';

    const GAP = 5;                       /* CSS pixels between a whale and its tag */
    const TIGHT = 4;                     /* this close to the sign at a door a tag makes room */
    const ROOM = 2, EDGE = 4;            /* between two tags; to the upper end of the screen */
    const PILE = 7;                      /* so many tags above each other; who finds no room has no tag for a moment */
    const ASIDE = 1.4;                   /* a pixel to the side counts more than one up */
    const SLOW = 600;                    /* ms: about so long a tag takes to its new place */
    const WAIT = 350;                    /* ms: a nearer place has to be free for so long before a tag goes there */
    const BUBBLE = 7;                    /* CSS pixels between a bubble and the name below it */
    const STAY = 16;                     /* so much better a new place has to be, and so far in front somebody has to come, or the names would dance */

    /* our own drawing: a gold medal with the tail of a whale */
    const SVG = 'http://www.w3.org/2000/svg';
    function badge() {
        const s = document.createElementNS(SVG, 'svg'), add = function (tag, set) { const e = document.createElementNS(SVG, tag); Object.keys(set).forEach(function (k) { e.setAttribute(k, set[k]); }); s.append(e); };
        s.setAttribute('viewBox', '0 0 20 20');
        s.setAttribute('class', 'Badge');
        s.setAttribute('role', 'img');
        s.setAttribute('aria-label', 'Team member');
        add('circle', { cx: 10, cy: 10, r: 9, fill: '#ffce61', stroke: '#8a5a10', 'stroke-width': 1.6 });
        add('path', { d: 'M10 8.6C9 5.8 6.4 5 3.9 5.5c.4 2.9 2.4 4.7 4.8 5.1.2 1.6 0 3-.6 4.6h3.8c-.6-1.6-.8-3-.6-4.6 2.4-.4 4.4-2.2 4.8-5.1C13.6 5 11 5.8 10 8.6Z', fill: '#5c3a06' });
        return s;
    }

    function tag() {
        const e = document.createElement('div');
        let now = '';
        e.className = 'Tag';
        return {
            element: e, bubble: null, lift: 0, aside: 0, up: 0, side: 0, upward: 0, sideward: 0, better: 0, front: null, wide: 0, high: 0,      /* lift, aside: where it is, on its way to up, side, and how fast: upward, sideward */
            set: function (t) {
                const next = (t.badge ? '*' : ' ') + t.name;
                if (next === now) return;
                now = next;
                const n = document.createElement('bdi');
                n.textContent = t.name;
                e.replaceChildren.apply(e, t.badge ? [badge(), n] : [n]);
            }
        };
    }

    function start(box) {
        const all = new Map();           /* whale -> its tag */

        /* me: your own whale, if you are in town */
        function step(whales, view, sign, me, past) {
            all.forEach(function (t, w) { if (!w.tag || !whales.includes(w)) { t.element.remove(); if (t.bubble) t.bubble.element.remove(); all.delete(w); } });
            const now = performance.now(), s = view.size, c = view.cam, seen = [];
            whales.forEach(function (w) {
                if (!w.tag) return;
                let t = all.get(w);
                if (!t) { t = tag(); all.set(w, t); box.append(t.element); }
                t.of = w;
                t.set(w.tag);
                speak(t, w, now);
                t.element.classList.toggle('is-mine', w === me);
                t.x = s.left + (w.x - c.x) * s.css;
                t.y = s.top + (w.y - (w.up || 0) - w.whale.high - c.y) * s.css - GAP;
                if (w === me || t.front === null || t.front === Infinity || Math.abs(w.y - t.front) > STAY / 2) t.front = w === me ? Infinity : w.y;
                const on = t.x > -120 && t.x < window.innerWidth + 120 && t.y > -10 && t.y < window.innerHeight + 60;
                t.element.hidden = !on;
                if (t.bubble) t.bubble.element.hidden = !on;
                if (on) seen.push(t);
            });
            /* first all sizes, then all places: the browser measures only once */
            seen.forEach(function (t) { t.wide = t.element.offsetWidth; t.high = t.element.offsetHeight; });

            /* yours has its place first, then the whales in front: who comes later takes the nearest one that is free */
            const placed = [];
            seen.sort(function (a, b) { return b.front - a.front; }).forEach(function (t) {
                const y = Math.max(t.high + EDGE, t.y), half = t.wide / 2;
                let to = null;
                if (!sign || t.x + half <= sign.left - TIGHT || t.x - half >= sign.right + TIGHT || y - t.high >= sign.bottom + TIGHT || y <= sign.top - TIGHT) to = place(t, y, placed, sign);
                /* the place it has is still free: then only somewhere better when that lasts a little */
                if (to && to.stays && t.better < WAIT) { t.better += past; to = to.stays; } else t.better = 0;
                if (to) { placed.push({ x: t.x + to.side, wide: t.wide, top: y - to.up - t.high, low: y - to.up }); t.up = to.up; t.side = to.side; }
                if (t.fresh !== false || t.front === Infinity) { t.lift = t.up; t.aside = t.side; t.upward = t.sideward = 0; t.fresh = false; }
                else { [t.lift, t.upward] = glide(t.lift, t.upward, t.up, past); [t.aside, t.sideward] = glide(t.aside, t.sideward, t.side, past); }
                t.y = y;
                t.element.classList.toggle('is-away', !to);
                t.element.style.transform = 'translate(' + Math.round(t.x + t.aside) + 'px,' + Math.round(y - t.lift) + 'px) translate(-50%,-100%)';
                t.of.roof = y - t.lift - t.high;       /* here the name ends, or the bubble over it: for the word of a hit, see snow.js */
            });
            bubbles(seen, past);
        }
        /* From a place to another like a boat: it starts slowly, stops slowly, and never turns at once when the goal changes. → [place, speed].
           The same on quick and on slow screens. */
        function glide(at, speed, to, past) {
            const k = 4.7 / SLOW, d = at - to, e = Math.exp(-k * past), c = speed + k * d, next = to + (d + c * past) * e;
            return Math.abs(next - to) < 0.3 && Math.abs(speed) < 0.01 ? [to, 0] : [next, (speed - k * c * past) * e];
        }

        /* ---------- what they say ---------- */

        function speak(t, w, now) {
            const says = w.says && w.says.until > now ? w.says : null;
            if (t.bubble && t.bubble.says !== says) { t.bubble.element.remove(); t.bubble = null; }
            if (!says || t.bubble) return;
            const e = document.createElement('div'), b = document.createElement('bdi');
            e.className = 'Bubble';
            b.textContent = says.text;           /* only ever text */
            e.append(b);
            e.setAttribute('aria-hidden', 'true');       /* the box reads it out, see chat.js */
            box.append(e);
            t.bubble = { element: e, says: says, wide: e.offsetWidth, high: e.offsetHeight };
        }
        /* The newest one hangs right above its name. Older ones go up when they would lie below it, as long as there is room */
        function bubbles(seen, past) {
            const placed = [];
            seen.filter(function (t) { return t.bubble; }).sort(function (a, b) { return b.bubble.says.until - a.bubble.says.until; }).forEach(function (t, i) {
                const b = t.bubble, half = b.wide / 2 + EDGE, name = t.x + t.aside, x = Math.max(half, Math.min(window.innerWidth - half, name));
                const first = Math.max(b.high + EDGE, t.y - t.lift - t.high - BUBBLE);
                let low = first;
                for (let n = 0; n <= placed.length; n++) {
                    const other = placed.find(function (p) { return Math.abs(p.x - x) < (p.wide + b.wide) / 2 + ROOM && low > p.top - BUBBLE && low - b.high < p.low + BUBBLE; });
                    if (!other) break;
                    low = other.top - BUBBLE;
                }
                if (low - b.high < EDGE) low = first;
                placed.push({ x: x, wide: b.wide, top: low - b.high, low: low });
                [b.rise, b.speed] = b.rise === undefined ? [first - low, 0] : glide(b.rise, b.speed, first - low, past);
                t.of.roof = first - b.rise - b.high;
                b.element.style.zIndex = 40 - Math.min(i, 30);
                b.element.style.setProperty('--tail', Math.round(Math.max(16 - b.wide / 2, Math.min(b.wide / 2 - 16, name - x))) + 'px');
                b.element.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(first - b.rise) + 'px) translate(-50%,-100%)';
            });
        }

        /* The nearest free place for a tag: { up, side }, in CSS pixels from its own one, or null. It fits right above another tag, right
           beside one, or both; y: its lower edge */
        function place(t, y, placed, sign) {
            const most = PILE * (t.high + ROOM), wide = t.wide / 2 + 8, near = placed.filter(function (p) { return Math.abs(p.x - t.x) < (p.wide + t.wide) / 2 + wide + ROOM && p.low > y - most - t.high && p.top < y + ROOM; });
            const free = function (side, up) {
                const x = t.x + side, low = y - up, half = t.wide / 2;
                if (low - t.high < EDGE || up > most || up < 0 || Math.abs(side) > wide) return false;
                if (sign && side + up && x + half > sign.left && x - half < sign.right && low - t.high < sign.bottom && low > sign.top) return false;
                return !near.some(function (p) { return Math.abs(p.x - x) < (p.wide + t.wide) / 2 + ROOM - 0.01 && low > p.top - ROOM + 0.01 && low - t.high < p.low + ROOM - 0.01; });
            };
            const stays = (t.up || t.side) && free(t.side, t.up) ? { up: t.up, side: t.side } : null;
            if (free(0, 0)) return { up: 0, side: 0, stays: stays };
            const ups = [0], sides = [0];
            near.forEach(function (p) { ups.push(y - p.top + ROOM); [-1, 1].forEach(function (k) { sides.push(p.x + k * ((p.wide + t.wide) / 2 + ROOM) - t.x); }); });
            let best = null, cost = Infinity;
            const look = function (side, up, less) { const c = up + ASIDE * Math.abs(side) - less; if (c < cost && free(side, up)) { best = { up: up, side: side, stays: stays && (side !== t.side || up !== t.up) ? stays : null }; cost = c; } };
            if (t.up || t.side) look(t.side, t.up, STAY);
            sides.forEach(function (side) { ups.forEach(function (up) { look(side, up, 0); }); });
            return best;
        }
        return { step: step };
    }

    window.WorldTags = { start: start, tag: tag, badge: badge };
})();
