/* ============================================================
   Whale World — the mouse pointer: a small whale flipper. Its tip in
   the upper left corner is where you click.

       const cursor = WorldCursor.start({ keep });
       cursor.normal()       you want the pointer of your computer
       cursor.normal(true)   from now on. Remembered.
       cursor.can()          there is a mouse: a phone has no pointer
       cursor.gold(true)     the mouse is on a door of the town

   It is drawn here, in as many pixels as the screen has, so it is sharp
   everywhere. Where it is gold and where it isn't: world.css. In text
   fields it stays the line that you know.
   ============================================================ */

(function () {
    'use strict';

    const SIZE = 32, CELLS = 16;         /* CSS pixels; art pixels */
    const INK = { k: '#141a2b', l: '#c3d8e6', b: '#86a5bf', s: '#587592', p: '#e9f2f6' }, GOLD = '#ffc23c';      /* k: the outline, light, body, shade, the pale underside */
    const FLIPPER = ['kk', 'klkk', 'kbllkk', 'kbbbllkk', 'kpbbbbllkk', 'kpbbbbbbllkk', 'kpbbbbbbbbllk', '.kpbbbbbbbbbk', '.kpbbbbbbbkk', '.kppbbbbbbk', '..kppbbbbbbk', '..kkppkkbbbbk', '....kk..ksbblk', '.........ksbbk', '..........kkk'];

    /* dpr: real pixels in one CSS pixel. At 1.25 not all art pixels are the same size, but every edge is sharp. */
    function picture(gold, dpr) {
        const c = document.createElement('canvas'), k = c.getContext('2d'), size = c.width = c.height = Math.floor(SIZE * dpr), at = function (n) { return Math.round(n * size / CELLS); };
        FLIPPER.forEach(function (row, y) {
            Array.from(row).forEach(function (one, x) {
                if (one === '.') return;
                k.fillStyle = gold && one === 'k' ? GOLD : INK[one];
                k.fillRect(at(x), at(y), at(x + 1) - at(x), at(y + 1) - at(y));
            });
        });
        return c;
    }

    function start(o) {
        const root = document.documentElement, mouse = window.matchMedia('(hover: hover) and (pointer: fine)');
        let normal = o.keep.get('cursor') === 'normal', drawn = 0;

        function css(gold, dpr, name) { return name + '(url(' + picture(gold, dpr).toDataURL() + ') ' + dpr + 'x) 0 0, ' + (gold ? 'pointer' : 'auto'); }
        function show() {
            const on = mouse.matches && !normal, dpr = Math.max(1, Math.min(4, window.devicePixelRatio || 1));
            if (on && dpr !== drawn) {
                const name = ['image-set', '-webkit-image-set'].find(function (n) { return CSS.supports('cursor', css(false, 1, n)); });
                if (!name) return;                                   /* an old browser keeps its own */
                root.style.setProperty('--fin', css(false, dpr, name));
                root.style.setProperty('--fin-gold', css(true, dpr, name));
                drawn = dpr;
            }
            root.classList.toggle('has-fin', on);
        }
        mouse.addEventListener('change', show);
        window.addEventListener('resize', show);                     /* also when you zoom the page, or move it to another screen */
        show();

        return {
            can: function () { return mouse.matches; },
            normal: function (yes) { if (yes !== undefined) { normal = yes; o.keep.set('cursor', yes ? 'normal' : 'own'); show(); } return normal; },
            gold: function (yes) { root.classList.toggle('is-at-door', yes); }
        };
    }

    window.WorldCursor = { start: start, picture: picture };
})();
