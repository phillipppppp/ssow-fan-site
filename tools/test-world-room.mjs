// Tests for the room where whales see each other (cloudflare/whale-town/room.js), without Cloudflare:
// pretend players, a pretend clock, the real map.
//   node tools/test-world-room.mjs
import assert from 'node:assert';
import Town from '../world/map.js';
import Game from '../world/game.js';
import Sky from '../world/sky.js';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { seal } from '../supabase/functions/whale-world/pass.js';
import { limitsOf, winterOf } from '../cloudflare/whale-town/snow.js';
import { createRoom, CODES, LIMITS } from '../cloudflare/whale-town/room.js';

let passed = 0, failed = 0;
async function test(name, run) {
    try { await run(); passed++; console.log('ok    ' + name); } catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e.stack || e).split('\n').slice(0, 6).join('\n        ')); }
}
const S = Town.start, MIN = 60000;
const later = () => new Promise((r) => setTimeout(r, 0));

/* a room with a clock of its own, and whales whose look is there at once */
function town(more = {}) {
    const t = { now: 1e12, asked: [] };
    t.room = createRoom({ now: () => t.now, map: Town, speed: Game.SPEED, look: async (n) => { t.asked.push(n); return { art: 'png-of-it', traits: { Hat: 'Halo' } }; }, ...more });
    t.room.turn('everybody');
    t.pass = (who, extra) => ({ who, name: 'N' + who, badge: false, whale: 1000 + who.length, unseen: false, tester: false, at: t.now, until: t.now + 7 * MIN, ...extra });
    t.come = async (who, extra, at = S) => {
        const p = { who, got: [], closed: null, send(text) { this.got.push(JSON.parse(text)); }, close(code) { this.closed = this.closed || code; } };
        p.seat = t.room.come(p, t.pass(who, extra));
        if (at && p.seat) t.room.hear(p.seat, move(at.x, at.y));
        await later(); t.room.tick();
        return p;
    };
    /* says how it walks, a quarter of a second at a time */
    t.walk = (p, x, y, ms = 250) => { t.now += ms; t.room.hear(p.seat, move(x, y)); t.room.tick(); };
    return t;
}
const move = (x, y, way = 0, on = 1) => JSON.stringify([Math.round(x * 10), Math.round(y * 10), way, on]);
const all = (p, what) => p.got.flatMap((m) => m[what] || []);
const lastAt = (p) => all(p, 'at').at(-1);

