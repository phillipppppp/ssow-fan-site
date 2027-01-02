// Tests for the other whales in the town (world/others.js), without a page: the line to the room, walking
// smoothly, coming back after a bad connection. The room is the real one (cloudflare/whale-town/room.js).
//   node tools/test-world-others.mjs [part of a name]
import assert from 'node:assert';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { createRoom, CODES } from '../cloudflare/whale-town/room.js';
import { limitsOf } from '../cloudflare/whale-town/snow.js';
import { createRules } from '../cloudflare/whale-town/chat-rules.js';
const require = createRequire(import.meta.url), Town = require('../world/map.js'), Game = require('../world/game.js'), Others = require('../world/others.js');

let passed = 0, failed = 0;
const only = process.argv[2];
async function test(name, run) {
    if (only && !name.includes(only)) return;
    try { await run(); passed++; console.log('ok    ' + name); } catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e.stack || e).split('\n').slice(0, 6).join('\n        ')); }
}
const S = Town.start, soon = () => new Promise((r) => setTimeout(r, 0)), LOOK = { art: 'QUJD', traits: { Hat: 'Halo' } };

/* what a line said about places: the rest is about the line itself */
const steps = (l) => l.said.filter((s) => s[1].startsWith('['));
/* what the chat box hears */
const ear = () => { const e = { lost: [], missed: [], may: [], texts: [] }; e.chat = { may: (v) => e.may.push(v), said: (w, m) => e.texts.push(m.text), no() {}, sealed() {}, lost: (y) => e.lost.push(y), missed: (m) => e.missed.push([m.list && m.list.map((x) => x.text), m.gap]) }; return e; };
/* a town with one page in it, a clock of its own, and a pretend network. o: made: what makes a whale of a look */
function world(o = {}) {
    const w = { t: 1000000, lines: [], delay: 40, down: false, asks: 0, seen: 0, made: [], scene: [], refuse: false };
    w.room = createRoom({ now: () => w.t, map: Town, speed: Game.SPEED, look: async (n) => o.look ? o.look(n) : LOOK, wake() {}, rules: createRules(['darn']), winter: o.winter, limits: limitsOf(readFileSync(new URL('./test-snow-limits.json', import.meta.url), 'utf8')) });
    w.room.turn('everybody');
    w.post = []; let latest = 0;                                   /* what is on its way: [when, does], and it never overtakes */
    const post = (does) => { latest = Math.max(latest, w.t + w.delay); w.post.push([latest, does]); };
    const pass = (who, more = {}) => ({ who, name: 'N' + who, badge: false, whale: 1, unseen: false, tester: false, at: w.t, until: w.t + 7 * 60000, ...more });
    w.pass = pass;
    w.passes = new Map();
    w.town = (more) => { const text = 'pass' + w.passes.size; w.passes.set(text, pass('me', { at: w.t + w.passes.size, ...more })); return { url: 'https://whale-town.example', pass: text }; };
    /* the page's end of a line */
    w.open = (url, words) => {
        const l = { url, words, readyState: 0, bufferedAmount: 0, said: [], code: null };
        w.lines.push(l);
        const over = (code) => { if (l.code !== null) return; l.code = code; post(() => { l.readyState = 3; l.onclose && l.onclose({ code }); }); };
        const there = { send: (text) => { if (l.code === null) post(() => { if (l.readyState === 1 && !w.down) l.onmessage({ data: text }); }); }, close: over };
        post(() => {
            if (w.refuse || w.down) { l.code = 1006; l.readyState = 3; l.onerror && l.onerror({}); l.onclose({ code: 1006 }); return; }
            l.readyState = 1; l.onopen({}); l.seat = w.room.come(there, w.passes.get(words[1]));
        });
        l.send = (text) => { assert.strictEqual(l.readyState, 1); l.said.push([w.t, text]); post(() => { if (l.code !== null || w.down) return; if (text.startsWith('{"pass":"')) { if (w.room.spend(l.seat)) w.room.renew(l.seat, w.passes.get(JSON.parse(text).pass)); } else w.room.hear(l.seat, text); }); };
        l.close = () => { if (l.code !== null) return; l.code = 1000; l.readyState = 3; post(() => { if (l.seat) w.room.gone(l.seat); }); };
        l.cut = (code = 1006) => { over(code); if (l.seat) w.room.gone(l.seat); };
        return l;
    };
    w.me = Game.whale(S.x, S.y);
    w.others = Others.start({
        now: () => w.t, time: () => w.t, pass: () => { w.asks++; o.pass && o.pass(w); }, chat: o.chat, snow: o.snow, open: w.open, random: () => 0.5, map: () => Town, me: () => w.me,
        add: (x) => { w.scene.push(x); }, remove: (x) => { w.scene.splice(w.scene.indexOf(x), 1); },
        make: async (art, traits) => { w.made.push(art); if (o.make) return o.make(art, traits); return { look: art, turn: (way, view) => (way === 'left' || way === 'right' ? way : view), high: 80 }; }, guest: () => ({ guest: true, turn: (a, b) => b, high: 80 }),
        shown: () => { w.seen++; }
    });
    /* time goes by: 16 ms a picture, a tick of the room every 200. each: before every picture */
    w.run = async (ms, each) => {
        for (const end = w.t + ms; w.t < end;) {
            w.t += 16;
            if (Math.floor(w.t / 200) !== Math.floor((w.t - 16) / 200)) w.room.tick();
            const due = w.post.filter((p) => p[0] <= w.t); w.post = w.post.filter((p) => p[0] > w.t);
            for (const p of due) p[1]();
            if (each) each(w.t);
            w.others.step(16);
            if (due.length) await soon();
        }
        await soon();
    };
    /* somebody else, right in the room. say(x, y, way, walking) */
    w.friend = (who, more) => {
        const f = { got: [], code: null }; f.seat = w.room.come({ send: (t) => f.got.push(JSON.parse(t)), close: (c) => { f.code = c; } }, pass(who, more));
        f.say = (x, y, way = 0, walking = 0) => w.room.hear(f.seat, JSON.stringify([Math.round(x * 10), Math.round(y * 10), way, walking])); f.gone = () => w.room.gone(f.seat);
        f.all = (k) => f.got.flatMap((m) => m[k] || []); return f;
    };
    return w;
}
/* somebody who walks in a straight line, as a page would say it: five times a second */
function walker(f, x, y, way, speed = 100) {
    let last = 0, from = null;
    const at = { x, y }, d = [[1, 0], [-1, 0], [0, 1], [0, -1]][way];
    return { at, each: (t) => { from = from ?? t; at.x = x + d[0] * (t - from) / 1000 * speed; at.y = y + d[1] * (t - from) / 1000 * speed; if (t - last >= 200) { last = t; f.say(at.x, at.y, way, 1); } }, stop: () => f.say(at.x, at.y, way, 0) };
}

