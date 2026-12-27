// Tests for the chat of the town: what may be said (cloudflare/whale-town/chat-rules.js), and how the room
// passes it on (room.js). Without Cloudflare, with a pretend clock and pretend players.
//   node tools/test-world-chat.mjs
// The real lists of bad words are private and not in here: tools/world-words.js knows where they are. When
// they are on this computer, ordinary sentences are tried with them too.
import assert from 'node:assert';
import { createRequire } from 'node:module';
import Town from '../world/map.js';
import Game from '../world/game.js';
import { createRules } from '../cloudflare/whale-town/chat-rules.js';
import { createRoom, BACK, CODES, KEEP, TALK } from '../cloudflare/whale-town/room.js';
const kept = createRequire(import.meta.url)('./world-words.js').read();

let passed = 0, failed = 0;
async function test(name, run) {
    try { await run(); passed++; console.log('ok    ' + name); } catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e.stack || e).split('\n').slice(0, 7).join('\n        ')); }
}

/* ---------- what may be said ---------- */

/* mild ones, only for tests */
const WORDS = '# a note\npoop\n*darn*\nputa\nass\nblip blop\ntin foil\ndick\nok: moby dick\nulol\n';
const rules = createRules([WORDS]), why = (t) => rules.check(t).why || null, all = (list, is) => list.forEach((t) => assert.strictEqual(why(t), is, JSON.stringify(t)));

