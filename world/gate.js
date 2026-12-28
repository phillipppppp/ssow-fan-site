/* ============================================================
   Whale World — the entrance: Discord, whale, name.

       const gate = WorldGate.start({ url, discord, opensea, keep, last, forget, picture, fetch, inside, arrive, leave, label, room, town })

   Shows one card at a time (#card): log in with Discord, choose your
   whale, pick a name; without these nobody gets in. Inside, the button
   with your name opens your profile (#menu): change your name, choose
   your whale, hide it from the others, your wallets, sign out.

   How you choose your whale depends on the owner's switch. Off: you type
   its number in. On: you paste the address of the wallet it is in, put a
   code from us into its bio at OpenSea and press Check. Then you pick
   one of the whales in there, by its picture.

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
   account or your wallets. Everything that comes from outside goes on the page as text,
   never as HTML.

   wait() and WORDS are for tools/test-world-gate.ts too.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(null);
    else root.WorldGate = factory(root.WorldTags, root.WorldChoose, root.WorldZoom);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Tags, Choose, Zoom) {
    'use strict';

    const MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
    const BEAT = 5 * MINUTE, SOON = MINUTE, FRESH = 30000;       /* "still here"; after trouble; not again so soon when you come back to the page */
    const PATIENCE = 45000, PAUSE = 300; /* ms: for an answer; until you have typed a whole number */
    /* Looking for the code in your bio, in ms: you press Check once, then the page looks again by itself, so long after each time. Every
       look costs one of our questions at OpenSea. SOONEST: never sooner, also when you come back to the page. REST: until you can press
       it again when only you can change something. */
    const GAPS = [10000, 20000, 30000], SOONEST = 5000, REST = 20000;
    const MANY = 4, CROWD = 12;          /* so many whales you see at a glance, for more there is a field to find one; and for more than CROWD the whole window */
    /* The address of a wallet, alone or in a link. Nothing else that somebody pastes ever leaves this page: what opens a wallet is longer. */
    const ADDRESS = /(?:^|[^0-9a-z])(0x[0-9a-f]{40})(?![0-9a-z])/i;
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
        busy: 'It is very busy right now. Please try again in a minute.',
        slow_down: 'A lot comes from your network right now. Please try again in a minute, or use another one, like mobile data.',
        too_often: 'That was a lot in a short time. Please try again a little later, in an hour at the latest.',
        broken: 'Something went wrong on our side. Please try again.',
        /* checking whales */
        not_now: 'Wallets aren’t checked right now. Just type the number of your whale.',
        not_yours: 'That whale isn’t in your checked wallets.',
        wallet: 'That doesn’t look like the address of a wallet. It begins with 0x and has 42 characters.',
        no_whales: 'There is no OG whale in this wallet right now. Is it in another one?',
        full: 'You have 10 wallets here already. Please remove one first.',
        code_over: 'This code is over. Please get a new one.',
        not_there: 'The code still isn’t there. Did you save it, and with the right wallet?',
        no_profile: 'This wallet has no profile at OpenSea yet. Log in there with it, and put the code in the bio.',
        other_wallet: 'OpenSea doesn’t show that this wallet belongs to your profile. Log in there with it, or make it public under Settings, Linked Wallets.',
        opensea: 'OpenSea doesn’t answer right now. Your code stays good, so please try again in a minute.',
        tomorrow: 'There were too many checks today. Please try again tomorrow.',
        too_late: 'This message can’t be reported any more.',
        /* only here */
        offline: 'We can’t reach the town. Please check your internet and try again.',
        picture: 'The picture of this whale didn’t arrive. Please try again.',
        nobody_knows: 'Nobody could look right now. Please try again in a few minutes.',
        nothing_new: 'We have just looked. A new whale can take a while to show up here.',
        trades: 'New trades can take longer to show right now.',
        number: 'Whale numbers go from 0 to 9999.',
        cancelled: 'You pressed Cancel on Discord’s page, so nothing happened. We only ever ask about the SSoW server, even if that page sounds like more.',
        forgetful: 'This browser doesn’t let this page remember anything, so the login can’t work. Please allow cookies for it, or use another browser.'
    };
    /* with these the page goes on looking for the code by itself, and says so */
    const GOING_ON = {
        not_there: 'OpenSea can take up to a minute. We keep checking for you.',
        opensea: 'OpenSea doesn’t answer right now. We keep trying for you.',
        offline: 'We can’t reach the town. We keep trying for you.',
        busy: 'It is very busy right now. We keep trying for you.',
        slow_down: 'A lot comes from your network right now. We keep trying for you.'
    };
    const CALM_DOWN = ['offline', 'trouble', 'off', 'broken', 'busy', 'slow_down', 'too_often', 'bad'];      /* on a walk these are no reason to stop */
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
    const nobody = function () { const e = make('i'); e.setAttribute('aria-hidden', 'true'); return e; };          /* a question mark, until the picture of a whale is there */
    const short = function (wallet) { return wallet.slice(0, 6) + '…' + wallet.slice(-4); };
    const steps = function (all) {                              /* the name of a channel stays in one piece, and so does a wallet */
        return make('ol', { className: 'Gate-steps' }, all.map(function (s) { return make('li', {}, s.split(/(#[\w-]+|0x\w+…\w+)/).map(function (part, i) { return i % 2 ? make('b', { textContent: part }) : part; })); }));
    };

    /* ------------------------------------------------------------
       o: url      where the gate is; discord: the addresses a login may begin at, Discord's own page
          opensea  the page at OpenSea where you change your bio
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

        /* you: your name tag, { name, hidden, badge, next, fix }. own: what only you get to see, { whale, verified, as: your name at Discord,
           unseen: hidden from the others, check: only checked whales count, code: { wallet, code, until } or null, wallets: [{ wallet, whales: their numbers, or null when nobody could tell yet }] } */
        let key = o.keep.get('key'), ticket = null, you = null, own = null, old = false;       /* old: our lists of whales are, right now */
        let turn = 0;                    /* goes up when something new begins; an answer to something older is ignored */
        let clock = { now: Date.now(), at: performance.now() }, last = 0, due = BEAT;
        let over = null;                 /* a card over the town that you can close again: 'name' or 'whale' */
        let away = false;                /* on the way to Discord */
        let returned = null;             /* what a card does when you come back to this page from another one */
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
            if (b && typeof b.old === 'boolean') old = b.old;
            if (r.ok && b && b.town !== undefined && more && more.key === key) o.town(b.town, own.unseen);      /* the way to the others, see others.js */
            if (!r.ok || !b) throw wrong(b && b.why || 'broken', b);
            return b;
        }

        /* ---------- the card ---------- */

        function show(parts, set) {
            const s = set || {}, back = !gate.hidden || s.focus;
            over = s.over || null;
            home = home && !!s.home;
            gate.classList.toggle('is-home', home);
            card.classList.toggle('is-wide', !!s.wide);
            card.replaceChildren.apply(card, parts.filter(Boolean));
            gate.hidden = false;
            gate.scrollTop = 0;
            measure();
            if (back) (s.focus || card).focus({ preventScroll: true });       /* for who listens to the page or uses the keyboard */
        }
        function close() {
            turn++;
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
                links([small('How do I get verified?', how), out('Privacy', 'privacy.html'), out('No whale yet? See the OG collection', COLLECTION)])]);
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

        /* ---------- which whale ---------- */

        /* the last link on a card: out of it again */
        const wayOut = function () { return o.inside() ? small('Back to the square', close) : small('Sign out', signOut); };
        const closable = function (field) { return { over: o.inside() ? 'whale' : null, focus: onPhone() ? null : field }; };

        /* our server says whether only checked whales count, and how far you are */
        function whaleCard(why) {
            if (!own || !own.check) typeWhale(why);
            else if (own.wallets.length) pickWhale(why);
            else if (own.code) codeCard();
            else walletCard(why);
        }

        /* the switch is off: you type its number, and nobody can check that. The card says so. */
        function typeWhale(why) {
            turn++;
            openMenu(false);
            const inside = o.inside(), had = own && own.whale !== null ? own.whale : null;
            const field = make('input', { id: 'my-whale', inputMode: 'numeric', maxLength: 6, autocomplete: 'off', placeholder: '0 to 9999', value: had === null ? '' : String(had) });
            const says = make('p', { className: 'Gate-note', role: 'alert', hidden: why !== 'not_now', textContent: say(why) }), stage = Choose.walk(), preview = make('div', { className: 'Og-one', hidden: true }, [make('i'), stage.element]);
            field.setAttribute('aria-label', 'Number of your OG whale');
            const typed = function () { const n = /^#?\s*(\d{1,4})$/.exec(field.value.trim()); return n ? Number(n[1]) : null; };
            let shown = null, timer = 0;
            const see = function () {
                const n = typed();
                if (n === shown) return;
                shown = n;
                preview.hidden = n === null;
                if (n === null) return;
                const one = Choose.card(n, { only: true, current: n === had });
                preview.firstChild.replaceWith(one);
                stage.show(n);
                Choose.picture(n).then(function (p) { Choose.put(one, p); }, function () { /* the shadow and the number are enough here */ });
            };
            field.addEventListener('input', function () { says.hidden = true; clearTimeout(timer); timer = setTimeout(function () { if (field.isConnected) see(); }, PAUSE); });      /* you may have left this card by then */
            const form = make('form', { className: 'Gate-name', noValidate: true }, [field, make('button', { type: 'submit', className: 'Gate-btn is-gold', textContent: 'That’s my whale' })]);
            form.addEventListener('submit', function (e) {
                e.preventDefault();
                if (typed() !== null) { enter(typed()); return; }
                says.textContent = say('number');
                says.hidden = false;
                field.focus();
            });
            see();
            show([title(inside ? 'Choose your whale' : 'Which whale is yours?'), preview, line('Type the number of your OG whale.', 'Gate-small is-strong'), form, says,
                line('We can’t check the number yet, so your profile says “not verified”. Other players never see it.'), links([wayOut()])], closable(field));
        }

        /* the switch is on: first the address of the wallet */
        function walletCard(why) {
            turn++;
            openMenu(false);
            const field = make('input', { id: 'my-wallet', maxLength: 300, autocomplete: 'off', spellcheck: false, placeholder: '0x…' }), typed = own.whale !== null && !own.verified;
            field.setAttribute('autocapitalize', 'off');
            field.setAttribute('autocorrect', 'off');
            field.setAttribute('aria-label', 'Address of your wallet');
            const says = make('p', { className: 'Gate-note', role: 'alert', hidden: !why || why === 'not_yours', textContent: say(why) + (why === 'no_whales' && old ? ' ' + say('trades') : '') });
            const form = make('form', { className: 'Gate-name', noValidate: true }, [field, make('button', { type: 'submit', className: 'Gate-btn is-gold', textContent: 'Next' })]);
            form.addEventListener('submit', function (e) {
                e.preventDefault();
                const found = ADDRESS.exec(field.value);
                if (found) { newCode(found[1].toLowerCase()); return; }
                field.value = '';
                says.textContent = say('wallet');
                says.hidden = false;
                field.focus();
            });
            show([title('Which wallet has your whale?'), typed || why === 'not_yours' ? line('Only checked whales can come in now.' + (typed ? ' #' + own.whale + ' isn’t checked yet.' : ''), 'Gate-lead') : null,
                line('Paste its address. Then you get a code for your OpenSea bio, to show that it’s yours.', 'Gate-small is-strong'), form, says,
                line('Only the address: you connect nothing and you sign nothing. Other players never see it.'),
                links([goOn(), own.wallets.length ? small('My wallets', walletsCard) : null, wayOut()])], closable(field));
        }

        /* back to the code that you have already, if you have one. By the time you press this its check can have worked, or it is over. */
        const goOn = function () {
            const wallet = own.code && own.code.wallet;
            return wallet && small('Go on with ' + short(wallet), function () { if (own.code && own.code.wallet === wallet) codeCard(); else if (isMine(wallet)) pickWhale(null, true); else codeOver(wallet); });
        };

        const isMine = function (wallet) { return own.wallets.some(function (w) { return w.wallet === wallet; }); };

        async function newCode(wallet) {
            const me = ++turn, on = function () { return me === turn; };
            show([title('One moment'), busy('We look for OG whales in ' + short(wallet) + '…'), links([small('Back', walletCard)])]);
            try {
                await call('wallet_code', { key: key, wallet: wallet });
                if (on()) { if (isMine(wallet)) pickWhale(); else codeCard(); }
            } catch (e) { if (on()) refused(e, function () { newCode(wallet); }); }
        }

        /* Then the code. Our server knows it too: it is still here when a phone has loaded the page again. You press Check once, and from
           then on the page looks into your bio by itself, for a minute. It never does while you look at something else: then it goes on as
           soon as you are back. */
        function codeCard() {
            const me = ++turn, c = own.code, code = make('b', { id: 'code', textContent: c.code }), left = line(''), says = make('p', { className: 'Gate-note', role: 'alert' }), goes = busy('');
            const how = steps(['Log in to OpenSea with ' + short(c.wallet) + '.', 'Put the code in your bio and save it.', 'Come back here and press Check.']), where = line('It goes in the bio of ' + short(c.wallet) + '.');
            let why = null, next = null, rest = 0;                               /* what the last look said; when the next one is due, null: when you press Check; until then you can't */
            let looks = 0, asked = 0, asking = false;
            openMenu(false);
            const check = button('Check', function () {
                why = null;
                looks = 0;
                next = performance.now();
                card.focus({ preventScroll: true });                             /* the button rests now, and what rests can't have the focus */
                step();
            }, 'is-gold');
            const copy = button('Copy', async function () {
                getSelection().selectAllChildren(code);
                let done = false;
                /* a page in your own Wi-Fi may only do it the old way */
                try { await navigator.clipboard.writeText(c.code); done = true; } catch (e) { try { done = document.execCommand('copy'); } catch (e2) { /* it is selected: by hand then */ } }
                copy.textContent = done ? 'Copied' : 'Copy it by hand';
            });
            const paint = function () {
                const minutes = Math.max(1, Math.ceil((c.until - now()) / MINUTE)), looking = next !== null, seconds = Math.ceil(((looking ? next : rest) - performance.now()) / 1000);
                says.hidden = looking || !why;
                if (!says.hidden) says.textContent = say(why);
                goes.hidden = !looking;
                if (looking) goes.lastChild.textContent = GOING_ON[why] || 'We look into your OpenSea bio…';
                how.hidden = looking || !!why;
                where.hidden = !how.hidden;
                check.disabled = looking || seconds > 0;
                check.textContent = !looking ? seconds > 0 ? 'Check again in ' + seconds + ' s' : 'Check' : asking || seconds <= 0 ? 'Checking…' : 'Next check in ' + seconds + ' s';
                left.textContent = 'It works for ' + minutes + ' more minute' + (minutes === 1 ? '' : 's') + '. After the check you can delete it.';
            };
            const look = async function () {
                let e = null;
                asking = true;
                asked = performance.now();
                paint();
                try { await call('wallet_check', { key: key }); } catch (e2) { e = e2; }
                asking = false;
                if (me !== turn) return;
                if (!e || own && isMine(c.wallet)) { pickWhale(null, true); return; }              /* also when a look before this one was fine, and only its answer got lost */
                if (e.why === 'code_over') { codeOver(c.wallet); return; }
                if (!own || !own.code || ['signed_out', 'no_role', 'closed', 'not_now', 'full'].includes(e.why)) { refused(e, whaleCard); return; }
                if (own.code.code !== c.code) { codeCard(); return; }                              /* there is a newer one, from another tab */
                why = e.why;
                const on = GOING_ON[why] && looks < GAPS.length;
                next = on ? performance.now() + GAPS[looks++] : null;
                rest = GOING_ON[why] ? 0 : performance.now() + REST;
                paint();
            };
            const step = function () {
                if (me !== turn) { clearInterval(timer); return; }
                if (asking) return;
                if (c.until <= now()) { codeOver(c.wallet); return; }
                if (next !== null && performance.now() >= next && !document.hidden) look(); else paint();
            };
            const timer = setInterval(step, 1000);
            returned = function () {
                if (me !== turn) return;
                rest = 0;
                if (next !== null) { looks = 0; next = Math.max(performance.now(), asked + SOONEST); }
                step();
            };
            show([title('Put this code in your OpenSea bio'), says, goes, make('div', { className: 'Gate-code' }, [code, copy]), how, where,
                out('Open OpenSea', o.opensea, 'Gate-btn'), check, left, line('Never use a code from somebody else.'),
                links([small('Another wallet', walletCard), wayOut()])], closable());
            step();
        }

        function codeOver(wallet) {
            turn++;
            show([title('This code is over'), line('A code only works for 15 minutes.', 'Gate-lead'), button('Get a new code', function () { newCode(wallet); }, 'is-gold'), links([small('Another wallet', walletCard), wayOut()])], closable());
        }

        /* And then the whales in your wallets. done: the check has just worked, and its answer has them. Without it you see what we know
           already, and what is new in there a moment later. */
        function pickWhale(why, done) {
            const me = ++turn, on = function () { return me === turn; }, list = make('div', { className: 'Og-list' }), many = line('', 'Gate-small is-strong'), stage = Choose.walk(), hints = make('div'), says = make('p', { className: 'Gate-note', role: 'alert', hidden: !why, textContent: say(why) });
            const find = make('input', { id: 'find-whale', className: 'Gate-find', inputMode: 'numeric', maxLength: 5, autocomplete: 'off', placeholder: 'Find one by its number' });
            openMenu(false);
            find.setAttribute('aria-label', 'Find one of your whales by its number');
            const go = button('Walk with this whale', function () { if (o.inside() && own.whale === chosen) close(); else enter(chosen); }, 'is-gold');
            let chosen = null, drawn = null, tiles = [], seen = null, dark = [];                /* dark: the wallets that nobody could look into */
            const none = line('');
            const sift = function () {
                const text = find.value.replace(/\D/g, '');
                tiles.forEach(function (b) { b.hidden = !b.dataset.number.startsWith(text); });
                none.textContent = tiles.length ? 'None of your whales begins with ' + text + '.' : 'There is no OG whale in your wallets right now.';
                none.hidden = tiles.length ? tiles.some(function (b) { return !b.hidden; }) : dark.length > 0;       /* what nobody could look into may have one */
                if (seen) seen.look();
            };
            find.addEventListener('input', sift);
            const choose = function (n) {
                chosen = n;
                go.disabled = n === null;
                tiles.forEach(function (b) { b.setAttribute('aria-pressed', Number(b.dataset.number) === n); });
                if (n === null) stage.clear(); else stage.show(n);
            };
            const again = function () { return small('Look again', function () { look(true); }); };
            const paint = function () {
                const news = JSON.stringify([own.wallets, old]), numbers = Array.from(new Set(own.wallets.flatMap(function (w) { return w.whales || []; }))).sort(function (a, b) { return (b === own.whale) - (a === own.whale) || a - b; });       /* the one you have comes first */
                const staked = new Set(own.wallets.flatMap(function (w) { return w.staked || []; }));
                if (news === drawn) return;
                drawn = news;
                dark = own.wallets.filter(function (w) { return !w.whales; });
                tiles = numbers.map(function (n) {
                    const b = Choose.card(n, { current: n === own.whale, staked: staked.has(n) });
                    b.addEventListener('click', function () { choose(n); });
                    return b;
                });
                list.replaceChildren.apply(list, tiles);
                list.classList.toggle('is-many', tiles.length > CROWD);
                many.textContent = 'You have ' + numbers.length + (numbers.length === 1 ? ' OG whale' : ' OG whales') + (staked.size ? ', ' + staked.size + ' staked.' : '.');
                many.hidden = list.hidden = stage.element.hidden = go.hidden = !tiles.length;
                /* what you have tapped stays; it begins with the whale you have, or with your only one */
                choose(numbers.includes(chosen) ? chosen : numbers.includes(own.whale) ? own.whale : numbers.length === 1 ? numbers[0] : null);
                find.hidden = tiles.length <= MANY;
                if (find.hidden) find.value = '';
                hints.replaceChildren.apply(hints, [old ? line(say('trades'), 'Gate-small') : null, dark.length ? line('We couldn’t look into ' + dark.map(function (w) { return short(w.wallet); }).join(' and ') + ' yet.') : null, dark.length || !tiles.length ? again() : null].filter(Boolean));
                if (seen) seen.stop();
                sift();
                seen = Choose.pictures(list, tiles, on);
            };
            /* asked: you pressed the button, so there is a word about it when no new whale comes */
            const look = async function (asked) {
                let why = null;
                says.hidden = says.hidden || asked;
                hints.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
                try { await call('wallet_look', { key: key }); } catch (e) { why = e.why; }
                if (!on()) return;
                hints.querySelectorAll('button').forEach(function (b) { b.disabled = false; });
                if (own) paint();
                if (!asked) return;
                why = why || (dark.length ? 'nobody_knows' : tiles.length ? null : 'nothing_new');
                says.hidden = !why;
                if (why) says.textContent = say(why);
            };
            paint();
            show([title('Choose your whale'), done ? line('It worked! You can take the code out of your bio now.', 'Gate-lead')
                : own.whale !== null && !own.verified ? line('#' + own.whale + ' isn’t in your checked wallets.' + (tiles.length ? ' Please pick another one.' : ''), 'Gate-lead') : null, says, make('div', { className: 'Og-top' }, [many, find]), make('div', { className: 'Og-choose' }, [make('div', {}, [list, none, hints]), stage.element]), go,
                links([goOn(), small('Add another wallet', walletCard), small('My wallets', walletsCard), wayOut()])], Object.assign({ wide: true }, closable()));
            if (!done) look(false);
        }

        /* your wallets, and how many whales are in each */
        function walletsCard() {
            turn++;
            openMenu(false);
            show([title('Your wallets'), make('ul', { className: 'Gate-wallets' }, own.wallets.map(function (w) {
                let sure = false;
                const n = w.whales && w.whales.length, b = small('Remove', function () { if (sure) dropWallet(w.wallet); sure = true; b.textContent = 'Really remove it?'; });
                return make('li', {}, [make('b', { textContent: short(w.wallet) }), make('span', { textContent: n === null ? 'not looked up yet' : n + (n === 1 ? ' OG whale' : ' OG whales') }), b]);
            })), line('Nobody else gets to see them.'), links([own.check ? small('Add another wallet', walletCard) : null, o.inside() ? wayOut() : small('Back', whaleCard)])], closable());
        }

        async function dropWallet(wallet) {
            const me = ++turn;
            show([title('Your wallets'), busy('One moment…')]);
            try { await call('wallet_drop', { key: key, wallet: wallet }); } catch (e) { if (me === turn) refused(e, function () { dropWallet(wallet); }); return; }
            if (me !== turn) return;
            if (own.wallets.length) walletsCard(); else whaleCard();
            if (o.inside() && own.check && !own.verified) beat();                /* that was your whale: you need another one */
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
            if (['not_now', 'not_yours'].includes(why)) { whaleCard(why); return; }
            if (['no_whales', 'full', 'wallet'].includes(why)) { walletCard(why); return; }
            if (NAMELESS.includes(why)) { o.leave(); nameCard(why); return; }
            show([title(why === 'offline' ? 'No connection' : why === 'closed' ? 'Closed for a moment' : 'Just a moment'), line(say(why), 'Gate-lead'), button('Try again', again, 'is-gold'),
                why === 'picture' ? button('Choose another whale', whaleCard) : null, links([wayOut()])]);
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
        const awake = function () { if (document.hidden) return; if (returned) returned(); if (ticket && performance.now() - last > FRESH) beat(); };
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
                    beat();                                                      /* the others see it then too */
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
                own.unseen ? line('The others don’t see your whale. You still see theirs.') : null,
                item(own.unseen ? 'Show my whale to others' : 'Hide my whale from others', hide),
                own.wallets.length ? item('My wallets', walletsCard) : null,
                line('Logged in with Discord as @' + own.as + '.')
            ];
            menu.replaceChildren.apply(menu, parts.concat(item(ticket ? 'Sign out' : 'To the entrance', signOut), ticket ? item('Sign out on all my devices', function () { signOut(true); }) : null).filter(Boolean));
            if (focus) { const same = Array.from(menu.querySelectorAll('button')).find(function (b) { return b.textContent === focus; }); if (same) same.focus(); }
        }
        /* the profile stays open and shows how it is now */
        async function hide() {
            const want = !own.unseen;
            openMenu(true);
            try { await call('unseen', { key: key, unseen: want }); fill(); }
            catch (e) { if (['signed_out', 'no_role', 'closed'].includes(e.why)) { goodbye(e); return; } fill(); if (!menu.hidden) menu.prepend(make('p', { className: 'Gate-note', role: 'alert', textContent: say(e.why) })); }
        }
        /* a message from the chat, as the room has sealed it for us. It fails with why. */
        function report(sealed) { return call('report', { key: key, report: sealed }); }
        function openMenu(yes) {
            menu.hidden = !yes;
            chip.setAttribute('aria-expanded', yes);
            fill();
        }
        chip.addEventListener('click', function () { openMenu(menu.hidden); });
        $('town').addEventListener('pointerdown', function () { openMenu(false); });
        window.addEventListener('keydown', function (e) {
            /* P opens and closes it, but not at the entrance and not behind a window */
            const p = Zoom.letter(e, 'p') && o.inside() && gate.hidden, inside = menu.contains(document.activeElement);
            if (p && menu.hidden) { openMenu(true); return; }
            if (!p && e.key !== 'Escape') return;
            /* only who was in there with Tab goes back to the button: for the others Enter is for the chat and the doors */
            if (!menu.hidden) { openMenu(false); if (inside) chip.focus(); } else if (over) close();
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
            return { beat: beat, close: close, report: report, home: function () { return home; } };
        }
        const came = fromDiscord(), before = o.last();
        home = !!key && before !== null && !(came && came.code);
        if (came && came.code) signIn(came);
        else if (key) {
            if (home) o.fetch(before).catch(function () { /* asked again below */ });       /* most likely this one: it is on its way while the gate thinks */
            enter();
        } else entrance(came && came.why);
        return { beat: beat, close: close, report: report, home: function () { return home; } };
    }

    return { WORDS: WORDS, say: say, wait: wait, start: start };
});
