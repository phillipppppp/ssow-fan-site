/* ============================================================
   Cigar Lounge — Play with friends (multiplayer tables).

   The server (supabase/functions/poker) is the dealer: it shuffles,
   deals, keeps the rules and the clock. This page only:
     - hosts or joins a table and keeps its seat key in this browser
       (so reopening the link puts you back in your seat),
     - listens for the public table (Supabase Realtime pushes every
       change; a slow poll covers anything missed),
     - asks the server for its OWN two cards — nobody else's are ever
       sent here until the showdown,
     - sends your moves, and pings `tick` when it sees a deadline
       pass, so time-outs happen even if nobody clicks.

   Tournaments (up to 20 players, one link) come from the same server
   as one public row holding every table. This page shows your own
   table (or, once you're out, any table you pick) through the same
   table drawing as a normal game, plus the sign-up list, standings
   and "you've been moved" notices.

   Everything a player typed (names) goes on screen as plain text.
   Avatars: this page sends only which one (an OG whale's number or one
   of our pfps — see poker-avatar.js); the server finds the picture and
   tells everyone its URL. No wallet ever reaches a table.
   ============================================================ */

(function () {
    'use strict';

    const E = window.PokerEngine;
    const PS = window.PokerStructure;
    const LS = window.LoungeSettings;
    const $ = function (id) { return document.getElementById(id); };
    const fmt = window.PokerTable.fmt;
    const CONFIG = window.WHALE_ROAD_CONFIG || {};
    const params = new URLSearchParams(window.location.search);
    /* poker.html?backend=local talks to tools/dev-poker.ts instead */
    const LOCAL = params.get('backend') === 'local';
    const API = LOCAL ? 'http://localhost:8788' : (CONFIG.supabaseUrl ? CONFIG.supabaseUrl + '/functions/v1/poker' : '');
    const BACKEND = LOCAL ? 'backend=local' : '';   /* kept in every link */

    const SEATS_STORE = 'ssow-lounge-seats';     /* { CODE: { key, seat } } */
    const PROFILE_STORE = 'ssow-lounge-profile'; /* { name } */
    const HOST_STORE = 'ssow-lounge-host';       /* the host's last simple settings { chips, seats, speed } */
    const HOST_ADV_STORE = 'ssow-lounge-adv-host';
    const RESULT_MS = 4500;
    const SHOWDOWN_MS = 7000;

    const els = {
        tabPractice: $('tabPractice'), tabOnline: $('tabOnline'),
        setup: $('setup'), online: $('online'), lounge: $('lounge'),
        you: $('you'), name: $('playerName'),
        hostChips: $('hostChips'), hostSeats: $('hostSeats'), hostGo: $('hostGo'), hostCancel: $('hostCancel'),
        joinCode: $('joinCode'), joinGo: $('joinGo'), status: $('onlineStatus'),
        linkInfo: $('linkInfo'), linkTitle: $('linkTitle'), linkRules: $('linkRules'), linkWatch: $('linkWatch'),
        room: $('room'), roomCode: $('roomCode'), roomLink: $('roomLink'), roomCopy: $('roomCopy'),
        roomStatus: $('roomStatus'), roomStart: $('roomStart'), roomBack: $('roomBack'), roomLeave: $('roomLeave'),
        roomRules: $('roomRules'), roomEdit: $('roomEdit'),
        over: $('over'), overTitle: $('overTitle'), overText: $('overText'),
        again: $('again'), change: $('change'), overLobby: $('overLobby'),
        tourney: $('tourney'), tourneyLine: $('tourneyLine'), tourneyTables: $('tourneyTables'),
        tourneyList: $('tourneyList'), tableBox: $('table'),
        clock: $('tclock'), offer: $('offer'),
        roomLabel: document.querySelector('.Room-code .Field-label')
    };
    const clockView = LS ? LS.clock(els.clock) : null;
    const offerView = LS ? LS.offer(els.offer) : null;

    const T = window.PokerTable.get({
        table: $('table'), board: $('board'), pot: $('pot'), say: $('say'),
        status: $('status'), actions: $('actions'),
        fold: $('fold'), call: $('call'), raise: $('raise'),
        raiseBox: $('raiseBox'), raiseRange: $('raiseRange'),
        blinds: $('blindsInfo'), log: $('log')
    });

    let active = false;      /* the table on screen is an online one */
    let code = null;
    let key = null;
    let mySeat = -1;
    let pub = null;          /* the latest public table */
    let version = 0;
    let rosterKey = '';
    let myCards = null;
    let myHand = 0;
    let handShown = 0;       /* hand number already announced in the log */
    let logShown = 0;        /* entries of that hand already logged */
    let resultShown = 0;
    let clockOffset = 0;     /* server clock minus ours */
    let channel = null;
    let pollTimer = null;
    let clockTimer = null;
    let ticking = false;
    let present = null;      /* seats with a browser open (Realtime presence) */
    let tour = null;         /* the latest tournament (all its tables), or null at a normal table */
    let myEntrant = -1;      /* your number in the tournament */
    let viewTable = -1;      /* which of its tables is on screen */
    let pickedTable = -1;    /* the table you chose to watch once you're out */
    /* A tournament on several tables is "split": the tournament row (tour) carries who
       sits where, and each table has its own row, sent only to the browsers at it. */
    let rows = {};           /* table no -> its latest row */
    let rowVer = {};         /* table no -> that row's version */
    let tableChannel = null; /* the live feed (and presence) of the table on screen */
    let tourSubscribed = false, tourTracked = false;   /* presence on the tournament's own channel */
    let tourFeedOk = false;  /* Supabase said the tournament's feed is subscribed ("Subscribed to PostgreSQL") */
    let feedTrackTimer = null, feedJoinTimer = null, feedRetry = null, tourRetry = null;
    let feedFails = 0, tourFails = 0;   /* feeds that failed in a row (each retry waits longer) */
    let tableFeed = '';      /* which table that feed is for: 'CODE-n' (set once it's subscribing) */
    let feedLive = false;    /* that feed is connected: the poll can slow right down */
    let lastNews = 0;        /* when the dealer last told this page anything */
    let notice = null;       /* { text, until }: "you've been moved" */
    let outNoted = false;
    let quietDue = 0;        /* a deadline a tick already found nothing to do for */
    let quietUntil = 0;
    let editing = false;     /* the host is changing the settings in the waiting room */
    let advAsked = false;    /* this host asked for advanced settings (to warn if the server can't) */
    let rulesKey = '';       /* the settings card on screen */

    /* ---------------------------------------------------------
       The structure a table plays: saved at the start; before
       that, the preview for the players there so far
       --------------------------------------------------------- */

    function headCount(p) {
        const list = p.kind === 'tournament' ? p.entrants : p.players;
        return Math.max(2, (list || []).filter(Boolean).length);
    }
    function structureOf(p) {
        const s = p.settings || {};
        if (s.structure) return s.structure;
        if (s.adv) return PS.build(PS.clean(s.adv, 'online').adv, headCount(p), 'online');
        return PS.simple(s.chips, s.speed, 'online');
    }
    /* where the shared clock is: play time = now - start - pauses */
    function clockAt(p) {
        const c = p.clock || {};
        const elapsed = (c.pausedAt || serverNow()) - p.startedAt - (c.pausedMs || 0);
        return { S: structureOf(p), elapsed: elapsed, at: PS.at(structureOf(p), elapsed), paused: !!c.pausedAt };
    }
    function lateOpen(p) {
        if (!p || p.status !== 'playing' || !p.settings || !p.settings.structure || !p.settings.structure.late) return false;
        const c = clockAt(p);
        return PS.lateOpen(c.S, c.at.index);
    }
    function cap(t) { return t ? t.charAt(0).toUpperCase() + t.slice(1) + (/[.!?]$/.test(t) ? '' : '.') : ''; }

    function hostSpeed() { return (document.querySelector('input[name="hostSpeed"]:checked') || {}).value || 'regular'; }

    /* the host's last settings come back next time */
    (function loadHost() {
        try {
            const h = JSON.parse(window.localStorage.getItem(HOST_STORE));
            if (!h) return;
            if (h.chips) els.hostChips.value = h.chips;
            if (h.seats && els.hostSeats.querySelector('option[value="' + h.seats + '"]')) els.hostSeats.value = String(h.seats);
            const r = document.querySelector('input[name="hostSpeed"][value="' + h.speed + '"]');
            if (r) r.checked = true;
            els.hostGo.textContent = els.hostSeats.value === 'tournament' ? 'Open the tournament' : 'Open the table';
        } catch (e) { /* defaults are fine */ }
    })();
    function saveHost() {
        try { window.localStorage.setItem(HOST_STORE, JSON.stringify({ chips: Number(els.hostChips.value) || 1500, seats: els.hostSeats.value, speed: hostSpeed() })); } catch (e) { /* fine */ }
    }

    const hostAdv = LS ? LS.mount({
        root: $('hostAdv'),
        mode: 'online',
        store: HOST_ADV_STORE,
        simple: function () { return { chips: Number(els.hostChips.value) || 1500, speed: hostSpeed() }; },
        simpleEls: [els.hostChips].concat(Array.prototype.slice.call(document.querySelectorAll('input[name="hostSpeed"]'))),
        players: function () { return els.hostSeats.value === 'tournament' ? 10 : Number(els.hostSeats.value); },
        tournament: function () { return els.hostSeats.value === 'tournament'; }
    }) : null;
    [els.hostChips].concat(Array.prototype.slice.call(document.querySelectorAll('input[name="hostSpeed"]'))).forEach(function (n) {
        n.addEventListener('change', function () { if (hostAdv) hostAdv.refresh(); });
    });

    /* ---------------------------------------------------------
       Small helpers
       --------------------------------------------------------- */

    function read(store, fallback) {
        try { return JSON.parse(window.localStorage.getItem(store)) || fallback; } catch (e) { return fallback; }
    }
    function write(store, value) {
        try { window.localStorage.setItem(store, JSON.stringify(value)); } catch (e) { /* fine */ }
    }

    function say(text, kind) {
        els.status.textContent = text || '';
        els.status.className = 'Online-status' + (kind ? ' is-' + kind : '');
    }

    function serverNow() { return Date.now() + clockOffset; }

    function cleanCode(raw) { return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); }

    /* a crowded table (a tournament at the start) can briefly answer "busy": try again a few times */
    async function api(action, body) {
        for (let attempt = 0; ; attempt++) {
            try { return await callApi(action, body); } catch (e) {
                if (!(e.status === 409 && /busy/.test(e.message)) || attempt >= 3) throw e;
                await new Promise(function (r) { setTimeout(r, 250 + Math.random() * 500 * (attempt + 1)); });
            }
        }
    }

    async function callApi(action, body) {
        if (!API) throw new Error('multiplayer isn’t set up on this copy of the site');
        let res;
        try {
            res = await fetch(API, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                /* lounge: 2 says this page draws tables of nine (older pages are told to reload) */
                body: JSON.stringify(Object.assign({ action: action, lounge: 2 }, body || {},
                    body && body.code && body.code === code ? { split: 1, watch: viewTable >= 0 ? viewTable + 1 : undefined } : {}))
            });
        } catch (e) {
            const err = new Error('the lounge isn’t answering — check your connection and try again');
            err.status = 0;
            throw err;
        }
        let data = {};
        try { data = await res.json(); } catch (e) { /* empty */ }
        if (!res.ok) {
            const err = new Error(data.error || 'something went wrong');
            err.status = res.status;
            throw err;
        }
        return data;
    }

    /* ---------------------------------------------------------
       Lobby: who you are, host, join
       --------------------------------------------------------- */

    function profile() {
        const name = els.name.value.replace(/\s+/g, ' ').trim();
        if (name.length < 2 || name.length > 16) throw new Error('pick a name of 2 to 16 characters');
        if (!/^[\p{L}\p{N} _.\-]+$/u.test(name)) throw new Error('names can use letters, numbers, spaces and _ . -');
        write(PROFILE_STORE, { name: name });
        const avatar = window.LoungeAvatar ? window.LoungeAvatar.payload() : { kind: 'alt', v: 0 };
        return { name: name, avatar: avatar };
    }

    function loadProfile() {
        const p = read(PROFILE_STORE, null);
        if (p && p.name) els.name.value = p.name;
    }

    function remember(c, k, seat, entrant) {
        const all = read(SEATS_STORE, {});
        all[c] = { key: k, seat: seat, entrant: entrant === undefined ? -1 : entrant, at: Date.now() };
        /* keep the last few tables only */
        Object.keys(all).sort(function (a, b) { return all[b].at - all[a].at; }).slice(10).forEach(function (old) { delete all[old]; });
        write(SEATS_STORE, all);
    }

    function forget(c) {
        const all = read(SEATS_STORE, {});
        delete all[c];
        write(SEATS_STORE, all);
    }

    function busy(on) {
        els.hostGo.disabled = on;
        els.joinGo.disabled = on;
    }

    async function host() {
        const v = hostAdv ? hostAdv.value() : { on: false, errors: [] };
        if (v.on && v.errors.length) { say(cap(v.errors[0]), 'error'); hostAdv.open(); return; }
        if (editing) { saveSettings(v); return; }
        let me;
        try { me = profile(); } catch (e) { say(e.message, 'error'); els.name.focus(); return; }
        busy(true);
        say('Opening a table…');
        saveHost();
        try {
            const body = {
                name: me.name, avatar: me.avatar,
                chips: Number(els.hostChips.value),
                seats: els.hostSeats.value === 'tournament' ? 'tournament' : Number(els.hostSeats.value),
                speed: hostSpeed()
            };
            if (v.on) body.adv = v.adv;
            advAsked = v.on;
            const r = await api('create', body);
            remember(r.code, r.key, r.seat, r.entrant);
            say('');
            enter(r.code, r.key, r.seat, r.table, r.entrant);
        } catch (e) {
            say(e.message, 'error');
        } finally {
            busy(false);
        }
    }

    /* ---------- the host changes the settings before the start ---------- */

    function startEdit() {
        if (!pub || !key) return;
        const src = tour || pub;
        editing = true;
        els.online.hidden = false;
        els.online.classList.add('is-editing');
        els.hostChips.value = src.settings.chips;
        const r = document.querySelector('input[name="hostSpeed"][value="' + src.settings.speed + '"]');
        if (r) r.checked = true;
        els.hostSeats.value = tour ? 'tournament' : String(src.settings.seats);
        els.hostSeats.disabled = true;
        if (hostAdv) hostAdv.set(src.settings.adv || null);
        els.hostGo.textContent = 'Save settings';
        els.hostCancel.hidden = false;
        say('Change the settings, then press Save settings. Everyone at the table sees them straight away.');
        els.online.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }

    function endEdit() {
        if (!editing) return;
        editing = false;
        els.online.classList.remove('is-editing');
        els.online.hidden = true;
        els.hostSeats.disabled = false;
        els.hostCancel.hidden = true;
        els.hostGo.textContent = els.hostSeats.value === 'tournament' ? 'Open the tournament' : 'Open the table';
        say('');
    }

    async function saveSettings(v) {
        busy(true);
        try {
            const body = { code: code, key: key, chips: Number(els.hostChips.value), speed: hostSpeed() };
            if (v.on) body.adv = v.adv;
            advAsked = v.on;
            const r = await api('settings', body);
            saveHost();
            endEdit();
            rulesKey = '';
            take(r);
            draw();
            els.lounge.scrollIntoView({ block: 'start', behavior: 'smooth' });
        } catch (e) {
            say(e.message, 'error');
        } finally {
            busy(false);
        }
    }

    async function join(c) {
        let me;
        try { me = profile(); } catch (e) { say(e.message, 'error'); els.name.focus(); return; }
        c = cleanCode(c || els.joinCode.value);
        if (c.length !== 6) { say('table codes are 6 letters and numbers', 'error'); els.joinCode.focus(); return; }
        busy(true);
        say('Finding a seat…');
        try {
            const r = await api('join', { code: c, name: me.name, avatar: me.avatar });
            remember(r.code, r.key, r.seat, r.entrant);
            say('');
            enter(r.code, r.key, r.seat, r.table, r.entrant);
        } catch (e) {
            /* a game that has started can still be watched */
            if (e.status === 409 && /started/.test(e.message)) {
                say('That game has already started — you can watch it.', 'warn');
                watch(c);
            } else {
                say(e.message, 'error');
            }
        } finally {
            busy(false);
        }
    }

    async function watch(c) {
        try {
            const r = await api('state', { code: c });
            enter(c, null, -1, r.table);
        } catch (e) {
            say(e.message, 'error');
        }
    }

    /* opened from a link: back into your seat if this browser has one */
    async function fromLink(c) {
        showOnline();
        els.joinCode.value = c;
        const mine = read(SEATS_STORE, {})[c];
        if (mine && mine.key) {
            say('Taking you back to your seat…');
            try {
                const m = await api('me', { code: c, key: mine.key });
                const s = await api('state', { code: c });
                say('');
                enter(c, mine.key, m.seat, s.table, m.entrant);
                return;
            } catch (e) {
                if (e.status === 401 || e.status === 404) forget(c);
                if (e.status === 404) { say(e.message, 'error'); return; }
            }
        }
        try {
            const s = await api('state', { code: c });
            if (s.table.status === 'waiting') {
                showLinkInfo(s.table);
                say((s.table.kind === 'tournament' ? 'Tournament ' : 'Table ') + c + ' — pick a name and a whale, then press Take a seat.');
                els.name.focus();
            } else if (lateOpenFor(s.table)) {
                /* late registration: still time to sit down */
                showLinkInfo(s.table);
                els.linkWatch.hidden = false;
                const at = clockAt(s.table).at;
                say((s.table.kind === 'tournament' ? 'Tournament ' : 'Table ') + c + ' has started, but late registration is open until level ' +
                    s.table.settings.structure.late + ' ends (now level ' + (at.index + 1) + '). Pick a name and press Take a seat — or just watch.');
                els.name.focus();
            } else {
                watch(c);
            }
        } catch (e) {
            say(e.message, 'error');
        }
    }

    /* opened by link: late registration needs the clock, read with this answer's server time */
    function lateOpenFor(p) {
        clockOffset = p.now - Date.now();
        if (!lateOpen(p)) return false;
        if (p.kind === 'tournament') return p.entrants.filter(Boolean).length < p.settings.max;
        return p.players.filter(Boolean).length < p.settings.seats;
    }

    /* the table's settings, before you sit down */
    function showLinkInfo(p) {
        if (!LS) return;
        els.linkInfo.hidden = false;
        els.linkWatch.hidden = true;
        els.linkTitle.textContent = (p.kind === 'tournament' ? 'Tournament ' : 'Table ') + p.code + ' · the settings';
        const S = structureOf(p);
        LS.card(els.linkRules, S, 'online', {
            note: !p.settings.structure && p.settings.adv && p.settings.adv.schedule === 'auto' ? 'worked out for ' + headCount(p) + ' players; set at the start' : ''
        });
    }

    /* ---------------------------------------------------------
       Modes
       --------------------------------------------------------- */

    function setTab(online) {
        els.tabPractice.setAttribute('aria-selected', online ? 'false' : 'true');
        els.tabOnline.setAttribute('aria-selected', online ? 'true' : 'false');
        els.setup.hidden = online;
        els.online.hidden = !online;
    }

    function showOnline() {
        document.dispatchEvent(new CustomEvent('lounge:mode', { detail: 'lobby' }));
        setTab(true);
        els.lounge.hidden = true;
    }

    function showPractice() {
        document.dispatchEvent(new CustomEvent('lounge:mode', { detail: 'lobby' }));
        setTab(false);
        els.lounge.hidden = true;
        els.linkInfo.hidden = true;
        if (window.history && window.history.replaceState) window.history.replaceState(null, '', window.location.pathname + (BACKEND ? '?' + BACKEND : ''));
    }

    document.addEventListener('lounge:mode', function (e) {
        if (e.detail !== 'online') { stop(); endEdit(); }
        if (e.detail === 'practice') {
            els.room.hidden = true;
            els.overLobby.hidden = true;
            els.linkInfo.hidden = true;
        }
    });

    /* ---------------------------------------------------------
       At the table
       --------------------------------------------------------- */

    function enter(c, k, seat, table, entrant) {
        stop();
        tour = null;
        myEntrant = entrant === undefined || entrant === null ? -1 : entrant;
        viewTable = -1;
        pickedTable = -1;
        rows = {};
        rowVer = {};
        notice = null;
        outNoted = false;
        els.tourney.hidden = true;
        els.tableBox.removeAttribute('data-felt');
        if (els.roomLabel) els.roomLabel.textContent = 'Table';
        els.roomStart.textContent = 'Start the game';
        document.dispatchEvent(new CustomEvent('lounge:mode', { detail: 'online' }));
        active = true;
        code = c;
        key = k;
        mySeat = seat;
        pub = null;
        version = 0;
        rosterKey = '';
        myCards = null;
        myHand = 0;
        handShown = 0;
        logShown = 0;
        resultShown = 0;
        present = null;
        T.clearLog();
        T.say('');
        T.onAct(send);
        T.hush(2500);          /* a table we join mid-hand catches up quietly */

        els.setup.hidden = true;
        els.online.hidden = true;
        els.lounge.hidden = false;
        els.room.hidden = false;
        els.over.hidden = true;
        els.roomCode.textContent = c;
        els.linkInfo.hidden = true;
        els.clock.hidden = true;
        rulesKey = '';
        if (offerView) offerView.show(null);
        const link = window.location.origin + window.location.pathname + '?table=' + c + (BACKEND ? '&' + BACKEND : '');
        els.roomLink.value = link;
        if (window.history && window.history.replaceState) window.history.replaceState(null, '', link.replace(window.location.origin, ''));
        els.lounge.scrollIntoView({ block: 'start', behavior: 'smooth' });

        onPublic(table);
        listen();
        clockTimer = setInterval(clock, 500);
    }

    function stop() {
        if (active && offerView) offerView.show(null);
        active = false;
        if (channel) { try { channel.unsubscribe(); } catch (e) { /* gone */ } channel = null; }
        tourSubscribed = false;
        tourTracked = false;
        tourFeedOk = false;
        clearTimeout(tourRetry);
        dropTableFeed();
        clearInterval(pollTimer);
        clearInterval(clockTimer);
        pollTimer = null;
        clockTimer = null;
    }

    function backToLobby() {
        stop();
        endEdit();
        els.room.hidden = true;
        els.over.hidden = true;
        els.overLobby.hidden = true;
        els.clock.hidden = true;
        T.hideControls();
        showOnline();
        if (window.history && window.history.replaceState) window.history.replaceState(null, '', window.location.pathname + (BACKEND ? '?' + BACKEND : ''));
    }

    /* Supabase Realtime pushes every change to pk_public (a table
       browsers can read but not write). A slow poll covers anything
       missed; with no Realtime (local testing) it polls quickly. */
    function listen() {
        const fast = LOCAL || !CONFIG.supabaseUrl || !CONFIG.anonKey;
        pollTimer = setInterval(function () {
            if (document.hidden && !fast) return;
            /* a split tournament whose feeds are live, or a tournament lobby whose feed is live: the poll
               is only a backstop, after 30 s without news (sixty pages polling every 8 s would cost more
               than the free plan should spend) */
            const live = !!tour && tourFeedOk && ((tour.split && feedLive) || tour.status === 'waiting');
            if (!fast && live && Date.now() - lastNews < 30000) return;
            refresh();
        }, fast ? 1000 : 8000);
        if (fast) return;
        loadRealtime(function () {
            if (!active || !window.supabase || !window.supabase.createClient) return;
            try {
                realtime = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.anonKey, { auth: { persistSession: false } });
                openTour();
                followTable();
            } catch (e) { /* the poll still works */ }
        });
    }

    let realtime = null;     /* the Supabase client, once loaded */

    /* A feed counts as live only once Supabase says "Subscribed to PostgreSQL". If it reports an
       error instead (in the live 60-player test, sixty feeds asked for at once got "Too many database
       timeouts", and the channel itself still looked fine), the page polls every 8 s and joins again
       a little later, waiting longer each time it fails. */
    function retryWait(fails) { return Math.min(60000, 4000 * Math.pow(2, Math.min(fails, 5) - 1)) + Math.random() * 4000; }
    function feedNews(p) { return p && p.extension === 'postgres_changes' ? (p.status === 'ok' ? 'ok' : 'error') : ''; }

    /* the tournament's (or table's) own channel: its public row, and presence */
    function openTour() {
        if (!realtime || !active) return;
        const myCode = code;
        tourFeedOk = false;
        const ch = realtime.channel('lounge-' + myCode, { config: { presence: { key: myEntrant >= 0 ? 'e' + myEntrant : String(mySeat >= 0 ? mySeat : 'watch-' + Math.random()) } } })
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'pk_public', filter: 'code=eq.' + myCode }, function (msg) {
                if (active && code === myCode && msg.new && msg.new.data) onPublic(msg.new.data);
            })
            .on('presence', { event: 'sync' }, function () {
                if (channel !== ch || (tour && tour.split)) return;      /* a split tournament: each table keeps its own */
                const state = ch.presenceState();
                present = {};
                Object.keys(state).forEach(function (k) { if (/^(\d|e\d+)$/.test(k)) present[k] = true; });
                if (pub) draw();
            })
            .on('system', {}, function (p) {
                const news = feedNews(p);
                if (channel !== ch || !news) return;
                tourFeedOk = news === 'ok';
                if (news === 'ok') { tourFails = 0; return; }
                clearTimeout(tourRetry);
                tourRetry = setTimeout(function () {
                    if (channel !== ch || !active) return;
                    try { ch.unsubscribe(); } catch (e) { /* gone */ }
                    channel = null;
                    tourSubscribed = false;
                    tourTracked = false;
                    openTour();
                }, retryWait(++tourFails));
            })
            .subscribe(function (status) {
                if (channel !== ch) return;
                tourSubscribed = status === 'SUBSCRIBED';
                if (status !== 'SUBSCRIBED') tourFeedOk = false;
                if (status === 'SUBSCRIBED') {
                    tourTracked = false;     /* a (re)join starts with nothing tracked */
                    tourPresence();
                    refresh();
                }
            });
        channel = ch;
    }

    /* "this page is open", on the tournament's own channel: for a normal table, or a tournament
       playing on one table. A lobby never shows it and a split tournament says it per table, so
       neither tracks here (the free plan allows 20 presence messages a second, and each one is
       sent to everyone on the channel: sixty pages tracking, or untracking at the start, would
       cost sixty times sixty) */
    function tourPresence() {
        if (!channel || !tourSubscribed) return;
        const want = !tour || ((tour.status === 'playing' || tour.status === 'finished') && !tour.split);
        if (want === tourTracked) return;
        tourTracked = want;
        try { if (want) channel.track({ at: Date.now() }); else channel.untrack(); } catch (e) { /* the poll still works */ }
    }

    /* "I'm at this table". At the start every page arrives at once, so each waits its turn
       (0.3 s + entrant % 20 x 0.7 s: about 4 a second, spread over 14 s) */
    function trackTable(feed) {
        clearTimeout(feedTrackTimer);
        const early = !!tour && !!tour.startedAt && serverNow() - tour.startedAt < 15000;
        feedTrackTimer = setTimeout(function () {
            if (tableFeed !== feed || !tableChannel) return;
            try { tableChannel.track({ at: Date.now() }); } catch (e) { /* the poll still works */ }
        }, early ? 300 + (myEntrant % 20) * 700 : 0);
    }

    /* a split tournament: listen to the table on screen (and say you're there), not all of them */
    function followTable() {
        const want = tour && tour.split && viewTable >= 0 && tour.status === 'playing' ? code + '-' + (viewTable + 1) : '';
        if (want === tableFeed) return;
        dropTableFeed();
        if (!want) return;
        /* Realtime not loaded yet (this runs again once it is), or local testing: the poll asks for this table */
        if (!realtime) return;
        tableFeed = want;
        /* at the start every page joins at once: each waits its turn (entrant % 20 x 0.4 s, over 8 s),
           so Supabase isn't asked for sixty live feeds in the same second */
        const early = !!tour.startedAt && serverNow() - tour.startedAt < 15000;
        const wait = early && myEntrant >= 0 ? (myEntrant % 20) * 400 : 0;
        if (wait) feedJoinTimer = setTimeout(function () { if (tableFeed === want && !tableChannel) joinTable(want); }, wait);
        else joinTable(want);
    }

    function joinTable(feed) {
        try {
            const ch = realtime.channel('lounge-' + feed, { config: { presence: { key: myEntrant >= 0 ? 'e' + myEntrant : 'watch-' + Math.random() } } })
                .on('postgres_changes', { event: '*', schema: 'public', table: 'pk_public_tables', filter: 'key=eq.' + feed }, function (msg) {
                    if (active && tableFeed === feed && msg.new && msg.new.data) onRow(msg.new.data);
                })
                .on('presence', { event: 'sync' }, function () {
                    if (tableChannel !== ch) return;
                    const state = ch.presenceState();
                    present = {};
                    Object.keys(state).forEach(function (k) { if (/^e\d+$/.test(k)) present[k] = true; });
                    if (pub) draw();
                })
                .on('system', {}, function (p) {
                    const news = feedNews(p);
                    if (tableChannel !== ch || !news) return;
                    feedLive = news === 'ok';
                    if (news === 'ok') { feedFails = 0; return; }
                    clearTimeout(feedRetry);
                    feedRetry = setTimeout(function () {
                        if (tableChannel !== ch) return;
                        dropTableFeed();
                        followTable();
                    }, retryWait(++feedFails));
                })
                .subscribe(function (status) {
                    if (tableChannel !== ch) return;
                    if (status !== 'SUBSCRIBED') feedLive = false;
                    if (status === 'SUBSCRIBED') {
                        /* "I'm here" only from players still in (watchers' presence is never shown) */
                        const me = tour && myEntrant >= 0 ? tour.entrants[myEntrant] : null;
                        if (me && !me.place) trackTable(feed);
                        refresh();
                    }
                });
            tableChannel = ch;
        } catch (e) { /* the poll still works */ }
    }

    function dropTableFeed() {
        clearTimeout(feedTrackTimer);
        clearTimeout(feedJoinTimer);
        clearTimeout(feedRetry);
        if (tableChannel) { try { tableChannel.unsubscribe(); } catch (e) { /* gone */ } tableChannel = null; }
        tableFeed = '';
        feedLive = false;
    }

    let realtimeLoading = null;
    function loadRealtime(done) {
        if (window.supabase && window.supabase.createClient) { done(); return; }
        if (!realtimeLoading) {
            realtimeLoading = [];
            const script = document.createElement('script');
            script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js';
            script.onload = function () { realtimeLoading.forEach(function (f) { f(); }); realtimeLoading = null; };
            document.head.appendChild(script);
        }
        if (realtimeLoading) realtimeLoading.push(done);
    }

    async function refresh() {
        if (!active || !code) return;
        try {
            const r = await api('state', { code: code });
            take(r);
        } catch (e) {
            if (e.status === 404) { T.status(e.message); stop(); }
        }
    }

    /* the server's clock moves only when someone calls: when this browser
       sees a deadline pass, it asks the dealer to run what's due */
    function clock() {
        if (!active || !pub) return;
        draw(true);
        updateClock();
        updateOffer();
        if (tour) { tourClock(); return; }
        if (pub.status !== 'playing' || !pub.table) return;
        const h = pub.table.hand;
        let due = 0;
        /* the dealer says when it next needs a tick (a turn running out, a result,
           a break ending, a rebuy window closing); older dealers didn't, so work it out */
        if (pub.wake !== undefined) due = pub.wake;
        else if (h && !h.result) due = pub.deadline;
        else if (h && h.result) due = pub.resultAt + (h.result.showdown ? SHOWDOWN_MS : RESULT_MS);
        if (!due || ticking) return;
        if (due === quietDue && Date.now() < quietUntil) return;
        /* each seat waits a little differently, so six browsers don't all call at once */
        const spread = 250 + (mySeat >= 0 ? mySeat : 6) * 180;
        if (serverNow() < due + spread) return;
        ticking = true;
        api('tick', { code: code })
            .then(function (r) {
                if (!r.changed) { quietDue = due; quietUntil = Date.now() + 4000; }
                take(r);
            })
            .catch(function () { /* the next look will try again */ })
            .then(function () { setTimeout(function () { ticking = false; }, 600); });
    }

    function tourClock() {
        if (tour.status !== 'playing' || ticking) return;
        let due = 0;
        if (tour.split) {
            const row = rows[viewTable + 1];
            const me = myEntrant >= 0 ? tour.entrants[myEntrant] : null;
            const seated = !!me && !me.place && !me.moving && me.table === viewTable;
            let spread = 0;
            if (row && row.wake) { due = row.wake; spread = seated ? 250 + Math.max(0, mySeat) * 180 : 2500 + ((myEntrant >= 0 ? myEntrant : 21) % 24) * 110; }
            if (amHost() && tour.wake && (!due || tour.wake < due)) { due = tour.wake; spread = 250; }
            if (!due) return;
            if (due === quietDue && Date.now() < quietUntil) return;
            if (serverNow() < due + spread) return;
            ticking = true;
            api('tick', { code: code })
                .then(function (r) {
                    if (!r.changed) { quietDue = due; quietUntil = Date.now() + 4000; }
                    take(r);
                })
                .catch(function () { /* the next look will try again */ })
                .then(function () { setTimeout(function () { ticking = false; }, 600); });
            return;
        }
        if (tour.wake !== undefined) due = tour.wake;
        else tour.tables.forEach(function (Tb) {
            if (Tb.closed || Tb.idle || !Tb.table) return;
            const h = Tb.table.hand;
            let d = 0;
            if (h && !h.result) d = Tb.deadline;
            else if (h && h.result) d = Tb.resultAt + (h.result.showdown ? SHOWDOWN_MS : RESULT_MS);
            if (d && (!due || d < due)) due = d;
        });
        if (!due) return;
        if (due === quietDue && Date.now() < quietUntil) return;
        /* each player waits a little differently, so twenty browsers don't all call at once */
        const spread = 250 + ((myEntrant >= 0 ? myEntrant : 21) % 24) * 110;
        if (serverNow() < due + spread) return;
        ticking = true;
        api('tick', { code: code })
            .then(function (r) {
                if (!r.changed) { quietDue = due; quietUntil = Date.now() + 4000; }
                take(r);
            })
            .catch(function () { /* the next look will try again */ })
            .then(function () { setTimeout(function () { ticking = false; }, 600); });
    }

    /* ---------- the tournament clock, pause, rebuy and add-on ---------- */

    function amHost() {
        if (tour) return myEntrant >= 0 && tour.host === myEntrant;
        return !!pub && mySeat >= 0 && pub.host === mySeat;
    }

    function updateClock() {
        const p = tour || pub;
        if (!clockView || !p || p.status !== 'playing') { els.clock.hidden = true; return; }
        const c = clockAt(p);
        const a = c.at;
        els.clock.hidden = false;
        clockView.update({
            index: a.index, level: a.level, next: a.next, inBreak: a.inBreak,
            left: a.end === Infinity ? Infinity : Math.max(0, a.end - c.elapsed), unit: 'ms',
            breakIn: a.nextBreak >= 0 && !a.inBreak ? Math.max(0, a.nextBreak - c.elapsed) : -1,
            paused: c.paused, canPause: amHost() && !!key, onPause: togglePause
        });
    }

    let pausing = false;
    async function togglePause() {
        const p = tour || pub;
        if (!p || pausing) return;
        pausing = true;
        try { take(await api('pause', { code: code, key: key, on: !(p.clock && p.clock.pausedAt) })); }
        catch (e) { T.status(e.message); }
        finally { pausing = false; }
    }

    /* me, as the public table sees me (rebuys, add-on, a bust waiting for an answer) */
    function meNow() {
        if (tour) return myEntrant >= 0 ? tour.entrants[myEntrant] : null;
        return pub && mySeat >= 0 ? pub.players[mySeat] : null;
    }

    function updateOffer() {
        if (!offerView) return;
        const p = tour || pub;
        const me = meNow();
        const S = p && p.settings && p.settings.structure;
        if (!p || p.status !== 'playing' || !key || !me || !S) { offerView.show(null); return; }
        const b = me.bust;
        if (b && b.can && !b.declined && serverNow() < b.until) {
            const left = S.rebuy.max - (me.rebuys || 0);
            offerView.show({
                key: 'rebuy' + (me.rebuys || 0) + ':' + b.until,
                text: 'You’re out of chips. Rebuy for ' + fmt(S.rebuy.chips) + ' play chips? (' + left + ' rebuy' + (left === 1 ? '' : 's') + ' left)',
                until: b.until - clockOffset,
                actions: [
                    { label: 'Rebuy', primary: true, run: function () { return offerCall('rebuy', {}); } },
                    { label: 'No thanks', run: function () { return offerCall('rebuy', { skip: true }); } }
                ]
            });
            return;
        }
        const seat = !tour && pub.table ? pub.table.seats[mySeat] : null;
        const inGame = tour ? !me.place && !b : (seat && !seat.out && !b);
        if (S.addon && !me.addon && inGame && PS.addonOpen(S, clockAt(p).at.index)) {
            offerView.show({
                key: 'addon',
                text: 'Add-on: +' + fmt(S.addon.chips) + ' play chips, once — open until level ' + (S.rebuy.levels + 1) + ' ends.',
                actions: [{ label: 'Take the add-on', primary: true, run: function () { return offerCall('addon', {}); } }]
            });
            return;
        }
        offerView.show(null);
    }

    async function offerCall(action, extra) {
        try {
            const r = await api(action, Object.assign({ code: code, key: key }, extra));
            if (action === 'rebuy' && !extra.skip) T.sound('turn', 0.05);
            take(r);
        } catch (e) {
            T.status(e.message);
            await refresh();
        }
        updateOffer();
    }

    async function fetchMyCards(handNo) {
        if (mySeat < 0 || !key) return;
        try {
            const m = await api('me', { code: code, key: key });
            if (m.hand === handNo && (!tour || m.table === viewTable + 1)) { myCards = m.cards; myHand = handNo; draw(); }
        } catch (e) {
            if (e.status === 401) { T.status('This browser lost its seat key — you can still watch.'); mySeat = -1; key = null; }
        }
    }

    async function send(action) {
        if (!pub || !pub.table || !pub.table.hand) return;
        T.status('Sending…');
        try {
            const r = await api('act', Object.assign({ code: code, key: key, hand: pub.table.hand.no, table: tour ? viewTable + 1 : undefined }, action));
            take(r);
        } catch (e) {
            T.status(e.message);
            await refresh();
            draw();
        }
    }

    /* ---------------------------------------------------------
       Drawing the public table
       --------------------------------------------------------- */

    /* the picture the server picked for this player (never a link a
       browser supplied), or our first pfp if it couldn't find one */
    function avatarOf(p) {
        const a = p.avatar || {};
        if (a.kind === 'alt' && window.LoungeAvatar) return { img: window.LoungeAvatar.pfpImage(a.v), bg: window.LoungeAvatar.pfpColor(a.v) };
        if (p.image) return { img: p.image, bg: '#fffaf1' };
        return { img: 'images/pfp/whale-0.svg', bg: '#83c7b3' };
    }

    function seatPlayers(p) {
        const sig = JSON.stringify(p.players.map(function (x) { return x && [x.name, x.image, x.avatar]; })) + ':' + mySeat;
        if (sig === rosterKey) return;
        rosterKey = sig;
        const who = p.players.map(function (x, s) {
            if (!x) return null;
            const w = avatarOf(x);
            return { name: x.name, img: w.img, bg: w.bg, style: s === p.host ? 'Host' : '' };
        });
        /* you always sit at the bottom: turn the table round your seat */
        const turn = mySeat >= 0 ? mySeat : 0;
        const n = p.players.length;
        T.setPlayers(who, mySeat, function (s) { return (s - turn + n) % n; });
    }

    /* an answer from the dealer: the table on screen (split tournaments), then the tournament */
    function take(r) {
        if (!r) return;
        onRow(r.at);
        onPublic(r.table);
    }

    /* one table's row of a split tournament */
    function onRow(row) {
        if (!active || !row || row.code !== code || row.kind !== 'table') return;
        lastNews = Date.now();
        if (rowVer[row.no] !== undefined && row.version <= rowVer[row.no]) return;
        rows[row.no] = row;
        rowVer[row.no] = row.version;
        if (tour && tour.split && row.no === viewTable + 1) {
            if (row.version >= version) clockOffset = row.now - Date.now();
            pub = tourView(tour);
            seatPlayers(pub);
            draw();
        }
    }

    function onPublic(p) {
        if (!active || !p || p.code !== code) return;
        lastNews = Date.now();
        if (p.version < version) return;
        const fresh = p.version > version;
        version = p.version;
        clockOffset = p.now - Date.now();
        if (p.kind === 'tournament') { tour = p; pub = tourView(p); }
        else { tour = null; pub = p; }
        seatPlayers(pub);
        tourPresence();
        if (tour) followTable();
        if (fresh) draw();
        /* split: the table on screen has no row yet (just moved, or just arrived): ask for it */
        if (tour && tour.split && viewTable >= 0 && !rows[viewTable + 1] && !rowAsked) {
            rowAsked = true;
            refresh().then(function () { rowAsked = false; });
        }
    }

    let rowAsked = false;

    /* players still in at table i (counted from the tournament, so it works split or not) */
    function seatedAt(p, i) { return p.entrants.filter(function (e) { return e && !e.place && e.table === i; }).length; }

    /* ---------------------------------------------------------
       Tournaments
       --------------------------------------------------------- */

    /* the tournament, seen as one table: yours, or the one you watch */
    function tourView(p) {
        const me = myEntrant >= 0 ? p.entrants[myEntrant] : null;
        /* split: each table's summary, with its own row when this page has it */
        const tables = p.split ? p.tables.map(function (x, i) {
            const row = rows[i + 1];
            return row ? Object.assign({}, row, { closed: x.closed || row.closed, final: x.final }) : x;
        }) : p.tables;
        let ti = -1;
        if (me && !me.place && me.table >= 0) ti = me.table;
        else if (pickedTable >= 0 && tables[pickedTable] && !tables[pickedTable].closed) ti = pickedTable;
        /* a watcher stays at the table it watches until that table closes (it doesn't jump whenever
           another table gets busier, and sixty watchers don't all switch channels at once) */
        else if (viewTable >= 0 && tables[viewTable] && !tables[viewTable].closed) ti = viewTable;
        else {
            /* the busiest open table */
            let best = -1;
            tables.forEach(function (Tb, i) {
                if (Tb.closed) return;
                if (best < 0 || seatedAt(p, i) > seatedAt(p, best)) best = i;
            });
            ti = best;
        }
        if (ti !== viewTable) {
            if (viewTable >= 0 && ti >= 0 && me && !me.place) {
                notice = { text: tables[ti].final ? 'You’re at the final table!' : 'You’ve been moved to Table ' + (ti + 1) + '.', until: Date.now() + 9000 };
                T.sound('turn', 0.5);
            }
            viewTable = ti;
            rosterKey = '';
            handShown = 0;
            logShown = 0;
            resultShown = 0;
            myCards = null;
            myHand = 0;
            T.clearLog();
            T.hush(1500);
        }
        mySeat = me && !me.place && !me.moving && me.table === ti ? me.seat : -1;
        const Tb = ti >= 0 ? tables[ti] : null;
        const nSeats = Tb && Tb.table ? Tb.table.seats.length : 6;
        const players = Array.from({ length: nSeats }, function (x, s) { return s; }).map(function (s) {
            const seat = Tb && Tb.table && Tb.table.seats[s];
            if (!seat) return null;
            const ei = Number(String(seat.id).slice(1));
            const e = p.entrants[ei];
            return e ? { name: e.name, avatar: e.avatar, image: e.image, whale: e.whale, sittingOut: e.sittingOut, pkey: 'e' + ei } : null;
        });
        return {
            code: p.code, version: p.version, now: p.now, status: p.status,
            settings: Object.assign({}, p.settings, { seats: nSeats }),
            host: -1, players: players,
            startedAt: p.startedAt, deadline: Tb ? Tb.deadline : 0, deadlineFrom: Tb ? Tb.deadlineFrom || 0 : 0,
            bankSeat: Tb && Tb.bankSeat !== undefined ? Tb.bankSeat : -1, resultAt: Tb ? Tb.resultAt : 0,
            clock: p.clock, wake: p.split ? (Tb && Tb.wake) || 0 : p.wake,
            levelMs: p.levelMs, turnMs: p.turnMs, table: Tb ? withPlaces(p, Tb.table) : null, tour: true
        };
    }

    /* a busted seat shows its place in the whole tournament, not just at this table */
    function withPlaces(p, table) {
        if (!table) return table;
        const v = JSON.parse(JSON.stringify(table));
        v.seats.forEach(function (seat) {
            if (!seat) return;
            const e = p.entrants[Number(String(seat.id).slice(1))];
            if (e && e.place) seat.place = e.place;
        });
        return v;
    }

    function entrantPic(e) {
        const w = avatarOf(e);
        return w.img;
    }

    function rosterItem(e, i, extra, out) {
        const li = document.createElement('li');
        if (i === myEntrant) li.className = 'is-me';
        if (out) li.classList.add('is-out');
        const img = document.createElement('img');
        img.src = entrantPic(e);
        img.alt = '';
        const name = document.createElement('span');
        name.className = 'Tn-name';
        name.textContent = e.name + (i === tour.host && tour.status === 'waiting' ? ' (host)' : '');
        li.append(img, name);
        if (extra) {
            const c = document.createElement('span');
            c.className = 'Tn-chips';
            c.textContent = extra;
            li.appendChild(c);
        }
        return li;
    }

    /* waiting for the start: who's signed up */
    function drawTourLobby() {
        const list = tour.entrants.map(function (e, i) { return e ? i : -1; }).filter(function (i) { return i >= 0; });
        const amHost = myEntrant >= 0 && tour.host === myEntrant;
        if (els.roomLabel) els.roomLabel.textContent = 'Tournament';
        T.render({ seats: [null, null, null, null, null, null], button: -1, hand: null }, {});
        T.hideControls();
        els.roomStart.hidden = !amHost;
        els.roomStart.disabled = list.length < 2;
        els.roomStart.textContent = 'Start the tournament';
        els.roomBack.hidden = true;
        els.roomLeave.hidden = myEntrant < 0;
        els.roomStatus.textContent = tour.status === 'closed' ? 'This tournament was closed.'
            : list.length + ' / ' + tour.settings.max + ' signed up · ' +
              (amHost ? (list.length < 2 ? 'waiting for at least one more player' : 'start whenever everyone’s in')
                      : 'waiting for the host to start');
        T.status(myEntrant < 0 ? 'Watching' : 'You’re in — waiting for the start');
        els.roomEdit.hidden = !amHost || tour.status !== 'waiting';
        els.tourney.hidden = false;
        els.tourneyLine.textContent = 'Tournament · up to ' + tour.settings.max + ' players at tables of up to ' + (list.length <= 6 ? 6 : 9) + ' · ' +
            fmt(structureOf(tour).chips) + ' chips each · last whale standing wins';
        showRules(tour);
        els.tourneyTables.textContent = '';
        els.tourneyList.textContent = '';
        list.forEach(function (i) { els.tourneyList.appendChild(rosterItem(tour.entrants[i], i, '', false)); });
    }

    /* playing (or over): where you are, the standings, the other tables */
    function drawTour(tick) {
        els.tourney.hidden = false;
        if (els.roomLabel) els.roomLabel.textContent = 'Tournament';
        const all = tour.entrants.map(function (e, i) { return e ? i : -1; }).filter(function (i) { return i >= 0; });
        const alive = all.filter(function (i) { return !tour.entrants[i].place || (tour.status === 'finished' && tour.entrants[i].place === 1); });
        const me = myEntrant >= 0 ? tour.entrants[myEntrant] : null;
        const Tb = viewTable >= 0 ? tour.tables[viewTable] : null;
        const ranked = alive.slice().sort(function (a, b) { return tour.entrants[b].stack - tour.entrants[a].stack; });
        let line = (Tb ? (Tb.final ? 'Final table' : 'Table ' + (viewTable + 1)) + ' · ' : '') +
            (tour.status === 'finished' ? 'tournament over' : alive.length + ' of ' + all.length + ' left');
        if (me && me.place && tour.status === 'playing') line += ' · you finished ' + ordinal(me.place) + ', now watching';
        else if (me && me.moving) line += ' · you’ll sit in at Table ' + (me.table + 1) + ' when its hand ends';
        else if (me && !me.place && tour.status === 'playing') {
            /* your rank by chips; level stacks (like at the start) don't get a rank */
            const mine = me.stack;
            const above = alive.filter(function (i) { return tour.entrants[i].stack > mine; }).length;
            const level = alive.every(function (i) { return tour.entrants[i].stack === mine; });
            if (!level) line += ' · you’re ' + (alive.some(function (i) { return i !== myEntrant && tour.entrants[i].stack === mine; }) ? 'joint ' : '') + ordinal(above + 1) + ' in chips';
        }
        if (notice && Date.now() < notice.until) line = notice.text + ' ' + line;
        else if (me && me.bust && !me.place) line += ' · you’re out of chips' + (me.bust.can && !me.bust.declined ? ' — rebuy?' : '');
        els.tourneyLine.textContent = line;
        if (tour.status === 'playing') {
            els.roomStatus.textContent = alive.length + ' of ' + all.length + ' whales still in' + (me && me.sittingOut && !me.place ? ' · you’re sitting out' : '') +
                (lateOpen(tour) && all.length < tour.settings.max ? ' · late registration open until level ' + tour.settings.structure.late + ' ends' : '');
        }
        if (tick) return;
        els.roomEdit.hidden = true;
        showRules(tour);

        if (me && me.place && tour.status === 'playing' && !outNoted) {
            outNoted = true;
            T.sound('lose', 0.4);
            T.status('You’re out in ' + ordinal(me.place) + ' place — watch the rest from any table');
        }

        /* felt colour: one per table, gold for the final */
        if (Tb) els.tableBox.setAttribute('data-felt', Tb.final ? 'final' : String((viewTable % 4) + 1));

        /* other tables: only to watch, once you're not playing */
        els.tourneyTables.textContent = '';
        const canPick = !me || !!me.place;
        const open = tour.tables.filter(function (x) { return !x.closed; });
        if (canPick && open.length > 1 && tour.status === 'playing') {
            tour.tables.forEach(function (x, i) {
                if (x.closed) return;
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'Btn';
                b.textContent = 'Table ' + (i + 1) + ' · ' + seatedAt(tour, i);
                b.setAttribute('aria-pressed', i === viewTable ? 'true' : 'false');
                b.addEventListener('click', function () {
                    pickedTable = i;
                    pub = tourView(tour);
                    seatPlayers(pub);
                    followTable();
                    draw();
                    if (tour.split && !rows[i + 1]) refresh();
                });
                els.tourneyTables.appendChild(b);
            });
        }

        /* standings: chips for those still in, places for the rest */
        els.tourneyList.textContent = '';
        ranked.forEach(function (i) {
            const e = tour.entrants[i];
            const extra = e.bust ? 'out of chips' + (e.bust.can && !e.bust.declined ? ' · rebuy?' : '')
                : fmt(e.stack) + (tour.status === 'playing' && e.table >= 0 ? ' · T' + (e.table + 1) : '');
            els.tourneyList.appendChild(rosterItem(e, i, extra, false));
        });
        all.filter(function (i) { return alive.indexOf(i) < 0; })
            .sort(function (a, b) { return tour.entrants[a].place - tour.entrants[b].place; })
            .forEach(function (i) { els.tourneyList.appendChild(rosterItem(tour.entrants[i], i, ordinal(tour.entrants[i].place), true)); });
    }

    function tourOver() {
        if (!els.over.hidden) return;
        const n = tour.entrants.filter(Boolean).length;
        const w = tour.winner >= 0 ? tour.entrants[tour.winner] : null;
        const me = myEntrant >= 0 ? tour.entrants[myEntrant] : null;
        if (me) T.sound(tour.winner === myEntrant ? 'win' : 'lose', 0.4);
        if (me && tour.winner === myEntrant) {
            els.overTitle.textContent = 'You win the tournament!';
            els.overText.textContent = 'Last whale standing out of ' + n + '.';
        } else if (me) {
            els.overTitle.textContent = 'You finished ' + ordinal(me.place) + ' of ' + n;
            els.overText.textContent = (w ? w.name + ' won the tournament.' : 'The tournament is over.');
        } else {
            els.overTitle.textContent = 'Tournament over';
            els.overText.textContent = (w ? w.name + ' won, ' : '') + 'out of ' + n + ' players.';
        }
        els.again.hidden = true;
        els.change.hidden = true;
        els.overLobby.hidden = false;
        els.over.hidden = false;
        T.status('Tournament over');
        forget(code);
    }

    function lobbyView(p) {
        return {
            seats: p.players.map(function (x) { return x ? { stack: p.settings.chips } : null; }),
            button: -1,
            hand: null
        };
    }

    function blindsText(p) {
        const t = p.table;
        const S = structureOf(p);
        if (!t) {
            T.blinds('Starting chips ' + fmt(S.chips) + ' · blinds start at ' +
                fmt(S.levels[0][0]) + '/' + fmt(S.levels[0][1]) + ', up every ' + Math.round(S.levelMs / 60000) + ' min');
            return;
        }
        const lv = t.hand ? t.hand.blinds : E.blinds(t);
        let tail = '';
        if (p.status === 'playing') {
            /* the same clock as the dealer's: start time minus pauses */
            const c = clockAt(p);
            if (c.paused) tail = ' · clock paused';
            else if (c.at.inBreak) tail = ' · break, back in ' + PS.clock(c.at.end - c.elapsed);
            else if (S.simple) {
                const next = (Math.floor(c.elapsed / p.levelMs) + 1) * p.levelMs;
                tail = ' · next level in ' + PS.clock(Math.max(0, next - c.elapsed));
            } else if (c.at.end !== Infinity) tail = ' · next level in ' + PS.clock(Math.max(0, c.at.end - c.elapsed));
            else tail = ' · last level';
        }
        T.blinds('Blinds ' + fmt(lv[0]) + '/' + fmt(lv[1]) + (lv[2] ? ' · ante ' + fmt(lv[2]) : '') + ' · hand ' + t.handNo + tail);
    }

    /* the table's settings card, in the room, for everyone */
    function showRules(p) {
        if (!LS) return;
        const waiting = p.status === 'waiting';
        const k = JSON.stringify([p.settings, headCount(p), waiting, advAsked, amHost()]);
        if (k === rulesKey) return;
        rulesKey = k;
        const auto = waiting && p.settings.adv && p.settings.adv.schedule === 'auto';
        const box = LS.card(els.roomRules, structureOf(p), 'online', {
            title: waiting ? 'The settings' : 'Table settings',
            folded: !waiting,
            open: waiting && amHost(),
            note: auto ? 'worked out for ' + headCount(p) + ' players; set at the start' : ''
        });
        if (advAsked && !p.settings.adv) {
            const w = document.createElement('p');
            w.className = 'Rules-warn';
            w.textContent = 'This copy of the lounge’s server doesn’t know the advanced settings yet, so the table uses the simple options.';
            box.prepend(w);
        }
    }

    /* tick: true when called by the clock (only times and the status move) */
    function draw(tick) {
        if (tour && (tour.status === 'waiting' || tour.status === 'closed')) {
            blindsText(pub);
            if (!tick) drawTourLobby();
            return;
        }
        if (tour && !pub.table) { blindsText(pub); drawTour(tick); return; }
        drawTable(tick);
        if (tour) drawTour(tick);
    }

    function drawTable(tick) {
        const p = pub;
        if (!p) return;
        const seated = p.players.filter(Boolean).length;
        const amHost = mySeat >= 0 && p.host === mySeat;
        const meP = mySeat >= 0 ? p.players[mySeat] : null;
        blindsText(p);

        if (p.status === 'waiting' || p.status === 'closed') {
            if (tick) return;
            T.render(lobbyView(p), {});
            T.hideControls();
            showRules(p);
            els.roomEdit.hidden = !amHost || p.status !== 'waiting';
            els.roomStart.hidden = !amHost;
            els.roomStart.disabled = seated < 2;
            els.roomBack.hidden = true;
            els.roomLeave.hidden = mySeat < 0;
            els.roomStatus.textContent = p.status === 'closed' ? 'This table was closed.'
                : seated + ' of ' + p.settings.seats + ' seats taken · ' +
                  (amHost ? (seated < 2 ? 'waiting for at least one more player' : 'start whenever you’re ready')
                          : 'waiting for the host to start');
            T.status(mySeat < 0 ? 'Watching' : 'Waiting for the game to start');
            return;
        }

        const v = JSON.parse(JSON.stringify(p.table));
        const h = v.hand;

        /* your own cards come from the server separately */
        if (h && mySeat >= 0 && h.dealt[mySeat]) {
            if (myHand === h.no && myCards) v.hand.holes[mySeat] = myCards;
            else if (!tick) fetchMyCards(h.no);
        }

        /* (in a tournament's first 16 s the pages are still saying they're open: nobody looks away yet) */
        const settling = !!tour && !!tour.startedAt && serverNow() - tour.startedAt < 16000;
        const away = p.players.map(function (x, s) { return !settling && !!x && !!present && !present[x.pkey || String(s)] && s !== mySeat; });
        const sittingOut = p.players.map(function (x) { return !!(x && x.sittingOut); });
        /* the bar runs from when this countdown started: the turn, or the time bank after it */
        const timer = h && !h.result && p.deadline ? { seat: h.toAct, endsAt: p.deadline - clockOffset, total: p.deadlineFrom ? p.deadline - p.deadlineFrom : p.turnMs } : null;
        const notes = p.players.map(function (x) { return x && x.bust ? (x.bust.can && !x.bust.declined ? 'rebuy?' : 'out of chips') : ''; });

        if (!tick) {
            const newHand = !!h && h.no !== handShown;
            if (newHand) {
                handShown = h.no;
                logShown = 0;
                T.log('Hand ' + h.no + ' · blinds ' + fmt(h.blinds[0]) + '/' + fmt(h.blinds[1]) + (h.blinds[2] ? ' · ante ' + fmt(h.blinds[2]) : ''), 'is-hand');
                T.say('');
            }
            if (h) {
                h.log.slice(logShown).forEach(T.entry);
                logShown = h.log.length;
            }
            T.render(v, { newHand: newHand, away: away, sittingOut: sittingOut, timer: timer, notes: notes });
            showRules(p);
            if (h && h.result && resultShown !== h.no) {
                resultShown = h.no;
                T.result(v);
            }
        }

        /* room bar */
        els.roomStart.hidden = true;
        els.roomEdit.hidden = true;
        els.roomLeave.hidden = true;
        els.roomBack.hidden = !(meP && meP.sittingOut && p.status === 'playing');
        const left = v.seats.filter(function (x) { return x && !x.out; }).length;
        els.roomStatus.textContent = p.status === 'finished' ? 'Game over'
            : left + ' whales still in' + (meP && meP.sittingOut ? ' · you’re sitting out' : '') +
              (lateOpen(p) && seated < p.settings.seats ? ' · late registration open until level ' + p.settings.structure.late + ' ends' : '');

        if (p.status === 'finished') {
            T.hideControls();
            if (!tick) gameOver(v);
            return;
        }

        /* between hands, held up by the host's pause or a break */
        const held = (!h || h.result) ? heldText(p) : '';

        if (tick) {
            /* keep the countdown in the status line honest */
            const secs = h && !h.result ? Math.max(0, Math.ceil((p.deadline - serverNow()) / 1000)) : 0;
            const banked = h && !h.result && p.bankSeat === h.toAct && h.toAct >= 0;
            if (h && !h.result && h.toAct !== mySeat && p.players[h.toAct]) {
                T.status(p.players[h.toAct].name + ' is thinking… ' + secs + 's' + (banked ? ' (time bank)' : ''));
            } else if (banked && h.toAct === mySeat) {
                T.status('Your turn — on your time bank: ' + secs + 's left');
            } else if (held && h && h.result && serverNow() > p.resultAt + (h.result.showdown ? SHOWDOWN_MS : RESULT_MS)) {
                T.status(held);
            }
            return;
        }

        if (held && h && h.result && serverNow() > p.resultAt + (h.result.showdown ? SHOWDOWN_MS : RESULT_MS)) {
            T.hideControls();
            T.status(held);
        } else if (meP && meP.sittingOut) {
            T.hideControls();
            T.status('You’re sitting out — press I’m back to play again');
        } else if (!(h && T.controls(v))) {
            if (!h) T.status('Dealing…');
            else if (h.result) T.status(h.result.showdown ? 'Showdown' : 'Hand over');
            else if (p.players[h.toAct]) T.status(p.players[h.toAct].name + ' is thinking…');
        }
    }

    /* why no hand is being dealt: the host paused, a break, or a rebuy answer */
    function heldText(p) {
        if (p.status !== 'playing') return '';
        const c = clockAt(p);
        if (c.paused) return 'Paused by the host — the next hand waits';
        if (c.at.inBreak) return 'Break — back in ' + PS.clock(c.at.end - c.elapsed) + ' with blinds ' + fmt(c.at.next[0]) + '/' + fmt(c.at.next[1]);
        const waitingOn = !tour && p.players.filter(function (x) { return x && x.bust && x.bust.can && !x.bust.declined; });
        const withChips = !tour && p.table ? p.table.seats.filter(function (x) { return x && !x.out && x.stack > 0; }).length : 2;
        if (waitingOn && waitingOn.length && withChips < 2) return 'Waiting for ' + waitingOn[0].name + ' to decide on a rebuy';
        return '';
    }

    /* 1st 2nd 3rd 4th … 11th 12th 13th … 21st 22nd 23rd (tournaments go up to 60th) */
    function ordinal(n) { const t = n % 100, u = n % 10; return n + (t >= 11 && t <= 13 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th'); }

    function gameOver(v) {
        if (tour) { tourOver(); return; }
        if (!els.over.hidden) return;
        const winner = v.winner !== undefined && pub.players[v.winner] ? pub.players[v.winner].name : '';
        const mine = mySeat >= 0 ? v.seats[mySeat] : null;
        if (mine) T.sound(v.winner === mySeat ? 'win' : 'lose', 0.4);
        if (mine && v.winner === mySeat) {
            els.overTitle.textContent = 'You win the Lounge!';
            els.overText.textContent = 'Last whale standing after ' + v.handNo + ' hands.';
        } else if (mine) {
            els.overTitle.textContent = 'You finished ' + ordinal(mine.place || 2);
            els.overText.textContent = (winner ? winner + ' won' : 'Game over') + ' after ' + v.handNo + ' hands.';
        } else {
            els.overTitle.textContent = 'Game over';
            els.overText.textContent = (winner ? winner + ' won' : 'The table is done') + ' after ' + v.handNo + ' hands.';
        }
        els.again.hidden = true;
        els.change.hidden = true;
        els.overLobby.hidden = false;
        els.over.hidden = false;
        T.status('Game over');
        forget(code);
    }

    /* ---------------------------------------------------------
       Wiring
       --------------------------------------------------------- */

    els.tabPractice.addEventListener('click', showPractice);
    els.tabOnline.addEventListener('click', showOnline);
    els.hostGo.addEventListener('click', host);
    els.hostSeats.addEventListener('change', function () {
        els.hostGo.textContent = els.hostSeats.value === 'tournament' ? 'Open the tournament' : 'Open the table';
        if (hostAdv) hostAdv.refresh();
    });
    els.hostCancel.addEventListener('click', function () {
        endEdit();
        els.lounge.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    els.roomEdit.addEventListener('click', startEdit);
    els.linkWatch.addEventListener('click', function () {
        const c = cleanCode(els.joinCode.value);
        if (c.length === 6) { say(''); watch(c); }
    });
    els.joinGo.addEventListener('click', function () { join(); });
    els.joinCode.addEventListener('input', function () { els.joinCode.value = cleanCode(els.joinCode.value); });
    els.roomCopy.addEventListener('click', function () {
        const done = function () { els.roomCopy.textContent = 'Copied!'; setTimeout(function () { els.roomCopy.textContent = 'Copy link'; }, 1500); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(els.roomLink.value).then(done, function () { els.roomLink.select(); });
        else { els.roomLink.select(); }
    });
    els.roomStart.addEventListener('click', async function () {
        endEdit();
        els.roomStart.disabled = true;
        try { take(await api('start', { code: code, key: key })); }
        catch (e) { els.roomStatus.textContent = e.message; els.roomStart.disabled = false; }
    });
    els.roomBack.addEventListener('click', async function () {
        try { take(await api('back', { code: code, key: key })); }
        catch (e) { T.status(e.message); }
    });
    els.roomLeave.addEventListener('click', async function () {
        if (key && pub && pub.status === 'waiting') {
            /* (a tournament waiting for its start counts too) */
            try { await api('leave', { code: code, key: key }); } catch (e) { /* leaving anyway */ }
            forget(code);
        }
        backToLobby();
    });
    els.overLobby.addEventListener('click', backToLobby);

    /* for tests: ?sandbox exposes what this page knows */
    if (params.has('sandbox')) {
        window.LoungeOnlineTest = {
            pub: function () { return pub; },
            tour: function () { return tour; },
            seat: function () { return mySeat; },
            entrant: function () { return myEntrant; },
            view: function () { return viewTable; },
            feed: function () { return { table: tableFeed, live: feedLive, tourOk: typeof tourFeedOk === 'undefined' ? null : tourFeedOk }; },
            api: API
        };
    }

    loadProfile();

    const linked = cleanCode(params.get('table'));
    if (linked.length === 6) fromLink(linked);
})();