await test('rules: a message comes back tidy, with letters of every alphabet and emojis', () => {
    assert.deepStrictEqual(rules.check('  gm   whales 🐳👨‍👩‍👧 \n how are you? '), { text: 'gm whales 🐳👨‍👩‍👧 how are you?' });
    ['Kumusta ka na, Kuya?', 'Привет', '你好', 'สวัสดีครับ', 'مرحبا', '¡Hola! ¿Qué tal?', '<b>hi</b> & <script>x</script>', '1 < 2 && 3 > 2'].forEach((t) => assert.deepStrictEqual(rules.check(t), { text: t }));
});
await test('rules: nothing, only blanks, too long, or no text at all', () => {
    ['', '   ', '\u200b\u200b', '\u2800', '\u3164', null, 5, {}, ['a']].forEach((t) => assert.strictEqual(why(t), 'empty', JSON.stringify(t)));
    assert.strictEqual(why('ab '.repeat(33) + 'a'), null); assert.strictEqual(why('🐳'.repeat(100)), null); assert.strictEqual(why('ab '.repeat(33) + 'abc'), 'long'); assert.strictEqual(why('x'.repeat(100000)), 'long');
});
await test('rules: invisible signs, signs that turn the writing around, and towers of accents are taken out', () => {
    assert.strictEqual(rules.check('he\u200bl\u202elo\u0007').text, 'hello'); assert.ok(rules.check('Z' + '\u0301'.repeat(50) + 'o').text.length <= 5); assert.strictEqual(rules.check('é à ñ').text, 'é à ñ');
});
await test('rules: links, however they are written', () => all([
    'https://evil.com', 'go to evil.com now', 'evil.com/claim', 'www.evil.site', 'http evil', 'hxxp://evil', 'evil . com', 'evil .com', 'evil. com', 'evil dot com', 'evil (dot) com', 'evil[.]xyz', 'evil d o t com', 'e v i l . c o m', 'evil,com',
    'h t t p s : / / evil', 'ｅｖｉｌ．ｃｏｍ', 'evil。com', 'evil•com', 'еvil.соm', 'evil.c0m', 'evil.c\u200bom', 'EVIL.COM', 'mint-whales.xyz', 'opensea.io', 'free nft at claim.app', 'me@mail.com', 'name at gmail dot com', 'vitalik.eth', 'send to deez . eth', 'deez dot eth', 'bit.ly/abc', 't.me/abc', 'w w w . evil', '1.2.3.4/abc', 'evil·io', 'evil.co.uk', 'ssow.finance', 'evil/.com', 'evil._com'
], 'link'));
await test('rules: links with rare endings, with invisible signs in them, or that begin with the dot', () => {
    all(['whales-claim.icu', 'go to ssow-claim.cfd now', 'a-claim.sbs', 'claim.cyou', 'claim.quest', 'whales-claim.us', 'whales-claim.in', 'claim-ssow.de', 'ssow.id/x', 'whales-claim.my', 'youtu.be', 'forms.gle', '.com is my site', '. xyz is my site', 'evil.ᴄᴏᴍ', 'evil.🅲🅾🅼', 'ᴅɪsᴄᴏʀᴅ.ɢɢ/abc', 'evil.comㅤ', 'evil.comц', 'evil◦com', 'evilꓸcom', 'evil.ϲom', 'evil.ⲥⲟⲙ'], 'link');
    ['\u0001', '\u2065', '\ufff0', '\ufff8', '\u{e0080}', '\u{e0fff}', '\u034f', '\ufe00', '\u{e0100}'].forEach((c) => { assert.strictEqual(why('ssow-claim.c' + c + 'om'), 'link', escape(c)); assert.strictEqual(why('discord.g' + c + 'g/abc'), 'link', escape(c)); assert.strictEqual(why('po' + c + 'op'), 'rude', escape(c)); assert.strictEqual(why(c + c), 'empty', escape(c)); });
    assert.strictEqual(why('\ufe0f'), 'empty'); ['❤️', '1️⃣', '👨‍👩‍👧', '👍🏽', '🏴‍☠️', '?!', '...'].forEach((t) => assert.deepStrictEqual(rules.check(t), { text: t }));
});
await test('rules: Discord and Telegram invites', () => all(['discord.gg/abc', 'discord gg abc', 'd i s c o r d . g g / abc', 'disc0rd.gg', 'dïscord․gg', 'discord com invite abc', 'discord (dot) gg', 'dsc.gg/abc', 'discordapp invite', 'discord/invite/abc', 'telegram.me/x', 'join t . me / abc'], 'link'));
await test('rules: links and invites with the first tricks people try', () => all([
    'evil-dot-com', 'evil_dot_com', 'evil *dot* com', 'evil "dot" com', 'evil..com', 'evil…com', 'evil.c om', 'evil.x y z', 'www evil com', 'x com/abc', 't me/abcde', 'gg/abc123', 'discord g g abc', 'dis cord gg abc', 'go to evil.trading/claim', 'evil.n3t', 'evi1mint.1ink'
], 'link'));
await test('rules: wallet addresses in two pieces, and without the 0x', () => all(['7xKXtg2CW87d97TXJSDp bD5jBkheTqA83TZRuJosgAsU', 'bc1qar0srrr7xfkvy5l6 43lydnw9re59gtzzwf5mdq', '7a5e1b9c04d2'], 'address'));
await test('rules: bad words with a sign for a letter, a digit for an l, or flags as letters', () => all(['d_rn', 'd-rn', 'd?rn', 'd.rn', '🇵🇴🇴🇵', 'u1o1'], 'rude'));
await test('rules: dates, phones and a dot with blanks around it are fine', () => {
    all(['my phone is an A55', 'i am free 28dec 29dec 30dec', 'ok . so what now', 'wait . live na ba', 'T_T', 'Laban.🇵🇭', 'connect the dot, com on', 'www what a day'], null);
    const r = createRules(['pota\npotato*\n']); ['i won a big pot a minute ago', 'kaon na po ta'].forEach((t) => assert.deepStrictEqual(r.check(t), { text: t })); assert.strictEqual(why('ﷺ'.repeat(60)), 'long');
});
await test('rules: wallet addresses, however they are written', () => all([
    '0x7a5e1bC04d9f3A2286417b5C9d0e8F1a2B3c4D5e', '7a5e1bC04d9f3A2286417b5C9d0e8F1a2B3c4D5e', '0x7a5e1b', '0x 7a5e 1bc0 4d9f 3a22', '0 x 7 a 5 e 1 b c 0 4 d 9 f', '0x-7a5e-1bc0-4d9f', 'Ox7a5e1bc04d9f3a22', '7a5e 1bc0 4d9f 3a22 8641', '0х7a5e1bc04d9f',
    '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU', 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', 'ronin:7a5e1bc04d9f3a2286417b5c9d0e8f1a2b3c4d5e'
], 'address'));
await test('rules: bad words, also stretched, with signs, digits, dots, blanks and letters of other alphabets', () => all([
    'poop', 'you POOP!', 'pooooop', 'p00p', 'p.o.o.p', 'p o o p', 'p-o-o-p', 'po op', 'p*op', 'рооp', 'poops', 'you darnhead', 'd4rn', 'daaarn', 'blip blop', 'blip  BLOP', 'blipblop', 'blip-blop', 'puta', 'putang', 'pu ta', '@ss', 'a$$', 'as5', 'dick', 'pooppoop', 'p\u200boop', 'pöop', '𝓹𝓸𝓸𝓹', 'ⓟⓞⓞⓟ', 'po_op', 'poop1', 'xx poop xx', 'tin foil', 'moby  dick and dick'
], 'rude'));
await test('rules: short forms of two words are not one bad word', () => { const r = createRules(['whore\nhell\nwere\n']); ['who\'re you?', 'Who’re they', 'he\'ll come'].forEach((t) => assert.deepStrictEqual(r.check(t), { text: t })); ['w.hore', 'he-ll', 'who\'r\'e'].forEach((t) => assert.strictEqual(r.check(t).why, 'rude', t)); });
await test('rules: harmless words with a bad one in them, or next to each other, are fine', () => all([
    'pass the class', 'put a whale there', 'I love u lol', 'I saw Moby Dick', 'reputation', 'spoop', 'a s soon', 'assassin', 'tin and foil', 'as soon as', '455 whales', 'as s... ok', 'dickens', 'compute'
], null));
await test('rules: ordinary sentences are no link and no address', () => all([
    'gm everyone', 'ok. me too', 'yes. so good', 'nice one. gg', 'gg wp', 'I sold it. eth is up', 'eth to the moon', '1.5 eth floor', 'price is 0.25', 'see you at 7.30', 'wait...what', 'hmm... ok', 'lol...no', 'e.g. a whale', 'I.D. please', '10:30pm', '1/2 or 3/4', 'on 28 dec 8pm or 29 at 9', '2pm 3pm 4pm ok', 'join us in discord', 'the discord is great', 'app is cool. link it later',
    'connect the dot to me', '10x a good trade', '0x is a prefix', 'whale 1234 and 5678', '1000000000000000 whales', 'awwww what', 'haha www', 'net worth', 'come here', 'com', 'I like io games', 'a.m. or p.m.', 'Mr. Whale', 'wow!nice', 'hahahahahahahahahahahahahahaha', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'Salamat po! Ingat.', 'at 3.45pm. Ok', '3 2 1 go', 'level 99 in 2 days, 4 to go',
    'I can\'t. Me neither', 'I don’t. Me too', 'wait. is it on?', 'ok. in a minute', 'lol. us too', 'nice . red one', 'ok . mom called', 'I was no.1 in it', 'at 5.am sharp'
], null));
await test('rules: without a single word in the lists there are no rules, and then there is no chat', () => { [[], [''], ['# only a note\n\n'], [undefined], ['ok: this']].forEach((l) => assert.strictEqual(createRules(l), null)); });
await test('rules: signs with a meaning in a pattern do no harm in a list', () => { const r = createRules(['a+b(\n[x\npoop\n**\n*\n']); assert.strictEqual(r.check('hello there').why, undefined); assert.strictEqual(r.check('poop').why, 'rude'); });
await test('rules: they are quick, also with nasty text', () => {
    const real = createRules(kept.length ? kept : [WORDS]), nasty = ['a'.repeat(100), 'a '.repeat(50), 'p.'.repeat(50), '0x'.repeat(50), '.'.repeat(100), 'w'.repeat(100), '1a'.repeat(50), '*'.repeat(100), 'fu '.repeat(33), '🐳'.repeat(100), 'dot '.repeat(25), 'ﷺ'.repeat(100), 'f*'.repeat(50)];
    nasty.forEach((n) => real.check(n));                      /* the first time everything is slower */
    for (const n of nasty) { const at = performance.now(); real.check(n); const ms = performance.now() - at; assert.ok(ms < 40, n.slice(0, 8) + ' ' + ms); }
    const at = performance.now(); for (let i = 0; i < 300; i++) real.check('Good morning whales, who is up for a game of pool at the hall? ' + i); const each = (performance.now() - at) / 300; console.log('        ' + each.toFixed(2) + ' ms for a message'); assert.ok(each < 5);
});
if (kept.length) {
    const real = createRules(kept);
    await test('the real lists: ordinary English and Filipino gets through', () => [
        'Good morning whales! How is everyone?', 'Magandang umaga po sa inyong lahat', 'Kumusta ka na? Kain tayo!', 'Paki abot naman ng tubig', 'Pakisabi kay Doc salamat', 'Nasaan ka? Nasa may fountain ako', 'Ang ganda ng whale mo', 'Tara sa Cigar Lounge', 'Put a hat on it', 'I put a bid in', 'Sige pasok na tayo sa arcade', 'saltwater and shiitake', 'My therapist says hi', 'torpedo incoming', 'Class assembly passes',
        'Love u lol', 'Happy New Year mga ka-whale!', 'Ako na bahala', 'Tita and Tito are here', 'Pinoy whales represent', 'Ano ba yan haha', 'Puto at kutsinta', 'Bato bato pik', 'May tanong ako', 'Tangalin mo yung hat', 'Tangan ko na', 'Bibili ako ng whale', 'Merry Christmas po', 'Lets play whale pool', 'Cockatoo and peacock', 'Scunthorpe? no', 'grape juice', 'Essex and Sussex', 'document the cucumber', 'Hancock Tower', 'assist me pls',
        'ka ba yan', 'Mama mo at papa mo', 'Gising ka pa?', 'Tulog na ako', 'Pagod na ako', 'galing galing!', 'Moby Dick is a classic', 'the kitty is cute', 'Titanic', 'title fight', 'I am so happy for you', 'was hit by a wave', 'wish it was summer', 'Push it to the limit', 'this hits hard', 'Pagpapatayo ng bahay', 'mamaya na', 'tutti frutti'
    ].forEach((t) => assert.deepStrictEqual(real.check(t), { text: t })));
} else console.log('--    the private lists are not on this computer');

