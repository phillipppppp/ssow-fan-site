/* ============================================================
   Whallion's answer bank: check it, and turn it into SQL.

       node tools/whallion-bank.js check [--pool] [files or folders...]
       node tools/whallion-bank.js sql [--out file] [files or folders...]

   The bank is private: originals/whallion/bank/*.txt, git-ignored
   and never published. This tool is public and holds no answers.
   With no files it reads every .txt in that folder.

   check   refuses what would break a dive (see checkPrompt), and
           lists close pairs (Zambia ~ Gambia) for a person to look
           at. With --pool it also plays wh_new_day's picker out: a Daily
           pool under 14 days is refused, under 60 days is a warning.
   Letter variations: every master list also makes "starting with"
   prompts, one per easy letter (A B C D E F G H K L M N P R S T W;
   never I J O Q U V X Y Z), cut from its checked answers (see
   expand). A letter needs 20+ answers, 2+ of them Dolphin or
   commoner. With 30+ it can be a Daily if its master is; 20 to 29
   is for Unlimited and the packs. A day or a dive has at most one
   letter prompt (the database's pickers; simulate plays it out). A letter where over 30% of the
   answers only start with it through "The/A/An" makes none. Tiers
   are worked out again inside the letter, from the starting
   shares, and an answer never gets rarer than on its master.
   sql     checks first, then writes originals/whallion/out/bank.sql:
           upserts that add prompts and answers and update their
           text, tiers and aliases. Counts are never touched. An
           answer that's gone from the files is retired, not
           deleted, so old dives still read; answers accepted in
           review are kept. Apply it with
             npx supabase@2.119.0 db query --linked -f <file>

   The format (one block per prompt):
       == id
       pack: general | ocean | crypto | ssow
       kind: geography | food | ... (a day never has two of one kind)
       use: daily | bank | source   (source: a list only for combine:,
                never played, makes no letters, left out of the upload
                so a live copy is retired)
       prompt: Name a fruit
       note: anything for the reviewer
       minnow: Apple / Apples; Banana      (... clownfish, dolphin, orca,
                                            bluewhale, whallion)
       "!" before an answer: accepted, never shown as an example
       which: Korea = South Korea | North Korea
       not: Hong Kong; Macau
       letters: Name a wild cat starting with {L}   (the wording of its
                letter variations; "no" for none; default
                "<prompt> starting with B")
       letter: K   (a hand-written letter prompt: everything in it
                must start with K, an easy letter)
       people: yes (the answers are people: a letter prompt takes a
                person whose first OR last name starts with the
                letter, by every name, and the matcher accepts an
                unlisted name either way; Jr. and III aren't names)
       combine: fruit +1; vegetable +2   (every answer of those lists,
                each that many tiers rarer; its own tier lines win)
       theme: philippines   (a theme that isn't a pack: the list and its
                letter variations are kept for that theme's day, Sunday,
                and never come on another day's Daily)
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
require('../whallion-match.js');
const M = globalThis.WhallionMatch;

const ROOT = path.join(__dirname, '..');
const BANK_DIR = path.join(ROOT, 'originals', 'whallion', 'bank');
const OUT = path.join(ROOT, 'originals', 'whallion', 'out', 'bank.sql');

const TIERS = ['minnow', 'clownfish', 'dolphin', 'orca', 'bluewhale', 'whallion'];
const KINDS = ['geography', 'food', 'animals', 'nature', 'science', 'space', 'music', 'sports', 'home',
    'people', 'words', 'culture', 'transport', 'crypto', 'ssow'];
const PACKS = ['general', 'ocean', 'crypto', 'ssow'];
const USES = ['daily', 'bank', 'source'];
const DAILY_PACKS = ['general', 'ocean'];
/* themes that aren't packs (the bank's "theme:" line), and the theme of each weekday
   (1 Monday .. 7 Sunday, the UTC day), as wh_new_day has them */
const THEMES = ['philippines'];
const WEEK = { 1: 'ocean', 3: 'crypto', 5: 'ssow', 7: 'philippines' };
const SSOW_MIN = 30;   // SSoW Day takes only SSoW lists with this many answers (the owner's floor)
const DAY_NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DAILY_MIN_ANSWERS = 40;
/* a letter prompt is a slice of a checked list. A Daily one needs 30+ answers so it's never
   too hard or random (the owner, 2026-12-11); smaller ones go to Unlimited and the packs */