await test('off: without a way into the room nothing happens at all', async () => {
    const w = world(); w.others.town(null); await w.run(3000); assert.deepStrictEqual([w.lines.length, w.seen, w.scene.length], [0, 0, 0]);
    for (const bad of [undefined, {}, { url: 'x' }, { url: 'javascript:1', pass: 'a' }, { url: 'https://whale-town.example', pass: 5 }, 'text']) { w.others.town(bad); await w.run(200); }
    assert.strictEqual(w.lines.length, 0);
});
await test('in: a line opens with the pass in it, says where I am, and I don’t see myself', async () => {
    const w = world(); w.others.town(w.town()); await w.run(1000);
    assert.deepStrictEqual([w.lines.length, w.lines[0].url, w.lines[0].words], [1, 'wss://whale-town.example/walk', ['whale-town', 'pass0']]);
    assert.deepStrictEqual(steps(w.lines[0]).map((s) => s[1]), [JSON.stringify([S.x * 10, S.y * 10, 0, 0])], 'standing still costs nothing'); assert.deepStrictEqual([w.seen, w.scene.length], [1, 0]);
});
await test('in: nobody is told that they can be seen while they hide', async () => {
    const w = world(); w.others.town(w.town({ unseen: true })); await w.run(1000); assert.strictEqual(w.lines.length, 1);
});
await test('see: who is there comes into town with name, badge and look, and goes again', async () => {
    const w = world(), a = w.friend('a', { badge: true }); a.say(500, 700, 1); w.others.town(w.town()); await w.run(1000);
    const x = w.scene[0]; assert.deepStrictEqual([w.scene.length, x.x, x.y, x.way, x.view, x.move, x.tag, x.whale.look], [1, 500, 700, 'left', 'left', 'idle', { name: 'Na', badge: true }, 'QUJD']);
    const b = w.friend('b'); b.say(520, 700); await w.run(600); assert.strictEqual(w.scene.length, 2); assert.strictEqual(w.made.length, 1, 'the same look is made only once');
    a.gone(); await w.run(400); assert.deepStrictEqual(w.scene.map((s) => s.tag.name), ['Nb']);
});
await test('see: they also see me, and where I stop', async () => {
    const w = world(), a = w.friend('a'); a.say(500, 700); w.others.town(w.town()); await w.run(500);
    await w.run(2000, () => Game.step(w.me, { x: 1, y: 0 }, 16, Town)); await w.run(500, () => Game.step(w.me, { x: 0, y: 0 }, 16, Town));
    const last = a.all('at').at(-1); assert.deepStrictEqual(last.slice(1), [Math.round(w.me.x * 10), Math.round(w.me.y * 10), 0, 0]); assert.ok(w.me.x > S.x + 150);
    assert.strictEqual(a.all('back').length, 0); const gaps = steps(w.lines[0]).map((s, i, l) => i ? s[0] - l[i - 1][0] : 999); assert.ok(Math.min(...gaps.slice(1)) >= 190, 'five times a second at most: ' + gaps); assert.ok(steps(w.lines[0]).length < 16);
});
for (const speed of [100, 45]) await test('smooth: at ' + speed + ' a second they walk steadily, without a jump, and end where they stopped', async () => {
    const w = world(), a = w.friend('a'); a.say(400, 660); w.others.town(w.town()); await w.run(1500);
    const x = w.scene[0], go = walker(a, 400, 660, 0, speed), steps = [], legs = []; let was = x.x;
    await w.run(4000, (t) => { go.each(t); }); was = x.x;
    await w.run(3000, (t) => { go.each(t); steps.push(x.x - was); was = x.x; legs.push(x.move); });
    const even = speed * 0.016, body = steps.slice(1); assert.ok(Math.max(...body) < even * 1.5 && Math.min(...body) > even * 0.5, Math.min(...body).toFixed(2) + ' to ' + Math.max(...body).toFixed(2) + ', and it should be ' + even);
    assert.deepStrictEqual([...new Set(legs)], ['walk']); assert.ok(go.at.x - x.x < speed * 0.8 && go.at.x > x.x, 'not far behind: ' + (go.at.x - x.x));
    go.stop(); await w.run(1500); assert.deepStrictEqual([x.x, x.y, x.move, x.view], [Math.round(go.at.x * 10) / 10, 660, 'idle', 'right']);
});
await test('smooth: also when the network stutters', async () => {
    const w = world(), a = w.friend('a'); a.say(400, 660); w.others.town(w.town()); await w.run(1500);
    const x = w.scene[0], go = walker(a, 400, 660, 0); let was = x.x, most = 0, back = 0;
    await w.run(7000, (t) => { w.delay = 40 + (Math.floor(t / 600) % 3) * 120; go.each(t); most = Math.max(most, x.x - was); back = Math.min(back, x.x - was); was = x.x; });
    assert.ok(most < 5.5, 'the biggest step: ' + most); assert.strictEqual(back, 0, 'never backwards');
});
await test('smooth: round a corner they go the way that was walked, and look where they go', async () => {
    const w = world(), a = w.friend('a'); a.say(400, 660); w.others.town(w.town()); await w.run(1500);
    const x = w.scene[0], one = walker(a, 400, 660, 0); await w.run(1000, one.each); a.say(one.at.x, one.at.y, 0, 1); await w.run(200);
    const two = walker(a, one.at.x, one.at.y, 2); let off = 0; await w.run(1500, (t) => { two.each(t); off = Math.max(off, Math.min(Math.abs(x.y - 660), Math.abs(x.x - one.at.x))); });
    assert.ok(off < 3, 'off the way by ' + off); assert.strictEqual(x.way, 'down'); two.stop(); await w.run(1200); assert.deepStrictEqual([x.x, x.move], [Math.round(one.at.x * 10) / 10, 'idle']);
});
await test('smooth: after a long sleep of the page everybody is where they are now, at once', async () => {
    const w = world(), a = w.friend('a'); a.say(400, 660); w.others.town(w.town()); await w.run(1500); const x = w.scene[0], go = walker(a, 400, 660, 0);
    const step = w.others.step; w.others.step = () => {}; await w.run(9000, go.each); w.others.step = step; await w.run(200, go.each); assert.ok(go.at.x - x.x < 90, String(go.at.x - x.x));
});
await test('look: until it arrives nobody stands there half finished, and after a while it is a plain whale', async () => {
    let bring; const w = world({ look: () => new Promise((r) => { bring = r; }) }), a = w.friend('a'); a.say(500, 700); w.others.town(w.town()); await w.run(1500); assert.strictEqual(w.scene.length, 0);
    await w.run(5000); assert.deepStrictEqual([w.scene.length, w.scene[0].whale.guest], [1, true]); bring(LOOK); await soon(); await w.run(600); assert.deepStrictEqual([w.scene.length, w.scene[0].whale.look], [1, 'QUJD']);
});
await test('look: a broken one is a plain whale, and the town goes on', async () => {
    const w = world({ make: () => { throw new Error('broken'); } }), a = w.friend('a'); a.say(500, 700); w.others.town(w.town()); await w.run(6500); assert.deepStrictEqual([w.scene.length, w.scene[0].whale.guest], [1, true]);
});
await test('name: a new one, and hiding: gone at once, and back', async () => {
    const w = world(), a = w.friend('a'); a.say(500, 700); w.others.town(w.town()); await w.run(1000);
    w.t += 5; w.room.renew(a.seat, w.pass('a', { name: 'New', badge: true })); await w.run(400); assert.deepStrictEqual(w.scene[0].tag, { name: 'New', badge: true });
    w.room.renew(a.seat, w.pass('a', { unseen: true })); await w.run(400); assert.strictEqual(w.scene.length, 0); w.room.renew(a.seat, w.pass('a')); await w.run(400); assert.strictEqual(w.scene.length, 1);
});
await test('pass: a new one goes over the same line, and hides me when it says so', async () => {
    const w = world(), a = w.friend('a'); a.say(500, 700); w.others.town(w.town()); await w.run(1000); assert.strictEqual(a.all('in').length, 1);
    w.others.town(w.town({ unseen: true })); await w.run(500); assert.deepStrictEqual([w.lines.length, a.all('out').length, w.scene.length], [1, 1, 1]);
    for (let i = 0; i < 4; i++) { await w.run(5 * 60000 / 100); w.t += 4.9 * 60000; w.others.town(w.town()); await w.run(300); } assert.strictEqual(w.lines.length, 1);
});
await test('off: when the owner turns it off all others go, and we ask again only with a new pass', async () => {
    const w = world(), a = w.friend('a'); a.say(500, 700); w.others.town(w.town()); await w.run(1000); w.room.turn('off'); await w.run(8000); assert.deepStrictEqual([w.scene.length, w.lines.length], [0, 1]);
    w.others.town(null); await w.run(60000 * 2); assert.strictEqual(w.lines.length, 1); w.room.turn('everybody'); w.others.town(w.town()); await w.run(1000); assert.strictEqual(w.lines.length, 2);
});
await test('bad line: they stay where they are, we come back, and who has left in the meantime is gone', async () => {
    const w = world(), a = w.friend('a'), b = w.friend('b'); a.say(500, 700); b.say(520, 720); w.others.town(w.town()); await w.run(1000); const x = w.scene.find((s) => s.tag.name === 'Na');
    w.lines[0].cut(); await w.run(300); assert.strictEqual(w.scene.length, 2, 'nobody blinks'); b.gone(); await w.run(4000); assert.strictEqual(w.lines.length, 2); assert.deepStrictEqual([w.scene.length, w.scene[0] === x], [1, true]); assert.strictEqual(w.seen, 2);
    a.gone(); w.lines[1].cut(); await w.run(9000); assert.deepStrictEqual([w.lines.length, w.scene.length], [3, 0], 'also when nobody at all is left');
});
await test('Cloudflare is gone: you walk alone, it tries a few times more and more slowly, then waits for a new pass', async () => {
    const w = world(), a = w.friend('a'); a.say(500, 700); w.others.town(w.town()); await w.run(1000); w.refuse = true; w.lines[0].cut(); await w.run(7000); assert.strictEqual(w.scene.length, 0);
    await w.run(280000); const n = w.lines.length; assert.ok(n >= 5 && n <= 8, n + ' times'); await w.run(200000); assert.strictEqual(w.lines.length, n);
    w.refuse = false; w.friend('z').say(520, 700); w.others.town(w.town()); await w.run(1000); assert.deepStrictEqual([w.lines.length, w.scene.length], [n + 1, 1]);
});
await test('a line that never answers counts as broken', async () => {
    const w = world(); w.open = null; const lines = []; const o = Others.start({ now: () => w.t, time: () => w.t, open: () => { const l = { readyState: 0, close() { this.closed = true; } }; lines.push(l); return l; }, random: () => 0.5, map: () => Town, me: () => w.me, add() {}, remove() {}, make() {}, guest() {}, shown() {} });
    o.town({ url: 'https://whale-town.example', pass: 'x' }); for (let i = 0; i < 1200; i++) { w.t += 16; o.step(16); } assert.strictEqual(lines.length, 2); assert.strictEqual(lines[0].closed, true);
});
await test('full: you walk alone, and it asks again after five minutes, because every knock counts for the free plan', async () => {
    const w = world(), all = Array.from({ length: 20 }, (_, i) => w.friend('f' + i)); all.forEach((f) => f.say(500, 700)); w.others.town(w.town()); await w.run(3000); assert.deepStrictEqual([w.scene.length, w.lines.length, w.lines[0].code], [0, 1, CODES.full]);
    await w.run(280000); assert.strictEqual(w.lines.length, 1); all[0].gone(); await w.run(25000); assert.deepStrictEqual([w.lines.length, w.scene.length, w.seen], [2, 19, 1]);
});
await test('elsewhere, or thrown out: it doesn’t come back by itself', async () => {
    for (const code of [CODES.elsewhere, CODES.cheat, CODES.off]) { const w = world(); w.others.town(w.town()); await w.run(500); w.lines[0].cut(code); await w.run(100000); assert.strictEqual(w.lines.length, 1, String(code)); }
});
await test('a step the room doesn’t believe: it waits a moment, and never moves your own whale', async () => {
    const w = world(), a = w.friend('a'); a.say(500, 700); w.others.town(w.town()); await w.run(1000); w.me.x += 250; const x = w.me.x; await w.run(6000); assert.strictEqual(w.me.x, x);
    assert.strictEqual(a.all('at').at(-1)?.[1], Math.round(x * 10)); assert.ok(w.lines[0].said.length < 9, w.lines[0].said.length + ' messages'); assert.strictEqual(w.lines.length, 1);
});
await test('leave: the line is over, and nobody is left; a page that sleeps says that it stands', async () => {
    const w = world(), a = w.friend('a'); a.say(500, 700); w.others.town(w.town()); await w.run(1000, () => Game.step(w.me, { x: 1, y: 0 }, 16, Town)); w.others.rest(); await w.run(300, () => { }); assert.strictEqual(a.all('at').at(-1)[4], 0);
    w.others.leave(); await w.run(500); assert.deepStrictEqual([w.scene.length, w.lines[0].code, a.all('out').length], [0, 1000, 1]); await w.run(9000); assert.strictEqual(w.lines.length, 1);
});
await test('at the entrance no line opens: only when your whale is in town', async () => {
    const w = world(), me = w.me; w.me = null; w.others.town(w.town()); await w.run(3000); assert.strictEqual(w.lines.length, 0); w.me = me; await w.run(500); assert.strictEqual(w.lines.length, 1);
});
await test('nonsense from the line changes nothing and breaks nothing', async () => {
    const w = world(), a = w.friend('a'); a.say(500, 700); w.others.town(w.town()); await w.run(1000); const l = w.lines[0], id = w.scene[0] && w.friend, say = (m) => l.onmessage({ data: typeof m === 'string' ? m : JSON.stringify(m) });
    for (const m of ['{', 'null', '5', '[]', { in: 5 }, { in: [5, null, [], ['x'], ['0123456789ab', { a: 1 }, 1, 1, 1, 1, 1], ['0123456789ab', 'x', false, 1e99, 5, 0, 0], ['0123456789ab', 'x', false, 5, 5, 9, 0], ['__proto__', 'x', false, 5, 5, 0, 0]] }, { at: [[]], out: [{}], look: [['0123456789ab', 5, null]], name: [['nobody']] }, new ArrayBuffer(4)]) l.onmessage({ data: m instanceof ArrayBuffer || typeof m === 'string' ? m : JSON.stringify(m) });
    await w.run(500); assert.deepStrictEqual([w.scene.length, w.scene[0].tag.name], [1, 'Na']);
    say({ in: [['0123456789ab', 'x'.repeat(500), false, 5000, 7000, 0, 0]], look: [['0123456789ab', 'QUJD', {}]] }); await w.run(500); assert.ok(w.scene[1].tag.name.length <= 32);
    say({ in: Array.from({ length: 500 }, (_, i) => [i.toString(16).padStart(12, '0'), 'x', false, 5000, 7000, 0, 0]) }); await w.run(6000); assert.ok(w.scene.length <= 40, String(w.scene.length));
});
const quiet = async (w, ms) => { for (const end = w.t + ms; w.t < end;) { w.others.pulse(); await w.run(48); w.t += 4950; w.room.tick(); } };       /* a long time without pictures: only the pulse */
await test('line: when it is quiet we ask whether the room is there, and it stays', async () => {
    const w = world(); w.others.town(w.town()); await w.run(500); await quiet(w, 5 * 60000); const n = w.lines[0].said.filter((s) => s[1] === '{"ping":1}').length;
    assert.ok(n >= 10 && n <= 16, n + ' times in five minutes'); assert.deepStrictEqual([w.lines.length, w.lines[0].code, w.asks], [1, null, 0]);
});
await test('line: lost without a word: a new one within half a minute, and what was said meanwhile', async () => {
    const e = ear(), w = world({ chat: e.chat }), a = w.friend('a', { talk: true }); w.room.talk('everybody', w.t); a.say(500, 700); w.others.town(w.town({ talk: true })); await w.run(4000);
    assert.deepStrictEqual(e.missed, [[null, null]]); const l = w.lines[0]; l.deaf = true; const hear = l.onmessage; l.onmessage = () => {}; w.room.hear(a.seat, '{"say":"are you there"}'); await w.run(1000); assert.deepStrictEqual(e.texts, []);
    await w.run(29000); assert.strictEqual(w.lines.length, 2); assert.deepStrictEqual(e.missed.length, 2); assert.deepStrictEqual(e.missed[1][0], ['are you there']); assert.ok(e.missed[1][1] > 20000 && e.missed[1][1] < 32000, String(e.missed[1][1])); assert.strictEqual(w.scene.length, 1); l.onmessage = hear;
});
await test('line: you come back to the page, and the lost line is replaced within a few seconds, also when the clock of the page stood still', async () => {
    let still = 0; const w = world(), now = () => w.t - still; const o = w.others; w.me = null; o.leave();
    const lines = []; const mine = Others.start({ now, time: () => w.t, pass: () => w.asks++, open: (u, p) => { const l = w.open(u, p); lines.push(l); return l; }, random: () => 0.5, map: () => Town, me: () => Game.whale(S.x, S.y), add() {}, remove() {}, make: async () => ({}), guest: () => ({}), shown() {} });
    w.others = mine; mine.town(w.town()); await w.run(1000); lines[0].onmessage = () => {}; w.t += 5 * 60000; still = 5 * 60000; mine.wake(); await w.run(4000); assert.deepStrictEqual([lines.length, lines[1].readyState, w.asks], [2, 1, 0]);
});
await test('line: a computer that slept with the page open: nobody tells the page, the pulse notices it', async () => {
    const w = world(); w.others.town(w.town()); await w.run(1000); w.others.pulse(); await w.run(3000); w.lines[0].onmessage = () => {}; w.t += 5 * 60000; w.others.pulse(); await w.run(3500); assert.deepStrictEqual([w.lines.length, w.lines[1].readyState], [2, 1]);
});
await test('pass: too old after a long sleep: it asks for a new one first, and connects as soon as that is here', async () => {
    const w = world(); w.others.town(w.town()); await w.run(1000); w.lines[0].cut(4004); await w.run(500); assert.ok(w.asks > 0); assert.strictEqual(w.lines.length, 1); w.others.town(w.town()); await w.run(300); assert.deepStrictEqual([w.lines.length, w.lines[1].readyState], [2, 1]);
    w.t += 20 * 60000; w.lines[1].cut(); w.asks = 0; await w.run(500); w.others.wake(); await w.run(500); assert.strictEqual(w.lines.length, 2, 'not with an old pass'); assert.ok(w.asks > 0); w.others.town(w.town()); await w.run(300); assert.strictEqual(w.lines.length, 3);
});
await test('elsewhere: two pages don’t push each other out: coming back to one asks for nothing', async () => {
    const w = world(); w.others.town(w.town()); await w.run(1000); w.lines[0].cut(CODES.elsewhere); await w.run(1000); w.others.wake(); await w.run(20000); assert.deepStrictEqual([w.lines.length, w.asks], [1, 0]);
});
await test('Cloudflare is gone: a fresh pass is not asked for again and again', async () => {
    const w = world(); w.others.town(w.town()); await w.run(1000); w.refuse = true; w.lines[0].cut(); await w.run(60000); assert.strictEqual(w.asks, 0); assert.ok(w.lines.length < 8, String(w.lines.length));
});
await test('chat: it hears that there is no line, and that it is back, but not of a blink', async () => {
    const e = ear(), w = world({ chat: e.chat }); w.others.town(w.town()); await w.run(1000); w.lines[0].cut(); await w.run(2500); assert.deepStrictEqual(e.lost, []); w.refuse = true; w.lines.at(-1).cut(); await w.run(6000); assert.deepStrictEqual(e.lost, [true]);
    w.refuse = false; await w.run(40000); assert.deepStrictEqual(e.lost, [true, false]);
});
/* ---------- snowballs ---------- */
const WHITE = { x: 480, y: 640 }; for (; !(Town.snowy(WHITE.x, WHITE.y) && Town.free(WHITE.x, WHITE.y)); WHITE.x += 4);
await test('snow: the room says how many balls there are, an old answer changes nothing, and a throw of somebody else comes with their whale', async () => {
    const may = [], pace = [], threw = [], w = world({ snow: { may: (...a) => { may.push(a.slice(0, 3)); pace.push(a[5]); }, threw: (one, x, y) => threw.push([one.tag.name, x, y]), struck() {} }, winter: () => true });
    Object.assign(w.me, WHITE); assert.strictEqual(w.others.scoop(true), false, 'no line yet'); assert.strictEqual(w.others.toss(1, 1), false);
    w.room.snow('everybody'); const f = w.friend('f'); f.say(WHITE.x + 40, WHITE.y); w.others.town(w.town()); await w.run(1500); assert.deepStrictEqual(may, [[true, 0, false]]); assert.strictEqual(pace[0].length, 4); assert.ok(pace[0][0] > 1 && pace[0][1] < pace[0][2], 'how quickly you may throw: ' + pace[0]);
    assert.strictEqual(w.others.scoop(true), true); await w.run(700); assert.deepStrictEqual(may.at(-1), [true, 5, true]); w.others.scoop(false); const n = may.length; w.others.toss(WHITE.x + 30, WHITE.y); await w.run(600);
    assert.strictEqual(may.length, n + 1, 'one answer for both'); assert.deepStrictEqual(may.at(-1), [true, 9, false]); assert.deepStrictEqual(f.all('throw').map((b) => b.slice(1)), [[(WHITE.x + 30) * 10, WHITE.y * 10]]);
    w.room.hear(f.seat, '{"scoop":1}'); w.room.hear(f.seat, JSON.stringify({ throw: [WHITE.x * 10, WHITE.y * 10] })); await w.run(500); assert.deepStrictEqual(threw, [['Nf', WHITE.x, WHITE.y]]);
    w.room.snow('off'); await w.run(500); assert.deepStrictEqual(may.at(-1), [false, 0, false]);
});
await test('snow: a room that does not know it says nothing, and the page asks nothing', async () => {
    const may = [], w = world({ snow: { may: (...a) => may.push(a), threw() {} } }); w.others.town(w.town()); await w.run(3000); assert.deepStrictEqual(may, []); assert.ok(!w.lines[0].said.some((s) => /scoop|throw/.test(s[1])));
});

