/* ============================================================
   Whale World — whales for the game: a number in, a whale that can
   be drawn out.

       const whale = await WhaleArt.load(1145);     your own whale
       const guest = WhaleArt.guest();              there at once, until yours is ready
       const canvas = await WhaleArt.picture(1145); its official picture, 100 x 100, to choose from

       WhaleArt.keep(1145)                          you walk with this one: next time it is there at once
       WhaleArt.last()                              the number of the whale that was kept, or null
       WhaleArt.forget()                            nothing is kept any more
       await WhaleArt.fromRoom(picture, traits);    the whale of another player, see others.js

       view = whale.turn('up', view);               which side it shows when it walks up
       whale.draw(ctx, view, 'walk', ms, x, y, 1);  with its feet on x, y
       whale.high                                   from there to the top of its head or hat, in art pixels

   In the dark:
       whale.glow(ctx, view, 'walk', ms, x, y, 1);  a soft glow around and behind the body
       whale.needs                                  how much of it: 1 for a black whale, next to 0 for a white one
       whale.shine(ctx, view, 'walk', ms, x, y, 1); only what gives light: fire, halo, lasers ...
       whale.lights(view, 'walk', ms, x, y);        the light of that on what is around it

       WhaleArt.calm(true);                         less motion (false: all of it; nothing: as the device asks)

   This is the only file that knows where whales come from. Today that
   is the official picture on IPFS, which whale-walk.js brings to life.
   whale-whole.js adds what moves by itself: smoke, fire and lasers, the
   light that runs over gold, ice and jewels, propellers, ears and so on.
   Hand-drawn sheets can take over later: load() then builds the same
   kind of whale from them, and the game stays as it is. A whale that
   also has frames for up and down shows them without any other change.

   Works in the browser (window.WhaleArt); all but draw() also in Node,
   for tools/test-world-art.js.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./whale-walk.js'), require('./whale-effects.js'), require('./whale-whole.js'));
    else root.WhaleArt = factory(root.WhaleWalk, root.WhaleEffects, root.WhaleWhole);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Walk, Effects, Whole) {
    'use strict';

    const N = 100;                       /* a picture is N x N art pixels */
    const LAST = 9999;                   /* whales run from 0 to 9999 */

    /* tokenURI() on the Pixel Whales contract is ipfs://<this>/<number> */
    const COLLECTION = 'QmYsgzpjiefYzYBY27mvb7y7RS8hpAKbGgN6HSYPvcZR1Q';
    const SERVERS = [
        'https://ipfs.filebase.io/ipfs/',
        'https://ipfs2.seadn.io/ipfs/',
        'https://gateway.pinata.cloud/ipfs/'
    ];
    const PATIENCE = 1500;               /* a server that takes longer gets help from the next one */
    const GIVE_UP = 25000;

    /* ---------- the official picture ---------- */

    /* Asks the servers one after the other and gives back the first good answer,
       as read by read(). They all have the same files. */
    function ask(path, read, first) {
        const stop = new AbortController(), servers = SERVERS.slice().sort(function (a, b) { return (b === first) - (a === first); });
        return new Promise(function (done, fail) {
            let busy = 0, wait = null;
            const limit = setTimeout(function () { fail(new Error('IPFS takes too long')); }, GIVE_UP);
            const next = function () {
                clearTimeout(wait);
                const server = servers.shift();
                if (!server) {
                    if (!busy) { clearTimeout(limit); fail(new Error('no IPFS server has it')); }
                    return;
                }
                busy++;
                wait = setTimeout(next, PATIENCE);
                fetch(server + path, { signal: stop.signal }).then(function (res) {
                    if (!res.ok) throw new Error('HTTP ' + res.status);
                    return read(res);
                }).then(function (answer) {
                    clearTimeout(limit);
                    clearTimeout(wait);
                    done(answer);
                }).catch(function () { busy--; if (!stop.signal.aborted) next(); });
            };
            next();
        }).finally(function () { stop.abort(); });
    }

    /* A PNG file as art pixels: 0xRRGGBB, N x N of them. The files are 1000 x 1000,
       so every art pixel is a block of 10 x 10. We read the file ourselves because
       some browsers (Brave, for one) slip small errors into pictures that a page
       reads back from a canvas, and one wrong shade leaves dirt around a whale. */
    async function decode(bytes, rest) {
        const at32 = function (at) { return (bytes[at] << 24 | bytes[at + 1] << 16 | bytes[at + 2] << 8 | bytes[at + 3]) >>> 0; };
        const parts = [];
        let size = 0, height = 0, step = 0;
        for (let at = 8; at + 12 <= bytes.length; at += 12 + at32(at)) {
            const name = String.fromCharCode(bytes[at + 4], bytes[at + 5], bytes[at + 6], bytes[at + 7]);
            if (name === 'IHDR') {
                size = at32(at + 8); height = at32(at + 12);
                const depth = bytes[at + 16], kind = bytes[at + 17], laced = bytes[at + 20];
                step = depth === 8 && !laced ? { 2: 3, 6: 4 }[kind] : 0;      /* bytes per pixel, without and with transparency */
            }
            if (name === 'IDAT') parts.push(bytes.subarray(at + 8, at + 8 + at32(at)));
        }
        if (!size || size !== height || size % N || !step) throw new Error('not a Pixel Whale picture');

        const unpacked = new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'));
        const raw = new Uint8Array(await new Response(unpacked).arrayBuffer());
        const line = size * step, block = size / N, middle = block >> 1, art = new Uint32Array(N * N);
        if (raw.length < (line + 1) * size) throw new Error('the picture is not complete');
        let above = new Uint8Array(line);
        for (let y = 0; y < size; y++) {
            /* each row says how it was stored: as the difference from its left, upper or both neighbours */
            const start = y * (line + 1), how = raw[start], row = raw.subarray(start + 1, start + 1 + line);
            for (let i = 0; i < line && how; i++) {
                const a = i < step ? 0 : row[i - step], b = above[i];
                if (how === 1) row[i] += a;
                else if (how === 2) row[i] += b;
                else if (how === 3) row[i] += (a + b) >> 1;
                else {
                    const c = i < step ? 0 : above[i - step], guess = a + b - c;
                    const da = Math.abs(guess - a), db = Math.abs(guess - b), dc = Math.abs(guess - c);
                    row[i] += da <= db && da <= dc ? a : db <= dc ? b : c;
                }
            }
            if (y % block === middle) {
                for (let x = 0; x < N; x++) {
                    const p = (x * block + middle) * step;
                    art[((y / block) | 0) * N + x] = row[p] << 16 | row[p + 1] << 8 | row[p + 2];
                }
            }
            above = row;
            if (rest && y % 100 === 99) await rest();
        }
        return art;
    }

    /* A whale of somebody else, as our room for them sends it: its official picture as text (base64) and its traits, without a number.
       It is made in small pieces of work, so that the town goes on smoothly while somebody comes in. */
    function breathe() { return new Promise(function (ok) { setTimeout(ok, 0); }); }
    async function fromRoom(text, traits) {
        const file = atob(text), art = await decode(Uint8Array.from(file, function (c) { return c.charCodeAt(0); }), breathe);
        return from(art, traits, Math.floor(Math.random() * (LAST + 1)));      /* the number only says when its smoke, ears and so on begin */
    }

    /* ---------- saved in this browser: the last whale, so it is there at once next time ---------- */

    const KEY = 'ssow-world:whale';
    const FIRST = 35;                    /* one character per art pixel, '#' for the first colour */

    function save(one) {
        const colours = [...new Set(one.art)], place = new Map();
        colours.forEach(function (c, i) { place.set(c, String.fromCharCode(FIRST + i)); });
        const spots = Array.from(one.art, function (c) { return place.get(c); }).join('');
        try { localStorage.setItem(KEY, JSON.stringify({ number: one.number, traits: one.traits, colours: colours, spots: spots })); }
        catch (e) { /* full or blocked: it is fetched again next time */ }
    }

    function forget() { try { localStorage.removeItem(KEY); } catch (e) { /* blocked: there was nothing */ } }

    function saved(number) {
        try {
            const one = JSON.parse(localStorage.getItem(KEY));
            if (one.number !== number || one.spots.length !== N * N) return null;
            const art = Uint32Array.from(one.spots, function (s) { return one.colours[s.charCodeAt(0) - FIRST]; });
            return { number: number, art: art, traits: one.traits };
        } catch (e) { return null; }     /* nothing there, damaged or blocked */
    }

    /* the number of the whale that was kept, or null */
    function last() {
        try {
            const number = JSON.parse(localStorage.getItem(KEY)).number;
            return isWhale(number) ? number : null;
        } catch (e) { return null; }
    }

    function isWhale(number) { return Number.isInteger(number) && number >= 0 && number <= LAST; }

    const fetched = new Map();           /* number -> promise of its picture and traits, for as long as the page is open */

    /* a whale's official picture and its traits, like { Hat: 'Halo', ... } */
    function official(number) {
        if (!fetched.has(number)) {
            const one = fetchOne(number);
            fetched.set(number, one);
            one.catch(function () { fetched.delete(number); });      /* so that trying again asks again */
        }
        return fetched.get(number);
    }

    function keep(number) { return official(number).then(save); }

    async function fetchOne(number) {
        if (!isWhale(number)) throw new Error('whale numbers run from 0 to ' + LAST);
        const mine = saved(number);
        if (mine) return mine;
        const about = await ask(COLLECTION + '/' + number, function (res) {
            return res.json().then(function (all) {
                const traits = {};
                all.attributes.forEach(function (one) { traits[one.trait_type] = one.value; });
                return { traits: traits, picture: /ipfs(?::\/\/|\/)(?:ipfs\/)?(.+)$/.exec(all.image)[1] };
            });
        });
        const art = await ask(about.picture, function (res) {
            return res.arrayBuffer().then(function (file) { return decode(new Uint8Array(file)); });
        });
        return { number: number, art: art, traits: about.traits };
    }

    function picture(number) {
        return official(number).then(function (one) {
            const small = document.createElement('canvas'), all = new ImageData(N, N), to = new Uint32Array(all.data.buffer);
            small.width = small.height = N;
            one.art.forEach(function (c, i) { to[i] = (255 << 24 | (c & 255) << 16 | c & 0xff00 | c >> 16) >>> 0; });
            small.getContext('2d').putImageData(all, 0, 0);
            return small;
        });
    }

    /* ---------- less motion ---------- */

    let wish = null, device = null;
    function calm(yes) { wish = yes === undefined ? null : !!yes; }
    function isCalm() {
        if (wish !== null) return wish;
        device = device || matchMedia('(prefers-reduced-motion: reduce)');
        return device.matches;
    }

    /* ---------- a whale the game can draw ----------
       `set` holds its finished frames: { w, h, feet, idle: { ms, right, left }, walk: { ... } };
       `layers` what moves on top of them (whale-whole.js): they give light, unless their `night` says 'seen' (they show in
       the dark, but light nothing) or 'dark' (they are as dark as the whale). A layer that is a `part` was taken off the
       body, like ears or a propeller: the glow around the body at night goes around it too;
       `ahead`: how many ms its own time is ahead. */

    const VIEWS = ['right', 'left', 'up', 'down'];
    const MOONLIGHT = 0xffd6c8;          /* the glow around the body: 0xBBGGRR, as the browser wants it */
    const AIR = 12, SOFT = 2;            /* how far the glow goes at most, and how soft it is: 3 times a blur of SOFT at half the size */
    const PIECE = 24;                    /* something long, like a laser, gives light in pieces of this size */

    /* the light of one picture of a layer: [{ x, y: its middle in the picture, r: how far it goes, strength, colour }] */
    function lightOf(p, w, h) {
        const pieces = [];
        for (let i = 0; i < w * h; i++) {
            const a = p[i * 4 + 3] / 255, k = Math.floor(i % w / PIECE);
            if (!a) continue;
            const one = pieces[k] = pieces[k] || { much: 0, x: 0, y: 0, vivid: 0, colour: [0, 0, 0], plain: [0, 0, 0] };
            const c = [p[i * 4], p[i * 4 + 1], p[i * 4 + 2]], most = Math.max(c[0], c[1], c[2]), least = Math.min(c[0], c[1], c[2]);
            /* vivid and bright spots decide the colour of the light: not the white heart of a laser, nor the dark edge of a fire */
            const vivid = most ? a * Math.pow((most - least) / most, 3) * (2 * c[0] + 5 * c[1] + c[2]) / 2040 : 0;
            one.much += a;
            one.x += a * (i % w + 0.5);
            one.y += a * (Math.floor(i / w) + 0.5);
            one.vivid += vivid;
            for (let n = 0; n < 3; n++) { one.colour[n] += vivid * c[n]; one.plain[n] += a * c[n]; }
        }
        const all = pieces.reduce(function (sum, one) { return sum + one.much; }, 0);
        return pieces.filter(function (one) { return one.much > all / 12; }).map(function (one) {
            const mean = one.vivid ? one.colour : one.plain, most = Math.max.apply(null, mean);      /* as bright as it gets */
            return {
                x: one.x / one.much, y: one.y / one.much, r: 8 + 3.2 * Math.sqrt(one.much), strength: Math.min(0.85, 0.3 + one.much / 300),
                colour: mean.map(function (v) { return Math.round(v / most * 255); })
            };
        });
    }

    function sizeOf(l, k) { return l.boxes ? l.boxes[k].slice(2) : [l.w, l.h]; }

    /* Room for pictures and their mirror images: side by side, and a new row when one is full.
       sizes: [[width, height], ...]; gives { at: [[x, y, width, height], ...], bottom } */
    function shelve(sizes, wide, top) {
        let x = 0, high = 0;
        const at = sizes.map(function (size) {
            if (x + 2 * size[0] > wide) { x = 0; top += high; high = 0; }
            const one = [x, top, size[0], size[1]];
            x += 2 * size[0];
            high = Math.max(high, size[1]);
            return one;
        });
        return { at: at, bottom: top + high };
    }

    /* a picture of w x h on a sheet of `wide`, with its left upper corner at x, y */
    function paste(to, wide, p, w, h, x, y, flip) {
        const from = new Uint32Array(p.buffer, p.byteOffset, w * h);
        for (let r = 0; r < h; r++) {
            const line = from.subarray(r * w, r * w + w), at = (y + r) * wide + x;
            if (flip) for (let c = 0; c < w; c++) to[at + w - 1 - c] = line[c];
            else to.set(line, at);
        }
    }
    function pasteBoth(to, wide, p, at) { paste(to, wide, p, at[2], at[3], at[0], at[1]); paste(to, wide, p, at[2], at[3], at[0] + at[2], at[1], true); }

    function sheetOf(all) {
        const canvas = document.createElement('canvas');
        canvas.width = all.width;
        canvas.height = all.height;
        canvas.getContext('2d').putImageData(all, 0, 0);
        return canvas;
    }

    /* every spot becomes the mean of itself and its neighbours in its row, up to SOFT away; rows and columns change places */
    function blur(from, w, h) {
        const to = new Float32Array(w * h), many = 2 * SOFT + 1;
        for (let y = 0; y < h; y++) {
            let sum = 0;
            for (let x = 0; x < SOFT; x++) sum += from[y * w + x];
            for (let x = 0; x < w; x++) {
                if (x + SOFT < w) sum += from[y * w + x + SOFT];
                if (x > SOFT) sum -= from[y * w + x - SOFT - 1];
                to[x * h + y] = sum / many;
            }
        }
        return to;
    }

    /* How much a whale needs the glow, from 0 to 1: a black one all of it, a white one next to nothing. It is the mean
       brightness of its picture that counts. */
    function needs(frame) {
        let many = 0, light = 0;
        for (let i = 0; i < frame.length; i += 4) if (frame[i + 3] > 127) { many++; light += (0.299 * frame[i] + 0.587 * frame[i + 1] + 0.114 * frame[i + 2]) / 255; }
        return many ? Math.max(0.05, Math.min(1, (0.75 - light / many) / 0.5)) : 0;
    }

    const LOOSE = ['smoke', 'sparks', 'laser'];                /* what flies away from a whale */

    function whaleFrom(set, layers, ahead) {
        let sheet = null, air = null;      /* all its pictures in one, made the first time it is drawn; the glow around them, made the first night */
        const row = {}, where = [];      /* where[layer][picture]: [x, y, width, height] on the sheet, with its mirror image right beside it */
        const glow = layers.map(function () { return []; });      /* glow[layer][picture]: its light */
        const makeSheet = function () {
            const rows = [];
            ['idle', 'walk'].forEach(function (move) {
                VIEWS.forEach(function (view) {
                    if (set[move][view]) row[move + view] = rows.push(set[move][view]) - 1;
                });
            });
            const wide = set.w * Math.max(...rows.map(function (frames) { return frames.length; }));
            let bottom = set.h * rows.length;
            layers.forEach(function (l) {
                const shelf = shelve(l.pictures.map(function (p, k) { return sizeOf(l, k); }), wide, bottom);
                where.push(shelf.at);
                bottom = shelf.bottom;
            });
            /* put together here and handed to the browser in one go: that is much faster than piece by piece */
            const all = new ImageData(wide, bottom), to = new Uint32Array(all.data.buffer);
            rows.forEach(function (frames, r) { frames.forEach(function (frame, n) { paste(to, wide, frame, set.w, set.h, n * set.w, r * set.h); }); });
            layers.forEach(function (l, i) { l.pictures.forEach(function (p, k) { pasteBoth(to, wide, p, where[i][k]); }); });
            sheet = sheetOf(all);
        };
        /* The glow around the body, a picture for each one of the body and in the same order: its shape, with everything that
           belongs to it, gets blurred. That happens at half the size, which takes a quarter of the time and looks the same.
           It is just as strong inside, because whoever draws it cuts the whale out again. */
        const parts = layers.filter(function (l) { return l.part; });
        const makeGlow = function () {
            const w = set.w + 2 * AIR, h = set.h + 2 * AIR, w2 = w / 2, h2 = h / 2, names = Object.keys(row);
            const wide = w * Math.max(...names.map(function (name) { return set[name.slice(0, 4)][name.slice(4)].length; }));
            const all = new ImageData(wide, h * names.length), to = new Uint32Array(all.data.buffer);
            names.forEach(function (name) {
                const move = name.slice(0, 4), view = name.slice(4);
                set[move][view].forEach(function (frame, n) {
                    let shape = new Float32Array(w2 * h2);
                    const add = function (p, wide, high, left, top, flip) {
                        for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) {
                            const c = AIR + left + (flip ? wide - 1 - x : x), r = AIR + top + y;
                            if (p[(y * wide + x) * 4 + 3] > 127 && c >= 0 && r >= 0 && c < w && r < h) shape[(r >> 1) * w2 + (c >> 1)] += 0.25;
                        }
                    };
                    add(frame, set.w, set.h, 0, 0);
                    parts.forEach(function (l) { const p = Effects.now(l, set, view, move, n, 0, true); if (p) add(p.picture, p.w, p.h, p.x, p.y, view === 'left'); });
                    for (let i = 0; i < 3; i++) shape = blur(blur(shape, w2, h2), h2, w2);      /* each time also turned over, so that both ways are done */
                    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
                        /* between the four nearest spots of the small one; at the edge of the body it is about a half */
                        const i = (y - 1 >> 1) * w2 + (x - 1 >> 1), u = x & 1 ? 0.25 : 0.75, v = y & 1 ? 0.25 : 0.75;
                        const a = Math.round(510 * Math.min(0.5, (shape[i] * (1 - u) + shape[i + 1] * u) * (1 - v) + (shape[i + w2] * (1 - u) + shape[i + w2 + 1] * u) * v));
                        if (a) to[(row[name] * h + y) * wide + n * w + x] = (a << 24 | MOONLIGHT) >>> 0;
                    }
                });
            });
            air = sheetOf(all);
        };

        /* which picture of the walk it is, and where its left upper corner goes */
        const spot = function (view, move, ms, x, y, scale) {
            const middle = view === 'left' ? set.w - set.feet.x - 0.5 : set.feet.x + 0.5;
            return { n: Math.floor(ms / set[move].ms) % set[move][view].length, left: Math.round(x - middle * scale), top: Math.round(y - set.feet.y * scale) };
        };
        const body = function (ctx, from, view, move, at, scale) {
            ctx.drawImage(from, at.n * set.w, row[move + view] * set.h, set.w, set.h, at.left, at.top, set.w * scale, set.h * scale);
        };
        /* what moves by itself, as it is now: does(layer, number of the layer, what Effects.now says about it) */
        const eachLayer = function (view, move, n, now, does) {
            const clock = (now === undefined ? performance.now() : now) + ahead, still = isCalm();
            const step = Math.floor(clock / Effects.STEP);
            layers.forEach(function (l, i) {
                const p = Effects.now(l, set, view, move, n, step, still);
                if (p) does(l, i, p);
            });
        };
        const dull = layers.some(function (l) { return l.night === 'dark'; });
        const paint = function (ctx, view, move, at, scale, now, dark, only) {
            eachLayer(view, move, at.n, now, function (l, i, p) {
                if (dark && l.night === 'dark' || only && l.night !== 'dark') return;
                const from = where[i][p.k];
                ctx.drawImage(sheet, from[0] + (view === 'left' ? p.w : 0), from[1], p.w, p.h,
                    at.left + p.x * scale, at.top + p.y * scale, p.w * scale, p.h * scale);
            });
        };

        /* the highest row of the whale at rest: its body, its hat, ears, a halo or fire, but not smoke or a laser */
        const firstRow = function (p, w) { return Math.floor(Math.max(0, p.findIndex(function (v, i) { return i % 4 === 3 && v; })) / 4 / w); };
        let top = firstRow(set.idle.right[0], set.w);
        layers.forEach(function (l) {
            const p = LOOSE.includes(l.name) ? null : Effects.now(l, set, 'right', 'idle', 0, 0, true);
            if (p) top = Math.min(top, p.y + firstRow(p.picture, p.w));
        });

        return {
            high: set.feet.y - top,
            needs: needs(set.idle.right[0]),

            /* The side to show when the whale walks this way ('up', 'left', ...):
               it keeps its last side when there are no frames for that way. */
            turn: function (way, view) { return set.walk[way] ? way : view; },

            /* move: 'idle' or 'walk'; ms: how long it has been doing that. The feet stand on x, y.
               now: the time that smoke, fire and the like follow; without it, the time of the page. */
            draw: function (ctx, view, move, ms, x, y, scale, now) {
                if (!sheet) makeSheet();
                const at = spot(view, move, ms, x, y, scale);
                body(ctx, sheet, view, move, at, scale);
                paint(ctx, view, move, at, scale, now);
            },

            /* in the dark: the soft glow around the body, also where the whale itself will be, and what shines on its own */
            glow: function (ctx, view, move, ms, x, y, scale) {
                if (!sheet) makeSheet();
                if (!air) makeGlow();
                const at = spot(view, move, ms, x, y, scale), w = set.w + 2 * AIR, h = set.h + 2 * AIR;
                ctx.drawImage(air, at.n * w, row[move + view] * h, w, h, at.left - AIR * scale, at.top - AIR * scale, w * scale, h * scale);
            },
            /* only what the glow must not touch: the body and what belongs to it. Fire, smoke and lasers are drawn over the glow anyway */
            shape: function (ctx, view, move, ms, x, y, scale, now) {
                if (!sheet) makeSheet();
                const at = spot(view, move, ms, x, y, scale);
                body(ctx, sheet, view, move, at, scale);
                if (dull) paint(ctx, view, move, at, scale, now, false, true);
            },
            /* is the glow already made? It takes a moment, so in a crowd it is made for one whale in every picture */
            glows: function () { return !!air; },
            shine: function (ctx, view, move, ms, x, y, scale, now) {
                if (!sheet) makeSheet();
                paint(ctx, view, move, spot(view, move, ms, x, y, scale), scale, now, true);
            },

            /* [{ x, y, r: how far it goes, strength: 0 to 1, colour: [red, green, blue] }] for a whale of the normal size */
            lights: function (view, move, ms, x, y, now) {
                const at = spot(view, move, ms, x, y, 1), list = [];
                eachLayer(view, move, at.n, now, function (l, i, p) {
                    if (l.night) return;
                    glow[i][p.k] = glow[i][p.k] || lightOf(p.picture, p.w, p.h);
                    glow[i][p.k].forEach(function (g) {
                        list.push({ x: at.left + p.x + (view === 'left' ? p.w - g.x : g.x), y: at.top + p.y + g.y, r: g.r, strength: g.strength, colour: g.colour });
                    });
                });
                return list;
            }
        };
    }

    /* A whale from an official picture (art pixels, 0xRRGGBB) and its traits. Its number sets its own time apart
       from that of the others: this share of the loop spreads any row of numbers well. Twice round the loop, because
       some things take two loops. */
    const SHARE = 0.618034;

    function from(art, traits, number) {
        const all = Whole.whole(art, traits);
        return whaleFrom(all.set, all.layers, (number || 0) * SHARE % 2 * Effects.LOOP);
    }

    const known = new Map();             /* number -> promise of a whale, for as long as the page is open */

    function load(number) {
        if (!known.has(number)) {
            const whale = official(number).then(function (one) { return from(one.art, one.traits, number); });
            known.set(number, whale);
            whale.catch(function () { known.delete(number); });      /* so that trying again asks again */
        }
        return known.get(number);
    }

    /* ---------- the guest whale ----------
       Our own drawing: the bare outline in plain blues, with an eye and a mouth. */

    const GUEST = { edge: 0x3b6d86, light: 0x8cc3d9, shade: 0x6fa9c2, eye: 0x1d3643 };
    const GUEST_EYE = [[44, 29], [45, 29], [44, 30], [45, 30]];
    let guest = null;

    function guestArt() {
        const art = new Uint32Array(N * N), body = Walk.body, arm = Walk.nearArm;
        body.forEach(function (yes, i) {
            if (!yes) return;
            const x = i % N;
            const edge = [i - 1, i + 1, i - N, i + N].some(function (j) { return !body[j]; }) || (arm[i] && !arm[i + 1]);
            art[i] = edge ? GUEST.edge : x > 57 ? GUEST.shade : GUEST.light;
        });
        GUEST_EYE.forEach(function (p) { art[p[1] * N + p[0]] = GUEST.eye; });
        for (let x = 52; x <= 70; x++) art[(x < 55 ? 38 : 37) * N + x] = GUEST.edge;
        return art;
    }

    function makeGuest() {
        guest = guest || from(guestArt(), {});
        return guest;
    }

    return { SERVERS: SERVERS, ask: ask, load: load, picture: picture, keep: keep, last: last, forget: forget, guest: makeGuest, from: from, calm: calm, official: official, decode: decode, fromRoom: fromRoom };
});