const LETTER = { daily: 30, bank: 20, easy: 2, articles: 0.3 };
/* only easy letters with lots of answers, never the hard ones (the owner, 2026-12-12) */
const EASY_LETTERS = 'abcdefghklmnprstw';
/* days of 1 Ocean + 6 General, 7 different kinds: refused under min, a warning under target */
const POOL = { min: 14, target: 60 };
/* starting shares and tier cut-offs: the same numbers as wh_start_share and wh_answer_tier */
const START_SHARE = [0.20, 0.08, 0.035, 0.015, 0.006, 0.002];
const CUTS = [0.126, 0.053, 0.023, 0.0095, 0.0035];

/* ---------- reading ---------- */

function parse(text, file) {
    const out = [];
    let p = null;
    const where = function (i) { return (file ? path.basename(file) + ' ' : '') + 'line ' + (i + 1); };
    text.split(/\r?\n/).forEach(function (line, i) {
        if (/^\s*(#|$)/.test(line)) return;
        let m = line.match(/^==\s*(\S+)\s*$/);
        if (m) {
            p = { id: m[1], file: file || null, notes: [], answers: [], which: [], not: [], bad: [] };
            out.push(p);
            return;
        }
        if (!p) throw new Error('text before the first prompt (' + where(i) + ')');
        m = line.match(/^([a-z]+):\s*(.*)$/);
        if (!m) { p.bad.push('can’t read ' + where(i) + ': ' + line.trim().slice(0, 40)); return; }
        const k = m[1], v = m[2].trim();
        if (k === 'pack' || k === 'use' || k === 'prompt' || k === 'kind') { p[k] = v; return; }
        if (k === 'note') { p.notes.push(v); return; }
        if (k === 'letters') { p.letters = v; return; }
        if (k === 'people') {
            if (/^(yes|no)$/.test(v)) p.names = v === 'yes';
            else p.bad.push('people: takes yes or no (' + where(i) + ')');
            return;
        }
        if (k === 'combine') {
            p.combine = [];
            v.split(';').map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (it) {
                const c = it.match(/^([a-z0-9][a-z0-9-]*)(?:\s*\+\s*([0-5]))?$/);
                if (c) p.combine.push({ id: c[1], shift: c[2] ? Number(c[2]) : 0 });
                else p.bad.push('combine: takes "list-id +shift" items (' + where(i) + '): ' + it);
            });
            return;
        }
        if (k === 'theme') {
            if (THEMES.indexOf(v) >= 0) p.theme = v;
            else p.bad.push('theme: takes ' + THEMES.join(' or ') + ' (' + where(i) + ')');
            return;
        }
        if (k === 'letter') {
            if (/^[a-z]$/i.test(v)) p.letter = v.toLowerCase();
            else p.bad.push('letter: takes one letter (' + where(i) + ')');
            return;
        }
        const items = v.split(';').map(function (x) { return x.trim(); }).filter(Boolean);
        const tier = TIERS.indexOf(k);
        if (tier >= 0) {
            items.forEach(function (it) {
                const hidden = it.charAt(0) === '!';
                const names = it.replace(/^!\s*/, '').split(' / ').map(function (x) { return x.trim(); }).filter(Boolean);
                if (!names.length) { p.bad.push('an empty answer (' + where(i) + ')'); return; }
                p.answers.push({ name: names[0], aliases: names.slice(1), tier: tier + 1, hidden: hidden });
            });
            return;
        }
        if (k === 'which') {
            items.forEach(function (it) {
                const parts = it.split('=');
                p.which.push({ word: parts[0].trim(), targets: parts[1] ? parts[1].split('|').map(function (x) { return x.trim(); }).filter(Boolean) : [] });
            });
            return;
        }
        if (k === 'not') {
            items.forEach(function (it) { p.not.push({ names: it.split(' / ').map(function (x) { return x.trim(); }).filter(Boolean) }); });
            return;
        }
        p.bad.push('unknown field "' + k + '" (' + where(i) + ')');
    });
    return out;
}

function readBank(args) {
    let files = [];
    const list = args.length ? args : [BANK_DIR];
    list.forEach(function (a) {
        if (fs.statSync(a).isDirectory()) {
            fs.readdirSync(a).filter(function (f) { return /\.txt$/.test(f); }).sort()
                .forEach(function (f) { files.push(path.join(a, f)); });
        } else files.push(a);
    });
    return [].concat.apply([], files.map(function (f) { return parse(fs.readFileSync(f, 'utf8'), f); }));
}

/* ---------- letter variations ---------- */

function startsWith(text, letter) { return M.initials(text).indexOf(letter) >= 0; }
/* on a people list, a first or last name will do ("Ann Bell" starts with A and B) */
function startsAs(p, text, letter) { return (p.names ? M.nameInitials(text) : M.initials(text)).indexOf(letter) >= 0; }

/* tiers inside a slice of a list: each answer's starting share, out of the slice's total.
   Keeping only one letter takes the other answers away, so an answer can only get more
   common, never rarer: a long slice whose shares add up to over 100% keeps its tiers. */
function retier(answers) {
    const total = Math.min(1, answers.reduce(function (x, a) { return x + START_SHARE[a.tier - 1]; }, 0));
    return answers.map(function (a) {
        const s = START_SHARE[a.tier - 1] / total;
        let t = 6;
        for (let i = 0; i < CUTS.length; i++) if (s >= CUTS[i]) { t = i + 1; break; }
        return { name: a.name, aliases: a.aliases, tier: t, hidden: a.hidden };
    });
}

/* the master's answers that start with the letter, by the names that do */
function variation(p, l) {
    const answers = [], renamed = new Map();
    p.answers.forEach(function (a) {
        const all = [a.name].concat(a.aliases);
        // a person stays whole: every name of theirs counts under either initial
        const names = p.names ? (all.some(function (n) { return startsAs(p, n, l); }) ? all : []) : all.filter(function (n) { return startsWith(n, l); });
        if (!names.length) return;
        answers.push({ name: names[0], aliases: names.slice(1), tier: a.tier, hidden: a.hidden });
        renamed.set(a.name, names[0]);
    });
    const easy = answers.filter(function (a) { return a.tier <= 3 && !a.hidden; }).length;
    if (answers.length < LETTER.bank || easy < LETTER.easy) return null;
    // mostly "The ..." titles: a dull prompt ("Name a fairy tale starting with T")
    const viaArticle = p.names ? 0 : answers.filter(function (a) { return [a.name].concat(a.aliases).every(function (n) { return M.key(n).charAt(0) !== l; }); }).length;
    if (viaArticle > LETTER.articles * answers.length) return null;
    const which = [];
    p.which.forEach(function (w) {
        if (!startsAs(p, w.word, l)) return;
        const targets = w.targets.filter(function (t) { return renamed.has(t); }).map(function (t) { return renamed.get(t); });
        if (targets.length) which.push({ word: w.word, targets: targets });
    });
    const not = [];
    p.not.forEach(function (n) {
        const names = n.names.filter(function (x) { return startsAs(p, x, l); });
        if (names.length) not.push({ names: names });
    });
    const L = l.toUpperCase();
    return {
        id: p.id + '-' + l, file: p.file, from: p.id, notes: ['Letter ' + L + ' of ' + p.id + ', cut from its answers.'],
        answers: retier(answers), which: which, not: not, bad: [],
        pack: p.pack, kind: p.kind, use: p.use === 'daily' && answers.length >= LETTER.daily ? 'daily' : 'bank', letter: l, names: !!p.names, theme: p.theme || null,
        prompt: p.letters ? p.letters.replace(/\{L\}/g, L) : p.prompt + ' starting with ' + L
    };
}

/* a combined prompt (combine: list-id +shift; ...) gets every answer of those lists, each
   that many tiers rarer (a fruit is rarer among all foods than among fruits), capped at
   Whallion. Its own tier lines win and can add answers. An answer in two lists is one
   answer at its commoner tier; an alias that is already another answer, or one of the
   combined prompt's own which and not words, is left out. Only the combined prompt's own
   which and not words count. The lists themselves don't change. */
function combineAll(prompts) {
    const byId = new Map(prompts.map(function (p) { return [p.id, p]; }));
    return prompts.map(function (p) {
        if (!p.combine) return p;
        const q = Object.assign({}, p, { answers: [], bad: p.bad.slice(),
            notes: p.notes.concat(['Combined from ' + p.combine.map(function (c) { return c.id + (c.shift ? ' +' + c.shift : ''); }).join(', ') + '.']) });
        const keys = new Map(), list = [];
        const marked = new Set();
        p.which.forEach(function (w) { marked.add(M.key(w.word)); });
        p.not.forEach(function (n) { n.names.forEach(function (x) { marked.add(M.key(x)); }); });
        function add(a, tier, own) {
            const k = M.key(a.name);
            let e = keys.get(k);
            if (e && own) { q.bad.push('"' + a.name + '" is listed twice'); return; }
            if (!e) { e = { name: a.name, aliases: [], tier: tier, hidden: a.hidden, own: own }; if (k) keys.set(k, e); list.push(e); }
            else if (!e.own) { e.tier = Math.min(e.tier, tier); e.hidden = e.hidden && a.hidden; }
            a.aliases.forEach(function (n) {
                const ak = M.key(n);
                if (!own && marked.has(ak)) return;
                if (!ak || keys.has(ak)) { if (own && ak && keys.get(ak) !== e) q.bad.push('"' + n + '" is already an answer'); return; }
                keys.set(ak, e); e.aliases.push(n);
            });
        }
        p.answers.forEach(function (a) { add(a, a.tier, true); });
        p.combine.forEach(function (c) {
            const src = byId.get(c.id);
            if (!src) { q.bad.push('combine: unknown list ' + c.id); return; }
            if (src.combine) { q.bad.push('combine: ' + c.id + ' is itself combined'); return; }
            src.answers.forEach(function (a) { add(a, Math.min(6, a.tier + c.shift), false); });
        });
        q.answers = list.map(function (e) { return { name: e.name, aliases: e.aliases, tier: e.tier, hidden: e.hidden }; });
        return q;
    });
}

/* the bank as played: the prompts (combined ones filled in), then every letter variation of each master list */
function expand(prompts) {
    prompts = combineAll(prompts);
    const out = prompts.slice();
    prompts.forEach(function (p) {
        if (p.letter || p.letters === 'no' || p.use === 'source') return;
        EASY_LETTERS.split('').forEach(function (l) { const v = variation(p, l); if (v) out.push(v); });
    });
    return out;
}

/* ---------- checking ---------- */

/* problems with one prompt; seen = ids met so far */
function checkPrompt(p, seen) {
    const errs = p.bad.slice();
    if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(p.id)) errs.push('bad id (lower-case letters, digits and -)');
    if (seen.has(p.id)) errs.push('duplicate id: two prompts are called ' + p.id);
    seen.add(p.id);
    if (KINDS.indexOf(p.kind) < 0) errs.push('missing or unknown kind' + (p.kind ? ' ' + p.kind : ''));
    if (PACKS.indexOf(p.pack) < 0) errs.push('missing or unknown pack' + (p.pack ? ' ' + p.pack : ''));
    if (USES.indexOf(p.use) < 0) errs.push('missing or unknown use' + (p.use ? ' ' + p.use : ''));
    if (!p.prompt) errs.push('missing prompt');
    if (!p.answers.length) errs.push('no answers');
    if (p.use === 'daily') {
        if (DAILY_PACKS.indexOf(p.pack) < 0) errs.push('a Daily prompt must be General Knowledge or Ocean, not ' + p.pack);
        const min = p.letter ? LETTER.daily : DAILY_MIN_ANSWERS;
        if (p.answers.length < min) errs.push('a Daily prompt needs at least ' + min + ' answers (has ' + p.answers.length + ')');
    }
    if (p.letter) {
        if (EASY_LETTERS.indexOf(p.letter) < 0) errs.push('letter: ' + p.letter.toUpperCase() + ' is a hard letter; letter prompts use only ' + EASY_LETTERS.toUpperCase().split('').join(' '));
        const off = [];
        // a person counts when any of their names starts right (every name of theirs is kept)
        p.answers.forEach(function (a) {
            const all = [a.name].concat(a.aliases);
            if (p.names) { if (!all.some(function (n) { return startsAs(p, n, p.letter); })) off.push(a.name); return; }
            all.forEach(function (n) { if (!startsWith(n, p.letter)) off.push(n); });
        });
        p.which.forEach(function (w) { if (!startsAs(p, w.word, p.letter)) off.push(w.word); });
        p.not.forEach(function (n) { n.names.forEach(function (x) { if (!startsAs(p, x, p.letter)) off.push(x); }); });
        if (off.length) errs.push('these don’t start with ' + p.letter.toUpperCase() + ': ' + off.join(', '));
    }

    // every key belongs to one entry: an answer, a which word or a not word
    const owner = new Map();
    const label = function (v) { return v.kind + ' ' + v.name; };
    function claim(text, v) {
        const k = M.key(text);
        if (!k) { errs.push('"' + text + '" has no letters or digits to match'); return; }
        const old = owner.get(k);
        if (old && old.entry !== v.entry) errs.push('"' + text + '" shares the key "' + k + '": it is both ' + label(old) + ' and ' + label(v));
        else if (!old) owner.set(k, v);
    }
    p.answers.forEach(function (a) {
        const v = { kind: 'answer', name: a.name, entry: a };
        [a.name].concat(a.aliases).forEach(function (n) { claim(n, v); });
    });
    p.which.forEach(function (w) { claim(w.word, { kind: 'which', name: w.word, entry: w }); });
    p.not.forEach(function (n) { n.names.forEach(function (x) { claim(x, { kind: 'not', name: n.names[0], entry: n }); }); });

    const names = new Set(p.answers.map(function (a) { return a.name; }));
    p.which.forEach(function (w) {
        w.targets.forEach(function (t) { if (!names.has(t)) errs.push('which ' + w.word + ': "' + t + '" isn’t an answer'); });
    });
    return errs;
}