await test('two whales see each other: name, place and look, and nothing else', async () => {
    const t = town(), a = await t.come('aa'), b = await t.come('b', { badge: true });
    const seen = all(a, 'in');
    assert.strictEqual(seen.length, 1);
    assert.deepStrictEqual(seen[0].slice(1), ['Nb', true, S.x * 10, S.y * 10, 0, 1]);
    assert.match(seen[0][0], /^[0-9a-f]{12}$/);
    assert.deepStrictEqual(all(b, 'in').map((m) => m[1]), ['Naa']);
    assert.deepStrictEqual(all(a, 'look'), [[seen[0][0], 'png-of-it', { Hat: 'Halo' }]]);
    const text = JSON.stringify(a.got) + JSON.stringify(b.got);
    assert.ok(!/1001|1002|"who"|whale|until|tester/.test(text), text);
    assert.deepStrictEqual([...new Set([...a.got, ...b.got].flatMap(Object.keys))].sort(), ['in', 'look']);
});
await test('an ID is new each time somebody comes in', async () => {
    const t = town(), a = await t.come('a'), b = await t.come('b'); t.room.gone(b.seat); await t.come('b'); t.room.tick();
    const ids = all(a, 'in').map((m) => m[0]); assert.strictEqual(new Set(ids).size, 2); assert.deepStrictEqual(all(a, 'out'), [ids[0]]);
});
await test('who walks is seen walking, and who stands sends nothing on', async () => {
    const t = town(), a = await t.come('a'), b = await t.come('b'); a.got.length = 0;
    t.walk(b, S.x + 20, S.y); assert.deepStrictEqual(lastAt(a).slice(1), [(S.x + 20) * 10, S.y * 10, 0, 1]);
    const n = a.got.length; t.room.tick(); t.now += 1000; t.room.tick(); assert.strictEqual(a.got.length, n);
    assert.strictEqual(all(b, 'at').length, 0, 'nobody hears about their own steps');
});
await test('nobody is in the picture before the first place is there, and it has to be one where a whale can stand', async () => {
    const t = town(), a = await t.come('a'), b = await t.come('b', {}, null);
    assert.strictEqual(all(a, 'in').length, 0);
    t.room.hear(b.seat, move(5, 5)); t.room.tick(); assert.strictEqual(all(a, 'in').length, 0, 'inside a wall');
    t.room.hear(b.seat, move(S.x, S.y)); await later(); t.room.tick(); assert.strictEqual(all(a, 'in').length, 1);
    const c = await t.come('c', {}, null); t.now += LIMITS.first + 1; t.room.tick(); assert.strictEqual(c.closed, 4000, 'who never says where they are goes');
});
await test('no faster than a whale can walk, and never through a wall', async () => {
    const t = town(), a = await t.come('a'), b = await t.come('b');
    t.walk(b, S.x + 400, S.y); assert.strictEqual(lastAt(a), undefined, 'a jump'); assert.ok(b.got.some((m) => m.back));
    for (let i = 1; i <= 12; i++) t.walk(b, S.x + i * 25, S.y);
    assert.strictEqual(lastAt(a)[1], (S.x + 300) * 10, 'the real speed is fine');
    /* from the door of the lounge to the yard behind it: 200 in a straight line, 489 on foot */
    const x = Town.doors[0].back.x; const d = await t.come('d', {}, { x, y: Town.doors[0].back.y }), n = all(a, 'at').length;
    t.now += 3000; t.room.hear(d.seat, move(x, Town.doors[0].back.y - 200)); t.room.tick(); assert.strictEqual(all(a, 'at').length, n, 'through the house');
    t.now += 2500; t.room.hear(d.seat, move(x, Town.doors[0].back.y - 200)); t.room.tick(); assert.strictEqual(all(a, 'at').length, n + 1, 'round it, when there was time for that');
});
await test('a little too fast all the time is seen too, also in small steps', async () => {
    const t = town(), a = await t.come('a'), b = await t.come('b'); let x = 0, dir = 1;
    for (let i = 0; i < 480 && !b.closed; i++) { x += dir * 17; if (Math.abs(x) > 180) dir = -dir; t.walk(b, S.x + x, S.y, 130); }
    assert.strictEqual(b.closed, 4008, 'a third faster');
});
await test('a real walk through the whole square is always believed, also round corners and when messages come late', async () => {
    for (const late of [1, 8]) {
        const t = town(), a = await t.come('a'), b = await t.come('b'), me = Game.whale(S.x, S.y); let seed = 7, way = { x: 1, y: 0 }, held = [], said = 0;
        const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < 6000; i++) {
            if (i % 40 === 0) { const w = dice() * Math.PI * 2; way = { x: Math.cos(w), y: Math.sin(w) }; }
            for (let k = 0; k < 4; k++) Game.step(me, way, 15, Town);
            t.now += 60;
            if (i % 4 === 0) { held.push(move(me.x, me.y)); said++; }
            if (held.length >= late) { held.forEach((m) => t.room.hear(b.seat, m)); held = []; t.room.tick(); }
        }
        assert.strictEqual(b.got.filter((m) => m.back).length, 0, 'late ' + late); assert.strictEqual(b.closed, null); assert.ok(said > 1000);
    }
});
await test('who cheats again and again has to leave, and stays out for a while', async () => {
    const t = town(), b = await t.come('b');
    for (let i = 0; i < LIMITS.strikes + 1; i++) t.walk(b, S.x + (i % 2 ? 700 : -700), S.y, 200);
    assert.strictEqual(b.closed, 4008);
    assert.strictEqual((await t.come('b')).closed, 4008); t.now += LIMITS.out + 1; assert.strictEqual((await t.come('b')).closed, null);
});
await test('too many messages, too long ones and nonsense', async () => {
    const t = town(), a = await t.come('a');
    for (let i = 0; i < 60; i++) t.room.hear(a.seat, move(S.x, S.y)); assert.strictEqual(a.closed, 4009);
    for (const bad of ['', 'hello', '[]', '[1,2,3]', '[1,2,3,4,5]', '["1",2,0,1]', '[1.5,2,0,1]', '[1e9,2,0,1]', '[4780,6080,9,1]', '[4780,6080,0,2]', 'null', '{}', '{"in":[]}', '{"pass":5}', '[[1],2,0,1]', new ArrayBuffer(8), 'x'.repeat(LIMITS.size + 1)]) {
        const p = await t.come('p' + Math.random()); t.now += 1000; t.room.hear(p.seat, bad); assert.strictEqual(p.closed, 4002, String(bad).slice(0, 30)); t.room.gone(p.seat);
    }
    t.now += 1000; const s = await t.come('s'); for (let i = 0; i < 200; i++) { t.now += 220; t.room.hear(s.seat, move(S.x, S.y, 0, 0)); } assert.strictEqual(s.closed, null, 'five a second is fine');
});
await test('twenty at the most; the next one is told so and nobody has to go for them', async () => {
    const t = town(), in_ = []; for (let i = 0; i < 20; i++) in_.push(await t.come('w' + i));
    const x = await t.come('late'); assert.strictEqual(x.closed, 4003); assert.ok(in_.every((p) => !p.closed));
    assert.strictEqual((await t.come('w3')).closed, null, 'who is in already may come again'); assert.strictEqual(in_[3].closed, 4001);
    t.room.gone(in_[5].seat); assert.strictEqual((await t.come('late')).closed, null);
});
await test('one player is there once: the newer place counts', async () => {
    const t = town(), a = await t.come('a'), b1 = await t.come('b'), b2 = await t.come('b');
    assert.strictEqual(b1.closed, 4001); assert.strictEqual(b2.closed, null); t.room.gone(b1.seat); t.room.tick();
    assert.strictEqual(t.room.size(), 2, 'the old goodbye takes nothing away'); t.walk(b2, S.x + 10, S.y); assert.ok(lastAt(a));
    t.room.hear(b1.seat, move(S.x + 90, S.y)); t.room.tick(); assert.strictEqual(lastAt(a)[1], (S.x + 10) * 10, 'and the old one says nothing any more');
});
await test('no endless coming and going', async () => {
    const t = town(); let p; for (let i = 0; i < LIMITS.comes + 1; i++) p = await t.come('a'); assert.strictEqual(p.closed, 4009); t.now += MIN + 1; assert.strictEqual((await t.come('a')).closed, null);
});
await test('no endless hiding and showing up again either, because the others load the look each time', async () => {
    const t = town(), a = await t.come('a'), b = await t.come('b'); for (let i = 0; i < 8; i++) { t.now += 500; t.room.renew(a.seat, t.pass('a', { unseen: i % 2 === 0 })); t.room.tick(); } assert.strictEqual(a.closed, null, 'now and then is fine'); assert.strictEqual(all(b, 'in').length, 5);
    for (let i = 0; i < 40; i++) { t.now += 500; t.room.renew(a.seat, t.pass('a', { unseen: i % 2 === 0 })); t.room.tick(); } assert.strictEqual(a.closed, CODES.often); assert.ok(all(b, 'look').length <= LIMITS.comes + 1, 'looks: ' + all(b, 'look').length);
    const c = await t.come('c'); for (let i = 0; i < 40; i++) { t.now += 500; t.room.renew(c.seat, t.pass('c', { whale: 2000 + i })); } assert.strictEqual(c.closed, CODES.often, 'another whale each time');
});
await test('a pass is over after a few minutes, and a new one keeps you in', async () => {
    const t = town(), a = await t.come('a'), b = await t.come('b');
    t.now += 5 * MIN; t.room.renew(a.seat, t.pass('a')); t.now += 2 * MIN + 1; t.room.tick();
    assert.strictEqual(b.closed, 4004); assert.strictEqual(a.closed, null);
    t.room.renew(a.seat, t.pass('b')); assert.strictEqual(a.closed, 4002, 'somebody else’s pass');
    assert.strictEqual((await t.come('c', { until: t.now - 1 })).closed, 4004);
});
await test('hidden: you see the others, and nobody sees you', async () => {
    const t = town(), a = await t.come('a'), h = await t.come('h', { unseen: true });
    assert.strictEqual(all(a, 'in').length, 0); assert.strictEqual(all(h, 'in').length, 1); t.walk(h, S.x + 10, S.y); assert.strictEqual(all(a, 'at').length, 0);
    assert.ok(!t.asked.includes(1001) || t.asked.length === 1, 'its look isn’t even fetched');
    t.now += 1; t.room.renew(h.seat, t.pass('h')); await later(); t.room.tick(); assert.strictEqual(all(a, 'in').length, 1, 'showing yourself');
    const old = t.pass('h'); t.now += 1; t.room.renew(h.seat, t.pass('h', { unseen: true })); t.room.tick(); assert.strictEqual(all(a, 'out').length, 1, 'and hiding again');
    t.room.renew(h.seat, old); t.room.tick(); assert.strictEqual(all(a, 'in').length, 1, 'an older pass changes nothing');
});
await test('a new name or another whale shows at once', async () => {
    const t = town(), a = await t.come('a'), b = await t.come('b'), id = all(a, 'in')[0][0];
    t.now += 1; t.room.renew(b.seat, t.pass('b', { name: 'Tide', badge: true })); t.room.tick(); assert.deepStrictEqual(all(a, 'name'), [[id, 'Tide', true]]);
    t.now += 1; t.room.renew(b.seat, t.pass('b', { name: 'Tide', badge: true, whale: 77 })); await later(); t.room.tick();
    assert.deepStrictEqual(all(a, 'out'), [id]); assert.strictEqual(all(a, 'in').length, 2); assert.strictEqual(all(a, 'look').length, 2);
});
await test('the switch: off lets nobody in and sends everybody out, testers only means testers', async () => {
    const t = town(), a = await t.come('a'), b = await t.come('b', { tester: true });
    t.room.turn('testers'); assert.strictEqual(a.closed, 4010); assert.strictEqual(b.closed, null);
    assert.strictEqual((await t.come('c')).closed, 4010); assert.strictEqual((await t.come('d', { tester: true })).closed, null);
    t.room.turn('off'); assert.strictEqual(b.closed, 4010); assert.strictEqual((await t.come('d', { tester: true })).closed, 4010); assert.strictEqual(t.room.size(), 0);
    t.room.turn('something'); assert.strictEqual(t.room.mode(), 'off');
    assert.strictEqual(createRoom({ now: () => 0, map: Town, speed: 100, look: async () => null }).mode(), 'off', 'and it begins with off');
});
await test('a look that doesn’t come: the whale is there anyway, and its look follows later', async () => {
    let ok = false; const t = town({ look: async () => { if (!ok) throw new Error('IPFS is away'); return { art: 'late', traits: {} }; } }), a = await t.come('a'), b = await t.come('b');
    assert.strictEqual(all(a, 'in').length, 1); assert.strictEqual(all(a, 'look').length, 0);
    ok = true; t.now += LIMITS.again + 1; t.room.tick(); await later(); t.room.tick(); assert.strictEqual(all(a, 'look')[0][1], 'late'); assert.strictEqual(all(b, 'look')[0][1], 'late');
});
await test('a player whose line is broken disturbs nobody', async () => {
    const t = town(), a = await t.come('a'), b = await t.come('b'); b.send = () => { throw new Error('gone'); };
    t.walk(a, S.x + 10, S.y); const c = await t.come('c'); assert.strictEqual(all(c, 'in').some((m) => m[1] === 'Na'), true); assert.strictEqual(t.room.size(), 2);
});
await test('twenty whales that all walk: little work for the server, and small messages', async () => {
    const t = town(), list = []; for (let i = 0; i < 20; i++) list.push(await t.come('w' + i)); list.forEach((p) => { p.got.length = 0; p.bytes = 0; const s = p.send; p.send = function (x) { this.bytes += x.length; s.call(this, x); }; });
    const from = performance.now(); let x = 0;
    for (let i = 0; i < 240; i++) { t.now += 250; x = i % 16 < 8 ? (i % 16) * 20 : (16 - i % 16) * 20; list.forEach((p) => t.room.hear(p.seat, move(S.x + x, S.y))); t.room.tick(); }
    const ms = performance.now() - from; assert.ok(list.every((p) => !p.closed && !p.got.some((m) => m.back)));
    console.log('        one minute with 20 walking: ' + Math.round(ms) + ' ms of work, ' + Math.round(list[0].bytes / 1024) + ' KB for each player'); assert.ok(ms < 1500); assert.ok(list[0].bytes < 250000);
});await test('hidden: a newcomer gets nothing about somebody who hides, and nobody hears when that one walks, gets a new name or leaves', async () => {
    const t = town(), h = await t.come('h', { unseen: true }), n = await t.come('n'); t.walk(h, S.x + 5, S.y); t.room.renew(h.seat, t.pass('h', { unseen: true, name: 'New', at: t.now + 1 })); t.room.tick(); t.room.gone(h.seat); t.room.tick(); assert.deepStrictEqual(n.got, []);
});
await test('hidden: who shows up again has another id, so nobody can tell who it was', async () => {
    const t = town(), a = await t.come('a'), b = await t.come('b'), was = a.seat.id; b.got.length = 0; t.now += 1000; t.room.renew(a.seat, t.pass('a', { unseen: true })); t.room.tick(); t.now += 1000; t.room.renew(a.seat, t.pass('a')); await later(); t.room.tick(); const ids = all(b, 'in').map((c) => c[0]); assert.strictEqual(ids.length, 1); assert.notStrictEqual(ids[0], was);
});
await test('testers only: a new pass of somebody who is no tester any more ends the line', async () => {
    const t = town(); t.room.turn('testers'); const a = await t.come('a', { tester: true }); t.now += 1000; t.room.renew(a.seat, t.pass('a')); assert.strictEqual(a.closed, CODES.off);
});
await test('whoever stands for a long time can’t jump afterwards: only a few seconds of walking are saved up', async () => {
    const t = town(), a = await t.come('a', {}, { x: 100, y: 700 }), b = await t.come('b'); for (let i = 0; i < 6; i++) { t.now += MIN; t.room.tick(); } b.got.length = 0; t.room.hear(a.seat, move(1700, 700)); t.room.tick(); assert.deepStrictEqual(all(b, 'at'), []); assert.ok(a.got.at(-1).back);
});

