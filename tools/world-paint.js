/* ============================================================
   Whale World — the paint box: small tools to draw pixel art with code.

   tools/world-art.js draws the whole town with these. Every picture
   is made here from nothing but shapes and the colours below, so it
   is our own art, and one change of a colour or a shape can be made
   and seen everywhere.

       const p = new Pic(40, 30).rect(2, 4, 36, 24, WOOD[3]).outline(INK);

   A colour is a number like 0xrrggbb. CLEAR is nothing at all, and
   faded(colour, 90) is a see-through one (0 clear ... 255 solid).

   Works in Node only; never published.
   ============================================================ */

'use strict';

const zlib = require('zlib');

/* ---------- colours ----------
   Each ramp runs from dark to light. The dark ends lean towards purple
   and the light ends towards yellow: that is what makes it look warm. */
const INK = 0x211823;                    /* the outline of everything */
const RAMPS = {
    brick: [0x45202c, 0x5f2c32, 0x7d3b37, 0x99503f, 0xb3674b, 0xc9825c, 0xdf9f74],
    dark: [0x2b161e, 0x3f2026, 0x572b2d, 0x703a34, 0x8b4e3f, 0xa8664c],      /* the mahogany front of the lounge */
    wood: [0x33201f, 0x4c302a, 0x674433, 0x845b3f, 0xa1754d, 0xbd925f, 0xd6b078, 0xebcf9b],
    cream: [0x7d6358, 0xa1846e, 0xc3a88a, 0xdcc6a2, 0xeedebc, 0xfaf1d8],
    wine: [0x3c1326, 0x5a1c30, 0x7a2a39, 0x9b3c43, 0xbb544e, 0xd87a66],
    slate: [0x20233a, 0x2e344f, 0x3f4866, 0x545f7e, 0x6d7b95, 0x8b9aab, 0xb0bec2],
    brass: [0x5e3518, 0x8c561a, 0xbf8124, 0xe8ad3b, 0xffce61, 0xffeaa6],
    leaf: [0x17302f, 0x22463a, 0x346041, 0x4d7e46, 0x709e4d, 0x9bbe5d, 0xc7da80],
    pine: [0x14292f, 0x1d3d3d, 0x2a5449, 0x3d6d53, 0x57885d, 0x7aa56c],
    stone: [0x3c3542, 0x564d59, 0x736a71, 0x918888, 0xaea59e, 0xcac2b4, 0xe3dccb],
    cobble: [0x8f7a6f, 0xa58f80, 0xb09a88, 0xb9a390, 0xc1ac98, 0xc9b5a0, 0xd4c2ac],      /* close to each other: the street is calm */
    slab: [0x857670, 0x9f9084, 0xb8aa99, 0xccbfaa, 0xdbd0ba, 0xe9e0cc],
    sea: [0x143548, 0x1b495e, 0x256274, 0x35808b, 0x51a0a0, 0x7ec0b4, 0xb7decb, 0xe9f6e8],
    glass: [0x26384f, 0x37546d, 0x51788d, 0x7aa3ab, 0xa9cbc4, 0xd8ebdb],
    glow: [0x7c3420, 0xb75c25, 0xe98d33, 0xffbb52, 0xffdc86, 0xfff5cf],
    iron: [0x171925, 0x252835, 0x383e4b, 0x515a66, 0x717d86, 0x9aa5a8],
    coral: [0x7c2434, 0xad3a3a, 0xdb5a43, 0xf48a6c, 0xffbc9a],
    rose: [0x87314f, 0xb5506c, 0xdd7d8f, 0xf4adb0, 0xfdd7cd],
    teal: [0x17343c, 0x204c51, 0x2f6a69, 0x468a80, 0x6aab97, 0x9ccbae],
    rope: [0x5c4327, 0x80613a, 0xa68550, 0xc8a96d, 0xe5cd94],
    snow: [0x7486b5, 0x9aaed4, 0xbfcfe9, 0xdce7f6, 0xf0f6fd, 0xffffff]
};

const step = new Map();                  /* colour -> [its ramp, its place in it] */
Object.keys(RAMPS).forEach(function (name) { RAMPS[name].forEach(function (c, i) { if (!step.has(c)) step.set(c, [RAMPS[name], i]); }); });

function known(c) { return step.has(c); }

