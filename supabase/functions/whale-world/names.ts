// ============================================================
// Whale World's usernames: which ones are fine, which ones count as
// the same, and what to suggest instead.
//
//   check(raw, reserved)  → { name } tidied up, or { why, says }
//   keys(name)            → { read, look }: two names with the same
//                           `read` or the same `look` count as one.
//                           read: capitals, accents, spaces, and digits
//                           for letters make no difference (D33z).
//                           look: nor do letters that look alike
//                           (a capital i and a small L).
//   ideas(raw, reserved)  → names that are close and allowed; the
//                           database then says which are free
//   says(why, about)      → the reason, in friendly words
//   wait(ms)              → '3 days', '5 hours', '20 minutes'
//
// Rude words: Whallion's filter, as it is (../whallion/names.ts).
// Reserved names: only the owner's own list (table ww_reserved, START
// is what it begins with). A name on it is stopped as a whole, also
// when it is written with look-alikes (Ch4mp) or dressed up with small
// words (The Real Champ). With `inside` the word is stopped in longer
// names too (Mod Mike).
//
// Whether a name is free, and when it may be changed, is decided in
// the database (ww_name_set), not here.
// ============================================================

import { checkName } from '../whallion/names.ts';

export type Reserved = { name: string; inside: boolean };
export type Why = 'short' | 'long' | 'signs' | 'mixed' | 'letter' | 'rude' | 'reserved' | 'taken' | 'close' | 'resting' | 'banned' | 'early' | 'same' | 'many';
export const WHYS: Why[] = ['short', 'long', 'signs', 'mixed', 'letter', 'rude', 'reserved', 'taken', 'close', 'resting', 'banned', 'early', 'same', 'many'];
type About = { name?: string; other?: string; left?: number; whale?: number };

const LEAST = 2, MOST = 16;

export const START: Reserved[] = [
    ...['Admin', 'Administrator', 'Mod', 'Moderator', 'Official', 'Staff'].map((name) => ({ name, inside: true })),
    ...['SSoW', 'Secret Society', 'Whale World', 'Team', 'Support', 'Champ', 'Sir Champ', 'Doc', 'deeznutsron'].map((name) => ({ name, inside: false }))
];

/* ---------- letters ---------- */

/* What may stand in a name, by alphabet. Not in it: letters that only imitate others (small capitals, Lisu, Cherokee), blanks
   that count as letters, and signs. Marks only where an alphabet needs them. */
const ALPHABETS: [string, RegExp][] = [
    ['latin', /[A-Za-z\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u017e\u01a0\u01a1\u01af\u01b0\u0218-\u021b\u1e00-\u1ef9]/u],
    ['cyrillic', /[\u0400-\u0481\u048a-\u04ff]/u],
    ['greek', /[\u0386\u0388-\u03ce\u1f00-\u1fbc\u1fc2-\u1fcc\u1fd0-\u1fdb\u1fe0-\u1fec\u1ff2-\u1ffc]/u],
    ['asian', /[\p{Script=Han}\u3041-\u3096\u30a1-\u30fa\u30fc\uac00-\ud7a3]/u],
    ['thai', /[\u0e01-\u0e3a\u0e40-\u0e4e]/u],
    ['arabic', /[\u0621-\u063a\u0641-\u0652\u067e\u0686\u0698\u06a9\u06af\u06cc]/u],
    ['hebrew', /[\u05d0-\u05ea]/u],
    ['hindi', /[\u0901-\u0939\u093e-\u094d]/u]
];
const OTHER = /[0-9 _.\-]/, GAPS = /[ _.\-]+/g, MARKED = /([\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}])\p{M}+/gu;

