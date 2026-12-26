/* ============================================================
   Whale World — the music, as notes.

       WorldMusic.harbour(0)     { long: seconds, day: [note, ...], night: [note, ...] }
       WorldMusic.auld()         { long, notes: [note, ...] }     "Auld Lang Syne" for New Year
       a note: { t: seconds from the beginning, i: instrument, m: which note (60 is the middle C), d: how long, v: how loud, 0 to 1,
                 lead: it belongs to the melody, part: which part of the piece }

   The harbour piece is a slow waltz of about four minutes, with a rest
   at its end in which you only hear the water. By day a guitar with a
   flute and a small accordion, by night a music box over long, soft
   notes. Both have a melody of their own, but the same chords at the
   same moments: so one can turn into the other at any time, and in the
   evening you hear a bit of both. number counts how often it has been
   played: the accompaniment is a little different every time, and the
   instruments of the melody take turns.

   CREDITS / LICENSE: the harbour piece was written for this site (CC0,
   like our sounds). "Auld Lang Syne" is a Scottish folk melody from the
   18th century, in the public domain; this arrangement is our own.

   Only sums and lists in here: sound.js plays them, and
   tools/test-world-sound.js reads the notes.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.WorldMusic = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const KEYS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    /* 'F#4' -> 66 */
    function midi(name) { const n = /^([A-G])(#|b)?(\d)$/.exec(name); return 12 * (Number(n[3]) + 1) + KEYS[n[1]] + (n[2] === '#' ? 1 : n[2] === 'b' ? -1 : 0); }
    /* 'A4 D5:2 | -:3' -> bars of [note or null, beats]; without a number a note is one beat long */
    function read(text) {
        return text.trim().split('|').map(function (bar) { return bar.trim().split(/\s+/).map(function (n) { const p = n.split(':'); return [p[0] === '-' ? null : midi(p[0]), Number(p[1] || 1)]; }); });
    }
    function dice(seed) {
        let a = seed * 2654435761 >>> 0;
        return function () { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    }

    /* chords: the bass, and three notes above it that lie close together */
    const CHORDS = {
        D: ['D3', 'A3 D4 F#4'], G: ['G2', 'B3 D4 G4'], A: ['A2', 'A3 C#4 E4'], Bm: ['B2', 'B3 D4 F#4'], 'F#m': ['F#2', 'A3 C#4 F#4'], Em: ['E3', 'B3 E4 G4'], 'D/F#': ['F#2', 'A3 D4 F#4'], A7: ['A2', 'G3 C#4 E4'],
        F: ['F2', 'A3 C4 F4'], C7: ['C3', 'Bb3 C4 E4'], Bb: ['Bb2', 'Bb3 D4 F4'], G_: ['G2', 'B3 D4 G4'], D7: ['D3', 'A3 C4 F#4'], C: ['C3', 'G3 C4 E4']
    };
    const chord = function (name) { const c = CHORDS[name]; return { bass: midi(c[0]), notes: c[1].split(' ').map(midi) }; };

    /* ---------- the harbour ---------- */

    const BEAT = 0.76, BAR = 3 * BEAT, REST = 7;             /* seconds; and so many quiet bars at the end */

    const A = 'D D G D Bm G A A D F#m G D/F# Em A7 D D', B = 'G A F#m Bm G D/F# Em A G A F#m Bm Em A7 D D', C = 'Bm Bm F#m F#m G G D A Bm Bm F#m F#m G Em A A7';
    const DAY = {
        A: 'F#4:2 A4 | D5:2 A4 | B4:2 D5 | A4:3 | B4:2 D5 | D5 B4 G4 | A4:3 | - E4 G4 | F#4:2 A4 | C#5:2 A4 | B4 D5 E5 | F#5:2 D5 | E5 D5 B4 | C#5 B4 A4 | D5:3 | -:3',
        A2: 'F#4 G4 A4 | D5:2 C#5 | B4:2 G4 | A4:3 | B4 C#5 D5 | E5 D5 B4 | C#5:2 B4 | A4:3 | F#5:2 E5 | C#5:2 A4 | D5 B4 G4 | A4:2 F#4 | G4 B4 E5 | E5:2 C#5 | D5:3 | -:3',
        B: 'D5:2 B4 | C#5:2 E5 | F#5:1.5 E5:0.5 C#5 | D5:3 | B4 D5 G5 | F#5:2 D5 | E5:2 D5 | C#5:3 | D5:2 B4 | E5:2 C#5 | A5:2 F#5 | F#5 D5 B4 | G5 E5 B4 | A4 C#5 E5 | D5:3 | -:3',
        C: 'F#4:3 | B4:2 C#5 | A4:3 | F#4:2 A4 | B4:2 A4 | G4:2 B4 | A4:3 | E4:3 | F#4 B4 D5 | D5:2 C#5 | C#5:2 A4 | F#4:3 | B4 D5 G5 | G5 E5 B4 | C#5:2 B4 | A4:3'
    };
    const NIGHT = {
        A: 'A4:3 | D5:2 F#5 | D5:3 | -:1 A4:2 | B4:3 | D5:2 B4 | C#5:3 | -:3 | F#5:3 | E5:2 C#5 | D5:3 | A4:3 | B4:2 E5 | C#5:3 | D5:3 | -:3',
        A2: 'D5:3 | A5:2 F#5 | G5:3 | F#5:3 | D5:2 B4 | D5:3 | E5:3 | -:3 | A5:3 | F#5:2 C#5 | D5:3 | F#5:3 | G5:2 E5 | C#5:3 | D5:3 | -:3',
        B: 'B4:3 | C#5:3 | A4:2 C#5 | D5:3 | G5:3 | F#5:3 | E5:2 B4 | C#5:3 | D5:3 | E5:3 | F#5:2 C#5 | D5:3 | B4:2 G4 | A4:2 C#5 | D5:3 | -:3',
        C: 'F#5:3 | D5:3 | C#5:3 | A4:3 | B4:2 D5 | D5:3 | A4:3 | C#5:3 | D5:2 F#5 | B5:3 | A5:2 F#5 | C#5:3 | D5:2 B4 | G5:2 E5 | E5:3 | -:3'
    };
    /* the parts one after the other: [chords, melodies, who plays the melody by day, and the next time] */
    const PARTS = [[A, 'A', 'flute', 'reed'], [A, 'A2', 'flute', 'string'], [B, 'B', 'reed', 'flute'], [C, 'C', 'string', 'reed'], [B, 'B', 'flute', 'reed'], [A, 'A2', 'reed', 'flute']];
    const LEAD = { flute: 0.5, reed: 0.36, string: 0.8 };

    function harbour(number) {
        const d = dice(1 + (number || 0)), day = [], night = [];
        const soon = function () { return 0.004 + 0.016 * d(); };                    /* nobody plays exactly on the beat */
        let bar = 0;
        const put = function (list, part, beat, i, m, beats, v, lead) { list.push({ t: Math.max(0, (bar * 3 + beat) * BEAT + (lead ? 0 : soon())), i: i, m: m, d: beats * BEAT, v: v * (0.92 + 0.16 * d()), lead: !!lead, part: part }); };

        /* the guitar: the bass on one, then the chord in eighths, not all of them every time */
        const WAYS = [[-1, 0, 1, 2, 1, 0], [-1, null, 1, 2, null, 1], [-1, 0, 2, 1, 2, null], [-1, null, 0, 1, 2, 1]];
        const guitar = function (part, name, soft) {
            const c = chord(name), way = WAYS[Math.floor(d() * WAYS.length)];
            way.forEach(function (n, k) { if (n !== null) put(day, part, k / 2, 'string', n < 0 ? c.bass : c.notes[n], n < 0 ? 2.8 : 1.6, (n < 0 ? 0.72 : k % 2 ? 0.36 : 0.46) * soft); });
        };
        const evening = function (part, names, k) {
            const name = names[k], c = chord(name);
            if (k && names[k - 1] === name) { if (d() < 0.5) put(night, part, 1, 'box', c.notes[2] + 12, 2, 0.26); return; }
            const long = names[k + 1] === name ? 2 : 1;
            c.notes.forEach(function (m) { put(night, part, 0, 'pad', m, 3 * long, 0.2); });
            put(night, part, 0, 'bass', c.bass, 3 * long * 0.9, 0.42);
        };

        ['D', 'G', 'D', 'A7'].forEach(function (name, k, all) { guitar(-1, name, 0.7 + 0.1 * k); evening(-1, all, k); bar++; });
        PARTS.forEach(function (p, part) {
            const names = p[0].split(' '), sun = read(DAY[p[1]]), moon = read(NIGHT[p[1]]), who = p[2 + (number || 0) % 2];
            names.forEach(function (name, k) {
                guitar(part, name, who === 'string' ? 0.72 : 0.9);
                evening(part, names, k);
                let beat = 0;
                sun[k].forEach(function (n) { if (n[0] !== null) put(day, part, beat, who, n[0], n[1] * (who === 'string' ? 1.6 : 0.96), LEAD[who], true); beat += n[1]; });
                beat = 0;
                moon[k].forEach(function (n) { if (n[0] !== null) put(night, part, beat, 'box', n[0] + 12, Math.max(2, n[1]) * 1.3, 0.95, true); beat += n[1]; });
                bar++;
            });
        });
        ['D', 'G', 'A7'].forEach(function (name, k, all) { guitar(PARTS.length, name, 0.7 - 0.12 * k); evening(PARTS.length, all, k); bar++; });
        const last = chord('D');
        [last.bass].concat(last.notes, last.notes[0] + 12).forEach(function (m, k) { put(day, PARTS.length, k * 0.16, 'string', m, 4, 0.4); });
        last.notes.forEach(function (m) { put(night, PARTS.length, 0, 'pad', m, 4, 0.2); });
        put(night, PARTS.length, 0, 'box', 86, 4, 0.7);
        bar += 1 + REST;
        const sort = function (list) { return list.sort(function (a, b) { return a.t - b.t; }); };
        return { long: bar * BAR, day: sort(day), night: sort(night) };
    }

    /* ---------- Auld Lang Syne ----------
       With the sounds of an old game computer. The first time through on its own, then a whole note higher with a second voice and drums. */

    const TEMPO = 116, Q = 60 / TEMPO;
    const TUNE = 'F4:1.5 F4:0.5 F4 A4 | G4:1.5 F4:0.5 G4 A4 | F4:1.5 F4:0.5 A4 C5 | D5:3 D5 | C5:1.5 A4:0.5 A4 F4 | G4:1.5 F4:0.5 G4 A4 | F4:1.5 D4:0.5 D4 C4 | F4:3 D5'
        + ' | C5:1.5 A4:0.5 A4 F4 | G4:1.5 F4:0.5 G4 D5 | C5:1.5 A4:0.5 A4 C5 | D5:3 D5 | C5:1.5 A4:0.5 A4 F4 | G4:1.5 F4:0.5 G4 A4 | F4:1.5 D4:0.5 D4 C4 | F4:3 -';
    /* a voice below the tune, always with a note of the chord */
    const SECOND = 'C4:2 C4 F4 | E4:2 E4 E4 | C4:2 F4 A4 | Bb4:3 Bb4 | A4:2 F4 C4 | E4:2 E4 E4 | D4:2 Bb3 Bb3 | C4:3 Bb4'
        + ' | A4:2 F4 C4 | E4:2 E4 Bb4 | A4:2 F4 A4 | Bb4:3 Bb4 | A4:2 F4 C4 | E4:2 E4 E4 | D4:2 Bb3 Bb3 | A3:3 -';
    const UNDER = 'F F|C7 C7|F F|Bb Bb|F F|C7 C7|Bb C7|F F|F F|C7 C7|F F|Bb Bb|F F|C7 C7|Bb C7|F F'.split('|').map(function (b) { return b.split(' '); });

    function auld() {
        const notes = [];
        let at = 0;                                                                  /* in beats */
        const put = function (beat, i, m, beats, v, lead) { notes.push({ t: (at + beat) * Q, i: i, m: m, d: beats * Q, v: v, lead: !!lead, part: 0 }); };
        const round = function (up, full) {
            const tune = read(TUNE), second = read(SECOND);
            for (let bar = 0; bar < 16; bar++) {
                const chorus = bar > 7;
                let beat = 0;
                tune[bar].forEach(function (n) { if (n[0] !== null) put(beat, 'pulse', n[0] + up + 12, n[1] * 0.9, 0.4, true); beat += n[1]; });
                beat = 0;
                if (full || chorus) second[bar].forEach(function (n) { if (n[0] !== null) put(beat, 'soft', n[0] + up + 12, n[1] * 0.88, 0.2); beat += n[1]; });
                UNDER[bar].forEach(function (name, half) {
                    const c = chord(name), b = half * 2;
                    put(b, 'tri', c.bass + up, 0.85, 0.55);
                    put(b + 1, 'tri', c.notes[half ? 0 : 1] + up, 0.4, 0.3);
                    if (full) { [0, 0.5, 1, 1.5].forEach(function (k, n) { put(b + k, 'soft', c.notes[n % 3] + up + (n === 3 ? 12 : 0), 0.3, 0.09); }); }
                    else c.notes.forEach(function (m) { put(b + 1, 'soft', m + up, 0.3, 0.075); });
                    if (full || chorus) { put(b, 'kick', 60, 0.3, 0.42); put(b + 1, 'snare', 60, 0.3, 0.4); }
                    put(b + 0.5, 'hat', 60, 0.1, 0.3); put(b + 1.5, 'hat', 60, 0.1, 0.4);
                });
                if (full && (bar % 4 === 3)) [0, 0.5, 1, 1.5].forEach(function (k, n) { put(1 + k, 'box', chord(UNDER[bar][0]).notes[n % 3] + up + (n === 3 ? 36 : 24), 1, 0.24); });
                at += 4;
            }
        };
        put(0, 'pulse', 72, 0.9, 0.4, true); at += 1;                                /* "Should ..." */
        round(0, false);
        /* one beat before the second time leads up to the new key */
        at -= 1; put(0, 'pulse', 74, 0.9, 0.4, true); at += 1;
        round(2, true);
        /* and a last "for auld lang syne", slower and slower */
        at -= 1;
        put(0, 'pulse', 83, 0.95, 0.38, true); at += 1;
        [['F4', 1.9, 'Bb'], ['D4', 0.7, null], ['D4', 1.5, 'C7'], ['C4', 1.7, null]].forEach(function (n) {
            put(0, 'pulse', midi(n[0]) + 14, n[1] * 0.92, 0.38, true);
            if (n[2]) { const c = chord(n[2]); put(0, 'tri', c.bass + 2, n[1], 0.5); c.notes.forEach(function (m) { put(0, 'soft', m + 2, n[1] * 1.3, 0.12); }); }
            at += n[1];
        });
        const end = chord('G');
        put(0, 'pulse', 79, 4, 0.36, true); put(0, 'tri', end.bass, 4, 0.55); put(0, 'kick', 60, 0.3, 0.5);
        end.notes.forEach(function (m, k) { put(0, 'soft', m + 12, 4, 0.14); put(0.25 * k, 'box', m + 24, 3, 0.3); });
        put(0.75, 'box', 91, 3, 0.3);
        at += 5;
        return { long: at * Q, notes: notes.sort(function (a, b) { return a.t - b.t; }) };
    }

    return { BEAT: BEAT, BAR: BAR, Q: Q, midi: midi, read: read, chord: chord, harbour: harbour, auld: auld, SCORE: { A: A, B: B, C: C, DAY: DAY, NIGHT: NIGHT, TUNE: TUNE, SECOND: SECOND, UNDER: UNDER } };
});