/* the same colour, n steps lighter (or darker, below 0) */
function shift(c, n) {
    const at = step.get(c);
    if (!at) throw new Error('0x' + c.toString(16) + ' is not in a ramp');
    return at[0][Math.max(0, Math.min(at[0].length - 1, at[1] + n))];
}

function bright(c) { return (c >> 16 & 255) * 0.299 + (c >> 8 & 255) * 0.587 + (c & 255) * 0.114; }

/* The top byte says how much of the ground shows through: 0 is solid, 255 is clear. */
const CLEAR = 0xff000000;
function isClear(c) { return c >= CLEAR; }
function faded(c, alpha) { return ((255 - alpha) * 0x1000000) + (c & 0xffffff); }

/* the same list of random numbers for the same seed */
function chance(seed) {
    let a = seed * 0x9e3779b1 | 0;
    return function () {
        a = a + 0x6d2b79f5 | 0;
        let t = Math.imul(a ^ a >>> 15, 1 | a);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

/* ---------- a picture ---------- */

class Pic {
    constructor(w, h, fill) {
        this.w = w; this.h = h;
        this.px = new Uint32Array(w * h).fill(fill === undefined ? CLEAR : fill);
    }

    get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? CLEAR : this.px[y * this.w + x]; }
    set(x, y, c) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c; return this; }
    has(x, y) { return !isClear(this.get(x, y)); }

    rect(x, y, w, h, c) {
        for (let j = Math.max(0, y); j < Math.min(this.h, y + h); j++) for (let i = Math.max(0, x); i < Math.min(this.w, x + w); i++) this.px[j * this.w + i] = c;
        return this;
    }

    /* a filled box with a border of one pixel */
    box(x, y, w, h, fill, edge) { return this.rect(x, y, w, h, edge).rect(x + 1, y + 1, w - 2, h - 2, fill); }

    line(x0, y0, x1, y1, c) {
        const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
        let err = dx + dy;
        for (;;) {
            this.set(x0, y0, c);
            if (x0 === x1 && y0 === y1) return this;
            const e = 2 * err;
            if (e >= dy) { err += dy; x0 += sx; }
            if (e <= dx) { err += dx; y0 += sy; }
        }
    }

    /* an ellipse that fills the box x, y, w, h */
    oval(x, y, w, h, c) {
        const cx = x + w / 2, cy = y + h / 2;
        for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
            const a = (i + 0.5 - cx) / (w / 2), b = (j + 0.5 - cy) / (h / 2);
            if (a * a + b * b <= 1) this.set(i, j, c);
        }
        return this;
    }

    /* a shape without dents: [[x, y], ...], the points are part of it */
    poly(points, c) {
        const ys = points.map(function (p) { return p[1]; });
        for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
            let from = Infinity, to = -Infinity;
            points.forEach(function (a, i) {
                const b = points[(i + 1) % points.length];
                if (y < Math.min(a[1], b[1]) || y > Math.max(a[1], b[1])) return;
                const xs = a[1] === b[1] ? [a[0], b[0]] : [a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1])];
                from = Math.min(from, ...xs); to = Math.max(to, ...xs);
            });
            for (let x = Math.ceil(from - 0.5 - 1e-9); x <= Math.floor(to + 0.5 + 1e-9); x++) this.set(x, y, c);
        }
        return this;
    }

    /* rows of characters; `colours` says what each one is, a space or a dot is nothing */
    stamp(x, y, rows, colours) {
        rows.forEach(function (row, j) {
            for (let i = 0; i < row.length; i++) {
                const s = row[i];
                if (s === ' ' || s === '.') continue;
                if (!(s in colours)) throw new Error('unknown character "' + s + '" in a stamp');
                if (colours[s] !== null) this.set(x + i, y + j, colours[s]);
            }
        }, this);
        return this;
    }

    /* another picture on top of this one */
    paste(pic, x, y, flip) {
        for (let j = 0; j < pic.h; j++) for (let i = 0; i < pic.w; i++) {
            const c = pic.px[j * pic.w + (flip ? pic.w - 1 - i : i)];
            if (!isClear(c)) this.set(x + i, y + j, c);
        }
        return this;
    }

    /* fn(colour, x, y) gives the new colour of every spot that is not clear */
    each(fn, x, y, w, h) {
        x = Math.max(0, x || 0); y = Math.max(0, y || 0);
        const right = Math.min(this.w, w === undefined ? this.w : x + w), bottom = Math.min(this.h, h === undefined ? this.h : y + h);
        for (let j = y; j < bottom; j++) for (let i = x; i < right; i++) {
            const c = this.px[j * this.w + i];
            if (!isClear(c)) this.px[j * this.w + i] = fn(c, i, j);
        }
        return this;
    }

    /* a part of the picture, n steps lighter or darker; colours outside the ramps stay as they are */
    tone(x, y, w, h, n) { return this.each(function (c) { return step.has(c) ? shift(c, n) : c; }, x, y, w, h); }

    copy() { const p = new Pic(this.w, this.h); p.px.set(this.px); return p; }

    /* a dark line round the outside */
    outline(c) {
        const from = this.copy();
        for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
            if (!from.has(x, y) && (from.has(x - 1, y) || from.has(x + 1, y) || from.has(x, y - 1) || from.has(x, y + 1))) this.set(x, y, c === undefined ? INK : c);
        }
        return this;
    }
}

