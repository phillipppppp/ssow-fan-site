/* ============================================================
   Whale World — the listening page, only for the owner.

       tools/listen-to-whale-world.cmd      opens it: /world/listen

   The real town with its sound, and a list of everything there is to
   hear. The buttons turn the clock, walk your whale to a place, or play
   one sound alone. The game itself has no sound until the owner has said
   yes. It never goes online: tools/world-phone.js serves it on this
   computer and in your own Wi-Fi.
   ============================================================ */

(function () {
    'use strict';

    const World = window.World, Party = window.WorldParty, HOUR = 3600000, MIDNIGHT = new Date(Party.YEAR, 0, 1).getTime();
    const make = function (tag, set, inside) { const e = Object.assign(document.createElement(tag), set || {}); (inside || []).forEach(function (one) { e.append(one); }); return e; };

    /* ---------- the clock, and where you stand ---------- */

    function turnTo(date) { const from = date.getTime(), at = performance.now(); World.time = function () { return new Date(from + performance.now() - at); }; }
    const newYear = function (ms) { turnTo(new Date(MIDNIGHT + ms)); }, hour = function (h) { const d = new Date(2026, 11, 28); d.setHours(h, 0, 0, 0); turnTo(d); };
    function stand(x, y) { Object.assign(World.me, { x: x, y: y, move: 'idle', ms: 0 }); }
    const band = function (does) { const all = World.sound.inside(); if (all.band) does(all.band); };
    const music = function (h, night) { return function () { hour(h); band(function (b) { b.blend(night); b.skip(); }); }; };

    const FRONT = [640, 1030], PLACES = { fountain: [930, 1050], water: [500, 1146], birds: [745, 1075], stones: [1180, 990], snow: [330, 700] };
    const go = function (name, snow) { return function () { hour(12); if (snow !== undefined) World.snow = snow; stand(PLACES[name][0], PLACES[name][1]); }; };
    const one = function (name, v) { return function () { World.sound.play(name, { v: v }); }; };

    /* [title, a line below it, [[button, what it does, what you hear], ...]] */
    const LIST = [
        ['New Year', 'The clock of the page jumps to that moment.', [
            ['30 seconds to midnight', function () { stand.apply(null, FRONT); newYear(-30000); }, 'The people, a tick for each of the last ten seconds, midnight, fireworks, and then the song. Takes two minutes.', true],
            ['The evening', function () { stand.apply(null, FRONT); newYear(-2 * HOUR); }, 'People talk softly on the square, with the night music.'],
            ['The fireworks', function () { stand.apply(null, FRONT); newYear(110000); }, 'Every whistle, boom and crackle belongs to a rocket you see.'],
            ['Auld Lang Syne', function () { stand.apply(null, FRONT); newYear(window.WorldSound.SONG - 1200); }, 'The song in full, a bit over a minute.']
        ]],
        ['Music', 'About four minutes, then a short rest with only the water. The next time the instruments change.', [
            ['Day', music(12, 0), 'Guitar, flute and a small accordion.'], ['Night', music(22, 1), 'A music box over long, soft notes.'],
            ['From day to night', function () { hour(12); band(function (b) { b.blend(0); b.skip(); }); setTimeout(function () { hour(22); }, 12000); }, 'Twelve seconds of day, then it blends for 40 seconds. In the game that takes the whole evening.'],
            ['The same with other instruments', function () { band(function (b) { b.skip(); }); }, 'Starts the music again, as it sounds the next time.']
        ]],
        ['Places', 'Your whale stands there. Walk away and it gets quieter.', [
            ['Fountain', go('fountain'), 'The fountain.'], ['Water', go('water'), 'Small waves at the wall of the quay.'], ['Birds', go('birds'), 'Doves, a gull and small birds in the trees. Walk into the doves and they fly off.'],
            ['Walk on stone', go('stones', false), 'Walk with the arrow keys, or the joystick on a phone.'], ['Walk in snow', go('snow', true), 'Walk with the arrow keys, or the joystick on a phone.']
        ]],
        ['One sound alone', '', [
            ['Tick', one('tick', 0.6)], ['Last three ticks', one('tock', 0.6)], ['Bell', one('bell', 0.45)], ['Cheering', one('cheer', 0.5)], ['Ship’s horn', one('horn1', 0.25)], ['Whistle', one('whistle1', 0.2)], ['Boom', one('boom1', 0.7)], ['Big boom', one('big', 0.8)], ['Small boom', one('pop1', 0.6)], ['Crackle', one('crackle1', 0.6)], ['Golden rain', one('rain', 0.6)],
            ['Door: Cigar Lounge', one('doorLounge', 0.55)], ['Door: Whale Arcade', one('doorArcade', 0.55)], ['Door: Pool Hall', one('doorHall', 0.55)], ['Door handle', one('handle', 0.5)],
            ['Step on stone', one('stone1', 0.6)], ['Step in snow', one('snow1', 0.5)], ['Dove', one('coo1', 0.35)], ['Gull', one('gull1', 0.3)], ['Small bird', one('chirp1', 0.25)], ['Wings', one('wings', 0.6)]
        ]]
    ];

    /* ---------- the card ---------- */

    const STYLE = '.Test { display: none; }'
        + '.Listen { position: fixed; z-index: 3; right: calc(10px + env(safe-area-inset-right)); top: calc(66px + env(safe-area-inset-top)); bottom: 84px; width: min(350px, calc(100vw - 20px)); overflow-y: auto; touch-action: pan-y; padding: 1rem; background: var(--paper); border: var(--line-thin) solid var(--ink); border-radius: var(--radius-sm); box-shadow: var(--pop); }'
        + '.Listen h1 { font: 400 1.5rem/1.1 var(--font-display); } .Listen h2 { margin: 1.1rem 0 0.2rem; font-size: 1.1rem; font-weight: 900; } .Listen p { font-weight: 700; color: var(--text-2); }'
        + '.Listen-row { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 0.5rem; } .Listen button { min-height: 44px; padding: 0 0.8rem; font-weight: 900; background: var(--paper-2); border: var(--line-thin) solid var(--ink); border-radius: var(--radius-sm); touch-action: manipulation; }'
        + '.Listen button:hover, .Listen button.is-main { color: var(--c-ink); background: var(--gold); } #listen-now { min-height: 2.4em; margin-top: 0.6rem; color: var(--text); }'
        + '.Listen-open { position: fixed; z-index: 3; left: 50%; bottom: calc(22px + env(safe-area-inset-bottom)); transform: translateX(-50%); min-height: 44px; padding: 0 1rem; font-weight: 900; color: var(--c-ink); background: var(--gold); border: var(--line-thin) solid var(--ink); border-radius: var(--radius-sm); box-shadow: 3px 3px 0 var(--shadow-ink); }'
        + '.Hint { display: none; } @media (max-width: 720px) { .Listen-open { left: auto; right: 14px; bottom: calc(86px + env(safe-area-inset-bottom)); transform: none; } .Listen { bottom: calc(146px + env(safe-area-inset-bottom)); top: auto; left: 10px; width: auto; max-height: 56vh; } }';

    const now = make('p', { id: 'listen-now', textContent: 'Nothing plays before your first tap. Then it begins softly.' });
    now.setAttribute('role', 'status');
    const card = make('section', { className: 'Listen', id: 'listen' }, [make('h1', { textContent: 'Listen to Whale World' }), now]);
    card.setAttribute('aria-label', 'Everything there is to hear');
    LIST.forEach(function (part) {
        card.append(make('h2', { textContent: part[0] }));
        if (part[1]) card.append(make('p', { textContent: part[1] }));
        card.append(make('div', { className: 'Listen-row' }, part[2].map(function (b) {
            const button = make('button', { type: 'button', textContent: b[0], className: b[3] ? 'is-main' : '' });
            button.addEventListener('click', function () {
                /* the very first tap also starts the sound, and that takes a moment */
                if (World.sound.volumes().mute) { now.textContent = 'The sound is off. Turn it on with the loudspeaker at the top.'; return; }
                const all = World.sound.inside(), ready = all.ctx && all.ctx.state === 'running' ? 0 : 900;
                World.sound.prepare();
                setTimeout(b[1], ready);
                now.textContent = b[0] + (b[2] ? ': ' + b[2] : '');
                if (part[0] === 'New Year' || window.innerWidth < 720 && part[0] !== 'One sound alone') open(false);      /* or it lies over what you want to see */
            });
            return button;
        })));
    });
    const chip = make('button', { type: 'button', className: 'Listen-open', id: 'listen-open' });
    function open(yes) { card.hidden = !yes; chip.textContent = yes ? 'Hide the list' : 'Show the list'; chip.setAttribute('aria-expanded', yes); }
    chip.addEventListener('click', function () { open(card.hidden); });

    document.title = 'Listen to Whale World';
    document.head.append(make('style', { textContent: STYLE }));
    document.body.append(card, chip);
    open(true);
    hour(12);
    (function wait() { if (World.visit) World.ready.then(function () { return World.visit(null); }); else setTimeout(wait, 30); })();
})();