/* answer pairs a typo could confuse; the page asks "Check your spelling?" between them */
function closePairs(p) {
    const keys = [];
    p.answers.forEach(function (a) { [a.name].concat(a.aliases).forEach(function (n) { const k = M.key(n); if (k) keys.push({ k: k, a: a, n: n }); }); });
    const near = [];
    for (let i = 0; i < keys.length; i++) {
        for (let j = i + 1; j < keys.length; j++) {
            if (keys[i].a === keys[j].a) continue;
            const lim = Math.max(M.allowance(keys[i].k.length), M.allowance(keys[j].k.length));
            if (lim && M.distance(keys[i].k, keys[j].k, lim) <= lim) near.push(keys[i].n + ' ~ ' + keys[j].n);
        }
    }
    return near;
}

/* a prompt of the theme (as wh_new_day takes them): Ocean Day the Daily's Ocean prompts,
   Philippines Day the Daily prompts kept for it, Crypto Day its pack's master lists and
   Daily-sized letter prompts, SSoW Day its pack's master lists with 30+ answers */
function inTheme(p, t) {
    if (p.use === 'source') return false;
    if (t === 'philippines') return p.theme === 'philippines' && p.use === 'daily';
    if (t === 'ocean') return p.pack === 'ocean' && p.use === 'daily' && !p.theme;
    if (t === 'ssow') return p.pack === 'ssow' && !p.theme && !p.letter && p.answers.length >= SSOW_MIN;
    return p.pack === t && !p.theme && (p.use === 'daily' || !p.letter);
}

