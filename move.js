/* ============================================================
   Your things from the old address.

   A browser keeps what it remembers for each address on its own: the
   keys that own your names on the boards, your scores, your Pearls,
   your settings. At the new address they are missing at first. This
   brings them over, once, and only when the player says so:

     on the games at the new address   a line with a link to move.html
                                       (footer.js loads this file there)
     move.html at the new address      a button; it opens ...
     move.html at the old address      ... which asks once more, and then
                                       hands them to the page that opened it

   Nothing goes through a server or into an address. The old page only
   hands them to exactly the new address, and the new page only takes
   them from exactly the old one, from the window it opened itself.
   Everywhere else this file does nothing.

   What was at the new address before is kept (BEFORE): a name made there
   belongs to a key that exists nowhere else. move.html can put it back.

   MOVES is all that goes over. On purpose not: the login of Whale World
   (one click on "Log in with Discord" brings everything back), the admin
   pages, and games and tables that are still running: finish those where
   you began.
   ============================================================ */

(function () {
    'use strict';

    const OLD = 'https://ssow-fan-site.vercel.app', NEW = 'https://whaleverse.xyz';
    const MOVES = [
        /* the keys that own your names, and your scores */
        'ssow-whallion-key', 'ssow-2048-key', 'ssow-2048-name', 'ssow-2048-best', 'ssow-2048-top',
        'ssow-road-guest-key', 'ssow-road-wallet', 'ssow-road-whale', 'ssow-road-practice-best',
        /* Pearls and cues, your name and picture in the Cigar Lounge and Whale Pool */
        'ssow-pool-locker', 'ssow-pearl-claims', 'ssow-lounge-profile', 'ssow-lounge-wallet', 'ssow-lounge-avatar',
        /* settings */
        'ssow-theme', 'ssow-card-theme', 'ssow-road-muted', 'ssow-road-music-off', 'ssow-lounge-muted', 'ssow-pool-muted', 'ssow-2048-muted',
        'ssow-whallion-muted', 'ssow-orca-race-muted', 'ssow-whallion-pack', 'ssow-lounge-settings', 'ssow-lounge-host', 'ssow-lounge-adv-practice',
        'ssow-lounge-adv-host', 'ssow-pool', 'ssow-orca-race', 'ssow-whale-race',
        'ssow-world:zoom', 'ssow-world:sound', 'ssow-world:mutes', 'ssow-world:cursor', 'ssow-world:chat', 'ssow-world:snow-hits', 'ssow-world:seen'
    ];
    const DONE = 'ssow-moved', BEFORE = 'ssow-before-move', MOST = 100000;      /* characters of one thing: far more than any of them has */
    const GAMES = /\/(game|minigames|orca-race|poker|whale-2048|whale-pool|whale-race|whallion)(\.html)?$/;

    const at = window.location.origin, spot = document.getElementById('move');

    function read(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function write(k, v) { try { window.localStorage.setItem(k, v); return window.localStorage.getItem(k) === v; } catch (e) { return false; } }

    function make(name, text, more) {
        const e = Object.assign(document.createElement(name), more || {});
        if (text) e.textContent = text;
        return e;
    }

    /* ---------- the line on the games ---------- */

    function line() {
        const main = document.querySelector('main');
        if (!main || read(DONE)) return;
        const box = make('p', '', { className: 'Moved' }), yes = make('a', 'Bring them here', { className: 'Btn Btn--primary', href: 'move.html' }), no = make('button', 'No, thanks', { className: 'Btn', type: 'button' });
        const style = make('style', '.Moved { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 0.8rem; margin: 1rem 0 0; font-weight: 700; } .Moved .Btn { width: auto; min-height: 48px; }');
        no.addEventListener('click', function () { write(DONE, 'no'); box.remove(); });
        box.append(make('span', 'Did you play at our old address? Your names, scores and Pearls are still there.'), yes, no);
        document.head.append(style);
        main.prepend(box);
    }

    /* ---------- move.html ---------- */

    function show(title, lines, more) {
        spot.replaceChildren.apply(spot, [make('h1', title)].concat(lines.map(function (t) { return make('p', t); }), more || []));
    }
    function button(text, run) {
        const b = make('button', text, { type: 'button', className: 'Move-btn' });
        b.addEventListener('click', run);
        return b;
    }
    const games = function (text) { return make('p', '', {}).appendChild(make('a', text, { href: 'minigames.html' })).parentNode; };

    /* puts things into the browser: { key: text, or null for nothing }. All or nothing: half of it would be worse than before. */
    function put(things) {
        const keys = Object.keys(things), was = keys.map(read);
        const set = function (k, v) { if (v !== null) return write(k, v); try { window.localStorage.removeItem(k); } catch (e) { return false; } return read(k) === null; };
        const good = keys.every(function (k) { return set(k, things[k]); });
        /* back again: first make room, or an old thing may not fit any more */
        if (!good) { keys.forEach(function (k) { set(k, null); }); keys.forEach(function (k, i) { set(k, was[i]); }); }
        return good;
    }
    /* what was here before the first move, or null */
    function before() {
        let b = null;
        try { b = JSON.parse(read(BEFORE)); } catch (e) { /* not ours */ }
        if (!b || typeof b !== 'object') return null;
        const all = {};
        MOVES.forEach(function (k) { if (Object.prototype.hasOwnProperty.call(b, k) && (b[k] === null || typeof b[k] === 'string')) all[k] = b[k]; });
        return Object.keys(all).length ? all : null;
    }

    /* at the new address: asks the old one, and keeps what it gets */
    function take() {
        let other = null, over = false;
        window.addEventListener('message', function (e) {
            if (e.origin !== OLD || !other || e.source !== other || over) return;
            const d = e.data;
            if (!d || d.what !== 'ssow-things' || !d.things || typeof d.things !== 'object') return;
            const mine = MOVES.filter(function (k) { return Object.prototype.hasOwnProperty.call(d.things, k) && typeof d.things[k] === 'string' && d.things[k].length <= MOST; });
            /* what this replaces is kept first, in the same step. After a second move the first one still counts, and what it didn't have comes with it. */
            const keep = before() || {}, things = {};
            mine.forEach(function (k) { const had = read(k); if (had !== d.things[k] && (keep[k] === undefined || keep[k] === null)) keep[k] = had; });
            if (Object.keys(keep).some(function (k) { return keep[k] !== null; })) things[BEFORE] = JSON.stringify(keep);
            mine.forEach(function (k) { things[k] = d.things[k]; });
            if (!put(things)) {
                show('That didn’t work', ['This browser doesn’t let us save anything here. Nothing has changed. A private window does that, for example.'], [button('Try again', ask)]);
                return;
            }
            over = true;
            if (mine.length) write(DONE, 'yes');
            other.postMessage({ what: 'ssow-got-them' }, OLD);
            if (mine.length) show('All here!', ['Your names, scores, Pearls and settings are here now. At the old address everything is still there too.', 'In Whale World, just log in with Discord again.'], [games('To the games')].concat(undo()));
            else show('Nothing to bring', ['This browser has saved nothing at the old address. Did you play in another browser or on another device? Then open this page there.'], [games('To the games')]);
        });
        const undo = function () { return before() ? [button('Undo: put back what was here', back), make('p', 'Undo also removes what you have brought and played here since then.')] : []; };
        function back() {
            const b = before();
            if (!b || !put(b)) { show('That didn’t work', ['Nothing has changed.'], [games('To the games')]); return; }
            try { window.localStorage.removeItem(BEFORE); } catch (e) { /* it stays, and does no harm */ }
            show('Put back', ['This browser has here again what it had before you brought your things.'], [games('To the games')]);
        }
        function ask() {
            other = window.open(OLD + '/move.html', 'ssow-old-address');
            if (!other) { show('The old page didn’t open', ['Your browser stopped the new window. Please allow it for this page, or open this page in Chrome or Safari, and try again.'], [button('Try again', ask)]); return; }
            show('One more click', ['The old address is open in another tab now. Say yes there, and then come back here.'], [button('Open it again', ask)]);
        }
        show('Bring your things', ['Your browser still has your names, scores, Pearls and settings at our old address. You can bring them here.',
            'Have you made a name or a score here already? The ones from the old address replace them. You can undo that on this page.', 'Is a game still running at the old address? Finish it there first.'], [button('Bring them here', ask)].concat(undo(), games('No, thanks')));
    }

    /* at the old address: only for the page that opened it, and only for the new address */
    function give() {
        const from = window.opener;
        if (!from) { show('Nothing to do here', ['This page only helps when you move to another address of this site.'], [games('To the games')]); return; }
        window.addEventListener('message', function (e) {
            if (e.origin !== NEW || e.source !== from || !e.data || e.data.what !== 'ssow-got-them') return;
            show('Done!', ['You can close this tab.']);
            window.close();
        });
        show('Send your things over?', ['This gives your names, scores, Pearls and settings to our new address, ' + NEW.slice(8) + '. They stay here too.'], [button('Yes, send them', function () {
            const things = {};
            MOVES.forEach(function (k) { const v = read(k); if (v !== null) things[k] = v; });
            try { from.postMessage({ what: 'ssow-things', things: things }, NEW); } catch (e) { /* the other tab is gone */ }
            show('Sent', ['Go back to the other tab. Nothing there? Then close this tab and press the button there again.']);
        })]);
    }

    /* never inside of another page: nobody should press these buttons without seeing where they are (data-framed: world/first.js) */
    const framed = document.documentElement.hasAttribute('data-framed');
    if (spot) { if (at === NEW && !framed) take(); else if (at === OLD && !framed) give(); else show('Nothing to do here', ['This page only helps when you move to another address of this site.'], [games('To the games')]); }
    else if (at === NEW && GAMES.test(window.location.pathname)) line();
})();
