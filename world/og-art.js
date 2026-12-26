/* ============================================================
   Whale World — the official pictures of the OG whales, small ones for
   the cards where you choose your whale.

       const img = await OgArt.picture(1212);    an <img>, ready to be shown
       OgArt.forget();                           where the pictures are is not kept any more

   Nothing of the collection is in this repo. The pictures come from
   IPFS: the page asks for the whale's data once and remembers where its
   picture is. The originals are 2400 x 2400 and about 1.5 MB each, so
   only one server is asked for them, OpenSea's: it makes them smaller
   (about 15 KB). The browser keeps them for next time by itself.
   ============================================================ */

(function () {
    'use strict';

    /* tokenURI() on the OG contract is ipfs://<this>/<number>, the same as in ../whale.js */
    const COLLECTION = 'QmdAxHGSCS2NftXn52WbumMn2ENMKXcmk55QgXbmWr86KL';
    const SMALL = 'https://ipfs2.seadn.io/ipfs/', HOW = '?img-width=400&img-format=webp';
    const PATIENCE = 12000, BIG = 300000;            /* ms; bytes: a picture that comes in its full size is no use here */
    const KEY = 'ssow-world:og', MOST = 600;         /* so many places are remembered */

    let places = {};                                 /* number -> where its picture is */
    try { places = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* nothing there, damaged or blocked */ }
    const ready = new Map();                         /* number -> promise of the address of its picture in this page */

    async function place(number) {
        if (typeof places[number] === 'string') return places[number];
        const about = await window.WhaleArt.ask(COLLECTION + '/' + number, function (res) { return res.json(); });
        const found = /ipfs(?::\/\/|\/)(?:ipfs\/)?([\w./-]+)$/.exec(about.image)[1];
        if (Object.keys(places).length >= MOST) places = {};
        places[number] = found;
        try { localStorage.setItem(KEY, JSON.stringify(places)); } catch (e) { /* asked again next time */ }
        return found;
    }

    async function bring(number) {
        const stop = new AbortController(), timer = setTimeout(function () { stop.abort(); }, PATIENCE);
        try {
            const res = await fetch(SMALL + await place(number) + HOW, { signal: stop.signal, cache: 'force-cache' });
            if (!res.ok || !/^image\//.test(res.headers.get('content-type') || '') || Number(res.headers.get('content-length')) > BIG) { stop.abort(); throw new Error('no small picture'); }
            return URL.createObjectURL(await res.blob());
        } finally { clearTimeout(timer); }
    }

    async function picture(number) {
        if (!ready.has(number)) {
            const one = bring(number);
            ready.set(number, one);
            one.catch(function () { ready.delete(number); });        /* so that trying again asks again */
        }
        const img = new Image();
        img.alt = '';
        img.src = await ready.get(number);
        await img.decode();
        return img;
    }

    function forget() {
        places = {};
        ready.forEach(function (one) { one.then(URL.revokeObjectURL, function () { /* it never came */ }); });
        ready.clear();
        try { localStorage.removeItem(KEY); } catch (e) { /* blocked: there was nothing */ }
    }

    window.OgArt = { picture: picture, forget: forget };
})();