/* ---------- the room ---------- */

const S = Town.start, MIN = 60000;
function town(more = {}) {
    const t = { now: 1e12 };
    t.room = createRoom({ now: () => t.now, map: Town, speed: Game.SPEED, look: async () => ({ art: 'x', traits: {} }), rules, ...more });
    t.room.turn('everybody'); t.on = t.room.talk('everybody');
    t.pass = (who, extra) => ({ who, name: 'N' + who, badge: false, whale: 1, unseen: false, tester: false, at: t.now, until: t.now + 7 * MIN, ...extra });
    t.come = (who, extra, at = true) => {
        const p = { who, got: [], closed: null, send(text) { this.got.push(JSON.parse(text)); }, close(code) { this.closed = this.closed || code; } };
        p.seat = t.room.come(p, t.pass(who, extra));
        if (at && p.seat) t.room.hear(p.seat, JSON.stringify([S.x * 10, S.y * 10, 0, 0]));
        t.room.tick(); return p;
    };
    t.say = (p, text, ms = 3100) => { t.now += ms; t.room.hear(p.seat, JSON.stringify({ say: text })); t.room.tick(); };
    return t;
}
const news = (p, what) => p.got.flatMap((m) => m[what] === undefined ? [] : Array.isArray(m[what]) && what === 'said' ? m[what] : [m[what]]), texts = (p) => news(p, 'said').map((m) => m[4]);