/* plays wh_new_day's picker on unused prompts (ties by id, not at random), day by day from
   the given weekday (1 Monday .. 7 Sunday, the UTC day; tomorrow's by default): how many
   days get only unused General and Ocean prompts. Monday (Ocean Day) takes 7 Ocean prompts;
   Friday (SSoW Day) up to 3 SSoW lists with 30+ answers and Ocean prompts to 7; Wednesday
   and Sunday take 4 of their theme's (Crypto & Web3, Philippines) and 3 General; a theme
   day is a mixed day if the bank has none of the theme; the other days take
   1 Ocean and 6 General, 7 different kinds. The theme's own prompts aren't counted here (a
   theme that runs out reuses its oldest), and the Philippines prompts are kept for Sundays,
   never in this pool. At most one letter prompt a day: the database lets one in on about
   half the days, at random; here every other day does, and its first General kind takes it. */
function simulate(prompts, start) {
    const pool = prompts.filter(function (p) { return p.use === 'daily' && DAILY_PACKS.indexOf(p.pack) >= 0 && !p.theme; })
        .map(function (p) { return { id: p.id, pack: p.pack, kind: p.kind, letter: p.letter || null, list: p.letter && p.from ? p.from : p.id, used: false }; })
        .sort(function (a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; });
    const has = {};
    Object.keys(WEEK).forEach(function (d) { has[WEEK[d]] = prompts.some(function (p) { return inTheme(p, WEEK[d]); }); });
    const ssowN = Math.min(3, prompts.filter(function (p) { return inTheme(p, 'ssow'); }).length);
    let dow = start || ((new Date().getUTCDay() || 7) % 7) + 1;
    let days = 0, letterDays = 0, maxLetters = 0;
    const log = [];
    for (;;) {
        let letterOk = days % 2 === 0;
        const ok = function (p) { return !p.letter || letterOk; };
        const free = pool.filter(function (p) { return !p.used; });
        const all = {};
        free.forEach(function (p) { all[p.kind] = (all[p.kind] || 0) + 1; });
        const theme = has[WEEK[dow]] ? WEEK[dow] : null;
        const chosen = [], kinds = [];
        const take = function (p) { chosen.push(p); kinds.push(p.kind); if (p.letter) letterOk = false; };
        if (theme === 'ocean' || theme === 'ssow') {
            // Ocean prompts (7, or on SSoW Day the rest after its SSoW lists): kinds the day doesn't
            // have first, a master list before a letter prompt, from the kind with the most unused
            // prompts; never a list and its own letter prompt
            const want = theme === 'ocean' ? 7 : 7 - ssowN;
            for (let i = 0; i < want; i++) {
                const c = free.filter(function (p) {
                    return p.pack === 'ocean' && ok(p) && chosen.indexOf(p) < 0 && !chosen.some(function (x) { return x.list === p.list; });
                }).sort(function (a, b) {
                    return (kinds.indexOf(a.kind) >= 0) - (kinds.indexOf(b.kind) >= 0) || !!a.letter - !!b.letter || all[b.kind] - all[a.kind] || (a.id < b.id ? -1 : 1);
                });
                if (!c.length) break;
                take(c[0]);
            }
            if (chosen.length < want) break;
        } else {
            if (!theme) {
                const ocean = free.filter(function (p) { return p.pack === 'ocean' && !p.letter; }).sort(function (a, b) { return all[b.kind] - all[a.kind]; })[0] ||
                    free.filter(function (p) { return p.pack === 'ocean' && ok(p); }).sort(function (a, b) { return all[b.kind] - all[a.kind]; })[0];
                if (!ocean) break;
                take(ocean);
            }
        // the General kinds with the most unused master lists first (on a theme day, 3 of them)
        const want = theme ? 3 : 7;
        const masters = {}, any = {};
        free.forEach(function (p) {
            if (p.pack !== 'general') return;
            any[p.kind] = (any[p.kind] || 0) + 1;
            if (!p.letter) masters[p.kind] = (masters[p.kind] || 0) + 1;
        });
        Object.keys(any).sort(function (a, b) { return (masters[b] || 0) - (masters[a] || 0) || any[b] - any[a] || (a < b ? -1 : 1); }).forEach(function (k) {
            if (chosen.length >= want || kinds.indexOf(k) >= 0) return;
            const c = free.filter(function (p) { return p.pack === 'general' && p.kind === k; });
            const pick = (letterOk && c.find(function (p) { return p.letter; })) || c.find(function (p) { return !p.letter; });
            if (!pick) return;
            take(pick);
        });
        if (chosen.length < want) break;
        }
        const n = chosen.filter(function (p) { return p.letter; }).length;
        if (n) letterDays++;
        maxLetters = Math.max(maxLetters, n);
        chosen.forEach(function (p) { p.used = true; });
        log.push({ dow: dow, theme: theme, ids: chosen.map(function (p) { return p.id; }) });
        days++;
        dow = (dow % 7) + 1;
    }
    return { days: days, daily: pool.length, ocean: pool.filter(function (p) { return p.pack === 'ocean'; }).length, left: pool.filter(function (p) { return !p.used; }).length,
        letterDays: letterDays, maxLetters: maxLetters, start: log.length ? log[0].dow : dow, log: log };
}

