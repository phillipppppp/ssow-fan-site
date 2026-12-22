/* ============================================================
   whale-2048-admin.js — run Whale 2048's contests, no code needed
   (whale-2048-admin.html).

   Private: linked from nowhere and marked noindex. Until someone signs
   in it shows only the sign-in box.

   The password is the W2048_CONTEST_PASSWORD secret on Whale-road, for
   contests only: it opens nothing else on the site. It's sent once and
   never kept; the function answers with a pass that lasts 2 hours, which
   this tab keeps (sessionStorage) and sends with every admin_* action.

   Names are always shown with textContent. The replay plays a game's
   moves with the same whale-2048-sim.js the page and the server use.
   ?backend=local talks to tools/dev-2048.ts on localhost:8789.
   ============================================================ */
(function () {
    'use strict';

    const $ = function (id) { return document.getElementById(id); };
    const Sim = window.Whale2048;
    const Art = window.Whale2048Art;
    const STORE = 'ssow-2048-contest-admin';
    const DAY = 86400000;
    const LINE = 20000;                 // where the review line starts out
    const REASONS = {
        'fast-forward': 'Too fast overall', burst: 'Too fast', rhythm: 'Too regular',
        clock: 'Times don’t add up', pace: 'Faster than a hand can go'
    };
    const IMAGE_SAFE = /^https:\/\/([a-z0-9-]+\.)*(seadn\.io|opensea\.io|openseauserdata\.com)\//;

    const params = new URLSearchParams(location.search);
    const cfg = window.WHALE_ROAD_CONFIG || {};
    const api = params.get('backend') === 'local' ? 'http://localhost:' + (/^\d{4,5}$/.test(params.get('port') || '') ? params.get('port') : '8789')
        : cfg.supabaseUrl ? cfg.supabaseUrl.replace(/\/+$/, '') + '/functions/v1/whale-2048?forceFunctionRegion=ap-northeast-1' : '';   // next to the database (Tokyo)

    let session = readSession();        // { pass, expires } for this tab
    let contests = [];
    let editing = null;                 // the contest being edited, or null for a new one
    let serverNow = Date.now();
    const offsets = { review: 0, shown: 0, decided: 0 };
    const tokens = { contests: 0, review: 0, shown: 0, decided: 0, replay: 0 };   // a slow reply never paints over a newer one

    /* ---------- the pass, for this tab only ---------- */

    function readSession() {
        try {
            const s = JSON.parse(sessionStorage.getItem(STORE) || 'null');
            return s && typeof s.pass === 'string' ? s : null;
        } catch (e) { return null; }
    }
    function keepSession(s) {
        session = s;
        try {
            if (s) sessionStorage.setItem(STORE, JSON.stringify(s));
            else sessionStorage.removeItem(STORE);
        } catch (e) { /* private mode: this page view only */ }
    }

    /* ---------- the server ---------- */

    async function call(body) {
        if (!api) throw new Error('The game server isn’t set up.');
        const ctl = new AbortController();
        const timer = setTimeout(function () { ctl.abort(); }, 15000);
        let res;
        try {
            res = await fetch(api, {
                method: 'POST',
                headers: { 'content-type': 'text/plain;charset=UTF-8' },
                body: JSON.stringify(body),
                cache: 'no-store',
                credentials: 'omit',
                referrerPolicy: 'no-referrer',
                signal: ctl.signal
            });
        } catch (e) {
            throw new Error('Can’t reach the server right now.');
        } finally {
            clearTimeout(timer);
        }
        const data = await res.json().catch(function () { return null; });
        if (!res.ok || !data) {
            const err = new Error((data && data.error) || 'Something went wrong.');
            err.status = res.status;
            throw err;
        }
        return data;
    }

    async function admin(action, body) {
        if (!session) { signedOut(''); throw new Error('Please sign in again.'); }
        try {
            return await call(Object.assign({ action: action, pass: session.pass }, body || {}));
        } catch (e) {
            if (e.status === 401 || e.status === 503) signedOut(e.message);
            throw e;
        }
    }

    /* ---------- small helpers ---------- */

    function el(tag, cls, text) {
        const n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined && text !== null) n.textContent = text;
        return n;
    }
    function button(text, onClick, cls) {
        const b = el('button', 'Btn' + (cls ? ' ' + cls : ''), text);
        b.type = 'button';
        b.addEventListener('click', onClick);
        return b;
    }
    function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
    function plural(n, one, many) { return fmt(n) + ' ' + (n === 1 ? one : many); }
    function say(text) { $('say').textContent = text || ''; }

    /* "Mon 4 Jan, 20:00", in a time zone (this device's when left out) */
    function when(t, zone) {
        const p = {};
        new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zone })
            .formatToParts(new Date(t)).forEach(function (x) { p[x.type] = x.value; });
        return p.weekday + ' ' + p.day + ' ' + p.month + ', ' + p.hour + ':' + p.minute;
    }
    function lasts(ms) {
        if (ms < 60000) return plural(Math.max(0, Math.round(ms / 1000)), 'second', 'seconds');
        const m = Math.max(0, Math.round(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor(m / 60) % 24;
        return [d ? plural(d, 'day', 'days') : '', h ? plural(h, 'hour', 'hours') : '', m % 60 || !m ? plural(m % 60, 'minute', 'minutes') : ''].filter(Boolean).join(' ');
    }

    /* a two-step button: it asks, then does */
    function asking(holder, label, question, yes, act) {
        return button(label, function () {
            const old = holder.querySelector('.Wa-confirm');
            if (old) old.remove();
            const box = el('div', 'Wa-confirm');
            box.appendChild(el('p', 'Wa-sure', question));
            const row = el('div', 'Wa-form-actions');
            const go = button(yes, function () { go.disabled = true; act().finally(function () { go.disabled = false; }); }, 'Btn--primary');
            row.appendChild(go);
            row.appendChild(button('No', function () { box.remove(); }));
            box.appendChild(row);
            holder.appendChild(box);
            go.focus();
        });
    }

    /* ---------- signing in and out ---------- */

    $('signForm').addEventListener('submit', async function (e) {
        e.preventDefault();
        const box = $('pw');
        const pw = box.value;
        if (!pw) { $('signSay').textContent = 'Type the password first.'; box.focus(); return; }
        $('signBtn').disabled = true;
        $('signSay').textContent = 'Signing in…';
        try {
            const r = await call({ action: 'admin_login', password: pw });
            keepSession({ pass: r.pass, expires: r.expires });
            $('signSay').textContent = '';
            signedIn();
        } catch (err) {
            $('signSay').textContent = err.message;
            box.focus();
        } finally {
            box.value = '';
            $('signBtn').disabled = false;
        }
    });

    function signedIn() {
        $('signin').hidden = true;
        $('admin').hidden = false;
        say('');
        fillForm(null);
        show('contests');
    }

    function signedOut(message) {
        keepSession(null);
        Object.keys(tokens).forEach(function (k) { tokens[k]++; });
        ['contestList', 'reviewList', 'shownList', 'decidedList', 'reviewCount', 'shownCount', 'decidedCount', 'shownContest'].forEach(function (id) { $(id).textContent = ''; });
        contests = [];
        closeReplay();
        countWaiting();
        $('admin').hidden = true;
        $('signin').hidden = false;
        $('signSay').textContent = message || '';
        $('pw').value = '';
    }
    $('signOut').addEventListener('click', function () { signedOut(''); $('pw').focus(); });

    /* ---------- tabs ---------- */

    const TABS = [['contests', 'tabContests'], ['review', 'tabReview'], ['shown', 'tabShown'], ['decided', 'tabDecided']];
    function show(which) {
        TABS.forEach(function (x) {
            $(x[0]).hidden = x[0] !== which;
            $(x[1]).setAttribute('aria-pressed', String(x[0] === which));
        });
        say('');
        closeReplay();
        loadContests();
        if (which !== 'contests') loadScores(which, false);
    }
    TABS.forEach(function (x) { $(x[1]).addEventListener('click', function () { show(x[0]); }); });

    function countWaiting() {
        const n = contests.reduce(function (a, c) { return a + (c.state === 'cancelled' ? 0 : c.held); }, 0);
        $('tabReview').textContent = 'To review' + (n ? ' (' + n + ')' : '');
    }

    /* ---------- contests ---------- */

    /* datetime-local speaks this device's time, without saying which zone */
    function toBox(t) {
        const d = new Date(t);
        return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    }
    function fromBox(id) { const v = $(id).value; return v ? new Date(v).getTime() : NaN; }

    function showUtc() {
        const a = editing && editing.state === 'running' ? Date.parse(editing.startsAt) : fromBox('cStart'), b = fromBox('cEnd');
        $('cStartUtc').textContent = isFinite(a) ? '= ' + when(a, 'UTC') + ' UTC' : '';
        $('cEndUtc').textContent = isFinite(b) ? '= ' + when(b, 'UTC') + ' UTC' + (isFinite(a) && b > a ? ', ' + lasts(b - a) + ' long' : '') : '';
    }

    /* the form for a new contest (c null, or one to copy a week later) or a change to one */
    function fillForm(c, copy) {
        editing = c && !copy ? c : null;
        const hour = Math.ceil(Date.now() / 3600000) * 3600000;
        let a = c ? Date.parse(c.startsAt) : hour;
        let b = c ? Date.parse(c.endsAt) : hour + 7 * DAY;
        if (copy) {
            /* a week on by the calendar, so 20:00 stays 20:00 when the clocks change */
            const week = function (t) { const d = new Date(t); d.setDate(d.getDate() + 7); return d.getTime(); };
            do { a = week(a); b = week(b); } while (a < Date.now());
        }
        $('cName').value = c ? c.name : '';
        $('cStart').value = toBox(a);
        $('cEnd').value = toBox(b);
        $('cLine').value = c ? c.reviewAt : LINE;
        const started = !!editing && editing.state === 'running';
        $('cStart').disabled = started;
        $('cNow').hidden = started;
        $('formTitle').textContent = editing ? 'Edit “' + c.name + '”' : 'New contest';
        $('cSave').textContent = editing ? 'Save changes' : 'Create contest';
        $('cStop').hidden = !editing;
        $('cSay').textContent = '';
        showUtc();
        if (c) { $('contestForm').scrollIntoView({ block: 'start' }); $('cName').focus({ preventScroll: true }); }
    }
    ['cStart', 'cEnd'].forEach(function (id) { $(id).addEventListener('input', showUtc); });
    $('cStop').addEventListener('click', function () { fillForm(null); });
    $('cNow').addEventListener('click', function () {
        const long = fromBox('cEnd') - fromBox('cStart');
        const t = Math.floor(Date.now() / 60000) * 60000;
        $('cStart').value = toBox(t);
        $('cEnd').value = toBox(t + (long > 0 ? long : 7 * DAY));
        showUtc();
    });

    $('contestForm').addEventListener('submit', async function (e) {
        e.preventDefault();
        const a = fromBox('cStart'), b = fromBox('cEnd');
        if (!isFinite(a) || !isFinite(b)) { $('cSay').textContent = 'Pick a start and an end.'; return; }
        const was = editing;
        $('cSave').disabled = true;
        $('cSay').textContent = 'Saving…';
        try {
            const r = await admin('admin_contest_put', {
                id: was ? was.id : undefined, name: $('cName').value,
                /* a time that wasn't touched goes back exactly as it was */
                startsAt: was && (was.state === 'running' || toBox(Date.parse(was.startsAt)) === $('cStart').value) ? was.startsAt : new Date(a).toISOString(),
                endsAt: was && toBox(Date.parse(was.endsAt)) === $('cEnd').value ? was.endsAt : new Date(b).toISOString(),
                reviewAt: Number($('cLine').value)
            });
            fillForm(null);
            $('cSay').textContent = was ? 'Saved.' : 'Created.';
            await loadContests();
            if (!was) $('cSay').textContent = created(r.id);
        } catch (err) {
            $('cSay').textContent = err.message;
        } finally {
            $('cSave').disabled = false;
        }
    });

    /* where players see a new contest: the page shows one at a time, and names the next */
    function created(id) {
        const open = contests.filter(function (c) { return c.state === 'running' || c.state === 'upcoming'; })
            .sort(function (a, b) { return Date.parse(a.startsAt) - Date.parse(b.startsAt); });
        const at = open.findIndex(function (c) { return c.id === id; });
        if (at < 0) return 'Created.';
        if (at === 0) return 'Created. It’s on the Whale 2048 page now.';
        if (at === 1 && open[0].state === 'running') return 'Created. The Whale 2048 page says it’s next, and shows it when the one before it ends.';
        return 'Created. The Whale 2048 page shows it when the ones before it are over.';
    }

    async function loadContests() {
        const my = ++tokens.contests;
        let r;
        try { r = await admin('admin_contests'); } catch (e) { if (session) say('Couldn’t load the contests: ' + e.message); return; }
        if (my !== tokens.contests) return;
        serverNow = r.now;
        contests = r.contests;
        countWaiting();
        const list = $('contestList');
        list.textContent = '';
        if (!contests.length) list.appendChild(el('li', 'Wa-item is-empty', 'No contests yet. Make the first one above.'));
        contests.forEach(function (c) { list.appendChild(contestRow(c)); });
        const pick = $('shownContest'), had = pick.value;
        pick.textContent = '';
        contests.filter(function (c) { return c.state === 'running' || c.state === 'ended'; }).forEach(function (c) {
            const o = el('option', '', c.name + ' (' + c.state + ')');
            o.value = c.id;
            pick.appendChild(o);
        });
        if (had && contests.some(function (c) { return c.id === had; })) pick.value = had;
        return true;
    }

    const STATES = { upcoming: 'Upcoming', running: 'Running', ended: 'Ended', cancelled: 'Cancelled' };
    function contestRow(c) {
        const li = el('li', 'Wa-item' + (c.state === 'ended' || c.state === 'cancelled' ? ' is-done' : ''));
        const chips = el('div', 'Wa-chips');
        chips.appendChild(el('span', 'Wa-chip' + (c.state === 'running' ? ' is-running' : c.state === 'upcoming' ? '' : ' is-off'), STATES[c.state]));
        if (c.held && c.state !== 'cancelled') chips.appendChild(el('span', 'Wa-chip is-flag', plural(c.held, 'score', 'scores') + ' to review'));
        li.appendChild(chips);
        li.appendChild(el('p', 'Co-name', c.name));
        const times = el('div', 'Co-times');
        times.appendChild(el('span', '', when(c.startsAt) + ' – ' + when(c.endsAt) + ' your time'));
        times.appendChild(el('span', '', when(c.startsAt, 'UTC') + ' – ' + when(c.endsAt, 'UTC') + ' UTC'));
        li.appendChild(times);
        li.appendChild(el('p', 'Wa-meta', plural(c.players, 'player', 'players') + ' · review line ' + fmt(c.reviewAt)));
        const acts = el('div', 'Wa-actions');
        if (c.state === 'upcoming' || c.state === 'running') acts.appendChild(button('Edit', function () { fillForm(c); }));
        if (c.state === 'running') {
            acts.appendChild(asking(li, 'End now', 'End “' + c.name + '” now? The scores so far stay, and it can’t be started again.', 'Yes, end it', function () { return change('admin_contest_end', c, 'Ended.'); }));
        }
        if (c.state === 'upcoming' || c.state === 'running') {
            acts.appendChild(asking(li, 'Cancel contest', 'Cancel “' + c.name + '”? It and its board go off the game page for good. The all-time board keeps every score.', 'Yes, cancel it', function () { return change('admin_contest_cancel', c, 'Cancelled.'); }));
        }
        acts.appendChild(button('Same time next week', function () { fillForm(c, true); }));
        li.appendChild(acts);
        return li;
    }
    async function change(action, c, done) {
        try {
            await admin(action, { id: c.id });
            if (editing && editing.id === c.id) fillForm(null);
            await loadContests();
            say(done);
        } catch (e) { if (session) say(e.message); }
    }

    /* ---------- scores: to review, on the board, decided ---------- */

    const STATUS_OF = { review: 'held', shown: 'shown', decided: 'decided' };
    async function loadScores(which, more) {
        const my = ++tokens[which];
        const body = { status: STATUS_OF[which], offset: more ? offsets[which] : 0 };
        const list = $(which + 'List');
        if (which === 'shown') {
            if (!$('shownContest').options.length) await loadContests();
            if (my !== tokens[which]) return;
            if (!$('shownContest').value) { $('shownCount').textContent = 'No contest has started yet.'; list.textContent = ''; return; }
            body.contest = $('shownContest').value;
        }
        let r;
        try { r = await admin('admin_review', body); } catch (e) { if (session) say('Couldn’t load the list: ' + e.message); return; }
        if (my !== tokens[which]) return;
        serverNow = r.now;
        if (!more) list.textContent = '';
        r.rows.forEach(function (x) { list.appendChild(scoreRow(x)); });
        offsets[which] = body.offset + r.rows.length;
        $(which + 'More').hidden = offsets[which] >= r.total;
        $(which + 'Count').textContent = which === 'review' ? (r.total ? plural(r.total, 'score waits', 'scores wait') + ' for you, highest first.' : 'Nothing to review.')
            : which === 'shown' ? (r.total ? plural(r.total, 'game', 'games') + ' on this board. A player’s best one counts.' : 'Nobody is on this board yet.')
            : (r.total ? plural(r.total, 'decision', 'decisions') + ', latest first.' : 'Nothing decided yet.');
    }
    ['review', 'shown', 'decided'].forEach(function (w) { $(w + 'More').addEventListener('click', function () { loadScores(w, true); }); });
    $('shownContest').addEventListener('change', function () { loadScores('shown', false); });

    function picture(x) {
        const img = el('img', 'En-pic');
        img.alt = '';
        img.width = 48;
        img.height = 48;
        const v = x.avatar && x.avatar.kind === 'alt' ? Number(x.avatar.v) : NaN;
        img.src = v >= 0 && v <= 5 ? 'images/pfp/whale-' + Math.floor(v) + '.svg' : typeof x.image === 'string' && IMAGE_SAFE.test(x.image) ? x.image : 'images/pfp/whale-0.svg';
        return img;
    }

    function scoreRow(x) {
        const li = el('li', 'Wa-item');
        const chips = el('div', 'Wa-chips');
        const why = x.why || {};
        (why.reasons || []).forEach(function (r) { chips.appendChild(el('span', 'Wa-chip is-flag', REASONS[r] || r)); });
        if (why.line) chips.appendChild(el('span', 'Wa-chip', 'Very high score'));
        if (why.grew) chips.appendChild(el('span', 'Wa-chip', 'Grew after you approved it'));
        if (x.playing) chips.appendChild(el('span', 'Wa-chip is-today', 'Still playing'));
        if (x.out) chips.appendChild(el('span', 'Wa-chip is-off', 'Disqualified'));
        li.appendChild(chips);

        const top = el('div', 'En-top');
        top.appendChild(picture(x));
        const who = el('div', 'En-who');
        who.appendChild(el('p', 'Wa-pname', x.name || 'No name yet'));
        who.appendChild(el('p', 'Wa-meta', x.contestName));
        top.appendChild(who);
        top.appendChild(el('span', 'En-score', fmt(x.score)));
        li.appendChild(top);
        const pace = x.moves ? Math.round(x.playedMs / x.moves / 100) / 10 : 0;
        li.appendChild(el('p', 'Wa-meta', 'Best creature: ' + Art.nameOf(x.top) + ' · ' + plural(x.moves, 'move', 'moves') + ' in ' + lasts(x.playedMs) + ' (' + pace + ' s a move) · last saved ' + when(x.savedAt)));

        const status = el('p', 'Wa-status');
        status.setAttribute('role', 'status');
        const acts = el('div', 'Wa-actions');
        li.appendChild(status);
        li.appendChild(acts);

        const NOW = { approved: 'Approved: on the board.', rejected: 'Kept off the contest board.', held: 'Waiting for you.', ok: '' };
        async function act(action, body, to, text) {
            Array.from(acts.children).forEach(function (b) { b.disabled = true; });
            status.textContent = 'Saving…';
            try {
                await admin(action, Object.assign({ contest: x.contest }, body));
                x.status = to;
                draw();
                status.textContent = text || NOW[to];
                loadContests();
            } catch (e) {
                Array.from(acts.children).forEach(function (b) { b.disabled = false; });
                status.textContent = e.message;
            }
        }
        const decide = function (to) { return function () { return act('admin_decide', { run: x.run, status: to, score: x.score }, to); }; };

        function draw() {
            const old = li.querySelector('.Wa-confirm');
            if (old) old.remove();
            acts.textContent = '';
            status.textContent = NOW[x.status] || '';
            li.classList.toggle('is-approved', x.status === 'approved');
            li.classList.toggle('is-done', x.status === 'rejected');
            const watch = button('Watch the game', function () { openReplay(x, watch); });
            acts.appendChild(watch);
            if (x.out) {
                acts.appendChild(button('Let them back in', function () { x.out = false; act('admin_disqualify', { player: x.player, out: false }, 'held', 'They’re back in. Their games wait for a review.'); }));
                return;
            }
            if (x.status === 'held') {
                acts.appendChild(button('Approve', decide('approved'), 'Btn--primary'));
                acts.appendChild(button('Reject', decide('rejected')));
            } else if (x.status === 'ok') {
                acts.appendChild(button('Take off the board', decide('rejected')));
            } else {
                acts.appendChild(button('Undo', decide('held')));
            }
            acts.appendChild(asking(li, 'Disqualify', 'Keep all of this player’s games off “' + x.contestName + '”, later ones too? The all-time board doesn’t change, and you can undo it.', 'Yes, disqualify', function () {
                x.out = true;
                return act('admin_disqualify', { player: x.player, out: true }, 'rejected', 'Disqualified from this contest.');
            }));
        }
        draw();
        return li;
    }

    /* ---------- the replay ---------- */

    let rp = null;                      // { states, gaps, at, speed, timer, from }
    const SPEEDS = [1, 4, 16];

    SPEEDS.forEach(function (s) {
        const b = el('button', 'Wa-tab', s + '×');
        b.type = 'button';
        b.addEventListener('click', function () { if (rp) { rp.speed = s; showSpeed(); } });
        $('rpSpeed').appendChild(b);
    });
    function showSpeed() { Array.from($('rpSpeed').children).forEach(function (b, i) { b.setAttribute('aria-pressed', String(!!rp && SPEEDS[i] === rp.speed)); }); }

    for (let i = 0; i < 16; i++) $('rpBoard').appendChild(el('div', 'Rp-cell'));

    async function openReplay(x, from) {
        const my = ++tokens.replay;
        say('Loading the game…');
        let r;
        try { r = await admin('admin_replay', { contest: x.contest, run: x.run }); } catch (e) { if (session) say(e.message); return; }
        if (my !== tokens.replay) return;
        say('');
        closeReplay();
        const draw = function (i) { return r.tiles[i]; };
        const states = [{ st: Sim.startDeck(draw), new: -1 }];
        for (let i = 0; i < r.moves.length; i++) {
            const m = Sim.move(states[i].st, r.moves[i], draw);
            states.push({ st: m.state, new: m.spawn ? m.spawn.at : -1 });
        }
        rp = { states: states, gaps: r.gaps, at: 0, speed: 1, timer: 0, from: from };
        const end = states[states.length - 1].st.score;
        const sorted = r.gaps.slice().sort(function (a, b) { return a - b; });
        $('rpTitle').textContent = (x.name || 'No name yet') + ': ' + fmt(r.score);
        $('rpNote').textContent = (end === r.score ? 'Played back, the moves make the same score.' : 'Played back, the moves make ' + fmt(end) + ', not ' + fmt(r.score) + '. Tell whoever looks after the site.') +
            (sorted.length ? ' Quickest move: ' + (sorted[0] / 1000).toFixed(2) + ' s. Usual move: ' + (sorted[Math.floor(sorted.length / 2)] / 1000).toFixed(2) + ' s.' : '');
        $('rpSlide').max = r.moves.length;
        $('replay').hidden = false;
        showSpeed();
        goTo(0);
        $('replay').scrollIntoView({ block: 'start' });
        $('rpTitle').focus({ preventScroll: true });
    }

    function closeReplay() {
        if (!rp) return;
        const from = rp.from;
        pause();
        rp = null;
        $('replay').hidden = true;
        if (from && from.isConnected) from.focus();
    }

    function goTo(i) {
        if (!rp) return;
        rp.at = Math.max(0, Math.min(rp.states.length - 1, i));
        const s = rp.states[rp.at];
        Array.from($('rpBoard').children).forEach(function (c, at) {
            const e = s.st.b[at];
            if (Number(c.dataset.e || 0) !== e) {
                c.textContent = '';
                c.dataset.e = e;
                c.className = 'Rp-cell' + (e ? ' is-full' : '');
                if (e) {
                    c.style.setProperty('--tile', Art.tileOf(e));
                    c.appendChild(Art.icon(e, 'Rp-art'));
                    c.appendChild(el('span', 'Rp-n', fmt(Art.valueOf(e))));
                }
            }
            c.classList.toggle('is-new', at === s.new);
        });
        $('rpScore').textContent = fmt(s.st.score);
        $('rpWhere').textContent = 'Move ' + rp.at + ' of ' + (rp.states.length - 1) + (rp.at && rp.gaps[rp.at - 1] !== undefined ? ', after ' + (rp.gaps[rp.at - 1] / 1000).toFixed(2) + ' s' : '');
        $('rpSlide').value = rp.at;
        if (rp.at >= rp.states.length - 1) pause();
    }

    /* 1× is the player's own pace, with long waits cut to 2 seconds */
    function next() {
        if (!rp) return;
        const g = rp.gaps[rp.at];
        rp.timer = setTimeout(function () { if (!rp) return; goTo(rp.at + 1); if (rp.timer) next(); }, Math.max(16, Math.min(2000, g === undefined ? 300 : g) / rp.speed));
    }
    function pause() { if (rp && rp.timer) { clearTimeout(rp.timer); rp.timer = 0; } $('rpPlay').textContent = 'Play'; }

    $('rpPlay').addEventListener('click', function () {
        if (!rp) return;
        if (rp.timer) { pause(); return; }
        if (rp.at >= rp.states.length - 1) goTo(0);
        if (rp.states.length < 2) return;
        $('rpPlay').textContent = 'Pause';
        next();
    });
    $('rpNext').addEventListener('click', function () { if (rp) { pause(); goTo(rp.at + 1); } });
    $('rpPrev').addEventListener('click', function () { if (rp) { pause(); goTo(rp.at - 1); } });
    $('rpSlide').addEventListener('input', function () { if (rp) { pause(); goTo(Number($('rpSlide').value)); } });
    $('rpClose').addEventListener('click', closeReplay);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && rp) { e.preventDefault(); closeReplay(); } });

    /* ---------- start ---------- */

    Art.ensure();
    if (session) signedIn();
})();
