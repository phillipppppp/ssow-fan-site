/* ============================================================
   Whale World — the names above the whales: "Deez · #5915".

       const tags = WorldTags.start(element);
       whale.tag = { name: 'Deez', number: 5915, badge: false };     in game.js terms: any whale of the scene
       tags.step(whales, view, sign)    after every picture; sign: the box of the sign at a door, or null

       WorldTags.tag()                  one tag by itself: { element, set({ name, number, badge }) }
       WorldTags.badge()                the small gold one for team members

   They are elements of the page and not part of the picture, so they
   have the same size in every view and are easy to read. A tag sits
   right above the hat, ears or flames of its whale (whale.high).
   ============================================================ */

(function () {
    'use strict';

    const GAP = 5;                       /* CSS pixels between a whale and its tag */
    const TIGHT = 4;                     /* this close to the sign at a door a tag makes room */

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
            element: e,
            set: function (t) {
                const next = [t.name || '', t.number, !!t.badge].join('|');
                if (next === now) return;
                now = next;
                const parts = t.badge ? [badge()] : [];
                if (t.name) { const n = document.createElement('bdi'); n.textContent = t.name; parts.push(n, ' · '); }
                e.replaceChildren.apply(e, parts.concat('#' + t.number));
            }
        };
    }

    function start(box) {
        const all = new Map();           /* whale -> its tag */

        function step(whales, view, sign) {
            all.forEach(function (t, w) { if (!w.tag || !whales.includes(w)) { t.element.remove(); all.delete(w); } });
            const s = view.size, c = view.cam;
            whales.forEach(function (w) {
                if (!w.tag) return;
                let t = all.get(w);
                if (!t) { t = tag(); all.set(w, t); box.append(t.element); }
                t.set(w.tag);
                const x = s.left + (w.x - c.x) * s.css, y = s.top + (w.y - (w.up || 0) - w.whale.high - c.y) * s.css - GAP, e = t.element;
                const seen = x > -120 && x < window.innerWidth + 120 && y > -10 && y < window.innerHeight + 60;
                e.hidden = !seen;
                if (!seen) return;
                e.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(Math.max(e.offsetHeight + 4, y)) + 'px) translate(-50%,-100%)';
                const wide = sign ? e.offsetWidth / 2 : 0, top = y - (sign ? e.offsetHeight : 0);
                e.classList.toggle('is-away', !!sign && x + wide > sign.left - TIGHT && x - wide < sign.right + TIGHT && top < sign.bottom + TIGHT && y > sign.top - TIGHT);
            });
        }
        return { step: step };
    }

    window.WorldTags = { start: start, tag: tag, badge: badge };
})();
