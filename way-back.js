/* ============================================================
   The way back to Whale World, at the top of the games.

       <main>
           <script src="way-back.js"></script>

   Whoever comes through a door of the town (world/world.js) gets a
   button that leads back to that door. For everybody else this does
   nothing at all, and the page is as it was. The mark that you came
   from the town is only in this tab, and the town takes it away.

   Not deferred: the button is there before the page is drawn, so
   nothing jumps. Whale 2048 doesn't have it on purpose: nothing of it
   changes while its contest runs.
   ============================================================ */

(function () {
    'use strict';

    let from = null;
    try { from = sessionStorage.getItem('ssow-world:way-back'); } catch (e) { /* private mode: no button */ }
    if (!from || !document.currentScript) return;

    const style = document.createElement('style');
    style.textContent = '.Way-back { padding-top: 1rem; }' +
        '.Way-back .Btn { width: auto; min-height: 48px; }' +
        '.Way-back .Btn::before { content: "\\2190" / ""; }' +
        '.Way-back + .Intro, .Way-back + .Wh { margin-top: -0.75rem; }';
    document.head.append(style);

    const row = document.createElement('p'), link = document.createElement('a');
    row.className = 'Way-back';
    link.className = 'Btn Btn--primary';
    link.href = 'world/';
    link.textContent = 'Back to Whale World';
    row.append(link);
    document.currentScript.after(row);

    /* In the middle of poker or pool it asks first. Both pages show their table only while you play, and #over on it when the
       game has ended; #room is there when you play online. → the question, or null */
    function question() {
        const is = function (selector) { const e = document.querySelector(selector); return !!e && !e.hidden; };
        const poker = is('#lounge'), pool = is('main.Pool #game');
        if (!poker && !pool || is('#over')) return null;
        return 'Leave the game?\n\n' + (is('#room') ? 'The table goes on without you. Its link brings you back.'
            : poker ? 'This practice game ends.' : 'It stays saved: Resume picks it up again.');
    }
    link.addEventListener('click', function (e) {
        const ask = e.ctrlKey || e.metaKey || e.shiftKey ? null : question();       /* with these the game stays open next to it */
        if (ask && !window.confirm(ask)) e.preventDefault();
    });
})();
