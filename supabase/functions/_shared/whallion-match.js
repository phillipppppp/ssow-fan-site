/* ============================================================
   Whallion — the answer matcher (WhallionMatch)

   Decides what a typed answer is, for one prompt:

     answer    a listed answer (or a small typo of exactly one)
     spell     close to an answer but not close enough, or between
               two answers: the page asks "Check your spelling?"
     which     a vague word the prompt lists ("Korea"): "Which one?"
     not       a known wrong answer: 0 points, not logged
     unlisted  anything else: 0 points, logged for review
     letter    on a letter prompt ("... starting with B"), something
               that isn't listed and doesn't start with that letter:
               0 points, not logged
     blank     nothing typed

   The server uses this exact file (supabase/functions/_shared,
   copied by tools/sync-backend.js), so the browser demo and the
   real scoring always agree. It holds no answers: the bank stays
   private on the server.

   Rules (WHALLION-PLAN.md, "Matching an answer"):
   - A key ignores capitals, accents, punctuation, spaces, a leading
     "the/a/an" and a plural last word.
   - A typo is allowed by the listed key's length: none up to 4
     letters, 1 for 5–8, 2 for 9 or more (a swap counts as one).
   - Closest keys within their allowance, all one entry: accepted.
     Within the allowance plus one but not accepted: "spell".
   ============================================================ */

(function (root) {
    'use strict';

    const TIERS = [
        { name: 'Minnow', points: 10, mark: '\u{1F41F}' },
        { name: 'Clownfish', points: 20, mark: '\u{1F420}' },
        { name: 'Dolphin', points: 35, mark: '\u{1F42C}' },
        { name: 'Orca', points: 50, mark: '\u{1F433}' },
        { name: 'Blue Whale', points: 75, mark: '\u{1F40B}' },
        { name: 'Whallion', points: 100, mark: '\u{1F531}' }
    ];

    /* the last word, made singular */
    function singular(w) {
        if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + 'y';
        if (w.length > 4 && /oes$/.test(w)) return w.slice(0, -2);
        if (/(ch|sh|x|z|ss)es$/.test(w)) return w.slice(0, -2);
        if (w.length > 3 && /s$/.test(w) && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
        return w;
    }

    function key(text) {
        let t = String(text == null ? '' : text).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
            .replace(/&/g, ' and ').replace(/['‘’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
        t = t.replace(/^(the|a|an) /, '');
        if (!t) return '';
        const words = t.split(' ');
        words[words.length - 1] = singular(words[words.length - 1]);
        return words.join('');
    }

    /* the letters a text can be said to start with: its first letter,
       and its key's (so "The Gambia" starts with T and with G) */
    function initials(text) {
        const out = [];
        const raw = String(text == null ? '' : text).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z]/);
        if (raw) out.push(raw[0]);
        const k = key(text).charAt(0);
        if (/[a-z]/.test(k) && out.indexOf(k) < 0) out.push(k);
        return out;
    }

    /* a person's name starts with its first name's letter or its last name's
       ("Ann Bell": A or B). Jr., Sr. and Roman numerals aren't last names
       ("Carl III" is only C) */
    const SUFFIX = /^(jr|sr|i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii)$/;
    function nameInitials(text) {
        const out = initials(text);
        const words = String(text == null ? '' : text).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
            .replace(/['‘’`]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
        while (words.length > 1 && SUFFIX.test(words[words.length - 1])) words.pop();
        if (words.length > 1) {
            const c = words[words.length - 1].charAt(0);
            if (/[a-z]/.test(c) && out.indexOf(c) < 0) out.push(c);
        }
        return out;
    }

    /* Damerau-Levenshtein (adjacent swaps count as one edit); stops
       early and returns max + 1 once the distance must exceed max */
    function distance(a, b, max) {
        if (Math.abs(a.length - b.length) > max) return max + 1;
        let prev2 = null, prev = [];
        for (let j = 0; j <= b.length; j++) prev.push(j);
        for (let i = 1; i <= a.length; i++) {
            const row = [i];
            let low = i;
            for (let j = 1; j <= b.length; j++) {
                let v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
                if (prev2 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
                row.push(v);
                if (v < low) low = v;
            }
            if (low > max) return max + 1;
            prev2 = prev;
            prev = row;
        }
        return prev[b.length];
    }

    function allowance(length) { return length <= 4 ? 0 : length <= 8 ? 1 : 2; }

    /* prompt: { answers: [{ id, name, aliases }], which: [word], not: [word], letter?: 'B', names?: true }
       names: the answers are people, so a first or last name can start with the letter.
       The first entry to claim a key keeps it; the bank checker refuses
       banks where two entries share one. */
    function index(prompt) {
        const keys = new Map();
        function put(text, value) {
            const k = key(text);
            if (k && !keys.has(k)) keys.set(k, value);
        }
        (prompt.answers || []).forEach(function (a) {
            const value = { kind: 'answer', id: a.id, entry: 'a' + a.id };
            put(a.name, value);
            (a.aliases || []).forEach(function (n) { put(n, value); });
        });
        (prompt.which || []).forEach(function (w) { put(w, { kind: 'which', entry: 'which' }); });
        (prompt.not || []).forEach(function (w) { put(w, { kind: 'not', entry: 'not' }); });
        return { keys: keys, letter: prompt.letter ? String(prompt.letter).toLowerCase() : null, names: !!prompt.names };
    }

    function result(value, typo) {
        const r = { kind: value.kind };
        if (value.kind === 'answer') r.id = value.id;
        if (typo) r.typo = typo;
        return r;
    }

    /* a letter prompt: what isn't listed and doesn't start with the letter is just the wrong letter
       (on a people prompt, neither the first nor the last name does) */
    function match(ix, text) {
        const r = matchKey(ix, text);
        const starts = ix.names ? nameInitials(text) : initials(text);
        if (ix.letter && (r.kind === 'unlisted' || r.kind === 'spell') && starts.indexOf(ix.letter) < 0) return { kind: 'letter' };
        return r;
    }

    function matchKey(ix, text) {
        const k = key(text);
        if (!k) return { kind: 'blank' };
        const exact = ix.keys.get(k);
        if (exact) return result(exact, 0);

        let best = Infinity, closest = [];
        ix.keys.forEach(function (value, listed) {
            const reach = allowance(listed.length) + 1;
            const d = distance(k, listed, reach);
            if (d > reach) return;
            if (d < best) { best = d; closest = [{ listed: listed, value: value }]; }
            else if (d === best) closest.push({ listed: listed, value: value });
        });
        if (!closest.length) return { kind: 'unlisted' };

        const entries = new Set(closest.map(function (c) { return c.value.entry; }));
        const within = closest.filter(function (c) { return best <= allowance(c.listed.length); });
        if (entries.size === 1 && within.length) return result(within[0].value, best);
        return { kind: 'spell' };
    }

    root.WhallionMatch = { TIERS: TIERS, key: key, initials: initials, nameInitials: nameInitials, distance: distance, allowance: allowance, index: index, match: match };
})(typeof window !== 'undefined' ? window : globalThis);
