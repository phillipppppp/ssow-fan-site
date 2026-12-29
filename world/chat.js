/* ============================================================
   Whale World — the chat box.

       const chat = WorldChat.start({ bar, town, keep, send, busy, report, hush });
       chat.may('write')     what the room says about you: 'write', 'read', 'muted' or 'off'
       chat.said({ number, name, badge, text, mine })      somebody said something; false: you have muted them
       chat.no('link')       your message was stopped, and why
       chat.lost(true)       no connection right now; false: it is back
       chat.missed({ list, gap })      you have a new line: what was said in the last minutes, see others.js
       chat.leave()          you are out of town: everything is forgotten
       chat.open(true)       chat.type(): into the field, false when there is none
       chat.typing()         your whale stands still then
       chat.on()             there is a chat for you
       chat.door(true)       you stand at a door, where Enter goes in
       chat.top()            CSS pixels: how far down the town can be seen

   send(text) → false when there is no line to the room right now.
   busy() → a window or a menu is open: the keys are for that one.
   report(number) → promise: the team has the message; it fails with why.
   hush(name): you have just muted them.

   What the others write is only ever put in as text, never as a part of
   the page: so nobody can put code in it. Messages are not kept, only
   the last ones are in the box. What may be said is decided by our
   server (cloudflare/whale-town), not here. The bubbles above the
   whales are in tags.js.

   Click or tap a name to mute or report. A mute goes by the name and
   stays in this browser. The muted one gets to know nothing.

   On a computer there is a small box of emojis beside Send. They are
   only text, and the server looks at them like at everything else.

   With keys: Enter or C opens it and goes into the field (at a door only
   C, because Enter goes in there), Enter sends, Enter without a word and
   Escape close it. When the emojis are open, Escape closes only those.
   While you type, all other keys only write.

   On a computer the box sits in the lower left corner. On a phone it is
   a sheet that opens with the button at the top, right above the keys.
   ============================================================ */