/* letters that look like ours */
const TWINS = new Map<string, string>(('АA аa ВB вb ЕE еe З3 з3 ІI іi ЈJ јj КK кk МM мm НH нh ОO оo РP рp СC сc ТT тt УY уy ХX хx ЅS ѕs ЬB ьb гr пn иu бb ҺH һh ӀI ӏl ҮY үy ЄE єe '
    + 'ΑA αa ΒB βb ΕE εe ΖZ ζz ΗH ηn ΙI ιi ΚK κk ΜM μu ΝN νv ΟO οo ΡP ρp ΤT τt ΥY υu ΧX χx ωw ςs σo '
    + 'ŁL łl ĐD đd ÐD ðd ØO øo ĦH ħh ŦT ŧt ıi ĸk ŊN ŋn ÞP þp').split(' ').map((p) => [[...p][0], [...p][1]]));
const DOUBLE: Record<string, string> = { 'ß': 'ss', 'Æ': 'AE', 'æ': 'ae', 'Œ': 'OE', 'œ': 'oe' };
const DIGIT: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g' };

/* the name in plain letters, capitals kept */
function plain(name: string): string {
    return Array.from(name.normalize('NFKD').replace(MARKED, '$1').normalize('NFC'), (c) => TWINS.get(c) ?? DOUBLE[c] ?? c).join('');
}
const digits = (s: string) => s.replace(/[013457-9]/g, (d) => DIGIT[d]);

export function keys(name: string): { read: string; look: string } {
    const all = plain(name).replace(GAPS, '');
    return {
        read: digits(all.toLowerCase()),
        look: Array.from(all, (c) => ('Il1'.includes(c) ? 'l' : c === 'L' ? 'L' : digits(c.toLowerCase()))).join('')
    };
}

function tidy(raw: unknown): string {
    return typeof raw === 'string' ? raw.slice(0, 100).normalize('NFKC').replace(/[ \t]+/g, ' ').trim() : '';
}

/* ---------- reserved names ---------- */

const SMALL = ['the', 'real', 'sir', 'mr', 'mrs', 'ms', 'its', 'im', 'iam', 'true', 'original', 'actual', 'legit', 'verified'];

/* as it looks at a quick glance: i, l and 1 are one sign, rn is an m, vv is a w */
const glance = (s: string) => digits(plain(s).toLowerCase().replace(GAPS, '')).replace(/l/g, 'i').replace(/rn/g, 'm').replace(/vv/g, 'w');
const squeeze = (s: string) => s.replace(/(.)\1+/gu, '$1');
const noNumbers = (s: string) => s.replace(/^[\d _.\-]+(?=.*\p{L})|(?<=\p{L}.*)[\d _.\-]+$/gu, '');
const wordsOf = (name: string) => name.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').split(GAPS).filter(Boolean);

/* the same, or the same with stretched letters */
function meets(word: string, entry: string): boolean {
    return [word, noNumbers(word)].some((w) => {
        const a = glance(w), b = glance(entry);
        return a === b || (a.length > b.length && squeeze(a) === squeeze(b));
    });
}

/* is it made of reserved names and small words, and nothing else? Gives the longest reserved one */
function madeOf(text: string, list: Reserved[], how: (s: string) => string): Reserved | null {
    const parts = [...list.map((r) => ({ is: how(glance(r.name)), entry: r as Reserved | null })), ...SMALL.map((s) => ({ is: how(glance(s)), entry: null }))].filter((p) => p.is);
    const upTo: (Reserved | null | undefined)[] = [null];
    for (let i = 0; i < text.length; i++) {
        if (upTo[i] === undefined) continue;
        for (const p of parts) {
            if (!text.startsWith(p.is, i)) continue;
            const j = i + p.is.length, best = [upTo[i], p.entry, upTo[j]].filter(Boolean).sort((a, b) => b!.name.length - a!.name.length)[0];
            upTo[j] = best ?? null;
        }
    }
    return upTo[text.length] ?? null;
}

export function reserved(name: string, list: Reserved[]): Reserved | null {
    const words = wordsOf(name), whole = list.find((r) => meets(name, r.name)) ?? list.find((r) => r.inside && words.some((w) => meets(w, r.name)));
    if (whole) return whole;
    for (const text of [glance(name), glance(noNumbers(name)), glance(words.map(noNumbers).join(''))]) {
        const r = madeOf(text, list, (s) => s) ?? madeOf(squeeze(text), list, squeeze);
        if (r) return r;
    }
    return null;
}

