/* ============================================================
   Pearls — the site's play coins, shared by every game (SSoWPearls)

   Pearls are earned in the games (Whale Pool, Whallion, and later
   Whale Royale) and spent in Whale Pool's Cue Shop. They are not
   money, not a token and not tradeable, and they live in this
   browser only, in Whale Pool's locker ('ssow-pool-locker'):

       { v: 1, pearls, owned, equipped, daily, legend, wallet }

   This file owns reading and writing that locker, so every game
   adds to the same balance. Whale Pool's cues and Cue Shop
   (whale-pool-cues.js) sit on top of it and keep their own rules.

   A game whose server pays Pearls gets a claim id with them, and
   adds them with claim(id, amount): a reload or a second tab never
   pays the same claim twice. Paid ids are kept under their own key,
   so the locker's format never changes.
   ============================================================ */

(function () {
    'use strict';

    const STORE = 'ssow-pool-locker';
    const CLAIMS = 'ssow-pearl-claims';
    const START = 200;              /* the welcome Pearls on a first visit */
    const KEEP = 200;               /* how many paid claim ids to remember */
    const MOST = 100000;            /* no single claim is ever bigger */

    function storage() {
        try { return window.localStorage; } catch (e) { return null; }
    }
    function read(k) {
        try { const s = storage(); return s ? JSON.parse(s.getItem(k) || 'null') : null; } catch (e) { return null; }
    }
    function write(k, v) {
        try { const s = storage(); if (s) s.setItem(k, JSON.stringify(v)); } catch (e) { /* fine: private mode */ }
    }

    function fresh() {
        return { v: 1, pearls: START, owned: { house: true }, equipped: 'house', daily: '', legend: {}, wallet: '' };
    }

    /* the locker; a first visit (or an unreadable locker) starts with the welcome Pearls */
    function load() {
        let L = read(STORE);
        if (!L || L.v !== 1) {
            L = fresh();
            save(L);
        }
        return L;
    }
    function save(L) { write(STORE, L); }

    function balance() {
        const n = Number(load().pearls);
        return Number.isFinite(n) ? n : 0;
    }

    /* add Pearls a game earned: a claim id from its server, paid once */
    function claim(id, amount) {
        id = typeof id === 'string' || typeof id === 'number' ? String(id) : '';
        if (!id || !Number.isInteger(amount) || amount <= 0 || amount > MOST) return { added: 0, pearls: balance() };
        const paid = read(CLAIMS);
        const list = Array.isArray(paid) ? paid : [];
        if (list.indexOf(id) !== -1) return { added: 0, pearls: balance() };
        const L = load();
        const had = Number(L.pearls);
        L.pearls = (Number.isFinite(had) ? had : 0) + amount;
        save(L);
        list.push(id);
        write(CLAIMS, list.slice(-KEEP));
        return { added: amount, pearls: L.pearls };
    }

    window.SSoWPearls = { STORE: STORE, START: START, load: load, save: save, balance: balance, claim: claim };
})();