function checkPool(prompts) {
    const sim = simulate(prompts);
    const daily = prompts.filter(function (p) { return p.use === 'daily'; });
    const kinds = {};
    daily.forEach(function (p) { kinds[p.kind] = (kinds[p.kind] || 0) + 1; });
    const errs = [], warns = [];
    const week = ' (theme weeks from ' + DAY_NAMES[sim.start] + ': Monday 7 Ocean; Friday Ocean after its SSoW lists; Wednesday and Sunday 3 General with the theme; other days 1 Ocean + 6 General Knowledge)';
    const big = prompts.filter(function (p) { return inTheme(p, 'ssow'); }).length;
    if (sim.days < POOL.min) errs.push('the Daily pool lasts ' + sim.days + ' days' + week + '; it needs at least ' + POOL.min + ' days');
    else if (sim.days < POOL.target) warns.push('the Daily pool is short of the ' + POOL.target + '-day target (' + sim.days + ' days): add more master lists');
    const kept = THEMES.map(function (t) { return t + ' ' + prompts.filter(function (p) { return p.theme === t && !p.letter && p.use !== 'source'; }).length; }).join(', ');
    const summary = 'Daily pool: ' + daily.length + ' prompts (' + (sim.daily - sim.ocean) + ' General Knowledge, ' + sim.ocean + ' Ocean), lasts ' + sim.days +
        ' days from ' + DAY_NAMES[sim.start] + '; kinds ' + Object.keys(kinds).sort().map(function (k) { return k + ' ' + kinds[k]; }).join(', ') +
        '; kept for theme days: ' + kept + ' lists; SSoW Day: ' + big + (big === 1 ? ' list' : ' lists') + ' with ' + SSOW_MIN + '+ answers';
    return { errs: errs, warns: warns, summary: summary, days: sim.days };
}

