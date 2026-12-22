/* ============================================================
   Whale2048 — the rules of Whale 2048, shared by the page and
   the server.

   The page plays with it; the whale-2048 edge function replays a
   game's moves with this very file to work out the score, so a
   score can't be typed in, only played. Same loading trick as
   game-sim.js: a browser global, CommonJS, or a Deno side-effect
   import (globalThis.Whale2048).

   A board is 16 numbers, row by row from the top left. Each is an
   exponent: 0 is empty, 1 is a 2 (Krill), 2 is a 4 (Shrimp) ...
   11 is 2048 (King Whale).

   New tiles come from a deck: a list of random values, one per tile,
   that the server makes from a secret and hands out a few at a time
   (the page never gets anything that tells it the rest). The deck plus
   the list of moves gives exactly one game. Games from before the deck
   (VERSION 1) drew their tiles from a seeded RNG; start(seed) and
   replay(seed, moves) are kept, unchanged, to check those.

   Bump VERSION whenever a rule changes: runs started under one
   version can't be finished under another.
   ============================================================ */

(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.Whale2048 = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const VERSION = 2;
    const SIZE = 4;
    const CELLS = SIZE * SIZE;
    const WIN = 11;                    /* 2^11 = 2048, the King Whale */
    const MAX_MOVES = 50000;           /* far past any human game */

    /* ---------------------------------------------------------
       VERSION 1's seeded RNG (mulberry32). Its whole state is one
       uint32 kept on the game state, so a game is plain JSON.
       --------------------------------------------------------- */

    function rand(st) {
        st.r = (st.r + 0x6D2B79F5) >>> 0;
        let t = st.r;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    /* a tile from the deck: 16 hex digits, read as two numbers from 0 up to 1.
       The first picks the cell, the second a 2 or a 4. */
    function tileOf(hex) {
        return [parseInt(hex.slice(0, 8), 16) / 4294967296, parseInt(hex.slice(8, 16), 16) / 4294967296];
    }

    /* a new 2 (nine times in ten) or 4 in a random empty cell. tile is the deck's
       value for it; without one it's a VERSION 1 game, and the seed decides. */
    function spawn(st, tile) {
        const empty = [];
        for (let i = 0; i < CELLS; i++) if (!st.b[i]) empty.push(i);
        if (!empty.length) return null;
        const t = tile ? tileOf(tile) : null;
        const at = empty[Math.floor((t ? t[0] : rand(st)) * empty.length)];
        const v = (t ? t[1] : rand(st)) < 0.9 ? 1 : 2;
        st.b[at] = v;
        if (v > st.top) st.top = v;
        return { at: at, v: v };
    }

    function start(seed) {
        const st = { b: new Array(CELLS).fill(0), score: 0, top: 0, r: (Number(seed) >>> 0), n: 0 };
        spawn(st);
        spawn(st);
        return st;
    }

    /* A new game from a deck: draw(i) gives tile i, or undefined while the page
       hasn't been sent it yet. k counts the tiles used, so tile k is the next. */
    function startDeck(draw) {
        const a = draw(0), b = draw(1);
        if (!a || !b) throw new Error('need tiles');
        const st = { b: new Array(CELLS).fill(0), score: 0, top: 0, k: 2, n: 0 };
        spawn(st, a);
        spawn(st, b);
        return st;
    }

    /* For each direction: the four lines, each listed from the edge the
       tiles slide toward. */
    const LINES = (function () {
        const L = [], R = [], U = [], D = [];
        for (let i = 0; i < SIZE; i++) {
            const row = [], col = [];
            for (let j = 0; j < SIZE; j++) { row.push(i * SIZE + j); col.push(j * SIZE + i); }
            L.push(row);
            R.push(row.slice().reverse());
            U.push(col);
            D.push(col.slice().reverse());
        }
        return { L: L, R: R, U: U, D: D };
    })();

    /* One move. Returns the new state (the old one is left alone) and
       what happened, for the page to animate:
         slides  [from, to] for every tile (two tiles share a `to` when
                 they merge)
         merges  { at, v } for every merge, v the new exponent
         spawn   { at, v } for the new tile
       A move that changes nothing isn't a move: moved is false, the
       state comes back untouched and no tile appears.
       A deck game takes its new tile from draw. If that tile isn't here
       yet the move doesn't happen: moved is false and wait is true. */
    function move(prev, dir, draw) {
        const lines = LINES[dir];
        if (!lines) throw new Error('bad move');
        const nb = new Array(CELLS).fill(0);
        const slides = [];
        const merges = [];
        let moved = false;
        let gained = 0;
        let top = prev.top;

        for (let l = 0; l < SIZE; l++) {
            const line = lines[l];
            let k = -1;               /* the last filled slot in this line */
            let open = false;         /* may the tile in slot k still merge? */
            for (let j = 0; j < SIZE; j++) {
                const from = line[j];
                const v = prev.b[from];
                if (!v) continue;
                if (open && nb[line[k]] === v) {
                    const to = line[k];
                    nb[to] = v + 1;
                    gained += Math.pow(2, v + 1);
                    if (v + 1 > top) top = v + 1;
                    merges.push({ at: to, v: v + 1 });
                    slides.push([from, to]);
                    open = false;     /* a merged tile doesn't merge again this move */
                    moved = true;
                } else {
                    k++;
                    const to = line[k];
                    nb[to] = v;
                    slides.push([from, to]);
                    open = true;
                    if (from !== to) moved = true;
                }
            }
        }

        if (!moved) return { state: prev, moved: false, gained: 0, slides: [], merges: [], spawn: null };
        const deck = typeof prev.k === 'number';
        const tile = deck ? draw(prev.k) : null;
        if (deck && !tile) return { state: prev, moved: false, wait: true, gained: 0, slides: [], merges: [], spawn: null };
        const st = deck ? { b: nb, score: prev.score + gained, top: top, k: prev.k + 1, n: prev.n + 1 }
            : { b: nb, score: prev.score + gained, top: top, r: prev.r, n: prev.n + 1 };
        const sp = spawn(st, tile);
        return { state: st, moved: true, gained: gained, slides: slides, merges: merges, spawn: sp };
    }

    function canMove(b) {
        for (let i = 0; i < CELLS; i++) {
            if (!b[i]) return true;
            const x = i % SIZE;
            if (x < SIZE - 1 && b[i] === b[i + 1]) return true;
            if (i + SIZE < CELLS && b[i] === b[i + SIZE]) return true;
        }
        return false;
    }

    function checkMoves(moves) {
        if (typeof moves !== 'string' || !/^[UDLR]*$/.test(moves)) throw new Error('bad move log');
        if (moves.length > MAX_MOVES) throw new Error('move log too long');
    }

    function playOut(st, moves, draw) {
        let noops = 0;
        for (let i = 0; i < moves.length; i++) {
            const res = move(st, moves[i], draw);
            if (res.wait) throw new Error('need tiles');
            if (res.moved) st = res.state;
            else noops++;
        }
        return { state: st, score: st.score, top: st.top, count: st.n, over: !canMove(st.b), noops: noops };
    }

    /* Play a whole game from its deck and moves ("ULDR..."). Moves that
       change nothing are counted in noops (the page never sends them;
       the server refuses logs that have any). */
    function replayDeck(draw, moves) {
        checkMoves(moves);
        const r = playOut(startDeck(draw), moves, draw);
        r.k = r.state.k;
        return r;
    }

    /* the same for a VERSION 1 game, from its seed */
    function replay(seed, moves) {
        checkMoves(moves);
        return playOut(start(seed), moves);
    }

    /* ---------------------------------------------------------
       Leaderboard names: plain text, 2-16 characters, letters
       (any language), numbers, spaces and _ . -  — nothing that
       could ever be read as HTML. The page checks before asking;
       the server enforces the same rule.
       --------------------------------------------------------- */

    const RESERVED = ['admin', 'administrator', 'moderator', 'mod', 'official', 'ssow',
        'secretsociety', 'secretsocietyofwhales', 'support', 'staff', 'system', 'whale2048', 'kingwhale'];

    /* matched after folding case, look-alike digits and separators */
    const BLOCKED = ['fuck', 'shit', 'cunt', 'bitch', 'nigg', 'faggot', 'retard', 'whore',
        'slut', 'nazi', 'hitler', 'kike', 'chink', 'twat', 'wank', 'porn', 'penis',
        'vagina', 'dildo', 'pussy', 'rapist', 'molest', 'pedo', 'kkk'];

    function fold(name) {
        return name.toLowerCase()
            .replace(/[\s_.\-]/g, '')
            .replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e')
            .replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't').replace(/8/g, 'b');
    }

    /* { name } when it's fine (tidied up), otherwise { error } */
    function checkName(raw) {
        const n = String(raw === null || raw === undefined ? '' : raw)
            .replace(/[\u0000-\u001f\u007f-\u009f]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
        if (n.length < 2 || n.length > 16) return { error: 'Pick a name of 2 to 16 characters.' };
        if (!/^[\p{L}\p{M}\p{N} _.\-]+$/u.test(n)) return { error: 'Names can use letters, numbers, spaces and _ . - only.' };
        const folded = fold(n);
        if (RESERVED.indexOf(folded) >= 0) return { error: 'That name is reserved.' };
        for (let i = 0; i < BLOCKED.length; i++) {
            if (folded.indexOf(BLOCKED[i]) >= 0) return { error: 'Pick a friendlier name.' };
        }
        return { name: n };
    }

    /* ---------------------------------------------------------
       Does this game look played by a program?

       elapsedMs is the server's own clock, from the ticket to now:
       a game can't have more moves than 20 a second, all game long
       (key repeats are ignored by the page, so even a fast swiper
       averages a few a second). gaps are the page's own timings
       between moves: a timer bot is too regular, a spammer too
       fast. Short games aren't judged.
       --------------------------------------------------------- */

    function judge(count, gaps, elapsedMs) {
        const reasons = [];
        if (count >= 30 && elapsedMs < count * 50) reasons.push('fast-forward');
        if (Array.isArray(gaps) && gaps.length === count && count >= 150) {
            const g = gaps.filter(function (x) { return x > 0 && x < 5000; });
            if (g.length >= 100) {
                const fast = g.filter(function (x) { return x < 45; }).length / g.length;
                if (fast > 0.5) reasons.push('burst');
                const mean = g.reduce(function (a, x) { return a + x; }, 0) / g.length;
                const sd = Math.sqrt(g.reduce(function (a, x) { return a + (x - mean) * (x - mean); }, 0) / g.length);
                if (mean > 0 && sd / mean < 0.12) reasons.push('rhythm');     /* Whale Road's line too */
            }
        }
        return reasons;
    }

    return {
        VERSION: VERSION,
        SIZE: SIZE,
        WIN: WIN,
        MAX_MOVES: MAX_MOVES,
        start: start,
        startDeck: startDeck,
        tileOf: tileOf,
        move: move,
        canMove: canMove,
        replay: replay,
        replayDeck: replayDeck,
        checkName: checkName,
        judge: judge
    };
});