/* ---------- snowballs ---------- */
/* the real limits are private: these are made up */
const TEXT = readFileSync(new URL('./test-snow-limits.json', import.meta.url), 'utf8'), L = limitsOf(TEXT);
const WHITE = { x: 480, y: 640 }; for (; !(Town.snowy(WHITE.x, WHITE.y) && Town.free(WHITE.x, WHITE.y) && Town.snowy(WHITE.x + 8, WHITE.y) && Town.free(WHITE.x + 8, WHITE.y)); WHITE.x += 4);
/* may you, balls, messages, picking up */
const snows = (p) => p.got.map((g) => g.snow).filter(Boolean).map((s) => s.slice(0, 4));
const snowTown = (mode = 'everybody') => { const t = town({ winter: () => t.cold, limits: L }); t.cold = true; t.room.snow(mode); t.say = (p, m) => { t.room.hear(p.seat, JSON.stringify(m)); t.room.tick(); return snows(p).at(-1); };
    t.stand = async (who, extra, at = WHITE) => { const p = await t.come(who, extra, at); t.room.hear(p.seat, move(at.x, at.y, 0, 0)); t.room.tick(); return p; };
    t.pick = (p, ms) => { t.say(p, { scoop: 1 }); t.now += ms; return t.say(p, { scoop: 0 }); }; return t; };

