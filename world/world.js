/* ============================================================
   Whale World — puts the game together on the page.

   map.js says what is where, game.js walks, input.js reads the keys
   and the joystick, zoom.js knows the three views, sky.js the light of
   every hour, party.js what happens at New Year, draw.js draws,
   whale-art.js brings the whales, others.js those of the other players,
   tags.js the names above them, chat.js what they say, and gate.js lets you in: until then the camera strolls over the square and
   nobody walks. This file starts them, keeps the clock and works the
   buttons.

   window.World is for the tests and for the test panel (try.js), so it
   is only there on the owner's own computer: World.me is your whale,
   World.scene what is being drawn, World.time the clock of the game.
   ============================================================ */

(function () {
    'use strict';

    const Art = window.WhaleArt, Town = window.WorldMap, Game = window.WorldGame, Draw = window.WorldDraw, Zoom = window.WorldZoom, Sky = window.WorldSky, Party = window.WorldParty, Tags = window.WorldTags, Others = window.WorldOthers, Chat = window.WorldChat;
    const $ = function (id) { return document.getElementById(id); };

    /* only on the owner's computer (also in its Wi-Fi), never on the site */
    const LOCAL = location.protocol === 'file:' || /^(localhost|127(\.\d+){3}|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2})$/.test(location.hostname);
    const CLOUD = ((window.WHALE_ROAD_CONFIG || {}).supabaseUrl || '').replace(/\/+$/, '') + '/functions/v1/whale-world?forceFunctionRegion=ap-northeast-1';      /* next to the database (Tokyo) */
    const ROUND = 80000, GLIDE = 900;    /* ms: one stroll of the camera at the entrance, see draw.js; from there to your whale */
    const NAME = 26;                     /* CSS pixels: the tag above a whale */
    const SAYS = 6000;                   /* ms: so long a bubble stays above a whale */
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
    const scene = { now: 0, look: 'day', snow: false, calm: false, party: null, me: null, eye: { x: from.x, y: from.y }, whales: [], prints: prints, clock: { hour: 0, minute: 0 }, birds: [], pose: Game.pose };
    const flock = Game.birds(Town.birds);
    scene.birds = flock.list;
    const zoom = Zoom.start(keep.get('zoom'));
    const now = function () { return new Date(); };
    /* town: the map, at New Year the one of the party. time: what the clock on the square shows; soon: see sky.js; snow: yes
       or no, null: by the date. Only tests change these three.
       gate: gate.js; arrive and leave: your whale comes and goes; round: how long the camera is on its stroll at the entrance, in ms. */
    const World = { me: me, scene: scene, zoom: zoom, town: Town, number: null, view: null, ready: null, now: now, time: now, soon: 0, snow: null, round: 0 };

    const less = window.matchMedia('(prefers-reduced-motion: reduce)'), setCalm = function () { scene.calm = less.matches; };
    setCalm();
    less.addEventListener('change', setCalm);

    /* the sound, only while your whale is in town; without its four files the town is silent */
    const sound = window.WorldSound ? window.WorldSound.start({ keep: keep }) : null, trees = Town.things.filter(function (t) { return t.art === 'tree' || t.art === 'pine'; });
    const cursor = window.WorldCursor.start({ keep: keep });
    if (sound) window.WorldSoundPanel.start({ sound: sound, cursor: cursor, bar: document.querySelector('.Bar'), town: $('town'), inside: function () { return !!scene.me; }, chat: function () { return chat.on(); } });
    World.sound = sound;
    function listen() {
        const cam = World.view.cam, size = World.view.size;
        sound.step({ me: scene.me, eye: scene.eye, box: { x: cam.x, y: cam.y, w: size.w, h: size.h }, look: scene.look, party: scene.party, calm: scene.calm, snowy: scene.snow && Town.snowy(me.x, me.y), birds: flock.list, trees: trees, map: Town });
    }

    let input = null, last = 0;

    function moment(now) {
        requestAnimationFrame(moment);
        const past = now - last;
        if (past < HURRY) return;
        last = now;
        if (sharp !== window.devicePixelRatio) measure();      /* now it is on another screen. Nobody tells us when the window keeps its size */
        const time = World.time();
        celebrate(time);
        scene.clock.hour = time.getHours();
        scene.clock.minute = time.getMinutes();
        scene.look = Sky.light(time, World.soon);
        scene.snow = World.snow === null ? Sky.snow(time) : World.snow;
        if (scene.me) {
            Game.step(me, chat.typing() ? STILL : input.way(), Math.min(past, 1000), World.town);
            me.view = me.whale.turn(me.way, me.view);
        }
        others.step(Math.min(past, 1000));
        scene.now = now;
        if (snow) snow.step();
        scene.whales.forEach(function (w) { prints.walk(w, now, scene.snow && Town.snowy(w.x, w.y)); });
        scene.zoom = zoom.step(past, scene.calm);
        look(past);
        flock.step(scene.whales, Math.min(past, 1000));
        World.view.paint(scene);
        if (sound) listen();
        atDoor(past);
        atMouse();
        behind(past);
        names.step(scene.whales, World.view, shown && scene.me ? $('door').getBoundingClientRect() : null, scene.me, Math.min(past, 100));
        if (me.move === 'walk') $('hint').hidden = true;
    }

    /* Your whale shines through the buttons of the chat and the zoom. */
    let pause = 0;
    function behind(past) {
        if ((pause -= past) > 0 || !scene.me) return;
        pause = 120;
        const s = World.view.size, c = World.view.cam, x = s.left + (me.x - c.x) * s.css, y = s.top + (me.y - me.up - c.y) * s.css, half = 23 * s.css;
        ['talk', 'zoom'].forEach(function (id) {
            const b = $(id), r = b && b.getBoundingClientRect();
            if (b) b.classList.toggle('is-over', r.left < x + half && r.right > x - half && r.top < y && r.bottom > y - me.whale.high * s.css);
        });
    }

    /* ---------- the others ----------
       They come and go as others.js says. The first time that somebody can see you, a line tells you so. */

    let hides = false;                   /* you don't want to be seen */
    const STILL = { x: 0, y: 0 };        /* nobody walks while typing */
    const chat = Chat.start({ bar: document.querySelector('.Bar'), town: $('town'), keep: keep, send: function (text) { return others.talk(text); }, busy: function () { return !scene.me || !$('gate').hidden || !!document.querySelector('.Bar .Menu:not([hidden])'); }, report: report,
        hush: function (name) { scene.whales.forEach(function (w) { if (w !== me && w.tag && w.tag.name === name) w.says = null; }); } });
    World.chat = chat;
    const others = Others.start({
        me: function () { return scene.me; }, map: function () { return World.town; },
        add: function (w) { scene.whales.push(w); }, remove: function (w) { const i = scene.whales.indexOf(w); if (i >= 0) scene.whales.splice(i, 1); },
        make: Art.fromRoom, guest: Art.guest,
        snow: { may: function () { white = Array.from(arguments); if (snow) snow.may.apply(null, white); }, threw: function (w, x, y) { if (snow) snow.threw(w, x, y); }, struck: function (w, word, x, y, by) { if (snow) snow.struck(w, word, x, y, by); } },
        chat: { may: chat.may, no: chat.no, sealed: sealed, lost: chat.lost, missed: chat.missed, said: function (w, m) { if (chat.said(m) && w) w.says = { text: m.text, until: performance.now() + SAYS }; } },
        /* not from a tab nobody looks at: it gets a new pass when you come back */
        pass: function () { if (document.hidden || Math.abs(Date.now() - fetched) < 15000) return; fetched = Date.now(); World.gate.beat(); },
        shown: function () { if (!hides && !keep.get('seen')) $('seen').hidden = false; }
    });
    World.others = others;
    let snow = null, white = null;       /* snow.js, once it is there; and what the room said about it before that */
    let fetched = 0;                     /* when we last asked for a new pass because of the line */
    setInterval(others.pulse, 5000);     /* a hidden page paints no pictures, but its line has to live on */
    /* A report: the room gives us the message sealed, and we take it to the login server. So nobody can make one up, and the page isn't believed. */
    const waiting = new Map();           /* number of the message -> what to do when it comes */
    function report(number) {
        const why = function (w) { return Object.assign(new Error(w), { why: w }); };
        return new Promise(function (ok, no) {
            if (!others.report(number)) { no(why('line')); return; }
            const timer = setTimeout(function () { waiting.delete(number); no(why('line')); }, 8000);
            waiting.set(number, function (text) { clearTimeout(timer); waiting.delete(number); if (text) ok(text); else no(why('too_late')); });
        }).then(function (text) { return World.gate.report(text); });
    }
    function sealed(number, text) { if (waiting.has(number)) waiting.get(number)(text); }
    $('seen-ok').addEventListener('click', function () { keep.set('seen', 'yes'); $('seen').hidden = true; });
    document.addEventListener('visibilitychange', function () { if (document.hidden) others.rest(); else others.wake(); });
    ['focus', 'pageshow', 'online'].forEach(function (what) { window.addEventListener(what, function () { if (what === 'online') fetched = 0; if (!document.hidden) others.wake(); }); });
    /* town: the way to them from the gate, or null. On your own computer it is that computer, by whatever address you came. */
    function way(town, unseen) {
        hides = unseen;
        if (hides) $('seen').hidden = true;
        others.town(town && LOCAL ? { url: location.origin, pass: town.pass } : town);
    }

    /* ---------- in and out ----------
       At the entrance the camera strolls over the square. When you come in it glides to your whale. */

    const names = Tags.start($('tags'));
    let glide = null;                    /* the way to your whale: { x, y: from where, ms } */
    let room = { top: 0, bottom: window.innerHeight };      /* CSS pixels: between these rows neither the title nor a card lies over the town */
    let lifted = 0;                      /* CSS pixels: how far your whale has moved up for the card */
    let fresh = true;                    /* the page has just opened: the camera is at its place at once */

    function look(past) {
        const css = scene.zoom / (window.devicePixelRatio || 1), feet = World.view.low() * window.innerHeight;
        if (scene.me) {
            /* a card lies over the lower part of the town: the whale moves up until it stands above it, but its name stays on the screen */
            const covered = window.innerHeight - chat.top(), up = Math.max(0, Math.min(feet - me.whale.high * css - NAME - 14, feet + 12 - Math.min(room.bottom, window.innerHeight - covered)));
            lifted = scene.calm || Math.abs(up - lifted) < 1 ? up : lifted + (up - lifted) * Math.min(1, past / 110);
            const to = { x: me.x, y: me.y + lifted / css };
            if (glide) glide.ms += past;
            const k = !glide || scene.calm ? 1 : Math.min(1, glide.ms / GLIDE), soft = k * k * (3 - 2 * k);
            scene.eye = k < 1 ? { x: glide.x + (to.x - glide.x) * soft, y: glide.y + (to.y - glide.y) * soft } : lifted ? to : null;
            if (k === 1) glide = null;
            /* at the lower edge of the town the camera goes no further. Behind the sheet of the chat the picture itself can. */
            scene.raise = covered ? Math.max(0, Math.min(covered, lifted, (to.y - World.town.h) * css + window.innerHeight - feet)) : 0;
        } else if (!World.gate.home()) {
            World.round += past;
            const to = Draw.stroll(scene.calm ? 0 : World.round / ROUND % 1, Town.face, room, css, feet), k = fresh || scene.calm ? 1 : Math.min(1, past / 900);
            scene.eye = { x: scene.eye.x + (to.x - scene.eye.x) * k, y: scene.eye.y + (to.y - scene.eye.y) * k };
        }
        fresh = false;
    }

    /* number: your whale, already fetched; null: the guest, only for tests. you: from the gate, { name, hidden, badge, ... } */
    async function arrive(number, you) {
        me.whale = number === null ? Art.guest() : await Art.load(number);
        World.number = number;
        label(you);
        if (number !== null) Art.keep(number).catch(function () { /* then it is fetched again next time */ });
        if (scene.me) return;
        if (others.open() && me.x === Town.start.x && me.y === Town.start.y) nextTo();
        Object.assign(me, Party.aside(World.town, me.x, me.y), { move: 'idle' });
        glide = { x: scene.eye.x, y: scene.eye.y, ms: 0 };
        scene.me = me;
        scene.whales.unshift(me);
        $('hint').hidden = false;
        document.body.classList.add('is-inside');
        if (sound) sound.town(true);
        if (document.activeElement) document.activeElement.blur();      /* so the arrow keys walk */
    }
    /* everybody arrives at the fountain: not all on the same spot */
    function nextTo() {
        for (let n = 0; n < 20; n++) {
            const x = Math.round(Town.start.x + (Math.random() - 0.5) * 240), y = Math.round(Town.start.y + (Math.random() - 0.5) * 44);
            if (Town.free(x, y) && Town.free((x + Town.start.x) / 2, (y + Town.start.y) / 2)) { me.x = x; me.y = y; me.up = Town.up(x, y); return; }
        }
    }
    function leave() {
        if (!scene.me) return;
        scene.eye = { x: me.x, y: me.y };
        World.round = 0;
        others.leave();
        chat.leave();
        white = null;
        if (snow) snow.leave();
        me.says = null;
        $('seen').hidden = true;
        scene.me = glide = null;
        scene.raise = 0;
        scene.whales.splice(scene.whales.indexOf(me), 1);
        document.body.classList.remove('is-inside');
        if (sound) sound.town(false);
    }
    /* The tag says what the others would see, only a name and never the number of the whale. The button says your own name. draft: the name while you type it */
    function label(you, draft) {
        const name = you && you.name || 'Test whale';           /* without a name nobody gets in here but the tests */
        me.tag = World.number === null ? null : { name: draft || (you && you.hidden ? 'Whale' : name), badge: !!(you && you.badge) };
        $('who-name').textContent = name;
    }
    Object.assign(World, { arrive: arrive, leave: leave, label: label });

    /* ---------- the doors ----------
       In front of one its sign shows: a link to the game behind it. Click it, tap it or press Enter. */

    let shown = null, raised = 0;        /* raised: 0 when the sign hangs below the letters of the house, 1 above them */
    function atDoor(past) {
        const door = scene.me ? Town.doorAt(me.x, me.y) : null, sign = $('door'), before = shown;
        if (door !== shown) {
            shown = door;
            sign.hidden = !door;
            chat.door(!!door);
            if (door) { $('enter').textContent = 'Enter ' + door.name; $('enter').href = '../' + door.page; if (sound) sound.knock(); }
            else if (scene.me) keep.forget('door');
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

    /* the mouse over a door in the picture: the pointer gets gold. Looked at in every picture, because the town also moves below a mouse that rests. */
    let mouse = null, over = false;
    $('town').addEventListener('pointermove', function (e) { mouse = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null; });
    $('town').addEventListener('pointerleave', function () { mouse = null; });
    function atMouse() {
        const size = World.view.size, cam = World.view.cam;
        const on = !!mouse && !!scene.me && !!Town.doorOn(cam.x + (mouse.x - size.left) / size.css, cam.y + (mouse.y - size.top) / size.css);
        if (on !== over) { over = on; cursor.gold(on); }
    }

    /* The game behind a door takes a moment to load, and until then the town goes on. Who walks on in the meantime has still gone through that door. */
    const LOADS = 60000;                 /* ms: a game that is not here by then doesn't come any more */
    let through = null;
    $('enter').addEventListener('click', function (e) {
        keep.set('door', shown.name);
        if (sound) sound.enter(shown.name);
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;                /* with these it opens next to the town */
        through = { door: shown, at: performance.now() };
        wayBack(true);
    });
    /* The games show a button that leads back here, only to those who come through a door: way-back.js. This tab remembers it until you are back. */
    function wayBack(yes) { try { if (yes) sessionStorage.setItem('ssow-world:way-back', '1'); else sessionStorage.removeItem('ssow-world:way-back'); } catch (e) { /* then there is no button */ } }
    wayBack(false);                      /* right now, not only once everything has loaded; and when the browser brings back this page as it was */
    window.addEventListener('pageshow', function () { wayBack(false); });
    window.addEventListener('pagehide', function () {
        if (through && scene.me && performance.now() - through.at < LOADS) {
            keep.set('door', through.door.name);
            Object.assign(me, { x: through.door.back.x, y: through.door.back.y, up: Town.up(through.door.back.x, through.door.back.y) });
        }
        through = null;
    });
    window.addEventListener('keydown', function (e) {
        /* on a button or in a field Enter has its own work to do */
        if (e.key !== 'Enter' || e.repeat || !scene.me || e.ctrlKey || e.metaKey || e.altKey || Zoom.typing(e) || (e.target.closest && e.target.closest('button, a'))) return;
        if (shown) { e.preventDefault(); $('enter').click(); }      /* away from the doors it is for the chat, see chat.js */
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
    let sharp = 0;                       /* the devicePixelRatio when the window was measured */
    function measure() { sharp = window.devicePixelRatio; zoom.set(World.view.resize()); viewed(); if (told) tell(); }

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
        if (now) tell();
    }
    /* The number or the wish in pixel letters, see letters.js. Only as big as there is room above the head of your whale, and a new
       element for every number, so that each one jumps in. */
    function tell() {
        const count = !$('count').hidden, e = $(count ? 'count' : 'wish'), size = World.view.size, room = Math.round(size.top + (me.y - HEAD - World.view.cam.y) * size.css - NAME);
        e.style.setProperty('--room', room + 'px');
        const css = getComputedStyle(e), top = parseFloat(css.top), middle = window.innerWidth / 2;
        if (count) {
            const span = document.createElement('span'), high = parseFloat(css.fontSize);
            window.WorldLetters.write(span, String(told), { w: window.innerWidth, h: high, town: size.css, one: true });
            e.replaceChildren(span);
            return;
        }
        /* on a phone on its side it stands between the buttons at the top, with some room, because it is a bit bigger for a moment when it jumps in */
        const beside = Array.from(document.querySelectorAll('.Bar button')).map(function (b) { return b.getBoundingClientRect(); }).filter(function (r) { return r.width && r.bottom > top; });
        const w = beside.reduce(function (w, r) { return Math.min(w, 1.88 * (r.left > middle ? r.left - middle : middle - r.right) - 10); }, Math.min(window.innerWidth * 0.94, 960));
        window.WorldLetters.write(e, told, { w: w, h: Math.max(44, room + NAME - top), town: size.css });
    }

    /* ---------- how close you look ---------- */

    function viewed() {
        keep.set('zoom', zoom.wish());
        /* what the next tap does: close, normal, far, and close again */
        const out = zoom.can(-1), b = $('zoom');
        if (!b) return;                  /* an old page */
        b.title = out ? 'Zoom out' : 'Zoom in';
        b.setAttribute('aria-label', b.title);
        b.classList.toggle('is-far', !out);
    }

    /* ---------- phone or computer ---------- */

    const touch = function () { document.body.classList.add('has-touch'); };
    if (window.matchMedia('(pointer: coarse)').matches) touch();
    window.addEventListener('touchstart', touch, { once: true, passive: true });

    /* ---------- start ---------- */

    const picture = function (name) { return new Promise(function (ok, no) { const p = new Image(); p.onload = function () { ok(p); }; p.onerror = no; p.src = 'art/' + name + '.png'; }); };
    World.ready = Promise.all(window.TownArt.sheets.map(picture).concat(Party.near(World.time()) ? fetchParty() : [])).then(function (all) {
        plain = all.slice(0, window.TownArt.sheets.length);
        celebrate(World.time());
        if (!World.view) show(Town, window.TownArt, plain);
        window.addEventListener('resize', measure);
        input = window.WorldInput.listen({ stick: $('stick') });
        Zoom.listen({ zoom: zoom, town: $('town'), button: $('zoom'), further: $('further'), closer: $('closer'), scrolls: '.Pick, .Menu, .Gate, .Chat-list', changed: viewed });
        last = performance.now() - 16;
        requestAnimationFrame(moment);
        later();
    });

    /* Items and snowballs come when the town is there, or not at all. */
    function later() {
        const free = function () { return !!scene.me && $('gate').hidden; };
        bring('items', function () {
            World.items = window.WorldItems.start({ free: free, say: function (text) { if (snow) snow.tell(text); } });
            bring('snow', function () {
                snow = World.snowballs = window.WorldSnow.start({ scene: scene, view: function () { return World.view; }, map: function () { return Town; }, items: World.items, others: others, keep: keep, muted: chat.mutes,
                    can: function () { return free() && !chat.typing(); }, touch: function () { return document.body.classList.contains('has-touch'); },
                    /* they are as loud as the other sounds in the settings, and quiet while all is muted */
                    hear: function (name, x, y, loud) { const data = window.WorldSnow.sounds[name]; if (sound && sound.at && scene.me && data) sound.at('snow-' + name, data, x, y, loud, scene.me); } });
                if (white) snow.may.apply(null, white);
            });
        });
    }
    function bring(name, then) {
        const style = document.createElement('link'), code = document.createElement('script');
        Object.assign(style, { rel: 'stylesheet', href: name + '.css', onload: function () { document.body.append(code); } });
        Object.assign(code, { src: name + '.js', onload: then });
        document.head.append(style);
    }

    /* ---------- the entrance ---------- */

    World.gate = window.WorldGate.start({
        url: LOCAL ? '/gate' : CLOUD, discord: ['https://discord.com/oauth2/authorize'].concat(LOCAL ? location.origin + '/discord' : []),      /* on your own computer also a pretend one */
        opensea: LOCAL ? '/opensea' : 'https://opensea.io/settings/profile',
        keep: keep, last: Art.last, picture: Art.picture, fetch: Art.load, forget: function () { Art.forget(); window.OgArt.forget(); keep.forget('door'); },
        inside: function () { return !!scene.me; }, arrive: arrive, leave: leave, label: label, room: function (r) { room = r; }, town: way, more: function () { return snow && snow.setting(); }
    });

    if (LOCAL) {
        window.World = World;
        const panel = document.createElement('script');
        panel.src = 'try.js';
        document.body.append(panel);
    }
})();
