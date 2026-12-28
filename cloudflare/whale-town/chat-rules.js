/* ============================================================
   Whale World — what may be said in the chat of the town.

       const rules = createRules([list, list]);    null when there is no word in the lists: then there is no chat
       rules.check(raw)      → { text } tidied up, or { why }

   why: 'empty', 'long', 'link' (also invites and mail addresses),
   'address' (a wallet) or 'rude'.

   The lists of bad words are private and not in here: at home they come
   from tools/world-words.js, at Cloudflare from a secret. One word or
   phrase a line; with stars (*word*) also inside longer words; "ok: "
   in front: never stopped; # in front: a note.

   Whoever wants to get around this will find a way, for example with
   two messages. It stops what is easy to do; for the rest there are
   muting, reporting and somebody who watches.

   It only says yes or no. That a message is shown as plain text and
   never as code is the work of the page (world/chat.js).
   ============================================================ */

export const MOST = 100;                 /* signs in a message */

/* ---------- tidy ---------- */

/* also takes out what can't be seen, or nobody could read along with the filter; \u0001 is our own mark */
function tidy(raw) {
    return raw.normalize('NFC').replace(/\u0001/g, '').replace(/[\s\u115f\u1160\u2800\u3164\uffa0]+/gu, ' ')
        .replace(/(?<=[\p{Extended_Pictographic}\ufe0f\p{Emoji_Modifier}])\u200d(?=\p{Extended_Pictographic})/gu, '\u0001')      /* what holds a family of emojis together stays */
        .replace(/[\u0000\u0002-\u001f\u007f-\u009f\p{Cf}\p{Co}\p{Cs}]|(?!\p{Extended_Pictographic})\p{Cn}|(?!\ufe0f)\p{Default_Ignorable_Code_Point}/gu, '').replace(/\u0001/g, '\u200d')
        .replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/ +/g, ' ').trim();
}

/* ---------- letters ---------- */

const TWINS = new Map('аa вb еe кk мm нh оo рp сc тt уy хx ѕs іi јj ԁd һh ӏl үy ԛq ԝw αa βb εe ηn ιi κk νv οo ρp τt υu χx ωw ıi łl đd øo ħh ŧt ƒf ɡg ɑa ɩi 。. ・. •. ·. ∙. ⋅. ‧. ●. ⁄/ ∕/ ⧸/ ꞉: ∶: ᴀa ʙb ᴄc ᴅd ᴇe ꜰf ɢg ʜh ɪi ᴊj ᴋk ʟl ᴍm ɴn ᴏo ᴘp ʀr ꜱs ᴛt ᴜu ᴠv ᴡw ʏy ᴢz օo ꓸ. ꞏ. ◦. ⚬. ⸱. ⸳. ᛫. ˙. ςc ⲥc ⲟo ⲣp ⲙm ⲓi ⲛn ꓚc ꓳo ꓟm ꓑp ꮯc ꮳc'.split(' ').map((p) => [p[0], p.slice(1)]));
/* white letters in black circles and boxes */
const boxed = (c) => { const n = c.codePointAt(0) - 0x1f150; return n >= 0 && n < 58 && n % 32 < 26 ? String.fromCharCode(97 + n % 32) : c; };
/* small letters without marks; letters that look like ours are ours */
const fold = (s) => Array.from(s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, ''), (c) => TWINS.get(c) ?? boxed(c)).join('');
/* signs that stand alone, three or more in a row, are one word: e v i l */
const pulled = (s) => s.replace(/(?<!\S)(?:\S ){2,}\S(?!\S)/gu, (m) => m.replace(/ /g, ''));

/* ---------- links ---------- */

