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
export type Why = 'short' | 'long' | 'signs' | 'link' | 'mixed' | 'letter' | 'rude' | 'reserved' | 'taken' | 'close' | 'resting' | 'banned' | 'early' | 'same';
export const WHYS: Why[] = ['short', 'long', 'signs', 'link', 'mixed', 'letter', 'rude', 'reserved', 'taken', 'close', 'resting', 'banned', 'early', 'same'];
type About = { name?: string; other?: string; left?: number };

const LEAST = 2, MOST = 16;

export const START: Reserved[] = [
    ...['Admin', 'Administrator', 'Mod', 'Moderator', 'Official', 'Staff'].map((name) => ({ name, inside: true })),
    ...['SSoW', 'Secret Society', 'Whale World', 'Team', 'Support', 'Owner', 'Founder', 'Dev', 'Champ', 'Sir Champ', 'Doc', 'deeznutsron'].map((name) => ({ name, inside: false }))
];

/* ---------- letters ---------- */

/* What may stand in a name, by alphabet. Not in it: letters that only imitate others (small capitals, Lisu, Cherokee, Cyrillic
   letters nobody writes today, the Asian zero and single strokes), blanks that count as letters, and signs. Marks only where an
   alphabet needs them. Every letter here is one unit long, so 16 letters are 16 for the word filter too. */
const ALPHABETS: [string, RegExp][] = [
    ['latin', /[A-Za-z\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u017e\u01a0\u01a1\u01af\u01b0\u0218-\u021b\u1e00-\u1e99\u1e9e\u1ea0-\u1ef9]/u],
    ['cyrillic', /[\u0400-\u045f\u0490-\u0493\u0496\u0497\u049a\u049b\u04a2\u04a3\u04ae-\u04b3\u04b6\u04b7\u04ba\u04bb\u04c0\u04cf\u04d8\u04d9\u04e2\u04e3\u04e8\u04e9\u04ee\u04ef]/u],
    ['greek', /[\u0386\u0388-\u03ce\u1f00-\u1fbc\u1fc2-\u1fcc\u1fd0-\u1fdb\u1fe0-\u1fec\u1ff2-\u1ffc]/u],
    ['asian', /[\u3005\u3400-\u4dbf\u4e00-\u4e27\u4e29-\u4e35\u4e37-\u4e3e\u4e42-\u4e84\u4e86-\u9fff\u3041-\u3096\u30a1-\u30fa\u30fc\uac00-\ud7a3]/u],
    ['thai', /[\u0e01-\u0e3a\u0e40-\u0e4e]/u],
    ['arabic', /[\u0621-\u063a\u0641-\u0652\u067e\u0686\u0698\u06a9\u06af\u06cc]/u],
    ['hebrew', /[\u05d0-\u05ea]/u],
    ['hindi', /[\u0901-\u0939\u093c\u093e-\u094d]/u]
];
/* in which one is this letter? Some numbers between the Greek ones belong to no letter at all. */
const alphabetOf = (c: string): string | undefined => (/[\p{L}\p{M}]/u.test(c) ? ALPHABETS.find((a) => a[1].test(c))?.[0] : undefined);
/* A letter with its marks. Mostly one, and more only as people write them: in Thai a vowel and then a tone, in Arabic a vowel and the
   doubling, in Hindi the dot, a vowel and the nasal sign. */
const MARKED_LETTER = /\p{L}(?:[\u0e31\u0e34-\u0e39\u0e47][\u0e48-\u0e4c]|[\u064b-\u0650]\u0651|\u093c?[\u093e-\u094c][\u0901-\u0903]|\u093c[\u0901-\u0903\u093e-\u094d]|\p{M})/gu;
/* the long Japanese ー needs a kana before it, and 々 (the same again) a kanji */
const ALONE = /(?<![\u3041-\u3096\u30a1-\u30fc])\u30fc|(?<![\u3400-\u9fff])\u3005/u;
const isLoose = (name: string) => ALONE.test(name) || /\p{M}/u.test(name.replace(MARKED_LETTER, ''));
const OTHER = /[0-9 _.\-]/, GAPS = /[ _.\-]+/g, MARKED = /([\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}])\p{M}+/gu;

