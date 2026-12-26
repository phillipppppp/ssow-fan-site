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
   names would lie on each other they go up a bit; yours never moves.
   ============================================================ */

(function () {
    'use strict';

    const GAP = 5;                       /* CSS pixels between a whale and its tag */
    const TIGHT = 4;                     /* this close to the sign at a door a tag makes room */
    const ROOM = 2, EDGE = 4;            /* between two tags; to the upper end of the screen */
    const PILE = 4;                      /* so many tags above each other; who finds no room has no tag for a moment */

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
            element: e, lift: 0, wide: 0, high: 0,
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
                t.front = w === me ? Infinity : w.y;
                const on = t.x > -120 && t.x < window.innerWidth + 120 && t.y > -10 && t.y < window.innerHeight + 60;
                t.element.hidden = !on;
                if (on) seen.push(t);
            });
            /* first all sizes, then all places: the browser measures only once */
            seen.forEach(function (t) { t.wide = t.element.offsetWidth; t.high = t.element.offsetHeight; });

            /* yours has its place first, then the whales in front: who comes later goes up until there is room */
            const placed = [];
            seen.sort(function (a, b) { return b.front - a.front; }).forEach(function (t) {
                const least = t.high + EDGE, y = Math.max(least, t.y), half = t.wide / 2;
                let low = y, away = !!sign && t.x + half > sign.left - TIGHT && t.x - half < sign.right + TIGHT && y - t.high < sign.bottom + TIGHT && y > sign.top - TIGHT;
                for (let n = 0; !away && n <= placed.length; n++) {
                    const other = placed.find(function (p) { return Math.abs(p.x - t.x) < (p.wide + t.wide) / 2 + ROOM && low > p.top - ROOM && low - t.high < p.low + ROOM; });
                    if (!other) break;
                    low = other.top - ROOM;
                    away = low < least || y - low > PILE * (t.high + ROOM);
                }
                if (!away) placed.push({ x: t.x, wide: t.wide, top: low - t.high, low: low });
                const lift = away ? 0 : y - low;
                t.lift = t.front === Infinity || Math.abs(lift - t.lift) < 1 ? lift : t.lift + (lift - t.lift) * 0.3;
                t.element.classList.toggle('is-away', away);
                t.element.style.transform = 'translate(' + Math.round(t.x) + 'px,' + Math.round(y - t.lift) + 'px) translate(-50%,-100%)';
            });
        }
        return { step: step };
    }

    window.WorldTags = { start: start, tag: tag, badge: badge };
})();
