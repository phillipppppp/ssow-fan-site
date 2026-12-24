/* ============================================================
   Whale World — whales for the game: a number in, a whale that can
   be drawn out.

       const whale = await WhaleArt.load(1145);     your own whale
       const guest = WhaleArt.guest();              there at once, until yours is ready

       view = whale.turn('up', view);               which side it shows when it walks up
       whale.draw(ctx, view, 'walk', ms, x, y, 1);  with its feet on x, y

   This is the only file that knows where whales come from. Today that
   is the official picture on IPFS, which whale-walk.js brings to life.
   Hand-drawn sheets can take over later: load() then builds the same
   kind of whale from them, and the game stays as it is. A whale that
   also has frames for up and down shows them without any other change.

   Works in the browser (window.WhaleArt); all but draw() also in Node,
   for tools/test-world-art.js.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./whale-walk.js'));
    else root.WhaleArt = factory(root.WhaleWalk);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Walk) {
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
    function ask(path, read) {
        const stop = new AbortController(), servers = SERVERS.slice();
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
    async function decode(bytes) {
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
        }
        return art;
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

    function saved(number) {
        try {
            const one = JSON.parse(localStorage.getItem(KEY));
            if (one.number !== number || one.spots.length !== N * N) return null;
            const art = Uint32Array.from(one.spots, function (s) { return one.colours[s.charCodeAt(0) - FIRST]; });
            return { number: number, art: art, traits: one.traits };
        } catch (e) { return null; }     /* nothing there, damaged or blocked */
    }

    /* a whale's official picture and its traits, like { Hat: 'Halo', ... } */
    async function official(number) {
        if (!Number.isInteger(number) || number < 0 || number > LAST) throw new Error('whale numbers run from 0 to ' + LAST);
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
        const one = { number: number, art: art, traits: about.traits };
        save(one);
        return one;
    }

    /* ---------- a whale the game can draw ----------
       `set` holds its finished frames: { w, h, feet, idle: { ms, right, left }, walk: { ... } } */

    const VIEWS = ['right', 'left', 'up', 'down'];

    function whaleFrom(set) {
        let sheet = null;                /* all frames in one picture, made the first time it is drawn */
        const row = {};
        const makeSheet = function () {
            const rows = [];
            ['idle', 'walk'].forEach(function (move) {
                VIEWS.forEach(function (view) {
                    if (set[move][view]) row[move + view] = rows.push(set[move][view]) - 1;
                });
            });
            sheet = document.createElement('canvas');
            sheet.width = set.w * Math.max(...rows.map(function (frames) { return frames.length; }));
            sheet.height = set.h * rows.length;
            const ctx = sheet.getContext('2d');
            rows.forEach(function (frames, r) {
                frames.forEach(function (frame, n) { ctx.putImageData(new ImageData(frame, set.w, set.h), n * set.w, r * set.h); });
            });
        };
        return {
            /* The side to show when the whale walks this way ('up', 'left', ...):
               it keeps its last side when there are no frames for that way. */
            turn: function (way, view) { return set.walk[way] ? way : view; },

            /* move: 'idle' or 'walk'; ms: how long it has been doing that. The feet stand on x, y. */
            draw: function (ctx, view, move, ms, x, y, scale) {
                if (!sheet) makeSheet();
                const frames = set[move][view], n = Math.floor(ms / set[move].ms) % frames.length;
                const middle = view === 'left' ? set.w - set.feet.x - 0.5 : set.feet.x + 0.5;
                ctx.drawImage(sheet, n * set.w, row[move + view] * set.h, set.w, set.h,
                    Math.round(x - middle * scale), Math.round(y - set.feet.y * scale), set.w * scale, set.h * scale);
            }
        };
    }

    /* a whale from an official picture (art pixels, 0xRRGGBB) and its traits */
    function from(art, traits) { return whaleFrom(Walk.frames(art, traits)); }

    const known = new Map();             /* number -> promise of a whale, for as long as the page is open */

    function load(number) {
        if (!known.has(number)) {
            const whale = official(number).then(function (one) { return from(one.art, one.traits); });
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

    return { SERVERS: SERVERS, load: load, guest: makeGuest, from: from, official: official, decode: decode };
});