/* ---------- lines in their own colour ----------
   Nothing has a black line round it. The drawings use INK for "a line goes here"; ownLines() turns
   every such spot into a darker shade of what the line belongs to: brown on wood, dark green on
   leaves, dark blue on blue. The light comes from the top left, so there a line is one shade lighter.
   LINES: which shade of a ramp its lines have. Iron is the only one that stays that dark.
   family(): the same for colours that are not in the paint box: [its colours], its line, and its line in the light. */
const LINES = { brick: 0, dark: 2, wood: 1, cream: 0, wine: 1, slate: 1, brass: 0, leaf: 1, pine: 1, stone: 1, cobble: 0, slab: 0, sea: 1, glass: 0, glow: 0, iron: 1, coral: 0, rose: 0, teal: 1, rope: 0 };

const families = new Map();              /* colour -> { name, dark, lit } */
function family(name, colours, dark, lit) { const f = { name: name, dark: dark, lit: lit === undefined ? dark : lit }; colours.forEach(function (c) { if (!families.has(c)) families.set(c, f); }); }
Object.keys(LINES).forEach(function (n) { family(n, RAMPS[n], RAMPS[n][LINES[n]], RAMPS[n][LINES[n] + (n === 'iron' ? 0 : 1)]); });

const DEEP = 0x272c45;                   /* the darkest slate, but still blue */
step.set(DEEP, [RAMPS.slate, 0]);

/* so dark that it looks black, whatever colour it is */
function nearBlack(c) { return Math.max(c >> 16 & 255, c >> 8 & 255, c & 255) < 60; }

function ownLines(pic) {
    const out = pic.copy(), all = {}, found = [], FAR = 4, w = pic.w;
    families.forEach(function (f) { all[f.name] = f; });
    const near = function (fn) { for (let b = -FAR; b <= FAR; b++) for (let a = -FAR; a <= FAR; a++) if (a || b) fn(a, b, a * a + b * b); };
    /* what a line belongs to: the colour that is most and closest around it */
    for (let y = 0; y < pic.h; y++) for (let x = 0; x < w; x++) {
        if (pic.get(x, y) !== INK) continue;
        const sum = {};
        near(function (a, b, far) {
            const n = pic.has(x + a, y + b) && families.get(pic.get(x + a, y + b));
            if (n) sum[n.name] = (sum[n.name] || 0) + 1 / (far * far);
        });
        found.push([x, y, Object.keys(sum).sort(function (a, b) { return sum[b] - sum[a]; })[0]]);
    }
    /* a line does not change colour for a single spot, and inside a broad one it is what its edge is */
    const own = new Map(found.map(function (f) { return [f[1] * w + f[0], f[2]]; }));
    for (let turn = 0; turn < 3; turn++) {
        const last = new Map(own);
        found.forEach(function (f) {
            const sum = {}, mine = last.get(f[1] * w + f[0]);
            for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const n = f[0] + a >= 0 && f[0] + a < w && last.get((f[1] + b) * w + f[0] + a); if (n) sum[n] = (sum[n] || 0) + 1; }
            const most = Object.keys(sum).sort(function (a, b) { return sum[b] - sum[a]; })[0];
            if (most && (!mine || sum[most] > 2 * sum[mine])) own.set(f[1] * w + f[0], most);
        });
    }
    found.forEach(function (f) {
        const its = all[own.get(f[1] * w + f[0]) || 'iron'], x = f[0], y = f[1];
        let lean = 0;                                               /* more of the picture to the right and below: a line on the outside, at the left or at the top */
        for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (pic.has(x + a, y + b)) lean += Math.sign(a) + Math.sign(b);
        out.set(x, y, lean > 4 ? its.lit : its.dark);
    });
    /* the darkest shade of a ramp is nearly black as well */
    return out.each(function (c) { const at = c < 0x1000000 && LINES[(families.get(c) || {}).name] !== undefined && nearBlack(c) && families.get(c); return !at ? c : at.name === 'slate' ? DEEP : at.dark; });
}