/* the whole report: { problems, lines, warnings } */
function check(prompts, options) {
    options = options || {};
    const seen = new Set();
    const lines = [];
    const warnings = [];
    let problems = 0, answers = 0;
    prompts.forEach(function (p) {
        const errs = checkPrompt(p, seen);
        const near = closePairs(p);
        const tiers = [0, 0, 0, 0, 0, 0];
        p.answers.forEach(function (a) { tiers[a.tier - 1]++; });
        answers += p.answers.length;
        lines.push((errs.length ? '!! ' : '   ') + p.id.padEnd(22) + String(p.answers.length).padStart(4) + ' answers  tiers ' + tiers.join('/') +
            (near.length ? '  close: ' + near.join(', ') : ''));
        errs.forEach(function (e) { lines.push('      ' + e); });
        problems += errs.length;
    });
    if (options.pool) {
        const pool = checkPool(prompts);
        lines.push(pool.summary);
        pool.errs.forEach(function (e) { lines.push('!! ' + e); });
        pool.warns.forEach(function (w) { lines.push('~~ ' + w); warnings.push(w); });
        problems += pool.errs.length;
    }
    lines.push(prompts.length + ' prompts, ' + answers + ' answers, ' + problems + ' problems');
    return { problems: problems, lines: lines, warnings: warnings };
}