/* ---------- is it fine? ---------- */

const isRude = (name: string) => [name, plain(name)].some((n) => checkName(n).error === 'Pick a friendlier name.');

/* `free`: a name the owner gives by hand. Only its form is checked. */
export function check(raw: unknown, list: Reserved[], free = false): { name: string } | { why: Why; says: string } {
    const name = tidy(raw), letters = [...name], no = (why: Why, about: About = {}) => ({ why, says: says(why, { name, ...about }) });
    if (letters.length < LEAST) return no('short');
    const used = new Set<string>();
    for (const c of letters) {
        const one = ALPHABETS.find((a) => a[1].test(c));
        if (one) used.add(one[0]);
        else if (!OTHER.test(c)) return no('signs');
    }
    if (letters.length > MOST) return no('long');
    if (!used.size) return no('letter');
    if (used.size > 1 && !(used.size === 2 && used.has('latin') && used.has('asian'))) return no('mixed');
    if (/\p{M}{2}/u.test(name)) return no('signs');
    if (free) return { name };
    if (isRude(name)) return no('rude');
    const r = reserved(name, list);
    return r ? no('reserved', { other: r.name }) : { name };
}

/* ---------- what else? ---------- */

const FIRST = ['Salty', 'Jolly', 'Mighty', 'Sunny', 'Lucky', 'Breezy', 'Cosy', 'Bubbly', 'Misty', 'Golden', 'Happy', 'Sleepy', 'Swift', 'Brave', 'Merry', 'Snowy'];
const LAST = ['Barnacle', 'Anchor', 'Lantern', 'Compass', 'Captain', 'Seashell', 'Lobster', 'Pelican', 'Sailor', 'Skipper', 'Wave', 'Tide', 'Fin', 'Splash', 'Harbour', 'Whale'];
const mix = <T>(all: T[]): T[] => all.map((x) => ({ x, k: Math.random() })).sort((a, b) => a.k - b.k).map((o) => o.x);

const pet = (b: string) => (b.includes(' ') ? 'Super ' + b : /[aiou]$/i.test(b) ? b + 'bo' : /y$/i.test(b) ? b.slice(0, -1) + 'ie' : b + 'y');
const around = (b: string) => [
    ...mix([pet(b), 'Big ' + b, b + ' Jr', 'Captain ' + b, 'Salty ' + b, b + ' Splash']),
    ...mix(['Lil ' + b, 'Ocean ' + b, b + ' Bay', 'Jolly ' + b, b + 'zilla', 'Just ' + b, b + ' of the Sea'])
];
const playful = (b: string) => mix([pet(b), b + 'ito', b + 'zilla', b + 'ster', b + 'ini', b + 'elicious', b + 'oo', 'Lil ' + b, b + ' Fan']);
const counted = (b: string) => mix([7, 8, 11, 21, 42, 77, 88, 99, 100, 101]).map((n) => b + ' ' + n);

/* the longest pieces of a name that is too long */
function shorter(name: string): string[] {
    const words = name.split(' ').filter(Boolean).slice(0, 6), out: string[] = [];
    for (let size = words.length; size > 0; size--) for (let i = 0; i + size <= words.length; i++) out.push(words.slice(i, i + size).join(' '));
    out.push(words.join(''));
    if (words.length === 1) [MOST, 12, 9, 6].forEach((n) => out.push([...name].slice(0, n).join('')));
    return out.filter((s) => [...s].length <= MOST && [...s].length > 2 && !SMALL.includes(s.toLowerCase()));
}

/* with signs or mixed letters: the same name without them */
function clean(name: string): string {
    const letters = Array.from(plain(name.replace(/@/g, 'a').replace(/\$/g, 's').replace(/!/g, '')));
    return tidy(letters.map((c) => (ALPHABETS.some((a) => a[1].test(c)) || OTHER.test(c) ? c : ' ')).join(''));
}