const PLAIN = 'com|net|org|edu|gov|io|gg|xyz|app|link|ph|co|info|biz|site|online|shop|store|finance|eth|sol|cc|tv|ly|dev|ai';
const ALL = PLAIN + '|me|to|so|club|live|fun|top|vip|money|cash|art|ru|cn|pro|click|win|bid|page|web|website|space|world|tech|network|exchange|market|games?|gifts?|claims?|airdrop|drop|nft|crypto|wallet|bet|casino|chat|social|zone|host|pw|su|ws|uk|eu|tk|ml|cf|gq|sh|st|fm|im|lol|wtf|today|life|news|team|run|blog|cloud|digital|email|group|support';
/* only without a blank after the dot, because many of these are words: other endings that tricksters like, and those of countries */
const TIGHT = 'icu|cfd|sbs|cyou|bond|quest|beauty|hair|skin|makeup|autos|boats|homes|lat|rest|monster|buzz|zip|mov|gle|pics|mom|bar|uno|surf|wiki|ltd|gdn|ooo|guru|ninja|trade|promo|foundation|capital|fund|one|name|mobi|asia|press|events|center|services|agency|solutions|studio|design|media|tools|software|systems|company|city|loan|review|reviews|stream|download|date|party|racing|science|men|webcam|cam|rocks|works|express|direct|codes|community|academy|fyi|ink|red|blue|black|pink|gold|poker|plus|sale|deals|discount|tips|tours|video|photos?|gallery|land|farm|fish|pet|dog|vet|build|dao|bio|eco|earth|energy|global|international|institute|school|training|ventures|partners|holdings|investments|credit|creditcard|loans|tax|legal|help|care|health|expert|vision|best|cool|kim|xin|wang|tel|travel|jobs|page|dad|esq|foo|inc|llc|gmbh|bot|box|case|bz'
    + '|ac|ad|ae|af|ag|al|am|ao|aq|ar|as|at|au|aw|ax|az|ba|bb|bd|be|bf|bg|bh|bi|bj|bm|bn|bo|br|bs|bt|bw|by|ca|cd|ch|ck|cl|cm|cr|cu|cv|cw|cx|cy|cz|de|dj|dk|dm|do|dz|ec|ee|eg|er|es|et|fi|fj|fk|fo|fr|ga|gd|ge|gf|gh|gi|gl|gm|gn|gp|gr|gt|gu|gw|gy|hk|hm|hn|hr|ht|hu|id|ie|il|in|iq|ir|is|it|je|jm|jo|jp|ke|kg|kh|ki|km|kn|kr|kw|ky|kz|la|lb|lc|li|lk|lr|ls|lt|lu|lv|ma|mc|md|mg|mh|mk|mm|mn|mo|mp|mq|mr|ms|mt|mu|mv|mw|mx|my|mz|na|nc|ne|nf|ng|ni|nl|no|np|nr|nu|nz|om|pa|pe|pf|pg|pk|pl|pm|pn|pr|ps|pt|py|qa|re|ro|rs|rw|sa|sb|sc|sd|se|sg|si|sk|sl|sm|sn|sr|ss|sv|sx|sy|sz|tc|td|tg|th|tj|tl|tn|tr|tt|tw|tz|ua|ug|us|uy|uz|va|vc|ve|vg|vi|vn|vu|wf|ye|yt|za|zm|zw';