await test('room: everybody hears it, with number, name and badge, and the speaker too', () => {
    const t = town(), a = t.come('a', { badge: true }), b = t.come('b'); assert.strictEqual(t.on, true); t.say(a, ' gm  <b>all</b> ');
    const [mine] = news(a, 'said'), [his] = news(b, 'said'); assert.match(mine[0], /^[0-9a-f]{12}$/); assert.deepStrictEqual(mine.slice(1), [0, 'Na', true, 'gm <b>all</b>']); assert.strictEqual(his[0], mine[0]);
    assert.deepStrictEqual(his.slice(1), [news(b, 'in')[0][0][0], 'Na', true, 'gm <b>all</b>']);
});
await test('room: who comes later does not hear what was said before', () => { const t = town(), a = t.come('a'); t.say(a, 'secret'); assert.deepStrictEqual(texts(t.come('b')), []); });
const missed = (t, p) => { t.room.hear(p.seat, '{"missed":1}'); t.room.tick(); const m = p.got.at(-1); return m.missed && m.missed.map((x) => x[4]); };
await test('back: who was here just now gets what was said meanwhile, also when the room hasn’t noticed yet that the line is lost', () => {
    const t = town(), a = t.come('a', { badge: true }), b = t.come('b'); t.say(a, 'one'); t.say(b, 'mine'); t.room.gone(b.seat); t.say(a, 'two'); t.now += 5 * MIN; const c = t.come('b'); assert.deepStrictEqual(texts(c), [], 'only when the page asks');
    assert.deepStrictEqual(missed(t, c), ['one', 'mine', 'two']); const m = c.got.at(-1); assert.deepStrictEqual(m.missed.map((x) => x.slice(1, 4)), [[0, 'Na', true], [1, 'Nb', false], [0, 'Na', true]]); assert.strictEqual(m.missed[0][0], news(a, 'said')[0][0], 'the same number, so that nothing comes twice'); assert.strictEqual(m.chat, 'write');
    t.say(a, 'three'); assert.deepStrictEqual(missed(t, t.come('b')), ['one', 'mine', 'two', 'three'], 'the old line was still open');
});
await test('back: nobody gets anything from before they came, and a newcomer gets nothing', () => {
    const t = town(), a = t.come('a'); t.say(a, 'secret'); const b = t.come('b'); assert.strictEqual(missed(t, b), null); t.say(a, 'open'); t.room.gone(b.seat); t.now += MIN; assert.deepStrictEqual(missed(t, t.come('b')), ['open']);
});
await test('back: only the last ten minutes, and only when you were here in the last thirty', () => {
    const t = town(), stay = (who) => t.come(who, { until: t.now + 99 * MIN }), a = stay('a'), b = stay('b'), c = stay('c'); t.say(a, 'old'); t.room.gone(b.seat); t.room.gone(c.seat); t.now += BACK.ms; t.say(a, 'new'); assert.deepStrictEqual(missed(t, t.come('b')), ['new']);
    t.now += BACK.away; t.room.tick(); t.say(a, 'later'); assert.strictEqual(missed(t, t.come('c')), null); assert.deepStrictEqual([BACK.away, BACK.ms], [30 * MIN, 10 * MIN], 'the privacy note says these two');
});
await test('back: at most thirty messages, and nothing from somebody who has been muted since', () => {
    const t = town(), a = t.come('a', { until: t.now + 99 * MIN }), b = t.come('b'), c = t.come('c'); t.say(c, 'rude'); t.room.gone(b.seat); for (let i = 0; i < 40; i++) t.say(a, 'n' + i, 7000); t.room.quiet('c', t.now + 9 * MIN, t.now); const l = missed(t, t.come('b')); assert.strictEqual(l.length, BACK.most); assert.strictEqual(l.at(-1), 'n39');
    const u = town(), d = u.come('d'), e = u.come('e'), f = u.come('f'); u.say(d, 'rude'); u.say(f, 'nice'); u.room.gone(e.seat); u.room.gone(d.seat); u.now += 1; u.room.quiet('d', u.now + 9 * MIN, u.now); assert.deepStrictEqual(missed(u, u.come('e')), ['nice']);
});
await test('back: what testers said among themselves stays with them when it is on for everybody', () => {
    const tester = { tester: true }, t = town(); t.room.talk('testers'); const a = t.come('a', tester); let b = t.come('b'), c = t.come('c', tester); t.say(a, 'only testers'); t.room.gone(b.seat); t.room.gone(c.seat); t.now += 5000; t.room.talk('everybody', t.now); t.say(a, 'all of you'); assert.deepStrictEqual(missed(t, t.come('b')), ['all of you']); assert.deepStrictEqual(missed(t, t.come('c', tester)), ['only testers', 'all of you']);
    const u = town(); u.room.turn('testers'); const d = u.come('d', tester), e = u.come('e', tester); u.say(d, 'not yet'); u.room.gone(e.seat); u.room.turn('everybody'); assert.deepStrictEqual(missed(u, u.come('e')), [], 'no tester any more');
});
await test('back: nothing while the chat is off, or was off meanwhile; who hides can read it, and it can be reported', async () => {
    const t = town({ seal: async (x) => JSON.stringify(x) }), a = t.come('a'), b = t.come('b'); t.room.gone(b.seat); t.say(a, 'one'); const c = t.come('b', { unseen: true }); assert.deepStrictEqual(missed(t, c), ['one']); assert.strictEqual(c.got.at(-1).chat, 'read');
    t.room.hear(c.seat, JSON.stringify({ report: c.got.at(-1).missed[0][0] })); await new Promise((r) => setTimeout(r, 0)); t.room.tick(); assert.match(news(c, 'report')[0][0][1], /"text":"one"/);
    t.room.talk('off'); const d = t.come('b'); assert.strictEqual(missed(t, d), null); assert.strictEqual(d.got.at(-1).chat, 'off'); t.room.talk('everybody'); assert.deepStrictEqual(missed(t, t.come('b')), []);
});
await test('back: only once on every line, so that nobody can let the room pile up answers', () => {
    const t = town(), a = t.come('a'), b = t.come('b'); t.room.gone(b.seat); t.say(a, 'one'); const c = t.come('b'); assert.deepStrictEqual(missed(t, c), ['one']); assert.strictEqual(missed(t, c), null); assert.strictEqual(c.closed, null); assert.deepStrictEqual(missed(t, t.come('b')), ['one'], 'the next line may ask again');
});
await test('back: nothing from somebody whose mute only the pass knows', () => {
    for (const quiet of [false, true]) { const t = town(), a = t.come('a'), b = t.come('b'); t.say(a, 'bad one'); t.now += 1000; t.room.gone(b.seat); t.now += 1000; t.room.renew(a.seat, t.pass('a', { quiet: quiet ? t.now + 60 * MIN : null })); t.now += 1000; assert.deepStrictEqual(missed(t, t.come('b')), quiet ? [] : ['bad one']); }
});
await test('back: not after more than thirty minutes away, also when nobody has tidied up yet', () => {
    const t = town(), a = t.come('a', { until: t.now + 99 * MIN }), b = t.come('b'); t.room.gone(b.seat); t.now += 29 * MIN; t.say(a, 'meanwhile'); t.now += 2 * MIN; const p = t.room.come({ send() {}, close() {} }, t.pass('b')); assert.strictEqual(p.back, false);
});
await test('back: the room answers when a page asks whether it is there, only that page, and a flood of it closes the line', () => {
    const t = town(), a = t.come('a'), b = t.come('b'), n = b.got.length; t.room.hear(a.seat, '{"ping":1}'); t.room.tick(); assert.deepStrictEqual(a.got.at(-1), { pong: 1 }); assert.strictEqual(b.got.length, n); for (let i = 0; i < 60; i++) t.room.hear(a.seat, '{"ping":1}'); assert.strictEqual(a.closed, CODES.often);
    t.room.hear(b.seat, '{"ping":2}'); assert.strictEqual(b.closed, CODES.nonsense);
});
await test('room: a message that is stopped reaches nobody, and only the speaker hears why', () => {
    const t = town(), a = t.come('a'), b = t.come('b'); [['evil.com', 'link'], ['0x7a5e1bc04d9f', 'address'], ['poop', 'rude'], ['x'.repeat(101), 'long'], [' ', 'empty']].forEach(([text, is]) => { t.say(a, text); assert.strictEqual(news(a, 'no').at(-1), is); });
    assert.deepStrictEqual([texts(a), texts(b), news(b, 'no'), a.closed], [[], [], [], null]);
});
await test('room: one message every 3 seconds, 10 a minute, also after coming back; and nobody is thrown out for it', () => {
    const t = town(); let a = t.come('a'); const b = t.come('b'); t.say(a, 'one'); t.say(a, 'two', 1000); assert.deepStrictEqual([texts(b), news(a, 'no')], [['one'], ['often']]); t.say(a, 'three', 2100); assert.strictEqual(texts(b).length, 2);
    for (let i = 0; i < 12; i++) t.say(a, 'more ' + i, 3100); assert.strictEqual(texts(b).length, 10); assert.strictEqual(news(a, 'no').at(-1), 'often'); t.room.gone(a.seat); a = t.come('a'); t.say(a, 'back', 3100); assert.strictEqual(texts(b).length, 10); assert.strictEqual(a.closed, null);
    t.say(a, 'later', 40000); assert.strictEqual(texts(b).at(-1), 'later');
});
await test('room: trying out what gets through is limited too', () => { const t = town(), a = t.come('a'); for (let i = 0; i < 30; i++) t.say(a, 'poop', 200); assert.strictEqual(news(a, 'no').filter((w) => w === 'rude').length, TALK.tries); assert.strictEqual(news(a, 'no').at(-1), 'often'); assert.strictEqual(a.closed, null); });
await test('room: hidden players read but can’t write, and it changes at once when they show themselves', () => {
    const t = town(), a = t.come('a', { unseen: true }), b = t.come('b'); assert.deepStrictEqual([news(a, 'chat'), news(b, 'chat')], [['read'], ['write']]);
    t.say(a, 'boo'); t.say(b, 'gm'); assert.deepStrictEqual([texts(b), texts(a), news(a, 'no')], [['gm'], ['gm'], ['read']]);
    t.now += 1000; t.room.renew(a.seat, t.pass('a')); t.room.tick(); assert.strictEqual(news(a, 'chat').at(-1), 'write'); t.say(a, 'hi'); assert.strictEqual(texts(b).at(-1), 'hi');
});
await test('room: whoever has not said yet where they are can’t write', () => { const t = town(), a = t.come('a', {}, false), b = t.come('b'); t.say(a, 'ghost'); assert.deepStrictEqual(texts(b), []); });
await test('room: a player who is muted reads only, until the time is over', () => {
    const t = town(), a = t.come('a', { quiet: 1e12 + 5 * MIN }), b = t.come('b'); assert.deepStrictEqual(news(a, 'chat'), ['muted']); t.say(a, 'hey'); assert.deepStrictEqual([texts(b), news(a, 'no')], [[], ['muted']]);
    t.now += 5 * MIN; t.room.tick(); assert.strictEqual(news(a, 'chat').at(-1), 'write'); t.say(a, 'hey'); assert.deepStrictEqual(texts(b), ['hey']);
});
await test('room: the chat has a switch of its own, and it begins with off', () => {
    const fresh = createRoom({ now: () => 1, map: Town, speed: 1, look: async () => null, rules }); assert.strictEqual(fresh.talks(), 'off');
    const t = town(), a = t.come('a'), b = t.come('b', { tester: true }); t.room.talk('testers'); t.room.tick(); assert.deepStrictEqual([news(a, 'chat').at(-1), news(b, 'chat').length], ['off', 1]);
    t.say(a, 'me?'); t.say(b, 'only us'); assert.deepStrictEqual([texts(a), news(a, 'no'), texts(b)], [[], ['off'], ['only us']]);
    t.room.talk('off'); t.say(b, 'anyone'); assert.deepStrictEqual([texts(b), news(b, 'no'), a.closed, b.closed], [['only us'], ['off'], null, null]); assert.strictEqual(t.room.talk('nonsense'), true); assert.strictEqual(t.room.talks(), 'off');
});
await test('room: without the lists of words the chat can’t be turned on', () => { const t = town({ rules: null }), a = t.come('a'); assert.deepStrictEqual([t.on, t.room.talks()], [false, 'off']); t.say(a, 'hi'); assert.deepStrictEqual([news(a, 'chat'), news(a, 'no')], [[], ['off']]); });
await test('room: when the rules break, nobody hears the message, and walking goes on', () => {
    const t = town({ rules: { check() { throw new Error('broken'); } } }), a = t.come('a'), b = t.come('b'); t.say(a, 'hi'); assert.deepStrictEqual([texts(b), news(a, 'no'), a.closed], [[], ['off'], null]);
    t.now += 250; t.room.hear(a.seat, JSON.stringify([S.x * 10 + 20, S.y * 10, 0, 1])); t.room.tick(); assert.strictEqual(news(b, 'at').length, 1);
});
await test('room: nonsense on the line closes it, as before', () => { ['{"say":5}', '{"say":"a","x":1}', '{"say":"a"', '{"say":"' + 'x'.repeat(3000) + '"}'].forEach((m) => { const t = town(), a = t.come('a'); t.now += 5000; t.room.hear(a.seat, m); assert.strictEqual(a.closed, CODES.nonsense, m.slice(0, 20)); }); });
await test('room: a flood closes the line, like a flood of steps', () => { const t = town(), a = t.come('a'); for (let i = 0; i < 60; i++) t.room.hear(a.seat, '{"say":"a"}'); assert.strictEqual(a.closed, CODES.often); });
await test('room: nothing of the pass goes out with a message', () => { const t = town(), a = t.come('who-am-i', { name: 'Deez', whale: 9876 }), b = t.come('b'); t.say(a, 'gm'); assert.ok(!/who-am-i|9876/.test(JSON.stringify(b.got) + JSON.stringify(a.got))); });

