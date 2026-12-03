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

    /* the OG whales in a wallet: [{ id, image }]. No signing, nothing is sent anywhere else. */
    function inWallet(address) {
        return ask('poker', { action: 'wallet', address: address }).then(function (d) { return d.whales || []; });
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

    function picture(url, readable) {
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

    async function make(url) {
        if (!url) return stranger();
        const img = await picture(url, true);
        if (img) {
            const cut = await inTurn(function () { return root.WhaleCutout.cut(img); }).catch(function () { return null; });
            return cut ? sprite(cut.width, cut.height, 'cut', function (g, w, h) { g.drawImage(cut, 0, 0, w, h); }) : framed(img);
        }
        /* the picture may be fine to show, just not to read */
        const plain = await picture(url, false);
        return plain ? framed(plain) : stranger();
    }

    /* ---------- whales, remembered ---------- */

    const sprites = new Map();          /* whale number -> Promise<sprite> */

    function load(whale) {
        if (!sprites.has(whale.id)) {
            const job = make(whale.image).then(function (s) {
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
            D.traits[type].forEach(function (v) { ids.push.apply(ids, R.traits[type][v] || []); });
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

    R.whales = { inWallet: inWallet, load: load, guest: guest, pod: pod };
})(typeof globalThis !== 'undefined' ? globalThis : this);