/* ---------- leaves ---------- */

/* a number from 0 to 1 that belongs to a spot */
function speck(x, y, seed) {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041) | 0;
    h = Math.imul(h ^ h >>> 13, 1274126177);
    return ((h ^ h >>> 16) >>> 0) / 4294967296;
}

/* smooth noise from 0 to 1: patches of about `size` pixels. With `every` it repeats after that many pixels. */
function cloud(x, y, size, seed, every) {
    const n = every ? every / size : 0, a = Math.floor(x / size), b = Math.floor(y / size), u = x / size - a, v = y / size - b;
    const at = function (i, j) { return n ? speck((i % n + n) % n, (j % n + n) % n, seed) : speck(i, j, seed); };
    const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
    return (at(a, b) * (1 - su) + at(a + 1, b) * su) * (1 - sv) + (at(a, b + 1) * (1 - su) + at(a + 1, b + 1) * su) * sv;
}

/* Bushes, tree tops and ivy: blobs [[x, y, half width, half height], ...] made of small
   leaves, lit from the top left. The later blobs are in front. In `o.snow`, a second
   picture, comes the snow that lies on them. */
function foliage(p, blobs, seed, R, o) {
    o = o || {};
    const S = RAMPS.snow;
    const rough = o.rough === undefined ? 0.34 : o.rough, base = o.base === undefined ? 2.7 : o.base;
    blobs.forEach(function (b, n) {
        const cx = b[0], cy = b[1], rx = b[2], ry = b[3] || b[2] * 0.85;
        for (let r = Math.floor((cy - ry) / 4) - 1; r <= (cy + ry) / 4 + 1; r++) for (let c = Math.floor((cx - rx) / 6) - 1; c <= (cx + rx) / 6 + 1; c++) {
            const x = c * 6 + (r & 1 ? 3 : 0), y = r * 4, v = speck(c, r, seed + n * 17), w = speck(c, r, seed + n * 17 + 5);
            const dx = (x + 3 - cx) / rx, dy = (y + 2 - cy) / ry;
            if (Math.hypot(dx, dy) > 0.94 + (v - 0.5) * rough) continue;
            const light = base - dy * 1.5 - dx * 0.8 + (w - 0.5) * 1.5;
            const white = o.snow && light > 3.4;
            ['.xxxx..', 'xxxxxx.', 'xxxxxxx', '.xxxxx.', '..xx...'].forEach(function (row, j) {
                for (let i = 0; i < 7; i++) if (row[i] === 'x') {
                    if (o.snow) o.snow.set(x + i, y + j, white ? S[j === 0 ? 5 : j < 3 ? 4 : 3] : CLEAR);
                    const t = light + (j === 0 ? 0.9 : j === 1 && i < 3 ? 0.7 : j >= 3 ? -0.9 : i > 4 ? -0.5 : 0);
                    p.set(x + i, y + j, R[Math.max(o.dark || 1, Math.min(o.light || 5, Math.round(t)))]);
                }
            });
        }
    });
    return p;
}

/* small flowers here and there, only on leaves */
function blossoms(p, x, y, w, h, count, R, seed) {
    const r = chance(seed);
    for (let i = 0, tries = 0; i < count && tries < 500; tries++) {
        const a = x + Math.floor(r() * w), b = y + Math.floor(r() * h);
        if (!p.has(a, b) || !p.has(a + 2, b + 2) || !p.has(a - 1, b)) continue;
        p.stamp(a, b, ['.a.', 'aca', '.b.'], { a: R[3], b: R[2], c: RAMPS.brass[4] });
        i++;
    }
    return p;
}

