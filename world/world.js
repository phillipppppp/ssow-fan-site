/* ============================================================
   Whale World — puts the game together on the page.

   map.js says what is where, game.js walks, input.js reads the keys
   and the joystick, zoom.js knows the three views, sky.js the light of
   every hour, party.js what happens at New Year, draw.js draws,
   whale-art.js brings the whales.
   This file starts them, keeps the clock and works the buttons.

   window.World is for the tests, for the test panel (try.js) and for
   looking around in the browser's console: World.me is your whale,
   World.scene what is being drawn, World.time the clock of the game.
   ============================================================ */

(function () {
    'use strict';

    const Art = window.WhaleArt, Town = window.WorldMap, Game = window.WorldGame, Draw = window.WorldDraw, Zoom = window.WorldZoom, Sky = window.WorldSky, Party = window.WorldParty;
    const $ = function (id) { return document.getElementById(id); };

    const FIRST = 2804;                  /* who walks here before you say which whale is yours: one with a cigar */
    const LAST = 9999;
    const TRY = [[3, 'Tall hat'], [9435, 'All black'], [2804, 'Cigar'], [2837, 'Pipe'], [2076, 'Laser eyes'], [9789, 'Green lasers'], [5172, 'Flames'], [4890, 'Halo'], [8429, 'Hologram']];
    const HURRY = 9.5;                   /* ms: screens that are quicker than this get every second picture */
    const RING = 4;                      /* CSS pixels: the dark edge around the sign at a door, and a little air */

    /* what this browser remembers; with cookies switched off it remembers nothing, and the game goes on */
    const keep = {
        get: function (name) { try { return localStorage.getItem('ssow-world:' + name); } catch (e) { return null; } },
        set: function (name, value) { try { localStorage.setItem('ssow-world:' + name, value); } catch (e) { /* next time it starts as new */ } },
        forget: function (name) { try { localStorage.removeItem('ssow-world:' + name); } catch (e) { /* there was nothing */ } }
    };

    /* ---------- the game ---------- */

    /* back from a game: in front of the door it went through */
    const came = Town.doors.find(function (d) { return d.name === keep.get('door'); }), from = came ? came.back : Town.start;
    const me = Game.whale(from.x, from.y), prints = Game.prints();
    me.up = Town.up(me.x, me.y);
    me.whale = Art.guest();              /* until yours is here */
    const scene = { now: 0, look: 'day', snow: false, calm: false, party: null, me: me, whales: [me], prints: prints, clock: { hour: 0, minute: 0 }, birds: [], pose: Game.pose };
    const flock = Game.birds(Town.birds);
    scene.birds = flock.list;
    const zoom = Zoom.start(keep.get('zoom'));
    const now = function () { return new Date(); };
    /* town: the map, at New Year the one of the party. time: what the clock on the square shows; soon: see sky.js; snow: yes
       or no, null: by the date. Only tests change these three. */
    const World = window.World = { me: me, scene: scene, zoom: zoom, town: Town, number: null, view: null, ready: null, now: now, time: now, soon: 0, snow: null };

    const less = window.matchMedia('(prefers-reduced-motion: reduce)'), setCalm = function () { scene.calm = less.matches; };
    setCalm();
    less.addEventListener('change', setCalm);

    let input = null, last = 0;

    function moment(now) {
        requestAnimationFrame(moment);
        const past = now - last;
        if (past < HURRY) return;
        last = now;
        const time = World.time();
        celebrate(time);
        scene.clock.hour = time.getHours();
        scene.clock.minute = time.getMinutes();
        scene.look = Sky.light(time, World.soon);
        scene.snow = World.snow === null ? Sky.snow(time) : World.snow;
        Game.step(me, input.way(), Math.min(past, 1000), World.town);
        me.view = me.whale.turn(me.way, me.view);
        prints.walk(me, now, scene.snow && Town.snowy(me.x, me.y));
        flock.step(scene.whales, Math.min(past, 1000));
        scene.now = now;
        scene.zoom = zoom.step(past, scene.calm);
        World.view.paint(scene);
        atDoor(past);
        if (me.move === 'walk') $('hint').hidden = true;
    }

    /* ---------- the doors ----------
       In front of one its sign shows: a link to the game behind it. Click it, tap it or press Enter. */

    let shown = null, raised = 0;        /* raised: 0 when the sign hangs below the letters of the house, 1 above them */
    function atDoor(past) {
        const door = Town.doorAt(me.x, me.y), sign = $('door'), before = shown;
        if (door !== shown) {
            shown = door;
            sign.hidden = !door;
            if (door) { $('enter').textContent = 'Enter ' + door.name; $('enter').href = '../' + door.page; }
            else keep.forget('door');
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

    $('enter').addEventListener('click', function () { keep.set('door', shown.name); });
    window.addEventListener('keydown', function (e) {
        /* on a button or in a field Enter has its own work to do */
        if (e.key !== 'Enter' || e.repeat || !shown || e.ctrlKey || e.metaKey || e.altKey || Zoom.typing(e) || (e.target.closest && e.target.closest('button, a'))) return;
        e.preventDefault();
        $('enter').click();
    });
    /* a button that was clicked gives the keys back to the game */
    window.addEventListener('click', function (e) { const on = document.activeElement; if (e.detail && on && on.tagName === 'BUTTON') on.blur(); });

    /* ---------- New Year ----------
       The party has a map and pictures of its own: when it is over, everything is as before. */

    const RETRY = 30000;                 /* ms: when its pictures did not arrive */
    const HEAD = 90;                     /* art pixels from the feet of a whale to the top of its head */
    let plain = [], extra = null, fetching = false, dressed = null, told = '';      /* plain, extra: the pictures of the town and of the party */

    function fetchParty() {
        fetching = true;
        return picture('party').then(function (p) { extra = [p]; }, function () { setTimeout(function () { fetching = false; }, RETRY); });
    }

    function show(town, art, pictures) {
        World.town = town;
        World.view = Draw.town($('town'), pictures, art, town);
        measure();
    }
    function measure() { zoom.set(World.view.resize()); viewed(); }

    function celebrate(time) {
        const party = Party.at(time), on = !!(party && extra);
        if (Party.near(time) && !fetching) fetchParty();
        if (on !== (World.town !== Town)) {
            if (on && !dressed) { const art = Party.art(window.TownArt, window.PartyArt); dressed = { art: art, town: Party.dress(Town, art) }; }
            if (on) show(dressed.town, dressed.art, plain.concat(extra)); else show(Town, window.TownArt, plain);
            scene.whales.forEach(function (w) { Object.assign(w, Party.aside(World.town, w.x, w.y)); });      /* nobody stands inside the big numbers */
        }
        scene.party = on ? party : null;
        const now = !party ? '' : party.count || (party.wish ? 'Happy New Year ' + Party.YEAR + '!' : '');
        if (now === told) return;
        told = now;
        $('count').hidden = !party || !party.count;
        $('wish').hidden = !party || !party.wish;
        if (party && party.count) {
            /* only as big as there is room above the head of your whale, and a new element for every number, so that each one jumps in */
            const size = World.view.size;
            $('count').style.setProperty('--room', Math.round(size.top + (me.y - HEAD - World.view.cam.y) * size.css) + 'px');
            $('count').replaceChildren(Object.assign(document.createElement('span'), { textContent: now }));
        }
        if (party && party.wish) $('wish').textContent = now;
    }

    /* ---------- how close you look ---------- */

    function viewed() {
        keep.set('zoom', zoom.wish());
        $('closer').disabled = !zoom.can(1);
        $('further').disabled = !zoom.can(-1);
    }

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
    World.ready = Promise.all(window.TownArt.sheets.map(picture).concat(Party.near(World.time()) ? fetchParty() : [])).then(function (all) {
        plain = all.slice(0, window.TownArt.sheets.length);
        celebrate(World.time());
        if (!World.view) show(Town, window.TownArt, plain);
        window.addEventListener('resize', measure);
        input = window.WorldInput.listen({ stick: $('stick') });
        Zoom.listen({ zoom: zoom, town: $('town'), closer: $('closer'), further: $('further'), scrolls: '.Pick', changed: viewed });
        last = performance.now() - 16;
        requestAnimationFrame(moment);
    });
    /* The panel to try every time of the day: only on the owner's computer (also in its Wi-Fi), never on the site. */
    if (location.protocol === 'file:' || /^(localhost|127(\.\d+){3}|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2})$/.test(location.hostname)) {
        const panel = document.createElement('script');
        panel.src = 'try.js';
        document.body.append(panel);
    }
    const mine = Art.last();
    bring(mine === null ? FIRST : mine);
})();