/* ---------- SQL ---------- */

/* what goes to the database: everything but the source lists (they only feed combine:) */
function playable(prompts) { return prompts.filter(function (p) { return p.use !== 'source'; }); }

function lit(s) { return '\'' + String(s).replace(/'/g, '\'\'') + '\''; }
function arr(list) { return list.length ? 'array[' + list.map(lit).join(', ') + ']::text[]' : '\'{}\'::text[]'; }
function keysOf(a) {
    const out = [];
    [a.name].concat(a.aliases).forEach(function (n) { const k = M.key(n); if (k && out.indexOf(k) < 0) out.push(k); });
    return out;
}

function toSql(prompts) {
    prompts = playable(prompts);
    const out = [
        '-- Whallion bank upload, written by tools/whallion-bank.js.',
        '-- PRIVATE: this file holds every answer. Never commit or publish it.',
        '-- Adds and updates; never deletes a count. Gone from the files = retired.',
        'begin;',
        ''
    ];
    out.push('insert into public.wh_prompts (id, pack, kind, use, text, letter, names) values');
    out.push(prompts.map(function (p) {
        return '    (' + [p.id, p.pack, p.kind, p.use, p.prompt].map(lit).join(', ') + ', ' + (p.letter ? lit(p.letter) : 'null') + ', ' + (p.names ? 'true' : 'false') + ')';
    }).join(',\n'));
    out.push('on conflict (id) do update set pack = excluded.pack, kind = excluded.kind, use = excluded.use,');
    out.push('    text = excluded.text, letter = excluded.letter, names = excluded.names, retired = false, updated_at = now();');
    out.push('update public.wh_prompts set retired = true, updated_at = now()');
    out.push('    where not retired and id <> all (' + arr(prompts.map(function (p) { return p.id; })) + ');');
    out.push('');
    prompts.forEach(function (p) {
        out.push('-- ' + p.id);
        out.push('insert into public.wh_answers (prompt_id, name, aliases, keys, tier, hidden) values');
        out.push(p.answers.map(function (a) {
            return '    (' + lit(p.id) + ', ' + lit(a.name) + ', ' + arr(a.aliases) + ', ' + arr(keysOf(a)) + ', ' + a.tier + ', ' + (a.hidden ? 'true' : 'false') + ')';
        }).join(',\n'));
        // an answer approved on the admin page that the bank now lists becomes the bank's (its count kept)
        out.push('on conflict (prompt_id, name) do update set aliases = excluded.aliases, keys = excluded.keys,');
        out.push('    tier = excluded.tier, hidden = excluded.hidden, retired = false, source = \'bank\';');
        out.push('update public.wh_answers set retired = true where prompt_id = ' + lit(p.id) + ' and source = \'bank\' and not retired');
        out.push('    and name <> all (' + arr(p.answers.map(function (a) { return a.name; })) + ');');
        // the bank's copy wins: an approved answer with a spelling the bank has is retired
        const bankKeys = [];
        p.answers.forEach(function (a) { keysOf(a).forEach(function (k) { if (bankKeys.indexOf(k) < 0) bankKeys.push(k); }); });
        out.push('update public.wh_answers set retired = true where prompt_id = ' + lit(p.id) + ' and source = \'review\' and not retired');
        out.push('    and keys && ' + arr(bankKeys) + ';');
        // only the bank's own words: the "not" words added in review stay
        out.push('delete from public.wh_marks where prompt_id = ' + lit(p.id) + ' and source = \'bank\';');
        const marks = [];
        p.which.forEach(function (w) { marks.push('(' + lit(p.id) + ', \'which\', ' + lit(w.word) + ')'); });
        p.not.forEach(function (n) { n.names.forEach(function (x) { marks.push('(' + lit(p.id) + ', \'not\', ' + lit(x) + ')'); }); });
        if (marks.length) out.push('insert into public.wh_marks (prompt_id, kind, word) values ' + marks.join(', ') + ' on conflict do nothing;');
        out.push('');
    });
    // the theme lines (milestone E keeps them in wh_prompts.theme; a database from before it has no column)
    const themed = {};
    prompts.forEach(function (p) { if (p.theme) (themed[p.theme] = themed[p.theme] || []).push(p.id); });
    const names = Object.keys(themed).sort();
    const value = 'case ' + names.map(function (t) { return 'when id = any (' + arr(themed[t]) + ') then ' + lit(t); }).join(' ') + ' end';
    out.push('do $$ begin');
    out.push('    if exists (select 1 from information_schema.columns where table_schema = \'public\' and table_name = \'wh_prompts\' and column_name = \'theme\') then');
    if (names.length) out.push('        update public.wh_prompts set theme = ' + value + ' where theme is distinct from (' + value + ');');
    else out.push('        update public.wh_prompts set theme = null where theme is not null;');
    out.push('    end if;');
    out.push('end $$;');
    // the size line follows the upload (milestone E stores it per day; a database from before it has no column)
    out.push('do $$ begin');
    out.push('    if exists (select 1 from information_schema.columns where table_schema = \'public\' and table_name = \'wh_days\' and column_name = \'size\') then');
    out.push('        update public.wh_days set size = null where size is not null;');
    out.push('    end if;');
    out.push('end $$;');
    out.push('commit;');
    return out.join('\n') + '\n';
}

