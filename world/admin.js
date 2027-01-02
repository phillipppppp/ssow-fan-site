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
   never as HTML. This is the only page that shows Discord names and the
   whale numbers of other players.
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
    let looking = null;                 /* what the list shows: null is all names, else { whale }, { id: of the Discord account } or { name }: in town or at Discord */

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
        ask('admin_town').then(reportTab, function () { /* the page says it anyway */ });
    }
    function reportTab(r) { $('tabReports').textContent = r.reports ? 'Reports (' + r.reports + ')' : 'Reports'; }

    function signedOut(message) {
        keep(null); turn++;
        ['people', 'count', 'reported', 'reportCount', 'words', 'banned', 'town', 'say'].forEach(function (id) { $(id).textContent = ''; });
        ['find', 'word', 'pw'].forEach(function (id) { $(id).value = ''; });
        reportTab({});
        $('admin').hidden = true;
        $('signin').hidden = false;
        $('signSay').textContent = message || '';
    }
    $('signOut').addEventListener('click', function () { signedOut(''); $('pw').focus(); });

    /* ---------- the four parts ---------- */

    const TABS = [['players', 'tabPlayers', people], ['reports', 'tabReports', reports], ['list', 'tabList', words], ['town', 'tabTown', town]];
    function show(which) {
        ['town', 'reported', 'reportCount'].forEach(function (id) { $(id).textContent = ''; });      /* nothing old that would be replaced under your finger */
        TABS.forEach(function (t) {
            $(t[0]).hidden = t[0] !== which;
            $(t[1]).setAttribute('aria-pressed', String(t[0] === which));
        });
        open = TABS.find(function (t) { return t[0] === which; })[2];
        load(open);
    }
    TABS.forEach(function (t) { $(t[1]).addEventListener('click', function () { show(t[0]); }); });

    /* asks and paints; job(mine): mine() is false when something newer was asked meanwhile */
    let open = null;                    /* what paints the part you see. Something that ends after you went on to another part doesn't paint any more */
    async function load(job) {
        if (job !== open && TABS.some(function (t) { return t[2] === job; })) return;
        const now = ++turn;
        say('');
        try { await job(function () { return now === turn; }); } catch (e) { if (now === turn && session) say(e.message); }
    }

    /* ---------- players ---------- */

    $('findForm').addEventListener('submit', function (e) {
        e.preventDefault();
        const text = $('find').value.trim(), number = /^#?\s*(\d{1,6})$/.exec(text);
        looking = !text ? null : number ? { whale: Number(number[1]) } : /^\d{15,20}$/.test(text) ? { id: text } : { name: text };
        load(people);
    });
    $('all').addEventListener('click', function () { looking = null; $('find').value = ''; load(people); });
    $('more').addEventListener('click', function () { load(function (mine) { return people(mine, $('people').children.length); }); });

    async function people(mine, from) {
        const r = looking ? await ask('admin_find', looking) : await ask('admin_names', { offset: from || 0 });
        if (!mine()) return;
        if (!from) $('people').textContent = '';
        r.rows.forEach(function (p) { $('people').append(person(p, r.now)); });
        const shown = $('people').children.length;
        $('count').textContent = !looking ? (r.total ? plural(r.total, 'player has a name', 'players have a name') : 'Nobody has a name yet.')
            : !r.total ? 'No player found. Players show up here after their first login.' : r.total > shown ? 'These are ' + shown + ' of ' + r.total + ' players. Type more of the name.' : '';
        $('more').hidden = !!looking || shown >= r.total;
        $('all').hidden = !looking;
    }

    function person(p, now) {
        const li = el('li', 'Wa-item'), chips = el('div', 'Wa-chips'), status = el('p', 'Wa-status'), acts = el('div', 'Wa-actions');
        const chip = function (text, look) { chips.append(el('span', 'Wa-chip' + (look ? ' ' + look : ''), text)); };
        const again = function () { return load(people); };
        const does = function (label, action, set) { const b = button(label, function () { once(b, status, async function () { await ask(action, Object.assign({ id: p.id }, set)); await again(); }); }); return b; };
        status.setAttribute('role', 'status');

        const name = el('p', 'Ad-name');
        name.append(p.name ? el('span', '', p.name) : el('span', 'is-none', 'No name yet'));
        if (p.badge) chip('Team', 'is-team');
        if (p.tester) chip('Tester', 'is-team');
        if (p.hidden) chip('Hidden', 'is-flag');
        if (p.here) chip('In town', 'is-today');
        if (p.quiet) chip(quiet(p, now), 'is-flag');
        li.append(name);
        if (chips.childNodes.length) li.append(chips);
        li.append(el('p', 'Wa-meta', (p.whale === null ? 'No whale number yet' : 'Whale #' + p.whale + (p.verified ? ', checked' : ', not verified')) + (p.wallets ? '. ' + plural(p.wallets, 'checked wallet', 'checked wallets') : '')));
        /* Only the @name belongs to one account. The others anybody can pick, also those of somebody else: so it says which is which. A
           name may be written from right to left: <bdi> keeps it from turning the text around it. */
        const who = el('p', 'Ad-who', 'Discord: '), shown = el('p', 'Wa-meta', 'Shown as “'), id = el('p', 'Wa-meta', 'Discord ID ');
        who.append(el('bdi', '', '@' + p.discord.name));
        [[p.discord.shown, '” at Discord'], [p.discord.nick, '” in our server']].filter(function (n) { return n[0]; }).forEach(function (n, i) { if (i) shown.append(', and as “'); shown.append(el('bdi', '', n[0]), n[1]); });
        id.append(el('span', 'Ad-id', p.id));
        li.append(who);
        if (shown.children.length) li.append(shown);
        li.append(id, el('p', 'Wa-meta', (p.name && p.changed ? 'Name from ' + ago(now - p.changed) + '. ' : '') + 'Last here ' + ago(now - p.seen) + '. Role checked ' + ago(now - p.checked) + '.'));

        acts.append(button(p.name ? 'Give another name' : 'Give a name', function () { giving(li, p, status, again); }));
        if (p.name) {
            acts.append(p.hidden ? does('Show name again', 'admin_hide', { hidden: false }) : does('Hide name', 'admin_hide', { hidden: true }));
            acts.append(does(p.badge ? 'Take the badge away' : 'Give the gold badge', 'admin_badge', { badge: !p.badge }));
            acts.append(asking(li, 'Reset name', 'Take “' + p.name + '” away? The player picks a new name, and nobody can use this one any more.', 'Yes, reset it', status, async function () {
                await ask('admin_reset', { id: p.id, name: p.name }); await again();
            }));
        }
        silence(li, acts, p, status, again);
        acts.append(does(p.tester ? 'Not a tester any more' : 'Make a tester', 'admin_tester', { tester: !p.tester }));
        li.append(acts, status);
        return li;
    }

    /* ---------- the chat: who may only read, and what was reported ---------- */

    const EVER = 250000000000000;       /* a time so far away means: banned */
    function quiet(p, now) {
        const left = p.quiet - now, a = left > DAY - MINUTE ? [Math.ceil(left / DAY), 'day'] : left > HOUR - MINUTE ? [Math.ceil(left / HOUR), 'hour'] : [Math.max(1, Math.ceil(left / MINUTE)), 'minute'];
        return p.quiet > EVER ? 'Banned from chat' : 'Muted in chat for ' + a[0] + ' ' + a[1] + (a[0] === 1 ? '' : 's');
    }
    /* the buttons for it. The player can still walk and read. */
    function silence(li, acts, p, status, again) {
        const set = async function (time) {
            const r = await ask('admin_quiet', { id: p.id, time: time });
            await again();
            if (r.late) say('Saved, but Cloudflare didn’t answer. It counts within 7 minutes.');
        };
        if (p.quiet) { const b = button('Let them chat again', function () { once(b, status, function () { return set(null); }); }); acts.append(b); return; }
        acts.append(button('Mute in chat', function () {
            li.querySelectorAll('.Wa-confirm, .Wa-form').forEach(function (old) { old.remove(); });
            const box = el('div', 'Wa-confirm'), row = el('div', 'Wa-form-actions');
            [['hour', '1 hour'], ['day', '1 day'], ['week', '7 days'], ['ever', 'Ban from chat']].forEach(function (t) { const b = button(t[1], function () { once(b, status, function () { return set(t[0]); }); }, 'Btn--primary'); row.append(b); });
            row.append(button('Cancel', function () { box.remove(); }));
            box.append(el('p', 'Wa-sure', 'For how long? The player can still walk and read, but not write.'), row);
            li.append(box);
            row.firstChild.focus();
        }));
    }
    async function reports(mine) {
        const r = await ask('admin_reports');
        if (!mine()) return;
        reportTab({ reports: r.total });
        $('reportCount').textContent = !r.total ? 'Nothing has been reported.' : plural(r.total, 'message', 'messages') + (r.total > r.rows.length ? '. These are the newest ' + r.rows.length + '.' : '');
        $('reported').replaceChildren.apply($('reported'), r.rows.map(function (m) {
            const p = m.player, li = el('li', 'Wa-item'), status = el('p', 'Wa-status'), acts = el('div', 'Wa-actions'), again = function () { return load(reports); };
            const name = el('p', 'Ad-name'), words = el('p', 'Ad-said'), who = el('p', 'Ad-who', 'Discord: '), by = el('p', 'Wa-meta', 'Reported by ');
            status.setAttribute('role', 'status');
            name.append(el('bdi', '', m.as));
            words.append(el('bdi', '', m.words));
            who.append(el('bdi', '', '@' + p.discord.name));
            m.by.forEach(function (n, i) { if (i) by.append(', '); by.append(el('bdi', '', n)); });
            li.append(name, words);
            if (p.quiet) { const chips = el('div', 'Wa-chips'); chips.append(el('span', 'Wa-chip is-flag', quiet(p, r.now))); li.append(chips); }
            li.append(el('p', 'Wa-meta', 'Said ' + ago(r.now - m.said) + (p.name && p.name !== m.as ? '. The name is “' + p.name + '” now' : '') + '.'), who, by);
            silence(li, acts, p, status, again);
            const done = button('Done, delete it', function () { once(done, status, async function () { await ask('admin_report_drop', { message: m.message }); await again(); }); });
            acts.append(done);
            li.append(acts, status);
            return li;
        }));
    }

    /* the form to give somebody a name, also a reserved one */
    function giving(li, p, status, again) {
        document.querySelectorAll('#people .Wa-form, #people .Wa-confirm').forEach(function (old) { old.remove(); });
        const form = el('form', 'Wa-form'), label = el('label', 'Wa-label', 'Name'), field = el('input', 'Wa-input'), check = el('label', 'Wa-check'), box = el('input'), row = el('div', 'Wa-form-actions');
        field.id = 'give-name'; label.htmlFor = 'give-name';
        Object.assign(field, { type: 'text', maxLength: 16, autocomplete: 'off', spellcheck: false });
        box.type = 'checkbox'; box.checked = !!p.badge;
        check.append(box, el('span', '', 'Gold badge for the team'));
        const go = button('Give this name', function () { /* the form does it */ }, 'Btn--primary');
        go.type = 'submit';
        row.append(go, button('Cancel', function () { form.remove(); status.textContent = ''; }));
        form.append(label, field, el('p', 'Wa-hint', 'A reserved name is fine here. It belongs to this Discord account, and the 7 days start now. Look at the @name first: the other names at Discord can be picked by anybody.'), check, row);
        form.noValidate = true;
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            once(go, status, async function () {
                await ask('admin_give', { id: p.id, name: field.value, badge: box.checked });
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
        /* a switch: how it stands, and the one button that changes it. It asks first */
        const part = function (head, texts, label, question, yes, action, set) {
            const box = el('div', 'Ad-switch'), status = el('p', 'Wa-status'), acts = el('div', 'Wa-actions');
            status.setAttribute('role', 'status');
            if (label) acts.append(asking(box, label, question, yes, status, async function () { await ask(action, set); await load(town); }));
            box.append.apply(box, [el('h2', 'Wa-title', head)].concat(texts, acts, status));
            return box;
        };
        const about = [
            el('p', '', plural(r.here, 'whale is', 'whales are') + ' walking around right now. ' + plural(r.players, 'player has', 'players have') + ' logged in, ' + Number(r.names).toLocaleString('en-US') + ' of them ' + (r.names === 1 ? 'has' : 'have') + ' a name.'),
            el('p', 'Wa-meta', 'To keep one player out, take the holder role away in Discord. The town notices that within 17 minutes.')];
        reportTab(r);
        $('town').replaceChildren(together(r, part), chat(r, part), snowballs(r, part),
            r.closed ? part('The town square is closed', about, 'Open the town square', 'Open the town square for everybody again?', 'Yes, open it', 'admin_close', { closed: false })
                : part('The town square is open', about, 'Close the town square', 'Close the town square? Nobody can come in, and whoever is inside is back at the entrance within 5 minutes. Somebody with a changed page can still walk among the others for up to 7 minutes: to stop that at once, turn seeing each other off first.', 'Yes, close it', 'admin_close', { closed: true }),
            r.check ? part('Only whales in checked wallets count', [el('p', '', 'Players show that a wallet is theirs with a code in their OpenSea bio, and pick one of the OG whales in it.')], 'Let players type their number again', 'Whoever has the holder role can type any whale number then, and nobody checks it. The checked wallets stay saved.', 'Yes, let them type', 'admin_check', { on: false })
                : part('Players type the number of their whale', [el('p', '', 'Nobody checks it, so their profile says “not verified”.')], 'Count only checked whales', 'Whoever has no checked wallet yet is back at the entrance within 5 minutes, and gets a code for the OpenSea bio there. First we try whether OpenSea and the SSoW indexer answer.', 'Yes, only checked whales', 'admin_check', { on: true }));
    }

    /* the buttons of a switch with three places, without the one where it is. late: what to say when Cloudflare didn't hear it. always: this one is there all the same */
    function choices(box, is, action, late, always) {
        const acts = box.querySelector('.Wa-actions'), status = box.querySelector('.Wa-status');
        return function (mode, label, question, yes) {
            if (is === mode && mode !== always) return;
            acts.append(asking(box, label, question, yes, status, async function () {
                const did = await ask(action, { mode: mode });
                await load(town);
                if (did.late) say(late);
            }));
        };
    }

    /* The chat has a switch of its own: without it whales still see each other walk. */
    function chat(r, part) {
        const NOW = { off: 'The chat is off', testers: 'Only testers can chat', everybody: 'Everybody in town can chat' };
        const box = part(NOW[r.chat], [el('p', '', r.chat === 'off' ? 'Nobody can write or read messages.' : 'Messages go to everybody who takes part and is in town. They are not kept, only reported ones. Players who hide can only read.'),
            r.together === 'off' ? el('p', 'Wa-meta', 'It only works while whales see each other, and that is off right now.') : el('p', 'Wa-meta', 'Turning it off doesn’t stop whales from seeing each other.')]);
        const to = choices(box, r.chat, 'admin_chat', 'It is off, but Cloudflare didn’t answer. Whoever chats right now still can for up to 7 minutes.');
        to('off', 'Turn the chat off', 'Nobody can chat any more, at once?', 'Yes, chat off');
        to('testers', 'Chat for testers', 'Testers can chat, at once. Nobody else sees it.', 'Yes, testers can chat');
        to('everybody', 'Chat for everybody', 'Everybody who sees other whales can chat too.', 'Yes, everybody can chat');
        return box;
    }

    /* So have the snowballs. */
    function snowballs(r, part) {
        const NOW = { off: 'The snowballs are off', testers: 'Only testers can throw snowballs', everybody: 'Everybody in town can throw snowballs' }, is = r.snow || 'off';
        const box = part(NOW[is], [el('p', '', r.broke ? 'Something went wrong in the snowballs, so they turned themselves off. Walking and the chat go on. They stay off until you turn them on again.' : is === 'off' ? 'Nobody can pick up snow or throw it.' : 'While there is snow in the town, players pick it up and throw it at each other. It only makes a puff and a word. Everybody can turn off being hit in their profile, and then can’t throw either.'),
            r.together === 'off' ? el('p', 'Wa-meta', 'It only works while whales see each other, and that is off right now.') : el('p', 'Wa-meta', 'Turning it off doesn’t stop whales from seeing each other, or the chat.')]);
        const to = choices(box, is, 'admin_snow', 'It is off, but Cloudflare didn’t answer. Whoever throws right now still can for up to 7 minutes.', 'off');
        to('off', 'Turn the snowballs off', 'Nobody can throw any more, at once?', 'Yes, snowballs off');
        to('testers', 'Snowballs for testers', 'Testers can throw at each other, at once. Nobody else sees it.', 'Yes, testers can throw');
        to('everybody', 'Snowballs for everybody', 'Everybody who sees other whales can throw at them, and be hit.', 'Yes, everybody can throw');
        return box;
    }

    /* Do whales see each other? Off, only testers, or everybody. */
    function together(r, part) {
        const NOW = { off: 'Everybody walks alone', testers: 'Only testers see each other', everybody: 'Whales see each other' }, testers = plural(r.testers, 'player is a tester', 'players are testers');
        const box = part(NOW[r.together], [el('p', '', r.together === 'off' ? 'Nobody sees the whales of others. Our server at Cloudflare refuses every connection.' : 'At most 20 at the same time, the rest walk alone. They see whales, names and gold badges, nothing else.'),
            el('p', 'Wa-meta', testers + '. You choose them under Players. Only players with a checked whale can take part. A new name, a badge or a tester you change there reaches the others within 7 minutes.')]);
        const to = choices(box, r.together, 'admin_together', 'It is off, but Cloudflare didn’t answer. Whoever sees others right now still does for up to 7 minutes.');
        to('off', 'Turn it off', 'Everybody walks alone again, at once?', 'Yes, turn it off');
        to('testers', 'Only testers', 'Testers see each other, within 5 minutes. Everybody else walks alone.', 'Yes, only testers');
        to('everybody', 'Everybody', 'All players with a checked whale see each other, within 5 minutes.', 'Yes, everybody');
        return box;
    }

    if (session && session.expires > Date.now()) signedIn(); else signedOut('');
})();
