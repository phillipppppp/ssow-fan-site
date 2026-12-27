/* ============================================================
   Whale World — the official pictures of the OG whales, small ones for
   the cards where you choose your whale.

       const img = await OgArt.picture(100, 320);    an <img>, ready to be shown, for a place so many pixels wide (400 when you don't say)
       OgArt.find(100);                             only asks where its picture is, so that it comes faster later
       OgArt.forget();                           where the pictures are is not kept any more

   Nothing of the collection is in this repo. The pictures come from
   IPFS: the page asks for the whale's data once and remembers where its
   picture is. The originals are 2400 x 2400 and about 1.5 MB each, so
   only one server is asked for them, OpenSea's: it makes them smaller
   (5 to 17 KB, see SIZES). The browser keeps them for next time by itself.
   ============================================================ */

(function () {
    'use strict';

    /* tokenURI() on the OG contract is ipfs://<this>/<number>, the same as in ../whale.js */
    const COLLECTION = 'QmdAxHGSCS2NftXn52WbumMn2ENMKXcmk55QgXbmWr86KL';
    const SMALL = 'https://ipfs2.seadn.io/ipfs/', SIZES = [200, 300, 400];
    const PATIENCE = 12000, BIG = 300000;            /* ms; bytes: a picture that comes in its full size is no use here */
    const KEY = 'ssow-world:og', MOST = 600;         /* so many places are remembered */

    let places = {};                                 /* number -> where its picture is */
    let since = 0;                                   /* goes up with forget(): what was asked before that is not kept */
    try { places = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* nothing there, damaged or blocked */ }
    const ready = new Map();                         /* number and size -> promise of the address of its picture in this page */

    /* OpenSea's server first: the others soon say no to somebody with many whales, or are slow */
    const asked = new Map();                         /* number -> promise of its place, while it is on its way */
    function place(number) {
        if (typeof places[number] === 'string') return Promise.resolve(places[number]);
        if (!asked.has(number)) asked.set(number, search(number).finally(function () { asked.delete(number); }));
        return asked.get(number);
    }
    async function search(number) {
        const mine = since;
        const about = await window.WhaleArt.ask(COLLECTION + '/' + number, function (res) { return res.json(); }, SMALL);
        const found = /ipfs(?::\/\/|\/)(?:ipfs\/)?([\w./-]+)$/.exec(about.image)[1];
        if (mine !== since) return found;
        if (Object.keys(places).length >= MOST) places = {};
        places[number] = found;
        try { localStorage.setItem(KEY, JSON.stringify(places)); } catch (e) { /* asked again next time */ }
        return found;
    }

    async function bring(number, size) {
        const stop = new AbortController(), timer = setTimeout(function () { stop.abort(); }, PATIENCE);
        try {
            const res = await fetch(SMALL + await place(number) + '?img-width=' + size + '&img-format=webp', { signal: stop.signal, cache: 'force-cache' });
            if (!res.ok || !/^image\//.test(res.headers.get('content-type') || '') || Number(res.headers.get('content-length')) > BIG) { stop.abort(); throw new Error('no small picture'); }
            return URL.createObjectURL(await res.blob());
        } finally { clearTimeout(timer); }
    }

    async function picture(number, wide) {
        /* a little too small can't be seen: 200 is also good for 215 */
        const size = SIZES.find(function (s) { return s * 1.08 >= (wide || 400); }) || SIZES[SIZES.length - 1], name = number + ' ' + size;
        if (!ready.has(name)) {
            const one = bring(number, size);
            ready.set(name, one);
            one.catch(function () { ready.delete(name); });        /* so that trying again asks again */
        }
        const img = new Image();
        img.alt = '';
        img.src = await ready.get(name);
        await img.decode();
        return img;
    }

    function forget() {
        since++;
        places = {};
        asked.clear();
        ready.forEach(function (one) { one.then(URL.revokeObjectURL, function () { /* it never came */ }); });
        ready.clear();
        try { localStorage.removeItem(KEY); } catch (e) { /* blocked: there was nothing */ }
    }

    function find(number) { return place(number).catch(function () { /* asked again when the picture is wanted */ }); }

    window.OgArt = { picture: picture, find: find, forget: forget };
})();