/* letters that look like ours */
const TWINS = new Map<string, string>(('АA аa ВB вb ЕE еe З3 з3 ІI іi ЈJ јj КK кk МM мm НH нh ОO оo РP рp СC сc ТT тt УY уy ХX хx ЅS ѕs ЬB ьb гr пn иu бb ҺH һh ӀI ӏl ҮY үy ЄE єe ҚK қk ҢH ңh ҰY ұy ҲX ҳx ӨO өo ҒF ғf ҖЖ җж '
    + 'ΑA αa ΒB βb ΕE εe ΖZ ζz ΗH ηn ΙI ιi ΚK κk ΜM μu ΝN νv ΟO οo ΡP ρp ΤT τt ΥY υu ΧX χx ωw ςs σo '
    + 'ŁL łl ĐD đd ÐD ðd ØO øo ĦH ħh ŦT ŧt ıi ĸk ŊN ŋn ÞP þp').split(' ').map((p) => [[...p][0], [...p][1]]));
const DOUBLE: Record<string, string> = { 'ß': 'ss', 'ẞ': 'SS', 'Æ': 'AE', 'æ': 'ae', 'Œ': 'OE', 'œ': 'oe' };
const DIGIT: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g' };

/* the name in plain letters, capitals kept. The small vowels of Arabic and the dot of Hindi go too: names are the same without them. */
function plain(name: string): string {
    return Array.from(name.normalize('NFKD').replace(MARKED, '$1').replace(/[\u064b-\u0652\u093c]/g, '').normalize('NFC'), (c) => TWINS.get(c) ?? DOUBLE[c] ?? c).join('');
}
/* and those that look alike without looking like ours: kana and kanji, two kinds of ye, a letter typed in two pieces */
const PAIRS: [RegExp, string][] = [['ヘへ', 'ベべ', 'ペぺ', 'ニ二', 'ロ口', 'カ力', 'タ夕', 'エ工', 'ト卜', 'ハ八', 'ー一', 'یي', 'ىي', 'کك'].map((p): [RegExp, string] => [new RegExp(p[0], 'g'), p[1]]),
    [['เเ', 'แ'], ['अा', 'आ'], ['अो', 'ओ'], ['अौ', 'औ'], ['एे', 'ऐ'], ['ँ', 'ं'], ['(.)々', '$1$1']].map(([two, one]): [RegExp, string] => [new RegExp(two, 'g'), one])].flat();
const paired = (s: string) => PAIRS.reduce((t, [from, to]) => t.replace(from, to), s);
/* two letters that look like one */
const joined = (s: string) => s.replace(/rn/g, 'm').replace(/vv/gi, 'w').replace(/c[lI1]/g, 'd');
const digits = (s: string) => s.replace(/[013457-9]/g, (d) => DIGIT[d]);

export function keys(name: string): { read: string; look: string } {
    const bare = paired(name.replace(GAPS, '')), small = plain(bare.toLowerCase().replace(/ς/g, 'σ'));      // small letters first: then Ν and ν are one, whatever they look like
    return {
        read: digits(small),
        look: Array.from(joined(plain(bare)), (c) => ('Il1'.includes(c) ? 'l' : c === 'L' ? 'L' : digits(c.toLowerCase()))).join('')
    };
}

/* One sign can become 18 letters, so it is cut twice. The Thai ำ falls into two pieces and is put together again. */
function tidy(raw: unknown): string {
    return typeof raw === 'string' ? raw.slice(0, 100).normalize('NFKC').slice(0, 100).replace(/\u0e4d([\u0e48-\u0e4b]?)\u0e32/g, '$1\u0e33').replace(/[ \t]+/g, ' ').trim() : '';
}

/* ---------- reserved names ---------- */

const SMALL = ['the', 'real', 'sir', 'mr', 'mrs', 'ms', 'its', 'im', 'iam', 'true', 'original', 'actual', 'legit', 'verified'];

