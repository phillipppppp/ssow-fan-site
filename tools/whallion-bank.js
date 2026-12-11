/* ============================================================
   Whallion's answer bank: check it, and turn it into SQL.

       node tools/whallion-bank.js check [--pool] [files or folders...]
       node tools/whallion-bank.js sql [--out file] [files or folders...]

   The bank is private: originals/whallion/bank/*.txt, git-ignored
   and never published. This tool is public and holds no answers.
   With no files it reads every .txt in that folder.

   check   refuses what would break a dive (see checkPrompt), and
           lists close pairs (Zambia ~ Gambia) for a person to look
           at. With --pool it also checks there are enough Daily
           prompts for 14 days of 7 different kinds.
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
       use: daily | bank
       prompt: Name a fruit
       note: anything for the reviewer
       minnow: Apple / Apples; Banana      (... clownfish, dolphin, orca,
                                            bluewhale, whallion)
       "!" before an answer: accepted, never shown as an example
       which: Korea = South Korea | North Korea
       not: Hong Kong; Macau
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
const USES = ['daily', 'bank'];
const DAILY_PACKS = ['general', 'ocean'];
const DAILY_MIN_ANSWERS = 40;
/* 14 days of 7: 1 Ocean and 6 General Knowledge a day */
const POOL = { days: 14, total: 98, ocean: 14, general: 84, kinds: 10, kindShare: 0.15 };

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
        if (p.answers.length < DAILY_MIN_ANSWERS) errs.push('a Daily prompt needs at least ' + DAILY_MIN_ANSWERS + ' answers (has ' + p.answers.length + ')');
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

/* enough Daily prompts for 14 days of 7 different kinds */
function checkPool(prompts) {
    const daily = prompts.filter(function (p) { return p.use === 'daily'; });
    const ocean = daily.filter(function (p) { return p.pack === 'ocean'; }).length;
    const general = daily.filter(function (p) { return p.pack === 'general'; }).length;
    const kinds = {};
    daily.forEach(function (p) { kinds[p.kind] = (kinds[p.kind] || 0) + 1; });
    const errs = [];
    if (daily.length < POOL.total) errs.push('the Daily pool has ' + daily.length + ' prompts; ' + POOL.days + ' days need at least ' + POOL.total);
    if (ocean < POOL.ocean) errs.push('Ocean has ' + ocean + ' Daily prompts; ' + POOL.days + ' days need at least ' + POOL.ocean);
    if (general < POOL.general) errs.push('General Knowledge has ' + general + ' Daily prompts; ' + POOL.days + ' days need at least ' + POOL.general);
    if (Object.keys(kinds).length < POOL.kinds) errs.push('the Daily pool has ' + Object.keys(kinds).length + ' kinds; it needs at least ' + POOL.kinds);
    const cap = Math.floor(daily.length * POOL.kindShare);
    Object.keys(kinds).forEach(function (k) {
        if (kinds[k] > cap) errs.push('kind ' + k + ' has ' + kinds[k] + ' Daily prompts, more than 15% of the pool (' + cap + ')');
    });
    const summary = 'Daily pool: ' + daily.length + ' prompts (' + general + ' General Knowledge, ' + ocean + ' Ocean), kinds ' +
        Object.keys(kinds).sort().map(function (k) { return k + ' ' + kinds[k]; }).join(', ');
    return { errs: errs, summary: summary };
}

/* the whole report: { problems, lines } */
function check(prompts, options) {
    options = options || {};
    const seen = new Set();
    const lines = [];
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
        problems += pool.errs.length;
    }
    lines.push(prompts.length + ' prompts, ' + answers + ' answers, ' + problems + ' problems');
    return { problems: problems, lines: lines };
}

/* ---------- SQL ---------- */

function lit(s) { return '\'' + String(s).replace(/'/g, '\'\'') + '\''; }
function arr(list) { return list.length ? 'array[' + list.map(lit).join(', ') + ']::text[]' : '\'{}\'::text[]'; }
function keysOf(a) {
    const out = [];
    [a.name].concat(a.aliases).forEach(function (n) { const k = M.key(n); if (k && out.indexOf(k) < 0) out.push(k); });
    return out;
}

function toSql(prompts) {
    const out = [
        '-- Whallion bank upload, written by tools/whallion-bank.js.',
        '-- PRIVATE: this file holds every answer. Never commit or publish it.',
        '-- Adds and updates; never deletes a count. Gone from the files = retired.',
        'begin;',
        ''
    ];
    out.push('insert into public.wh_prompts (id, pack, kind, use, text) values');
    out.push(prompts.map(function (p) {
        return '    (' + [p.id, p.pack, p.kind, p.use, p.prompt].map(lit).join(', ') + ')';
    }).join(',\n'));
    out.push('on conflict (id) do update set pack = excluded.pack, kind = excluded.kind, use = excluded.use,');
    out.push('    text = excluded.text, retired = false, updated_at = now();');
    out.push('update public.wh_prompts set retired = true, updated_at = now()');
    out.push('    where not retired and id <> all (' + arr(prompts.map(function (p) { return p.id; })) + ');');
    out.push('');
    prompts.forEach(function (p) {
        out.push('-- ' + p.id);
        out.push('insert into public.wh_answers (prompt_id, name, aliases, keys, tier, hidden) values');
        out.push(p.answers.map(function (a) {
            return '    (' + lit(p.id) + ', ' + lit(a.name) + ', ' + arr(a.aliases) + ', ' + arr(keysOf(a)) + ', ' + a.tier + ', ' + (a.hidden ? 'true' : 'false') + ')';
        }).join(',\n'));
        out.push('on conflict (prompt_id, name) do update set aliases = excluded.aliases, keys = excluded.keys,');
        out.push('    tier = excluded.tier, hidden = excluded.hidden, retired = false;');
        out.push('update public.wh_answers set retired = true where prompt_id = ' + lit(p.id) + ' and source = \'bank\' and not retired');
        out.push('    and name <> all (' + arr(p.answers.map(function (a) { return a.name; })) + ');');
        out.push('delete from public.wh_marks where prompt_id = ' + lit(p.id) + ';');
        const marks = [];
        p.which.forEach(function (w) { marks.push('(' + lit(p.id) + ', \'which\', ' + lit(w.word) + ')'); });
        p.not.forEach(function (n) { n.names.forEach(function (x) { marks.push('(' + lit(p.id) + ', \'not\', ' + lit(x) + ')'); }); });
        if (marks.length) out.push('insert into public.wh_marks (prompt_id, kind, word) values ' + marks.join(', ') + ' on conflict do nothing;');
        out.push('');
    });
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
        prompts = readBank(files);
    } catch (e) {
        console.error(e.message);
        return 1;
    }
    const report = check(prompts, { pool: pool || cmd === 'sql' });
    if (cmd === 'check' || report.problems) report.lines.forEach(function (l) { console.log(l); });
    if (report.problems) return 1;
    if (cmd === 'sql') {
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, toSql(prompts));
        console.log('wrote ' + prompts.length + ' prompts to ' + path.relative(ROOT, out));
    }
    return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { TIERS: TIERS, KINDS: KINDS, POOL: POOL, parse: parse, check: check, checkPool: checkPool, closePairs: closePairs, toSql: toSql };