/* ---------- the command line ---------- */

function main(argv) {
    const cmd = argv[0];
    const rest = argv.slice(1);
    const pool = rest.indexOf('--pool') >= 0;
    let out = OUT;
    const at = rest.indexOf('--out');
    if (at >= 0) { out = path.resolve(rest[at + 1]); rest.splice(at, 2); }
    const files = rest.filter(function (a) { return a !== '--pool'; });
    if (cmd !== 'check' && cmd !== 'sql') {
        console.error('usage: node tools/whallion-bank.js check [--pool] [files...] | sql [--out file] [files...]');
        return 2;
    }
    let prompts;
    try {
        prompts = expand(readBank(files));
    } catch (e) {
        console.error(e.message);
        return 1;
    }
    const report = check(prompts, { pool: pool || cmd === 'sql' });
    if (cmd === 'check' || report.problems) report.lines.forEach(function (l) { console.log(l); });
    else report.warnings.forEach(function (w) { console.log('~~ ' + w); });
    if (report.problems) return 1;
    if (cmd === 'sql') {
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, toSql(prompts));
        console.log('wrote ' + playable(prompts).length + ' prompts to ' + path.relative(ROOT, out));
    }
    return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { TIERS: TIERS, KINDS: KINDS, THEMES: THEMES, WEEK: WEEK, POOL: POOL, LETTER: LETTER, parse: parse, expand: expand, simulate: simulate, check: check, checkPool: checkPool, closePairs: closePairs, toSql: toSql };