await test('snow: 5 balls at once, 5 more while you hold, by the clock of the room, and never more than 99', async () => {
    const t = snowTown(), a = await t.stand('a'); assert.deepStrictEqual(snows(a)[0], [1, 0, 0, 0]);
    assert.deepStrictEqual(t.say(a, { scoop: 1 }), [1, 5, 1, 1]); t.now += 1900; assert.deepStrictEqual(t.say(a, { scoop: 0 }), [1, 20, 2, 0]);
    t.now += 30000; assert.strictEqual(t.say(a, { scoop: 0 })[1], 20, 'letting go counts');
    t.now += 1000; assert.deepStrictEqual(t.pick(a, 12500).slice(0, 2), [1, 99]); t.now += 1000; assert.deepStrictEqual(t.say(a, { scoop: 1 }), [1, 99, 6, 0], 'full');
});
await test('snow: quick tapping gives no more than holding, a pick-up without an end is over by itself, and so many a minute', async () => {
    const t = snowTown(), a = await t.stand('a'); let n = 0; for (let i = 0; i < 15; i++) { n = t.pick(a, 60)[1]; t.now += 60; } assert.ok(n <= 20, 'got ' + n + ' in 1.8 seconds');
    t.now += 120000; assert.strictEqual(t.say(a, { scoop: 1 })[1], n + 5); t.now += 500000; t.room.tick(); t.room.hear(a.seat, '{"scoop":0}'); t.room.tick(); assert.ok(a.got.at(-1).snow[1] <= 99);
    const b = await t.stand('b'); let got = 0; for (let i = 0; i < 30; i++) { got = t.pick(b, 60)[1]; t.now += 700; } assert.strictEqual(got, L.picks * 5);
});
await test('snow: only on white ground, only while standing, only in winter, and a step ends it', async () => {
    const t = snowTown(), a = await t.stand('a', {}, S); assert.strictEqual(Town.snowy(S.x, S.y), false); assert.deepStrictEqual(t.say(a, { scoop: 1 }), [1, 0, 1, 0], 'on the shovelled floor');
    const b = await t.come('b', {}, WHITE); assert.deepStrictEqual(t.say(b, { scoop: 1 }), [1, 0, 1, 0], 'walking'); t.room.hear(b.seat, move(WHITE.x, WHITE.y, 0, 0));
    assert.strictEqual(t.say(b, { scoop: 1 })[1], 5); t.now += 300; t.room.hear(b.seat, move(WHITE.x + 8, WHITE.y, 0, 0)); t.now += 5000; assert.deepStrictEqual(t.say(b, { scoop: 0 }), [1, 5, 3, 0], 'after the step nothing more');
    t.cold = false; assert.strictEqual(t.say(b, { scoop: 1 })[1], 5); t.room.hear(b.seat, '{"throw":[4000,6000]}'); t.room.tick(); assert.strictEqual(b.got.at(-1).snow[1], 5);
});
await test('snow: a throw costs a ball, everybody else sees it from where the room knows you are, and not farther than you can throw', async () => {
    const t = snowTown(), a = await t.stand('a'), b = await t.come('b'), id = all(b, 'in')[0][0]; assert.deepStrictEqual(t.say(a, { throw: [WHITE.x * 10, WHITE.y * 10] }), [1, 0, 1, 0]); assert.strictEqual(all(b, 'throw').length, 0, 'without a ball');
    t.pick(a, 100); assert.strictEqual(t.say(a, { throw: [(WHITE.x + 60) * 10, WHITE.y * 10] })[1], 4); assert.deepStrictEqual(all(b, 'throw'), [[id, (WHITE.x + 60) * 10, WHITE.y * 10]]); assert.strictEqual(all(a, 'throw').length, 0);
    t.now += 600; t.say(a, { throw: [Town.w * 10, WHITE.y * 10] }); const far = all(b, 'throw')[1][1] / 10 - WHITE.x; assert.ok(far > 150 && far < 300, 'so far: ' + far);
    assert.deepStrictEqual(Object.keys(b.got.at(-1)), ['throw'], 'and nobody hears how many balls you have');
});
/* somebody clicks every so many ms, for so long: when a ball flew, in ms */
const clicks = (t, a, every, long) => { const flew = [], from = t.now, at = { throw: [WHITE.x * 10, WHITE.y * 10] }; let have = t.say(a, { hits: 1 })[1]; while (t.now - from < long) { const n = t.say(a, at)[1]; if (n < have) flew.push(t.now - from); have = n; t.now += every; } return flew; };
await test('snow: so many quick throws, then slow ones, and rest brings the quick ones back; too quick ones are dropped, not punished', async () => {
    const t = snowTown(), a = await t.stand('a'); assert.deepStrictEqual(all(a, 'pace'), [L.fast, L.quick, L.slow, L.back]); t.pick(a, 13000); t.now += MIN;
    let flew = clicks(t, a, L.quick, 20000), gaps = flew.slice(1).map((x, i) => x - flew[i]), most = L.fast - 1 + L.spare; assert.ok(gaps.slice(0, most).every((g) => g === L.quick), gaps.join()); const slow = flew.slice(most + 1); assert.ok(slow.length <= (slow.at(-1) - slow[0]) / L.slow + 2, gaps.join()); assert.ok(gaps[most] > L.quick, gaps.join());
    /* nobody gets more over a long time by clicking all the time or by being a bit early every time */
    for (const every of [L.quick - L.early, L.slow - L.early, 130, 333]) { t.pick(a, 13000); t.now += MIN; t.room.renew(a.seat, t.pass('a')); flew = clicks(t, a, every, 25000); assert.ok(flew.length <= most + 25000 / L.slow + 2, every + ': ' + flew.length); assert.ok(flew.length > 20, every + ': only ' + flew.length); }
    /* after a rest there are a few quick ones again, not all */
    t.pick(a, 13000); t.now += MIN; t.room.renew(a.seat, t.pass('a')); clicks(t, a, L.quick, 14000); t.now += L.slow + 3 * L.back; flew = clicks(t, a, L.quick, 8 * L.quick); gaps = flew.slice(1).map((x, i) => x - flew[i]); assert.ok([3, 4].includes(gaps.findIndex((g) => g > L.quick)), gaps.join()); assert.strictEqual(a.closed, null);
});
await test('snow: a page that keeps to the pace loses no ball, also when every message is a bit late', async () => {
    const t = snowTown(), a = await t.stand('a'); t.pick(a, 13000); t.now += MIN; let have = t.say(a, { hits: 1 })[1], quick = L.fast - 1, at = t.now, lost = 0, seed = 7;
    for (let i = 0; i < 60; i++) { seed = seed * 48271 % 2147483647; t.now = Math.max(t.now, at + seed % L.early); const n = t.say(a, { throw: [WHITE.x * 10, WHITE.y * 10] })[1]; if (n !== have - 1) lost++; have = n; if (quick >= 1) { quick--; at += L.quick; } else at += L.slow; } assert.strictEqual(lost, 0);
});
await test('snow: the limits are private: without them, or with one that is no number, there are no snowballs, and everything else goes on', async () => {
    assert.deepStrictEqual(Object.keys(L).length, 18); for (const bad of [undefined, '', '{', 'null', '[]', '{}', TEXT.replace('"safe"', '"save"'), TEXT.replace(/"fast": \d+/, '"fast": "8"'), TEXT.replace(/"back": \d+/, '"back": 0'), TEXT.replace(/"slow": \d+/, '"slow": 1')]) assert.strictEqual(limitsOf(bad), null, String(bad));
    const t = town({ winter: () => true }), a = await t.come('a', {}, WHITE); assert.strictEqual(t.room.snow('everybody'), false); assert.strictEqual(t.room.snow('off'), true); t.room.hear(a.seat, '{"scoop":1}'); t.room.tick(); assert.deepStrictEqual(snows(a).at(-1), [0, 0, 1, 0]); assert.strictEqual(a.closed, null); t.walk(a, WHITE.x + 8, WHITE.y); assert.strictEqual(a.closed, null);
});
await test('snow: the pass says it too, so it also ends when nobody could tell the room; what is newer counts', async () => {
    const t = snowTown(), a = await t.stand('a', { snow: true }); assert.strictEqual(t.pick(a, 100)[0], 1); t.now += 1000; t.room.renew(a.seat, t.pass('a', { snow: false })); t.room.tick(); assert.strictEqual(snows(a).at(-1)[0], 0, 'the pass is newer');
    t.now += 1000; t.room.snow('everybody', t.now); t.room.tick(); assert.strictEqual(snows(a).at(-1)[0], 1, 'the switch is newer');
});
await test('snow: nonsense ends the line, and a number of balls is never believed', async () => {
    for (const m of ['{"scoop":5}', '{"scoop":1,"balls":99}', '{"scoop":"1"}', '{"throw":[1,2,3]}', '{"throw":[-10,20]}', '{"throw":[99999,20]}', '{"throw":["1",2]}', '{"throw":[1.5,2]}', '{"throw":null}', '{"hits":2}', '{"hits":true}', '{"hits":1,"who":"b"}']) { const t = snowTown(), a = await t.stand('a'); t.room.hear(a.seat, m); assert.strictEqual(a.closed, CODES.nonsense, m); }
});
await test('snow: who hides throws only for themselves, and nobody hears of it', async () => {
    const t = snowTown(), h = await t.stand('h', { unseen: true }), b = await t.come('b'); b.got.length = 0; assert.strictEqual(t.pick(h, 100)[1], 5); assert.strictEqual(t.say(h, { throw: [WHITE.x * 10, WHITE.y * 10] })[1], 4); assert.deepStrictEqual(b.got, []);
});
await test('snow: the balls wait for you after a broken line, but not for ever', async () => {
    const t = snowTown(), a = await t.stand('a'); t.pick(a, 1300); t.room.gone(a.seat); t.now += L.keep - 1000; const again = await t.stand('a'); assert.deepStrictEqual(snows(again)[0], [1, 15, 0, 0]);
    t.room.gone(again.seat); t.now += L.keep + 1000; t.room.tick(); const late = await t.stand('a'); assert.deepStrictEqual(snows(late)[0], [1, 0, 0, 0]);
});
await test('snow: a switch of its own, off at first: then nobody hears of it; testers only see each other throw', async () => {
    const t = town(), a = await t.come('a', {}, WHITE); t.room.hear(a.seat, move(WHITE.x, WHITE.y, 0, 0)); assert.ok(!a.got.some((g) => g.snow)); t.room.hear(a.seat, '{"scoop":1}'); t.room.tick(); assert.deepStrictEqual(snows(a).at(-1), [0, 0, 1, 0]); assert.strictEqual(a.closed, null);
    const u = snowTown('testers'), x = await u.stand('x', { tester: true }), y = await u.stand('y', { tester: true }), z = await u.stand('z'); assert.ok(!z.got.some((g) => g.snow)); u.pick(x, 100); u.say(x, { throw: [WHITE.x * 10, WHITE.y * 10] }); assert.strictEqual(all(y, 'throw').length, 1); assert.strictEqual(all(z, 'throw').length, 0);
    u.room.snow('off'); u.room.tick(); assert.deepStrictEqual(snows(x).at(-1), [0, 0, 3, 0]);
});
/* a stands here, b so far to the right of it; a throws at the belly of b and time goes on until it has landed */
const duel = async (far = 60, extra = {}) => { const t = snowTown(), a = await t.stand('a'), b = await t.stand('b', extra, { x: WHITE.x + far, y: WHITE.y }); t.pick(a, 13000);
    t.shoot = (dx = far, dy = -30) => { t.now += 1000; t.say(a, { throw: [(WHITE.x + dx) * 10, (WHITE.y + dy) * 10] }); t.now += 600; t.room.tick(); }; return { t, a, b, c: await t.come('c') }; };