/* ---------- snow ----------
   A layer of snow for on top of a picture: on every edge that points up and is
   at least `run` pixels long. `deep` is how high it lies; a few drops hang over the edge.
   `cap`: only on top, at least so many pixels wide, and none on what is steep, or it is a white line round a net. `heaps`: in heaps of about so many pixels, most of them at the top, and none on what is steep, or it is a white line round a tree. */
function snowOn(pic, o) {
    const deep = o.deep || 3, run = o.run || 4, r = chance(o.seed || 1), out = new Pic(pic.w, pic.h), S = RAMPS.snow;
    const used = new Uint8Array(pic.w * pic.h), highest = Math.floor(Math.max(0, pic.px.findIndex(function (c) { return !isClear(c); })) / pic.w);
    for (let x = 0; x < pic.w; x++) for (let y = 0; y < pic.h; y++) {
        if (used[y * pic.w + x] || !pic.has(x, y) || pic.has(x, y - 1)) continue;
        /* follow the edge to the right, up and down at most two pixels at a time */
        const tops = [];
        for (let i = x, j = y; i < pic.w; i++) {
            let found = -1;
            for (const d of [0, -1, 1, -2, 2]) if (pic.has(i, j + d) && !pic.has(i, j + d - 1) && !used[(j + d) * pic.w + i]) { found = j + d; break; }
            if (found < 0) break;
            used[found * pic.w + i] = 1;
            tops.push(found);
            j = found;
        }
        if (tops.length < run) continue;
        /* with heaps: how far every spot is from the end of its own heap, -1: no snow there */
        const steepAt = function (k) { return Math.abs((tops[k + 1] === undefined ? tops[k] : tops[k + 1]) - (tops[k - 1] === undefined ? tops[k] : tops[k - 1])); };
        const at = function (k) { return tops[Math.max(0, Math.min(tops.length - 1, k))]; };
        const inHeap = tops.map(function (t, k) { return o.cap ? Math.abs(at(k + 4) - at(k - 4)) <= 5 : !o.heaps || Math.abs(at(k + 4) - at(k - 4)) <= 3 && cloud(x + k, 0, o.heaps, 11) >= 0.12 + 1.5 * (t - highest) / pic.h; }), least = o.heaps || o.cap || run;
        const ends = tops.map(function (t, k) { let a = k, b = k; if (!inHeap[k]) return -1; while (inHeap[a - 1]) a--; while (inHeap[b + 1]) b++; return b - a + 1 < least ? -1 : Math.min(k - a, b - k); });
        let drip = 0, swell = r() * 6;
        tops.forEach(function (top, k) {
            const near = ends[k], steep = steepAt(k);
            if (near < 0) return;
            const round = function () { let sum = 0; for (let i = -4; i <= 4; i++) sum += at(k + i); return Math.max(1, Math.min(deep + 2, Math.round(top - sum / 9 + Math.min(deep, 1.7 * Math.sqrt(near + 0.4))))); };       /* a heap is round, whatever leaves are under it */
            const high = o.heaps ? round() : Math.max(1, Math.min(deep, 1 + near) - (steep > 2 ? 2 : steep > 1 ? 1 : 0) + (near > 3 && Math.sin((k + swell) / 5) > 0.75 ? 1 : 0));
            if (r() < 0.3) drip = Math.floor(r() * 3);
            const down = Math.min(near, drip);
            for (let j = top - high; j <= top + down; j++) {
                if (j < 0) continue;
                out.set(x + k, j, j === top - high ? S[5] : j >= top + down - 0 ? S[2] : j >= top ? S[3] : S[4]);
            }
        });
    }
    return out;
}

/* Snow on what we look down on. `top`: a picture of the spots that point up. The snow lies `deep` high, so
   its back edge is that much higher on the picture, and in front we see how thick it is. Bits of it hang
   over the edge, at most `hang` rows. `open`: it goes on at both sides; `every`: it repeats after so many pixels. */
