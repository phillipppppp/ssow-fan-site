/* ============================================================
   Cigar Lounge — Practice mode.

   You against up to five bot whales, all in the browser: the
   engine (poker-engine.js) deals and keeps the rules, the bots
   (poker-bots.js) decide, and poker-table.js draws. Nothing is
   sent anywhere — it's practice.

   The screen is always drawn from PokerEngine.view(table, you),
   so the page can't show a bot's cards before the showdown even
   by accident.

   Advanced settings (poker-settings.js, checked by
   poker-structure.js) are optional. Without them the table plays
   exactly as before; with them it follows the host's structure,
   counted in hands: blinds and antes per level, rebuys, the
   add-on and an action timer. You can pause any game.
   ============================================================ */

(function () {
    'use strict';

    const E = window.PokerEngine;
    const B = window.PokerBots;
    const PS = window.PokerStructure;
    const $ = function (id) { return document.getElementById(id); };
    const fmt = window.PokerTable.fmt;
    const YOU = 0;

    /* The bot whales: their art lives in images/whales/<id>.webp,
       their traits decide how they play. */
    const ROSTER = [
        { id: 1,    bg: '#83c7b3', Eyes: 'Shy',           Mouth: 'Unshaved Cigar',     Skin: 'Red' },
        { id: 127,  bg: '#add4db', Eyes: 'Glasses',       Mouth: 'Unamused',           Skin: 'Gold' },
        { id: 777,  bg: '#496342', Eyes: 'Skeptical',     Mouth: 'Unamused',           Skin: 'Light Gray' },
        { id: 1784, bg: '#bec4c3', Eyes: 'Laser',         Mouth: 'Grin',               Skin: 'Dark Gray' },
        { id: 2469, bg: '#ab9abf', Eyes: 'Battle Scar',   Mouth: 'Grin',               Skin: 'Pink' },
        { id: 2500, bg: '#c1dbb6', Eyes: 'Circle Shades', Mouth: 'Tongue Out',         Skin: 'Light Blue' },
        { id: 2880, bg: '#e0887a', Eyes: 'Shy',           Mouth: 'Unshaved Toothpick', Skin: 'Pink' },
        { id: 4921, bg: '#ba976a', Eyes: 'Shy',           Mouth: 'Rainbow Grill',      Skin: 'Black' },
        { id: 6465, bg: '#a1c0d6', Eyes: 'Sleepy',        Mouth: 'Grin',               Skin: 'Dark Gray' },
        { id: 9695, bg: '#e28537', Eyes: 'Stoned',        Mouth: 'Unamused',           Skin: 'Gold' }
    ];

    /* where bots sit for 1..5 of them, so the table looks balanced */
    const LAYOUT = { 1: [3], 2: [2, 4], 3: [2, 3, 4], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5] };
    const SPEED = { turbo: 5, regular: 8, slow: 12 };
    const STORE = 'ssow-lounge-settings';
    const ADV_STORE = 'ssow-lounge-adv-practice';
    const BOT_REBUY = 0.7;      /* how often a busted bot buys back in (when it may) */
    /* poker.html?fast plays everything at 20x — for testing a whole game */
    const PACE = /[?&]fast(&|$)/.test(window.location.search) ? 0.05 : 1;

    const els = {
        setup: $('setup'), lounge: $('lounge'),
        startChips: $('startChips'), botCount: $('botCount'), deal: $('deal'),
        setupError: $('setupError'),
        over: $('over'), overTitle: $('overTitle'), overText: $('overText'),
        again: $('again'), change: $('change'),
        clock: $('tclock'), offer: $('offer')
    };

    const T = window.PokerTable.get({
        table: $('table'), board: $('board'), pot: $('pot'), say: $('say'),
        status: $('status'), actions: $('actions'),
        fold: $('fold'), call: $('call'), raise: $('raise'),
        raiseBox: $('raiseBox'), raiseRange: $('raiseRange'),
        blinds: $('blindsInfo'), log: $('log')
    });

    let table = null;
    let who = [];            /* per seat: { name, img, bg, persona, style } */
    let settings = null;
    let timer = null;
    let pending = null;      /* what the timer will run: { fn, due, left } (kept across a pause) */
    let rand = Math.random;
    let active = false;      /* practice owns the table right now */
    let S = null;            /* the advanced structure, or null for the simple game */
    let rebuys = [];         /* per seat */
    let addonTaken = [];     /* per seat */
    let addonDue = [];       /* per seat: chips arriving after the hand being played */
    let addonOffered = -1;   /* the level the bots were offered the add-on at */
    let paused = false;
    let deciding = false;    /* waiting for your rebuy answer */
    let turn = null;         /* your action timer: { endsAt, total, bank, left } */
    let bank = 0;            /* your time bank, ms */

    const clockView = window.LoungeSettings ? window.LoungeSettings.clock(els.clock) : null;
    const offerView = window.LoungeSettings ? window.LoungeSettings.offer(els.offer) : null;

    /* ---------------------------------------------------------
       Settings
       --------------------------------------------------------- */

    function speedNow() { return (document.querySelector('input[name="speed"]:checked') || {}).value || 'regular'; }

    function readSettings() {
        const speed = speedNow();
        let chips = Math.round(Number(els.startChips.value) / 10) * 10;
        if (!Number.isFinite(chips)) chips = 1500;
        chips = Math.min(100000, Math.max(200, chips));
        els.startChips.value = chips;
        return { chips: chips, bots: Number(els.botCount.value) || 5, speed: speed };
    }

    function loadSettings() {
        try {
            const s = JSON.parse(window.localStorage.getItem(STORE));
            if (!s) return;
            if (s.chips) els.startChips.value = s.chips;
            if (s.bots) els.botCount.value = String(s.bots);
            const r = document.querySelector('input[name="speed"][value="' + s.speed + '"]');
            if (r) r.checked = true;
        } catch (e) { /* defaults are fine */ }
    }

    function saveSettings(s) {
        try { window.localStorage.setItem(STORE, JSON.stringify(s)); } catch (e) { /* fine */ }
    }

    /* a fresh, unguessable seed per game, so no two tables run the same */
    function newRand() {
        let seed = Math.floor(Math.random() * 4294967296);
        try {
            const a = new Uint32Array(1);
            window.crypto.getRandomValues(a);
            seed = a[0];
        } catch (e) { /* Math.random seed is fine for practice */ }
        return E.rng32(seed);
    }

    loadSettings();
    const adv = window.LoungeSettings ? window.LoungeSettings.mount({
        root: $('practiceAdv'),
        mode: 'practice',
        store: ADV_STORE,
        simple: function () { return { chips: Number(els.startChips.value) || 1500, speed: speedNow() }; },
        simpleEls: [els.startChips].concat(Array.prototype.slice.call(document.querySelectorAll('input[name="speed"]'))),
        players: function () { return (Number(els.botCount.value) || 5) + 1; }
    }) : null;
    [els.startChips, els.botCount].concat(Array.prototype.slice.call(document.querySelectorAll('input[name="speed"]'))).forEach(function (n) {
        n.addEventListener('change', function () { if (adv) adv.refresh(); });
    });

    /* ---------------------------------------------------------
       The timer (pausable)
       --------------------------------------------------------- */

    function later(fn, ms) {
        clearTimeout(timer);
        pending = { fn: fn, due: Date.now() + ms, left: ms };
        if (paused) return;
        timer = setTimeout(run, ms);
    }
    function run() {
        const p = pending;
        pending = null;
        if (p && active && !paused) p.fn();
    }

    function setPaused(on) {
        if (!active || paused === on) return;
        paused = on;
        if (on) {
            clearTimeout(timer);
            if (pending) pending.left = Math.max(0, pending.due - Date.now());
            if (turn) turn.left = Math.max(0, turn.endsAt - Date.now());
            T.hideControls();
            T.status('Paused — press Resume to carry on');
            T.say('Paused');
        } else {
            T.say('');
            if (turn) turn.endsAt = Date.now() + turn.left;
            if (pending) { pending.due = Date.now() + pending.left; timer = setTimeout(run, pending.left); }
            draw();
        }
        showClock();
    }

    /* ---------------------------------------------------------
       A game
       --------------------------------------------------------- */

    function startGame() {
        settings = readSettings();
        const v = adv ? adv.value() : { on: false };
        if (v.on && v.errors.length) {
            els.setupError.textContent = v.errors[0].charAt(0).toUpperCase() + v.errors[0].slice(1) + '.';
            if (adv) adv.open();
            return;
        }
        els.setupError.textContent = '';
        saveSettings(settings);
        S = v.on ? PS.build(v.adv, settings.bots + 1, 'practice') : null;
        rand = newRand();
        active = true;
        paused = false;
        deciding = false;
        turn = null;
        rebuys = [0, 0, 0, 0, 0, 0];
        addonTaken = [false, false, false, false, false, false];
        addonDue = [0, 0, 0, 0, 0, 0];
        addonOffered = -1;
        bank = S ? S.bankMs : 0;
        const chips = S ? S.chips : settings.chips;

        const bots = ROSTER.slice();
        for (let i = bots.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = bots[i]; bots[i] = bots[j]; bots[j] = tmp;
        }

        who = [null, null, null, null, null, null];
        const players = [null, null, null, null, null, null];
        /* you sit as the whale (or pfp) picked in "You at the table" */
        const me = window.LoungeAvatar ? window.LoungeAvatar.current() : { kind: 'alt', v: 0, image: 'images/pfp/whale-0.svg' };
        who[YOU] = {
            name: 'You',
            img: me.image || 'images/pfp/whale-0.svg',
            bg: me.kind === 'alt' && window.LoungeAvatar ? window.LoungeAvatar.pfpColor(me.v) : '#fffaf1'
        };
        players[YOU] = { id: 'you', name: 'You', stack: chips };
        LAYOUT[settings.bots].forEach(function (s, i) {
            const r = bots[i];
            const traits = ['Eyes', 'Mouth', 'Skin'].map(function (k) { return { trait_type: k, value: r[k] }; });
            const persona = B.personaFor(traits);
            who[s] = { name: 'Whale #' + r.id, img: 'images/whales/' + r.id + '.webp', bg: r.bg, persona: persona, style: persona.style };
            players[s] = { id: 'bot' + r.id, name: who[s].name, stack: chips };
        });

        table = E.createTable(players);
        if (S && S.rebuy) table.hold = true;      /* busted players wait for their rebuy answer */
        T.setPlayers(who, YOU);
        T.onAct(function (action) { apply(YOU, action); });
        T.clearLog();
        T.say('');
        els.over.hidden = true;
        els.setup.hidden = true;
        els.lounge.hidden = false;
        if (offerView) offerView.show(null);
        document.dispatchEvent(new CustomEvent('lounge:mode', { detail: 'practice' }));
        els.clock.hidden = !clockView;
        els.lounge.scrollIntoView({ block: 'start', behavior: 'smooth' });
        clearTimeout(timer);
        later(nextHand, 500 * PACE);
    }

    function handsPerLevel() { return SPEED[settings.speed] || 8; }

    function blindsText() {
        const lv = table.hand ? table.hand.blinds : E.blinds(table);
        if (S) {
            const c = PS.atHand(S, table.handNo);
            T.blinds('Blinds ' + fmt(lv[0]) + '/' + fmt(lv[1]) + (lv[2] ? ' · ante ' + fmt(lv[2]) : '') + ' · hand ' + table.handNo +
                (c.handsLeft === Infinity ? ' · last level' : ' · blinds go up in ' + c.handsLeft + (c.handsLeft === 1 ? ' hand' : ' hands')));
            return;
        }
        const per = handsPerLevel();
        const left = per - (table.handNo % per || per) + 1;
        T.blinds('Blinds ' + fmt(lv[0]) + '/' + fmt(lv[1]) + ' · hand ' + table.handNo +
            ' · blinds go up in ' + left + (left === 1 ? ' hand' : ' hands'));
    }

    /* the clock over the table, counted in hands */
    function showClock() {
        if (!clockView || !table) return;
        const St = S || PS.simple(settings.chips, settings.speed, 'practice');
        /* the level of the hand on the table (or the next one, between hands) */
        const played = table.hand && !table.hand.result ? table.handNo - 1 : table.handNo;
        const c = PS.atHand(St, Math.max(0, played));
        clockView.update({
            index: c.index, level: c.level, next: c.next, inBreak: false,
            left: c.handsLeft, unit: 'hands', breakIn: -1,
            paused: paused, canPause: active && !table.finished && els.over.hidden,
            onPause: function () { setPaused(!paused); }
        });
    }

    function draw(newHand) {
        const v = E.view(table, YOU);
        const opts = { newHand: newHand };
        if (turn && !paused) opts.timer = { seat: YOU, endsAt: turn.endsAt, total: turn.total };
        opts.notes = table.seats.map(function (p, s) { return p && !p.out && p.stack === 0 && table.busts && table.busts.indexOf(s) >= 0 ? 'rebuy?' : ''; });
        T.render(v, opts);
        blindsText();
        showClock();
        showOffer();
        if (paused) { T.hideControls(); return; }
        if (!T.controls(v) && v.hand && !v.hand.result && who[v.hand.toAct]) {
            T.status(who[v.hand.toAct].name + ' is thinking…');
        } else if (turn && turn.bank) {
            T.status('Your turn — on your time bank (' + Math.max(0, Math.ceil((turn.endsAt - Date.now()) / 1000)) + ' s)');
        }
    }

    function nextHand() {
        if (!active || paused) return;
        if (S && !between()) return;               /* your rebuy answer first */
        if (table.finished || table.seats[YOU].out) { gameOver(); return; }
        if (S) {
            const c = PS.atHand(S, table.handNo);
            table.levelIndex = c.index;
            table.level = S.levels[c.index];
            table.anteType = S.anteType;
            botAddons(c.index);
        } else {
            table.levelIndex = Math.floor(table.handNo / handsPerLevel());
        }
        E.startHand(table, rand);
        if (table.finished) { gameOver(); return; }
        const hb = table.hand.blinds;
        T.log('Hand ' + table.hand.no + ' · blinds ' + fmt(hb[0]) + '/' + fmt(hb[1]) + (hb[2] ? ' · ante ' + fmt(hb[2]) : ''), 'is-hand');
        if (S) table.hand.log.forEach(T.entry);          /* the antes (the blinds aren't logged) */
        draw(true);
        step();
    }

    /* bots think, you click */
    function step() {
        clearTimeout(timer);
        pending = null;
        if (!active) return;
        const h = table.hand;
        if (h.result) { stopTurn(); showResult(); return; }
        draw();
        const s = h.toAct;
        if (s === YOU) { startTurn(); return; }
        stopTurn();
        const think = (650 + Math.random() * 750) * PACE;
        later(function () {
            apply(s, B.decide(E.view(table, s), s, who[s].persona, Math.random));
        }, think);
    }

    function apply(s, action, auto) {
        if (!active || paused || !table.hand || table.hand.result || table.hand.toAct !== s) return;
        const before = table.hand.log.length;
        if (s === YOU && turn && turn.bank) bank = Math.max(0, bank - (Date.now() - turn.bankFrom));
        try {
            E.act(table, s, action);
        } catch (err) {
            /* a bot should never pick an illegal move; if one does, it folds or checks */
            const L = E.legal(table, s);
            if (!L) return;
            E.act(table, s, L.canCheck ? { type: 'check' } : { type: 'fold' });
        }
        if (auto && table.hand.log[before]) table.hand.log[before].auto = true;
        if (s === YOU) turn = null;
        table.hand.log.slice(before).forEach(T.entry);
        step();
    }

    /* ---------- your action timer (only with advanced settings) ---------- */

    function startTurn() {
        if (!S || !S.turnMs || turn) return;
        turn = { endsAt: Date.now() + S.turnMs, total: S.turnMs, bank: false, bankFrom: 0, left: 0 };
        draw();
        later(turnUp, S.turnMs);
    }
    function stopTurn() { turn = null; }
    function turnUp() {
        if (!turn || !active) return;
        if (!turn.bank && bank > 0) {
            /* out of time: the time bank starts */
            turn = { endsAt: Date.now() + bank, total: bank, bank: true, bankFrom: Date.now(), left: 0 };
            draw();
            later(turnUp, bank);
            return;
        }
        if (turn.bank) bank = 0;
        const L = E.legal(table, YOU);
        turn = null;
        if (L) apply(YOU, L.canCheck ? { type: 'check' } : { type: 'fold' }, true);
    }

    /* ---------- rebuys and the add-on ---------- */

    /* between hands: add-on chips that were on their way, then the busts in
       finishing order — bots decide at once, you get asked */
    function between() {
        table.seats.forEach(function (p, s) {
            if (!p || p.out || !addonDue[s]) return;
            if (p.stack === 0) E.rebuy(table, s, addonDue[s]); else p.stack += addonDue[s];
            addonDue[s] = 0;
        });
        const played = PS.atHand(S, Math.max(0, table.handNo - 1)).index;
        while (table.hold && table.busts && table.busts.length) {
            const s = table.busts[0];
            const can = PS.rebuyOpen(S, played) && rebuys[s] < S.rebuy.max;
            if (!can) { E.eliminate(table, s); continue; }
            if (s === YOU) { askRebuy(); return false; }
            if (Math.random() < BOT_REBUY) {
                E.rebuy(table, s, S.rebuy.chips);
                rebuys[s]++;
                T.log(who[s].name + ' rebuys for ' + fmt(S.rebuy.chips) + ' play chips');
            } else {
                E.eliminate(table, s);
            }
        }
        return true;
    }

    function askRebuy() {
        deciding = true;
        draw();
        T.hideControls();
        T.status('You’re out of chips');
    }

    function botAddons(index) {
        if (!PS.addonOpen(S, index) || addonOffered === index) return;
        addonOffered = index;
        table.seats.forEach(function (p, s) {
            if (s === YOU || !p || p.out || p.stack === 0 || addonTaken[s]) return;
            if (Math.random() < BOT_REBUY) {
                addonTaken[s] = true;
                p.stack += S.addon.chips;
                T.log(who[s].name + ' takes the add-on');
            }
        });
    }

    function showOffer() {
        if (!offerView) return;
        if (!S || !active) { offerView.show(null); return; }
        if (deciding) {
            const left = S.rebuy.max - rebuys[YOU];
            offerView.show({
                key: 'rebuy' + rebuys[YOU],
                text: 'You’re out of chips. Rebuy for ' + fmt(S.rebuy.chips) + ' play chips? (' + left + ' rebuy' + (left === 1 ? '' : 's') + ' left)',
                actions: [
                    { label: 'Rebuy', primary: true, run: function () {
                        deciding = false;
                        E.rebuy(table, YOU, S.rebuy.chips);
                        rebuys[YOU]++;
                        T.log('You rebuy for ' + fmt(S.rebuy.chips) + ' play chips');
                        T.sound('turn', 0.05);
                        offerView.show(null);
                        later(nextHand, 400 * PACE);
                    } },
                    { label: 'No thanks', run: function () {
                        deciding = false;
                        E.eliminate(table, YOU);
                        offerView.show(null);
                        later(nextHand, 200 * PACE);
                    } }
                ]
            });
            return;
        }
        const index = PS.atHand(S, table.hand && !table.hand.result ? table.handNo - 1 : table.handNo).index;
        const me = table.seats[YOU];
        if (PS.addonOpen(S, index) && !addonTaken[YOU] && me && !me.out && (me.stack > 0 || addonDue[YOU])) {
            offerView.show({
                key: 'addon',
                text: 'Add-on: +' + fmt(S.addon.chips) + ' play chips, once — open until level ' + (index + 1) + ' ends.',
                actions: [{ label: 'Take the add-on', primary: true, run: function () {
                    addonTaken[YOU] = true;
                    const h = table.hand;
                    if (h && !h.result && h.dealt[YOU] && !h.folded[YOU]) {
                        addonDue[YOU] = S.addon.chips;
                        T.log('Add-on: ' + fmt(S.addon.chips) + ' play chips arrive after this hand');
                    } else {
                        me.stack += S.addon.chips;
                        T.log('You take the add-on: +' + fmt(S.addon.chips) + ' play chips');
                    }
                    offerView.show(null);
                    draw();
                } }]
            });
            return;
        }
        offerView.show(null);
    }

    function showResult() {
        draw();
        T.hideControls();
        const r = table.hand.result;
        T.result(E.view(table, YOU));
        T.status(r.showdown ? 'Showdown' : 'Hand over');
        later(function () {
            T.say('');
            if (!S && (table.finished || table.seats[YOU].out)) gameOver();
            else nextHand();
        }, (r.showdown ? 4200 : 2200) * PACE);
    }

    function ordinal(n) { return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'); }

    function gameOver() {
        clearTimeout(timer);
        pending = null;
        turn = null;
        const me = table.seats[YOU];
        const won = table.finished && table.winner === YOU;
        const seated = table.seats.filter(Boolean).length;
        els.overTitle.textContent = won ? 'You win the Lounge!' : 'You finished ' + ordinal(me.place || seated);
        T.sound(won ? 'win' : 'lose', 0.4);
        els.overText.textContent = won
            ? 'Last whale standing after ' + table.handNo + ' hands.'
            : 'Out on hand ' + table.handNo + ' of a ' + seated + '-whale table.';
        els.again.hidden = false;
        els.change.hidden = false;
        els.over.hidden = false;
        if (offerView) offerView.show(null);
        T.hideControls();
        T.status('Game over');
        showClock();
        els.again.focus({ preventScroll: true });
    }

    /* the online tables take the same table over */
    document.addEventListener('lounge:mode', function (e) {
        if (e.detail !== 'practice') {
            active = false;
            paused = false;
            clearTimeout(timer);
            pending = null;
            turn = null;
            if (offerView) offerView.show(null);
        }
    });

    els.deal.addEventListener('click', startGame);
    els.again.addEventListener('click', startGame);
    els.change.addEventListener('click', function () {
        if (!active) return;
        active = false;
        paused = false;
        clearTimeout(timer);
        pending = null;
        turn = null;
        if (offerView) offerView.show(null);
        document.dispatchEvent(new CustomEvent('lounge:mode', { detail: 'lobby' }));
        els.lounge.hidden = true;
        els.setup.hidden = false;
        els.setup.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });

    /* for tests: ?sandbox exposes the practice table */
    if (/[?&]sandbox(&|$)/.test(window.location.search)) {
        window.LoungePracticeTest = {
            table: function () { return table; },
            structure: function () { return S; },
            paused: function () { return paused; },
            bank: function () { return bank; },
            deciding: function () { return deciding; },
            counts: function () { return { rebuys: rebuys.slice(), addons: addonTaken.slice(), due: addonDue.slice() }; }
        };
    }
})();
