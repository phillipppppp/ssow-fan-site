/* ============================================================
   Whale World — big golden pixel letters, like the ones on the houses,
   for the countdown and the wish at New Year.

       WorldLetters.write(element, 'Happy New Year 2027!', { w, h, town })
           w, h   how much room there is, in CSS pixels
           town   how big a pixel of the town is, in CSS pixels
           one    true: all in one line

   One line where it is big enough to read, else two or three. The text
   itself stays in the page for screen readers, and can't be seen.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.WorldLetters = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const HIGH = 17, GAP = 2, SPACE = 8, EDGE = 2, DROP = 2, BETWEEN = 3;      /* pixels: a letter, between two, between words, the dark edge, the shadow below it, between lines */
    const GOOD = 40, MOST = 4;           /* CSS pixels: a letter that is so high is easy to read; a pixel of the wish is never bigger */
    const EDGING = '#4c2a18', GOLD = ['#fff0b4', '#ffce61', '#eda83c', '#bf7a24'];      /* upper edge, upper half, lower half, lower edge */

    /* rows from top to bottom; *7: seven times. A, E, N and R are those of the houses, see tools/world-houses.js */
    const LETTERS = {
        A: '....###.... ...#####...*2 ..###.###..*3 .###...###.*4 ###########*2 ###.....###*5',
        E: '##########*3 ###.......*4 ########..*3 ###.......*4 ##########*3',
        H: '###.....###*7 ###########*3 ###.....###*7',
        N: '###.....### ####....###*2 #####...###*2 ######..### ###.##..### ###.###.###*2 ###..##.### ###..###### ###...#####*2 ###....####*2 ###.....###*2',
        P: '#########.. ##########. ###....#### ###.....###*4 ###....#### ##########. #########.. ###........*7',
        R: '#########.. ##########. ###....#### ###.....###*3 ###....#### ##########. #########.. ###..###... ###...###..*2 ###....###.*2 ###.....###*3',
        W: '###.........###*6 ###...###...###*4 ###..#####..###*2 ###.###.###.### ######...###### #####.....##### ####.......#### .##.........##.',
        Y: '###.....###*4 ####...#### .###...###. .####.####. ..#######.. ...#####... ....###....*8',
        0: '..#######.. .#########. ####...#### ###.....###*11 ####...#### .#########. ..#######..',
        1: '...###... ..####... .#####... ######... ...###...*10 #########*3',
        2: '..#######.. .#########. ####...#### ###.....###*2 ........###*2 .......#### ......####. .....####.. ....####... ...####.... ..####..... .####...... ###########*3',
        3: '..#######.. .#########. ####...#### ###.....### ........###*2 .......#### ...#######. ...######.. ...#######. .......#### ........###*2 ###.....### ####...#### .#########. ..#######..',
        4: '......####. .....#####. ....######. ...###.###.*2 ..###..###.*2 .###...###.*2 ###....###.*2 ###########*3 .......###.*3',
        5: '###########*3 ###........*3 #########.. ##########. .......#### ........###*4 ###.....### ####...#### .#########. ..#######..',
        6: '..#######.. .#########. ####...#### ###.....### ###........*2 ###.#####.. ##########. ####...#### ###.....###*5 ####...#### .#########. ..#######..',
        7: '###########*3 ........###*2 .......#### .......###.*2 ......####. ......###..*2 .....####.. .....###...*5',
        8: '..#######.. .#########. ####...#### ###.....###*3 ####...#### .#########. ..#######.. .#########. ####...#### ###.....###*3 ####...#### .#########. ..#######..',
        9: '..#######.. .#########. ####...#### ###.....###*5 ####...#### .########## ..#####.### ........###*2 ###.....### ####...#### .#########. ..#######..',
        '!': '####*11 ....*2 ####*4'
    };
    const rows = {};
    Object.keys(LETTERS).forEach(function (k) { rows[k] = LETTERS[k].split(' ').flatMap(function (r) { const p = r.split('*'); return new Array(Number(p[1] || 1)).fill(p[0]); }); });

    const wide = function (line) { return Array.from(line).reduce(function (w, s) { return w + GAP + (s === ' ' ? SPACE - GAP : rows[s][0].length); }, -GAP); };
    const size = function (lines) { return { w: Math.max.apply(null, lines.map(wide)) + 2 * EDGE, h: lines.length * HIGH + (lines.length - 1) * (BETWEEN + EDGE) + 2 * EDGE + DROP }; };

    /* the lines as a field of 0 and 1 */
    function field(lines) {
        const s = size(lines), f = Array.from({ length: s.h }, function () { return new Uint8Array(s.w); });
        lines.forEach(function (line, n) {
            let x = Math.floor((s.w - wide(line)) / 2);
            Array.from(line).forEach(function (c) {
                if (c === ' ') { x += SPACE; return; }
                rows[c].forEach(function (row, y) { for (let i = 0; i < row.length; i++) if (row[i] === '#') f[EDGE + n * (HIGH + BETWEEN + EDGE) + y][x + i] = 1; });
                x += rows[c][0].length + GAP;
            });
        });
        return f;
    }
    /* twice as many pixels, and the corners get rounder with them: so big numbers have pixels as small as the town */
    function finer(f) {
        const at = function (y, x) { return f[y] && f[y][x] || 0; }, out = [];
        f.forEach(function (row, y) {
            const a = new Uint8Array(row.length * 2), b = new Uint8Array(row.length * 2);
            row.forEach(function (v, x) {
                const up = at(y - 1, x), down = at(y + 1, x), left = at(y, x - 1), right = at(y, x + 1), same = up === down || left === right;
                a[2 * x] = !same && left === up ? left : v; a[2 * x + 1] = !same && up === right ? right : v;
                b[2 * x] = !same && left === down ? left : v; b[2 * x + 1] = !same && down === right ? right : v;
            });
            out.push(a, b);
        });
        return out;
    }

    /* how the text is cut into lines, and how many real pixels one of its pixels gets */
    function plan(text, o, dpr) {
        const words = text.toUpperCase(), ways = [[words]];
        if (!o.one && words.includes(' ')) { const p = words.split(' '); ways.push([p.slice(0, -1).join(' '), p[p.length - 1]], [p[0], p.slice(1, -1).join(' '), p[p.length - 1]]); }
        const all = ways.map(function (lines) { const s = size(lines); return { lines: lines, px: Math.max(1, Math.floor(Math.min(o.w / s.w, o.h / s.h, o.one ? 99 : MOST) * dpr)) }; });
        return all.find(function (a) { return a.px * HIGH >= GOOD * dpr; }) || all.reduce(function (a, b) { return b.px > a.px ? b : a; });
    }

    function write(element, text, o) {
        const dpr = window.devicePixelRatio || 1, p = plan(text, o, dpr), canvas = document.createElement('canvas'), k = canvas.getContext('2d'), high = p.px * HIGH / dpr;
        let f = field(p.lines), px = p.px, n = 1;
        while (px % 2 === 0 && px / 2 >= Math.floor(o.town * dpr) && n < 4) { f = finer(f); px /= 2; n *= 2; }
        canvas.width = f[0].length * px;
        canvas.height = f.length * px;
        canvas.style.width = canvas.width / dpr + 'px';
        canvas.style.height = canvas.height / dpr + 'px';
        const thin = n > 1 ? 0.6 : 1, edge = Math.round(EDGE * n * thin), drop = Math.round(DROP * n * thin), step = (HIGH + BETWEEN + EDGE) * n, on = function (y, x) { return f[y] && f[y][x]; };
        /* first everything dark, then the gold on it */
        k.fillStyle = EDGING;
        f.forEach(function (row, y) { row.forEach(function (v, x) { if (v) k.fillRect((x - edge) * px, (y - edge + (edge >> 1)) * px, (2 * edge + 1) * px, (edge + 1 + drop) * px); if (v) k.fillRect((x - (edge >> 1)) * px, (y - edge) * px, (2 * (edge >> 1) + 1) * px, (2 * edge + 1 + drop) * px); }); });
        f.forEach(function (row, y) {
            const low = (y - EDGE * n) % step >= 8 * n;
            row.forEach(function (v, x) {
                if (!v) return;
                k.fillStyle = !on(y - 1, x) ? GOLD[0] : !on(y + 1, x) ? GOLD[3] : GOLD[low ? 2 : 1];
                k.fillRect(x * px, y * px, px, px);
            });
        });
        element.replaceChildren(Object.assign(document.createElement('span'), { className: 'Said', textContent: text }), canvas);
        element.dataset.high = Math.round(high);
    }

    return { rows: rows, plan: plan, write: write };
});