/* ---------- the switch, mutes and reports ---------- */

const reports = (p) => news(p, 'report').flat(2), settle = () => new Promise((r) => setTimeout(r, 5));
const seals = { seal: async (what) => 'sealed ' + JSON.stringify(what) };
await test('room: a pass that says no chat is not enough to chat, unless the switch was turned after it was made', () => {
    const t = town(); t.now += 1000; const a = t.come('a', { talk: false }), b = t.come('b', { talk: true }); assert.deepStrictEqual([news(a, 'chat'), news(b, 'chat')], [[], ['write']]); t.say(a, 'hi'); t.say(b, 'gm'); assert.deepStrictEqual([texts(a), news(a, 'no'), texts(b)], [[], ['off'], ['gm']]);
    t.room.talk('everybody', t.now); t.room.tick(); assert.deepStrictEqual(news(a, 'chat'), ['write']); t.now += 1000; t.room.renew(b.seat, t.pass('b', { talk: false })); t.room.tick(); assert.strictEqual(news(b, 'chat').at(-1), 'off'); assert.strictEqual(b.closed, null);
});
await test('room: the owner mutes somebody at once, an older pass or coming back doesn’t help, and lifting it counts at once too', () => {
    const t = town(), old = t.pass('a'); let a = t.come('a'); const b = t.come('b'); t.now += 1000; t.room.quiet('a', t.now + 60 * MIN, t.now); t.room.tick(); assert.strictEqual(news(a, 'chat').at(-1), 'muted'); t.say(a, 'hey'); assert.deepStrictEqual([texts(b), news(a, 'no'), a.closed], [[], ['muted'], null]);
    t.room.renew(a.seat, { ...old, at: old.at + 500 }); t.say(a, 'hey'); t.room.gone(a.seat); a = t.come('a', { at: old.at + 600 }); assert.deepStrictEqual(news(a, 'chat'), ['muted']); t.say(a, 'hey'); assert.deepStrictEqual(texts(b), []);
    t.room.quiet('a', 0, 1e12); t.room.tick(); assert.strictEqual(news(a, 'chat').at(-1), 'muted', 'an older order'); t.now += 1000; t.room.quiet('a', 0, t.now); t.say(a, 'back'); assert.deepStrictEqual(texts(b), ['back']); assert.ok(!JSON.stringify(b.got).includes('muted'), 'the others don’t get to know');
});
await test('room: a newer pass counts more than an older order to mute', () => { const t = town(), a = t.come('a'), b = t.come('b'); t.room.quiet('a', t.now + 60 * MIN, t.now); t.now += 1000; t.room.renew(a.seat, t.pass('a', { quiet: null })); t.say(a, 'free again'); assert.deepStrictEqual(texts(b), ['free again']); });
await test('room: no report from somebody who may not chat any more', async () => {
    const t = town(seals), a = t.come('a'), b = t.come('b'); t.say(a, 'hello'); const [number] = news(b, 'said')[0]; t.now += 1000; t.room.renew(b.seat, t.pass('b', { talk: false })); t.room.talk('testers', t.now); t.room.hear(b.seat, JSON.stringify({ report: number })); await settle(); t.room.tick(); assert.deepStrictEqual(reports(b), [number, null]);
});
await test('room: a muted player stays muted with the next passes, which say it themselves', () => { const t = town(), a = t.come('a'); t.now += 1000; const end = t.now + 60 * MIN; t.room.quiet('a', end, t.now); for (let i = 0; i < 4; i++) { t.now += 5 * MIN; t.room.renew(a.seat, t.pass('a', { quiet: end })); t.room.tick(); } t.say(a, 'hey'); assert.strictEqual(news(a, 'no').at(-1), 'muted'); });
await test('room: a report comes sealed to whoever asked, with what was really said, and nobody else hears of it', async () => {
    const t = town(seals), a = t.come('a', { name: 'Deez' }), b = t.come('b'), c = t.come('c', { unseen: true }); t.say(a, 'you smell'); const [number] = news(b, 'said')[0], at = t.now; t.now += 60000;
    t.room.hear(b.seat, JSON.stringify({ report: number })); t.room.hear(c.seat, JSON.stringify({ report: number })); await settle(); t.room.tick(); const [n, text] = reports(b);
    assert.strictEqual(n, number); assert.deepStrictEqual(JSON.parse(text.slice(7)), { number, text: 'you smell', said: at, who: 'a', name: 'Deez', by: 'b', at: t.now }); assert.match(reports(c)[1], /"by":"c"/, 'who hides can report too'); assert.deepStrictEqual(news(a, 'report'), []);
});
await test('room: no report of a message of your own, a made-up one, one that is too old, or without the chat', async () => {
    const t = town(seals), a = t.come('a'), b = t.come('b'); t.say(a, 'one'); const [number] = news(b, 'said')[0], ask = async (p, n) => { t.room.hear(p.seat, JSON.stringify({ report: n })); await settle(); t.room.tick(); return reports(p).at(-1); };
    assert.strictEqual(await ask(a, number), null); assert.strictEqual(await ask(b, 'ab'.repeat(6)), null); assert.notStrictEqual(await ask(b, number), null);
    for (let i = 0; i < 6; i++) { t.now += 5 * MIN; for (const p of [a, b]) t.room.renew(p.seat, t.pass(p.who)); t.room.tick(); } assert.strictEqual(await ask(b, number), null); t.say(a, 'two'); const next = news(b, 'said').at(-1)[0]; t.room.talk('off'); assert.strictEqual(await ask(b, next), null); t.room.talk('everybody'); assert.strictEqual(await ask(b, next), null, 'off forgets everything');
    const bare = town(), d = bare.come('d'), f = bare.come('f'); bare.say(d, 'hi'); bare.room.hear(f.seat, JSON.stringify({ report: news(f, 'said')[0][0] })); await settle(); bare.room.tick(); assert.strictEqual(reports(f)[1], null); assert.deepStrictEqual([a.closed, b.closed, f.closed], [null, null, null]);
});
await test('room: it remembers only so many messages', async () => {
    const t = town(seals), all = []; for (let i = 0; i < 20; i++) all.push(t.come('p' + i)); const b = all[0]; let n = 0; while (n <= KEEP.most) { t.now += 7000; for (const p of all.slice(1)) { t.room.renew(p.seat, t.pass(p.who)); t.room.hear(p.seat, JSON.stringify({ say: 'm' + n++ })); } t.room.renew(b.seat, t.pass(b.who)); t.room.tick(); }
    const sent = news(b, 'said'); t.room.hear(b.seat, JSON.stringify({ report: sent[0][0] })); t.room.hear(b.seat, JSON.stringify({ report: sent.at(-1)[0] })); await settle(); t.room.tick(); const r = reports(b); assert.deepStrictEqual([r[0], r[1]], [sent[0][0], null]); assert.ok(r[3]);
});
await test('room: nonsense as a report closes the line', () => { ['{"report":5}', '{"report":"abc"}', '{"report":"' + 'a'.repeat(12) + '","x":1}'].forEach((m) => { const t = town(seals), a = t.come('a'); t.room.hear(a.seat, m); assert.strictEqual(a.closed, CODES.nonsense, m); }); });

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
