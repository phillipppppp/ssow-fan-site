/* ============================================================
   whallion-admin.js — the Whallion admin page (whallion-admin.html).

   Private: linked from nowhere and marked noindex. Until someone signs
   in it shows only the sign-in box: the page itself holds no answers,
   names or other data.

   The password is the WHALLION_ADMIN_PASSWORD secret on Whale-road. It's
   sent once, to admin_login, and never kept; the function answers with a
   pass that lasts 2 hours, which this tab keeps (sessionStorage) and sends
   with every admin_* action. A refused pass shows the sign-in box again.

   Everything players typed, and every name, is shown with textContent.
   ?backend=local talks to tools/dev-whallion.ts on localhost:8790.
   ============================================================ */
(function () {
    'use strict';

    const $ = function (id) { return document.getElementById(id); };
    const STORE = 'ssow-whallion-admin';
    const TIERS = (window.WhallionMatch && window.WhallionMatch.TIERS) || [
        { name: 'Minnow', points: 10 }, { name: 'Clownfish', points: 20 }, { name: 'Dolphin', points: 35 },
        { name: 'Orca', points: 50 }, { name: 'Blue Whale', points: 75 }, { name: 'Whallion', points: 100 }
    ];
    const PACKS = { general: 'General', ocean: 'Ocean & Sea Life', crypto: 'Crypto & Web3', ssow: 'SSoW' };
    const FLAGS = { fast: 'Too fast', network: 'Busy network' };

    const cfg = window.WHALE_ROAD_CONFIG || {};
    const local = /[?&]backend=local(&|$)/.test(location.search);
    const api = local ? 'http://localhost:8790'
        : cfg.supabaseUrl ? cfg.supabaseUrl.replace(/\/+$/, '') + '/functions/v1/whallion?forceFunctionRegion=ap-northeast-1' : '';   // next to the database (Tokyo)

    let session = readSession();        // { pass, expires } for this tab
    let tab = 'review';
    let search = '', offset = 0, nameSearch = '';
    let serverNow = Date.now();          // the server's clock, from the last list
    const tokens = { review: 0, decided: 0, names: 0 };   // a slow reply never paints over a newer one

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
                headers: { 'content-type': 'text/plain;charset=UTF-8' },   // no pre-check; the function reads JSON whatever the type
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

    /* an admin_* action with the pass; a refused pass (or the admin page switched off) signs out */
    async function admin(action, body) {
        if (!session) { signedOut(''); throw new Error('Please sign in again.'); }
        try {
            return await call(Object.assign({ action: action, pass: session.pass }, body || {}));
        } catch (e) {
            if (e.status === 401) signedOut('Please sign in again.');
            else if (e.status === 503) signedOut(e.message);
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

    function button(cls, text) {
        const b = el('button', 'Btn ' + cls, text);
        b.type = 'button';
        return b;
    }

    function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

    function tierLabel(t) { const x = TIERS[t - 1]; return x ? x.name : 'tier ' + t; }

    function ago(t) {
        if (typeof t !== 'number' || !isFinite(t)) return '';
        const s = Math.max(0, Math.round((serverNow - t) / 1000));
        if (s < 60) return 'just now';
        const m = Math.round(s / 60);
        if (m < 60) return m + ' min ago';
        const h = Math.round(m / 60);
        if (h < 48) return h + ' h ago';
        return Math.round(h / 24) + ' days ago';
    }

    function say(text) { $('say').textContent = text || ''; }

    /* ---------- signing in and out ---------- */

    async function signIn(e) {
        e.preventDefault();
        const box = $('pw');
        const pw = box.value;
        if (!pw) { $('signSay').textContent = 'Type the password first.'; box.focus(); return; }
        $('signBtn').disabled = true;
        $('signSay').textContent = 'Signing in…';
        try {
            const r = await call({ action: 'admin_login', password: pw });
            box.value = '';
            keepSession({ pass: r.pass, expires: r.expires });
            $('signSay').textContent = '';
            signedIn();
        } catch (err) {
            box.value = '';
            $('signSay').textContent = err.message;
            box.focus();
        } finally {
            $('signBtn').disabled = false;
        }
    }

    function signedIn() {
        $('signin').hidden = true;
        $('admin').hidden = false;
        say('');
        loadPool();
        show('review');
    }

    function clearLists() {
        ['reviewList', 'decidedList', 'nameList'].forEach(function (id) { $(id).textContent = ''; });
        ['pool', 'reviewCount', 'nameNote', 'say'].forEach(function (id) { $(id).textContent = ''; });
        $('more').hidden = true;
    }

    function signedOut(message) {
        keepSession(null);
        tokens.review++; tokens.decided++; tokens.names++;
        clearLists();
        $('admin').hidden = true;
        $('signin').hidden = false;
        $('signSay').textContent = message || '';
        $('pw').value = '';
    }

    /* ---------- the Daily pool ---------- */

    async function loadPool() {
        try {
            const p = await admin('admin_pool');
            const line = $('pool');
            const th = p.themes;
            line.textContent = 'Unused Daily prompts: ' + p.general + ' General, ' + p.ocean + ' Ocean (about ' + plural(p.days, 'day', 'days') + ')' +
                (th ? '. Theme lists left: Crypto & Web3 ' + th.crypto + ', SSoW ' + th.ssow + ', Philippines ' + th.philippines : '');
            line.classList.toggle('is-low', p.days < 14);
        } catch (e) { /* the line stays empty; the lists say what went wrong */ }
    }

    /* ---------- tabs ---------- */

    function show(which) {
        tab = which;
        [['review', 'tabReview'], ['decided', 'tabDecided'], ['names', 'tabNames']].forEach(function (x) {
            $(x[0]).hidden = x[0] !== which;
            $(x[1]).setAttribute('aria-pressed', String(x[0] === which));
        });
        say('');
        if (which === 'review') loadReview(false);
        else if (which === 'decided') loadDecided();
        else loadNames();
    }

    /* ---------- to review ---------- */

    async function loadReview(more) {
        const my = ++tokens.review;
        const from = more ? offset : 0;
        let r;
        try { r = await admin('admin_list', { status: 'new', search: search, offset: from }); } catch (e) { if (session) say('Couldn’t load the list: ' + e.message); return; }
        if (my !== tokens.review) return;
        serverNow = typeof r.now === 'number' ? r.now : Date.now();
        const list = $('reviewList');
        if (!more) list.textContent = '';
        r.rows.forEach(function (x) { list.appendChild(reviewRow(x)); });
        offset = from + r.rows.length;
        $('more').hidden = offset >= r.total;
        $('reviewCount').textContent = r.total === 0
            ? (search ? 'Nothing waiting matches that.' : 'Nothing waiting. All caught up!')
            : r.total + ' waiting' + (search ? ' that match' : '') + (r.total > offset ? ', showing ' + offset : '') + '.';
    }

    function chips(x) {
        const box = el('p', 'Wa-chips');
        box.appendChild(el('span', 'Wa-chip', PACKS[x.pack] || x.pack));
        if (x.today) box.appendChild(el('span', 'Wa-chip is-today', 'Today’s Daily'));
        if (x.letter) box.appendChild(el('span', 'Wa-chip', 'Starts with ' + x.letter));
        if (x.names) box.appendChild(el('span', 'Wa-chip', 'People'));
        if (x.retired) box.appendChild(el('span', 'Wa-chip is-off', 'Retired prompt'));
        return box;
    }

    function reviewRow(x) {
        const li = el('li', 'Wa-item');
        li.appendChild(chips(x));
        li.appendChild(el('p', 'Wa-prompt', x.text));
        li.appendChild(el('p', 'Wa-said', x.example));
        const seen = (x.players ? plural(x.players, 'player', 'players') + ' · ' : '') + plural(x.count, 'time', 'times') + ' · last seen ' + ago(x.lastSeen);
        li.appendChild(el('p', 'Wa-meta', seen));
        const status = el('p', 'Wa-status');
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        const actions = el('div', 'Wa-actions');
        const approve = button('Btn--primary Wa-approve', 'Approve…');
        const reject = button('Wa-reject', 'Reject');
        const undo = button('Wa-undo', 'Undo');
        undo.hidden = true;
        actions.appendChild(approve);
        actions.appendChild(reject);
        const form = approveForm(x, li, status, actions);
        form.hidden = true;
        li.appendChild(actions);
        li.appendChild(form);
        li.appendChild(status);
        li.appendChild(undo);

        approve.addEventListener('click', function () {
            form.hidden = false;
            actions.hidden = true;
            status.textContent = '';
            form.querySelector('.Wa-name').focus();
        });
        reject.addEventListener('click', async function () {
            approve.disabled = reject.disabled = true;
            status.textContent = 'Rejecting…';
            try {
                await admin('admin_reject', { id: x.id });
                actions.hidden = true;
                li.classList.add('is-done');
                status.textContent = 'Rejected. It won’t be logged again.';
                undo.hidden = false;
            } catch (e) {
                status.textContent = e.message;
            } finally {
                approve.disabled = reject.disabled = false;
            }
        });
        undo.addEventListener('click', async function () {
            undo.disabled = true;
            try {
                const r = await admin('admin_unreject', { id: x.id });
                if (r.undone) {
                    undo.hidden = true;
                    li.classList.remove('is-done');
                    actions.hidden = false;
                    status.textContent = 'Back on the review list.';
                } else {
                    status.textContent = 'Couldn’t undo: it was decided another way. Reload the list.';
                }
            } catch (e) {
                status.textContent = e.message;
            } finally {
                undo.disabled = false;
            }
        });
        return li;
    }

    /* approve: the name (what they typed, which can be tidied up), other spellings, the
       rarity and "never show it as an example", then "Are you sure?" */
    function approveForm(x, li, status, actions) {
        const form = el('form', 'Wa-form');
        form.noValidate = true;
        const uid = 'a' + x.id;

        const nameLabel = el('label', 'Wa-label', 'Name');
        nameLabel.htmlFor = uid + '-name';
        const name = el('input', 'Wa-input Wa-name');
        name.id = uid + '-name';
        name.maxLength = 80;
        name.value = x.example;
        name.spellcheck = false;

        const aliasLabel = el('label', 'Wa-label', 'Other spellings ');
        aliasLabel.htmlFor = uid + '-aliases';
        aliasLabel.appendChild(el('span', 'Wa-hint', '(optional, commas between)'));
        const aliases = el('input', 'Wa-input Wa-aliases');
        aliases.id = uid + '-aliases';
        aliases.maxLength = 400;
        aliases.spellcheck = false;

        const tiers = el('fieldset', 'Wa-tiers');
        tiers.appendChild(el('legend', 'Wa-label', 'Rarity'));
        TIERS.forEach(function (t, i) {
            const lab = el('label', 'Wa-tier t' + (i + 1));
            const r = el('input');
            r.type = 'radio';
            r.name = 'tier-' + x.id;
            r.value = String(i + 1);
            lab.appendChild(r);
            lab.appendChild(el('span', '', t.name + ' · ' + t.points + ' m'));
            tiers.appendChild(lab);
        });

        const hideLab = el('label', 'Wa-check');
        const hide = el('input', 'Wa-hidden');
        hide.type = 'checkbox';
        hideLab.appendChild(hide);
        hideLab.appendChild(el('span', '', 'Never show it as an example'));

        const go = el('button', 'Btn Btn--primary Wa-go', 'Approve');
        go.type = 'submit';
        const cancel = button('Wa-cancel', 'Cancel');
        const row = el('div', 'Wa-form-actions');
        row.appendChild(go);
        row.appendChild(cancel);

        const confirm = el('div', 'Wa-confirm');
        confirm.hidden = true;
        const sure = el('p', 'Wa-sure');
        const yes = button('Btn--primary Wa-yes', 'Yes, approve');
        const no = button('Wa-no', 'Back');
        const yn = el('div', 'Wa-form-actions');
        yn.appendChild(yes);
        yn.appendChild(no);
        confirm.appendChild(sure);
        confirm.appendChild(yn);

        [nameLabel, name, aliasLabel, aliases, tiers, hideLab, row, confirm].forEach(function (n) { form.appendChild(n); });

        let pick = null;
        function picked() { const r = form.querySelector('input[name="tier-' + x.id + '"]:checked'); return r ? Number(r.value) : null; }
        function spellings() { return aliases.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean); }

        form.addEventListener('submit', function (e) {
            e.preventDefault();
            pick = picked();
            if (!name.value.trim()) { status.textContent = 'Give it a name.'; name.focus(); return; }
            if (!pick) { status.textContent = 'Pick a rarity.'; return; }
            status.textContent = '';
            sure.textContent = 'Approve “' + name.value.trim() + '” as ' + tierLabel(pick) + ' (' + TIERS[pick - 1].points + ' m)? It can’t be undone.';
            row.hidden = true;
            confirm.hidden = false;
            yes.focus();
        });
        no.addEventListener('click', function () { confirm.hidden = true; row.hidden = false; go.focus(); });
        cancel.addEventListener('click', function () {
            form.hidden = true;
            actions.hidden = false;
            status.textContent = '';
        });
        yes.addEventListener('click', async function () {
            yes.disabled = no.disabled = true;
            status.textContent = 'Approving…';
            try {
                const r = await admin('admin_approve', { id: x.id, name: name.value.trim(), aliases: spellings(), tier: pick, hidden: hide.checked });
                form.hidden = true;
                li.classList.add('is-done', 'is-approved');
                status.textContent = 'Approved as ' + tierLabel(r.answer.tier) + '.' + (r.rescored ? ' ' + plural(r.rescored, 'dive', 'dives') + ' re-scored.' : '');
            } catch (e) {
                status.textContent = e.message;
                confirm.hidden = true;
                row.hidden = false;
            } finally {
                yes.disabled = no.disabled = false;
            }
        });
        return form;
    }

    /* ---------- recently decided ---------- */

    async function loadDecided() {
        const my = ++tokens.decided;
        let r;
        try { r = await admin('admin_list', { status: 'done' }); } catch (e) { if (session) say('Couldn’t load the list: ' + e.message); return; }
        if (my !== tokens.decided) return;
        serverNow = typeof r.now === 'number' ? r.now : Date.now();
        const list = $('decidedList');
        list.textContent = '';
        if (!r.rows.length) list.appendChild(el('li', 'Wa-item is-empty', 'Nothing decided yet.'));
        r.rows.forEach(function (x) { list.appendChild(decidedRow(x)); });
    }

    function decidedRow(x) {
        const li = el('li', 'Wa-item is-' + x.status);
        li.appendChild(chips(x));
        li.appendChild(el('p', 'Wa-prompt', x.text));
        li.appendChild(el('p', 'Wa-said', x.example));
        let what = x.status === 'rejected' ? 'Rejected' : x.status === 'accepted' ? 'Approved' : x.status;
        if (x.status === 'accepted' && x.answer) {
            what = 'Approved as ' + tierLabel(x.answer.tier);
            if (window.WhallionMatch && window.WhallionMatch.key(x.answer.name) !== window.WhallionMatch.key(x.example)) what += ' (as a spelling of “' + x.answer.name + '”)';
        }
        li.appendChild(el('p', 'Wa-meta', what + (x.decidedAt ? ' · ' + ago(x.decidedAt) : '')));
        const status = el('p', 'Wa-status');
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        li.appendChild(status);
        if (x.status === 'rejected') {
            const undo = button('Wa-undo', 'Undo');
            li.appendChild(undo);
            undo.addEventListener('click', async function () {
                undo.disabled = true;
                try {
                    const r = await admin('admin_unreject', { id: x.id });
                    status.textContent = r.undone ? 'Back on the review list.' : 'Couldn’t undo: it was decided another way.';
                    if (r.undone) { undo.hidden = true; li.classList.add('is-undone'); }
                } catch (e) {
                    status.textContent = e.message;
                } finally {
                    undo.disabled = false;
                }
            });
        }
        return li;
    }

    /* ---------- names ---------- */

    async function loadNames() {
        const my = ++tokens.names;
        let r;
        try { r = await admin('admin_players', { search: nameSearch }); } catch (e) { if (session) say('Couldn’t load the names: ' + e.message); return; }
        if (my !== tokens.names) return;
        $('nameNote').textContent = nameSearch
            ? (r.rows.length ? 'Names containing “' + nameSearch + '”.' : 'No name contains “' + nameSearch + '”.')
            : (r.rows.length ? 'Today’s board, hidden names included.' : 'Nobody on today’s board yet.');
        const list = $('nameList');
        list.textContent = '';
        r.rows.forEach(function (x, i) { list.appendChild(nameRow(x, nameSearch ? null : i + 1)); });
    }

    function nameRow(x, place) {
        const li = el('li', 'Wa-item Wa-prow' + (x.hidden ? ' is-hidden' : ''));
        li.appendChild(el('span', 'Wa-place', place ? String(place) : ''));
        const main = el('div', 'Wa-pmain');
        main.appendChild(el('span', 'Wa-pname', x.name));
        const tags = el('span', 'Wa-chips');
        const hiddenChip = el('span', 'Wa-chip is-off', 'Hidden');
        hiddenChip.hidden = !x.hidden;
        tags.appendChild(hiddenChip);
        if (x.flagged) tags.appendChild(el('span', 'Wa-chip is-flag', FLAGS[x.flagged] || x.flagged));
        main.appendChild(tags);
        li.appendChild(main);
        li.appendChild(el('span', 'Wa-pdepth', typeof x.depth === 'number' ? x.depth + ' m' : 'No dive today'));
        const b = button('Wa-hide', x.hidden ? 'Show' : 'Hide');
        b.setAttribute('aria-label', (x.hidden ? 'Show ' : 'Hide ') + x.name + (x.hidden ? ' on the board' : ' from the board'));
        li.appendChild(b);
        b.addEventListener('click', async function () {
            b.disabled = true;
            try {
                const r = await admin('admin_hide', { player: x.player, hidden: !x.hidden });
                x.hidden = r.hidden;
                b.textContent = x.hidden ? 'Show' : 'Hide';
                b.setAttribute('aria-label', (x.hidden ? 'Show ' : 'Hide ') + x.name + (x.hidden ? ' on the board' : ' from the board'));
                hiddenChip.hidden = !x.hidden;
                li.classList.toggle('is-hidden', x.hidden);
                say(x.hidden ? '“' + x.name + '” is hidden from the board.' : '“' + x.name + '” is on the board again.');
            } catch (e) {
                say(e.message);
            } finally {
                b.disabled = false;
            }
        });
        return li;
    }

    /* ---------- wiring ---------- */

    $('signForm').addEventListener('submit', signIn);
    $('signOut').addEventListener('click', function () { signedOut('Signed out.'); $('pw').focus(); });
    $('tabReview').addEventListener('click', function () { show('review'); });
    $('tabDecided').addEventListener('click', function () { show('decided'); });
    $('tabNames').addEventListener('click', function () { show('names'); });
    $('searchForm').addEventListener('submit', function (e) {
        e.preventDefault();
        search = $('search').value.trim();
        loadReview(false);
    });
    $('more').addEventListener('click', function () { loadReview(true); });
    $('nameForm').addEventListener('submit', function (e) {
        e.preventDefault();
        nameSearch = $('nameSearch').value.trim();
        loadNames();
    });

    if (session) signedIn();
    else signedOut('');
})();