/* as it looks at a quick glance: i, l and 1 are one sign, rn is an m, vv is a w */
const glance = (s: string) => digits(plain(s).replace(GAPS, '').toLowerCase()).replace(/l/g, 'i').replace(/rn/g, 'm').replace(/vv/g, 'w');
/* without stretched letters (Staaaff). A mood is no stretched mod. */
const squeeze = (s: string) => s.replace(/mood/g, 'mo|od').replace(/(.)\1+/gu, '$1');
const noNumbers = (s: string) => s.replace(/^[\d _.\-]+(?=.*\p{L})|(?<=\p{L}.*)[\d _.\-]+$/gu, '');
/* The words of a name. Two can be written as one: ModMike, ADMINMike, ADMINmike, Admin7Mike, Mod鯨. Capitals before small letters
   can be cut in two ways, so there are two lists. */
function splits(name: string): string[][] {
    const apart = name.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').replace(/(?<=\p{Script=Latin})(?=[^\p{Script=Latin}\d _.\-])|(?<=[^\p{Script=Latin}\d _.\-])(?=\p{Script=Latin})/gu, ' ')
        .replace(/(?<=\p{L})(?:\d{2,}(?=\p{L})|\d(?=\p{Lu}))/gu, ' ');
    return [apart.replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2'), apart.replace(/(\p{Lu}{3,})(\p{Ll})/gu, '$1 $2')].map((s) => s.split(GAPS).filter(Boolean));
}

/* Russian and Greek letters by their sound: Админ and Αδμίν are Admin */
const SOUND = new Map<string, string>(('аa бb вv гg дd еe зz иi кk лl мm нn оo пp рr сs тt уu фf цc чch шsh ыi эe '
    + 'αa βv γg δd εe ζz ηi θth ιi κk λl μm νn ξx οo πp ρr σs ςs τt υy φf χch ψps ωo').split(' ').map((p) => [p[0], p.slice(1)]));
/* everything a word can look or sound like */
function looks(word: string): string[] {
    return [word, noNumbers(word)].flatMap((w) => { const small = w.toLowerCase(); return [w, small, Array.from(small.normalize('NFKD').replace(MARKED, '$1').normalize('NFC'), (c) => SOUND.get(c) ?? c).join('')]; }).map(glance);
}
/* a word that is stopped in longer names is stopped in the plural too (Mods) */
const forms = (r: Reserved) => { const one = glance(r.name); return r.inside ? [one, one + 's'] : [one]; };
/* the same, or the same with stretched letters */
const fits = (all: string[], entry: string[]) => entry.some((e) => all.some((a) => a === e || (a.length > e.length && squeeze(a) === squeeze(e))));
/* one, two or more words in a row, written as one: M.o.d Mike */
const inARow = (words: string[]) => words.flatMap((_, i) => words.slice(i).map((_, j) => words.slice(i, i + j + 1).join('')));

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

/* cl can be meant as a d (aclmin) */
export const reserved = (name: string, list: Reserved[]): Reserved | null => reservedIn(name, list) ?? (/c[lI1]/.test(name) ? reservedIn(name.replace(/c[lI1]/g, 'd'), list) : null);
function reservedIn(name: string, list: Reserved[]): Reserved | null {
    const ways = splits(name), all = looks(name), parts = [...new Set([name.split(GAPS).filter(Boolean), ...ways].flatMap(inARow))].map(looks);
    const whole = list.find((r) => fits(all, forms(r))) ?? list.find((r) => { const entry = forms(r); return r.inside && parts.some((p) => fits(p, entry)); });
    if (whole) return whole;
    for (const text of [glance(name), glance(noNumbers(name)), ...ways.map((words) => glance(words.map(noNumbers).join('')))]) {
        const r = madeOf(text, list, (s) => s) ?? madeOf(squeeze(text), list, squeeze);
        if (r) return r;
    }
    return null;
}

/* ---------- is it fine? ---------- */

/* The filter only reads 16 letters, and some letters are two in plain ones (æ): then piece by piece. Also with i for l and the
   other way round (Shlt), but in a word of capitals an I is an I (ANAIS). */
function isRude(name: string): boolean {
    const p = plain(name);
    return [...new Set([name, p, p.replace(/(?<![iIl])l(?![iIl])/g, 'i'), p.replace(/[^ _.\-]+/g, (w) => (/^[^\p{Ll}]{2,}$/u.test(w) ? w : w.replace(/I/g, 'l')))])].some((n) => {
        for (let i = 0; i === 0 || i + MOST <= n.length; i++) if (checkName(n.slice(i, i + MOST)).error === 'Pick a friendlier name.') return true;
        return false;
    });
}

/* ssow-claim.xyz, deez.eth, 0x7a5e1b: the name stands above the whale and before every message in the chat */
const LINK = /[\p{L}\p{N}]\.\p{L}[\p{L}\p{M}\p{N}]|^0x[0-9a-f]{4,}/iu;
/* and with blanks or words for the dot: evil .xyz, evil dot com, www evil com, discord gg x7Kq, bit ly 3xYz */
const ENDS = '(?:com|net|org|xyz|io|gg|eth|sol|app|link|info|site|online|shop|store|finance)(?![\\p{L}\\p{N}])', GAP = '[ _\\-.]';
const SPACED = new RegExp('[ _\\-]\\.\\p{L}|\\.[ _\\-]*' + ENDS + '|' + GAP + 'dot' + GAP + '*' + ENDS + '|^www' + GAP + '|^(?:discord|dc|dsc)' + GAP + '*(?:gg|com|io|li)(?!\\p{L})|^(?:bit' + GAP + '+ly|t' + GAP + '+me)' + GAP + '+[\\p{L}\\p{N}]{3}', 'u');
const isLink = (name: string) => LINK.test(name) || SPACED.test(name.toLowerCase()) || SPACED.test(digits(plain(name).toLowerCase()));

/* `free`: a name the owner gives by hand. Only its form is checked. */
export function check(raw: unknown, list: Reserved[], free = false): { name: string } | { why: Why; says: string } {
    const name = tidy(raw), letters = [...name], no = (why: Why, about: About = {}) => ({ why, says: says(why, { name, ...about }) });
    if (letters.length < LEAST) return no('short');
    const used = new Set<string>();
    for (const c of letters) {
        const one = alphabetOf(c);
        if (one) used.add(one);
        else if (!OTHER.test(c)) return no('signs');
    }
    if (letters.length > MOST) return no('long');
    if (!used.size) return no('letter');
    if (used.size > 1 && !(used.size === 2 && used.has('latin') && used.has('asian'))) return no('mixed');
    if (isLoose(name)) return no('signs');
    if (free) return { name };
    if (isLink(name)) return no('link');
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
    return tidy(letters.map((c) => (alphabetOf(c) || OTHER.test(c) ? c : ' ')).join(''));
}

export function ideas(raw: unknown, list: Reserved[]): string[] {
    const given = tidy(raw), wrong = check(given, list), odd = 'why' in wrong && (wrong.why === 'signs' || wrong.why === 'mixed');
    const kept = odd ? clean(given) : 'why' in wrong && wrong.why === 'link' ? given.replace(/^0x[0-9a-f]*/i, '').split(GAPS).filter((w) => !/^(?:www|dot|c[o0]m|xyz|eth|gg|disc[o0]rd|dc|bit|ly|t|me)$/i.test(w)).join(' ').trim() : given, one = reserved(kept, list);
    let base = kept, all: string[] = [];
    if (one) {
        base = splits(kept).map((words) => words.filter((w) => !list.some((r) => fits(looks(w), forms(r))) && !SMALL.includes(w.toLowerCase())).join(' ')).find((b) => [...b].length >= LEAST && !reserved(b, list)) ?? '';
        if (!base) all = playful(one.name);
    }
    if (isRude(base)) base = base.split(GAPS).filter((w) => w.length > 1 && !isRude(w)).join(' ');
    const bare = Array.from(base).filter(alphabetOf);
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
        link: 'A name can’t look like a link or a wallet.',
        mixed: 'Please use letters from one alphabet only.',
        letter: 'Please use at least one letter, so nobody takes it for a whale number.',
        rude: 'That one isn’t friendly enough for the town square.',
        reserved: other + ' is kept for the SSoW team.',
        taken: 'Somebody already has the name ' + name + '.',
        close: name + ' looks too much like ' + other + ', and somebody already has that name.',
        resting: 'Somebody was called ' + (o.other ? other : name) + ' until a short while ago. That name is free again in ' + left + '.',
        banned: 'The name ' + name + ' can’t be used here.',
        early: 'You can change your name again in ' + left + '.',
        same: 'That is your name already.'
    }[why];
}
