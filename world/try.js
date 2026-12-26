/* ============================================================
   Whale World — the test panel, only for the owner.

   world.js loads it on your own computer and in your own Wi-Fi
   (tools/world-phone.js), never on the real site. It turns the clock
   of the game to any time, also to New Year, lets snow fall, and fills
   the square with whales to see how fast your phone is.

   It can also walk any whale past the entrance, on this page only (the
   gate on the server lets nobody through). For the gate that runs on
   this computer (tools/dev-world.ts) it has another clock, it can turn
   the owner's switch for checked whales, take your holder role away, and
   make the pretend Discord or OpenSea fall silent.

   When the gate was started with 20 pretend whales, this page logs in by
   itself, as a test account (tools/play-with-20-whales.cmd).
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

    /* ---------- any whale, without a login ---------- */

    World.visit = async function (number, name) {
        await World.arrive(number, { name: name || null, hidden: false, badge: false });
        World.gate.close();
    };
    async function walkAs(number) {
        if (!Number.isInteger(number) || number < 0 || number > 9999) { said('Whale numbers go from 0 to 9999.'); return; }
        said('Whale #' + number + ' is on its way…');
        try { await World.visit(number); said(''); tidy(); } catch (e) { said('Whale #' + number + ' didn’t arrive. Check your internet and try again.'); }
    }
    const TRY = [[3, 'Tall hat'], [9435, 'All black'], [2804, 'Cigar'], [2837, 'Pipe'], [2076, 'Laser eyes'], [9789, 'Green lasers'], [5172, 'Flames'], [4890, 'Halo'], [8429, 'Hologram']];

    /* ---------- the gate on this computer ---------- */

    const dev = function (does, more) {
        return fetch('/dev', { method: 'POST', body: JSON.stringify(Object.assign({ does: does }, more)) }).then(function (r) { return r.json().then(function (b) { if (!r.ok) throw new Error(b.error); return b; }); })
            .catch(function (e) { said('The gate says: ' + e.message + '. Start the game with play-whale-world.cmd for this.'); throw e; });
    };
    const later = function (ms) { return async function () { await dev('clock', { add: ms }); await World.gate.beat(); said('The gate thinks it is ' + (ms / HOUR < 24 ? ms / HOUR + ' hours' : ms / HOUR / 24 + ' days') + ' later.'); }; };
    /* the gate looks the role up again after ten minutes */
    async function noRole() { const r = await dev('role', { yes: false }); await dev('clock', { add: 11 * MINUTE }); await World.gate.beat(); said('@' + r.username + ' has no holder role any more.'); }
    async function silent() { await dev('discord', { down: true }); said('Discord doesn’t answer now. Try to come in.'); }
    const only = function (on) { return async function () { await dev('check', { on: on }); await World.gate.beat(); said(on ? 'Only checked whales count now.' : 'Typed numbers count again.'); }; };
    async function noSea() { await dev('opensea', { down: true }); said('OpenSea doesn’t answer now. Try to check a wallet.'); }
    async function again() { await dev('back'); said('Everything is as before.'); }

    /* with 20 pretend whales: a visit that is ready to walk. The line about being seen shows again after every new start. */
    if (/^http/.test(location.protocol)) fetch('/dev', { method: 'POST', body: JSON.stringify({ does: 'crowd', key: localStorage.getItem('ssow-world:key') }) }).then(function (r) { return r.json(); }).then(function (b) {
        if (!b.key || localStorage.getItem('ssow-world:key') === b.key) return;
        localStorage.setItem('ssow-world:key', b.key);
        localStorage.removeItem('ssow-world:seen');
        location.reload();
    }).catch(function () { /* there is no gate */ });

    /* ---------- many whales ---------- */

    const others = [], NAMES = ['Deez', 'Salty Anchor', 'Bubbles', 'Bibingka', 'Captain Finn', 'Kuya Balyena', 'mo', 'Moonlit Harbour', 'Sir Splash', 'Tita Tide'];      /* made up */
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
            w.tag = { name: NAMES[others.length % NAMES.length], badge: others.length % 13 === 5 };
            others.push(w);
            World.scene.whales.push(w);
        }
    }
    function alone() { others.length = 0; World.scene.whales = World.scene.whales.filter(function (w) { return w === World.me; }); }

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

    /* [title, buttons, does it belong to the row above? Then only one button of both can be on. 'does': they only do something, none is on] */
    const ROWS = [
        ['Gate', [['1 hour later', later(HOUR)], ['3 days later', later(72 * HOUR)], ['7 days later', later(168 * HOUR)], ['Take my role away', noRole], ['Discord doesn’t answer', silent], ['Put it all back', again]], 'does'],
        ['Checking whales', [['Only checked whales', only(true)], ['Typed numbers', only(false)], ['OpenSea doesn’t answer', noSea]], 'does'],
        ['Walk as any whale', TRY.map(function (t) { return [t[1], function () { return walkAs(t[0]); }]; }), 'does'],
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
        + '.Bar .Test-row button[aria-pressed="true"] { color: var(--c-ink); background: var(--gold); }'
        + '.Test .Pick-note:empty { display: none; } .Test form { display: flex; gap: 6px; margin-top: 6px; } .Test input { flex: 1; } .Bar .Test form button { background: var(--gold); color: var(--c-ink); border-radius: var(--radius-sm); }'
        + '.Bar { z-index: 4; } .Test { margin-left: auto; } .is-inside .Sound + .Test { margin-left: 0; }';                              /* also at the entrance, over its card */

    const panel = make('div', { id: 'test-panel', className: 'Pick', hidden: true }, [make('p', { textContent: 'Only you see this panel. Visitors of the site never do.' })]);
    const note = make('p', { id: 'test-note', className: 'Pick-note' });
    note.setAttribute('role', 'status');
    const said = function (text) { note.textContent = text; };
    const tidy = function () { if (window.innerWidth < 720) open(false); };        /* on a phone the panel would hide what you want to see */
    panel.append(note);
    let group = [];                      /* the buttons of which only one is on */
    ROWS.forEach(function (row) {
        const does = row[2] === 'does', mine = does ? [] : group = row[2] ? group : [];
        const buttons = row[1].map(function (one, i) {
            const b = make('button', { type: 'button', textContent: one[0] });
            if (does) { b.addEventListener('click', function () { Promise.resolve(one[1]()).catch(function () { /* said() has told it */ }); }); return b; }
            b.setAttribute('aria-pressed', i === 0 && !row[2]);
            b.addEventListener('click', function () {
                one[1]();
                mine.forEach(function (o) { o.setAttribute('aria-pressed', o === b); });
                tidy();
            });
            mine.push(b);
            return b;
        });
        panel.append(make('h2', { textContent: row[0] }), make('div', { className: 'Test-row' }, buttons));
        if (row[0] === 'Walk as any whale') {
            const field = make('input', { id: 'number', inputMode: 'numeric', maxLength: 5, autocomplete: 'off', placeholder: '0 to 9999' }), form = make('form', { id: 'pick' }, [field, make('button', { type: 'submit', textContent: 'Walk' })]);
            field.setAttribute('aria-label', 'Number of a whale');
            form.addEventListener('submit', function (e) { e.preventDefault(); const text = field.value.trim().replace(/^#/, ''); walkAs(/^\d+$/.test(text) ? Number(text) : -1); });
            panel.append(form);
        }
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
