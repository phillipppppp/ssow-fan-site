/* ============================================================
   Whale World — the entrance: Discord, whale, name.

       const gate = WorldGate.start({ url, discord, keep, last, forget, picture, fetch, inside, arrive, leave, label, room })

   Shows one card at a time (#card): log in with Discord, type the
   number of your whale, pick a name; without these nobody gets in.
   Inside, the button with your name opens your profile (#menu): change
   your name, choose your whale, sign out.

   Nothing is decided here. The gate on our server (supabase/functions/
   whale-world) asks Discord who you are and whether you have the holder
   role, and it knows who has which name and what time it is; this file
   only asks and shows the answer. "Still here" goes out every five
   minutes, and that is also how the page hears that you came in
   somewhere else or lost the role.

   You log in on Discord's own page. The gate gives us its address and
   two secrets of this login. One (state) comes back with you: so a link
   with somebody else's login does nothing here. The other one (proof)
   never leaves this browser until then, and without it the login is
   worth nothing.

   This browser keeps the key of your visit (it works for 7 days and can
   do nothing but enter the town), and nothing about your Discord
   account. Everything that comes from outside goes on the page as text,
   never as HTML.

   wait() and WORDS are for tools/test-world-gate.ts too.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(null);
    else root.WorldGate = factory(root.WorldTags);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Tags) {
    'use strict';

    const MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
    const BEAT = 5 * MINUTE, SOON = MINUTE, FRESH = 30000;       /* "still here"; after trouble; not again so soon when you come back to the page */
    const PATIENCE = 45000, PAUSE = 300; /* ms: for an answer; until you have typed a whole number */
    const DISCORD = 'https://discord.com';                       /* who has to answer a login */
    const COLLECTION = 'https://opensea.io/collection/secretsocietyofwhales';
    const SERVER = 'https://discord.com/invite/bbjkvw29VY';      /* the SSoW Discord, the same link as in ../footer.js */
    /* how to get the holder role; who is in the server already begins with the second step */
    const STEPS = ['Join the SSoW Discord.', 'Verify your OG whale in #whale-wallet-verification. Then you get the holder role.', 'Come back here and log in with the same Discord account.'];

    const WORDS = {
        closed: 'The town square is closed for a moment. Please come back a little later.',
        off: 'The login isn’t ready yet. Please come back a little later.',
        signed_out: 'Your visit is over. Please log in again.',
        old_login: 'That login didn’t work here. It took too long, or it began in another browser. Please log in once more.',
        no_role: 'This Discord account doesn’t have the OG holder role.',
        whale_first: 'Please say first which whale is yours.',
        name_first: 'Please pick a name first.',
        name_again: 'Your name can’t be used here any more. Please pick a new one.',
        elsewhere: 'You just came in somewhere else, and you can only be in one place.',
        gone: 'Please come in again.',
        trouble: 'Discord doesn’t answer right now. Please try again in a few minutes.',
        slow_down: 'It is very busy right now. Please try again in a minute, or use another network, like mobile data.',
        too_often: 'That was a lot in a short time. Please try again a little later, in an hour at the latest.',
        broken: 'Something went wrong on our side. Please try again.',
        /* only here */
        offline: 'We can’t reach the town. Please check your internet and try again.',
        picture: 'The picture of this whale didn’t arrive. Please try again.',
        number: 'Whale numbers go from 0 to 9999.',
        cancelled: 'You pressed Cancel on Discord’s page, so nothing happened. We only ever ask about the SSoW server, even if that page sounds like more.',
        forgetful: 'This browser doesn’t let this page remember anything, so the login can’t work. Please allow cookies for it, or use another browser.'
    };
    const CALM_DOWN = ['offline', 'trouble', 'off', 'broken', 'slow_down', 'too_often', 'bad'];      /* on a walk these are no reason to stop */
    const NAMELESS = ['name_first', 'name_again'];                                      /* first a name, then the town */

    const say = function (why) { return Object.prototype.hasOwnProperty.call(WORDS, why) ? WORDS[why] : WORDS.broken; };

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
    const button = function (text, does, look) { const b = make('button', { type: 'button', className: 'Gate-btn' + (look ? ' ' + look : ''), textContent: text }); b.addEventListener('click', function () { does(); }); return b; };
    const small = function (text, does) { const b = make('button', { type: 'button', className: 'Gate-link', textContent: text }); b.addEventListener('click', function () { does(); }); return b; };
    const out = function (text, href, look) { return make('a', { className: look || 'Gate-link', textContent: text, href: href, target: '_blank', rel: 'noopener noreferrer' }); };
    const title = function (text) { return make('h2', { textContent: text }); };
    const line = function (text, look) { return make('p', { className: look || 'Gate-small', textContent: text }); };
    const links = function (all) { return make('p', { className: 'Gate-more' }, all); };
    const nobody = function () { const e = make('i', { textContent: '?' }); e.setAttribute('aria-hidden', 'true'); return e; };          /* until the picture of a whale is there */
    const steps = function (all) {                              /* the name of a channel stays in one piece */
        return make('ol', { className: 'Gate-steps' }, all.map(function (s) { return make('li', {}, s.split(/(#[\w-]+)/).map(function (part) { return part[0] === '#' ? make('b', { textContent: part }) : part; })); }));
    };

    /* ------------------------------------------------------------
       o: url      where the gate is; discord: the addresses a login may begin at, Discord's own page
          keep     { get, set, forget }: what this browser remembers
          last     () => the number of the whale you walked with last time, or null; forget: () => forget it
          picture  number => promise of its small picture; fetch: number => promise that the whale can walk
          inside   () => is your whale in town?
          arrive   (number, you) => it walks; leave: () => it is gone
          label    (you, draft) => what the tag above it says; draft: the name while it is being typed
          room     ({ top, bottom }) => between these rows of the window the town is free, in CSS pixels
       ------------------------------------------------------------ */
    function start(o) {
        const $ = function (id) { return document.getElementById(id); }, gate = $('gate'), sign = gate.querySelector('.Gate-title'), card = $('card'), menu = $('menu'), chip = $('who');

        /* you: your name tag, { name, hidden, badge, next, fix }. own: what only you get to see, { whale, verified, as: your name at Discord } */
        let key = o.keep.get('key'), ticket = null, you = null, own = null;
        let turn = 0;                    /* goes up when something new begins; an answer to something older is ignored */
        let clock = { now: Date.now(), at: performance.now() }, last = 0, due = BEAT;
        let over = null;                 /* a card over the town that you can close again: 'name' or 'whale' */
        let away = false;                /* on the way to Discord */
        let home = false;                /* you were here before, and will be in town in a moment: no title, and the camera waits where your whale will stand */

        const now = function () { return clock.now + performance.now() - clock.at; };
        const wrong = function (why, more) { return Object.assign(new Error(why), more, { why: why }); };
        const onPhone = function () { return window.matchMedia('(pointer: coarse)').matches; };

        async function call(action, more) {
            const stop = new AbortController(), timer = setTimeout(function () { stop.abort(); }, PATIENCE);
            let r = null, b = null;
            try {
                r = await fetch(o.url, { method: 'POST', body: JSON.stringify(Object.assign({ action: action }, more)), signal: stop.signal });
                b = await r.json();
            } catch (e) { throw wrong('offline'); } finally { clearTimeout(timer); }
            if (b && typeof b.now === 'number') clock = { now: b.now, at: performance.now() };
            if (b && b.own) { you = b.you; own = b.own; }
            if (!r.ok || !b) throw wrong(b && b.why || 'broken', b);
            return b;
        }

        /* ---------- the card ---------- */

        function show(parts, set) {
            const s = set || {}, back = !gate.hidden || s.focus;
            over = s.over || null;
            home = home && !!s.home;
            gate.classList.toggle('is-home', home);
            card.replaceChildren.apply(card, parts.filter(Boolean));
            gate.hidden = false;
            gate.scrollTop = 0;
            measure();
            if (back) (s.focus || card).focus({ preventScroll: true });       /* for who listens to the page or uses the keyboard */
        }
        function close() {
            if (over === 'name' && you && ticket) o.label(you);
            over = null;
            card.replaceChildren();
            gate.hidden = true;
            measure();
        }
        /* At the entrance the town is free between the title and the card. On a walk only the card for your name counts: above it you see your whale. */
        function measure() {
            const first = !o.inside(), row = function (e, side) { return e.getBoundingClientRect()[side] + gate.scrollTop; };
            o.room({ top: first ? row(sign, 'bottom') : 0, bottom: !gate.hidden && (first || over === 'name') ? row(card, 'top') : window.innerHeight });
        }
        const size = new ResizeObserver(measure);
        size.observe(card);
        size.observe(sign);              /* it grows when its letters arrive */
        window.addEventListener('resize', measure);
        const note = function (why) { return why ? make('p', { className: 'Gate-note', role: 'alert', textContent: say(why) }) : null; };
        const busy = function (text) { return make('p', { className: 'Gate-busy', role: 'status' }, [make('i'), make('span', { textContent: text })]); };

        /* ---------- the entrance ---------- */

        function entrance(why) {
            turn++;
            away = false;
            show([line('The town square is open to all verified OG whale holders of the SSoW Discord.', 'Gate-lead'), note(why),
                button('Log in with Discord', login, 'is-gold'), line('No wallet connection needed.', 'Gate-small is-strong'),
                line('We only ask for your Discord name and your roles in the SSoW server. Never your email, messages or friends.'),
                links([small('How do I get verified?', how), out('No whale yet? See the OG collection', COLLECTION)])]);
        }

        function how() {
            turn++;
            show([title('How to get verified'), steps(STEPS), out('Open the SSoW Discord', SERVER, 'Gate-btn is-gold'), links([small('Back', entrance)])]);
        }

        /* had: you were in with this account, and lost the role */
        function noRole(e, had) {
            forgetKey();
            o.leave();
            turn++;
            const where = !e.member ? ' is not in the SSoW Discord.' : ' has no OG holder role in the SSoW Discord' + (had ? ' any more.' : ' yet.');
            show([title(had ? 'Your holder role is gone' : 'No holder role yet'), line('@' + e.as + where + (had ? ' Your name stays yours for when you are back.' : ''), 'Gate-lead'),
                steps(e.member ? STEPS.slice(1) : STEPS), out('Open the SSoW Discord', SERVER, 'Gate-btn is-gold'), button('Log in again', login),
                line('Did you verify with another account? You can switch on Discord’s page.'), links([small('Back', entrance)])]);
        }

        /* ---------- to Discord and back ---------- */

        const begun = function () { try { return JSON.parse(o.keep.get('login')); } catch (e) { return null; } };

        async function login() {
            const me = ++turn, on = function () { return me === turn; };
            show([title('To Discord'), busy('Its own page opens now. Say yes there.'), links([small('Back', entrance)])]);
            try {
                const r = await call('login');
                if (!on()) return;
                if (!o.discord.includes(String(r.address).split('?')[0])) throw wrong('broken');
                o.keep.set('login', JSON.stringify({ state: r.state, proof: r.proof }));
                if (!begun()) throw wrong('forgetful');
                away = true;
                location.assign(r.address);
            } catch (e) { if (on()) entrance(e.why || 'broken'); }
        }

        /* Discord brings you back with ?code=... or, after Cancel, ?error=..., and always with our state. → { code, proof }, { why }, or
           null: you don't come from there. The address is cleaned at once, so nobody copies your login and a reload doesn't use it twice.
           A token behind a # is another kind of login, which we never ask for: it is cleaned away too. */
        function fromDiscord() {
            const q = new URLSearchParams(location.search), mine = begun(), token = /[#&]access_token=/.test(location.hash);
            if (!q.has('code') && !q.has('error') && !token) return null;
            history.replaceState(null, '', location.pathname);
            if (token || !mine || !mine.state || q.get('state') !== mine.state || (q.has('iss') && q.get('iss') !== DISCORD)) return { why: 'old_login' };
            o.keep.forget('login');
            return q.has('code') ? { code: q.get('code'), proof: mine.proof } : { why: q.get('error') === 'access_denied' ? 'cancelled' : 'old_login' };
        }

        async function signIn(came) {
            const me = ++turn, on = function () { return me === turn; };
            show([title('Welcome!'), busy('One moment…')]);
            try {
                key = (await call('sign_in', came)).key;
                o.keep.set('key', key);
                if (on()) enter();
            } catch (e) { if (!on()) return; if (e.why === 'no_role') noRole(e); else entrance(e.why || 'broken'); }
        }

        /* ---------- which whale ----------
           You type its number, and nobody can check that yet: the card says so. */

        function whaleCard() {
            turn++;
            openMenu(false);
            const inside = o.inside(), had = own && own.whale !== null ? own.whale : null;
            const field = make('input', { id: 'my-whale', inputMode: 'numeric', maxLength: 6, autocomplete: 'off', placeholder: '0 to 9999', value: had === null ? '' : String(had) });
            const says = make('p', { className: 'Gate-note', role: 'alert', hidden: true }), preview = make('div', { className: 'Gate-preview' }), empty = nobody();
            field.setAttribute('aria-label', 'Number of your OG whale');
            const typed = function () { const n = /^#?\s*(\d{1,4})$/.exec(field.value.trim()); return n ? Number(n[1]) : null; };
            let shown = null, timer = 0;
            const see = function () {
                const n = typed();
                if (n === shown) return;
                shown = n;
                preview.replaceChildren(empty);
                if (n !== null) o.picture(n).then(function (p) { if (n === shown) { p.setAttribute('aria-hidden', 'true'); preview.replaceChildren(p); } }, function () { /* the number is enough here */ });
            };
            field.addEventListener('input', function () { says.hidden = true; clearTimeout(timer); timer = setTimeout(see, PAUSE); });
            const form = make('form', { className: 'Gate-name', noValidate: true }, [field, make('button', { type: 'submit', className: 'Gate-btn is-gold', textContent: 'That’s my whale' })]);
            form.addEventListener('submit', function (e) {
                e.preventDefault();
                if (typed() !== null) { enter(typed()); return; }
                says.textContent = say('number');
                says.hidden = false;
                field.focus();
            });
            preview.append(empty);
            see();
            show([title(inside ? 'Choose your whale' : 'Which whale is yours?'), preview, line('Type the number of your OG whale.', 'Gate-small is-strong'), form, says,
                line('We can’t check the number yet, so your profile says “not verified”. Other players never see it.'),
                links([inside ? small('Back to the square', close) : small('Sign out', signOut)])], { over: inside ? 'whale' : null, focus: onPhone() ? null : field });
        }

        /* number: the one you have just typed in; without it you go in with the whale you had. Its picture comes first: a whale that
           doesn't arrive changes nothing. */
        async function enter(number) {
            const me = ++turn, on = function () { return me === turn; }, bring = function (n) { return o.fetch(n).catch(function () { throw wrong('picture'); }); };
            show([title(o.inside() ? 'Your whale' : 'Welcome!'), busy('Your whale is on its way…')], { home: true });
            try {
                if (number !== undefined) await bring(number);
                if (!on()) return;
                await sit(number);
                if (!on()) return;
                await bring(own.whale);
                if (!on()) return;
                o.arrive(own.whale, you);
                close();
                fill();
            } catch (e) {
                if (!on()) return;
                if (!e.why) console.error(e);
                refused(e.why ? e : wrong('broken'), function () { enter(number); });
            }
        }
        /* takes your place in town. One player has one: from now on the ticket before this one is worth nothing. An answer that comes
           after you have signed out is worth nothing either. */
        async function sit(number) {
            const mine = key, r = await call('enter', number === undefined ? { key: mine } : { key: mine, whale: number });
            if (mine !== key) return;
            ticket = r.ticket;
            last = performance.now();
            due = BEAT;
        }

        /* something is missing or in the way: say what, and what to do */
        function refused(e, again) {
            const why = e.why;
            if (why === 'no_role') { noRole(e, true); return; }
            if (why === 'signed_out') { forgetKey(); o.leave(); entrance(why); return; }
            if (why === 'whale_first') { o.leave(); whaleCard(); return; }
            if (NAMELESS.includes(why)) { o.leave(); nameCard(why); return; }
            show([title(why === 'offline' ? 'No connection' : why === 'closed' ? 'Closed for a moment' : 'Just a moment'), line(say(why), 'Gate-lead'), button('Try again', again, 'is-gold'),
                why === 'picture' ? button('Choose another whale', whaleCard) : null, links([o.inside() ? small('Back to the square', close) : small('Sign out', signOut)])]);
        }

        /* ---------- on a walk ---------- */

        let beating = null;
        function beat() {
            if (!ticket) return Promise.resolve();
            return beating = beating || (async function () {
                const with_ = ticket, had = you, mine = key;
                last = performance.now();
                try {
                    await call('beat', { key: key, ticket: ticket });
                    if (with_ === ticket) { due = BEAT; heard(had); }
                } catch (e) {
                    if (with_ !== ticket) return;
                    due = SOON;
                    if (CALM_DOWN.includes(e.why)) return;
                    if (e.why !== 'gone') { goodbye(e); return; }
                    /* away for a while, and nobody else took the place */
                    ticket = null;
                    await sit().then(function () { if (mine === key) heard(had); }, function (e2) { if (mine !== key) return; if (CALM_DOWN.includes(e2.why)) ticket = with_; else goodbye(e2); });
                }
            })().finally(function () { beating = null; });
        }
        function heard(had) {
            if (over !== 'name') o.label(you);
            fill();
            if (over === 'name' && had && you.name !== had.name) close();
        }
        function goodbye(e) {
            turn++;
            ticket = null;
            openMenu(false);
            o.leave();
            if (e.why !== 'elsewhere') { refused(e, function () { enter(); }); return; }
            show([title('You’re playing somewhere else'), line(say(e.why), 'Gate-lead'), button('Play here instead', function () { enter(); }, 'is-gold'), links([small('Sign out', signOut)])]);
        }

        setInterval(function () { if (ticket && !document.hidden && performance.now() - last > due) beat(); if (!menu.hidden) fill(); }, 10000);
        const awake = function () { if (!document.hidden && ticket && performance.now() - last > FRESH) beat(); };
        window.addEventListener('focus', awake);
        window.addEventListener('pageshow', function (e) { if (e.persisted && away) entrance(); awake(); });       /* the back button on Discord's page */
        document.addEventListener('visibilitychange', awake);

        /* another tab may have a newer one by now: that one stays */
        function forgetKey() { if (o.keep.get('key') === key) o.keep.forget('key'); key = ticket = null; }
        /* Here, or on all your devices. That one you need when somebody else has one of them: so it is only over when our server says so. */
        async function signOut(everywhere) {
            const me = ++turn, mine = key;
            openMenu(false);
            if (mine && everywhere === true) {
                show([title('Signing out'), busy('On all your devices…')]);
                try { await call('sign_out', { key: mine, everywhere: true }); } catch (e) { if (me === turn) refused(e, function () { signOut(true); }); return; }
                if (mine !== key) return;
            } else if (mine) call('sign_out', { key: mine }).catch(function () { /* it ends by itself in 7 days at the latest */ });
            forgetKey();
            o.keep.forget('login');
            you = own = null;
            o.forget();
            openMenu(false);
            o.leave();
            entrance();
        }

        /* ---------- your name ---------- */

        /* first: before you go in, 'name_first', or 'name_again' when your old name was taken away. Without it: a new name on a walk. */
        function nameCard(first) {
            turn++;
            openMenu(false);
            const had = first ? null : you.name, again = first === 'name_again', typos = !first && you.fix !== null;
            const field = make('input', { id: 'name', maxLength: 16, autocomplete: 'off', spellcheck: false, value: had || '' }), send = make('button', { type: 'submit', className: 'Gate-btn is-gold', textContent: 'That’s me' });
            const says = make('p', { className: 'Gate-note', role: 'alert', hidden: true }), ideas = make('div', { className: 'Gate-ideas', hidden: true });
            field.setAttribute('autocapitalize', 'off');
            field.setAttribute('aria-label', 'Your name in Whale World');
            /* before you go in: the picture of your whale, with the tag above it */
            const sample = first ? Tags.tag() : null, empty = nobody(), preview = first ? make('div', { className: 'Gate-preview' }, [sample.element, empty]) : null;
            if (first) o.picture(own.whale).then(function (p) { p.setAttribute('aria-hidden', 'true'); empty.replaceWith(p); }, function () { /* the tag is enough */ });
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
                    await call('name', { key: key, name: want });
                    if (first) { if (me === turn) enter(); return; }
                    fill();
                    if (me === turn && over === 'name') { close(); chip.focus({ preventScroll: true }); chip.blur(); }
                    o.label(you);
                } catch (e2) {
                    if (me !== turn) return;
                    if (first && ['early', 'same'].includes(e2.why)) { enter(); return; }          /* the owner has given you one in the meantime */
                    if (['signed_out', 'no_role', 'closed'].includes(e2.why)) { if (first) refused(e2, function () { nameCard(first); }); else goodbye(e2); return; }
                    says.textContent = CALM_DOWN.includes(e2.why) ? say(e2.why) : e2.error || WORDS.broken;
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
                links(first ? [small('Choose another whale', whaleCard), small('Sign out', signOut)] : [small('Not now', close)])], { over: first ? null : 'name', focus: onPhone() ? null : field });
        }

        /* ---------- your profile, under the button with your name ----------
           The only place in town with the number of your whale. */

        function fill() {
            if (menu.hidden) return;
            const focus = menu.contains(document.activeElement) ? document.activeElement.textContent : null;
            const item = function (text, does) { const b = make('button', { type: 'button', textContent: text }); b.addEventListener('click', function () { openMenu(false); does(); }); return b; };
            const can = you && (you.next === null || you.next <= now()), typos = you && you.fix !== null && you.fix > now();
            const parts = !ticket ? [line('A test walk, without a login.')] : [
                make('p', { className: 'Menu-name' }, [you.badge ? Tags.badge() : null, make('bdi', { textContent: you.name })]),
                you.hidden ? line('Other players see “Whale” instead of your name right now.') : null,
                can && !typos ? null : line(typos ? 'You can fix typos for ' + wait(you.fix - now()) + '.' : 'You can change this in ' + wait(you.next - now()) + '.'),
                can || typos ? item('Change my name', function () { nameCard(); }) : null,
                line('You walk with whale #' + own.whale + (own.verified ? '' : ' (not verified)') + '. Only you see this number here.'),
                item('Choose my whale', whaleCard),
                line('Logged in with Discord as @' + own.as + '.')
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
            if (!menu.hidden) { openMenu(false); chip.focus(); } else if (over) close();
        });

        /* on a phone the keyboard lies over the page: the card moves up above it */
        const view = window.visualViewport;
        if (view) {
            const lift = function () { gate.style.setProperty('--keys', Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop)) + 'px'); measure(); };
            view.addEventListener('resize', lift);
            view.addEventListener('scroll', lift);
        }

        /* ---------- begin ---------- */

        if (document.documentElement.hasAttribute('data-framed')) {
            show([line('Whale World only opens on its own page, so that you always know where you log in.', 'Gate-lead'), make('a', { className: 'Gate-btn is-gold', textContent: 'Open Whale World', href: location.pathname, target: '_top' })]);
            return { beat: beat, close: close, home: function () { return home; } };
        }
        const came = fromDiscord(), before = o.last();
        home = !!key && before !== null && !(came && came.code);
        if (came && came.code) signIn(came);
        else if (key) {
            if (home) o.fetch(before).catch(function () { /* asked again below */ });       /* most likely this one: it is on its way while the gate thinks */
            enter();
        } else entrance(came && came.why);
        return { beat: beat, close: close, home: function () { return home; } };
    }

    return { WORDS: WORDS, say: say, wait: wait, start: start };
});
