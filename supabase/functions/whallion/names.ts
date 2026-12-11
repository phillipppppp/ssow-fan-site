// ============================================================
// Whallion board names.
//
// Whale 2048's rule first (2 to 16 characters; letters, numbers,
// spaces and _ . - only; its reserved and blocked words). Then:
//
//   - one form per name (an accent typed either way is stored the
//     same), no stacked accent marks, and one alphabet: Latin mixed
//     with Cyrillic or Greek is refused, so nobody can copy another
//     player's name with look-alike letters
//   - a fold before the word lists: lower case, accents off, fancy
//     and full-width letters as plain ones, Cyrillic and Greek
//     look-alikes and look-alike digits as Latin letters (sh1t,
//     ni99a). A number of 2 or more digits stays a number, so
//     "Whale 455" is fine.
//   - rude words in two kinds:
//       ANYWHERE  rude wherever it appears, even inside a longer
//                 name ("sh1thead", "F.U.C.K", "bigdick"); the worst
//                 are also checked with stretched letters squeezed
//                 ("fuuuck")
//       WORDS     rude as a word of the name, so harmless names that
//                 contain one stay fine: "Big Dick" and "BigDick" are
//                 refused, "Dickens", "Hancock" and "Moby Dick" aren't
//
// Anything that slips through can be hidden from the board with a
// flag in the database (see the names migration); there's no admin
// page yet.
// ============================================================

import '../_shared/whale-2048-sim.js';

// deno-lint-ignore no-explicit-any
const Whale2048 = (globalThis as any).Whale2048;

const RESERVED = ['whallion', 'whallionadmin', 'deeznutsron'];

/* Whale 2048's blocked words again, through this file's fold, plus sound-alikes */
const WORST = [
    'fuck', 'shit', 'cunt', 'bitch', 'nigg', 'faggot', 'retard', 'whore', 'slut', 'nazi', 'hitler', 'kike', 'chink',
    'twat', 'wank', 'porn', 'penis', 'vagina', 'dildo', 'pussy', 'rapist', 'molest', 'pedo', 'kkk',
    'fvck', 'phuck', 'fcuk'
];

const ANYWHERE = WORST.concat([
    // English
    'asshole', 'arsehole', 'bastard', 'bollock', 'blowjob', 'handjob', 'boner', 'orgasm', 'masturb', 'clitor',
    'testicl', 'scrotum', 'cocksuck', 'dickhead', 'douche', 'jizz', 'tranny', 'wetback', 'beaner', 'raghead',
    'towelhead', 'swastika', 'genocide', 'incest', 'hentai', 'milf', 'skank', 'piss', 'titty', 'titties',
    'nipple', 'terrorist', 'killyourself',
    // run together
    'bigdick', 'mydick', 'bigcock', 'mycock', 'myass', 'dumbass', 'fatass', 'jackass', 'suckmy',
    // Filipino
    'putangina', 'putang', 'tangina', 'kingina', 'tarantado', 'pakyu', 'kantot', 'kantut', 'jakol', 'pokpok', 'punyeta'
]);

const WORDS = [
    // English
    'ass', 'arse', 'anal', 'anus', 'butt', 'boob', 'boobs', 'tit', 'tits', 'cum', 'cock', 'cocks', 'dick', 'dicks',
    'prick', 'crap', 'turd', 'sex', 'sexy', 'nude', 'nudes', 'naked', 'horny', 'rape', 'raped', 'thot', 'hoe', 'hoes',
    'fag', 'fags', 'dyke', 'homo', 'coon', 'paki', 'gook', 'negro', 'spaz', 'heil', 'kys', 'wtf', 'stfu', 'semen',
    'xxx', 'fuk', 'phuk',
    // Filipino
    'puta', 'gago', 'ulol', 'iyot', 'puke', 'titi', 'tite', 'burat', 'kupal', 'tanga', 'bobo', 'hindot', 'bilat',
    'pakshet', 'yawa'
];

/* a whale's name with a rude word in it: the word after "moby" is fine */
const SAFE_AFTER: Record<string, string[]> = { moby: ['dick', 'dicks'] };

/* Cyrillic and Greek letters that look like Latin ones (after lower case) */
const LOOKALIKE: Record<string, string> = {
    'а': 'a', 'в': 'b', 'е': 'e', 'к': 'k', 'м': 'm', 'н': 'h', 'о': 'o', 'р': 'p', 'с': 'c', 'т': 't', 'у': 'y',
    'х': 'x', 'ѕ': 's', 'і': 'i', 'ј': 'j', 'ԁ': 'd', 'һ': 'h', 'ӏ': 'l', 'ү': 'y', 'ԛ': 'q', 'ԝ': 'w',
    'α': 'a', 'β': 'b', 'γ': 'y', 'ε': 'e', 'η': 'n', 'ι': 'i', 'κ': 'k', 'ν': 'v', 'ο': 'o', 'ρ': 'p', 'τ': 't',
    'υ': 'u', 'χ': 'x', 'ω': 'w'
};

/* lower case, accents off, fancy letters plain, look-alike letters and digits as Latin letters */
function fold(s: string) {
    return s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
        .replace(/[Ͱ-ϿЀ-ԯ]/g, (c) => LOOKALIKE[c] || c)
        .replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a')
        .replace(/5/g, 's').replace(/7/g, 't').replace(/8/g, 'b').replace(/9/g, 'g');
}

/* a number of 2 or more digits stays a number ("Whale 455"); anything else is folded */
const foldPart = (w: string) => (/^\d{2,}$/.test(w) ? w : fold(w));

/* stretched letters squeezed: "fuuuck" -> "fuck" */
const squeeze = (s: string) => s.replace(/(.)\1+/g, '$1');

/* the name's words: split at spaces, _ . - and lower-to-upper case changes,
   each also without a leading or trailing number ("Dick69") and squeezed */
function words(name: string) {
    const parts = name.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').split(/[\s_.\-]+/).filter(Boolean);
    const folded = parts.map(foldPart);
    const out: string[] = [];
    folded.forEach((w, i) => {
        if (i > 0 && (SAFE_AFTER[folded[i - 1]] || []).indexOf(w) >= 0) return;
        out.push(w, squeeze(w));
        const bare = parts[i].replace(/^\d+|\d+$/g, '');
        if (bare && bare !== parts[i]) out.push(fold(bare));
    });
    return out;
}

export function checkName(raw: unknown): { name?: string; error?: string } {
    const c = Whale2048.checkName(typeof raw === 'string' ? raw.normalize('NFC') : raw);
    if (c.error) return c;
    const name: string = c.name;
    if (/\p{M}{2,}/u.test(name)) return { error: 'Pick a name without stacked accents.' };
    if (/\p{Script=Latin}/u.test(name) && /[\p{Script=Cyrillic}\p{Script=Greek}]/u.test(name)) {
        return { error: 'Use letters from one alphabet.' };
    }
    const whole = name.split(/[\s_.\-]+/).filter(Boolean).map(foldPart).join('');
    if (RESERVED.indexOf(whole) >= 0) return { error: 'That name is reserved.' };
    if (ANYWHERE.some((w) => whole.indexOf(w) >= 0)) return { error: 'Pick a friendlier name.' };
    const squeezed = squeeze(whole);
    if (WORST.some((w) => w === squeeze(w) && squeezed.indexOf(w) >= 0)) return { error: 'Pick a friendlier name.' };
    const ws = words(name);
    ws.push(whole);                                  // "A.S.S" as one word
    if (ws.some((w) => WORDS.indexOf(w) >= 0)) return { error: 'Pick a friendlier name.' };
    return { name };
}
