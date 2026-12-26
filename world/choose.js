/* ============================================================
   Whale World — what you see where you choose your whale: a card with
   the OG picture for every whale, and next to them the Pixel Whale of
   the same number, walking. The entrance (gate.js) puts them on its card.

       const c = WorldChoose.card(1212, { current, staked });     a button; with { only: true } just its picture
       const stop = WorldChoose.pictures(list, cards, on);        fetches the pictures of the cards in sight. on: () => still wanted?
       const w = WorldChoose.walk();                              w.element; w.show(1212)

   Only you see this, on your own screen. No number and no picture goes
   to our server before you say "Walk with this whale", and then only
   the number, which nobody else gets.
   ============================================================ */

(function () {
    'use strict';

    const AT_ONCE = 3, AGAIN = 1500;                 /* pictures on their way at the same time; ms before a second try */
    const W = 88, H = 124, FEET = 116;              /* the stage of the walking whale, in art pixels */
    const SHADOW = 'M9 100Q9 84 20 76L21 62Q17 40 28 32Q45 24 66 26Q84 30 87 44Q89 60 82 65Q74 69 68 71L70 80Q86 84 92 100Z';      /* our own drawing */

    function make(tag, set, inside) {
        const e = Object.assign(document.createElement(tag), set || {});
        (inside || []).forEach(function (one) { if (one) e.append(one); });
        return e;
    }
    const name = function (number) { return 'OG Whale #' + number; };

    /* head and shoulders of a whale, until its picture is there */
    function shadow() {
        const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
        s.setAttribute('viewBox', '0 0 100 100');
        s.setAttribute('aria-hidden', 'true');
        s.setAttribute('class', 'Og-shadow');
        p.setAttribute('d', SHADOW);
        s.append(p);
        return s;
    }

    function card(number, set) {
        const c = make(set.only ? 'div' : 'button', { className: 'Og' }, [shadow(), make('span', { className: 'Og-name', textContent: name(number) }),
            set.current ? make('span', { className: 'Og-label Og-current', textContent: 'Current' }) : null, set.staked ? make('span', { className: 'Og-label Og-staked', textContent: 'Staked' }) : null]);
        c.dataset.number = number;
        if (set.only) c.classList.add('is-on'); else { c.type = 'button'; c.setAttribute('aria-pressed', false); }
        return c;
    }

    /* the OG picture, on the second try too; without it the Pixel Whale */
    function picture(number) {
        const og = window.OgArt.picture;
        return og(number).catch(function () { return new Promise(function (ok) { setTimeout(ok, AGAIN); }).then(function () { return og(number); }); })
            .catch(function () { return window.WhaleArt.picture(number); });
    }
    function put(c, p) {
        p.setAttribute('aria-hidden', 'true');
        c.firstChild.replaceWith(p);
    }

    /* Only the pictures of the cards in sight, and a few at a time. Somebody can have hundreds, and the servers with the pictures say
       no to whoever asks too fast. → a function that stops it */
    function pictures(list, cards, on) {
        const wanted = new Set();
        let coming = 0, stopped = false;
        const next = function () {
            for (const c of wanted) {
                if (stopped || !on() || coming >= AT_ONCE) return;
                wanted.delete(c);
                coming++;
                sight.unobserve(c);
                picture(Number(c.dataset.number)).then(function (p) { put(c, p); }, function () { /* the shadow and the number stay */ }).then(function () { coming--; next(); });
            }
        };
        const sight = new IntersectionObserver(function (all) { all.forEach(function (one) { if (one.isIntersecting) wanted.add(one.target); else wanted.delete(one.target); }); next(); }, { root: list, rootMargin: '60px' });
        cards.forEach(function (c) { sight.observe(c); });
        return function () { stopped = true; sight.disconnect(); };
    }

    /* the stage. It stops by itself when the card it is on goes away */
    function walk() {
        const canvas = make('canvas', { width: W, height: H }), says = make('p', { textContent: 'Tap a whale to see it walk.' }), who = make('b');
        const element = make('div', { className: 'Og-walk is-empty' }, [canvas, make('div', { role: 'status' }, [says, who])]), ctx = canvas.getContext('2d');
        let whale = null, shown = null, from = 0, seen = false;
        canvas.setAttribute('aria-hidden', 'true');

        function frame(now) {
            if (!element.isConnected && seen) return;
            seen = seen || element.isConnected;
            requestAnimationFrame(frame);
            ctx.clearRect(0, 0, W, H);
            if (shown === null) return;
            ctx.fillStyle = '#21182340';
            ctx.beginPath();
            ctx.ellipse(W / 2, FEET - 1, 25, 5, 0, 0, 7);
            ctx.fill();
            (whale || window.WhaleArt.guest()).draw(ctx, 'right', 'walk', Math.max(0, now - from), W / 2, FEET, 1);      /* a picture can be a little older than the tap */
        }
        requestAnimationFrame(frame);

        function show(number) {
            if (number === shown) return;
            shown = number;
            whale = null;
            element.classList.remove('is-empty');
            element.classList.add('is-coming');
            from = performance.now();
            says.textContent = 'You’ll walk as this one';
            who.textContent = 'Pixel Whale #' + number;
            window.WhaleArt.load(number).then(function (one) {
                if (number !== shown) return;
                whale = one;
                element.classList.remove('is-coming');
            }, function () { if (number === shown) says.textContent = 'Its pixel whale isn’t here yet'; });
        }
        return { element: element, show: show, clear: function () { shown = whale = null; element.classList.add('is-empty'); element.classList.remove('is-coming'); says.textContent = 'Tap a whale to see it walk.'; who.textContent = ''; } };
    }

    window.WorldChoose = { card: card, pictures: pictures, picture: picture, put: put, walk: walk };
})();
