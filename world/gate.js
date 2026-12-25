/* ============================================================
   Whale World — the entrance: wallet, whale, name.

       const gate = WorldGate.start({ url, keep, last, forget, picture, fetch, arrive, leave, label })

   Shows one card at a time (#card): sign in with a wallet, choose one
   of your whales, pick a name; without one nobody gets in. Inside, the
   button with your name opens your profile (#menu): change your name,
   choose your whale, sign out.

   Nothing is decided here. The gate on our server (supabase/functions/
   whale-world) looks up whose whale it is, who has which name and what
   time it is; this file only asks and shows the answer. "Still here"
   goes out every five minutes, and that is also how the page hears that
   a whale was sold or came in somewhere else.

   This browser keeps the key of the visit (it works for 7 days and can
   do nothing but enter the town), never an address. Everything that
   comes from outside goes on the page as text, never as HTML.

   wait() and WORDS are for tools/test-world-gate.ts too.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(null, null);
    else root.WorldGate = factory(root.WorldWallet, root.WorldTags);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Wallet, Tags) {
    'use strict';

    const MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
    const BEAT = 5 * MINUTE, SOON = MINUTE, FRESH = 30000;       /* "still here"; after trouble; not again so soon when you come back to the page */
    const PATIENCE = 45000;
    const PAGE = 12;                     /* so many whales at a time */
    const COLLECTION = 'https://opensea.io/collection/secretsocietyofwhales', DELEGATE = 'https://delegate.xyz';

    const WORDS = {
        closed: 'The town square is closed for a moment. Please come back a little later.',
        signed_out: 'Your visit is over. Please sign in again.',
        old_ask: 'That took a bit too long. Please try again.',
        bad_signature: 'That signature doesn’t fit your wallet. Please try again.',
        contract: 'This kind of wallet (a contract, like Safe) can’t sign in here yet. If it holds your whale, use it as a cold wallet.',
        not_yours: 'This whale is not in your wallet.',
        owner_here: 'The owner is walking with this whale right now.',
        somebody_here: 'Somebody else is walking with this whale right now.',
        elsewhere: 'Your whale just came in somewhere else. One whale can only be in one place.',
        sold: 'This whale has a new owner now.',
        taken_back: 'The cold wallet took its permission back.',
        gone: 'Please come in again.',
        name_first: 'Please pick a name first.',
        name_again: 'Your name can’t be used here any more. Please pick a new one.',
        trouble: 'We can’t look up your whale right now. Please try again in a few minutes.',
        slow_down: 'It is very busy right now. Please try again in a minute, or use another network, like mobile data.',
        broken: 'Something went wrong on our side. Please try again.',
        /* only here */
        offline: 'We can’t reach the town. Please check your internet and try again.',
        picture: 'The picture of this whale didn’t arrive. Please try again.',
        refused: 'You closed the wallet, so nothing happened. Try again whenever you like.',
        waiting: 'Your wallet is open already. Look for its window or its icon, and answer there.',
        message: 'Something is wrong with the message, so we stopped before your wallet opened. Please reload the page.',
        wallet: 'Your wallet didn’t answer. Please try again.'
    };
    const CALM_DOWN = ['offline', 'trouble', 'broken', 'slow_down', 'bad'];      /* on a walk these are no reason to stop */

    const say = function (why) { return Object.prototype.hasOwnProperty.call(WORDS, why) ? WORDS[why] : WORDS.broken; };
    const NAMELESS = ['name_first', 'name_again'];                               /* first a name, then the town */

    /* the same words as wait() on the server */
    function wait(ms) {
        const a = ms >= DAY ? [Math.ceil(ms / DAY), 'day'] : ms >= HOUR ? [Math.ceil(ms / HOUR), 'hour'] : [Math.max(1, Math.ceil(ms / MINUTE)), 'minute'];
        return a[0] + ' ' + a[1] + (a[0] === 1 ? '' : 's');
    }

    function make(tag, set, inside) {
        const e = Object.assign(document.createElement(tag), set || {});
        (inside || []).forEach(function (one) { if (one) e.append(one); });
        return e;
    }
    const button = function (text, does, look) { const b = make('button', { type: 'button', className: 'Gate-btn' + (look ? ' ' + look : ''), textContent: text }); b.addEventListener('click', does); return b; };
    const small = function (text, does) { const b = make('button', { type: 'button', className: 'Gate-link', textContent: text }); b.addEventListener('click', does); return b; };
    const out = function (text, href, look) { return make('a', { className: look || 'Gate-link', textContent: text, href: href, target: '_blank', rel: 'noopener noreferrer' }); };
    const title = function (text) { return make('h2', { textContent: text }); };
    const line = function (text, look) { return make('p', { className: look || 'Gate-small', textContent: text }); };
    const links = function (all) { return make('p', { className: 'Gate-more' }, all); };

    /* ------------------------------------------------------------
       o: url      where the gate is
          keep     { get, set, forget }: what this browser remembers
          last     () => the number of the whale you walked with last time, or null; forget: () => forget it
          picture  number => promise of its small picture; fetch: number => promise that the whale can walk
          arrive   (number, you) => it walks; leave: () => it is gone
          label    (you, draft) => what the tag above it says; draft: the name while it is being typed
          cover    (high) => the card hides so much of the town, from below, in CSS pixels
       ------------------------------------------------------------ */
    function start(o) {
        const $ = function (id) { return document.getElementById(id); }, gate = $('gate'), card = $('card'), menu = $('menu'), chip = $('who');
        const place = { host: location.host, uri: location.origin + location.pathname.replace(/[^\/]*$/, '') };

        let key = o.keep.get('key'), ticket = null, whale = null, you = null, list = null, mine = null;      /* mine: the wallet that signed, as 0x12f4…9ab0; only until you leave the page */
        let turn = 0;                    /* goes up when something new begins; an answer to something older is ignored */
        let clock = { now: Date.now(), at: performance.now() }, last = 0, due = BEAT;
        let door = false;                /* is the entrance itself on the card? */
        let typing = false;              /* is the name card open? */

        const now = function () { return clock.now + performance.now() - clock.at; };
        const wrong = function (why, more) { return Object.assign(new Error(why), more, { why: why }); };

        async function call(action, more) {
            const stop = new AbortController(), timer = setTimeout(function () { stop.abort(); }, PATIENCE);
            let r = null, b = null;
            try {
                r = await fetch(o.url, { method: 'POST', body: JSON.stringify(Object.assign({ action: action }, more)), signal: stop.signal });
                b = await r.json();
            } catch (e) { throw wrong('offline'); } finally { clearTimeout(timer); }
            if (b && typeof b.now === 'number') clock = { now: b.now, at: performance.now() };
            if (!r.ok || !b) throw wrong(b && b.why || 'broken', b);
            return b;
        }

        /* ---------- the card ---------- */

        function show(parts, set) {
            const s = set || {}, back = !gate.hidden || s.focus;
            door = !!s.door;
            typing = !!s.typing;
            card.replaceChildren.apply(card, parts.filter(Boolean));
            card.classList.toggle('is-wide', !!s.wide);
            gate.hidden = false;
            gate.scrollTop = 0;
            covers();
            if (back) (s.focus || card).focus({ preventScroll: true });       /* for who listens to the page or uses the keyboard */
        }
        function close() {
            if (typing && you && ticket) o.label(you);
            door = typing = false;
            card.replaceChildren();
            gate.hidden = true;
            covers();
        }
        function covers() { o.cover(typing && !gate.hidden ? Math.max(0, window.innerHeight - card.getBoundingClientRect().top) : 0); }
        new ResizeObserver(covers).observe(card);
        window.addEventListener('resize', covers);
        const note = function (why) { return why ? make('p', { className: 'Gate-note', role: 'alert', textContent: say(why) }) : null; };
        const busy = function (text) { return make('p', { className: 'Gate-busy', role: 'status' }, [make('i'), make('span', { textContent: text })]); };

        /* ---------- the entrance ---------- */

        const COLD = function (back) { return small('My whale is in a cold wallet', function () { cold(back); }); };
        const NONE = function () { return out('No whale yet? See the OG collection', COLLECTION); };
        const PROMISE = 'You sign one free message. It can’t move anything out of your wallet.';

        function entrance(why) {
            turn++;
            const onPhone = !Wallet.list().length && window.matchMedia('(pointer: coarse)').matches, lead = line('The town square is open to everyone with an OG whale.', 'Gate-lead');
            const parts = onPhone ? [lead, note(why), line(PROMISE), line('On a phone, open this page in your wallet app:', 'Gate-small is-how'), apps()]
                : [lead, note(why), button('Enter with my whale', knock, 'is-gold'), line(PROMISE)];
            show(parts.concat(links([COLD(function () { entrance(); }), NONE()])), { door: true });
        }

        /* wallet apps have a browser of their own; these addresses open this page in it */
        function apps() {
            const full = encodeURIComponent(place.uri), app = function (name, href) { return make('a', { className: 'Gate-btn', textContent: name, href: href }); };
            return make('div', { className: 'Gate-apps' }, [
                app('MetaMask', 'https://link.metamask.io/dapp/' + place.uri.replace(/^https?:\/\//, '')),
                app('Base (Coinbase)', 'https://go.cb-w.com/dapp?cb_url=' + full),
                app('Trust Wallet', 'https://link.trustwallet.com/open_url?coin_id=60&url=' + full),
                copy()
            ]);
        }
        function copy() {
            const b = button('Copy the link', async function () {
                let done = false;
                try { await navigator.clipboard.writeText(place.uri); done = true; } catch (e) {
                    const f = make('textarea', { value: place.uri, readOnly: true });       /* without https there is only the old way */
                    b.parentNode.append(f);
                    f.select();
                    try { done = document.execCommand('copy'); } catch (e2) { /* below */ }
                    f.remove();
                }
                b.textContent = done ? 'Copied' : place.uri;
            });
            return b;
        }

        function knock() {
            const all = Wallet.list();
            if (all.length === 1) { signIn(all[0].id); return; }
            if (!all.length) {
                show([title('There is no wallet in this browser'), line('Open this page in the browser where you have your wallet, or in the wallet app on your phone.'),
                    button('Look again', knock, 'is-gold'), copy(), links([out('Get MetaMask', 'https://metamask.io/download/'), small('Back', function () { entrance(); })])]);
                return;
            }
            show([title('Which wallet?'), make('div', { className: 'Gate-list' }, all.map(function (w) {
                const b = button('', function () { signIn(w.id); });
                b.append(w.icon ? make('img', { src: w.icon, alt: '', width: 28, height: 28 }) : make('i', { className: 'Gate-dot' }), make('span', { textContent: w.name }));
                return b;
            })), links([small('Back', function () { entrance(); })])]);
        }

        async function signIn(id) {
            const me = ++turn, on = function () { return me === turn; };
            show([title('Look at your wallet'), busy('It asks you to choose an account and to sign one free message.'), line('No window? Click the icon of your wallet.'), button('Cancel', function () { entrance(); })]);
            try {
                const address = await Wallet.address(id);
                if (!on()) return;
                const asked = await call('ask', { wallet: address });
                if (!on()) return;
                const signed = await Wallet.sign(id, address, asked.message, place);
                if (!on()) return;
                show([title('Welcome!'), busy('Looking for your whales…')]);
                const visit = await call('sign_in', signed);
                if (!on()) return;
                key = visit.key;
                o.keep.set('key', key);
                mine = address.slice(0, 6) + '…' + address.slice(-4);
                list = null;
                choose(true);
            } catch (e) { if (on()) entrance(e.why || 'broken'); }
        }

        function cold(back) {
            turn++;
            const steps = ['Go to delegate.xyz with your cold wallet.', 'Name your everyday wallet there, for all wallets or only for the OG whales.', 'Come back here and enter with your everyday wallet.'];
            show([title('Your whale stays in the cold wallet'), line('Tell delegate.xyz once that your everyday wallet may walk your whales. Then you never need the cold wallet here.'),
                make('ol', { className: 'Gate-steps' }, steps.map(function (s) { return make('li', { textContent: s }); })),
                line('Naming a wallet happens on delegate.xyz, not here. It is a transaction there with a small network fee. It only gives a permission: your whales don’t move, and you can take it back.'),
                out('Open delegate.xyz', DELEGATE, 'Gate-btn'), links([small('Back', back)])]);
        }

        /* ---------- which whale ---------- */

        async function choose(first) {
            const me = ++turn;
            if (!list) {
                show([title('Your whales'), busy('Looking for your whales…')]);
                try { const r = await call('whales', { key: key }); if (me !== turn) return; list = r.whales; } catch (e) {
                    if (me === turn) problem(e.why, function () { choose(first); });
                    return;
                }
            }
            if (!list.length) { none(); return; }
            if (first && list.length === 1) { enter(list[0].n); return; }
            grid();
        }

        function none() {
            const where = mine ? 'We looked in ' + mine + ', also among the staked whales. ' : '';
            show([title('There is no OG whale in this wallet'), line(where + 'Pixel Whales alone don’t open the gate, and neither do whales on other chains.'),
                line('Is it in another account? Switch to it in your wallet first.'),
                button('Try another wallet', function () { forgetKey(); knock(); }, 'is-gold'), button('My whale is in a cold wallet', function () { cold(none); }), out('See the OG collection', COLLECTION, 'Gate-btn')]);
        }

        function grid() {
            const before = whale === null ? o.last() : whale, HOW = { staked: 'staked', cold: 'cold wallet' };
            const all = list.slice().sort(function (a, b) { return (b.n === before) - (a.n === before); });
            const box = make('div', { className: 'Gate-own' }), more = button('Show more', function () { shown += PAGE; draw(); });
            const find = all.length > PAGE ? make('input', { id: 'find', inputMode: 'numeric', maxLength: 5, autocomplete: 'off', placeholder: 'Find a number' }) : null;
            const made = new Map();
            let shown = PAGE;
            if (find) { find.setAttribute('aria-label', 'Find one of your whales by its number'); find.addEventListener('input', function () { shown = PAGE; draw(); }); }

            function one(w) {
                if (made.has(w.n)) return made.get(w.n);
                const with_ = ticket && w.n === whale, text = with_ ? 'with you now' : w.n === before ? 'last time' : HOW[w.how] || '';
                const b = make('button', { type: 'button', className: w.n === before ? 'is-last' : '' }, [make('i'), make('span', { textContent: '#' + w.n }), make('small', { textContent: text })]);
                b.addEventListener('click', function () { if (with_ && o.inside()) close(); else enter(w.n); });
                o.picture(w.n).then(function (p) { p.setAttribute('aria-hidden', 'true'); b.firstChild.replaceWith(p); }, function () { /* the number is enough */ });
                made.set(w.n, b);
                return b;
            }
            function draw() {
                const want = find ? find.value.replace(/\D/g, '') : '', some = want ? all.filter(function (w) { return String(w.n).startsWith(want); }) : all;
                box.replaceChildren.apply(box, some.slice(0, shown).map(one));
                if (!some.length) box.append(line('None of your whales has this number.'));
                more.hidden = some.length <= shown;
            }
            draw();
            show([title('Who goes for a walk?'), find, box, more, links([o.inside() ? small('Back to the square', close) : small('Sign out', signOut), COLD(grid)])], { wide: true });
        }

        async function enter(number) {
            const me = ++turn, on = function () { return me === turn; };
            show([title(o.inside() ? 'Your whale' : 'Welcome!'), busy('Your whale is on its way…')]);
            try {
                await o.fetch(number).catch(function () { throw wrong('picture'); });
                if (!on()) return;
                await sit(number);
                if (!on()) return;
                o.arrive(number, you);
                close();
                fill();
            } catch (e) {
                if (!on()) return;
                if (NAMELESS.includes(e.why)) { nameCard({ whale: number, again: e.why === 'name_again' }); return; }
                if (e.why) problem(e.why, function () { enter(number); });
                else { console.error(e); problem('broken', function () { enter(number); }); }
            }
        }
        /* takes the place; with the ticket of the one before, so that it is free at once */
        async function sit(number) {
            const r = await call('enter', { key: key, whale: number, from: ticket ? { whale: whale, ticket: ticket } : undefined });
            ticket = r.ticket;
            whale = number;
            you = r.you;
            last = performance.now();
            due = BEAT;
        }

        /* something is in the way: say what, and what to do */
        function problem(why, again) {
            if (why === 'signed_out') { forgetKey(); o.leave(); entrance(why); return; }
            const other = ['not_yours', 'owner_here', 'somebody_here', 'elsewhere', 'sold', 'taken_back'], choice = button('Choose another whale', function () { list = null; choose(); });
            show([title(why === 'offline' ? 'No connection' : why === 'closed' ? 'Closed for a moment' : other.includes(why) ? 'Not this one' : 'Just a moment'), line(say(why), 'Gate-lead'),
                other.includes(why) ? (choice.classList.add('is-gold'), choice) : button('Try again', again, 'is-gold'),
                other.includes(why) || why === 'closed' ? null : choice,
                links([o.inside() ? small('Back to the square', close) : small('Sign out', signOut)])]);
        }

        /* ---------- on a walk ---------- */

        let beating = null;
        function beat() {
            if (!ticket) return Promise.resolve();
            return beating = beating || (async function () {
                const with_ = ticket;
                last = performance.now();
                try {
                    const r = await call('beat', { key: key, whale: whale, ticket: ticket });
                    if (with_ === ticket) { due = BEAT; heard(r.you); }
                } catch (e) {
                    if (with_ !== ticket) return;
                    due = SOON;
                    if (CALM_DOWN.includes(e.why)) return;
                    if (e.why !== 'gone') { goodbye(e.why); return; }
                    /* away for a while, and nobody else took the place */
                    ticket = null;
                    await sit(whale).then(function () { heard(you); }, function (e2) { if (CALM_DOWN.includes(e2.why)) ticket = with_; else goodbye(e2.why); });
                }
            })().finally(function () { beating = null; });
        }
        function heard(news) {
            const had = you && you.name;
            you = news;
            if (!typing) o.label(you);
            fill();
            if (typing && had && you.name !== had) close();
        }
        function goodbye(why) {
            const who = whale;
            turn++;
            ticket = null;
            openMenu(false);
            o.leave();
            if (why === 'signed_out') { problem(why); return; }
            if (why === 'closed') { problem(why, function () { enter(who); }); return; }
            if (NAMELESS.includes(why)) { nameCard({ whale: who, again: true }); return; }
            show([title(why === 'elsewhere' ? 'You’re playing somewhere else' : 'Your walk is over'), line(say(why), 'Gate-lead'),
                why === 'elsewhere' ? button('Play here instead', function () { enter(who); }, 'is-gold') : null,
                button('Choose another whale', function () { list = null; choose(); }, why === 'elsewhere' ? '' : 'is-gold'), links([small('Sign out', signOut)])]);
        }

        setInterval(function () { if (ticket && performance.now() - last > due) beat(); if (!menu.hidden) fill(); }, 10000);
        const awake = function () { if (!document.hidden && ticket && performance.now() - last > FRESH) beat(); };
        window.addEventListener('focus', awake);
        window.addEventListener('pageshow', awake);
        document.addEventListener('visibilitychange', awake);

        function forgetKey() { key = null; ticket = null; list = null; o.keep.forget('key'); }
        function signOut(everywhere) {
            if (key) call('sign_out', { key: key, everywhere: everywhere === true }).catch(function () { /* it ends by itself in 7 days at the latest */ });
            forgetKey();
            whale = you = mine = null;
            o.forget();
            openMenu(false);
            o.leave();
            entrance();
        }

        /* ---------- your name ---------- */

        /* first: { whale, again } before you go in with that whale; again: your old name was taken away. Without it: a new name on a walk. */
        function nameCard(first) {
            turn++;
            openMenu(false);
            const had = first ? null : you.name, again = first && first.again, typos = !first && you.fix !== null;
            const field = make('input', { id: 'name', maxLength: 16, autocomplete: 'off', spellcheck: false, value: had || '' }), send = make('button', { type: 'submit', className: 'Gate-btn is-gold', textContent: 'That’s me' });
            const says = make('p', { className: 'Gate-note', role: 'alert', hidden: true }), ideas = make('div', { className: 'Gate-ideas', hidden: true });
            field.setAttribute('autocapitalize', 'off');
            field.setAttribute('aria-label', 'Your name in Whale World');
            /* before you go in: the picture of your whale, with the tag above it */
            const sample = first ? Tags.tag() : null, preview = first ? make('div', { className: 'Gate-preview' }, [sample.element]) : null;
            if (first) o.picture(first.whale).then(function (p) { p.setAttribute('aria-hidden', 'true'); preview.append(p); }, function () { /* the tag is enough */ });
            const see = function () { const text = field.value.trim(); if (first) sample.set({ name: text || '…', badge: false }); else o.label(you, text); };
            field.addEventListener('input', see);
            const form = make('form', { className: 'Gate-name', noValidate: true }, [field, send]);
            form.addEventListener('submit', async function (e) {
                e.preventDefault();
                if (send.disabled) return;
                const me = turn, want = field.value;
                send.disabled = true;
                says.hidden = ideas.hidden = true;
                try {
                    const r = await call('name', first ? { key: key, whale: first.whale, name: want } : { key: key, whale: whale, ticket: ticket, name: want });
                    if (first) { if (me === turn) enter(first.whale); return; }
                    you = r.you;
                    fill();
                    if (me === turn && typing) { close(); chip.focus({ preventScroll: true }); chip.blur(); }
                    o.label(you);
                } catch (e2) {
                    if (me !== turn) return;
                    if (first && ['signed_out', 'not_yours', 'closed'].includes(e2.why)) { problem(e2.why, function () { nameCard(first); }); return; }
                    if (['signed_out', 'elsewhere', 'sold', 'taken_back', 'closed'].concat(NAMELESS).includes(e2.why)) { goodbye(e2.why); return; }
                    if (e2.why === 'gone') { beat(); }
                    const technical = CALM_DOWN.includes(e2.why) || e2.why === 'gone';
                    says.textContent = technical ? say(e2.why === 'gone' ? 'broken' : e2.why) : e2.error || WORDS.broken;
                    says.hidden = false;
                    ideas.replaceChildren.apply(ideas, (Array.isArray(e2.ideas) ? e2.ideas : []).slice(0, 3).map(function (name) {
                        const b = make('button', { type: 'button', textContent: name });
                        b.addEventListener('click', function () { field.value = name; see(); field.focus(); });
                        return b;
                    }));
                    ideas.hidden = !ideas.childNodes.length;
                } finally { send.disabled = false; }
            });
            const rule = had ? typos ? 'You can fix typos for ' + wait(you.fix - now()) + '.' : 'After this you can change it again in 7 days.'
                : again ? 'After that you can change it once every 7 days.' : 'You can change it once every 7 days. For the first hour you can still fix typos.';
            see();
            show([title(again ? 'Please pick a new name' : had ? 'Change your name' : 'What’s your name?'), again ? line('Your old one can’t be used here any more.') : null,
                preview, form, says, ideas, line('2 to 16 characters. ' + rule),
                links(first ? [small('Choose another whale', function () { choose(); }), small('Sign out', signOut)] : [small('Not now', close)])], { typing: !first, focus: window.matchMedia('(pointer: coarse)').matches ? null : field });
        }

        /* ---------- your profile, under the button with your name ----------
           The only place in town with the numbers of your whales. */

        function fill() {
            if (menu.hidden) return;
            const focus = menu.contains(document.activeElement) ? document.activeElement.textContent : null;
            const item = function (text, does) { const b = make('button', { type: 'button', textContent: text }); b.addEventListener('click', function () { openMenu(false); does(); }); return b; };
            const can = you && (you.next === null || you.next <= now()), typos = you && you.fix !== null && you.fix > now();
            const parts = !ticket ? [line('A test walk, without a wallet.')] : [
                make('p', { className: 'Menu-name' }, [you.badge ? Tags.badge() : null, make('bdi', { textContent: you.name })]),
                you.hidden ? line('Other players see “Whale” instead of your name right now.') : null,
                can && !typos ? null : line(typos ? 'You can fix typos for ' + wait(you.fix - now()) + '.' : 'You can change this in ' + wait(you.next - now()) + '.'),
                can || typos ? item('Change my name', function () { nameCard(); }) : null,
                line('You walk with whale #' + whale + '. Only you see this number here.'),
                item('Choose my whale', function () { list = null; choose(); })
            ];
            menu.replaceChildren.apply(menu, parts.concat(item(ticket ? 'Sign out' : 'To the entrance', signOut), ticket ? item('Sign out on all my devices', function () { signOut(true); }) : null).filter(Boolean));
            if (focus) { const same = Array.from(menu.querySelectorAll('button')).find(function (b) { return b.textContent === focus; }); if (same) same.focus(); }
        }
        function openMenu(yes) {
            menu.hidden = !yes;
            chip.setAttribute('aria-expanded', yes);
            fill();
        }
        chip.addEventListener('click', function () { openMenu(menu.hidden); });
        $('town').addEventListener('pointerdown', function () { openMenu(false); });
        window.addEventListener('keydown', function (e) {
            if (e.key !== 'Escape') return;
            if (!menu.hidden) { openMenu(false); chip.focus(); } else if (typing) close();
        });

        /* on a phone the keyboard lies over the page: the card moves up above it */
        const view = window.visualViewport;
        if (view) {
            const lift = function () { gate.style.setProperty('--keys', Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop)) + 'px'); covers(); };
            view.addEventListener('resize', lift);
            view.addEventListener('scroll', lift);
        }

        /* ---------- begin ---------- */

        if (document.documentElement.hasAttribute('data-framed')) {
            show([line('Whale World only opens on its own page, so that you always know where you sign in.', 'Gate-lead'), make('a', { className: 'Gate-btn is-gold', textContent: 'Open Whale World', href: location.pathname, target: '_top' })]);
            return { beat: beat, close: close, back: false };
        }
        Wallet.watch(function () { if (door) entrance(); });
        const before = o.last(), back = !!key && before !== null;
        if (back) enter(before); else if (key) choose(true); else entrance();
        return { beat: beat, close: close, back: back };
    }

    return { WORDS: WORDS, say: say, wait: wait, start: start };
});
