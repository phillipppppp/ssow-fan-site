/* ============================================================
   Whale World — puts the game together on the page.

   map.js says what is where, game.js walks, input.js reads the keys
   and the joystick, zoom.js knows the three views, draw.js draws,
   whale-art.js brings the whales.
   This file starts them, keeps the clock and works the buttons.

   window.World is for the tests and for looking around in the browser's
   console: World.me is your whale, World.scene what is being drawn.
   ============================================================ */

(function () {
    'use strict';

    const Art = window.WhaleArt, Town = window.WorldMap, Game = window.WorldGame, Draw = window.WorldDraw, Zoom = window.WorldZoom;
    const $ = function (id) { return document.getElementById(id); };
    const all = function (what) { return Array.from(document.querySelectorAll(what)); };

    const FIRST = 2804;                  /* who walks here before you say which whale is yours: one with a cigar */
    const LAST = 9999;
    const TRY = [[3, 'Tall hat'], [9435, 'All black'], [2804, 'Cigar'], [2837, 'Pipe'], [2076, 'Laser eyes'], [9789, 'Green lasers'], [5172, 'Flames'], [4890, 'Halo'], [8429, 'Hologram']];
    const HURRY = 9.5;                   /* ms: screens that are quicker than this get every second picture */
    const RING = 4;                      /* CSS pixels: the dark edge around the sign at a door, and a little air */

    /* what this browser remembers; with cookies switched off it remembers nothing, and the game goes on */
    const keep = {
        get: function (name) { try { return localStorage.getItem('ssow-world:' + name); } catch (e) { return null; } },
        set: function (name, value) { try { localStorage.setItem('ssow-world:' + name, value); } catch (e) { /* next time it starts as new */ } }
    };

    /* ---------- the game ---------- */

    const me = Game.whale(Town.start.x, Town.start.y), prints = Game.prints();
    me.whale = Art.guest();              /* until yours is here */
    const scene = { now: 0, look: 'day', snow: false, calm: false, me: me, whales: [me], prints: prints, clock: { hour: 0, minute: 0 }, birds: [], pose: Game.pose };
    const flock = Game.birds(Town.birds);
    scene.birds = flock.list;
    const zoom = Zoom.start(keep.get('zoom'));
    const World = window.World = { me: me, scene: scene, zoom: zoom, number: null, view: null, ready: null, time: function () { return new Date(); } };      /* time: what the clock on the square shows */

    const less = window.matchMedia('(prefers-reduced-motion: reduce)'), setCalm = function () { scene.calm = less.matches; };
    setCalm();
    less.addEventListener('change', setCalm);

    let input = null, last = 0;

    function moment(now) {
        requestAnimationFrame(moment);
        const past = now - last;
        if (past < HURRY) return;
        last = now;
        Game.step(me, input.way(), Math.min(past, 1000), Town);
        me.view = me.whale.turn(me.way, me.view);
        prints.walk(me, now, scene.snow && Town.snowy(me.x, me.y));
        flock.step(scene.whales, Math.min(past, 1000));
        const time = World.time();
        scene.clock.hour = time.getHours();
        scene.clock.minute = time.getMinutes();
        scene.now = now;
        scene.zoom = zoom.step(past, scene.calm);
        World.view.paint(scene);
        atDoor(past);
        if (me.move === 'walk') $('hint').hidden = true;
    }

    /* ---------- the sign at the door ---------- */

    let shown = null, raised = 0;        /* raised: 0 when the sign hangs below the letters of the house, 1 above them */
    function atDoor(past) {
        const door = Town.doorAt(me.x, me.y), sign = $('door'), before = shown;
        if (door !== shown) {
            shown = door;
            sign.hidden = !door;
            sign.textContent = door ? 'Enter ' + door.name : '';
        }
        if (!door) return;
        /* The sign always has the same size. In the far view there is no room for it between the letters and a tall hat. */
        const size = World.view.size, cam = World.view.cam, wide = sign.offsetWidth / 2 + 8, high = sign.offsetHeight + RING;
        const up = door.sign.room * size.css < high ? 1 : 0;
        raised = door !== before || scene.calm ? up : Math.max(0, Math.min(1, raised + (up ? past : -past) / 180));
        const row = door.sign.low + (door.sign.high - door.sign.low) * raised;
        const x = size.left + (door.sign.x - cam.x) * size.css, y = size.top + (row - cam.y) * size.css - RING / 2;
        sign.style.transform = 'translate(' + Math.round(Math.max(wide, Math.min(window.innerWidth - wide, x))) + 'px,' + Math.round(Math.max(high + RING, y)) + 'px) translate(-50%,-100%)';
    }

    /* ---------- how close you look ---------- */

    function viewed() {
        keep.set('zoom', zoom.wish());
        $('closer').disabled = !zoom.can(1);
        $('further').disabled = !zoom.can(-1);
    }

    /* ---------- the time of day, and snow ---------- */

    function press() {
        all('[data-look]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.look === scene.look); });
        $('snow').setAttribute('aria-pressed', scene.snow);
    }
    all('[data-look]').forEach(function (b) { b.addEventListener('click', function () { scene.look = b.dataset.look; press(); }); });
    $('snow').addEventListener('click', function () { scene.snow = !scene.snow; press(); });
    press();

    /* ---------- which whale ---------- */

    function say(text, wrong) { $('note').textContent = text; $('note').classList.toggle('is-wrong', !!wrong); }

    function openPick(yes) {
        $('pick').hidden = !yes;
        $('who').setAttribute('aria-expanded', yes);
        if (!yes) return;
        if (!$('note').classList.contains('is-wrong')) say('');
        $('number').focus();
        $('number').select();
    }

    let asked = null;
    async function bring(number) {
        asked = number;
        say('Whale #' + number + ' is on its way…');
        try {
            const whale = await Art.load(number);
            if (asked !== number) return;                          /* you asked for another one in the meantime */
            me.whale = whale;
            World.number = number;
            $('who-number').textContent = '#' + number;
            openPick(false);
            if (document.activeElement) document.activeElement.blur();      /* so the arrow keys walk again */
        } catch (e) {
            if (asked === number) say('Whale #' + number + ' didn\'t arrive. Check your internet and try again.', true);
        }
    }

    $('who').addEventListener('click', function () { openPick($('pick').hidden); });
    $('pick').addEventListener('submit', function (e) {
        e.preventDefault();
        const text = $('number').value.trim().replace(/^#/, ''), number = Number(text);
        if (!/^\d+$/.test(text) || number > LAST) { say('Whale numbers go from 0 to 9999.', true); return; }
        bring(number);
    });
    TRY.forEach(function (t) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = t[1];
        b.addEventListener('click', function () { $('number').value = t[0]; bring(t[0]); });
        $('try').appendChild(b);
    });
    window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('pick').hidden) { openPick(false); $('who').focus(); } });
    $('town').addEventListener('pointerdown', function () { openPick(false); });

    /* ---------- phone or computer ---------- */

    const touch = function () { document.body.classList.add('has-touch'); };
    if (window.matchMedia('(pointer: coarse)').matches) touch();
    window.addEventListener('touchstart', touch, { once: true, passive: true });
    $('hint').hidden = false;

    /* ---------- start ---------- */

    const picture = function (name) { return new Promise(function (ok, no) { const p = new Image(); p.onload = function () { ok(p); }; p.onerror = no; p.src = 'art/' + name + '.png'; }); };
    World.ready = Promise.all(window.TownArt.sheets.map(picture)).then(function (pictures) {
        World.view = Draw.town($('town'), pictures, window.TownArt, Town);
        const measure = function () { zoom.set(World.view.resize()); viewed(); };
        measure();
        window.addEventListener('resize', measure);
        input = window.WorldInput.listen({ stick: $('stick') });
        Zoom.listen({ zoom: zoom, town: $('town'), closer: $('closer'), further: $('further'), scrolls: $('pick'), changed: viewed });
        last = performance.now() - 16;
        requestAnimationFrame(moment);
    });
    const mine = Art.last();
    bring(mine === null ? FIRST : mine);
})();
