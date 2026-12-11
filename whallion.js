/* Whallion: the page. Home, the dive, the results and the board, driven
   by the whallion function on Supabase (or tools/dev-whallion.ts with
   ?backend=local). Everything the server sends is shown with textContent. */
(function () {
    'use strict';
    const TIERS = window.WhallionMatch.TIERS;
    const MISS = '\u{1FAE7}';
    const URL = 'https://ssow-fan-site.vercel.app/whallion.html';
    const PAUSE = 1500;                 // how long an outcome stays up
    const source = serverSource();
    const $ = function (id) { return document.getElementById(id); };
    const game = $('game'), input = $('answer');
    const scene = window.WhallionDive.create($('sea'), { whale: 'images/pfp/whale-0.svg' });
    const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let offset = 0;                     // server clock minus this browser's
    let day = null;                     // the last today()
    let dive = null, step = 0, endsAt = 0, state = 'idle', busy = false, shownDepth = 0, raf = 0;
    let myName = null;                  // your board name, once picked

    function sync(r) { if (r && typeof r.now === 'number') offset = r.now - Date.now(); return r; }
    function now() { return Date.now() + offset; }
    function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }

    /* ---------- the server: one POST per action, with this browser's key ---------- */
    function serverSource() {
        const cfg = window.WHALE_ROAD_CONFIG || {};
        const local = /[?&]backend=local(&|$)/.test(location.search);
        const api = local ? 'http://localhost:8790'
            : cfg.supabaseUrl ? cfg.supabaseUrl.replace(/\/+$/, '') + '/functions/v1/whallion' : '';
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

        async function call(body) {
            if (!api) throw new Error('The game server isn’t set up yet.');
            const ctl = new AbortController();
            const timer = setTimeout(function () { ctl.abort(); }, 10000);
            let res;
            try {
                res = await fetch(api, {
                    method: 'POST',
                    headers: { 'content-type': 'application/json' },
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
                throw err;
            }
            return data;
        }

        return {
            today: function () { return call({ action: 'today' }); },
            start: function () { return call({ action: 'start' }); },
            answer: function (d, text, s) { return call({ action: 'answer', dive: d, text: text, step: s }); },
            next: function (d, s) { return call({ action: 'next', dive: d, step: s }); },
            result: function (d) { return call({ action: 'result', dive: d }); },
            name: function (n) { return call({ action: 'name', name: n }); },
            board: function (d) { return call({ action: 'board', day: d }); }
        };
    }

    /* ---------- the share text: spoiler-free ---------- */
    function mark(a) { return a.tier ? TIERS[a.tier - 1].mark : MISS; }
    function shareText(result) {
        return 'Whallion Dive #' + result.number + ' · ' + result.depth + ' m\n' +
            result.answers.map(mark).join('') + '\n#TogetherWeWhale\n' + URL;
    }

    /* ---------- screens ---------- */
    function show(id) {
        ['home', 'dive', 'results'].forEach(function (s) { $(s).hidden = s !== id; });
        document.body.classList.toggle('is-diving', id === 'dive');
        if (id === 'dive') fit();
    }

    function clockText(ms) {
        const s = Math.max(0, Math.floor(ms / 1000));
        const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60;
        return h + ':' + (m < 10 ? '0' : '') + m + ':' + (x < 10 ? '0' : '') + x;
    }
    function countdown() {
        if (!day) return;
        const left = day.resetsAt - now();
        const at = new Date(day.resetsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        const text = 'Next dive in ' + clockText(left) + ', at ' + at + ' your time';
        $('countdown').textContent = text;
        $('resNext').textContent = text;
        if (left <= 0 && (state === 'home' || state === 'results')) { day = null; home(); }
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
        try { day = sync(await source.today()); } catch (e) { return trouble(e); }
        myName = day.name || null;
        // a dive still going from before midnight keeps its own number
        $('diveNo').textContent = '#' + (day.active || day.number);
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

    function prompt(p) {
        if ($('dive').hidden) show('dive');
        dive = p.dive || dive;
        step = p.step;
        endsAt = p.endsAt;
        state = 'dive';
        busy = false;
        $('step').textContent = 'Prompt ' + (p.step + 1) + ' of ' + (p.total || 7);
        $('prompt').textContent = p.prompt.text;
        // the box isn't cleared here: anything typed during the pause is kept
        say('', '');
        if (typeof p.depth === 'number' && p.depth !== shownDepth) { scene.set(p.depth); depthLabel(p.depth); }
        tick();
        input.focus({ preventScroll: true });
    }

    async function play() {
        // show the dive and focus the box inside the tap, so phones open the keyboard
        $('step').textContent = 'Prompt 1 of 7';
        $('prompt').textContent = '';
        input.value = '';
        say('', '');
        show('dive');
        input.focus({ preventScroll: true });
        if (!window.matchMedia('(max-width: 859px)').matches) game.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
        let s;
        try { s = sync(await source.start()); } catch (e) { return trouble(e); }
        if (s.done) return home();
        if (s.step === 0) scene.start();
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
        if (state === 'dive' && left <= 0 && !busy) return timeUp();
        if (state === 'dive' && !raf) raf = requestAnimationFrame(function () { raf = 0; tick(); });
    }

    function timeUp() {
        state = 'outcome';
        input.value = '';
        say('Time’s up!', 'miss', '0 m');
        setTimeout(advance, PAUSE);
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
        let r;
        try {
            r = sync(await source.answer(dive, text, step));
        } catch (err) {
            busy = false;
            if (err.status === 409) {
                // the server has moved on from this prompt (another tab, or it's over)
                state = 'outcome';
                input.value = '';
                return advance();
            }
            // nothing was counted: keep the prompt and the text, and let them send it again
            say('Connection problem, try again', 'hint', 'Nothing was counted. Press Dive to send it again.');
            input.focus({ preventScroll: true });
            return;
        }
        busy = false;
        if (!r.final) {
            // not a right answer: the same prompt stays open until a right answer or the clock
            if (r.kind === 'spell') say('Check your spelling?', 'hint', 'Fix it and dive again, or send it as it is.');
            else if (r.kind === 'which') say('Which one?', 'hint', 'Be a bit more exact.');
            else if (r.kind === 'blank') { nudge(); return; }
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
        input.value = '';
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
        setTimeout(advance, PAUSE);
    }

    function nudge() {
        input.classList.remove('is-nudge');
        void input.offsetWidth;
        input.classList.add('is-nudge');
        input.focus({ preventScroll: true });
    }

    async function advance() {
        let n;
        for (let i = 0; ; i++) {
            try {
                n = sync(await source.next(dive, step));
                break;
            } catch (e) {
                // next is safe to repeat: it only moves on from the prompt shown
                if (!e.offline || i >= 2) return trouble(e);
                say('Lost the connection. Trying again…', 'hint');
                await wait(1500);
            }
        }
        if (n.done) return results();
        prompt(n);
    }

    /* ---------- results ---------- */
    async function results(given) {
        state = 'results';
        let res = given;
        if (!res) {
            try { res = sync(await source.result(dive)); } catch (e) { return trouble(e); }
            try { day = sync(await source.today()); myName = day.name || null; } catch (e) { /* the countdown waits */ }
        }
        $('resNo').textContent = '#' + res.number;
        $('resDepth').textContent = res.depth + ' m';
        const list = $('resList');
        list.textContent = '';
        res.answers.forEach(function (a) {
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
            said.textContent = a.said ? '“' + a.said + '”' : 'No answer';
            if (a.name && window.WhallionMatch.key(a.said) !== window.WhallionMatch.key(a.name)) said.textContent += ' → ' + a.name;
            main.appendChild(p);
            main.appendChild(said);
            if (a.rarer) {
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
            list.appendChild(li);
        });
        $('shareText').textContent = shareText(res);
        $('shareStatus').textContent = '';
        boardDay = res.day || null;
        $('nameForm').hidden = !!myName;
        $('nameStatus').textContent = '';
        loadBoard();
        scene.set(res.depth);
        depthLabel(res.depth);
        show('results');
        countdown();
        game.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
    }

    async function share() {
        const text = $('shareText').textContent;
        const status = $('shareStatus');
        // phones: the share sheet; a cancelled sheet is fine, any other failure copies instead
        const phone = window.matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
        if (navigator.share && phone) {
            try {
                await navigator.share({ text: text });
                status.textContent = 'Shared!';
                return;
            } catch (e) {
                if (e && e.name === 'AbortError') { status.textContent = ''; return; }
            }
        }
        try {
            // some browsers wait on a permission prompt forever: give up after 1.5 s
            await Promise.race([navigator.clipboard.writeText(text), new Promise(function (ok, no) { setTimeout(no, 1500); })]);
            status.textContent = 'Copied! Paste it anywhere.';
        } catch (e) {
            const range = document.createRange();
            range.selectNodeContents($('shareText'));
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
            status.textContent = 'Select the text above and copy it.';
        }
    }

    /* ---------- the board and your name ---------- */
    let boardDay = null;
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
            const r = await source.name(name);
            myName = r.name;
            status.textContent = 'Saved! You’re on the board as ' + r.name + '.';
            $('nameForm').hidden = true;
            loadBoard();
        } catch (err) {
            status.textContent = err.offline ? 'Can’t reach the sea right now. Try again.' : err.message;
        }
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

    $('play').addEventListener('click', play);
    $('answerForm').addEventListener('submit', submit);
    /* tapping Dive must not take focus from the box: on phones that closes
       the keyboard, and it won't reopen without another tap */
    $('send').addEventListener('mousedown', function (e) { e.preventDefault(); });
    $('send').addEventListener('touchend', function (e) {
        e.preventDefault();
        $('answerForm').dispatchEvent(new Event('submit', { cancelable: true }));
    });
    $('seeResults').addEventListener('click', function () { if (day && day.played) results(day.played); });
    $('share').addEventListener('click', share);
    $('nameForm').addEventListener('submit', saveName);
    setInterval(countdown, 1000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && state === 'dive') tick(); });
    home();

    window.WhallionPage = { shareText: shareText };
})();