const LINKS = [
    new RegExp('(?<![a-z0-9-])(?=[a-z0-9-]*[a-z])[a-z0-9-]{2,}\\.(?:' + TIGHT + ')(?![a-z0-9])', 'u'),      /* evil.us */
    /(?<![a-z])h(?:tt|xx)ps?(?![a-z])|:\s?\/\s?\//u,
    /(?<![a-z])www\s?(?:\.|dot(?![a-z]))/u,
    new RegExp('[^\\s.]\\.[^\\p{L}\\p{N}\\s.]{0,3}(?:' + ALL + ')(?![a-z0-9])', 'u'),      /* evil.com */
    /[\p{L}\p{N}]\.\p{L}{2,}\s?\//u,                                                              /* evil.anything/ */
    new RegExp('(?:^|\\s)\\.(?:' + ALL + '|\\s(?:com|net|org|io|xyz|gg|eth|ly))(?![\\p{L}\\p{N}])', 'u'),      /* evil .com, evil . com, but not: ok . so */
    /[\p{L}\p{N}]\.{2,3}(?:com|org|xyz|io)(?![\p{L}\p{N}])/u,      /* evil..com */
    /[\p{L}\p{N}]\s?\.\s?(?:c\s?o\s?m|x\s?y\s?z|o\s?r\s?g)(?![\p{L}\p{N}])/u,      /* evil.c om */
    new RegExp('(?<![a-z])www[^\\p{L}\\p{N}]{1,3}[a-z0-9-]{3,}[^\\p{L}\\p{N}]{1,3}(?:' + PLAIN + ')(?![\\p{L}\\p{N}])', 'u'),      /* www evil com */
    /(?<=[\p{L}\p{N}]\s)(?:com|xyz|org|io|ly)\s?\/\s?[\p{L}\p{N}]|(?<![\p{L}\p{N}])(?:t\s?me|gg)\s?\/\s?[a-z0-9_+]{5}/u,      /* x com/abc, t me/abcde, gg/abcde */
    new RegExp('(?<![a-z])dot\\s?(?:' + PLAIN + ')(?![\\p{L}\\p{N}])', 'u'),                      /* evil dot com */
    /[\p{L}\p{N}](?:\. (?:com|org|io|xyz)|,(?:com|net|org|io|xyz))(?![\p{L}\p{N}])/u,             /* evil. com, evil,com */
    /(?<!\d)\d{1,3}(?:\.\d{1,3}){3}(?!\d)/u,
    /discord\s?\/|discordapp|dis\s?cord[^\p{L}\p{N}]*(?:g\s?g|com|io|li)(?![a-z])|(?<![a-z])dsc[^\p{L}\p{N}]*gg/u,
    /telegram[^\p{L}\p{N}]*(?:me|org|dog)(?![a-z])|(?<![\p{L}\p{N}]|\p{L}['’`´])t\s?\.\s?me(?![a-z])|['’`´]t\s?\.\s?me\s?\//u      /* t.me, but not: can't. Me too */
];
function isLink(s) {
    const t = s.replace(/\s?[([{<]\s?(?:dot|\.)\s?[)\]}>]\s?/gu, '.')      /* (dot), [.] */
        .replace(/(?<=[\p{L}\p{N}])\s?[^\p{L}\p{N}\s]{1,3}\s?dot\s?[^\p{L}\p{N}\s]{1,3}\s?(?=[a-z])/gu, '.')        /* -dot-, "dot", *dot* */
        .replace(/(?<=[a-z])0|0(?=[a-z])/g, 'o').replace(/(?<=[a-z])1|1(?=[a-z])/g, 'l').replace(/(?<=[a-z])3(?=[a-z])/g, 'e');
    return LINKS.some((r) => r.test(t));
}

/* ---------- wallets ---------- */

const count = (s, r) => (s.match(r) || []).length;
const mixed = (s, n) => count(s, /\d/g) >= n && count(s, /[a-z]/g) >= n;
function isAddress(s) {
    for (const m of s.matchAll(/(?<![a-z0-9])[0o]x/g)) {
        const rest = s.slice(m.index + 2), tight = /^[0-9a-f]*/.exec(rest)[0], loose = /^[0-9a-f]*/.exec(rest.replace(/[^\p{L}\p{N}]/gu, ''))[0];
        if (tight.length >= 5 && /\d/.test(tight) || loose.length >= 8 && count(loose, /\d/g) >= 2) return true;
    }
    const words = s.split(' ').map((w) => w.replace(/[^\p{L}\p{N}]/gu, ''));
    return words.some((w) => w.length >= 26 && mixed(w, 3) || /^[0-9a-f]{12,}$/.test(w) && mixed(w, 2)) || words.filter((w) => w.length >= 14 && mixed(w, 3)).length >= 2      /* cut into two */
        || words.filter((w) => /^[0-9a-f]{4,}$/.test(w) && mixed(w, 1) && !/^\d{1,2}(?:dec|feb)$/.test(w)).length >= 3;
}

/* ---------- words ---------- */

const SIGNS = { 0: 'o', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g', '@': 'a', '$': 's', '€': 'e', '+': 't' };
/* digits and signs as letters, in words that have a letter too; 1, ! and | are an i or an l */
const spelled = (s, one) => s.split(' ').map((w) => /[a-z]/.test(w) && !/^[a-z]\d+$/.test(w) ? w.replace(/[0345789@$€+]/g, (c) => SIGNS[c] ?? c).replace(/[1|]|!(?=\p{L})/gu, one) : w).join(' ');
/* Harmless little words: next to each other they may look like a bad one (put a, u lol, pen is) */
const SMALL = new Set('a i u o s an as at am al be by do go he hi if in is it me my no of oh ok on or so to up us we you the and put pen lol tan ten his her not all ang ako ay ba ka ko mo na ng ni pa po sa si at yan may lang man pot bob ta nga'.split(' '));
const squeeze = (s) => s.replace(/(.)\1+/gu, '$1');
const SHORT = /^\P{L}*\p{L}+['’](?:re|s|t|ll|ve|d|m)\P{L}*$/u;                 /* who're, he'll: two words */
const ENDS = '(?:ng|ka|mo|nyo|es|s|z)?';

/* a word, also with stretched letters: gooood */
const stretched = (w) => w.replace(/([\p{L}\p{N}])\1*| /gu, (m, c) => m === ' ' ? '[^\\p{L}\\p{N}]*' : c + (m.length > 1 ? '{' + m.length + ',}' : '+'));

function read(lists) {
    const all = { words: [], inside: [], fine: [] };
    for (const line of lists.flatMap((l) => typeof l === 'string' ? l.split(/\r?\n/) : [])) {
        const text = line.replace(/^\ufeff/, '').trim(), ok = /^ok:/i.test(text), word = fold(ok ? text.slice(3) : text).replace(/[^\p{L}\p{N} ]/gu, '').replace(/ +/g, ' ').trim();
        if (!word || text.startsWith('#')) continue;
        (ok ? all.fine : /^\*|\*$/.test(text) ? all.inside : all.words).push(word);
    }
    return all;
}

export function createRules(lists) {
    const { words, inside, fine } = read(lists), every = words.concat(inside);
    if (!every.length) return null;
    const any = (list) => '(?:' + list.map(stretched).join('|') + ')', make = (list, how) => list.length ? new RegExp(how(any(list)), 'u') : null;
    const alone = make(words, (w) => '(?<!\\p{L})(?:' + w + ENDS + '){1,3}(?!\\p{L})'), within = make(inside, (w) => w), whole = make(every, (w) => '^' + w + ENDS + '$'), exact = make(every, (w) => '^' + w + '$');
    const okay = fine.length ? new RegExp('(?<!\\p{L})' + any(fine) + '(?!\\p{L})', 'gu') : null;
    const short = every.filter((w) => !w.includes(' '));

    function isRude(s) {
        for (const t of new Set([s, spelled(s, 'i'), spelled(s, 'l'), s.replace(/[\u{1f1e6}-\u{1f1ff}]/gu, (c) => String.fromCharCode(c.codePointAt(0) - 0x1f1e6 + 97))])) {
            if (alone && alone.test(t) || within && within.test(t)) return true;
            const tokens = t.split(' ');
            for (const w of tokens) {
                const parts = SHORT.test(w) ? [] : w.split(/[^\p{L}\p{N}]+/u).filter(Boolean);   /* p.o_o-p */
                if (parts.length > 1) { const one = parts.join(''); if (whole.test(one) || within && parts.every((p) => p.length < 3) && within.test(one)) return true; }
                const hidden = w.replace(/^[^\p{L}]+|[^\p{L}*#%]+$/gu, '');                       /* p**p, p_p */
                if (/^\p{L}[\p{L}*#%_?.-]*$/u.test(hidden) && /[*#%_?.-]/.test(hidden) && count(hidden, /\p{L}/gu) > 1 && short.some((b) => b.length === hidden.length && Array.from(hidden).every((c, i) => /[*#%]/.test(c) || /[_?.-]/.test(c) && b.length > 3 && /[aeiou]/.test(b[i]) || c === b[i]))) return true;
            }
            /* po op */
            const bare = tokens.map((w) => w.replace(/[^\p{L}\p{N}]/gu, ''));
            for (let i = 0; i < bare.length; i++) for (let n = 2, one = bare[i], odd = !SMALL.has(squeeze(bare[i])) && !SMALL.has(bare[i]); n <= 4 && i + n <= bare.length; n++) {
                const next = bare[i + n - 1];
                if (!next || !bare[i] || next.length > 4 || bare[i].length > 4) break;
                one += next;
                odd = odd || !SMALL.has(squeeze(next)) && !SMALL.has(next);
                if (odd && exact.test(one)) return true;
            }
        }
        return false;
    }

    return {
        check(raw) {
            if (typeof raw !== 'string') return { why: 'empty' };
            if (raw.length > 1000) return { why: 'long' };
            const text = tidy(raw);
            if (!/[\p{L}\p{N}\p{P}\p{S}\p{Extended_Pictographic}]/u.test(text)) return { why: 'empty' };
            if (Array.from(text).length > MOST) return { why: 'long' };
            const plain = pulled(fold(text).replace(/\s+/g, ' ').trim());
            if (plain.length > 6 * MOST) return { why: 'long' };
            if (isLink(plain)) return { why: 'link' };
            if (isAddress(plain)) return { why: 'address' };
            return isRude(okay ? plain.replace(okay, '\u00b7') : plain) ? { why: 'rude' } : { text };
        }
    };
}
