/* ============================================================
   Whale World — the test panel, only for the owner.

   world.js loads it on your own computer and in your own Wi-Fi
   (tools/world-phone.js), never on the real site. It turns the clock
   of the game to any time, also to New Year, lets snow fall, and fills
   the square with whales to see how fast your phone is.
   ============================================================ */

(function () {
    'use strict';

    const World = window.World, Game = window.WorldGame, Art = window.WhaleArt;
    const HOUR = 3600000, MINUTE = 60000;
    const CROWD = 40, WHO = [2076, 9789, 5172, 4890, 8429, 2804, 2837, 3, 9435, 873];      /* most of them with fire, lasers or smoke: harder to draw than usual */

    /* ---------- another time ---------- */

    let clock = null, speed = 1;         /* clock: { from: the time it began with, at: when that was } */
    function turnTo(date, fast) {
        clock = { from: date.getTime(), at: performance.now() };
        speed = fast || 1;
        World.soon = speed > 1 ? speed * 4000 : 0;
        World.time = function () { return new Date(clock.from + (performance.now() - clock.at) * speed); };
    }
    function real() { clock = null; speed = 1; World.soon = 0; World.time = World.now; }
    const today = function (hour, minute) { const d = new Date(); d.setHours(hour, minute || 0, 0, 0); return d; };
    const NEW_YEAR = new Date(window.WorldParty.YEAR, 0, 1).getTime();
    const newYear = function (ms) { return function () { turnTo(new Date(NEW_YEAR + ms)); }; };      /* ms: from midnight, below 0 before it */

    /* ---------- many whales ---------- */

    const others = [];
    let last = 0, pictures = 0, since = 0;
    async function crowd() {
        const art = await Promise.all(WHO.map(function (n) { return Art.load(n).catch(function () { return Art.guest(); }); }));
        for (let i = 0; others.length < CROWD - 1; i++) {
            const x = 330 + i * 197 % 1260, y = 640 + i * 71 % 470;
            if (!World.town.free(x, y)) continue;
            const w = Game.whale(x, y);
            w.whale = art[others.length % art.length];
            w.wish = { x: 0, y: 0 };
            w.left = 0;
            others.push(w);
            World.scene.whales.push(w);
        }
    }
    function alone() { others.length = 0; World.scene.whales.splice(0, World.scene.whales.length, World.me); }

    /* they walk a bit, stand a bit, and go somewhere else */
    function step(now) {
        requestAnimationFrame(step);
        const past = Math.min(100, now - last);
        last = now;
        pictures++;
        if (now - since > 1000) { $('test-speed').textContent = Math.round(pictures * 1000 / (now - since)) + ' pictures a second'; pictures = 0; since = now; }
        others.forEach(function (w, i) {
            w.left -= past;
            if (w.left < 0) { const turn = Math.random() * 2 * Math.PI, go = Math.random() < 0.7; w.wish = go ? { x: Math.cos(turn), y: Math.sin(turn) } : { x: 0, y: 0 }; w.left = 900 + Math.random() * 2600 + i * 9; }
            Game.step(w, w.wish, past, World.town);
            w.view = w.whale.turn(w.way, w.view);
        });
    }

    /* ---------- the panel ---------- */

    const $ = function (id) { return document.getElementById(id); };
    const make = function (tag, set, inside) { const e = Object.assign(document.createElement(tag), set || {}); (inside || []).forEach(function (one) { e.append(one); }); return e; };

    /* [title, buttons, does it belong to the row above? Then only one button of both can be on] */
    const ROWS = [
        ['Time of day', [
            ['Real time', real],
            ['Dawn', function () { turnTo(today(5, 30)); }], ['Sunrise', function () { turnTo(today(6, 2)); }], ['Day', function () { turnTo(today(12)); }],
            ['Sunset', function () { turnTo(today(18, 2)); }], ['Night', function () { turnTo(today(22)); }],
            ['A day in a minute', function () { turnTo(today(4, 30), 24 * HOUR / MINUTE); }]
        ]],
        ['New Year', [
            ['31 Dec, evening', newYear(-4 * HOUR)], ['15 seconds to midnight', newYear(-15000)],
            ['Just after midnight', newYear(500)], ['1 Jan, evening', newYear(18.5 * HOUR)]
        ], true],
        ['Snow', [['Snow by date', function () { World.snow = null; }], ['Snow on', function () { World.snow = true; }], ['Snow off', function () { World.snow = false; }]]],
        ['Whales', [['Only me', alone], ['40 whales', crowd]]]
    ];

    const STYLE = '.Test { position: relative; }'
        + '.Test .Pick { left: auto; right: 0; width: min(330px, calc(100vw - 20px)); }'
        + '.Test h2 { margin: 0.7rem 0 0.35rem; font-size: 0.95rem; font-weight: 900; }'
        + '.Test-row { display: flex; flex-wrap: wrap; gap: 6px; }'
        + '.Bar .Test-row button { padding: 0 0.7rem; font-weight: 800; background: var(--paper-2); border-radius: var(--radius-sm); }'
        + '.Bar .Test-row button[aria-pressed="true"] { color: var(--c-ink); background: var(--gold); }';

    const panel = make('div', { id: 'test-panel', className: 'Pick', hidden: true }, [make('p', { textContent: 'Only you see this panel. Visitors of the site never do.' })]);
    let group = [];                      /* the buttons of which only one is on */
    ROWS.forEach(function (row) {
        const mine = group = row[2] ? group : [];
        const buttons = row[1].map(function (one, i) {
            const b = make('button', { type: 'button', textContent: one[0] });
            b.setAttribute('aria-pressed', i === 0 && !row[2]);
            b.addEventListener('click', function () {
                one[1]();
                mine.forEach(function (o) { o.setAttribute('aria-pressed', o === b); });
                if (window.innerWidth < 720) open(false);           /* on a phone the panel would hide what you want to see */
            });
            mine.push(b);
            return b;
        });
        panel.append(make('h2', { textContent: row[0] }), make('div', { className: 'Test-row' }, buttons));
    });
    panel.append(make('p', { id: 'test-speed', className: 'Pick-note' }));

    const chip = make('button', { id: 'test', type: 'button', className: 'Chip', textContent: 'Test' });
    chip.setAttribute('aria-controls', 'test-panel');
    function open(yes) { panel.hidden = !yes; chip.setAttribute('aria-expanded', yes); }
    chip.addEventListener('click', function () { open(panel.hidden); });
    open(false);

    document.head.append(make('style', { textContent: STYLE }));
    document.querySelector('.Bar').append(make('div', { className: 'Test' }, [chip, panel]));
    World.ready.then(function () { requestAnimationFrame(step); });
})();
