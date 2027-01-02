/* Whallion: the page. Home, the dive, the results and the board, driven
   by the whallion function on Supabase (or tools/dev-whallion.ts with
   ?backend=local). Three kinds of dive share the screens: the Daily,
   Unlimited dives by pack (mode 'run'), and the rounds of a 1v1 (mode
   'round', best of 3 against a friend, opened by a ?duel= link). Pearls go
   into this browser's locker through pearls.js, once per claim; "Use my
   whale" is the shared poker-avatar.js panel. Sounds come from
   whallion-sound.js (on unless muted; the mute button is remembered). A
   hidden line reads each prompt and the last 10 and 5 seconds out to screen
   readers. Everything the server sends is shown with textContent. */
(function () {
    'use strict';
    const TIERS = window.WhallionMatch.TIERS;
    const MISS = '\u{1FAE7}';
    /* the address in what you share: the one you are at, but the same as ever at the addresses that end like these */
    const URL = (/(^|\.)(vercel\.app|github\.io|localhost)$|^[\d.]*$/.test(location.hostname) ? 'https://ssow-fan-site.vercel.app' : location.origin) + '/whallion.html';
    const PAUSE = 1500;                 // how long an outcome stays up
    const REGION = 'ap-northeast-1';    // the function runs here, next to the database (Tokyo)
    const PACKS = { mixed: 'Mixed', general: 'General', ocean: 'Ocean & Sea Life', crypto: 'Crypto & Web3', ssow: 'SSoW' };
    /* theme days (the server picks them by the weekday): the line under the dive number */
    const THEME_LINES = { ocean: 'Today: Ocean Day \u{1F30A}', crypto: 'Today: Crypto & Web3 Day \u{1FA99}', ssow: 'Today: SSoW Day \u{1F40B}',
        philippines: 'Today: Philippines Day \u{1F1F5}\u{1F1ED}' };
    const PACK_STORE = 'ssow-whallion-pack';
    /* board pictures: one of our pfps, or an OG whale from OpenSea's image hosts */
    const PFP_SAFE = /^images\/pfp\/whale-([0-5])\.svg$/;
    const IMAGE_SAFE = /^https:\/\/([a-z0-9-]+\.)*(seadn\.io|opensea\.io|openseauserdata\.com)\//;
    const source = serverSource();
    const $ = function (id) { return document.getElementById(id); };
    const game = $('game'), input = $('answer');
    const scene = window.WhallionDive.create($('sea'), { whale: 'images/pfp/whale-0.svg' });
    const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const Pearls = window.SSoWPearls || null;
    const Av = window.LoungeAvatar || null;
    const Snd = window.WhallionSound || null;
    /* a sound, unless muted (the kit checks too) */
    function sound(name, arg) { if (Snd && !Snd.isMuted()) Snd.play(name, 0, arg); }

    let offset = 0;                     // server clock minus this browser's
    let day = null;                     // the last today()
    let dive = null, step = 0, endsAt = 0, state = 'idle', busy = false, shownDepth = 0, raf = 0;
    let mode = 'daily';                 // 'daily', or 'run' for an Unlimited dive (dive is then its id)
    let runPack = null;                 // the pack of the Unlimited dive on screen
    let pack = readPack();              // the pack picked for Unlimited
    let myName = null;                  // your board name, once picked
    let duelId = null, duelNow = null;  // the 1v1 on screen, and what the server said about it
    let duelToken = 0;                  // bumped on every 1v1 load, so a slow reply can't paint over a newer one
    let roundDuel = null, roundNo = 1;  // the 1v1 and round of the round being played
    let ticked = 0, told = 99;          // the last second ticked, and the last "seconds left" read out
    let lost = null;                    // an answer whose reply never came: { step, text }
    const cheered = new Set();          // 1v1s whose win or loss already played on this page

    function sync(r) { if (r && typeof r.now === 'number') offset = r.now - Date.now(); return r; }
    function now() { return Date.now() + offset; }
    function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }

    /* ---------- the server: one POST per action, with this browser's key ---------- */
    function serverSource() {
        const cfg = window.WHALE_ROAD_CONFIG || {};
        const local = /[?&]backend=local(&|$)/.test(location.search);
        const api = local ? 'http://localhost:8790'
            : cfg.supabaseUrl ? cfg.supabaseUrl.replace(/\/+$/, '') + '/functions/v1/whallion?forceFunctionRegion=' + REGION : '';
        const STORE = 'ssow-whallion-key';
        let key = null;

        /* a random key that stands for this browser; the server keeps only its hash */
        function playerKey() {
            if (key) return key;
            try { key = localStorage.getItem(STORE); } catch (e) { key = null; }
            if (!key || !/^[0-9a-f]{64}$/.test(key)) {
                const a = new Uint8Array(32);
                crypto.getRandomValues(a);
                key = Array.from(a, function (b) { return b.toString(16).padStart(2, '0'); }).join('');
                try { localStorage.setItem(STORE, key); } catch (e) { /* private mode: this page only */ }
            }
            return key;
        }

        /* an answer sent again after a lost reply says so: the server then answers a
           near miss with "Check your spelling?" again instead of taking it as final */
        function withResend(body, again) { if (again) body.resend = true; return body; }
        /* hold: a final answer's reply (or a next) brings the next prompt, whose clock starts
           when the result pause ends, so it shows without another wait */
        function withHold(body, hold) { if (hold) body.hold = true; return body; }

        async function call(body) {
            if (!api) throw new Error('The game server isn’t set up yet.');
            const ctl = new AbortController();
            const timer = setTimeout(function () { ctl.abort(); }, 10000);
            let res;
            try {
                res = await fetch(api, {
                    method: 'POST',
                    // plain text: browsers send it without a pre-check (the function reads JSON whatever the type)
                    headers: { 'content-type': 'text/plain;charset=UTF-8' },
                    body: JSON.stringify(Object.assign({ key: playerKey() }, body)),
                    signal: ctl.signal
                });
            } catch (e) {
                const err = new Error('Can’t reach the sea right now.');
                err.offline = true;
                throw err;
            } finally {
                clearTimeout(timer);
            }
            const data = await res.json().catch(function () { return null; });
            if (!res.ok || !data) {
                const err = new Error((data && data.error) || 'Something went wrong.');
                err.status = res.status;
                err.data = data;
                throw err;
            }
            return data;
        }

        return {
            today: function () { return call({ action: 'today' }); },
            start: function () { return call({ action: 'start' }); },
            answer: function (d, text, s, again) { return call(withResend({ action: 'answer', dive: d, text: text, step: s, hold: true }, again)); },
            next: function (d, s, hold) { return call(withHold({ action: 'next', dive: d, step: s }, hold)); },
            result: function (d) { return call({ action: 'result', dive: d }); },
            run: function (p) { return call({ action: 'run', pack: p }); },
            runAnswer: function (r, text, s, again) { return call(withResend({ action: 'run_answer', run: r, text: text, step: s, hold: true }, again)); },
            runNext: function (r, s, hold) { return call(withHold({ action: 'run_next', run: r, step: s }, hold)); },
            runResult: function (r) { return call({ action: 'run_result', run: r }); },
            /* the whale ({ kind, id } or { kind, v }) goes along; the wallet never does */
            name: function (n, avatar) { return call(avatar ? { action: 'name', name: n, avatar: avatar } : { action: 'name', name: n }); },
            board: function (d) { return call({ action: 'board', day: d }); },
            /* 1v1: a name goes along only for a player who hasn't picked one yet */
            duelNew: function (n) { return call(n ? { action: 'duel_new', name: n } : { action: 'duel_new' }); },
            duel: function (id) { return call({ action: 'duel', duel: id }); },
            duelJoin: function (id, n) { return call(n ? { action: 'duel_join', duel: id, name: n } : { action: 'duel_join', duel: id }); },
            duelPlay: function (id) { return call({ action: 'duel_play', duel: id }); },
            duelAnswer: function (r, text, s, again) { return call(withResend({ action: 'duel_answer', round: r, text: text, step: s, hold: true }, again)); },
            duelNext: function (r, s, hold) { return call(withHold({ action: 'duel_next', round: r, step: s }, hold)); }
        };
    }

    function readPack() {
        let p = null;
        try { p = localStorage.getItem(PACK_STORE); } catch (e) { /* private mode */ }
        return Object.prototype.hasOwnProperty.call(PACKS, p) ? p : 'mixed';
    }

    /* ---------- Pearls: kept in this browser (pearls.js), paid once per claim ---------- */
    function balance() { return Pearls ? Pearls.balance() : 0; }
    function showBalance() {
        const n = String(balance());
        $('pearlBal').textContent = n;
        $('resBal').textContent = n;
        $('duoBal').textContent = n;
    }

    /* ---------- the share text: spoiler-free ---------- */
    function mark(a) { return a.tier ? TIERS[a.tier - 1].mark : MISS; }
    function shareText(result) {
        return 'Whallion Dive #' + result.number + ' · ' + result.depth + ' m\n' +
            result.answers.map(mark).join('') + '\n#TogetherWeWhale\n' + URL;
    }

    /* ---------- screens ---------- */
    function show(id) {
        ['home', 'dive', 'results', 'duel'].forEach(function (s) { $(s).hidden = s !== id; });
        document.body.classList.toggle('is-diving', id === 'dive');
        if (id === 'dive') fit();
    }

    function clockText(ms) {
        const s = Math.max(0, Math.floor(ms / 1000));
        const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60;
        return h + ':' + (m < 10 ? '0' : '') + m + ':' + (x < 10 ? '0' : '') + x;
    }
    function countdown() {
        if (state === 'duel') duelClock();
        if (!day) return;
        const left = day.resetsAt - now();
        const at = new Date(day.resetsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        const text = 'Next Daily Dive in ' + clockText(left) + ', at ' + at + ' your time';
        $('countdown').textContent = text;
        $('resNext').textContent = text;
        if (left > 0) return;
        if (state === 'home' || (state === 'results' && mode === 'daily')) { day = null; home(); }
        else if (state === 'results') {
            // an Unlimited result stays up; only the countdown moves on to the new day
            day = null;
            source.today().then(function (d) { day = sync(d); }, function () { /* it waits */ });
        }
    }

    function sizeText(s) {
        const f = function (n) { return n.toLocaleString('en-US'); };
        return f(Math.floor(s.prompts / 100) * 100) + '+ prompts · ' + f(Math.floor(s.answers / 1000) * 1000) + '+ answers';
    }

    function pickPack(p) {
        pack = p;
        try { localStorage.setItem(PACK_STORE, p); } catch (e) { /* private mode */ }
        document.querySelectorAll('input[name="pack"]').forEach(function (i) { i.checked = i.value === p; });
        const a = day && day.unlimited && day.unlimited.active;
        $('playUnl').textContent = a && a.pack === p ? 'Carry on with your Unlimited dive' : 'Start an Unlimited dive';
    }

    /* the Unlimited part of home: only when the server has it */
    function unlimitedHome() {
        const u = day.unlimited, s = day.size;
        const on = !!(u && s && s.packs);
        $('unlimited').hidden = !on;
        if (!on) return;
        $('size').textContent = sizeText(s);
        document.querySelectorAll('input[name="pack"]').forEach(function (i) {
            const n = Number(s.packs[i.value] && s.packs[i.value].prompts) || 0;
            i.disabled = n < 7;
            i.closest('label').title = n < 7 ? 'Coming soon' : '';
        });
        let p = u.active && PACKS[u.active.pack] ? u.active.pack : pack;
        if (document.querySelector('input[name="pack"][value="' + p + '"]').disabled) p = 'mixed';
        pickPack(p);
        const n = Number(u.answered) || 0;
        $('unlAnswered').hidden = !n;
        $('unlAnswered').textContent = 'You’ve answered ' + n.toLocaleString('en-US') + (n === 1 ? ' prompt' : ' prompts') + ' in Unlimited.';
        const left = Math.max(0, (u.perDay || 0) - (u.paid || 0));
        $('unlPaid').textContent = left === 1 ? 'Your next Unlimited dive today earns Pearls.'
            : left ? 'Your next ' + left + ' Unlimited dives today earn Pearls.'
            : 'Today’s ' + u.perDay + ' Pearl dives are done. Dive on for fun!';
    }

    function depthLabel(m) {
        const from = shownDepth;
        shownDepth = m;
        if (still || m <= from) { $('depth').textContent = m + ' m'; return; }
        const t0 = performance.now();
        (function step(t) {
            const p = Math.min(1, (t - t0) / 900);
            $('depth').textContent = Math.round(from + (m - from) * (1 - Math.pow(1 - p, 3))) + ' m';
            if (p < 1 && shownDepth === m) requestAnimationFrame(step);
        })(t0);
    }

    async function home() {
        state = 'home';
        leaveDuel();
        try { day = sync(await source.today()); } catch (e) { return trouble(e); }
        if (state !== 'home') return;   // a 1v1 link was opened meanwhile
        myName = day.name || null;
        // a dive still going from before midnight keeps its own number
        $('diveNo').textContent = '#' + (day.active || day.number);
        // a theme day: its line, but not while a dive from before midnight is still going (that's yesterday's)
        const theme = (!day.active || day.active === day.number) && THEME_LINES[day.theme] || '';
        $('theme').textContent = theme;
        $('theme').hidden = !theme;
        const played = day.played;
        $('fresh').hidden = !!played;
        $('played').hidden = !played;
        if (played) {
            $('playedDepth').textContent = played.depth + ' m';
            $('playedMarks').textContent = played.answers.map(mark).join(' ');
            scene.set(played.depth);
            depthLabel(played.depth);
        } else {
            $('play').textContent = day.active ? 'Carry on with your dive' : 'Start today’s dive';
            scene.set(0);
            shownDepth = 0;
            $('depth').textContent = '0 m';
        }
        // "Use my whale": the one panel, closed, under the Daily
        $('homeWhale').appendChild($('whaleBox'));
        $('whaleBox').open = false;
        $('unlSay').textContent = '';
        unlimitedHome();
        duelsHome();
        showBalance();
        show('home');
        countdown();
    }

    /* ---------- the dive ---------- */
    function say(text, kind, sub, icon) {
        const el = $('say');
        el.className = 'Wh-say' + (kind ? ' is-' + kind : '');
        el.textContent = '';
        const line = document.createElement('span');
        if (icon) {
            const i = document.createElement('span');
            i.className = 'Wh-say-mark';
            i.setAttribute('aria-hidden', 'true');
            i.textContent = icon;
            line.appendChild(i);
        }
        line.appendChild(document.createTextNode(text));
        if (text) el.appendChild(line);
        if (sub) {
            const s = document.createElement('small');
            s.textContent = sub;
            el.appendChild(s);
        }
        if (!still && kind) { void el.offsetWidth; el.classList.add('is-pop'); }
    }

    /* while an answer is checked: the typed answer straight away, " · checking…" fading in
       only if the reply is slow (the CSS waits 150 ms, so a fast reply never flickers), the
       box read-only and Dive busy, so nothing is sent twice. on = false undoes it. */
    function checking(text, on) {
        input.readOnly = !!on;
        const send = $('send');
        send.classList.toggle('is-busy', !!on);
        send.setAttribute('aria-busy', on ? 'true' : 'false');
        if (!on) return;
        const el = $('say');
        el.className = 'Wh-say is-check';
        el.textContent = '';
        const said = document.createElement('span');
        said.className = 'Wh-say-said';
        said.textContent = '\u201c' + text.trim() + '\u201d';
        const dots = document.createElement('span');
        dots.className = 'Wh-say-dots';
        dots.textContent = ' \u00b7 checking\u2026';
        el.appendChild(said);
        el.appendChild(dots);
    }

    /* the hidden line screen readers read out */
    function srSay(text) { $('srLine').textContent = text; }

    function stepLabel(n, total) {
        const pre = mode === 'run' && PACKS[runPack] ? PACKS[runPack] + ' · '
            : mode === 'round' ? '1v1 · Round ' + roundNo + ' · ' : '';
        return pre + 'Prompt ' + n + ' of ' + (total || 7);
    }

    let openTimer = 0;
    function prompt(p) {
        clearTimeout(openTimer);
        if ($('dive').hidden) show('dive');
        // a prompt held during the result pause (or met again after a reload) shows when it opens
        const early = (typeof p.opensAt === 'number' ? p.opensAt : 0) - now();
        if (early > 30) {
            state = 'outcome';
            openTimer = setTimeout(function () { prompt(p); }, early);
            return;
        }
        dive = p.dive || p.run || p.round || dive;
        if (p.pack) runPack = p.pack;
        if (p.n) roundNo = p.n;
        step = p.step;
        endsAt = p.endsAt;
        state = 'dive';
        busy = false;
        checking('', false);
        $('step').textContent = stepLabel(p.step + 1, p.total);
        $('prompt').textContent = p.prompt.text;
        ticked = 0;
        told = 99;
        srSay(stepLabel(p.step + 1, p.total) + ': ' + p.prompt.text + '. ' + Math.max(0, Math.ceil((endsAt - now()) / 1000)) + ' seconds.');
        // the box isn't cleared here: anything typed during the pause is kept
        say('', '');
        if (typeof p.depth === 'number' && p.depth !== shownDepth) { scene.set(p.depth); depthLabel(p.depth); }
        tick();
        input.focus({ preventScroll: true });
    }

    /* show the dive and focus the box inside the tap, so phones open the keyboard */
    function opening() {
        $('step').textContent = stepLabel(1, 7);
        $('prompt').textContent = '';
        input.value = '';
        checking('', false);
        say('', '');
        show('dive');
        input.focus({ preventScroll: true });
        if (!window.matchMedia('(max-width: 859px)').matches) game.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
    }

    async function play() {
        // a double tap starts the dive once (and splashes once)
        if (state === 'starting') return;
        mode = 'daily';
        opening();
        state = 'starting';
        let s;
        try { s = sync(await source.start()); } catch (e) { return trouble(e); }
        if (s.done) return home();
        if (s.step === 0) scene.start();
        prompt(s);
    }

    /* an Unlimited dive in the picked pack (the server carries on one that's going) */
    async function playRun() {
        if (state === 'starting') return;
        mode = 'run';
        runPack = pack;
        opening();
        state = 'starting';
        let s;
        try {
            s = sync(await source.run(pack));
        } catch (e) {
            if (e.status === 400 || e.status === 429 || e.status === 503) {
                // the server said no (a pack not ready, or too many dives): say why at home
                state = 'home';
                show('home');
                $('unlSay').textContent = e.message;
                return;
            }
            return trouble(e);
        }
        if (s.step === 0) {
            scene.set(0);
            shownDepth = 0;
            $('depth').textContent = '0 m';
            scene.start();
        }
        prompt(s);
    }

    function tick() {
        if (state !== 'dive' && state !== 'outcome') return;
        const left = endsAt - now();
        const secs = Math.max(0, Math.ceil(left / 1000));
        $('secs').textContent = String(secs);
        const ring = $('ring');
        ring.style.strokeDashoffset = String(125.66 * (1 - Math.max(0, Math.min(1, left / 25000))));
        game.classList.toggle('is-low', state === 'dive' && left < 5000);
        if (state === 'dive' && secs > 0) {
            // a quiet tick each of the last 5 seconds, while the prompt is open
            if (secs <= 5 && secs !== ticked) { ticked = secs; sound('tick'); }
            // screen readers hear 10 and 5 seconds left, not every second
            if (secs <= 5 && told > 5) { told = 5; srSay('5 seconds left'); }
            else if (secs <= 10 && told > 10) { told = 10; srSay('10 seconds left'); }
        }
        if (state === 'dive' && left <= 0 && !busy) return timeUp();
        if (state === 'dive' && !raf) raf = requestAnimationFrame(function () { raf = 0; tick(); });
    }

    function timeUp() {
        state = 'outcome';
        input.value = '';
        lost = null;
        sound('wrong');
        say('Time’s up!', 'miss', '0 m');
        // the next prompt is asked for now and shows when the pause ends (its clock starts then)
        advance(true, Date.now());
    }

    const MISSES = {
        late: ['Time’s up!', '0 m'],
        blank: ['No answer', '0 m'],
        not: ['That one doesn’t count here', '0 m'],
        which: ['Too vague to count', '0 m'],
        unlisted: ['Not on our list yet', '0 m']
    };

    async function submit(e) {
        e.preventDefault();
        if (state !== 'dive' || busy) return;
        const text = input.value;
        if (!text.trim()) { nudge(); return; }
        busy = true;
        checking(text, true);
        const at = step;
        let r;
        for (let i = 0; ; i++) {
            // the same text again after a lost reply is a resend (the server may have had it)
            const again = i > 0 || (!!lost && lost.step === at && lost.text === text);
            try {
                r = sync(await (mode === 'run' ? source.runAnswer(dive, text, at, again)
                    : mode === 'round' ? source.duelAnswer(dive, text, at, again) : source.answer(dive, text, at, again)));
                break;
            } catch (err) {
                // not open yet by the server's clock (a prompt held during the pause): wait, then send again
                if (err.status === 425 && i < 3 && state === 'dive' && step === at) {
                    await wait(Math.min(2000, Math.max(50, Number(err.data && err.data.opensIn) || 300)));
                    continue;
                }
                if (err.status === 409) {
                    busy = false;
                    checking('', false);
                    lost = null;
                    // the server has moved on from this prompt (another tab, or it's over)
                    state = 'outcome';
                    input.value = '';
                    return advance();
                }
                lost = { step: at, text: text };
                // a lost connection: try again by itself, twice, while the prompt is still on
                if (err.offline && i < 2 && state === 'dive' && step === at && endsAt - now() > 1500) {
                    say('Lost the connection. Trying again…', 'hint');
                    await wait(1200);
                    continue;
                }
                busy = false;
                checking('', false);
                // nothing was counted: keep the prompt and the text, and let them send it again
                say('Connection problem, try again', 'hint', 'Nothing was counted. Press Dive to send it again.');
                input.focus({ preventScroll: true });
                return;
            }
        }
        busy = false;
        lost = null;
        checking('', false);
        if (!r.final) {
            // not a right answer: the same prompt stays open until a right answer or the clock
            if (r.kind === 'spell' || r.kind === 'which') sound('near');
            else if (r.kind !== 'blank') sound('wrong');
            if (r.kind === 'spell') say('Check your spelling?', 'hint', 'Fix it and dive again, or send it as it is.');
            else if (r.kind === 'which') say('Which one?', 'hint', 'Be a bit more exact.');
            else if (r.kind === 'blank') { say('', ''); nudge(); return; }   // no "checking…" left behind
            else if (r.kind === 'letter') {
                say('That doesn’t start with ' + (r.letter || 'that letter') + ', try another!', 'hint', '');
                input.value = '';
            }
            else {
                say(r.kind === 'not' ? 'That one doesn’t count here, try another!' : 'Not on our list, try another!', 'hint',
                    r.kind === 'unlisted' && r.logged ? 'Sent for review.' : '');
                input.value = '';
            }
            input.focus({ preventScroll: true });
            return;
        }
        state = 'outcome';
        const shown = Date.now();
        input.value = '';
        sound(r.kind === 'answer' ? 'right' : 'wrong', r.kind === 'answer' ? r.tier : undefined);
        if (r.kind === 'answer') {
            const tier = TIERS[r.tier - 1];
            const same = window.WhallionMatch.key(text) === window.WhallionMatch.key(r.name);
            say(tier.name + '! +' + r.points + ' m', 'tier t' + r.tier, same ? '' : 'Counted as ' + r.name, tier.mark);
            scene.dive(r.depth);
            depthLabel(r.depth);
        } else {
            const m = MISSES[r.kind] || MISSES.unlisted;
            say(m[0], 'miss', r.kind === 'unlisted' && r.logged ? 'Sent for review. 0 m for now.' : m[1]);
        }
        // the reply brought what comes next (an older server doesn't: ask after the pause, as before)
        if (r.next) after(r.next, shown);
        else setTimeout(advance, PAUSE);
    }

    function nudge() {
        input.classList.remove('is-nudge');
        void input.offsetWidth;
        input.classList.add('is-nudge');
        input.focus({ preventScroll: true });
    }

    /* the next prompt (or the end). With hold (after "Time's up") it's asked for straight
       away and shown when the pause that began at shownAt is over. */
    async function advance(hold, shownAt) {
        let n;
        for (let i = 0; ; i++) {
            try {
                n = sync(await (mode === 'run' ? source.runNext(dive, step, hold)
                    : mode === 'round' ? source.duelNext(dive, step, hold) : source.next(dive, step, hold)));
                break;
            } catch (e) {
                // a 1v1 that ended (or ran out of time) mid-round: back to its screen, saying why
                if (mode === 'round' && (e.status === 403 || e.status === 404 || e.status === 409)) return openDuel(roundDuel, e.message);
                // next is safe to repeat: it only moves on from the prompt shown
                if (!e.offline || i >= 2) return trouble(e);
                say('Lost the connection. Trying again…', 'hint');
                await wait(1500);
            }
        }
        return after(n, hold ? shownAt : 0);
    }

    /* what comes after a result or "Time's up", once the pause that began at shownAt is over
       (a held prompt also waits in prompt() until it opens) */
    async function after(n, shownAt) {
        await wait(Math.max(0, (shownAt || 0) + PAUSE - Date.now()));
        if (n.done) {
            sound('finish');
            return mode === 'round' ? openDuel(roundDuel) : results();
        }
        prompt(n);
    }

    /* ---------- results ---------- */
    /* what this dive earned: added once (a reload or another tab never pays twice) */
    function pearlsLine(p) {
        // an older server sends no pearls at all
        $('resPearlsBox').hidden = p === undefined;
        if (p === undefined) return;
        let text;
        if (p && p.amount > 0) {
            if (Pearls && p.claim) Pearls.claim(p.claim, p.amount);
            text = '+' + p.amount + ' Pearls';
        } else if (p && p.capped) {
            text = 'No Pearls this time: you’ve had today’s ' + ((day && day.unlimited && day.unlimited.perDay) || 3) + ' Pearl dives.';
        } else {
            text = 'No Pearls for this dive.';
        }
        $('resPearls').textContent = text;
        showBalance();
    }

    async function results(given) {
        state = 'results';
        const run = mode === 'run';
        let res = given;
        if (!res) {
            try { res = sync(await (run ? source.runResult(dive) : source.result(dive))); } catch (e) { return trouble(e); }
            try { day = sync(await source.today()); myName = day.name || null; } catch (e) { /* the countdown waits */ }
        }
        $('resKind').textContent = run ? 'Unlimited' : 'Daily Dive';
        $('resNo').textContent = run ? '· ' + (PACKS[res.pack] || '') : '#' + res.number;
        $('resDepth').textContent = res.depth + ' m';
        pearlsLine(res.pearls);
        if (run && PACKS[res.pack]) pickPack(res.pack);
        $('again').hidden = !run;
        $('toHome').textContent = run ? 'Change pack' : 'Play Unlimited';
        $('toHome').hidden = !run && !(day && day.unlimited);
        $('shareBox').hidden = run;
        $('boardBox').hidden = run;
        const list = $('resList');
        list.textContent = '';
        res.answers.forEach(function (a) { list.appendChild(answerRow(a, false)); });
        if (!run) {
            $('shareText').textContent = shareText(res);
            $('shareStatus').textContent = '';
            boardDay = res.day || null;
            $('nameForm').hidden = !!myName;
            $('nameStatus').textContent = '';
            // the whale panel moves onto the board; with no name yet it sits open next to the name box
            $('boardWhale').appendChild($('whaleBox'));
            $('whaleBox').open = !myName;
            loadBoard();
        }
        scene.set(res.depth);
        depthLabel(res.depth);
        show('results');
        countdown();
        game.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
    }

    /* one answer in a list: yours shows what you typed; the other player's in a 1v1
       (theirs) shows only the list's name for a right answer, never what they typed */
    function answerRow(a, theirs) {
        const li = document.createElement('li');
        li.className = 'Wh-row' + (a.tier ? ' t' + a.tier : ' is-miss');
        const m = document.createElement('span');
        m.className = 'Wh-row-mark';
        m.setAttribute('aria-hidden', 'true');
        m.textContent = mark(a);
        const main = document.createElement('div');
        main.className = 'Wh-row-main';
        const p = document.createElement('p');
        p.className = 'Wh-row-prompt';
        p.textContent = a.prompt;
        const said = document.createElement('p');
        said.className = 'Wh-row-said';
        if (theirs) said.textContent = a.tier && a.name ? a.name : 'No answer';
        else {
            said.textContent = a.said ? '“' + a.said + '”' : 'No answer';
            if (a.name && window.WhallionMatch.key(a.said) !== window.WhallionMatch.key(a.name)) said.textContent += ' → ' + a.name;
        }
        main.appendChild(p);
        main.appendChild(said);
        // approved on the admin page after the dive: what it added
        if (a.approved && !theirs) {
            const later = document.createElement('p');
            later.className = 'Wh-row-later';
            later.textContent = 'Approved later: +' + Math.max(0, (a.points || 0) - (a.was || 0)) + ' m';
            main.appendChild(later);
        }
        if (a.rarer && !theirs) {
            const r = document.createElement('p');
            r.className = 'Wh-row-rarer';
            r.textContent = 'Rarer: ' + a.rarer;
            main.appendChild(r);
        }
        const pts = document.createElement('span');
        pts.className = 'Wh-row-pts';
        pts.textContent = a.tier ? '+' + a.points + ' m' : '0 m';
        const label = document.createElement('small');
        label.textContent = a.tier ? TIERS[a.tier - 1].name : (MISSES[a.kind] || MISSES.unlisted)[0];
        pts.appendChild(label);
        li.appendChild(m);
        li.appendChild(main);
        li.appendChild(pts);
        return li;
    }

    function share() { return shareFrom($('shareText'), $('shareStatus')); }

    function isPhone() { return window.matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent); }

    /* share the text in box (a <pre>, or an <input> holding a link): phones get the share
       sheet (with sheet, if given, in place of the text), anything else copies it */
    async function shareFrom(box, status, sheet) {
        const field = box.tagName === 'INPUT';
        const text = field ? box.value : box.textContent;
        // a cancelled sheet is fine; any other failure copies instead
        if (navigator.share && isPhone()) {
            try {
                await navigator.share({ text: sheet || text });
                status.textContent = 'Shared!';
                return;
            } catch (e) {
                if (e && e.name === 'AbortError') { status.textContent = ''; return; }
            }
        }
        try {
            // some browsers wait on a permission prompt forever: give up after 1.5 s
            await Promise.race([navigator.clipboard.writeText(text), new Promise(function (ok, no) { setTimeout(no, 1500); })]);
            status.textContent = field ? 'Copied! Send it to a friend.' : 'Copied! Paste it anywhere.';
        } catch (e) {
            if (field) { box.focus(); box.select(); }
            else {
                const range = document.createRange();
                range.selectNodeContents(box);
                const sel = window.getSelection();
                sel.removeAllRanges();
                sel.addRange(range);
            }
            status.textContent = field ? 'Select the link and copy it.' : 'Select the text above and copy it.';
        }
    }

    /* ---------- the board and your name ---------- */
    let boardDay = null;

    /* a player's picture: one of our pfps or an OG whale; anything else, the first pfp */
    function picture(image, big) {
        const pic = document.createElement('img');
        pic.className = big ? 'Wh-vs-pic' : 'Wh-brow-pic';
        pic.alt = '';
        pic.width = big ? 64 : 32;
        pic.height = big ? 64 : 32;
        pic.loading = 'lazy';
        const pfp = typeof image === 'string' ? PFP_SAFE.exec(image) : null;
        const og = !pfp && typeof image === 'string' && IMAGE_SAFE.test(image);
        pic.src = pfp || og ? image : 'images/pfp/whale-0.svg';
        pic.style.setProperty('--seat-bg', og ? '#fffaf1' : Av ? Av.pfpColor(pfp ? Number(pfp[1]) : 0) : '#83c7b3');
        return pic;
    }

    async function loadBoard() {
        const list = $('boardList'), you = $('boardYou');
        let b;
        try { b = await source.board(boardDay); } catch (e) { you.textContent = 'The board isn’t reachable right now.'; return; }
        you.textContent = b.you ? 'You’re #' + b.you.place + ' on the board.' + (b.you.name ? '' : ' Pick a name to show up on it.') : '';
        list.textContent = '';
        if (!b.rows.length) {
            const li = document.createElement('li');
            li.className = 'Wh-brow is-empty';
            li.textContent = 'No names on the board yet. Pick one and be the first!';
            list.appendChild(li);
        }
        b.rows.forEach(function (r, i) {
            const li = document.createElement('li');
            li.className = 'Wh-brow' + (r.you ? ' is-you' : '');
            const place = document.createElement('span');
            place.className = 'Wh-brow-place';
            place.textContent = String(i + 1);
            const main = document.createElement('span');
            main.className = 'Wh-brow-main';
            const n = document.createElement('span');
            n.className = 'Wh-brow-name';
            n.textContent = r.name;
            const marks = document.createElement('span');
            marks.className = 'Wh-brow-marks';
            marks.setAttribute('aria-hidden', 'true');
            marks.textContent = (r.marks || []).map(function (t) { return t ? TIERS[t - 1].mark : MISS; }).join('');
            main.appendChild(n);
            main.appendChild(marks);
            const d = document.createElement('span');
            d.className = 'Wh-brow-depth';
            d.textContent = r.depth + ' m';
            li.appendChild(place);
            li.appendChild(picture(r.image));
            li.appendChild(main);
            li.appendChild(d);
            list.appendChild(li);
        });
    }

    async function saveName(e) {
        e.preventDefault();
        const status = $('nameStatus');
        const name = $('nameInput').value.trim();
        if (!name) { status.textContent = 'Type a name first.'; return; }
        status.textContent = 'Saving…';
        try {
            const r = await source.name(name, Av ? Av.payload() : null);
            myName = r.name;
            status.textContent = 'Saved! You’re on the board as ' + r.name + '.';
            $('nameForm').hidden = true;
            loadBoard();
        } catch (err) {
            status.textContent = err.offline ? 'Can’t reach the sea right now. Try again.' : err.message;
        }
    }

    /* your whale or pfp, saved under your name (once you have one); a failure shows in the
       whale panel itself, on home or on the board */
    async function saveWhale() {
        if (!myName || !Av) return;
        const status = $('whaleStatus');
        try {
            await source.name(myName, Av.payload());
            status.textContent = '';
            if (state === 'results' && mode === 'daily') loadBoard();
        } catch (e) {
            status.textContent = e.offline ? 'Can’t reach the sea right now. Try again.' : e.message;
        }
    }
    /* a new whale or pfp follows you onto the board */
    let avatarTimer = 0;
    document.addEventListener('lounge:avatar', function () {
        if (!myName || !Av) return;
        clearTimeout(avatarTimer);
        avatarTimer = setTimeout(saveWhale, 500);
    });
    /* a 1v1 just gave you your name: the whale you picked before goes with it */
    function named(you) {
        const fresh = !myName && you && you.name;
        if (you) myName = you.name;
        if (fresh) saveWhale();
    }

    /* ---------- 1v1: best of 3 against a friend ---------- */
    const DUEL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const WHY = { rarest: 'on the rarest answer', time: 'on time', first: 'by finishing first', forfeit: '(the other didn’t play it)' };
    const OFFLINE = 'Can’t reach the sea right now. Try again.';
    let pollTimer = 0, polls = 0;

    /* the address bar keeps the 1v1 on screen, so a reload comes back to it */
    function setDuelParam(id) {
        try {
            const u = new window.URL(location.href);
            if (id) u.searchParams.set('duel', id);
            else if (u.searchParams.has('duel')) u.searchParams.delete('duel');
            else return;
            if (u.href !== location.href) history.replaceState(null, '', u.pathname + u.search + u.hash);
        } catch (e) { /* an old browser: the address stays as it is */ }
    }

    function leaveDuel() {
        duelToken++;
        duelId = null;
        duelNow = null;
        clearTimeout(pollTimer);
        setDuelParam(null);
    }

    /* the 1v1 part of home: only when the server has it */
    function duelsHome() {
        const d = day.duels;
        $('duels').hidden = !d;
        if (!d) return;
        $('duoNameRow').hidden = !!myName;
        $('duoSay').textContent = '';
        const list = $('duoList');
        list.textContent = '';
        (d.list || []).forEach(function (x) {
            const li = document.createElement('li');
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'Wh-duo-item' + (x.turn ? ' is-turn' : '');
            const what = document.createElement('span');
            what.className = 'Wh-duo-what';
            what.textContent = duelLine(x);
            const go = document.createElement('span');
            go.className = 'Wh-duo-go';
            go.setAttribute('aria-hidden', 'true');
            go.textContent = x.turn ? 'Play ›' : '›';
            b.appendChild(what);
            b.appendChild(go);
            b.addEventListener('click', function () { openDuel(x.duel); });
            li.appendChild(b);
            list.appendChild(li);
        });
        const left = Math.max(0, (d.perDay || 0) - (d.paid || 0));
        $('duoPaid').textContent = left === 1 ? 'Your next finished 1v1 today earns Pearls: 50 to the winner, 10 to the loser.'
            : left ? 'Your next ' + left + ' finished 1v1s today earn Pearls: 50 to the winner, 10 to the loser.'
            : 'Today’s ' + d.perDay + ' Pearl 1v1s are done. Play on for fun!';
        recentHome(d.recent);
    }

    /* Recent 1v1s: the last 10 played to the end, by anyone (names, score, when; no answers) */
    function recentHome(rec) {
        const box = $('duoRecentBox'), list = $('duoRecent');
        box.hidden = !Array.isArray(rec);
        list.textContent = '';
        if (!Array.isArray(rec)) return;
        if (!rec.length) {
            const li = document.createElement('li');
            li.className = 'Wh-recent-item is-empty';
            li.textContent = 'No finished 1v1s yet. Challenge a friend and be the first!';
            list.appendChild(li);
        }
        rec.slice(0, 10).forEach(function (x) {
            const s = Array.isArray(x.score) ? x.score : [0, 0];
            const li = document.createElement('li');
            li.className = 'Wh-recent-item';
            const what = document.createElement('span');
            what.className = 'Wh-recent-what';
            what.textContent = String(x.winner) + ' beat ' + String(x.loser) + ' ' + s[0] + '–' + s[1];
            const when = document.createElement('time');
            when.className = 'Wh-recent-when';
            const at = Number(x.at);
            if (isFinite(at)) {
                when.dateTime = new Date(at).toISOString();
                when.title = new Date(at).toLocaleString();
                when.textContent = ago(at);
            }
            li.appendChild(what);
            li.appendChild(when);
            list.appendChild(li);
        });
    }

    /* "just now", "5 min ago", "3 h ago", "2 d ago", by the server's clock */
    function ago(at) {
        const m = Math.max(0, Math.floor((now() - at) / 60000));
        if (m < 1) return 'just now';
        if (m < 60) return m + ' min ago';
        const h = Math.floor(m / 60);
        return h < 24 ? h + ' h ago' : Math.floor(h / 24) + ' d ago';
    }

    /* one of your 1v1s on home, in a line */
    function duelLine(x) {
        const them = x.them || 'a friend', s = x.score || [0, 0];
        if (x.state === 'over') {
            if (x.won === true) return 'You beat ' + them + ' ' + s[0] + '–' + s[1];
            if (x.won === false) return them + ' beat you ' + s[1] + '–' + s[0];
            return x.how === 'unjoined' ? 'Nobody accepted your challenge in time' : 'You vs ' + them + ': time ran out';
        }
        if (x.state === 'late') return 'You vs ' + them + ': time’s up, the result is coming';
        if (x.state === 'open') return x.turn ? 'Waiting for a friend · play your rounds' : 'Waiting for a friend to accept';
        return x.turn ? 'Your turn vs ' + them : 'Waiting for ' + them;
    }

    async function newDuel(e) {
        if (e) e.preventDefault();
        const btn = $('duoNew'), msg = $('duoSay');
        if (btn.disabled || state !== 'home') return;
        const name = myName ? null : $('duoName').value.trim();
        if (!myName && !name) { msg.textContent = 'Pick a name first: the other player will see it.'; $('duoName').focus(); return; }
        btn.disabled = true;
        msg.textContent = '';
        let v;
        try { v = sync(await source.duelNew(name)); }
        catch (err) { msg.textContent = err.offline ? OFFLINE : err.message; return; }
        finally { btn.disabled = false; }
        if (state !== 'home') return;
        named(v.you);
        showDuel(v);
    }

    /* "New challenge" from a 1v1's screen: straight away if you have a name, else from home */
    async function againDuel() {
        const btn = $('duoAgain');
        if (btn.disabled) return;
        if (!myName) {
            await home();
            if (!$('duels').hidden) { $('duels').scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' }); $('duoName').focus({ preventScroll: true }); }
            return;
        }
        btn.disabled = true;
        let v;
        try { v = sync(await source.duelNew(null)); }
        catch (err) { $('duelSay').textContent = err.offline ? OFFLINE : err.message; return; }
        finally { btn.disabled = false; }
        if (state === 'duel') showDuel(v);
    }

    function showDuel(v) {
        duelToken++;
        state = 'duel';
        duelId = v.duel;
        polls = 0;
        setDuelParam(v.duel);
        renderDuel(v);
        $('duelSay').textContent = '';
    }

    /* open a 1v1 by its id (a link, the list on home, or the end of a round) */
    async function openDuel(id, note) {
        const token = ++duelToken;
        state = 'duel';
        duelId = id;
        polls = 0;
        clearTimeout(pollTimer);
        if (!DUEL_ID.test(id)) return duelGone('No such 1v1', 'Check the link, or start your own.');
        setDuelParam(id);
        let v;
        try {
            const got = await Promise.all([source.duel(id), source.today().catch(function () { return null; })]);
            if (token !== duelToken) return;
            if (got[1]) { day = sync(got[1]); myName = day.name || null; }
            v = sync(got[0]);
        } catch (e) {
            if (token !== duelToken) return;
            if (e.status === 404) return duelGone('No such 1v1', 'Check the link, or start your own.');
            return duelGone('Can’t reach the sea right now', 'Reload the page to try again.');
        }
        renderDuel(v);
        $('duelSay').textContent = note || '';
    }

    /* while you wait for the other player, look again every 30 s (for up to 20 minutes) */
    function schedulePoll() {
        clearTimeout(pollTimer);
        const v = duelNow;
        if (!v || !v.role || v.over || v.next || v.playing || polls >= 40) return;
        pollTimer = setTimeout(refreshDuel, 30000);
    }
    async function refreshDuel() {
        if (state !== 'duel' || !duelId || !duelNow || document.hidden) return;
        polls++;
        const token = duelToken, id = duelId;
        let v;
        try { v = sync(await source.duel(id)); } catch (e) { if (token === duelToken) schedulePoll(); return; }
        if (token === duelToken && state === 'duel') renderDuel(v);
    }

    function duelGone(title, sub) {
        duelNow = null;
        ['vs', 'joinForm', 'linkBox', 'duoPlay', 'roundList', 'duoPearlsBox', 'duoShareBox'].forEach(function (id) { $(id).hidden = true; });
        $('duoTitle').textContent = title;
        $('duoSub').textContent = sub;
        $('duoClock').textContent = '';
        $('duelSay').textContent = '';
        $('duoAgain').textContent = 'Start your own 1v1';
        $('duoAgain').hidden = false;
        show('duel');
    }

    /* one side of the 1v1: a whale and a name, or a question mark */
    function vsSide(el, who, empty) {
        el.textContent = '';
        if (who) el.appendChild(picture(who.image, true));
        else {
            const q = document.createElement('span');
            q.className = 'Wh-vs-pic Wh-vs-none';
            q.setAttribute('aria-hidden', 'true');
            q.textContent = '?';
            el.appendChild(q);
        }
        const n = document.createElement('span');
        n.className = 'Wh-vs-name';
        n.textContent = who ? who.name : empty;
        el.appendChild(n);
    }

    /* the headline and the line under it */
    function duelTexts(v) {
        const other = 'Start your own 1v1 instead.';
        if (!v.role) {
            const h = v.host.name, g = v.guest ? v.guest.name : 'a friend';
            if (v.over && v.over.winner) {
                const host = v.over.winner === 'host', s = v.over.score;
                return { title: (host ? h : g) + ' beat ' + (host ? g : h) + ' ' + (host ? s[0] + '–' + s[1] : s[1] + '–' + s[0]), sub: 'Fancy a go? Challenge a friend of your own.' };
            }
            if (v.over) return v.over.how === 'unjoined' ? { title: 'Nobody accepted this challenge in time', sub: other } : { title: 'This 1v1 ran out of time', sub: 'Nobody won. ' + other };
            if (v.canJoin) return { title: h + ' challenges you', sub: 'Best of 3 dives, with the same 7 prompts for both of you each round. Play your rounds whenever you like: the deeper dive wins the round.' };
            if (v.guest) return { title: h + ' vs ' + g, sub: 'Someone already accepted this challenge. ' + other };
            return { title: 'This challenge has run out of time', sub: other };
        }
        const them = v.them ? v.them.name : null, s = v.score;
        if (v.over) {
            const late = v.over.how === 'time' ? 'Won on time: the other rounds weren’t played within 48 hours.' : '';
            if (v.over.winner === 'you') return { title: 'You won ' + s[0] + '–' + s[1] + '!', sub: late };
            if (v.over.winner === 'them') return { title: them + ' won ' + s[1] + '–' + s[0], sub: late || 'So close! Fancy a rematch?' };
            if (v.over.how === 'unjoined') return { title: 'Nobody accepted in time', sub: 'A challenge lasts 48 hours. Send a new one!' };
            return { title: 'Time ran out: nobody won', sub: 'Neither of you won 2 rounds within 48 hours.' };
        }
        if (now() >= v.expiresAt) return { title: 'Time’s up', sub: 'The result comes in a few minutes.' };
        if (v.playing || v.next) {
            if (!them) return { title: 'Send the link to a friend', sub: 'You can play rounds 1 and 2 before they accept. They see your depths only once they’ve played the same round.' };
            return { title: 'Your turn: round ' + (v.playing || v.next), sub: 'Same prompts for both of you. Answers stay hidden until you’ve both played the round.' };
        }
        if (!them) return { title: 'Waiting for a friend to accept', sub: 'Your rounds are in. They stay hidden until your friend plays them too.' };
        return { title: 'Waiting for ' + them, sub: 'You’ll see their depths and answers once they’ve played the round.' };
    }

    function roundLine(who, what, side) {
        const p = document.createElement('p');
        p.className = 'Wh-round-line' + (side ? ' Wh-round-' + side : '');
        const w = document.createElement('span');
        w.className = 'Wh-round-who';
        w.textContent = who;
        const t = document.createElement('span');
        t.className = 'Wh-round-what';
        t.textContent = what;
        p.appendChild(w);
        p.appendChild(document.createTextNode(' '));
        p.appendChild(t);
        return p;
    }

    function answersBox(label, answers, theirs, open) {
        const box = document.createElement('details');
        box.className = 'Wh-round-answers ' + (theirs ? 'Wh-round-theirs' : 'Wh-round-mine');
        box.open = open;
        const sum = document.createElement('summary');
        sum.textContent = label;
        const list = document.createElement('ol');
        list.className = 'Wh-list';
        answers.forEach(function (a) { list.appendChild(answerRow(a, theirs)); });
        box.appendChild(sum);
        box.appendChild(list);
        return box;
    }

    /* a round: who won it, both depths (theirs once you've both played it), and the answers */
    function roundItem(v, r, opened) {
        const them = v.them ? v.them.name : 'Your friend', over = !!v.over;
        const li = document.createElement('li');
        li.className = 'Wh-round' + (r.winner === 'you' ? ' is-won' : r.winner === 'them' ? ' is-lost' : '');
        li.dataset.n = String(r.n);
        const head = document.createElement('p');
        head.className = 'Wh-round-head';
        const t = document.createElement('strong');
        t.textContent = 'Round ' + r.n;
        head.appendChild(t);
        if (r.winner) {
            head.appendChild(document.createTextNode(' '));
            const w = document.createElement('span');
            w.className = 'Wh-round-win';
            w.textContent = (r.winner === 'you' ? 'You won' : them + ' won') + (WHY[r.why] ? ' ' + WHY[r.why] : '');
            head.appendChild(w);
        }
        li.appendChild(head);
        if (r.n === 3 && !r.you.started && !r.them.done && !r.winner) {
            const decided = v.rounds[0].winner && v.rounds[0].winner === v.rounds[1].winner;
            li.appendChild(roundLine(over ? (decided ? 'Not needed' : 'Not played') : 'Only played if it’s 1–1', ''));
            return li;
        }
        const mine = r.you.done ? r.you.depth + ' m' : r.you.started ? (over ? 'didn’t finish' : 'are playing it now')
            : over ? 'didn’t play' : 'haven’t played yet';
        const theirs = r.them.done ? (r.them.depth !== null ? r.them.depth + ' m' : 'has played (you’ll see how deep after yours)')
            : over ? 'didn’t play' : 'hasn’t played yet';
        li.appendChild(roundLine('You', mine, 'you'));
        li.appendChild(roundLine(them, theirs, 'them'));
        if (r.you.answers) li.appendChild(answersBox('Your answers', r.you.answers, false, opened.has(r.n + 'mine')));
        if (r.them.answers) li.appendChild(answersBox(them + '’s answers', r.them.answers, true, opened.has(r.n + 'theirs')));
        return li;
    }

    function duelShareText(v) {
        const won = v.over.winner === 'you';
        const w = won ? v.you.name : v.them.name, l = won ? v.them.name : v.you.name;
        const s = won ? v.score : [v.score[1], v.score[0]];
        const depths = v.rounds.filter(function (r) { return r.you.done && r.them.depth !== null; })
            .map(function (r) { return (won ? r.you.depth + '–' + r.them.depth : r.them.depth + '–' + r.you.depth) + ' m'; });
        return w + ' beat ' + l + ' ' + s[0] + '–' + s[1] + ' in Whallion \u{1F40B}\n' +
            (depths.length ? depths.join(' · ') + '\n' : '') + '#TogetherWeWhale\n' + URL;
    }

    /* what this 1v1 earned you: added once (a reload or another tab never pays twice) */
    function duelPearlsLine(v) {
        const p = v.role && v.over ? v.pearls : null;
        $('duoPearlsBox').hidden = !p;
        if (!p) return;
        let text;
        if (p.amount > 0) {
            if (Pearls && p.claim) Pearls.claim(p.claim, p.amount);
            text = '+' + p.amount + ' Pearls';
        } else if (p.capped) {
            text = 'No Pearls this time: you’ve had today’s ' + ((day && day.duels && day.duels.perDay) || 3) + ' Pearl 1v1s.';
        } else {
            text = 'No Pearls for this 1v1.';
        }
        $('duoPearls').textContent = text;
        showBalance();
    }

    function renderDuel(v) {
        const fresh = !duelNow || duelNow.duel !== v.duel;
        duelNow = v;
        const player = !!v.role, over = v.over;
        $('vs').hidden = false;
        if (player) { vsSide($('vsYou'), v.you, ''); vsSide($('vsThem'), v.them, 'Your friend'); }
        else { vsSide($('vsYou'), v.host, ''); vsSide($('vsThem'), v.guest, v.canJoin ? 'You?' : '?'); }
        const sc = player ? v.score : over ? over.score : null;
        $('vsScore').textContent = sc ? sc[0] + ' – ' + sc[1] : 'vs';
        const t = duelTexts(v);
        $('duoTitle').textContent = t.title;
        $('duoSub').textContent = t.sub;

        $('joinForm').hidden = !(!player && v.canJoin);
        $('joinNameRow').hidden = !!myName;

        const lonely = player && v.role === 'host' && !v.them && !over;
        $('linkBox').hidden = !lonely;
        if (lonely) {
            $('linkText').value = URL + '?duel=' + v.duel;
            $('linkCopy').textContent = navigator.share && isPhone() ? 'Send link' : 'Copy link';
        }
        if (fresh) { $('linkStatus').textContent = ''; $('duoShareStatus').textContent = ''; }

        const n = player && !over ? (v.playing || v.next) : null;
        $('duoPlay').hidden = !n;
        if (n) $('duoPlay').textContent = v.playing ? 'Carry on with round ' + n : 'Play round ' + n;

        const list = $('roundList');
        const opened = new Set();
        if (!fresh) list.querySelectorAll('details[open]').forEach(function (d) {
            opened.add(d.closest('li').dataset.n + (d.classList.contains('Wh-round-theirs') ? 'theirs' : 'mine'));
        });
        list.textContent = '';
        list.hidden = !player;
        if (player) v.rounds.forEach(function (r) { list.appendChild(roundItem(v, r, opened)); });

        duelPearlsLine(v);
        if (player && over && (over.winner === 'you' || over.winner === 'them') && !cheered.has(v.duel)) {
            cheered.add(v.duel);
            sound(over.winner === 'you' ? 'win' : 'lose');
        }
        const shareable = player && over && over.winner && v.them;
        $('duoShareBox').hidden = !shareable;
        if (shareable) $('duoShareText').textContent = duelShareText(v);

        $('duoAgain').textContent = player ? 'New challenge' : 'Start your own 1v1';
        $('duoAgain').hidden = !(over || (!player && !v.canJoin));
        show('duel');
        duelClock();
        schedulePoll();
    }

    function duelClock() {
        const v = duelNow, el = $('duoClock');
        if (!v || v.over) { el.textContent = ''; return; }
        const left = v.expiresAt - now();
        el.textContent = left <= 0 ? 'Time’s up.' : (!v.role && v.canJoin ? 'Accept within ' : 'Ends in ') + clockText(left);
    }

    /* accept a challenge from its link */
    async function joinDuel(e) {
        e.preventDefault();
        const btn = $('joinBtn'), msg = $('duelSay');
        if (btn.disabled || !duelId) return;
        const name = myName ? null : $('joinName').value.trim();
        if (!myName && !name) { msg.textContent = 'Pick a name first: the other player will see it.'; $('joinName').focus(); return; }
        btn.disabled = true;
        msg.textContent = '';
        const id = duelId, token = duelToken;
        let v;
        try { v = sync(await source.duelJoin(id, name)); }
        catch (err) {
            if (token !== duelToken) return;
            if (err.offline) { msg.textContent = OFFLINE; return; }
            // taken, over or out of time: show the 1v1 as it is now, and why
            if (err.status === 409 && !/name/i.test(err.message)) return openDuel(id, err.message);
            msg.textContent = err.message;
            return;
        } finally { btn.disabled = false; }
        if (token !== duelToken) return;
        named(v.you);
        showDuel(v);
    }

    /* play your next round (or carry on with the one that's going) */
    async function playDuel() {
        const v = duelNow;
        if (state !== 'duel' || !v || !v.role) return;
        mode = 'round';
        roundDuel = v.duel;
        roundNo = v.playing || v.next || 1;
        duelToken++;
        clearTimeout(pollTimer);
        opening();
        state = 'starting';
        let s;
        try { s = sync(await source.duelPlay(roundDuel)); }
        catch (e) {
            if (e.status === 403 || e.status === 404 || e.status === 409) return openDuel(roundDuel, e.message);
            return trouble(e);
        }
        if (s.done) return openDuel(roundDuel);
        if (s.step === 0) {
            scene.set(0);
            shownDepth = 0;
            $('depth').textContent = '0 m';
            scene.start();
        }
        prompt(s);
    }

    function trouble(e) {
        state = 'error';
        show('dive');
        document.body.classList.remove('is-diving');
        if (e && e.status === 429) { say(e.message || 'Too many Dives from this network today. Please try again tomorrow.', 'miss', ''); return; }
        say('Something went wrong. Reload the page to carry on.', 'miss', e && e.message ? e.message : '');
    }

    /* ---------- phones: keep the dive above the on-screen keyboard ---------- */
    function fit() {
        const vv = window.visualViewport;
        const h = vv ? vv.height : window.innerHeight, top = vv ? vv.offsetTop : 0;
        game.style.setProperty('--vv-h', h + 'px');
        game.style.setProperty('--vv-top', top + 'px');
        game.classList.toggle('is-short', h < 600);
    }
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', fit);
        window.visualViewport.addEventListener('scroll', fit);
    }
    window.addEventListener('resize', fit);

    /* ---------- the tier list ---------- */
    TIERS.forEach(function (t, i) {
        const li = document.createElement('li');
        li.className = 'Wh-tier t' + (i + 1);
        const m = document.createElement('span');
        m.className = 'Wh-tier-mark';
        m.setAttribute('aria-hidden', 'true');
        m.textContent = t.mark;
        const n = document.createElement('strong');
        n.textContent = t.name;
        const p = document.createElement('span');
        p.textContent = '+' + t.points + ' m';
        li.appendChild(m);
        li.appendChild(n);
        li.appendChild(p);
        $('tiers').appendChild(li);
    });

    /* ---------- the sound button (labels as in Whale 2048) ---------- */
    function showMute(m) {
        const b = $('mute');
        b.textContent = m ? '\u{1F507}' : '\u{1F50A}';
        b.setAttribute('aria-pressed', m ? 'true' : 'false');
        b.setAttribute('aria-label', m ? 'Sound off — turn it on' : 'Sound on — mute');
    }
    if (Snd) {
        $('mute').hidden = false;
        showMute(Snd.isMuted());
        $('mute').addEventListener('click', function () {
            showMute(Snd.toggle());
            // mid-prompt, typing carries on
            if (state === 'dive') input.focus({ preventScroll: true });
        });
    }

    $('play').addEventListener('click', play);
    $('playUnl').addEventListener('click', playRun);
    $('again').addEventListener('click', playRun);
    $('toHome').addEventListener('click', function () { home(); });
    document.querySelectorAll('input[name="pack"]').forEach(function (i) {
        i.addEventListener('change', function () { if (i.checked) { pickPack(i.value); $('unlSay').textContent = ''; } });
    });
    $('answerForm').addEventListener('submit', submit);
    /* tapping Dive must not take focus from the box: on phones that closes
       the keyboard, and it won't reopen without another tap */
    $('send').addEventListener('mousedown', function (e) { e.preventDefault(); });
    $('send').addEventListener('touchend', function (e) {
        e.preventDefault();
        $('answerForm').dispatchEvent(new Event('submit', { cancelable: true }));
    });
    $('seeResults').addEventListener('click', function () { if (day && day.played) { mode = 'daily'; results(day.played); } });
    // another tab's Pearls (Whale Pool, a second Whallion tab) show when you come back
    window.addEventListener('storage', function (e) { if (!e.key || e.key === (Pearls && Pearls.STORE)) showBalance(); });
    $('share').addEventListener('click', share);
    $('nameForm').addEventListener('submit', saveName);
    $('duoForm').addEventListener('submit', newDuel);
    $('joinForm').addEventListener('submit', joinDuel);
    $('duoPlay').addEventListener('click', playDuel);
    $('linkCopy').addEventListener('click', function () {
        shareFrom($('linkText'), $('linkStatus'), 'Can you out-dive me? A best-of-3 1v1 in Whallion \u{1F40B}\n' + $('linkText').value);
    });
    $('linkText').addEventListener('focus', function () { $('linkText').select(); });
    $('duoShare').addEventListener('click', function () { shareFrom($('duoShareText'), $('duoShareStatus')); });
    $('duoAgain').addEventListener('click', againDuel);
    $('duoHome').addEventListener('click', function () { home(); });
    setInterval(countdown, 1000);
    document.addEventListener('visibilitychange', function () {
        if (document.hidden) return;
        if (state === 'dive') tick();
        // back on a 1v1 you're waiting on: look again now
        if (state === 'duel' && duelNow && duelNow.role && !duelNow.over) { polls = 0; refreshDuel(); }
    });

    /* a ?duel= link opens its 1v1; anything else, home */
    const linked = new URLSearchParams(location.search).get('duel');
    if (linked !== null) { $('home').hidden = true; openDuel(linked.trim()); }
    else home();

    window.WhallionPage = { shareText: shareText };
})();