function blanket(top, o) {
    const S = RAMPS.snow, deep = o.deep || 3, hang = o.hang === undefined ? 2 : o.hang, seed = o.seed || 1, out = new Pic(top.w, top.h);
    /* how many spots it goes on to one side, as far as that matters for a round corner */
    const reach = function (x, y, d) { let n = 0; while (n < deep + 2) { const a = x + d * (n + 1); if (!top.has(a, y) && !(o.open && (a < 0 || a >= top.w))) break; n++; } return n; };
    for (let x = 0; x < top.w; x++) for (let y = 0; y < top.h; y++) {
        if (!top.has(x, y) || top.has(x, y - 1)) continue;
        let low = y;
        while (top.has(x, low + 1)) low++;
        const high = Math.min(deep, 1 + reach(x, y, -1), 1 + reach(x, y, 1)), end = Math.min(reach(x, low, -1), reach(x, low, 1));
        const last = low + Math.min(end - 1, Math.max(-1, Math.min(hang, Math.round(cloud(x, seed * 40, 8, seed, o.every) * (hang + 3) - 1.5)))), front = Math.max(y - high, last - Math.min(deep, 1 + end));
        for (let j = y - high; j <= last; j++) {
            const soft = cloud(x, j * 2, 8, seed + 7, o.every);
            out.set(x, j, j > front ? S[j === last ? 1 : j === front + 1 ? 3 : 2] : j === y - high || soft > 0.68 ? S[5] : soft < 0.16 ? S[3] : S[4]);
        }
    }
    return out;
}

/* the same snow with a thin line where it ends in the air */
function rimmed(snow, pic, c) {
    const out = snow.copy();
    for (let y = 0; y < snow.h; y++) for (let x = 0; x < snow.w; x++) {
        if (snow.has(x, y) || pic.has(x, y)) continue;
        if (snow.has(x - 1, y) || snow.has(x + 1, y) || snow.has(x, y - 1) || snow.has(x, y + 1)) out.set(x, y, c);
    }
    return out;
}

/* ---------- many pictures in one file ---------- */

/* { name: Pic } -> { pic, where: { name: [x, y, w, h, dx, dy] } }. The clear border of a
   picture is left out; dx, dy say how much of it was on the left and on top. */
