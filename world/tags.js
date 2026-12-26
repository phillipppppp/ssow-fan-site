/* ============================================================
   Whale World — the names above the whales: only the name, never the
   number of the whale.

       const tags = WorldTags.start(element);
       whale.tag = { name: 'Deez', badge: false };     in game.js terms: any whale of the scene
       tags.step(whales, view, sign, me)    after every picture; sign: the box of the sign at a door, or null; me: your whale

       WorldTags.tag()                  one tag by itself: { element, set({ name, badge }) }
       WorldTags.badge()                the small gold one for team members

   They are elements of the page and not part of the picture, so they
   have the same size in every view and are easy to read. A tag sits
   right above the hat, ears or flames of its whale (whale.high). Where
   names would lie on each other, those of the whales behind make room:
   up, or a bit to the side, whatever is nearer. Yours never moves.
   ============================================================ */

(function () {
    'use strict';

    const GAP = 5;                       /* CSS pixels between a whale and its tag */
    const TIGHT = 4;                     /* this close to the sign at a door a tag makes room */
    const ROOM = 2, EDGE = 4;            /* between two tags; to the upper end of the screen */
    const PILE = 7;                      /* so many tags above each other; who finds no room has no tag for a moment */
    const ASIDE = 1.4;                   /* a pixel to the side counts more than one up */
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
            element: e, lift: 0, aside: 0, up: 0, side: 0, front: null, wide: 0, high: 0,      /* lift, aside: where it is, on its way to up, side */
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
        function step(whales, view, sign, me) {
            all.forEach(function (t, w) { if (!w.tag || !whales.includes(w)) { t.element.remove(); all.delete(w); } });
            const s = view.size, c = view.cam, seen = [];
            whales.forEach(function (w) {
                if (!w.tag) return;
                let t = all.get(w);
                if (!t) { t = tag(); all.set(w, t); box.append(t.element); }
                t.set(w.tag);
                t.element.classList.toggle('is-mine', w === me);
                t.x = s.left + (w.x - c.x) * s.css;
                t.y = s.top + (w.y - (w.up || 0) - w.whale.high - c.y) * s.css - GAP;
                if (w === me || t.front === null || t.front === Infinity || Math.abs(w.y - t.front) > STAY / 2) t.front = w === me ? Infinity : w.y;
                const on = t.x > -120 && t.x < window.innerWidth + 120 && t.y > -10 && t.y < window.innerHeight + 60;
                t.element.hidden = !on;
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
                if (to) { placed.push({ x: t.x + to.side, wide: t.wide, top: y - to.up - t.high, low: y - to.up }); t.up = to.up; t.side = to.side; }
                t.lift = glide(t.lift, t.up, t.front === Infinity);
                t.aside = glide(t.aside, t.side, t.front === Infinity);
                t.element.classList.toggle('is-away', !to);
                t.element.style.transform = 'translate(' + Math.round(t.x + t.aside) + 'px,' + Math.round(y - t.lift) + 'px) translate(-50%,-100%)';
            });
        }
        const glide = function (from, to, now) { return now || Math.abs(to - from) < 1 ? to : from + (to - from) * 0.3; };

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
            if (free(0, 0)) return { up: 0, side: 0 };
            const ups = [0], sides = [0];
            near.forEach(function (p) { ups.push(y - p.top + ROOM); [-1, 1].forEach(function (k) { sides.push(p.x + k * ((p.wide + t.wide) / 2 + ROOM) - t.x); }); });
            let best = null, cost = Infinity;
            const look = function (side, up, less) { const c = up + ASIDE * Math.abs(side) - less; if (c < cost && free(side, up)) { best = { up: up, side: side }; cost = c; } };
            if (t.up || t.side) look(t.side, t.up, STAY);
            sides.forEach(function (side) { ups.forEach(function (up) { look(side, up, 0); }); });
            return best;
        }
        return { step: step };
    }

    window.WorldTags = { start: start, tag: tag, badge: badge };
})();
