/* ============================================================
   Whale World — the owner's page for names (world/admin.html).

   Private: linked from nowhere and marked noindex. Until someone signs
   in it shows only the sign-in box.

   The password is the WORLD_ADMIN_PASSWORD secret, for this page only:
   it opens nothing else on the site. It is sent once and never kept;
   the server answers with a pass that lasts 2 hours, which this tab
   keeps (sessionStorage) and sends with every question. What the
   server does with each question: supabase/functions/whale-world/admin.ts

   Names come from players, so everything goes on the page as text,
   never as HTML. This is the only page that shows wallet addresses.
   ============================================================ */

(function () {
    'use strict';

    const $ = function (id) { return document.getElementById(id); };
    const STORE = 'ssow-world-admin', MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;

    /* inside another page there is no box for the password, only a link to the real page */
    if (document.documentElement.hasAttribute('data-framed')) { $('framed').hidden = false; return; }

    /* on this computer: the test server (tools/world-phone.js), which lets nobody else in here */
    const LOCAL = /^(localhost|127(\.\d+){3})$/.test(location.hostname);
    const CLOUD = ((window.WHALE_ROAD_CONFIG || {}).supabaseUrl || '').replace(/\/+$/, '') + '/functions/v1/whale-world?forceFunctionRegion=ap-northeast-1';      /* next to the database (Tokyo) */

    let session = null;                 /* { pass, expires }, for this tab */
    let turn = 0;                       /* a slow answer never paints over a newer one */
    let looking = null;                 /* what the list shows: null is all names, else { whale } or { name } */

    try { const s = JSON.parse(sessionStorage.getItem(STORE) || 'null'); if (s && typeof s.pass === 'string') session = s; } catch (e) { /* sign in again */ }
    function keep(s) {
        session = s;
        try { if (s) sessionStorage.setItem(STORE, JSON.stringify(s)); else sessionStorage.removeItem(STORE); } catch (e) { /* private mode: this page view only */ }
    }

    /* ---------- the server ---------- */

    async function call(question) {
        const stop = new AbortController(), timer = setTimeout(function () { stop.abort(); }, 20000);
        let res, data;
        try {
            res = await fetch(LOCAL ? '/gate' : CLOUD, {
                method: 'POST', headers: { 'content-type': 'text/plain;charset=UTF-8' }, body: JSON.stringify(question),
                cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: stop.signal
            });
            data = await res.json().catch(function () { return null; });
        } catch (e) {
            throw new Error('Can’t reach the server right now.');
        } finally { clearTimeout(timer); }
        if (res.ok && data) return data;
        throw Object.assign(new Error((data && data.error) || 'Something went wrong. Please try again.'), { status: res.status });
    }

    async function ask(action, set) {
        try { return await call(Object.assign({ action: action, pass: session ? session.pass : '' }, set)); }
        catch (e) { if (e.status === 401 || e.status === 503) signedOut(e.message); throw e; }
    }

    /* ---------- small helpers ---------- */

    function el(tag, look, text) {
        const n = document.createElement(tag);
        if (look) n.className = look;
        if (text !== undefined) n.textContent = text;
        return n;
    }
    function button(text, does, look) {
        const b = el('button', 'Btn' + (look ? ' ' + look : ''), text);
        b.type = 'button';
        b.addEventListener('click', does);
        return b;
    }
    const plural = function (n, one, many) { return Number(n || 0).toLocaleString('en-US') + ' ' + (n === 1 ? one : many); };
    const say = function (text) { $('say').textContent = text || ''; };
    function ago(ms) {
        if (ms < MINUTE) return 'just now';
        const a = ms >= DAY ? [Math.floor(ms / DAY), 'day'] : ms >= HOUR ? [Math.floor(ms / HOUR), 'hour'] : [Math.floor(ms / MINUTE), 'minute'];
        return a[0] + ' ' + a[1] + (a[0] === 1 ? '' : 's') + ' ago';
    }

    /* does the job of a button once, however often it is pressed, and shows what went wrong */
    async function once(b, where, job) {
        if (b.disabled) return;
        b.disabled = true;
        where.textContent = '';
        try { await job(); } catch (e) { where.textContent = e.message; } finally { b.disabled = false; }
    }

    /* a button that asks first */
    function asking(holder, label, question, yes, where, job) {
        return button(label, function () {
            holder.querySelectorAll('.Wa-confirm, .Wa-form').forEach(function (old) { old.remove(); });
            const box = el('div', 'Wa-confirm'), row = el('div', 'Wa-form-actions');
            const go = button(yes, function () { once(go, where, job); }, 'Btn--primary');
            row.append(go, button('No', function () { box.remove(); }));
            box.append(el('p', 'Wa-sure', question), row);
            holder.append(box);
            go.focus();
        });
    }

    /* ---------- signing in and out ---------- */

    $('signForm').addEventListener('submit', function (e) {
        e.preventDefault();
        const password = $('pw').value;
        if (!password) { $('signSay').textContent = 'Type the password first.'; $('pw').focus(); return; }
        once($('signBtn'), $('signSay'), async function () {
            $('signSay').textContent = 'Signing in…';
            try {
                const r = await call({ action: 'admin_login', password: password });
                keep({ pass: r.pass, expires: r.expires });
                signedIn();
            } finally { $('pw').value = ''; }
        });
    });

    function signedIn() {
        $('signin').hidden = true; $('signSay').textContent = '';
        $('admin').hidden = false;
        looking = null; $('find').value = '';
        show('players');
    }

    function signedOut(message) {
        keep(null); turn++;
        ['people', 'count', 'words', 'banned', 'town', 'say'].forEach(function (id) { $(id).textContent = ''; });
        ['find', 'word', 'pw'].forEach(function (id) { $(id).value = ''; });
        $('admin').hidden = true;
        $('signin').hidden = false;
        $('signSay').textContent = message || '';
    }
    $('signOut').addEventListener('click', function () { signedOut(''); $('pw').focus(); });

    /* ---------- the three parts ---------- */

    const TABS = [['players', 'tabPlayers', people], ['list', 'tabList', words], ['town', 'tabTown', town]];
    function show(which) {
        TABS.forEach(function (t) {
            $(t[0]).hidden = t[0] !== which;
            $(t[1]).setAttribute('aria-pressed', String(t[0] === which));
        });
        load(TABS.find(function (t) { return t[0] === which; })[2]);
    }
    TABS.forEach(function (t) { $(t[1]).addEventListener('click', function () { show(t[0]); }); });

    /* asks and paints; job(mine): mine() is false when something newer was asked meanwhile */
    async function load(job) {
        const now = ++turn;
        say('');
        try { await job(function () { return now === turn; }); } catch (e) { if (now === turn && session) say(e.message); }
    }

    /* ---------- players ---------- */

    $('findForm').addEventListener('submit', function (e) {
        e.preventDefault();
        const text = $('find').value.trim(), number = /^#?\s*(\d{1,6})$/.exec(text);
        looking = !text ? null : number ? { whale: Number(number[1]) } : { name: text };
        load(people);
    });
    $('all').addEventListener('click', function () { looking = null; $('find').value = ''; load(people); });
    $('more').addEventListener('click', function () { load(function (mine) { return people(mine, $('people').children.length); }); });

    async function people(mine, from) {
        const r = looking ? await ask('admin_find', looking) : await ask('admin_names', { offset: from || 0 });
        if (!mine()) return;
        const rows = r.rows.slice();
        /* the owner of the whale, and who walks with it, also when they have no name yet */
        if (looking && looking.whale !== undefined) [r.here, r.owner].forEach(function (w) { if (w && !rows.some(function (p) { return p.wallet === w; })) rows.unshift({ wallet: w }); });
        if (!from) $('people').textContent = '';
        rows.forEach(function (p) { $('people').append(person(p, r)); });
        const shown = $('people').children.length;
        $('count').textContent = looking ? (rows.length ? '' : 'No player found.') + (looking.whale !== undefined && !r.owner ? ' We can’t look up who owns whale #' + looking.whale + ' right now.' : '')
            : r.total ? plural(r.total, 'player has a name', 'players have a name') : 'Nobody has a name yet.';
        $('more').hidden = !!looking || shown >= r.total;
        $('all').hidden = !looking;
    }

    function person(p, r) {
        const li = el('li', 'Wa-item'), chips = el('div', 'Wa-chips'), status = el('p', 'Wa-status'), acts = el('div', 'Wa-actions');
        const whale = r.whale !== undefined ? r.whale : p.whale;
        const chip = function (text, look) { chips.append(el('span', 'Wa-chip' + (look ? ' ' + look : ''), text)); };
        const again = function () { return load(people); };
        const does = function (label, action, set) { const b = button(label, function () { once(b, status, async function () { await ask(action, Object.assign({ wallet: p.wallet }, set)); await again(); }); }); return b; };
        status.setAttribute('role', 'status');

        const name = el('p', 'Ad-name');
        name.append(p.name ? el('span', '', p.name) : el('span', 'is-none', 'No name yet'));
        if (p.whale !== undefined && p.whale !== null) name.append(' #' + p.whale);
        if (p.badge) chip('Team', 'is-team');
        if (p.hidden) chip('Hidden', 'is-flag');
        if (r.whale !== undefined && p.wallet === r.owner) chip('Owns whale #' + r.whale);
        if (p.here || (r.here && p.wallet === r.here)) chip('In town', 'is-today');
        li.append(name);
        if (chips.childNodes.length) li.append(chips);
        if (p.changed && p.name) li.append(el('p', 'Wa-meta', 'Name from ' + ago(r.now - p.changed)));
        li.append(el('p', 'Ad-wallet', p.wallet));

        acts.append(button(p.name ? 'Give another name' : 'Give a name', function () { giving(li, p, whale, status, again); }));
        if (p.name) {
            acts.append(p.hidden ? does('Show name again', 'admin_hide', { hidden: false }) : does('Hide name', 'admin_hide', { hidden: true }));
            acts.append(does(p.badge ? 'Take the badge away' : 'Give the gold badge', 'admin_badge', { badge: !p.badge }));
            acts.append(asking(li, 'Reset name', 'Take “' + p.name + '” away? The player picks a new name, and nobody can use this one any more.', 'Yes, reset it', status, async function () {
                await ask('admin_reset', { wallet: p.wallet, name: p.name }); await again();
            }));
        }
        li.append(acts, status);
        return li;
    }

    /* the form to give somebody a name, also a reserved one */
    function giving(li, p, whale, status, again) {
        document.querySelectorAll('#people .Wa-form, #people .Wa-confirm').forEach(function (old) { old.remove(); });
        const form = el('form', 'Wa-form'), label = el('label', 'Wa-label', 'Name'), field = el('input', 'Wa-input'), check = el('label', 'Wa-check'), box = el('input'), row = el('div', 'Wa-form-actions');
        field.id = 'give-name'; label.htmlFor = 'give-name';
        Object.assign(field, { type: 'text', maxLength: 16, autocomplete: 'off', spellcheck: false });
        box.type = 'checkbox'; box.checked = !!p.badge;
        check.append(box, el('span', '', 'Gold badge for the team'));
        const go = button('Give this name', function () { /* the form does it */ }, 'Btn--primary');
        go.type = 'submit';
        row.append(go, button('Cancel', function () { form.remove(); status.textContent = ''; }));
        form.append(label, field, el('p', 'Wa-hint', 'A reserved name is fine here. It belongs to this wallet, and the 7 days start now.'), check, row);
        form.noValidate = true;
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            once(go, status, async function () {
                await ask('admin_give', { wallet: p.wallet, whale: whale === undefined ? null : whale, name: field.value, badge: box.checked });
                await again();
            });
        });
        li.append(form);
        field.focus();
    }

    /* ---------- the reserved names ---------- */

    $('wordForm').addEventListener('submit', function (e) {
        e.preventDefault();
        const name = $('word').value.trim();
        if (!name) { say('Type a name first.'); return; }
        load(async function (mine) {
            const r = await ask('admin_list_add', { name: name, inside: $('inside').checked });
            await words(mine);
            if (!mine()) return;
            $('word').value = ''; $('inside').checked = false;
            say(r.who.length ? r.who.map(function (p) { return p.name + (p.whale === null ? '' : ' (#' + p.whale + ')'); }).join(', ') + (r.who.length === 1 ? ' has' : ' have') + ' this name already and keep' + (r.who.length === 1 ? 's' : '') + ' it. You can reset it under Players.' : '');
        });
    });

    async function words(mine) {
        const r = await ask('admin_list');
        if (!mine()) return;
        const line = function (text, note, label, action, set) {
            const li = el('li', 'Wa-item'), row = el('div', 'Ad-word'), status = el('p', 'Wa-status');
            const b = button(label, function () { once(b, status, async function () { await ask(action, set); await load(words); }); });
            const left = el('div'); left.append(el('p', 'Wa-pname', text)); if (note) left.append(el('p', 'Wa-hint', note));
            row.append(left, b); li.append(row, status);
            return li;
        };
        $('words').replaceChildren.apply($('words'), r.list.map(function (w) { return line(w.name, w.inside ? 'Also as a word in longer names' : '', 'Take off the list', 'admin_list_drop', { name: w.name }); }));
        $('banned').replaceChildren.apply($('banned'), r.banned.map(function (w) { return line(w.name, '', 'Allow again', 'admin_unban', { id: w.id }); }));
        $('bannedPart').hidden = !r.banned.length;
    }

    /* ---------- the town ---------- */

    async function town(mine) {
        const r = await ask('admin_town');
        if (!mine()) return;
        const part = $('town'), status = el('p', 'Wa-status'), acts = el('div', 'Wa-actions');
        const turnTo = function (closed) { return async function () { await ask('admin_close', { closed: closed }); await load(town); }; };
        acts.append(r.closed
            ? asking(part, 'Open the town square', 'Open the town square for everybody again?', 'Yes, open it', status, turnTo(false))
            : asking(part, 'Close the town square', 'Close the town square? Nobody can come in, and whoever is inside is back at the entrance within 5 minutes.', 'Yes, close it', status, turnTo(true)));
        part.replaceChildren(
            el('h2', 'Wa-title', r.closed ? 'The town square is closed' : 'The town square is open'),
            el('p', '', plural(r.here, 'whale is', 'whales are') + ' walking around right now. ' + plural(r.names, 'player has a name.', 'players have a name.')),
            el('p', 'Wa-meta', 'Who owns which whale was last checked: ' + (r.checked ? ago(r.now - r.checked) : 'not yet') + '. Staked whales: ' + (r.staked ? ago(r.now - r.staked) : 'not yet') + '.'),
            acts, status);
    }

    if (session && session.expires > Date.now()) signedIn(); else signedOut('');
})();
