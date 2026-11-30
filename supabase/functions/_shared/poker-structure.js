/* ============================================================
   PokerStructure — the Cigar Lounge's tournament settings.

   One file for the page AND the dealer (the server loads a copy,
   like poker-engine.js), so both agree on every rule:
     - the presets (Quick, Standard, Deep Stack) and the limits,
     - clean(): what a host may set, and what's wrong with it,
     - build(): the resolved structure — every level's small blind,
       big blind and ante, the level length, breaks, rebuys,
       add-on, late registration and the action timer,
     - autoLevels(): a smooth blind climb worked out from the
       players, the starting chips and a target length (the same
       inputs a blind-structure calculator like PokerSoup's takes),
     - at() / atHand(): which level it is now, from one shared
       start time (online, counted in minutes) or from the hand
       number (practice, counted in hands).

   Pure logic, no DOM. Chips here are always PLAY chips.
   ============================================================ */

(function (root) {
    'use strict';

    /* today's blind list, the same as PokerEngine.LEVELS (a test keeps them equal) */
    const CLASSIC = [
        [10, 20], [15, 30], [25, 50], [50, 100], [75, 150], [100, 200],
        [150, 300], [200, 400], [300, 600], [400, 800], [600, 1200],
        [800, 1600], [1000, 2000], [1500, 3000], [2000, 4000],
        [3000, 6000], [5000, 10000], [8000, 16000], [12000, 24000]
    ];
    /* the simple options: blinds go up every N minutes online, every N hands in practice */
    const SPEED = { turbo: 5, regular: 8, slow: 12 };
    const TARGETS = [30, 45, 60, 90, 120];              /* minutes, for the auto schedule */
    const TURNS_ONLINE = [15, 25, 30, 45, 60];          /* seconds per decision; 25 is today's */
    const TURNS_PRACTICE = [0, 15, 25, 30, 45, 60];     /* practice has no timer unless you want one */
    const BANKS = [0, 30, 60, 120];                     /* extra seconds, once per game */
    const CHIPS = [1000, 1500, 3000, 5000, 10000, 20000];
    const MAX_LEVELS = 40;
    const MAX_PLAYERS = 20;
    const HAND_MIN = 0.5;          /* practice: about 30 s a hand vs the bots */
    const REBUY_MS = 30000;        /* how long a busted player has to press Rebuy */
    const END_SHARE = 20;          /* auto: at the target time the big blind is about 1/20 of all chips */

    const PRESETS = {
        quick: {
            label: 'Quick (Turbo)', chips: 1500, sb: 10, bb: 20, level: 5, practiceLevel: 5, target: 30,
            antes: 'off', anteFrom: 4, breakEvery: 0, breakMin: 5, turn: 15, bank: 0
        },
        standard: {
            label: 'Standard', chips: 3000, sb: 15, bb: 30, level: 10, practiceLevel: 8, target: 60,
            antes: 'bb', anteFrom: 5, breakEvery: 0, breakMin: 5, turn: 30, bank: 30
        },
        deep: {
            label: 'Deep Stack', chips: 10000, sb: 25, bb: 50, level: 12, practiceLevel: 12, target: 120,
            antes: 'bb', anteFrom: 4, breakEvery: 6, breakMin: 5, turn: 30, bank: 60
        }
    };

    /* ---------- small helpers ---------- */

    function fmt(n) { return Number(n).toLocaleString('en-US'); }

    function int(v, def, min, max) {
        let n = Math.round(Number(v));
        if (!Number.isFinite(n)) n = def;
        return Math.min(max, Math.max(min, n));
    }

    function oneOf(v, list, def) {
        const n = Number(v);
        return list.indexOf(n) >= 0 ? n : def;
    }

    function round10(n) { return Math.max(10, Math.round(n / 10) * 10); }

    /* Tidy amounts. Big blinds come from this ladder (every one halves
       into a whole small blind): 2 4 6 8 10 12 16 20 30 40 50 60 80 100
       120 150 200 250 300 400 500 600 800 1,000 … */
    const BB_LADDER = (function () {
        const out = [2, 4, 6, 8, 10, 12, 16];
        const m = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8];
        for (let k = 1; k <= 7; k++) {
            m.forEach(function (x) {
                const v = Math.round(x * Math.pow(10, k));
                if (v > 16 && v % 2 === 0) out.push(v);
            });
        }
        return out.sort(function (a, b) { return a - b; });
    })();
    const ANTE_LADDER = (function () {
        const out = [1, 2, 3, 4, 5];
        const m = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5];
        for (let k = 1; k <= 7; k++) m.forEach(function (x) { out.push(Math.round(x * Math.pow(10, k))); });
        return out.sort(function (a, b) { return a - b; });
    })();

    /* the ladder value closest to x (by ratio) that is above `above` */
    function nearest(ladder, x, above) {
        let best = -1;
        for (let i = 0; i < ladder.length; i++) {
            const v = ladder[i];
            if (v <= above) continue;
            if (best < 0 || Math.abs(Math.log(v / x)) < Math.abs(Math.log(best / x))) best = v;
            if (v > x) break;
        }
        return best > 0 ? best : Math.max(above + 2, Math.round(x / 2) * 2);
    }

    function niceBB(x, above) { return nearest(BB_LADDER, x, above || 0); }
    /* a classic ante: about an eighth of the big blind */
    function niceAnte(bb) { return Math.min(bb, nearest(ANTE_LADDER, bb / 8, 0)); }

    /* "1 h 36 min", "45 min", "4:05" */
    function duration(ms) {
        const min = Math.round(ms / 60000);
        if (min < 60) return min + ' min';
        return Math.floor(min / 60) + ' h' + (min % 60 ? ' ' + (min % 60) + ' min' : '');
    }
    function clock(ms) {
        if (!(ms >= 0) || ms === Infinity) return '—';
        const s = Math.ceil(ms / 1000);
        const h = Math.floor(s / 3600);
        const m = Math.floor((s % 3600) / 60);
        const ss = String(s % 60).padStart(2, '0');
        return h ? h + ':' + String(m).padStart(2, '0') + ':' + ss : m + ':' + ss;
    }

    /* ---------- presets ---------- */

    /* A preset as a full settings object (everything else off). */
    function preset(name, mode) {
        const p = PRESETS[name] || PRESETS.standard;
        const online = mode !== 'practice';
        return clean({
            preset: PRESETS[name] ? name : 'standard',
            chips: p.chips, sb: p.sb, bb: p.bb,
            level: online ? p.level : p.practiceLevel,
            schedule: 'auto', target: p.target, players: 0,
            antes: p.antes, anteFrom: p.anteFrom,
            breakEvery: p.breakEvery, breakMin: p.breakMin,
            rebuys: 0, rebuyChips: p.chips, rebuyLevels: 4, addon: 0,
            late: 0,
            turn: online ? p.turn : 0, bank: online ? p.bank : 0
        }, mode).adv;
    }

    /* "Custom" from the simple options: today's exact blind list, ready to edit */
    function fromSimple(chips, speed, mode) {
        const online = mode !== 'practice';
        return clean({
            preset: 'custom', chips: chips, sb: CLASSIC[0][0], bb: CLASSIC[0][1],
            level: SPEED[speed] || 8, schedule: 'custom', target: 60, players: 0,
            levels: CLASSIC.map(function (l) { return [l[0], l[1], 0]; }),
            antes: 'off', anteFrom: 4, breakEvery: 0, breakMin: 5,
            rebuys: 0, rebuyChips: chips, rebuyLevels: 4, addon: 0, late: 0,
            turn: online ? 25 : 0, bank: 0
        }, mode).adv;
    }

    /* ---------- what a host may set ---------- */

    /* Returns { adv, errors, warnings }. Numbers out of range are pulled
       back into range; things that can't be fixed are errors. The server
       runs this same function, so a page can't sneak in other rules. */
    function clean(raw, mode) {
        const online = mode !== 'practice';
        const r = raw || {};
        const errors = [];
        const warnings = [];
        const a = { v: 1 };
        a.preset = PRESETS[r.preset] ? r.preset : 'custom';
        a.chips = Math.round(int(r.chips, 1500, 200, 100000) / 10) * 10;
        a.schedule = r.schedule === 'custom' ? 'custom' : 'auto';
        a.level = int(r.level, 8, 2, 30);
        a.target = oneOf(r.target, TARGETS, 60);
        a.players = int(r.players, 0, 0, MAX_PLAYERS);
        if (a.players === 1) a.players = 2;

        if (a.schedule === 'custom') {
            const rows = Array.isArray(r.levels) ? r.levels.slice(0, MAX_LEVELS) : [];
            a.levels = rows.map(function (row) {
                const x = Array.isArray(row) ? row : [];
                const bb = int(x[1], 2, 2, 10000000);
                return [int(x[0], Math.floor(bb / 2), 1, 10000000), bb, int(x[2], 0, 0, 10000000)];
            });
            if (!a.levels.length) {
                errors.push('add at least one level to the custom schedule');
                a.levels = [[10, 20, 0]];
            }
            a.sb = a.levels[0][0];
            a.bb = a.levels[0][1];
            a.levels.forEach(function (l, i) {
                if (l[0] > l[1]) errors.push('level ' + (i + 1) + ': the small blind is bigger than the big blind');
                if (l[2] > l[1]) errors.push('level ' + (i + 1) + ': the ante is bigger than the big blind');
                if (i && l[1] < a.levels[i - 1][1]) warnings.push('level ' + (i + 1) + '’s big blind is lower than level ' + i + '’s');
            });
        } else {
            a.bb = int(r.bb, 20, 2, 100000);
            a.sb = int(r.sb, Math.floor(a.bb / 2), 1, 100000);
            if (a.sb > a.bb) errors.push('the small blind can’t be bigger than the big blind');
        }

        a.antes = r.antes === 'classic' || r.antes === 'bb' ? r.antes : 'off';
        a.anteFrom = int(r.anteFrom, 4, 1, MAX_LEVELS);
        a.breakEvery = online ? int(r.breakEvery, 0, 0, 20) : 0;
        if (a.breakEvery === 1) a.breakEvery = 2;
        a.breakMin = int(r.breakMin, 5, 1, 30);
        a.rebuys = int(r.rebuys, 0, 0, 10);
        a.rebuyChips = Math.round(int(r.rebuyChips, a.chips, 100, 100000) / 10) * 10;
        a.rebuyLevels = int(r.rebuyLevels, 4, 1, MAX_LEVELS);
        a.addon = a.rebuys ? Math.round(int(r.addon, 0, 0, 100000) / 10) * 10 : 0;
        if (a.addon && a.addon < 100) a.addon = 100;
        a.late = online ? int(r.late, 0, 0, 20) : 0;
        a.turn = online ? oneOf(r.turn, TURNS_ONLINE, 25) : oneOf(r.turn, TURNS_PRACTICE, 0);
        a.bank = a.turn ? oneOf(r.bank, BANKS, 0) : 0;

        /* the stack against the first big blind */
        const deep = a.chips / a.bb;
        if (a.bb * 10 > a.chips) errors.push('the first big blind can’t be more than a tenth of the starting chips (' + fmt(a.chips / 10) + ' or less)');
        else if (deep < 20) warnings.push('only ' + Math.floor(deep) + ' big blinds to start: a very short, all-in game');
        else if (deep > 500) warnings.push(fmt(Math.floor(deep)) + ' big blinds to start: the first levels will be slow');
        if (a.rebuys && a.rebuyChips > a.chips * 2) warnings.push('a rebuy gives more than twice the starting chips');
        if (a.addon > a.chips * 2) warnings.push('the add-on is more than twice the starting chips');
        return { adv: a, errors: errors, warnings: warnings };
    }

    /* ---------- the blind schedule ---------- */

    /* A smooth climb: from the host's first blinds, the big blind grows by
       one steady ratio so that, when the target time is reached, it is
       about 1/20 of all the chips in play (two players left have about
       ten big blinds each). Then a few more levels, so a game that runs
       long still ends. Every amount is rounded to a tidy chip value. */
    function autoLevels(a, players, mode) {
        const n0 = Math.max(2, Math.min(MAX_PLAYERS, players || 2));
        const perLevel = mode === 'practice' ? a.level * HAND_MIN : a.level;
        const n = Math.max(3, Math.min(30, Math.round(a.target / perLevel)));
        const total = n0 * a.chips;
        const endBB = total / END_SHARE;
        let ratio = Math.pow(Math.max(endBB / a.bb, 1), 1 / (n - 1));
        ratio = Math.min(2.2, Math.max(1.15, ratio));
        const out = [[a.sb, a.bb]];
        let raw = a.bb;
        while (out.length < MAX_LEVELS) {
            raw *= ratio;
            const prev = out[out.length - 1][1];
            const bb = niceBB(raw, prev);
            out.push([bb / 2, bb]);
            if (out.length >= n && bb * 3 >= total) break;
            if (out.length >= n + 10) break;
        }
        return out;
    }

    /* everything the dealer needs, resolved: { levels: [[sb, bb, ante]], ... } */
    function build(a, players, mode) {
        const online = mode !== 'practice';
        const n = Math.max(2, Math.min(MAX_PLAYERS, players || 2));
        const base = a.schedule === 'custom' && a.levels && a.levels.length
            ? a.levels.map(function (l) { return [l[0], l[1], l[2] || 0]; })
            : autoLevels(a, n, mode).map(function (l) { return [l[0], l[1], 0]; });
        const levels = base.map(function (l, i) {
            if (a.antes === 'off' || i < a.anteFrom - 1) return [l[0], l[1], 0];
            const typed = a.schedule === 'custom' && l[2] > 0 ? l[2] : 0;
            const ante = typed || (a.antes === 'bb' ? l[1] : niceAnte(l[1]));
            return [l[0], l[1], Math.min(ante, l[1])];
        });
        return {
            v: 1,
            chips: a.chips,
            players: n,
            levels: levels,
            anteType: a.antes === 'off' ? '' : a.antes,
            levelMs: online ? a.level * 60000 : 0,
            levelHands: online ? 0 : a.level,
            breakEvery: online ? a.breakEvery : 0,
            breakMs: a.breakMin * 60000,
            rebuy: a.rebuys ? { max: a.rebuys, chips: a.rebuyChips, levels: a.rebuyLevels } : null,
            addon: a.rebuys && a.addon ? { chips: a.addon } : null,
            late: online ? a.late : 0,
            turnMs: a.turn * 1000,
            bankMs: a.bank * 1000,
            target: a.schedule === 'auto' ? a.target : 0
        };
    }

    /* today's game as a structure, for showing it the same way (the dealer
       still deals simple tables exactly as before) */
    function simple(chips, speed, mode) {
        const online = mode !== 'practice';
        const per = SPEED[speed] || 8;
        return {
            v: 1, simple: true, chips: chips, players: 0,
            levels: CLASSIC.map(function (l) { return [l[0], l[1], 0]; }),
            anteType: '', levelMs: online ? per * 60000 : 0, levelHands: online ? 0 : per,
            breakEvery: 0, breakMs: 0, rebuy: null, addon: null, late: 0,
            turnMs: online ? 25000 : 0, bankMs: 0, target: 0
        };
    }

    /* Warnings that need the whole schedule (and so the player count). */
    function review(a, players, mode) {
        const S = build(a, players, mode);
        const warnings = [];
        const last = S.levels[S.levels.length - 1];
        const total = S.players * a.chips;
        if (last[1] * END_SHARE < total) {
            warnings.push('the blinds stop rising at ' + fmt(last[0]) + '/' + fmt(last[1]) + ' — with ' + S.players +
                ' players the game could run a long time; add more levels');
        }
        if (a.schedule === 'auto') {
            const perLevel = mode === 'practice' ? a.level * HAND_MIN : a.level;
            const n = Math.max(3, Math.round(a.target / perLevel));
            if (mode !== 'practice' && a.target / a.level < 4) {
                warnings.push('only about ' + Math.max(1, Math.round(a.target / a.level)) + ' levels before the target time — shorter levels give a smoother climb');
            }
            /* every level must go up by at least one tidy step, so very short
               levels in a long game climb faster than the target asks */
            const atTarget = S.levels[Math.min(n, S.levels.length) - 1][1];
            if (atTarget > 2.5 * total / END_SHARE) {
                warnings.push('with ' + (mode === 'practice' ? a.level + '-hand' : a.level + '-minute') +
                    ' levels the blinds reach ' + fmt(atTarget / 2) + '/' + fmt(atTarget) +
                    ' by the target time, so the game will likely end sooner — pick longer levels or more chips');
            }
        }
        if (a.antes !== 'off' && a.anteFrom > S.levels.length) warnings.push('antes start after the last level, so there won’t be any');
        if (S.rebuy && a.rebuyLevels >= S.levels.length) warnings.push('rebuys stay open the whole game');
        return { structure: S, warnings: warnings };
    }

    /* ---------- the clock ---------- */

    /* the timeline in play time (ms): levels with breaks between them */
    function segments(S) {
        const out = [];
        let t = 0;
        const n = S.levels.length;
        for (let i = 0; i < n; i++) {
            out.push({ kind: 'level', index: i, start: t, end: t + S.levelMs });
            t += S.levelMs;
            if (S.breakEvery && (i + 1) % S.breakEvery === 0 && i < n - 1) {
                out.push({ kind: 'break', index: i + 1, start: t, end: t + S.breakMs });
                t += S.breakMs;
            }
        }
        return out;
    }

    /* Where the clock is after `elapsed` ms of play (pauses already taken
       out). index = the level being played, or during a break the one
       coming next — so it is also "how many levels are done". */
    function at(S, elapsed) {
        const seg = segments(S);
        const n = S.levels.length;
        let k = 0;
        while (k < seg.length - 1 && elapsed >= seg[k].end) k++;
        const s = seg[k];
        const lastLevel = s.kind === 'level' && s.index === n - 1;
        let nextBreak = -1;
        for (let j = k + 1; j < seg.length; j++) if (seg[j].kind === 'break') { nextBreak = seg[j].start; break; }
        if (s.kind === 'break') nextBreak = s.start;
        return {
            index: s.index,
            inBreak: s.kind === 'break',
            start: s.start,
            end: lastLevel ? Infinity : s.end,
            nextBreak: nextBreak,
            level: S.levels[Math.min(s.index, n - 1)],
            next: s.kind === 'break' ? S.levels[s.index] : (S.levels[s.index + 1] || null)
        };
    }

    /* practice: levels counted in hands. handNo = hands already dealt. */
    function atHand(S, handNo) {
        const n = S.levels.length;
        const index = Math.min(Math.floor(handNo / S.levelHands), n - 1);
        return {
            index: index,
            inBreak: false,
            handsLeft: index === n - 1 ? Infinity : (index + 1) * S.levelHands - handNo,
            level: S.levels[index],
            next: S.levels[index + 1] || null
        };
    }

    function rebuyOpen(S, index) { return !!(S && S.rebuy && index < S.rebuy.levels); }
    function addonOpen(S, index) { return !!(S && S.addon && S.rebuy && index === S.rebuy.levels); }
    function lateOpen(S, index) { return !!(S && S.late && index < S.late); }

    /* ---------- words ---------- */

    function blindsText(l) {
        return fmt(l[0]) + '/' + fmt(l[1]) + (l[2] ? ' · ante ' + fmt(l[2]) : '');
    }

    /* the settings in a few lines, for the waiting room and link visitors */
    function describe(S, mode) {
        const online = mode !== 'practice';
        const lines = [];
        const unit = online ? Math.round(S.levelMs / 60000) + ' min' : S.levelHands + ' hands';
        lines.push('Starting chips ' + fmt(S.chips) + ' · blinds ' + fmt(S.levels[0][0]) + '/' + fmt(S.levels[0][1]) +
            ', up every ' + unit + (S.simple ? '' : ' · ' + S.levels.length + ' levels'));
        if (S.anteType) {
            const from = S.levels.findIndex(function (l) { return l[2] > 0; });
            if (from >= 0) lines.push((S.anteType === 'bb' ? 'Big-blind ante' : 'Antes') + ' from level ' + (from + 1));
        }
        if (S.breakEvery) lines.push('A ' + Math.round(S.breakMs / 60000) + '-minute break every ' + S.breakEvery + ' levels');
        if (S.rebuy) {
            lines.push('Rebuys: up to ' + S.rebuy.max + ' each, ' + fmt(S.rebuy.chips) + ' play chips, during the first ' +
                (S.rebuy.levels === 1 ? 'level' : S.rebuy.levels + ' levels') +
                (S.addon ? ' · then a ' + fmt(S.addon.chips) + '-chip add-on' : ''));
        }
        if (S.late) lines.push('Late registration until the end of level ' + S.late);
        if (online || S.turnMs) {
            lines.push((S.turnMs ? 'Action timer ' + Math.round(S.turnMs / 1000) + ' s' : 'No action timer') +
                (S.bankMs ? ' + ' + Math.round(S.bankMs / 1000) + ' s time bank' : '') +
                (S.turnMs ? ', then check or fold' : ''));
        }
        return lines;
    }

    /* rows for the level table: levels and breaks with their start times */
    function rows(S, mode) {
        const online = mode !== 'practice';
        if (!online) {
            return S.levels.map(function (l, i) {
                return { kind: 'level', no: i + 1, sb: l[0], bb: l[1], ante: l[2], from: i * S.levelHands + 1, len: S.levelHands };
            });
        }
        return segments(S).map(function (s) {
            if (s.kind === 'break') return { kind: 'break', start: s.start, len: S.breakMs };
            const l = S.levels[s.index];
            return { kind: 'level', no: s.index + 1, sb: l[0], bb: l[1], ante: l[2], start: s.start, len: S.levelMs };
        });
    }

    const api = {
        CLASSIC: CLASSIC, SPEED: SPEED, PRESETS: PRESETS, TARGETS: TARGETS, CHIPS: CHIPS,
        TURNS_ONLINE: TURNS_ONLINE, TURNS_PRACTICE: TURNS_PRACTICE, BANKS: BANKS,
        MAX_LEVELS: MAX_LEVELS, MAX_PLAYERS: MAX_PLAYERS, REBUY_MS: REBUY_MS, HAND_MIN: HAND_MIN,
        BB_LADDER: BB_LADDER,
        preset: preset, fromSimple: fromSimple, clean: clean, build: build, simple: simple, review: review,
        autoLevels: autoLevels, niceBB: niceBB, niceAnte: niceAnte,
        segments: segments, at: at, atHand: atHand,
        rebuyOpen: rebuyOpen, addonOpen: addonOpen, lateOpen: lateOpen,
        describe: describe, rows: rows, blindsText: blindsText, duration: duration, clock: clock, fmt: fmt
    };

    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.PokerStructure = api;
})(typeof window !== 'undefined' ? window : globalThis);
