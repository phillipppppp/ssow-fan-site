/* ============================================================
   Whale Royale — turning real NFTs into swimmers.

   Each whale's picture is found by the site's whale image route
   (the only thing that talks to OpenSea), loaded once, and made
   into one small sprite before the match. Nothing here runs while
   you play. What a whale ends up as, best first:

     1. the whale alone, its backdrop cut away
     2. its normal picture in a round frame, if it can't be cut
     3. a drawn whale, only if the picture won't load at all

   A sprite: { img, w, h, kind }, w and h as a share of whale size.
   ============================================================ */

(function (root) {
    'use strict';
    const R = root.Royale = root.Royale || {};
    const D = R.data;
    const CFG = root.WHALE_ROAD_CONFIG || {};
    const API = CFG.supabaseUrl ? CFG.supabaseUrl + '/functions/v1/' : '';

    const PX = 160;                     /* a sprite's longest side, in pixels */
    const PATIENCE = 12000;             /* a picture slower than this counts as not loading */
    const SUPPLY = 10000;               /* OG whales are #0 to #9999 */

    /* ---------- the site's own lookups ---------- */

    async function ask(fn, body) {
        if (!API) throw new Error('whale lookups aren’t set up on this copy of the site');
        const stop = new AbortController();
        const timer = setTimeout(function () { stop.abort(); }, PATIENCE);
        try {
            const res = await fetch(API + fn, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify(body),
                signal: stop.signal
            });
            const data = await res.json().catch(function () { return {}; });
            if (!res.ok) throw new Error(data.error || 'something went wrong');
            return data;
        } finally {
            clearTimeout(timer);
        }
    }

    /* ---------- Pixel Whales count too: they live on Polygon, same numbers as the OGs ---------- */

    const PIXEL = 'c74ef9bd97e2606f138ead09091e488665caec2e', MULTICALL = '0xca11bde05977b3631167028862be2a173976ca11';
    const POLYGON = ['https://polygon.drpc.org', 'https://1rpc.io/matic'];

    function word(v) { return (typeof v === 'number' ? v.toString(16) : v).padStart(64, '0'); }

    async function polygon(to, data) {
        for (const url of POLYGON) {
            try {
                const stop = new AbortController();
                const timer = setTimeout(function () { stop.abort(); }, 7000);
                const res = await fetch(url, { method: 'POST', signal: stop.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: to, data: data }, 'latest'] }) });
                const out = await res.json();
                clearTimeout(timer);
                if (out.result && out.result.length > 2) return out.result;
            } catch (e) { /* the next one */ }
        }
        throw new Error('Polygon isn’t answering');
    }

    /* which Pixel Whales a wallet holds: "how many?", then 250 at a time in a single question */
    async function pixels(address) {
        const owner = address.slice(2).toLowerCase(), ids = [];
        const total = Math.min(1500, parseInt(await polygon('0x' + PIXEL, '0x70a08231' + word(owner)), 16));
        for (let from = 0; from < total; from += 250) {
            const n = Math.min(250, total - from);
            let offsets = '', calls = '';
            for (let i = 0; i < n; i++) {
                offsets += word(n * 32 + i * 192);
                calls += word(PIXEL) + word(64) + word(68) + ('2f745c59' + word(owner) + word(from + i)).padEnd(192, '0');
            }
            const out = (await polygon(MULTICALL, '0x252dba42' + word(32) + word(n) + offsets + calls)).slice(2);
            for (let i = 0; i < n; i++) ids.push(parseInt(out.substr((3 + n + i * 2 + 1) * 64, 64), 16));
        }
        return ids.filter(function (id) { return id >= 0 && id < SUPPLY; });
    }

    /* every whale a wallet can play as: [{ id, image }], OG Whales and Pixel Whales
       (those have no image yet: ask picture()). No signing. list.complete is false
       if one of the two couldn't be checked. */
    async function inWallet(address) {
        const got = await Promise.allSettled([ask('poker', { action: 'wallet', address: address }), pixels(address)]);
        if (got[0].status === 'rejected' && !(got[1].value || []).length) throw got[0].reason;
        const list = got[0].status === 'fulfilled' ? (got[0].value.whales || []).slice() : [];
        const have = new Set(list.map(function (w) { return w.id; }));
        (got[1].value || []).forEach(function (id) { if (!have.has(id)) list.push({ id: id, image: null }); });
        list.sort(function (a, b) { return a.id - b.id; });
        list.complete = got.every(function (g) { return g.status === 'fulfilled'; });
        return list;
    }

    /* one whale's picture address. Calls made together are asked together. */
    let waiting = null;
    function picture(id) {
        if (!waiting) {
            const mine = waiting = { ids: new Set() };
            mine.answer = new Promise(function (ok) {
                setTimeout(function () { waiting = null; addresses(Array.from(mine.ids)).then(ok); }, 120);
            });
        }
        const asked = waiting;
        asked.ids.add(id);
        if (asked.ids.size >= 30) waiting = null;
        return asked.answer.then(function (urls) { return urls[id] || null; });
    }

    /* each whale's picture address; asks once more about any that came back empty */
    async function addresses(ids) {
        const found = {};
        for (let tries = 0; tries < 2; tries++) {
            const missing = ids.filter(function (id) { return !found[id]; });
            if (!missing.length) break;
            try { Object.assign(found, (await ask('orca-race', { action: 'whales', ids: missing })).images); } catch (e) { /* once more */ }
        }
        return found;
    }

    /* ---------- one picture -> one sprite ---------- */

    function fetchImage(url, readable) {
        return new Promise(function (ok) {
            const img = new Image();
            const timer = setTimeout(function () { img.src = ''; ok(null); }, PATIENCE);
            if (readable) img.crossOrigin = 'anonymous';
            img.decoding = 'async';
            img.onload = function () { clearTimeout(timer); ok(img); };
            img.onerror = function () { clearTimeout(timer); ok(null); };
            img.src = url;
        });
    }

    function sprite(w, h, kind, draw) {
        const c = document.createElement('canvas');
        const k = PX / Math.max(w, h);
        c.width = Math.max(1, Math.round(w * k));
        c.height = Math.max(1, Math.round(h * k));
        const g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        draw(g, c.width, c.height);
        return { img: c, w: c.width / PX, h: c.height / PX, kind: kind };
    }

    function framed(img) {
        return sprite(1, 1, 'framed', function (g, s) {
            const r = s / 2;
            g.save();
            g.beginPath();
            g.arc(r, r, r - 6, 0, Math.PI * 2);
            g.clip();
            g.drawImage(img, 0, 0, s, s);
            g.restore();
            g.beginPath();
            g.arc(r, r, r - 7, 0, Math.PI * 2);
            g.strokeStyle = R.art.INK;
            g.lineWidth = 12;
            g.stroke();
            g.strokeStyle = '#fffaf1';
            g.lineWidth = 5;
            g.stroke();
        });
    }

    let drawn = null;
    function stranger() {
        return drawn || (drawn = sprite(1, 0.9, 'drawn', function (g, w) { R.art.defaultWhale(g, w); }));
    }

    /* cutting takes a moment each, so one at a time with a breath between */
    let turn = Promise.resolve();
    function inTurn(fn) {
        const job = turn.then(function () { return new Promise(function (r) { setTimeout(r, 0); }); }).then(fn);
        turn = job.catch(function () { /* the next one still gets its turn */ });
        return job;
    }

    async function make(url, id) {
        if (!url && id !== undefined) url = await picture(id);
        if (!url) return stranger();
        const img = await fetchImage(url, true);
        if (img) {
            const cut = await inTurn(function () { return root.WhaleCutout.cut(img); }).catch(function () { return null; });
            return cut ? sprite(cut.width, cut.height, 'cut', function (g, w, h) { g.drawImage(cut, 0, 0, w, h); }) : framed(img);
        }
        /* the picture may be fine to show, just not to read */
        const plain = await fetchImage(url, false);
        return plain ? framed(plain) : stranger();
    }

    /* ---------- whales, remembered ---------- */

    const sprites = new Map();          /* whale number -> Promise<sprite> */

    function load(whale) {
        if (!sprites.has(whale.id)) {
            const job = make(whale.image, whale.id).then(function (s) {
                if (s.kind === 'drawn') sprites.delete(whale.id);       /* worth another try next match */
                return s;
            });
            sprites.set(whale.id, job);
        }
        return sprites.get(whale.id);
    }

    function guest(id) { return { id: id, image: 'img/guests/' + id + '.webp', guest: true }; }

    /* ---------- the other 20 ---------- */

    function special() {
        const ids = [];
        Object.keys(D.traits).forEach(function (type) {
            D.traits[type].forEach(function (v) { ids.push.apply(ids, R.traits.having(type, v)); });
        });
        return ids;
    }

    /* Random OG whales, loading from the moment this is called. One more than
       needed, in case you pick one of them yourself.
         pod.whales   [{ id, sprite }], the sprite filled in as it arrives
         pod.done     how many are ready
         pod.ready    resolves when all are */
    function pod() {
        const count = D.match.players;
        const ids = new Set();
        const rare = special();
        while (ids.size < D.match.traitWhales + 1) ids.add(rare[Math.floor(Math.random() * rare.length)]);
        while (ids.size < count) {
            const id = Math.floor(Math.random() * SUPPLY);
            if (D.guests.indexOf(id) < 0) ids.add(id);
        }
        const p = { whales: Array.from(ids, function (id) { return { id: id, sprite: null }; }), done: 0, ready: null };
        p.ready = addresses(Array.from(ids)).then(function (urls) {
            return Promise.all(p.whales.map(function (w) {
                return load({ id: w.id, image: urls[w.id] }).then(function (s) { w.sprite = s; p.done++; });
            }));
        });
        return p;
    }

    R.whales = { inWallet: inWallet, picture: picture, load: load, guest: guest, pod: pod };
})(typeof globalThis !== 'undefined' ? globalThis : this);
