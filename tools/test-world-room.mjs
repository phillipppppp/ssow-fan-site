// Tests for the room where whales see each other (cloudflare/whale-town/room.js), without Cloudflare:
// pretend players, a pretend clock, the real map.
//   node tools/test-world-room.mjs
import assert from 'node:assert';
import Town from '../world/map.js';
import Game from '../world/game.js';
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

console.log('\n' + passed + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