function pack(pics, width) {
    const parts = Object.keys(pics).map(function (name) {
        const p = pics[name];
        let x0 = p.w, x1 = -1, y0 = p.h, y1 = -1;
        for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.has(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        if (x1 < 0) throw new Error(name + ' is empty');
        if (x1 - x0 + 3 > width) throw new Error(name + ' is wider than the sheet');
        return { name: name, dx: x0, dy: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    }).sort(function (a, b) { return b.h - a.h || b.w - a.w || (a.name < b.name ? -1 : 1); });

    /* rows of falling height; low pictures also go in the space above others in a row */
    const holes = [], where = {};
    let bottom = 1;
    parts.forEach(function (p) {
        let hole = holes.find(function (h) { return p.w < h.w && p.h < h.h; });
        if (!hole) { hole = { x: 1, y: bottom, w: width - 1, h: p.h + 1 }; holes.push(hole); bottom += p.h + 1; }
        where[p.name] = [hole.x, hole.y, p.w, p.h, p.dx, p.dy];
        const right = { x: hole.x + p.w + 1, y: hole.y, w: hole.w - p.w - 1, h: hole.h }, below = { x: hole.x, y: hole.y + p.h + 1, w: p.w + 1, h: hole.h - p.h - 1 };
        holes.splice(holes.indexOf(hole), 1, below, right);
        holes.sort(function (a, b) { return a.w * a.h - b.w * b.h; });
    });
    const all = new Pic(width, bottom);
    Object.keys(pics).forEach(function (name) {
        const at = where[name], p = pics[name];
        for (let y = 0; y < at[3]; y++) for (let x = 0; x < at[2]; x++) all.set(at[0] + x, at[1] + y, p.get(at[4] + x, at[5] + y));
    });
    return { pic: all, where: where };
}

/* ---------- PNG files ---------- */

function chunk(name, data) {
    const out = Buffer.alloc(data.length + 12);
    out.writeUInt32BE(data.length, 0); out.write(name, 4, 'latin1'); data.copy(out, 8);
    out.writeUInt32BE(zlib.crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
}

/* A PNG with a list of at most 256 colours: a fraction of the size of a normal one. */
function toPng(p) {
    const count = new Map();
    p.px.forEach(function (c) { const k = isClear(c) ? CLEAR : c; count.set(k, (count.get(k) || 0) + 1); });
    if (count.size > 256) throw new Error(count.size + ' colours, a file has room for 256');
    /* the see-through ones first, then the common ones */
    const list = [...count.keys()].sort(function (a, b) { return (b >= 0x1000000) - (a >= 0x1000000) || count.get(b) - count.get(a) || a - b; });
    const place = new Map(list.map(function (c, i) { return [c, i]; }));
    const head = Buffer.alloc(13), rows = Buffer.alloc((p.w + 1) * p.h);
    head.writeUInt32BE(p.w, 0); head.writeUInt32BE(p.h, 4); head[8] = 8; head[9] = 3;
    p.px.forEach(function (c, i) { rows[Math.floor(i / p.w) * (p.w + 1) + 1 + i % p.w] = place.get(isClear(c) ? CLEAR : c); });
    const see = list.filter(function (c) { return c >= 0x1000000; });
    return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head),
        chunk('PLTE', Buffer.from(list.flatMap(function (c) { return [c >>> 16 & 255, c >>> 8 & 255, c & 255]; }))),
        ...(see.length ? [chunk('tRNS', Buffer.from(see.map(function (c) { return 255 - (c >>> 24); })))] : []),
        chunk('IDAT', zlib.deflateSync(rows, { level: 9, memLevel: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/* a PNG file -> Pic (8 bits deep: with a list of colours, or plain with or without see-through) */
function fromPng(file) { return framesOf(file)[0].pic; }

/* a moving PNG file -> [{ ms, pic }, ...]; every picture has to be as big as the first one */
function framesOf(file) {
    let w = 0, h = 0, kind = 0, colours = null, see = Buffer.alloc(0);
    const all = [{ ms: 0, parts: [] }];
    for (let at = 8; at < file.length; at += 12 + file.readUInt32BE(at)) {
        const data = file.subarray(at + 8, at + 8 + file.readUInt32BE(at)), name = file.toString('latin1', at + 4, at + 8);
        if (name === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); kind = data[9]; if (data[8] !== 8 || data[12]) throw new Error('unusual PNG'); }
        if (name === 'PLTE') colours = data;
        if (name === 'tRNS') see = data;
        if (name === 'fcTL') {
            if (data.readUInt32BE(4) !== w || data.readUInt32BE(8) !== h) throw new Error('unusual moving PNG');
            if (all[all.length - 1].parts.length) all.push({ ms: 0, parts: [] });
            all[all.length - 1].ms = Math.round(data.readUInt16BE(20) * 1000 / (data.readUInt16BE(22) || 100));
        }
        if (name === 'IDAT') all[all.length - 1].parts.push(data);
        if (name === 'fdAT') all[all.length - 1].parts.push(data.subarray(4));
    }
    return all.map(function (f) { return { ms: f.ms, pic: unpacked(f.parts, w, h, kind, colours, see) }; });
}

function unpacked(parts, w, h, kind, colours, see) {
    const raw = zlib.inflateSync(Buffer.concat(parts)), n = { 2: 3, 3: 1, 6: 4 }[kind], line = w * n, out = Buffer.alloc(line * h), p = new Pic(w, h);
    if (!n) throw new Error('unusual PNG kind ' + kind);
    for (let y = 0; y < h; y++) {
        const how = raw[y * (line + 1)];
        for (let i = 0; i < line; i++) {
            const a = i < n ? 0 : out[y * line + i - n], b = y ? out[(y - 1) * line + i] : 0, c = y && i >= n ? out[(y - 1) * line + i - n] : 0;
            const q = a + b - c, qa = Math.abs(q - a), qb = Math.abs(q - b), qc = Math.abs(q - c);
            out[y * line + i] = raw[y * (line + 1) + 1 + i] + [0, a, b, (a + b) >> 1, qa <= qb && qa <= qc ? a : qb <= qc ? b : c][how];
        }
        for (let x = 0; x < w; x++) {
            const at = y * line + x * n, v = out[at];
            p.px[y * w + x] = kind === 3 ? faded(colours.readUIntBE(v * 3, 3), v < see.length ? see[v] : 255) : faded(out.readUIntBE(at, 3), kind === 6 ? out[at + 3] : 255);
        }
    }
    return p;
}

module.exports = { Pic: Pic, INK: INK, RAMPS: RAMPS, CLEAR: CLEAR, isClear: isClear, faded: faded, known: known, shift: shift, bright: bright, chance: chance, speck: speck, cloud: cloud, foliage: foliage, blossoms: blossoms, snowOn: snowOn, blanket: blanket, rimmed: rimmed, ownLines: ownLines, family: family, nearBlack: nearBlack, pack: pack, toPng: toPng, fromPng: fromPng, framesOf: framesOf };