await test('snow: after a broken line the first word of the room counts: without snowballs in it you may not any more', async () => {
    const may = [], w = world({ snow: { may: (...a) => may.push(a.slice(0, 2)), threw() {}, struck() {} }, winter: () => true }); Object.assign(w.me, WHITE); w.room.snow('everybody'); w.others.town(w.town()); await w.run(1500); assert.deepStrictEqual(may, [[true, 0]]);
    w.lines.at(-1).cut(); w.room.snow('off'); await w.run(12000); assert.strictEqual(w.lines.length, 2); assert.deepStrictEqual(may.at(-1), [false, 0]);
});
await test('snow: standing, a throw is one message and not two, also when the whale turns, and the others see it turn', async () => {
    const w = world({ snow: { may() {}, threw() {}, struck() {} }, winter: () => true }); Object.assign(w.me, WHITE); w.room.snow('everybody'); const f = w.friend('f'); f.say(WHITE.x + 40, WHITE.y); w.others.town(w.town()); await w.run(1500); w.others.scoop(true); await w.run(3000); w.others.scoop(false); await w.run(600);
    const n = w.lines[0].said.length; for (let i = 0; i < 10; i++) { w.me.way = i % 2 ? 'right' : 'left'; w.others.toss(w.me.x + (i % 2 ? 60 : -60), w.me.y); await w.run(1000); } assert.strictEqual(w.lines[0].said.length - n, 10); assert.strictEqual(f.all('throw').length, 10); assert.strictEqual(f.all('at').at(-1)[3], 0); assert.strictEqual(f.all('at').at(-2)[3], 1);
    w.me.way = 'up'; await w.run(400); assert.strictEqual(w.lines[0].said.length - n, 11, 'a real turn is still said');
});
await test('hits: who is hit comes with the whale, yourself too, and with who threw it', async () => {
    const hits = [], w = world({ snow: { may() {}, threw() {}, struck: (one, word, x, y, by) => hits.push([one.tag ? one.tag.name : 'me', word >= 0 && word < 5, x, y, by && by.tag ? by.tag.name : by && 'me']) }, winter: () => true }); Object.assign(w.me, WHITE); w.room.snow('everybody'); const f = w.friend('f'); f.say(WHITE.x + 60, WHITE.y); w.others.town(w.town()); await w.run(1500);
    w.others.scoop(true); await w.run(300); w.others.scoop(false); w.others.toss(WHITE.x + 60, WHITE.y - 30); await w.run(900); w.room.hear(f.seat, '{"scoop":1}'); w.room.hear(f.seat, JSON.stringify({ throw: [WHITE.x * 10, (WHITE.y - 30) * 10] })); await w.run(900);
    assert.deepStrictEqual(hits, [['Nf', true, WHITE.x + 60, WHITE.y - 30, 'me'], ['me', true, WHITE.x, WHITE.y - 30, 'Nf']]); w.others.hits(false); await w.run(500); assert.ok(w.lines[0].said.some((s) => s[1] === '{"hits":0}'));
});
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
