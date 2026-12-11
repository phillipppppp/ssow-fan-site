// ============================================================
// Whallion board names.
//
// Whale 2048's rule first (2 to 16 characters; letters, numbers,
// spaces and _ . - only; its reserved and blocked words), then a
// longer list of rude words, in two kinds:
//
//   ANYWHERE  rude wherever it appears, even inside a longer name
//             ("sh1thead", "F.U.C.K")
//   WORDS     rude as a word of the name, so harmless names that
//             contain one stay fine: "Big Dick" and "BigDick" are
//             refused, "Dickens" and "Hancock" aren't
//
// Look-alike digits count as letters (sh1t, 455). Anything that
// slips through can be hidden from the board with a flag in the
// database (see the names migration); there's no admin page yet.
// ============================================================

import '../_shared/whale-2048-sim.js';

// deno-lint-ignore no-explicit-any
const Whale2048 = (globalThis as any).Whale2048;

const RESERVED = ['whallion', 'whallionadmin', 'deeznutsron'];

const ANYWHERE = [
    // English
    'asshole', 'arsehole', 'bastard', 'bollock', 'blowjob', 'handjob', 'boner', 'orgasm', 'masturb', 'clitor',
    'testicl', 'scrotum', 'cocksuck', 'dickhead', 'douche', 'jizz', 'tranny', 'wetback', 'beaner', 'raghead',
    'towelhead', 'swastika', 'genocide', 'incest', 'hentai', 'xxx', 'milf', 'skank', 'piss', 'titty', 'titties',
    'nipple', 'semen', 'terrorist', 'killyourself',
    // Filipino
    'putangina', 'putang', 'tangina', 'kingina', 'tarantado', 'pakyu', 'kantot', 'jakol', 'pokpok', 'punyeta'
];

const WORDS = [
    // English
    'ass', 'arse', 'anal', 'anus', 'butt', 'boob', 'boobs', 'tit', 'tits', 'cum', 'cock', 'cocks', 'dick', 'dicks',
    'prick', 'crap', 'turd', 'sex', 'sexy', 'nude', 'nudes', 'naked', 'horny', 'rape', 'raped', 'thot', 'hoe', 'hoes',
    'fag', 'fags', 'dyke', 'homo', 'coon', 'paki', 'gook', 'negro', 'spaz', 'heil', 'kys', 'wtf', 'stfu',
    // Filipino
    'puta', 'gago', 'ulol', 'iyot', 'puke', 'titi', 'burat', 'kupal', 'tanga', 'bobo'
];

/* lower case, accents off, look-alike digits as letters */
function fold(s: string) {
    return s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
        .replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a')
        .replace(/5/g, 's').replace(/7/g, 't').replace(/8/g, 'b');
}

/* the name's words: split at spaces, _ . - and lower-to-upper case changes,
   each also without a leading or trailing number ("Dick69") */
function words(name: string) {
    const out: string[] = [];
    for (const w of name.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').split(/[\s_.\-]+/)) {
        if (!w) continue;
        out.push(fold(w));
        const bare = w.replace(/^\d+|\d+$/g, '');
        if (bare && bare !== w) out.push(fold(bare));
    }
    return out;
}

export function checkName(raw: unknown): { name?: string; error?: string } {
    const c = Whale2048.checkName(raw);
    if (c.error) return c;
    const name: string = c.name;
    const whole = fold(name.replace(/[\s_.\-]/g, ''));
    if (RESERVED.indexOf(whole) >= 0) return { error: 'That name is reserved.' };
    if (ANYWHERE.some((w) => whole.indexOf(w) >= 0)) return { error: 'Pick a friendlier name.' };
    const ws = words(name);
    ws.push(whole);                                  // "A.S.S" as one word
    if (ws.some((w) => WORDS.indexOf(w) >= 0)) return { error: 'Pick a friendlier name.' };
    return { name };
}
