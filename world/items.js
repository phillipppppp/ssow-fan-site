/* ============================================================
   Whale World — the bar with your items: six slots and the bag button.

       const items = WorldItems.start({ free, say });
       items.show(0, { kind: 'snowball', count: 99 })     what lies in a slot, null: nothing
       items.choose(0)      into your hand; the same slot again: nothing in your hand
       items.chosen()       the slot in your hand, 0 to 5, or null

   free() → may the keys 1 to 6 and B do something right now? say(text)
   shows a short line. The bag can't be opened yet: it only says so.

   A slot holds up to 99 of the same thing. How many there are is never
   decided here: this only shows what it is told.

   This file and items.css come when the town is already there (world.js),
   so that nobody waits for them. Without them everything else works.
   ============================================================ */

(function () {
    'use strict';

    const SLOTS = 6, MOST = 99;
    const Zoom = window.WorldZoom;

    /* Our own pictures, 16 x 16. Every edge is a darker shade of what it belongs to, and the light comes from the upper left. */
    const PICTURES = {
        bag: { ink: { o: '#5f3a24', b: '#b9774a', l: '#d79a66', s: '#93582f', g: '#f4b740', h: '#a86f1c', t: '#4fa8a0', u: '#2f746f' }, rows: [
            '......oooo......',
            '.....obllbo.....',
            '.....oo..oo.....',
            '...oooooooooo...',
            '..olllllbbbbso..',
            '..ollbbbbbbbso..',
            '..olbbbbbbbbso..',
            '..olbbbggbbsso..',
            '..osssghhgssso..',
            '..ooooogoooooo..',
            '.uuolbbhhbbsouu.',
            '.tuolbbbbbbsotu.',
            '.tuolbbbbbbsotu.',
            '.tuobbbbbbssotu.',
            '.uuossssssssouu.',
            '...oooooooooo...'] },
        snowball: { ink: { o: '#86a5c9', w: '#fbfdff', l: '#e8f1fa', m: '#cfe0f0', s: '#adc6e0' }, rows: [
            '................',
            '................',
            '.....oooooo.....',
            '....owwwwllo....',
            '...owwwwwlllo...',
            '..owwwwwllllmo..',
            '..owwwwlllllmo..',
            '..owwwllllmlmo..',
            '..owllllllmmmo..',
            '..ollllllmlmso..',
            '..olllmlmmmsso..',
            '...olmlmmmsso...',
            '....ommmssso....',
            '.....oooooo.....',
            '................',
            '................'] }
    };
    const NAMES = { snowball: ['snowball', 'snowballs'] };

    function make(tag, set, inside) { const e = Object.assign(document.createElement(tag), set || {}); (inside || []).forEach(function (one) { if (one) e.append(one); }); return e; }
    function picture(name) {
        const p = PICTURES[name], c = make('canvas', { width: 16, height: 16 }), to = c.getContext('2d');
        c.setAttribute('aria-hidden', 'true');
        p.rows.forEach(function (row, y) { for (let x = 0; x < 16; x++) if (p.ink[row[x]]) { to.fillStyle = p.ink[row[x]]; to.fillRect(x, y, 1, 1); } });
        return c;
    }

    function start(o) {
        const slots = [];
        let hand = null;
        for (let i = 0; i < SLOTS; i++) {
            const b = make('button', { type: 'button', className: 'Slot' });
            b.addEventListener('click', function () { choose(i); });
            slots.push(b);
        }
        const bagButton = make('button', { type: 'button', id: 'bag', className: 'Bag', title: 'Your backpack' }, [picture('bag'), make('kbd', { textContent: 'B' })]);
        bagButton.setAttribute('aria-label', 'Your backpack');
        bagButton.addEventListener('click', soon);
        const bar = make('div', { className: 'Items' }, [make('div', { className: 'Slots' }, slots), bagButton]);
        bar.setAttribute('role', 'group');
        bar.setAttribute('aria-label', 'Your items');

        function show(i, item) {
            if (item && (!PICTURES[item.kind] || !NAMES[item.kind] || !Number.isInteger(item.count) || item.count < 1 || item.count > MOST)) throw new Error('not an item: ' + JSON.stringify(item));
            slots[i].setAttribute('aria-label', 'Slot ' + (i + 1) + ': ' + (item ? item.count + ' ' + NAMES[item.kind][item.count === 1 ? 0 : 1] : 'empty'));
            slots[i].replaceChildren.apply(slots[i], [make('kbd', { textContent: i + 1 }), item && picture(item.kind), item && item.count > 1 && make('b', { textContent: item.count })].filter(Boolean));
        }
        function choose(i) {
            hand = i === hand ? null : i;
            slots.forEach(function (b, n) { b.setAttribute('aria-pressed', n === hand); });
        }
        function soon() { o.say('Backpack coming soon'); }

        window.addEventListener('keydown', function (e) {
            if (!o.free()) return;
            /* the place of the key counts: on a French keyboard the numbers need Shift */
            const n = /^Digit([1-6])$/.exec(e.code);
            if (n && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && (!Zoom.typing(e) || e.target.type === 'range')) choose(n[1] - 1);
            if (Zoom.letter(e, 'b')) soon();
        });

        slots.forEach(function (b, i) { show(i, null); b.setAttribute('aria-pressed', false); });
        document.getElementById('stick').before(bar);
        document.body.classList.add('has-items');
        /* and into the list of all keys, in the settings */
        const keys = document.querySelector('.Keys');
        if (keys) [['Items', '1–6'], ['Backpack', 'B']].forEach(function (k) { keys.append(make('div', {}, [make('dt', { textContent: k[0] }), make('dd', {}, [make('kbd', { textContent: k[1] })])])); });
        return { show: show, choose: choose, chosen: function () { return hand; } };
    }

    window.WorldItems = { start: start, picture: picture };
})();
