/* ============================================================
   Whale 2048 — the page.

   The rules live in whale-2048-sim.js (shared with the server),
   the creatures in whale-2048-art.js, the sounds in
   whale-2048-sound.js, and "your whale" in poker-avatar.js (shared
   with the Cigar Lounge). This file is the board, the input, the
   animations, and talking to the whale-2048 function.

   Scores can't be typed in, only played: the server hands out the
   new tiles, 32 at a time, the page keeps the list of moves and how
   long each took, and the server replays them to get the score (see
   the function's notes). The page asks for more tiles well before it
   runs out; if they don't come in time, the board waits for them.
   If the server can't be reached at the start, the game still plays,
   offline, with tiles made here; it just can't go on the board.

   Kept in this browser: the game in progress (so a reload carries
   on), your best score, your sound setting, and a random player key
   that owns your name on the board.
   ============================================================ */

(function () {
    'use strict';

    const Sim = window.Whale2048;
    const Art = window.Whale2048Art;
    const Snd = window.W2048Sound;
    const Av = window.LoungeAvatar;
    const $ = function (id) { return document.getElementById(id); };

    const params = new URLSearchParams(window.location.search);
    const CONFIG = window.WHALE_ROAD_CONFIG || {};
    const BACKEND = params.get('backend');
    /* the function runs next to the database (Tokyo): several short trips there beat one from afar */
    const API = BACKEND === 'local' ? 'http://localhost:' + (/^\d{4,5}$/.test(params.get('port') || '') ? params.get('port') : '8789')
        : BACKEND === 'none' ? ''
        : (CONFIG.supabaseUrl ? CONFIG.supabaseUrl + '/functions/v1/whale-2048?forceFunctionRegion=ap-northeast-1' : '');
    /* tests only: lets a test lay out a board. Such games are never sent anywhere. */
    const SANDBOX = params.has('sandbox');

    const STORE = { game: 'ssow-2048-game', best: 'ssow-2048-best', top: 'ssow-2048-top', key: 'ssow-2048-key', name: 'ssow-2048-name' };
    const REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const SLIDE_MS = REDUCED ? 0 : 110;            /* keep in step with --slide in whale-2048.css */
    const MAX_GAP_MS = 600000;
    const LOW = 16;                                /* ask for more tiles when this few are left */
    const RETRY_S = [1, 2, 4, 8, 15];
    const MIN = 60000;
    const IDLE_MS = 30 * MIN;                      /* the server ends a game after this long without a save */
    const PFP_SAFE = /^images\/pfp\/whale-[0-5]\.svg$/;
    const IMAGE_SAFE = /^https:\/\/([a-z0-9-]+\.)*(seadn\.io|opensea\.io|openseauserdata\.com)\//;

    const els = {
        score: $('score'), best: $('best'), scorePop: $('scorePop'), newGame: $('newGame'), mute: $('mute'),
        board: $('board'), grid: $('grid'), tiles: $('tiles'), wait: $('wait'), discover: $('discover'),
        overlay: $('overlay'), overArt: $('overArt'), overTitle: $('overTitle'), overText: $('overText'), overNet: $('overNet'),
        keepGoing: $('keepGoing'), overNew: $('overNew'), overName: $('overName'),
        net: $('net'), lbList: $('lbList'), lbEmpty: $('lbEmpty'), lbYou: $('lbYou'),
        lbTabs: $('lbTabs'), tabContest: $('tabContest'), tabAll: $('tabAll'), lbContest: $('lbContest'), lbAll: $('lbAll'),
        cName: $('cName'), cState: $('cState'), cLocal: $('cLocal'), cUtc: $('cUtc'), cList: $('cList'), cEmpty: $('cEmpty'),
        cYou: $('cYou'), cHeld: $('cHeld'), cNext: $('cNext'),
        nameForm: $('nameForm'), name: $('w2Name'), nameSave: $('nameSave'), nameStatus: $('nameStatus'),
        ladder: $('ladder'), announce: $('announce'), cells: document.querySelector('.Board-cells')
    };
    if (!els.board || !Sim || !Art) return;

    /* ---------- small helpers ---------- */

    function read(k, fallback) {
        try { const v = window.localStorage.getItem(k); return v === null ? fallback : JSON.parse(v); } catch (e) { return fallback; }
    }
    function write(k, v) {
        try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: fine */ }
    }
    function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
    function play(name, delay, arg) { if (Snd) Snd.play(name, delay, arg); }
    function announce(text) { els.announce.textContent = text; }

    function randomHex(bytes) {
        const a = new Uint8Array(bytes);
        window.crypto.getRandomValues(a);
        return Array.from(a, function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    }

    /* the key that owns your name on the board; only its hash leaves the server */
    function playerKey() {
        let k = read(STORE.key, null);
        if (typeof k !== 'string' || !/^[0-9a-f]{64}$/.test(k)) { k = randomHex(32); write(STORE.key, k); }
        return k;
    }

    async function api(body, opts) {
        if (!API) throw new Error('offline');
        opts = opts || {};
        const ctl = new AbortController();
        const timer = setTimeout(function () { ctl.abort(); }, opts.timeout || 8000);
        try {
            const res = await fetch(API, {
                method: 'POST',
                headers: { 'content-type': 'text/plain;charset=UTF-8' },     /* spares the browser a second request each time */
                body: JSON.stringify(body),
                signal: ctl.signal,
                keepalive: !!opts.keepalive
            });
            const data = await res.json().catch(function () { return {}; });
            if (!res.ok) {
                const err = new Error(data.error || 'something went wrong');
                err.status = res.status;
                err.data = data;
                throw err;
            }
            return data;
        } finally {
            clearTimeout(timer);
        }
    }

    function netSay(text, kind) {
        const cls = 'W2-net' + (kind ? ' is-' + kind : '');
        if (els.net.textContent === (text || '') && els.net.className === cls) return;     /* don't read it out again */
        els.net.textContent = text || '';
        els.net.className = cls;
    }
    const CANT_REACH = 'Can’t reach the server — your game is kept, and carries on when you’re back.';

    /* ---------- the board ---------- */

    /* the 16 empty slots */
    for (let i = 0; i < 16; i++) {
        const c = document.createElement('span');
        c.className = 'Cell';
        c.style.setProperty('--x', i % 4);
        c.style.setProperty('--y', Math.floor(i / 4));
        els.cells.appendChild(c);
    }

    let tiles = new Array(16).fill(null);
    let pending = null;              /* the end of the current slide: merges land, a tile appears */

    function place(el, at) {
        el.style.setProperty('--x', at % 4);
        el.style.setProperty('--y', Math.floor(at / 4));
    }

    function makeTile(e, at, cls) {
        const el = document.createElement('div');
        el.className = 'Tile' + (cls ? ' ' + cls : '') + (Art.isDark(e) ? ' is-dark' : '');
        el.style.setProperty('--tile', Art.tileOf(e));
        el.setAttribute('role', 'img');
        el.setAttribute('aria-label', Art.nameOf(e) + ', ' + Art.valueOf(e));
        el.dataset.e = e;
        place(el, at);
        const inner = document.createElement('div');
        inner.className = 'Tile-in';
        inner.appendChild(Art.icon(e, 'Tile-art'));
        const n = document.createElement('span');
        n.className = 'Tile-n' + (String(Art.valueOf(e)).length > 3 ? ' is-long' : '');
        n.textContent = Art.valueOf(e);
        inner.appendChild(n);
        el.appendChild(inner);
        els.tiles.appendChild(el);
        return el;
    }

    function drawStatic() {
        settle();
        els.tiles.textContent = '';
        tiles = new Array(16).fill(null);
        if (!game) return;
        game.st.b.forEach(function (e, at) { if (e) tiles[at] = makeTile(e, at, 'is-new'); });
    }

    function settle() {
        if (!pending) return;
        clearTimeout(pending.timer);
        const fn = pending.fn;
        pending = null;
        fn();
    }

    function animate(res, prevTop) {
        settle();
        const old = tiles;
        const next = new Array(16).fill(null);
        const merging = {};
        res.merges.forEach(function (m) { merging[m.at] = true; });
        const dying = [];
        res.slides.forEach(function (s) {
            const el = old[s[0]];
            if (!el) return;
            el.classList.remove('is-new', 'is-merged', 'is-first');
            place(el, s[1]);
            if (merging[s[1]]) dying.push(el); else next[s[1]] = el;
        });
        tiles = next;
        function land() {
            dying.forEach(function (el) { el.remove(); });
            res.merges.forEach(function (m) {
                tiles[m.at] = makeTile(m.v, m.at, 'is-merged' + (m.v > prevTop ? ' is-first' : ''));
            });
            if (res.spawn) tiles[res.spawn.at] = makeTile(res.spawn.v, res.spawn.at, 'is-new');
        }
        pending = { timer: setTimeout(function () { pending = null; land(); }, SLIDE_MS), fn: land };
    }

    /* a gentle shove when nothing can move that way */
    function nudge(dir) {
        els.grid.classList.remove('is-nudge-U', 'is-nudge-D', 'is-nudge-L', 'is-nudge-R');
        void els.grid.offsetWidth;
        els.grid.classList.add('is-nudge-' + dir);
    }

    /* ---------- score, best, ladder ---------- */

    let best = Number(read(STORE.best, 0)) || 0;
    let bestTop = Number(read(STORE.top, 0)) || 0;

    function showScore(gained) {
        els.score.textContent = fmt(game ? game.st.score : 0);
        if (game && game.st.score > best) { best = game.st.score; write(STORE.best, best); }
        els.best.textContent = fmt(best);
        if (gained > 0 && !REDUCED) {
            els.scorePop.textContent = '+' + fmt(gained);
            els.scorePop.classList.remove('is-on');
            void els.scorePop.offsetWidth;
            els.scorePop.classList.add('is-on');
        }
    }

    const rungs = [];
    function buildLadder() {
        for (let e = 1; e <= Art.LAST; e++) {
            const li = document.createElement('li');
            li.className = 'Ladder-item';
            li.dataset.e = e;
            const tile = document.createElement('div');
            tile.className = 'Ladder-tile' + (Art.isDark(e) ? ' is-dark' : '');
            tile.style.setProperty('--tile', Art.tileOf(e));
            tile.appendChild(Art.icon(e, 'Ladder-art'));
            const n = document.createElement('span');
            n.className = 'Ladder-n';
            n.textContent = fmt(Art.valueOf(e)) + (e === Art.LAST ? '+' : '');
            tile.appendChild(n);
            const name = document.createElement('span');
            name.className = 'Ladder-name';
            name.textContent = Art.nameOf(e);
            li.appendChild(tile);
            li.appendChild(name);
            els.ladder.appendChild(li);
            rungs.push(li);
        }
    }

    function showLadder() {
        const top = game ? game.st.top : 0;
        if (top > bestTop) { bestTop = top; write(STORE.top, bestTop); }
        rungs.forEach(function (li) {
            const e = Number(li.dataset.e);
            li.classList.toggle('is-reached', e <= top);
            li.classList.toggle('is-top', e === Math.min(top, Art.LAST));
            li.classList.toggle('is-best', e === Math.min(bestTop, Art.LAST) && bestTop > top);
        });
    }

    let discoverTimer = 0;
    function discover(e) {
        const d = els.discover;
        d.textContent = '';
        d.appendChild(Art.icon(e, 'Discover-art'));
        const words = document.createElement('span');
        words.className = 'Discover-words';
        const small = document.createElement('small');
        small.textContent = 'New creature!';
        const big = document.createElement('strong');
        big.textContent = Art.nameOf(e);
        words.appendChild(small);
        words.appendChild(big);
        d.appendChild(words);
        d.classList.remove('is-on');
        void d.offsetWidth;
        d.classList.add('is-on');
        clearTimeout(discoverTimer);
        discoverTimer = setTimeout(function () { d.classList.remove('is-on'); }, 2000);
        announce('New creature: ' + Art.nameOf(e) + ', ' + Art.valueOf(e));
    }

    /* ---------- the game ---------- */

    /* game = { runId, online, deck, moves, gaps, st, lastAt, keepGoing, wonShown, savedLen, heardAt, startedAt, closed }
       deck: every tile so far, plus the ones to come that the server has sent.
       lastAt: performance.now() of the last move (a changed clock can't bend it).
       heardAt: Date.now() of the server's last answer; startedAt: the server's time at the start. */
    let game = null;
    let busy = false;
    let restTimer = 0;
    let me = null;                  /* who the server says you are: { name, avatar, best, rank } */

    let persistTimer = 0;
    function persist() {
        clearTimeout(persistTimer);
        persistTimer = 0;
        if (!game || game.sandbox) return;
        write(STORE.game, {
            runId: game.runId, online: game.online, deck: game.deck, moves: game.moves, gaps: game.gaps,
            keepGoing: game.keepGoing, wonShown: game.wonShown, savedLen: game.savedLen,
            heardAt: game.heardAt, startedAt: game.startedAt, closed: game.closed
        });
    }
    function persistSoon() { if (!persistTimer) persistTimer = setTimeout(persist, 400); }

    function overlayOpen() { return !els.overlay.hidden; }

    /* tile i of a game; an offline game makes its own as it goes */
    function drawFrom(g) {
        return function (i) {
            if (!g.online) while (g.deck.length <= i) g.deck.push(randomHex(8));
            return g.deck[i];
        };
    }
    function tilesLeft(g) { return g.online ? g.deck.length - g.st.k : Infinity; }

    /* the board stops for a moment: no tiles left, or checking whether the game is still on */
    function hold(text) {
        els.wait.textContent = text || 'Stirring up the sea…';
        els.wait.hidden = !text;
        els.board.classList.toggle('is-waiting', !!text);
    }
    const NEXT_TILES = 'Getting the next tiles…';

    function go(dir) {
        if (!game || busy || overlayOpen() || !els.wait.hidden) return;
        const g = game;
        if (g.why) { showStopped(g); return; }
        /* away for (almost) half an hour: ask first, so no move is made on a game that has ended */
        if (g.online && !g.closed && Date.now() - g.heardAt > IDLE_MS - MIN) { checkIn(g); return; }
        const res = Sim.move(g.st, dir, drawFrom(g));
        if (res.wait) { hold(NEXT_TILES); refill(g); return; }
        if (!res.moved) { play('bump'); nudge(dir); return; }

        const now = performance.now();
        game.gaps.push(Math.max(0, Math.min(MAX_GAP_MS, Math.round(now - game.lastAt))));
        game.lastAt = now;
        game.moves += dir;
        const prevTop = game.st.top;
        game.st = res.state;

        animate(res, prevTop);
        play('slide');
        if (res.merges.length) {
            const lvl = Math.max.apply(null, res.merges.map(function (m) { return m.v; }));
            play('merge', SLIDE_MS / 1000 * 0.8, lvl);
        }
        const fresh = res.merges.some(function (m) { return m.v > prevTop; });
        if (fresh) {
            discover(game.st.top);
            if (game.st.top < Sim.WIN) play('creature', 0.16, game.st.top);
        }
        showScore(res.gained);
        showLadder();
        persistSoon();

        const alive = Sim.canMove(game.st.b);
        /* a new creature from the Dolphin up is worth saving straight away; so is a slow game,
           or its ticket runs out. Otherwise a save goes when more tiles are needed, or a
           minute after your last move. */
        if ((fresh && game.st.top >= 7) || Date.now() - game.heardAt > 5 * MIN) save(game, false);
        if (alive && tilesLeft(game) <= LOW) refill(game);
        if (alive && tilesLeft(game) <= 0) hold(NEXT_TILES);
        clearTimeout(restTimer);
        restTimer = setTimeout(function () { if (g === game) save(g, false); }, MIN);

        if (game.st.top >= Sim.WIN && !game.keepGoing && !game.wonShown) {
            game.wonShown = true;
            persist();
            setTimeout(showWin, SLIDE_MS + 450);
        } else if (!alive) {
            setTimeout(function () { if (g === game) gameOver(); }, SLIDE_MS + 500);
        }
    }

    function begin(ticket) {
        game = {
            runId: ticket ? ticket.runId : null, online: !!ticket, deck: ticket ? ticket.tiles.slice() : [],
            moves: '', gaps: [], lastAt: performance.now(),
            keepGoing: false, wonShown: false, savedLen: 0, heardAt: Date.now(), startedAt: ticket ? Date.parse(ticket.now) || null : null, closed: false
        };
        game.st = Sim.startDeck(drawFrom(game));
        hideOverlay();
        drawStatic();
        showScore(0);
        showLadder();
        persist();
        drawContestYou();
    }

    /* note: something to say once the new game is there (a click passes an event instead) */
    async function newGame(note) {
        if (busy) return;
        clearTimeout(restTimer);
        const old = game;
        if (old && old.online && !old.closed && old.moves.length && !old.finishing) finish(old);   /* bank it */
        busy = true;
        game = null;
        hideOverlay();
        els.tiles.textContent = '';
        tiles = new Array(16).fill(null);
        hold('Stirring up the sea…');
        let ticket = null;
        if (API && !SANDBOX) {
            try {
                ticket = await api({ action: 'start', key: playerKey() }, { timeout: 7000 });
                if (ticket.version !== Sim.VERSION || !Array.isArray(ticket.tiles) || ticket.tiles.length < 2) {
                    ticket = null;
                    netSay('Whale 2048 was just updated — reload the page to play for the leaderboard.', 'warn');
                }
            } catch (e) {
                netSay(e.status === 429 ? e.message
                    : 'Can’t reach the leaderboard right now, so this game is offline: it plays the same, but won’t go on the board.', 'warn');
            }
        }
        if (ticket) netSay(typeof note === 'string' ? note : '', 'ok');
        else if (!API) netSay('The leaderboard isn’t set up on this copy of the site, so games stay in this browser.', 'warn');
        hold('');
        busy = false;
        begin(ticket);
    }

    /* Ask for more tiles (a save's answer brings the next 32), again and again until they're here. */
    async function refill(g) {
        if (g.asking || !g.online || g.closed) return;
        g.asking = true;
        let misses = 0;
        while (g === game && !g.closed && tilesLeft(g) <= LOW) {
            const had = g.deck.length;
            await save(g, false, true);
            if (g !== game || g.closed || busy) break;
            if (g.deck.length > had) { misses = 0; continue; }
            misses++;
            if (tilesLeft(g) <= 0 || misses > 2) netSay(CANT_REACH, 'warn');
            await retryIn(misses);
        }
        g.asking = false;
    }

    /* whichever save brought them: play on, even if that's not many yet */
    function tilesCame(g) {
        if (busy || els.wait.hidden || els.wait.textContent !== NEXT_TILES || tilesLeft(g) <= 0) return;
        if (els.net.textContent === CANT_REACH) netSay('');
        hold('');
        g.lastAt = performance.now();
    }

    /* wait before trying again: 1, 2, 4, 8, then every 15 seconds, or until the connection is back */
    let waiting = [];
    function retryIn(misses) {
        return new Promise(function (ok) {
            waiting.push(ok);
            setTimeout(ok, RETRY_S[Math.min(misses, RETRY_S.length) - 1] * 1000);
        });
    }
    window.addEventListener('online', function () {
        const all = waiting;
        waiting = [];
        all.forEach(function (ok) { ok(); });
    });

    /* The last save of a game: again and again until the server has answered, also when you've
       moved on to a new one. missed: called after each try that got no answer. */
    async function finish(g, missed) {
        for (let misses = 1; g.online && !g.closed; misses++) {
            await save(g, true);
            if (g.closed) break;
            if (missed) missed();
            await retryIn(misses);
        }
        return g.why ? null : g.last || null;
    }

    /* back after a while: is this game still on? The board waits for the answer. */
    async function checkIn(g) {
        hold('Checking your game…');
        for (let misses = 1; g === game && !g.closed; misses++) {
            if (await save(g, false, true)) break;
            if (g !== game || g.closed) break;
            netSay(CANT_REACH, 'warn');
            await retryIn(misses);
        }
        if (g !== game || busy) return;
        if (els.net.textContent === CANT_REACH) netSay('');
        hold('');
        g.lastAt = performance.now();
    }

    /* the server won't take this game any further: say why, and offer a new one */
    function stopped(g, e) {
        g.closed = true;
        if (g !== game) return;
        persist();
        hold('');
        if (e.status === 410) {
            const kept = Number(e.data && e.data.score) || 0;
            g.why = 'A game ends after 30 minutes without a move, or after a day.' + (kept ? ' Its last saved score (' + fmt(kept) + ') was kept.' : '');
        } else if (/same game|already over/.test(e.message)) {
            g.why = 'It was carried on in another tab or window, so it can’t go on here. The score there counts.';
        } else {
            g.why = 'The server said: ' + e.message;
        }
        g.whyTitle = e.status === 410 ? 'This game timed out' : 'This game can’t go on';
        /* the card for a full board stays; the one for the King Whale goes, with its Keep going */
        if (overlayOpen() && els.keepGoing.hidden) { els.overNet.textContent = g.why; return; }
        showStopped(g);
        refreshBoard();
        refreshContest();
    }
    function showStopped(g) {
        overlay('over', Math.max(1, g.st.top), g.whyTitle, g.why);
        announce(g.whyTitle + '. ' + g.why);
    }

    /* Send the moves so far. One save at a time per game, in order. ask: even when nothing is new. */
    function save(g, final, ask) {
        if (!g || !g.online || !g.runId || g.closed || g.sandbox) return Promise.resolve(null);
        g.queue = (g.queue || Promise.resolve()).then(async function () {
            if (g.closed) return null;
            if (g.moves.length === g.savedLen && !final && !ask) return null;
            const len = g.moves.length;
            const body = { action: 'save', key: playerKey(), runId: g.runId, moves: g.moves, gaps: g.gaps.slice(0, len), final: !!final, clientScore: g.st.score };
            const small = JSON.stringify(body).length < 60000;
            try {
                const r = await api(body, { timeout: 12000, keepalive: small });
                g.savedLen = Math.max(g.savedLen, len);
                g.heardAt = Date.now();
                (r.tiles || []).forEach(function (t, i) { if (r.from + i <= g.deck.length) g.deck[r.from + i] = t; });
                if (final || r.over) g.closed = true;
                if (g === game) { persist(); tilesCame(g); }
                if (!r.stale) { g.last = r; saved(r, g); }
                return r;
            } catch (e) {
                if (e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429) stopped(g, e);
                return null;                        /* no answer: whoever asked tries again */
            }
        });
        return g.queue;
    }

    let savedMark = '';
    function saved(r, g) {
        if (r.named === false && r.score > 0 && !r.flagged) {
            netSay('Saved. Pick a name below and it goes on the board.', 'ok');
        } else if (r.flagged) {
            netSay(r.contest ? 'Someone will check this game before it goes on the contest board: it looked automated.'
                : 'This game didn’t go on the board: it looked automated.', 'warn');
        }
        const was = g.counted;
        g.counted = r.contest;
        /* the boards, when a game is done or your place moved; during a game at most every half minute */
        const mark = JSON.stringify([r.best, r.rank, r.contest]);
        const news = r.contest && (!was || was.status !== r.contest.status);      /* you just joined in, or a check is needed */
        if (g.closed || news) boardsNow();
        else if (mark !== savedMark) boardsSoon();
        savedMark = mark;
        drawContestYou();
    }

    let boardsAt = -Infinity;
    let boardsTimer = 0;
    function boardsNow() {
        clearTimeout(boardsTimer);
        boardsTimer = 0;
        boardsAt = performance.now();
        refreshBoard();
        refreshContest();
    }
    function boardsSoon() {
        if (boardsTimer) return;
        boardsTimer = setTimeout(boardsNow, Math.max(0, boardsAt + 30000 - performance.now()));
    }

    /* ---------- overlays ---------- */

    function hideOverlay() { els.overlay.hidden = true; els.board.classList.remove('is-over', 'is-won'); }

    function overlay(kind, artE, title, text) {
        els.overArt.textContent = '';
        els.overArt.appendChild(Art.icon(artE, 'Over-icon'));
        els.overArt.style.setProperty('--tile', Art.tileOf(artE));
        els.overArt.classList.toggle('is-dark', Art.isDark(artE));
        els.overTitle.textContent = title;
        els.overText.textContent = text;
        els.overNet.textContent = '';
        els.keepGoing.hidden = kind !== 'won';
        els.overName.hidden = true;
        els.overlay.hidden = false;
        els.board.classList.toggle('is-won', kind === 'won');
        els.board.classList.toggle('is-over', kind === 'over');
        (kind === 'won' ? els.keepGoing : els.overNew).focus({ preventScroll: true });
    }

    function showWin() {
        if (!game || game.why) return;
        overlay('won', Sim.WIN, 'You reached King Whale!',
            '2,048 — the top of the food chain. Keep going to chase the Golden King, or start fresh.');
        play('win');
        announce('You reached King Whale!');
    }

    async function gameOver() {
        if (!game) return;
        const g = game;
        overlay('over', g.st.top, 'No more moves!',
            'You grew a ' + Art.nameOf(g.st.top) + ' and scored ' + fmt(g.st.score) + '.');
        play('over');
        announce('No more moves. Score ' + fmt(g.st.score) + '.');
        if (!g.online) {
            els.overNet.textContent = g.sandbox ? '' : 'This game was offline, so it stays in this browser.';
            return;
        }
        els.overNet.textContent = 'Checking your game…';
        g.finishing = true;
        const r = await finish(g, function () {
            if (g === game) els.overNet.textContent = 'Couldn’t reach the leaderboard. Your game is kept here, and it’ll keep trying.';
        });
        if (g !== game) return;
        if (!r) { els.overNet.textContent = g.why || ''; return; }
        if (r.flagged && r.contest) els.overNet.textContent = 'Checked!';
        else if (r.flagged) els.overNet.textContent = 'This one didn’t go on the board: it looked automated.';
        else if (!r.named) { els.overNet.textContent = 'Checked! Pick a name to put it on the board.'; els.overName.hidden = false; }
        else if (r.best === r.score) els.overNet.textContent = 'Checked! You’re #' + r.rank + ' on the board.';
        else els.overNet.textContent = 'Checked! Your best (' + fmt(r.best) + ') is #' + r.rank + ' on the board.';
        if (r.contest && r.contest.status === 'held') els.overNet.textContent += ' Contest: waiting for a quick check.';
        else if (r.contest && r.contest.rank) els.overNet.textContent += ' Contest: you’re #' + r.contest.rank + '.';
    }

    els.keepGoing.addEventListener('click', function () {
        if (!game) return;
        game.keepGoing = true;
        persist();
        hideOverlay();
        if (!Sim.canMove(game.st.b)) gameOver();       /* the King arrived on a full board */
    });
    els.overNew.addEventListener('click', newGame);
    els.newGame.addEventListener('click', newGame);
    els.overName.addEventListener('click', function () {
        els.name.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'center' });
        els.name.focus({ preventScroll: true });
    });

    /* ---------- input: keys ---------- */

    const KEYS = {
        ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R',
        w: 'U', W: 'U', s: 'D', S: 'D', a: 'L', A: 'L', d: 'R', D: 'R'
    };
    document.addEventListener('keydown', function (e) {
        if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
        const t = e.target;
        if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
        const dir = KEYS[e.key];
        if (!dir || overlayOpen() || !game) return;
        e.preventDefault();
        if (e.repeat) return;             /* holding a key down isn't a move a second */
        go(dir);
    });

    /* ---------- input: swipes (touch, pen, or a mouse drag) ---------- */

    let swipe = null;
    els.board.addEventListener('pointerdown', function (e) {
        if (e.target.closest('.Board-over')) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, done: false };
        try { els.board.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
    });
    els.board.addEventListener('pointermove', function (e) {
        if (!swipe || swipe.id !== e.pointerId || swipe.done) return;
        const dx = e.clientX - swipe.x;
        const dy = e.clientY - swipe.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
        swipe.done = true;
        go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U'));
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) {
        els.board.addEventListener(ev, function (e) { if (swipe && swipe.id === e.pointerId) swipe = null; });
    });
    /* belt and braces for older phones: a swipe on the board never scrolls the page */
    els.board.addEventListener('touchmove', function (e) {
        if (!e.target.closest('.Board-over')) e.preventDefault();
    }, { passive: false });

    /* ---------- sound button ---------- */

    function showMute(m) {
        els.mute.textContent = m ? '\u{1F507}' : '\u{1F50A}';
        els.mute.setAttribute('aria-pressed', m ? 'true' : 'false');
        els.mute.setAttribute('aria-label', m ? 'Sound off — turn it on' : 'Sound on — mute');
    }
    if (Snd) {
        showMute(Snd.isMuted());
        els.mute.addEventListener('click', function () { showMute(Snd.toggle()); });
    } else {
        els.mute.hidden = true;
    }

    /* ---------- leaderboard ---------- */

    function avatarSrc(avatar, image) {
        if (avatar && avatar.kind === 'alt') {
            const p = 'images/pfp/whale-' + avatar.v + '.svg';
            if (PFP_SAFE.test(p)) return p;
        }
        if (typeof image === 'string' && IMAGE_SAFE.test(image)) return image;
        return 'images/pfp/whale-0.svg';
    }
    function avatarBg(avatar) {
        return avatar && avatar.kind === 'alt' && Av ? Av.pfpColor(avatar.v) : '#fffaf1';
    }

    function boardSay(text) {
        els.lbList.textContent = '';
        els.lbEmpty.textContent = text;
        els.lbEmpty.hidden = false;
    }

    /* the rows of either board */
    function drawRows(list, rows) {
        list.textContent = '';
        rows.forEach(function (r, i) {
            const li = document.createElement('li');
            li.className = 'Lb-row' + (r.you ? ' is-you' : '') + (i < 3 ? ' is-medal-' + (i + 1) : '');
            const rank = document.createElement('span');
            rank.className = 'Lb-rank';
            rank.textContent = i + 1;
            const pic = document.createElement('img');
            pic.className = 'Lb-pic';
            pic.alt = '';
            pic.width = 40;
            pic.height = 40;
            pic.loading = 'lazy';
            pic.src = avatarSrc(r.avatar, r.image);
            pic.style.setProperty('--seat-bg', avatarBg(r.avatar));
            const name = document.createElement('span');
            name.className = 'Lb-name';
            name.textContent = r.name;                       /* always text, never markup */
            const top = Art.icon(r.top, 'Lb-art');
            const topWrap = document.createElement('span');
            topWrap.className = 'Lb-top';
            topWrap.title = Art.nameOf(r.top);
            topWrap.setAttribute('aria-label', 'best creature: ' + Art.nameOf(r.top));
            topWrap.appendChild(top);
            const score = document.createElement('strong');
            score.className = 'Lb-score';
            score.textContent = fmt(r.score);
            [rank, pic, name, topWrap, score].forEach(function (x) { li.appendChild(x); });
            list.appendChild(li);
        });
    }

    function drawBoard(d) {
        const rows = (d && d.rows) || [];
        drawRows(els.lbList, rows);
        els.lbEmpty.hidden = rows.length > 0;
        if (!rows.length) els.lbEmpty.textContent = 'No scores yet — be the first.';

        me = d && d.you ? d.you : me;
        let line = '';
        if (!me || !me.name) line = 'Pick a name below to put your scores on the board.';
        else if (me.best === null || me.best === undefined) line = 'You’re “' + me.name + '”. Score some points to get on the board.';
        else if (!rows.some(function (r) { return r.you; })) line = 'You: #' + me.rank + ' with ' + fmt(me.best) + '.';
        els.lbYou.textContent = line;
        els.lbYou.hidden = !line;

        if (me && me.name && !els.name.value) els.name.value = me.name;
    }

    let boardBusy = false;
    async function refreshBoard() {
        if (!API) { boardSay('The leaderboard isn’t set up on this copy of the site.'); return; }
        if (boardBusy) return;
        boardBusy = true;
        try {
            drawBoard(await api({ action: 'board', key: playerKey() }));
        } catch (e) {
            if (!els.lbList.children.length) boardSay('The leaderboard isn’t answering right now.');
        } finally {
            boardBusy = false;
        }
    }

    /* ---------- the contest ---------- */

    let contest = null;              /* the server's last answer: { now, contest, next, rows, held, you } */
    let clock = null;                /* { server, at }: the server's time when that answer came */
    let tabPicked = false;           /* once you pick a tab, it stays */
    let contestBusy = false;
    let contestAt = -Infinity;
    let turned = '';                 /* the start or end we already asked about */
    let nextTurned = '';             /* and the next contest, once it started */

    /* the server's time now, whatever this device's clock says; null until we've heard */
    function serverNow() { return clock ? clock.server + performance.now() - clock.at : null; }

    function stateNow(c) {
        const t = serverNow();
        return t < Date.parse(c.startsAt) ? 'upcoming' : t < Date.parse(c.endsAt) ? 'running' : 'ended';
    }

    /* "2d 3h 4m 12s"; roughly: "2d 3h" */
    function lasts(ms, roughly) {
        const s = Math.max(0, Math.ceil(ms / 1000));
        const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
        if (roughly && s >= 3600) return d ? d + 'd ' + h + 'h' : h + 'h ' + m + 'm';
        return (d ? d + 'd ' : '') + (d || h ? h + 'h ' : '') + (d || h || m ? m + 'm ' : '') + s % 60 + 's';
    }

    /* "Mon 4 Jan, 20:00", in a time zone (this device's when left out) */
    function when(t, zone) {
        const p = {};
        new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zone })
            .formatToParts(new Date(t)).forEach(function (x) { p[x.type] = x.value; });
        return p.weekday + ' ' + p.day + ' ' + p.month + ', ' + p.hour + ':' + p.minute;
    }

    function pickTab(which, focus) {
        const c = which === 'contest';
        els.tabContest.setAttribute('aria-selected', c ? 'true' : 'false');
        els.tabAll.setAttribute('aria-selected', c ? 'false' : 'true');
        els.tabContest.tabIndex = c ? 0 : -1;
        els.tabAll.tabIndex = c ? -1 : 0;
        els.lbContest.hidden = !c;
        els.lbAll.hidden = c;
        if (focus) (c ? els.tabContest : els.tabAll).focus();
    }
    function onContestTab() { return !els.lbContest.hidden && document.visibilityState === 'visible'; }

    [['contest', els.tabContest], ['all', els.tabAll]].forEach(function (t) {
        t[1].addEventListener('click', function () { tabPicked = true; pickTab(t[0]); });
    });
    els.lbTabs.addEventListener('keydown', function (e) {
        const to = { ArrowLeft: 'contest', ArrowUp: 'contest', Home: 'contest', ArrowRight: 'all', ArrowDown: 'all', End: 'all' }[e.key];
        if (!to) return;
        e.preventDefault();                /* and so the board doesn't slide */
        tabPicked = true;
        pickTab(to, true);
    });

    function drawContest() {
        const c = contest && contest.contest;
        els.lbTabs.hidden = !c;
        if (!c) { pickTab('all'); return; }
        if (!tabPicked) pickTab('contest');
        els.cName.textContent = c.name;
        const span = function (zone) { return when(c.startsAt, zone) + ' – ' + when(c.endsAt, zone); };
        els.cLocal.textContent = span();
        els.cUtc.textContent = span('UTC');
        drawRows(els.cList, contest.rows || []);
        tick();
        drawContestYou();
    }

    /* what depends on the time: every second */
    function tick() {
        const c = contest && contest.contest;
        if (!c || !clock) return;
        const t = serverNow(), state = stateNow(c), a = Date.parse(c.startsAt), b = Date.parse(c.endsAt);
        const line = state === 'upcoming' ? 'Starts in ' + lasts(a - t) : state === 'running' ? 'Ends in ' + lasts(b - t) : 'Contest ended';
        if (els.cState.textContent !== line) els.cState.textContent = line;
        els.cState.className = 'Contest-state is-' + state;

        const n = Number(contest.held) || 0;
        const held = n && state !== 'upcoming' ? n + (n === 1 ? ' score is ' : ' scores are ') + (state === 'ended' ? 'still ' : '') + 'being checked.' : '';
        els.cHeld.textContent = held;
        els.cHeld.hidden = !held;
        const x = contest.next;
        els.cNext.textContent = x && state !== 'upcoming' ? 'Next: ' + x.name + ' starts in ' + lasts(Date.parse(x.startsAt) - t, true) + '.' : '';
        els.cNext.hidden = !els.cNext.textContent;
        els.cEmpty.hidden = (contest.rows || []).length > 0;
        els.cEmpty.textContent = state === 'upcoming' ? 'The board opens when it starts.' : state === 'running' ? 'No scores yet — be the first.' : 'Nobody made the board this time.';

        /* what you've played counts only once it's saved: send it just before the end */
        if (state === 'running' && game && (b - t < 15000 && b - t > 13500 || b - t < 3000 && b - t > 1500)) save(game, false);

        /* it just started or ended: ask for the new board, a moment later and not all at once */
        const turn = c.id + state;
        if (turned && turned !== turn && turned.indexOf(c.id) === 0) {
            setTimeout(refreshContest, 800 + Math.random() * 1500);
            drawContestYou();
        }
        turned = turn;
        /* the next one has started: ask for it, and again every 15 seconds if nothing answers */
        if (x && state === 'ended' && t >= Date.parse(x.startsAt) && (nextTurned !== x.id || performance.now() - contestAt > 15000)) {
            nextTurned = x.id;
            contestAt = performance.now();
            setTimeout(refreshContest, 800 + Math.random() * 1500);
        }
        if (state === 'running' && onContestTab() && performance.now() - contestAt > MIN) refreshContest();
    }
    setInterval(function () { if (document.visibilityState === 'visible' || (game && contest)) tick(); }, 1000);

    function drawContestYou() {
        const c = contest && contest.contest;
        if (!c || !clock) return;
        const you = contest.you, state = stateNow(c);
        const lines = [];
        const late = game && game.online && !game.closed && ((game.startedAt && game.startedAt < Date.parse(c.startsAt)) || (game.moves.length && game.counted === null));
        if (you && you.held) lines.push('Your ' + fmt(you.held) + ' is waiting for a quick check.');
        if (you && !you.named) lines.push(state === 'ended' ? '' : 'Pick a name below to get on the contest board.');
        else if (you && you.rank && !(contest.rows || []).some(function (r) { return r.you; })) lines.push('You: #' + you.rank + ' with ' + fmt(you.score) + '.');
        if (state === 'running' && late) lines.push('The game you’re in started before the contest, so it doesn’t count. Press New game to join in.');
        else if (state === 'running' && !you) lines.push('Play a game to join in.');
        els.cYou.textContent = lines.filter(Boolean).join(' ');
        els.cYou.hidden = !els.cYou.textContent;
    }

    async function refreshContest() {
        if (!API || contestBusy) return;
        contestBusy = true;
        contestAt = performance.now();
        try {
            const d = await api({ action: 'contest', key: playerKey() });
            clock = { server: Date.parse(d.now), at: performance.now() };
            contest = d;
            drawContest();
        } catch (e) {
            /* the last answer stays up; the all-time board says when nothing answers */
        } finally {
            contestBusy = false;
        }
    }

    /* ---------- your name ---------- */

    function nameSay(text, kind) {
        els.nameStatus.textContent = text || '';
        els.nameStatus.className = 'Wallet-status' + (kind ? ' is-' + kind : '');
    }

    async function claim(name, quiet) {
        if (!API) { nameSay('The leaderboard isn’t set up on this copy of the site.', 'warn'); return; }
        const checked = Sim.checkName(name);
        if (checked.error) { nameSay(checked.error, 'error'); return; }
        els.nameSave.disabled = true;
        if (!quiet) nameSay('Saving…');
        try {
            const avatar = Av ? Av.payload() : { kind: 'alt', v: 0 };
            const r = await api({ action: 'claim', key: playerKey(), name: checked.name, avatar: avatar });
            write(STORE.name, r.name);
            els.name.value = r.name;
            me = Object.assign({}, me || {}, { name: r.name, avatar: r.avatar, image: r.image, best: r.best, rank: r.rank });
            if (!quiet) {
                nameSay(r.best ? 'Saved! You’re #' + r.rank + ' with ' + fmt(r.best) + '.' : 'Saved! Your scores will go on the board as “' + r.name + '”.', 'ok');
            }
            boardsNow();
        } catch (e) {
            const until = e.data && Date.parse(e.data.until);
            nameSay(until ? 'You can change your name after the contest ends (' + when(until) + ', your time).' : e.message, 'error');
        } finally {
            els.nameSave.disabled = false;
        }
    }

    els.nameForm.addEventListener('submit', function (e) {
        e.preventDefault();
        claim(els.name.value, false);
    });

    /* a new whale or pfp follows you onto the board */
    let avatarTimer = 0;
    document.addEventListener('lounge:avatar', function () {
        if (!me || !me.name) return;
        clearTimeout(avatarTimer);
        avatarTimer = setTimeout(function () { claim(me.name, true); }, 500);
    });

    /* ---------- leaving and coming back ---------- */

    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState !== 'hidden') {
            refreshContest();
            if (game && els.wait.hidden && !busy) comeBack(game);
            return;
        }
        if (!game) return;
        persist();
        save(game, false);
    });
    window.addEventListener('pagehide', persist);

    /* long enough away that the game may have ended: find out before another move is made */
    function comeBack(g) {
        if (g.online && !g.closed && Sim.canMove(g.st.b) && Date.now() - g.heardAt > IDLE_MS - MIN) checkIn(g);
    }

    /* A game from before the decks (it has a seed). It can't go on with this version of the page,
       so send what there is, once more if need be, and start a new one. */
    async function lastSave(s) {
        busy = true;
        hold('Saving your last game…');
        let note = 'Whale 2048 was updated, so here’s a new game.';
        const gaps = Array.isArray(s.gaps) && s.gaps.length === s.moves.length ? s.gaps : new Array(s.moves.length).fill(0);
        for (let n = 0; n < 3 && API && s.online && s.runId && !s.closed && s.moves; n++) {
            try {
                await api({ action: 'save', key: playerKey(), runId: s.runId, moves: s.moves, gaps: gaps, final: true }, { timeout: 12000 });
                note = 'Your game from before the update was saved. Here’s a new one.';
                break;
            } catch (e) {
                if (e.status === 410 && e.data && e.data.score) note = 'Your game from before the update timed out, but its score (' + fmt(e.data.score) + ') was kept. Here’s a new one.';
                if (e.status && e.status < 500) break;
                await new Promise(function (ok) { setTimeout(ok, 1000 * (n + 1)); });
            }
        }
        busy = false;
        await newGame(note);
        boardsNow();
    }

    function restore() {
        const s = read(STORE.game, null);
        if (!s || typeof s.moves !== 'string') return false;
        if (!Array.isArray(s.deck)) {
            if (!Number.isFinite(Number(s.seed))) return false;
            lastSave(s);
            return true;
        }
        if (!Array.isArray(s.gaps) || s.gaps.length !== s.moves.length) return false;
        let r;
        try { r = Sim.replayDeck(function (i) { return s.deck[i]; }, s.moves); } catch (e) { return false; }
        if (r.noops) return false;
        game = {
            runId: s.runId || null, online: !!(s.online && s.runId && API), deck: s.deck,
            moves: s.moves, gaps: s.gaps, st: r.state, lastAt: performance.now(),
            keepGoing: !!s.keepGoing, wonShown: !!s.wonShown, savedLen: Number(s.savedLen) || 0,
            heardAt: Number(s.heardAt) || 0, startedAt: Number(s.startedAt) || null, closed: !!s.closed
        };
        drawStatic();
        showScore(0);
        showLadder();
        if (game.online && game.closed) {
            newGame();                                  /* it's done, had timed out, or went on elsewhere */
            return true;
        }
        if (r.over) {
            if (!game.online) { newGame(); return true; }
            gameOver();
        } else if (game.st.top >= Sim.WIN && !game.keepGoing) {
            game.wonShown = true;
            showWin();
        } else if (game.online) {
            comeBack(game);
            if (game.moves.length > game.savedLen) save(game, false);
            if (tilesLeft(game) <= LOW) refill(game);
        }
        if (game && !game.online && API) netSay('This game started offline, so it won’t go on the board. Press New game to play for the leaderboard.', 'warn');
        return true;
    }

    /* ---------- tests only ---------- */

    if (SANDBOX) {
        window.W2048Test = {
            /* lay out a board of exponents and play on from there, offline */
            load: function (board, score) {
                settle();
                game = {
                    runId: null, online: false, sandbox: true, deck: [], moves: '', gaps: [], lastAt: performance.now(),
                    st: { b: board.slice(), score: score || 0, top: Math.max.apply(null, board), k: 0, n: 0 },
                    keepGoing: false, wonShown: false, savedLen: 0, heardAt: Date.now(), startedAt: null, closed: true
                };
                hideOverlay();
                drawStatic();
                showScore(0);
                showLadder();
            },
            state: function () { return game ? { b: game.st.b.slice(), score: game.st.score, top: game.st.top, moves: game.moves } : null; },
            go: go
        };
    }

    /* ---------- start ---------- */

    Art.ensure();
    buildLadder();
    showScore(0);
    const lounge = read('ssow-lounge-profile', null);
    const savedName = read(STORE.name, '') || (lounge && lounge.name) || '';
    if (typeof savedName === 'string') els.name.value = savedName.slice(0, 16);
    if (!restore()) newGame();
    boardsNow();
})();