export function ideas(raw: unknown, list: Reserved[]): string[] {
    const given = tidy(raw), wrong = check(given, list), odd = 'why' in wrong && (wrong.why === 'signs' || wrong.why === 'mixed');
    const kept = odd ? clean(given) : given, one = reserved(kept, list);
    let base = kept, all: string[] = [];
    if (one) {
        base = wordsOf(kept).filter((w) => !list.some((r) => meets(w, r.name)) && !SMALL.includes(w.toLowerCase())).join(' ');
        if ([...base].length < LEAST || reserved(base, list)) { base = ''; all = playful(one.name); }
    }
    if (isRude(base)) base = base.split(GAPS).filter((w) => w.length > 1 && !isRude(w)).join(' ');
    const bare = Array.from(base).filter((c) => ALPHABETS.some((a) => a[1].test(c)));
    if (!base) { /* nothing left to build on */ }
    else if (!bare.length) all = /\d/.test(base) ? mix(['Whale', 'Captain', 'Lucky', 'Agent', 'Sailor', 'Skipper']).map((w) => w + ' ' + base.replace(/\D/g, '').slice(0, 7)) : [];
    else if (bare.some((c) => c.charCodeAt(0) > 0x24f)) all = [base, ...counted([...base].slice(0, MOST - 4).join('').trim())];
    else if (base.length === 1) all = mix(['Captain', 'Mister', 'Just', 'Ocean', 'Salty', 'Lucky']).map((w) => w + ' ' + base);
    else {
        const short = base.length > MOST ? shorter(base) : [base];
        all = [...short, ...around(short[0] ?? base), ...short.slice(1).flatMap(around), ...(base.includes(' ') ? base.split(' ').slice(0, 6).filter((w) => w.length > 2).sort((a, b) => b.length - a.length).flatMap(around) : [])];
    }
    if (given === given.toLowerCase() && given !== given.toUpperCase()) all = all.map((x) => x.toLowerCase());
    mix(FIRST).forEach((a, i) => all.push(a + ' ' + mix(LAST)[i]));

    const out: string[] = [], seen = keys(given), taken = new Set([seen.read]);
    for (const x of all) {
        const r = check(x, list), k = keys(x);
        if (out.length === 12) break;
        const words = x.toLowerCase().split(' ');
        if ('why' in r || r.name !== x || taken.has(k.read) || k.look === seen.look || words.some((w, i) => words.some((v, j) => i !== j && v.startsWith(w) && w.length > 2))) continue;       /* not "Splash Splashes" */
        taken.add(k.read);
        out.push(x);
    }
    return out;
}

/* ---------- in words ---------- */

const MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
export function wait(ms: number): string {
    const [n, unit] = ms >= DAY ? [Math.ceil(ms / DAY), 'day'] : ms >= HOUR ? [Math.ceil(ms / HOUR), 'hour'] : [Math.max(1, Math.ceil(ms / MINUTE)), 'minute'];
    return n + ' ' + unit + (n === 1 ? '' : 's');
}

export function says(why: Why, o: About): string {
    const name = '“' + [...(o.name ?? '')].slice(0, MOST).join('') + '”', other = '“' + (o.other ?? '') + '”', left = wait(o.left ?? 0);
    return {
        short: 'A name needs at least 2 characters.',
        long: 'That is a bit long. 16 characters is the most.',
        signs: 'Only letters, numbers, spaces and _ . - fit on a name tag.',
        mixed: 'Please use letters from one alphabet only.',
        letter: 'Please use at least one letter, so nobody takes it for a whale number.',
        rude: 'That one isn’t friendly enough for the town square.',
        reserved: other + ' is kept for the SSoW team.',
        taken: 'Somebody already has the name ' + name + '.',
        close: name + ' looks too much like ' + other + ', and somebody already has that name.',
        resting: 'Somebody was called ' + (o.other ? other : name) + ' until a short while ago. That name is free again in ' + left + '.',
        banned: 'The name ' + name + ' can’t be used here.',
        early: 'You can change your name again in ' + left + '.',
        same: 'That is your name already.',
        many: 'Whale #' + (o.whale ?? 0) + ' has already brought 5 new names to town this month. Please try again later.'
    }[why];
}
