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

    const HIGH = 17, GAP = 2, SPACE = 8, EDGE = 1, DROP = 1, BETWEEN = 3;      /* pixels: a letter, between two, a space, the edge, its shadow, between lines */
    const GOOD = 40, MOST = 4;           /* CSS pixels: a letter that is so high is easy to read; a pixel of the wish is never bigger */
    const EDGING = '#4c2a18', GOLD = ['#fff0b4', '#ffce61', '#eda83c', '#bf7a24'];      /* upper edge, upper half, lower half, lower edge */

    /* rows from top to bottom; *7: seven times. E, N and R are those of the houses, see tools/world-houses.js */
    const LETTERS = {
        A: '...#####... ..#######.. .#########. ####...#### ###.....###*5 ###########*3 ###.....###*5',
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
        3: '..#######.. .#########. ####...#### ........###*3 .......#### ...#######. ...######.. ...#######. .......#### ........###*3 ####...#### .#########. ..#######..',
        4: '.......####.. ......#####.. .....######.. ....###.###..*2 ...###..###.. ..###...###..*2 .###....###.. ###.....###..*2 #############*3 ........###..*3',
        5: '###########*3 ###........*4 #########.. ##########. .......#### ........###*3 ###.....### ####...#### .#########. ..#######..',
        6: '..#######.. .#########. ####....### ###........*4 ###.#####.. ##########. ####...#### ###.....###*4 ####...#### .#########. ..#######..',
        7: '###########*3 ........###*2 .......#### .......###.*2 ......####. ......###..*2 .....####.. .....###...*5',
        8: '..#######.. .#########. ####...#### ###.....###*3 ####...#### .#########. ..#######.. .#########. ####...#### ###.....###*3 ####...#### .#########. ..#######..',
        9: '..#######.. .#########. ####...#### ###.....###*4 ####...#### .########## ..#####.### ........###*4 ###....#### .#########. ..#######..',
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

    /* what is written: 0 the town, 1 the edge and its shadow, 2 gold. n: pixels for one of a letter (1, 2, 4). No shadow inside an 8 */
    function cells(lines, n) {
        let f = field(lines);
        for (let i = n; i > 1; i /= 2) f = finer(f);
        const e = EDGE * n, w = f[0].length, none = function () { return f.map(function () { return new Uint8Array(w); }); }, out = none(), free = none(), todo = [[0, 0]];
        while (todo.length) { const [y, x] = todo.pop(); if (!f[y] || f[y][x] !== 0 || free[y][x]) continue; free[y][x] = 1; todo.push([y + 1, x], [y - 1, x], [y, x + 1], [y, x - 1]); }
        f.forEach(function (row, y) { row.forEach(function (v, x) {
            if (!v || f[y - 1][x] && f[y + 1][x] && row[x - 1] && row[x + 1]) return;
            for (let a = -e; a <= e; a++) for (let b = -e; b <= e; b++) if (Math.hypot(a, b) <= e + 0.4) out[y + a][x + b] = 1;
        }); });
        for (let x = 0; x < w; x++) for (let y = 0, more = 0; y < f.length; y++) {
            if (out[y][x] || f[y][x]) more = DROP * n; else if (more) { more--; out[y][x] = free[y][x]; }
            if (f[y][x]) out[y][x] = 2;
        }
        return out;
    }

    /* how the text is cut into lines, and how many real pixels one of them gets */
    function plan(text, o, dpr) {
        const words = text.toUpperCase(), ways = [[words]];
        if (!o.one && words.includes(' ')) { const p = words.split(' '); ways.push([p.slice(0, -1).join(' '), p[p.length - 1]], [p[0], p.slice(1, -1).join(' '), p[p.length - 1]]); }
        const all = ways.map(function (lines) { const s = size(lines); return { lines: lines, px: Math.max(1, Math.floor(Math.min(o.w / s.w, o.h / s.h, o.one ? 99 : MOST) * dpr)) }; });
        return all.find(function (a) { return a.px * HIGH >= GOOD * dpr; }) || all.reduce(function (a, b) { return b.px > a.px ? b : a; });
    }

    function write(element, text, o) {
        const dpr = window.devicePixelRatio || 1, p = plan(text, o, dpr), canvas = document.createElement('canvas'), k = canvas.getContext('2d');
        /* as fine as the town */
        const n = [4, 2, 1].find(function (n) { return n === 1 || Math.floor(p.px / n) >= Math.floor(o.town * dpr); }), px = Math.floor(p.px / n), f = cells(p.lines, n), high = px * n * HIGH / dpr;
        canvas.width = f[0].length * px;
        canvas.height = f.length * px;
        canvas.style.width = canvas.width / dpr + 'px';
        canvas.style.height = canvas.height / dpr + 'px';
        const step = (HIGH + BETWEEN + EDGE) * n, on = function (y, x) { return f[y] && f[y][x] === 2; };
        f.forEach(function (row, y) {
            const low = (y - EDGE * n) % step >= 8 * n;
            row.forEach(function (v, x) {
                if (!v) return;
                k.fillStyle = v === 1 ? EDGING : !on(y - 1, x) ? GOLD[0] : !on(y + 1, x) ? GOLD[3] : GOLD[low ? 2 : 1];
                k.fillRect(x * px, y * px, px, px);
            });
        });
        element.replaceChildren(Object.assign(document.createElement('span'), { className: 'Said', textContent: text }), canvas);
        element.dataset.high = Math.round(high);
    }

    return { rows: rows, plan: plan, cells: cells, write: write };
});
