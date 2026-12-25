/* ============================================================
   Whale World — puts the game together on the page.

   map.js says what is where, game.js walks, input.js reads the keys
   and the joystick, draw.js draws, whale-art.js brings the whales.
   This file starts them, keeps the clock and works the buttons.

   window.World is for the tests and for looking around in the browser's
   console: World.me is your whale, World.scene what is being drawn.
   ============================================================ */

(function () {
    'use strict';

    const Art = window.WhaleArt, Town = window.WorldMap, Game = window.WorldGame, Draw = window.WorldDraw;
    const $ = function (id) { return document.getElementById(id); };
    const all = function (what) { return Array.from(document.querySelectorAll(what)); };

    const FIRST = 2804;                  /* who walks here before you say which whale is yours: one with a cigar */
    const LAST = 9999;
    const TRY = [[3, 'Tall hat'], [9435, 'All black'], [2804, 'Cigar'], [2837, 'Pipe'], [2076, 'Laser eyes'], [9789, 'Green lasers'], [5172, 'Flames'], [4890, 'Halo'], [8429, 'Hologram']];
    const HURRY = 9.5;                   /* ms: screens that are quicker than this get every second picture */

    /* ---------- the game ---------- */

    const me = Game.whale(Town.start.x, Town.start.y), prints = Game.prints();
    me.whale = Art.guest();              /* until yours is here */
    const scene = { now: 0, look: 'day', snow: false, calm: false, me: me, whales: [me], prints: prints, clock: { hour: 0, minute: 0 }, birds: [], pose: Game.pose };
    const flock = Game.birds(Town.birds);
    scene.birds = flock.list;
    const World = window.World = { me: me, scene: scene, number: null, view: null, ready: null, time: function () { return new Date(); } };      /* time: what the clock on the square shows */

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
        atDoor(World.view.paint(scene));
        if (me.move === 'walk') $('hint').hidden = true;
    }

    /* ---------- the sign at the door ---------- */

    let shown = null;
    function atDoor(cam) {
        const door = Town.doorAt(me.x, me.y), sign = $('door');
        if (door !== shown) {
            shown = door;
            sign.hidden = !door;
            sign.textContent = door ? 'Enter ' + door.name : '';
        }
        if (!door) return;
        const css = World.view.size.css, x = (door.sign.x - cam.x) * css, y = (door.sign.y - cam.y) * css, half = sign.offsetWidth / 2 + 8;
        sign.style.transform = 'translate(' + Math.round(Math.max(half, Math.min(window.innerWidth - half, x))) + 'px,' + Math.round(y) + 'px) translate(-50%,-100%)';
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
        World.view.resize();
        window.addEventListener('resize', World.view.resize);
        input = window.WorldInput.listen({ stick: $('stick') });
        last = performance.now() - 16;
        requestAnimationFrame(moment);
    });
    const mine = Art.last();
    bring(mine === null ? FIRST : mine);
})();