await test('hits: a ball on the body hits, everybody hears the same word, and it takes as long as the ball flies', async () => {
    const { t, a, b, c } = await duel(); t.now += 600; t.say(a, { throw: [(WHITE.x + 60) * 10, (WHITE.y - 30) * 10] }); assert.strictEqual(all(b, 'hit').length, 0, 'not at once'); t.now += 400; t.room.tick();
    const mine = all(b, 'hit')[0], his = all(a, 'hit')[0], other = all(c, 'hit')[0]; assert.strictEqual(mine[0], 0); assert.strictEqual(his[4], 0); assert.deepStrictEqual(other.slice(1, 4), mine.slice(1, 4)); assert.deepStrictEqual(his.slice(1, 4), mine.slice(1, 4));
    assert.strictEqual(other[0], b.seat.id); assert.strictEqual(other[4], a.seat.id); assert.ok(mine[1] >= 0 && mine[1] <= 3); assert.deepStrictEqual(mine.slice(2, 4), [(WHITE.x + 60) * 10, (WHITE.y - 30) * 10]);
});
await test('hits: beside a whale it hits nobody, nor does it hit who threw it', async () => {
    const { t, b, a } = await duel(80); t.shoot(40, -30); t.shoot(80, 30); t.shoot(80, -100); t.shoot(0, -20); assert.strictEqual(all(b, 'hit').length + all(a, 'hit').length, 0);
});
await test('hits: from far away it is a whale shot, from near by never', async () => {
    let x = await duel(170); x.t.shoot(); assert.strictEqual(all(x.b, 'hit')[0][1], 4); const words = new Set(); for (let i = 0; i < 40; i++) { x = await duel(60); x.t.shoot(); words.add(all(x.b, 'hit')[0][1]); } assert.deepStrictEqual([...words].sort(), [0, 1, 2, 3]);
});
await test('hits: the same whale only once in a while and only so many times a minute, whoever throws; the ball flies all the same', async () => {
    const { t, a, b, c } = await duel(); t.shoot(); t.shoot(); assert.strictEqual(all(b, 'hit').length, 1); assert.strictEqual(all(c, 'throw').length, 2); t.now += 1300; t.shoot(); assert.strictEqual(all(b, 'hit').length, 2);
    t.now += MIN * 2; t.room.renew(a.seat, t.pass('a')); const n = all(b, 'hit').length; for (let i = 0; i < 20; i++) { t.shoot(); t.now += 1400; } assert.strictEqual(all(b, 'hit').length - n, L.hits);
});
await test('hits: who says no is never hit and can’t throw; both ways a throw has to wait; saying the same again changes nothing', async () => {
    const { t, a, b } = await duel(); t.say(b, { hits: 0 }); assert.deepStrictEqual(b.got.at(-1).snow.slice(4), [L.wait / 1000, 0]); t.shoot(); assert.strictEqual(all(b, 'hit').length, 0);
    t.now += 60000; t.pick(b, 100); const n = all(a, 'throw').length; assert.strictEqual(t.say(b, { throw: [WHITE.x * 10, WHITE.y * 10] })[1], 5, 'off'); t.say(b, { hits: 1 }); t.now += L.wait - 1000; t.say(b, { hits: 1 }); assert.deepStrictEqual(b.got.at(-1).snow.slice(4), [1, 1]); assert.strictEqual(t.say(b, { throw: [WHITE.x * 10, WHITE.y * 10] })[1], 5, 'too soon');
    t.now += 1100; assert.strictEqual(t.say(b, { throw: [WHITE.x * 10, WHITE.y * 10] })[1], 4); assert.strictEqual(all(a, 'throw').length, n + 1);
});
await test('hits: throwing and then saying no doesn’t save anybody, and the choice is still there after a broken line', async () => {
    const { t, a, b } = await duel(); t.now += 600; t.say(a, { throw: [(WHITE.x + 60) * 10, (WHITE.y - 30) * 10] }); t.say(a, { hits: 0 }); t.now += 600; t.room.tick(); assert.strictEqual(all(b, 'hit').length, 1);
    t.room.gone(a.seat); t.now += MIN; const again = await t.stand('a'); assert.strictEqual(again.got.map((g) => g.snow).filter(Boolean)[0][5], 0);
});
await test('hits: who hides can’t be hit, and hits nobody', async () => {
    const x = await duel(60, { unseen: true }); x.t.shoot(); assert.strictEqual(all(x.c, 'hit').length, 0); const t = snowTown(), h = await t.stand('h', { unseen: true }), b = await t.stand('b', {}, { x: WHITE.x + 60, y: WHITE.y }); t.pick(h, 100); t.now += 600; t.say(h, { throw: [(WHITE.x + 60) * 10, (WHITE.y - 30) * 10] }); t.now += 900; t.room.tick(); assert.strictEqual(all(b, 'hit').length + all(b, 'throw').length, 0);
});
await test('hits: the room wakes up by itself when a ball lands, and nobody has to send anything', async () => {
    let woken = 0; const t = town({ winter: () => true, limits: L, wake: () => { woken++; } }); t.room.snow('everybody'); const a = await t.come('a', {}, WHITE); t.room.hear(a.seat, move(WHITE.x, WHITE.y, 0, 0)); t.room.hear(a.seat, '{"scoop":1}'); t.room.hear(a.seat, JSON.stringify({ throw: [(WHITE.x + 200) * 10, WHITE.y * 10] })); woken = 0; t.room.tick(); assert.ok(woken > 0, 'a ball flies'); t.now += 2000; t.room.tick(); woken = 0; t.room.tick(); assert.strictEqual(woken, 0, 'then it sleeps again');
});
await test('snow: a throw turns the whale for the others, without a step', async () => {
    const t = snowTown(), a = await t.stand('a'), b = await t.come('b'); t.pick(a, 100); b.got.length = 0; t.say(a, { throw: [(WHITE.x - 60) * 10, WHITE.y * 10] }); assert.deepStrictEqual(lastAt(b).slice(1), [WHITE.x * 10, WHITE.y * 10, 1, 0]);
});
await test('snow: who has no snowballs hears nothing of a throw, not even that a whale turned; who walks at the same moment is seen as always', async () => {
    const t = snowTown('testers'), x = await t.stand('x', { tester: true }), y = await t.stand('y', { tester: true }), z = await t.stand('z'), back = [(WHITE.x - 60) * 10, WHITE.y * 10]; t.pick(x, 600); z.got.length = y.got.length = 0;
    t.say(x, { throw: back }); assert.deepStrictEqual(z.got, []); assert.strictEqual(lastAt(y)[3], 1); assert.strictEqual(all(y, 'throw').length, 1);
    t.now += 1000; z.got.length = y.got.length = 0; t.room.hear(x.seat, move(WHITE.x + 8, WHITE.y, 0, 1)); t.say(x, { throw: back }); assert.strictEqual(all(z, 'at').length, 1); assert.strictEqual(all(y, 'at').length, 1); assert.strictEqual(all(z, 'throw').length, 0);
});
await test('hits: who hides while their ball still flies stays unknown: the hit has an empty id', async () => {
    const { t, a, b, c } = await duel(); t.now += 600; t.say(a, { throw: [(WHITE.x + 60) * 10, (WHITE.y - 30) * 10] }); t.now += 1; t.room.renew(a.seat, t.pass('a', { unseen: true })); t.now += 600; t.room.tick();
    assert.strictEqual(all(b, 'hit')[0][4], ''); assert.strictEqual(all(c, 'hit')[0][4], ''); assert.strictEqual(all(a, 'hit')[0][4], 0, 'you know it was you'); for (const p of [b, c]) assert.ok(!JSON.stringify(p.got).includes(a.seat.id), 'the new id of a hidden player');
});
await test('seen: who hides right after a step or a turn is gone, and nothing more comes from there', async () => {
    const t = snowTown(), a = await t.stand('a'), b = await t.stand('b'); t.pick(a, 100); b.got.length = 0; t.now += 1; t.room.hear(a.seat, JSON.stringify({ throw: [(WHITE.x - 60) * 10, WHITE.y * 10] })); t.room.hear(a.seat, move(WHITE.x + 4, WHITE.y, 0, 1)); t.room.renew(a.seat, t.pass('a', { unseen: true })); t.room.tick();
    assert.strictEqual(all(b, 'at').length, 0); assert.ok(!JSON.stringify(b.got).includes(a.seat.id));
});
await test('snow: when it breaks it is off for everybody at once, the room says so, and the owner can turn it on again', async () => {
    let bad = false, broke = 0; const t = town({ winter: () => { if (bad) throw new Error('oops'); return true; }, limits: L, broke: () => { broke++; throw new Error('that too'); } }); t.room.snow('everybody'); const a = await t.come('a', {}, WHITE), b = await t.come('b', {}, WHITE); t.room.hear(a.seat, move(WHITE.x, WHITE.y, 0, 0)); t.room.tick(); assert.deepStrictEqual([t.room.snows(), snows(b).at(-1)[0]], ['everybody', 1]);
    bad = true; for (let i = 0; i < 3; i++) { t.room.hear(a.seat, '{"scoop":1}'); t.room.tick(); } assert.deepStrictEqual([t.room.snows(), broke, snows(b).at(-1)[0], a.closed], ['off', 1, 0, null]);
    bad = false; assert.strictEqual(t.room.snow('testers'), true); assert.strictEqual(t.room.snows(), 'testers');
});
/* worker.js needs Cloudflare only for one class: here it gets a plain one, and a storage in memory */
await test('snow: the server at Cloudflare remembers that they broke, also after a restart, and until the owner turns them on again', async () => {
    register('data:text/javascript,' + encodeURIComponent("export async function resolve(name, at, next) { return name === 'cloudflare:workers' ? { url: 'data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }', shortCircuit: true } : next(name, at); }"));
    const { Square } = await import('../cloudflare/whale-town/worker.js'), SECRET = 'only for tests '.repeat(3), kept = new Map(), env = { SECRET, SNOW_LIMITS: TEXT }; let at = Date.now(), waits = [];
    const start = async () => { let ready; const s = new Square({ storage: { get: async (k) => kept.get(k), put: async (k, v) => { kept.set(k, structuredClone(v)); } }, blockConcurrencyWhile: (does) => { ready = does(); }, waitUntil: (p) => { waits.push(p); } }, env); await ready; return s; };
    const order = async (s, what) => (await s.fetch(new Request('https://room.example/switch', { method: 'POST', body: await seal(SECRET, 'switch', { ...what, at: ++at }) }))).status;
    let s = await start(); assert.strictEqual(await order(s, { snow: 'everybody' }), 200); assert.strictEqual(await order(s, { still: 'everybody' }), 200); s = await start(); assert.strictEqual(await order(s, { still: 'everybody' }), 200, 'a restart alone changes nothing'); assert.strictEqual(await order(s, { still: 'testers' }), 200, 'they are on, only for more people than the login server thinks: that is not off');
    s.room.turn('everybody'); const seat = s.room.come({ send() {}, close() {} }, { who: 'a', name: 'A', whale: 1, at, until: at + MIN }), real = Town.snowy, date = Date.now; s.look = async () => null; Town.snowy = () => { throw new Error('oops'); }; Date.now = () => Date.parse('2027-01-05T12:00Z');
    try { s.room.hear(seat, move(S.x, S.y, 0, 0)); s.room.hear(seat, '{"scoop":1}'); } finally { Town.snowy = real; Date.now = date; } await Promise.all(waits); clearTimeout(s.timer); clearInterval(s.round);
    assert.strictEqual(await order(s, { still: 'everybody' }), 410); s = await start(); assert.strictEqual(await order(s, { still: 'everybody' }), 410, 'after a restart'); assert.strictEqual(await order(s, { snow: 'testers' }), 200); assert.strictEqual(await order(s, { still: 'testers' }), 200);
    env.SNOW_LIMITS = ''; s = await start(); assert.strictEqual(await order(s, { still: 'testers' }), 410, 'the limits are gone');
});
await test('snow: winter is when there is snow anywhere on earth', async () => {
    const cold = winterOf(Sky); for (const [d, is] of [['2026-12-15T12:00Z', true], ['2027-01-31T12:00Z', true], ['2027-02-03T12:00Z', false], ['2026-07-01T12:00Z', false], ['2027-12-02T12:00Z', true]]) assert.strictEqual(cold(Date.parse(d)), is, d);
});
await test('snow: a mistake in there never stops the walking', async () => {
    let bad = false; const t = town({ winter: () => { if (bad) throw new Error('oops'); return true; }, limits: L }); t.room.snow('everybody'); const a = await t.come('a', {}, WHITE), b = await t.come('b'); bad = true; t.room.hear(a.seat, move(WHITE.x, WHITE.y, 0, 0)); t.room.hear(a.seat, '{"scoop":1}'); t.room.tick();
    assert.strictEqual(a.closed, null); assert.deepStrictEqual(a.got.at(-1).snow.slice(0, 2), [0, 0]); t.walk(a, WHITE.x + 8, WHITE.y); assert.strictEqual(lastAt(b)[1], (WHITE.x + 8) * 10);
});

console.log('\n' + passed + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