(function () {
    'use strict';

    const LAST = 30, MOST = 100;         /* messages in the box; signs in one */
    const KNOWN = 9 * 60000, BLINK = 15000;      /* ms: for so long the room certainly remembers all; a shorter break than that is nothing to talk about */
    const FACES = ['👋', '😀', '😂', '😍', '😎', '🥳', '😮', '😢', '😴', '🤔', '👍', '👏', '🤝', '🙏', '💪', '❤️', '🔥', '🎉', '✨', '🐳', '🌊'];
    const MUTES = 200;                   /* so many muted names are remembered */
    const SAFE = 'Never share your seed phrase. The team will never ask for it.';
    const WHY = {
        empty: 'Write something first.',
        long: 'That is a bit long. ' + MOST + ' characters is the most.',
        link: 'No links or invites, please. If it wasn’t one, put a space after the dot.',
        address: 'No wallet addresses in the chat, please.',
        rude: 'That one isn’t friendly enough for the town square.',
        often: 'A bit slower, please: one message every 3 seconds, and 10 a minute.',
        off: 'The chat isn’t open right now.',
        line: 'No connection right now. Try again in a moment.',
        lost: 'Your message didn’t get through. Please send it again.'
    };
    const AWAY = 'You were away, you may have missed some messages.', MISSED = 'You missed these messages:', BEFORE = 'From the last 10 minutes:', GONE = 'No connection. Trying again…';
    const NOT_SENT = { too_late: 'This message is too old to report.', too_often: 'You have reported a lot. Please try again later.', tomorrow: 'You have reported a lot. Please try again tomorrow.', line: 'No connection right now. Try again in a moment.' };
    const ONLY = { read: 'You hide your whale, so you can only read. Show it in your profile to write.', muted: 'You can’t write at the moment, but you can read.' };

    const make = function (tag, set, inside) { const e = Object.assign(document.createElement(tag), set || {}); (inside || []).forEach(function (one) { e.append(one); }); return e; };
    const picture = function (paths) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('aria-hidden', 'true'); paths.forEach(function (d) { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); }); return s; };

    function start(o) {
        const small = window.matchMedia('(max-width: 520px), (pointer: coarse)'), box = document.getElementById('chat');
        const button = make('button', { id: 'talk', className: 'Talk', type: 'button', hidden: true }, [picture(['M3 4h14v9.5H9L5 17v-3.5H3z', 'M6.5 7.5h7', 'M6.5 10.2h4.5'])]);
        const close = make('button', { id: 'chat-close', className: 'Chat-close', type: 'button' }, [picture(['M5 5l10 10', 'M15 5L5 15'])]);
        const list = make('div', { id: 'chat-list', className: 'Chat-list', tabIndex: 0 }), note = make('p', { id: 'chat-note', className: 'Chat-note', hidden: true }), lost = make('p', { id: 'chat-lost', className: 'Chat-note', textContent: GONE, hidden: true });
        const field = make('input', { id: 'chat-text', type: 'text', maxLength: MOST, placeholder: 'Say something', autocomplete: 'off', enterKeyHint: 'send' }), go = make('button', { id: 'chat-send', className: 'Chat-send', type: 'submit', textContent: 'Send' });
        const smile = make('button', { id: 'chat-smile', className: 'Chat-smile', type: 'button', title: 'Emojis' }, [picture(['M10 2.5a7.5 7.5 0 1 0 .01 0z', 'M7.4 7.8v.6', 'M12.6 7.8v.6', 'M6.6 11.8q3.4 3.6 6.8 0'])]);
        const faces = make('div', { id: 'chat-faces', className: 'Chat-faces', hidden: true }, FACES.map(function (f) { return make('button', { type: 'button', textContent: f }); }));
        const form = make('form', { id: 'chat-form', className: 'Chat-form', noValidate: true }, [field, smile, faces, go]), only = make('p', { id: 'chat-only', className: 'Chat-only', hidden: true });
        let voice = 'off', is = false, sent = '';      /* is: the box is open; sent: on its way, until it comes back */
        const mutedBy = make('button', { id: 'chat-muted', className: 'Chat-muted', type: 'button', hidden: true });
        let mutes = [], showsMutes = false, acts = null;      /* acts: the buttons below a message whose name you picked */
        try { const kept = JSON.parse(o.keep.get('mutes')); if (Array.isArray(kept)) mutes = kept.filter(function (n) { return typeof n === 'string'; }).slice(-MUTES); } catch (e) { /* none */ }
        let held = null, atDoor = false;               /* the key that opened the box, until you let it go */

        close.setAttribute('aria-label', 'Close the chat');
        button.setAttribute('aria-controls', 'chat');
        list.setAttribute('role', 'log');
        list.setAttribute('aria-label', 'Messages');
        note.setAttribute('role', 'status');
        lost.setAttribute('role', 'status');
        smile.setAttribute('aria-label', 'Emojis');
        smile.setAttribute('aria-controls', 'chat-faces');
        faces.setAttribute('role', 'group');
        faces.setAttribute('aria-label', 'Emojis');
        field.setAttribute('aria-label', 'Your message');
        field.setAttribute('autocapitalize', 'sentences');
        box.append(make('div', { className: 'Chat-top' }, [make('p', { className: 'Chat-safe', textContent: SAFE }), close]), list, mutedBy, lost, note, form, only);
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
            mutedBy.hidden = !mutes.length && !showsMutes;
            mutedBy.textContent = showsMutes ? 'Back to the chat' : 'Muted: ' + mutes.length;
            if (box.hidden || form.hidden) pickFace(false);
            hint();
        }
        function pickFace(yes) { faces.hidden = !yes; smile.setAttribute('aria-expanded', yes); }
        function addFace(face) {
            const from = field.selectionStart, to = field.selectionEnd;
            field.focus({ preventScroll: true });
            if (field.value.length - (to - from) + face.length > MOST) { tell(WHY.long); return; }
            field.setRangeText(face, from, to, 'end');
            tell('');
        }
        /* what the empty field says: how to get in, and when you are in it what to do */
        function hint() { field.placeholder = small.matches || typing() ? 'Say something' : atDoor ? 'Press C to chat' : 'Press Enter to chat'; }
        function typing() { return document.activeElement === field; }
        function empty() { list.replaceChildren(make('p', { className: 'Chat-empty', textContent: 'Nobody has said anything since you came. Say hi!' })); }
        function open(yes, silent) {
            is = yes;
            if (!yes) { drop(); if (showsMutes) mutedList(false); }
            if (!small.matches && !silent) o.keep.set('chat', yes ? 'open' : 'closed');
            if (!yes) field.blur();
            tell('');
            show();
        }
        function tell(text) { note.textContent = text; note.hidden = !text; }
        /* false: there is no chat right now. Who may only read gets the box without the field. */
        function type() { if (voice === 'off') return false; if (!is) open(true); if (voice === 'write') field.focus({ preventScroll: true }); return true; }

        /* ---------- mute and report ---------- */

        const muted = function (name) { return mutes.includes(name); };
        const act = function (text, does) { const b = make('button', { type: 'button', className: 'Chat-act', textContent: text }); b.addEventListener('click', does); return b; };
        function keepMutes() { o.keep.set('mutes', JSON.stringify(mutes)); show(); }
        function drop() { if (acts) { acts.remove(); acts = null; } }
        /* what you can do with this message, right below it. parts: buttons, or a sentence before them */
        function offer(line, parts, keys) {
            drop();
            acts = make('div', { className: 'Chat-acts' }, parts);
            line.after(acts);
            acts.scrollIntoView({ block: 'nearest' });
            const first = acts.querySelector('button');
            if (keys && first) first.focus({ preventScroll: true });
        }
        const says = function (text) { return make('span', { textContent: text }); };
        function pick(line, m, keys) {
            if (acts && acts.previousElementSibling === line) { drop(); return; }
            offer(line, [act('Mute ' + m.name, function () { mute(m.name); }), act('Report message', function (e) { ask(line, m, !e.detail); }), act('Cancel', drop)], keys);
        }
        function ask(line, m, keys) {
            offer(line, [says('Send this message to the team?'), act('Yes, report it', function () { send(line, m); }), act('No', drop)], keys);
        }
        function send(line, m) {
            offer(line, [says('Sending…')]);
            const mine = acts, end = function (text) { if (acts === mine) offer(line, [says(text), act('Mute ' + m.name, function () { mute(m.name); }), act('Close', drop)]); };
            o.report(m.number).then(function () { end('Thank you. The team will look at it.'); }, function (e) { end(NOT_SENT[e && e.why] || 'That didn’t work. Please try again.'); });
        }
        function mute(name) {
            if (!muted(name)) mutes = mutes.concat(name).slice(-MUTES);
            drop();
            Array.from(list.children).forEach(function (l) { if (l.dataset.name === name && !l.classList.contains('is-mine')) l.remove(); });
            o.hush(name);
            keepMutes();
            tell('You muted ' + name + '. Only you know. Press “Muted” to undo it.');
        }
        /* the list of muted names, in place of the messages */
        const mutesBox = make('div', { id: 'chat-mutes', className: 'Chat-list', hidden: true });
        list.after(mutesBox);
        function mutedList(yes) {
            showsMutes = yes;
            list.hidden = yes;
            mutesBox.hidden = !yes;
            mutesBox.replaceChildren.apply(mutesBox, mutes.map(function (name) {
                return make('p', { className: 'Chat-line Chat-mute' }, [make('bdi', { textContent: name }), act('Unmute', function () { mutes = mutes.filter(function (n) { return n !== name; }); keepMutes(); mutedList(mutes.length > 0); })]);
            }));
            tell('');
            show();
        }
        mutedBy.addEventListener('click', function () { mutedList(!showsMutes); });

        button.addEventListener('click', function (e) { if (is) { open(false); return; } open(true); if (e.detail) type(); });
        close.addEventListener('click', function () { open(false); });
        /* on a phone a tap on the town brings the joystick back; on a computer the keys walk again */
        o.town.addEventListener('pointerdown', function () { if (is && small.matches) open(false); else field.blur(); });
        /* the keyboard of the phone stays when you press Send */
        ['pointerdown', 'mousedown'].forEach(function (what) { [go, smile, faces].forEach(function (b) { b.addEventListener(what, function (e) { e.preventDefault(); }); }); });
        smile.addEventListener('click', function (e) { pickFace(faces.hidden); if (e.detail) field.focus({ preventScroll: true }); });
        faces.addEventListener('click', function (e) { if (e.target !== faces) addFace(e.target.textContent); });
        window.addEventListener('pointerdown', function (e) { if (!faces.contains(e.target) && !smile.contains(e.target)) pickFace(false); }, true);
        small.addEventListener('change', function () { pickFace(false); });
        field.addEventListener('focus', hint);
        field.addEventListener('blur', hint);
        field.addEventListener('keydown', function (e) {
            if (e.isComposing) return;                               /* these keys are for the keyboard of another language */
            if (e.repeat && (e.code === held || e.key === 'Enter')) { e.preventDefault(); return; }      /* still held down from opening or sending */
            if (e.key === 'Enter' && !small.matches && !field.value.trim()) { e.preventDefault(); field.value = ''; open(false); }
        });
        window.addEventListener('keyup', function (e) { if (e.code === held) held = null; });
        /* A window or a menu over the town has Enter, C and Escape for itself, and so has a field. On a button only Enter has its own work. */
        window.addEventListener('keydown', function (e) {
            if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || voice === 'off') return;
            const on = e.target.closest ? e.target : document.body, mine = box.contains(on);
            if (e.key === 'Escape') {
                if (!is || !mine && o.busy()) return;
                e.stopImmediatePropagation();
                if (faces.hidden) open(false); else { pickFace(false); field.focus({ preventScroll: true }); }
                return;
            }
            const c = String(e.key).toLowerCase() === 'c', enter = e.key === 'Enter' && !atDoor && !on.closest('button, a');
            if (e.repeat || !c && !enter || o.busy() || on.closest('input, select, textarea') || !type()) return;
            held = e.code;
            e.preventDefault();                                      /* or the C would be the first letter */
        }, true);
        field.addEventListener('input', function () { tell(''); });
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            const text = field.value.trim();
            pickFace(false);
            if (!text) { field.value = ''; tell(WHY.empty); return; }
            if (!o.send(text)) { tell(WHY.line); return; }
            sent = text;
            field.value = '';
            tell('');
        });

        function put(e) { if (list.firstElementChild && list.firstElementChild.className === 'Chat-empty') list.replaceChildren(); list.append(e); }
        function said(m) {
            if (voice === 'off') return false;
            if (!m.mine && muted(m.name)) return false;
            const low = !acts && list.scrollHeight - list.scrollTop - list.clientHeight < 30, name = make(m.mine ? 'bdi' : 'button', { className: 'Chat-name', textContent: m.name });
            const line = make('p', { className: 'Chat-line' + (m.mine ? ' is-mine' : '') }, (m.badge ? [window.WorldTags.badge()] : []).concat(name, ' ', make('bdi', { textContent: m.text })));
            line.dataset.name = m.name;
            line.dataset.number = m.number;
            if (!m.mine) {
                Object.assign(name, { type: 'button', title: 'Mute or report', dir: 'auto' });
                /* on a phone the whole line is easier to hit */
                line.addEventListener('click', function (e) { if (e.target === name || small.matches) pick(line, m, !e.detail); });
            }
            put(line);
            while (list.querySelectorAll('.Chat-line').length > LAST) { if (acts && acts.previousElementSibling === list.firstElementChild) drop(); list.firstElementChild.remove(); }
            if (low || m.mine) list.scrollTop = list.scrollHeight;
            if (m.mine) sent = ''; else if (box.hidden) button.classList.add('is-new');
            return true;
        }
        /* After a new line to the room. A line of ours comes first, when there is something to say: what you missed, or that nobody knows
           whether you did. What is in the box already doesn't come twice. */
        function missed(m) {
            if (voice === 'off') return;
            const have = new Set(Array.from(list.children, function (l) { return l.dataset.number; }));
            const fresh = (m.list || []).filter(function (one) { return !have.has(one.number) && (one.mine || !muted(one.name)); }), others = fresh.some(function (one) { return !one.mine; });
            const sure = m.list !== null && m.gap < KNOWN, low = list.scrollHeight - list.scrollTop - list.clientHeight < 30;
            const says = m.gap === null ? fresh.length ? BEFORE : null : !sure && m.gap > BLINK ? AWAY : others ? MISSED : null;
            if (says) { list.querySelectorAll('.Chat-away').forEach(function (e) { e.remove(); }); put(make('p', { className: 'Chat-away', textContent: says })); if (box.hidden) button.classList.add('is-new'); }
            const waited = sent;
            fresh.forEach(said);
            if (low) list.scrollTop = list.scrollHeight;
            if (waited && sent) { sent = ''; if (!field.value) field.value = waited; tell(WHY.lost); }       /* yours was on its way when the line was lost */
        }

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
                if (v === 'off') { field.blur(); drop(); list.replaceChildren(); tell(''); lost.hidden = true; }
                voice = v;
                show();
            },
            said: said,
            no: function (why) {
                if (sent && !field.value) field.value = sent;      /* so that you can change it */
                sent = '';
                if (!is && small.matches) button.classList.add('is-new'); else if (!is) open(true, true);      /* closed in the meantime: you still get to know */
                tell(WHY[why] || ONLY[why] || WHY.off);
            },
            leave: function () { drop(); if (showsMutes) mutedList(false); voice = 'off'; sent = field.value = ''; field.blur(); list.replaceChildren(); tell(''); button.classList.remove('is-new'); lost.hidden = true; show(); },
            lost: function (yes) { lost.hidden = !yes || voice === 'off'; },
            missed: missed,
            open: open, type: type,
            typing: typing,
            on: function () { return voice !== 'off'; },
            door: function (yes) { atDoor = yes; hint(); },
            top: function () { return !box.hidden && small.matches ? box.getBoundingClientRect().top : window.innerHeight; }
        };
    }

    window.WorldChat = { start: start };
})();
