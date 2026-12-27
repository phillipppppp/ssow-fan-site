/* ============================================================
   Whale World — the chat box.

       const chat = WorldChat.start({ bar, town, keep, send });
       chat.may('write')     what the room says about you: 'write', 'read', 'muted' or 'off'
       chat.said({ name, badge, text, mine })      somebody said something
       chat.no('link')       your message was stopped, and why
       chat.leave()          you are out of town: everything is forgotten
       chat.open(true)       chat.type(): into the field, false when there is none
       chat.typing()         your whale stands still then
       chat.top()            CSS pixels: how far down the town can be seen

   send(text) → false when there is no line to the room right now.

   What the others write is only ever put in as text, never as a part of
   the page: so nobody can put code in it. Messages are not kept, only
   the last ones are in the box. What may be said is decided by our
   server (cloudflare/whale-town), not here. The bubbles above the
   whales are in tags.js.

   On a computer the box sits in the lower left corner. On a phone it is
   a sheet that opens with the button at the top, right above the keys.
   ============================================================ */

(function () {
    'use strict';

    const LAST = 30, MOST = 100;         /* messages in the box; signs in one */
    const SAFE = 'Never share your seed phrase. The team will never ask for it.';
    const WHY = {
        empty: 'Write something first.',
        long: 'That is a bit long. ' + MOST + ' characters is the most.',
        link: 'No links or invites, please. If it wasn’t one, put a space after the dot.',
        address: 'No wallet addresses in the chat, please.',
        rude: 'That one isn’t friendly enough for the town square.',
        often: 'A bit slower, please: one message every 3 seconds, and 10 a minute.',
        off: 'The chat isn’t open right now.',
        line: 'No connection right now. Try again in a moment.'
    };
    const ONLY = { read: 'You hide your whale, so you can only read. Show it in your profile to write.', muted: 'You can’t write at the moment, but you can read.' };

    const make = function (tag, set, inside) { const e = Object.assign(document.createElement(tag), set || {}); (inside || []).forEach(function (one) { e.append(one); }); return e; };
    const picture = function (paths) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('aria-hidden', 'true'); paths.forEach(function (d) { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); }); return s; };

    function start(o) {
        const small = window.matchMedia('(max-width: 520px), (pointer: coarse)'), box = document.getElementById('chat');
        const button = make('button', { id: 'talk', className: 'Talk', type: 'button', hidden: true }, [picture(['M3 4h14v9.5H9L5 17v-3.5H3z', 'M6.5 7.5h7', 'M6.5 10.2h4.5'])]);
        const close = make('button', { id: 'chat-close', className: 'Chat-close', type: 'button' }, [picture(['M5 5l10 10', 'M15 5L5 15'])]);
        const list = make('div', { id: 'chat-list', className: 'Chat-list', tabIndex: 0 }), note = make('p', { id: 'chat-note', className: 'Chat-note', hidden: true });
        const field = make('input', { id: 'chat-text', type: 'text', maxLength: MOST, placeholder: 'Say something', autocomplete: 'off', enterKeyHint: 'send' }), go = make('button', { id: 'chat-send', className: 'Chat-send', type: 'submit', textContent: 'Send' });
        const form = make('form', { id: 'chat-form', className: 'Chat-form', noValidate: true }, [field, go]), only = make('p', { id: 'chat-only', className: 'Chat-only', hidden: true });
        let voice = 'off', is = false, sent = '';      /* is: the box is open; sent: on its way, until it comes back */

        close.setAttribute('aria-label', 'Close the chat');
        button.setAttribute('aria-controls', 'chat');
        list.setAttribute('role', 'log');
        list.setAttribute('aria-label', 'Messages');
        note.setAttribute('role', 'status');
        field.setAttribute('aria-label', 'Your message');
        field.setAttribute('autocapitalize', 'sentences');
        box.append(make('div', { className: 'Chat-top' }, [make('p', { className: 'Chat-safe', textContent: SAFE }), close]), list, note, form, only);
        o.bar.insertBefore(button, o.bar.querySelector('.Sound'));

        function show() {
            const on = voice !== 'off';
            button.hidden = !on;
            box.hidden = !on || !is;
            button.setAttribute('aria-expanded', !box.hidden);
            button.title = is ? 'Close the chat' : 'Open the chat';
            button.setAttribute('aria-label', button.title);
            form.hidden = voice !== 'write';
            only.hidden = !ONLY[voice];
            only.textContent = ONLY[voice] || '';
            if (!box.hidden) { button.classList.remove('is-new'); list.scrollTop = list.scrollHeight; }
            if (!list.childElementCount) empty();
        }
        function empty() { list.replaceChildren(make('p', { className: 'Chat-empty', textContent: 'Nobody has said anything since you came. Say hi!' })); }
        function open(yes, silent) {
            is = yes;
            if (!small.matches && !silent) o.keep.set('chat', yes ? 'open' : 'closed');
            if (!yes) field.blur();
            tell('');
            show();
        }
        function tell(text) { note.textContent = text; note.hidden = !text; }
        function type() { if (voice !== 'write') return false; if (!is) open(true); field.focus({ preventScroll: true }); return true; }

        button.addEventListener('click', function (e) { if (is) { open(false); return; } open(true); if (e.detail) type(); });
        close.addEventListener('click', function () { open(false); });
        /* on a phone a tap on the town brings the joystick back; on a computer the keys walk again */
        o.town.addEventListener('pointerdown', function () { if (is && small.matches) open(false); else field.blur(); });
        /* the keyboard of the phone stays when you press Send */
        ['pointerdown', 'mousedown'].forEach(function (what) { go.addEventListener(what, function (e) { e.preventDefault(); }); });
        field.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); if (small.matches) open(false); else field.blur(); } });
        field.addEventListener('input', function () { tell(''); });
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            const text = field.value.trim();
            if (!text) { field.value = ''; if (!small.matches) field.blur(); return; }      /* Enter without a word: back to walking */
            if (!o.send(text)) { tell(WHY.line); return; }
            sent = text;
            field.value = '';
            tell('');
        });

        /* how much the keyboard of a phone covers */
        const view = window.visualViewport;
        if (view) {
            const lift = function () { box.style.setProperty('--keys', Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop)) + 'px'); list.scrollTop = list.scrollHeight; };
            view.addEventListener('resize', lift);
            view.addEventListener('scroll', lift);
        }

        return {
            may: function (v) {
                if (v === voice) return;
                if (voice === 'off') is = !small.matches && o.keep.get('chat') !== 'closed';
                if (v === 'off') { field.blur(); list.replaceChildren(); tell(''); }
                voice = v;
                show();
            },
            said: function (m) {
                if (voice === 'off') return;
                const low = list.scrollHeight - list.scrollTop - list.clientHeight < 30, name = make('bdi', { className: 'Chat-name', textContent: m.name });
                const line = make('p', { className: 'Chat-line' + (m.mine ? ' is-mine' : '') }, (m.badge ? [window.WorldTags.badge()] : []).concat(name, ' ', make('bdi', { textContent: m.text })));
                if (list.firstElementChild && list.firstElementChild.className === 'Chat-empty') list.replaceChildren();
                list.append(line);
                while (list.childElementCount > LAST) list.firstElementChild.remove();
                if (low || m.mine) list.scrollTop = list.scrollHeight;
                if (m.mine) sent = ''; else if (box.hidden) button.classList.add('is-new');
            },
            no: function (why) {
                if (sent && !field.value) field.value = sent;      /* so that you can change it */
                sent = '';
                tell(WHY[why] || ONLY[why] || WHY.off);
            },
            leave: function () { voice = 'off'; sent = field.value = ''; field.blur(); list.replaceChildren(); tell(''); button.classList.remove('is-new'); show(); },
            open: open, type: type,
            typing: function () { return document.activeElement === field; },
            top: function () { return !box.hidden && small.matches ? box.getBoundingClientRect().top : window.innerHeight; }
        };
    }

    window.WorldChat = { start: start };
})();
