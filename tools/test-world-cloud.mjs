// Tests for the server at Cloudflare (cloudflare/whale-town), with Cloudflare's own program for the own
// computer (wrangler dev). Nothing goes online, and the whale pictures come from a pretend server.
//   node tools/test-world-cloud.mjs
import assert from 'node:assert';
import http from 'node:http';
import net from 'node:net';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Town from '../world/map.js';
import { seal, unseal } from '../supabase/functions/whale-world/pass.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), SECRET = 'only for tests '.repeat(3), HOME = 'http://localhost:8080', MIN = 60000, S = Town.start;
const WRANGLER = 'wrangler@4.177.0';
let passed = 0, failed = 0;
async function test(name, run) {
    try { await run(); passed++; console.log('ok    ' + name); } catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e.stack || e).split('\n').slice(0, 6).join('\n        ')); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, why, ms = 4000) => { const from = Date.now(); let v; while (!(v = await what())) { if (Date.now() - from > ms) throw new Error('waited too long for ' + why); await sleep(20); } return v; };
const free = () => new Promise((done) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => done(p)); }); });

await test('settings: messages are not packed, or a few KB could become many MB in the memory of the room', () => { const text = readFileSync(path.join(ROOT, 'cloudflare/whale-town/wrangler.jsonc'), 'utf8'); assert.match(text, /"compatibility_flags": \["no_web_socket_compression"\]/); });
await test('pass: only who knows the secret can make, read or change one, and each is only good for one thing', async () => {
    const what = { who: 'x', whale: 5, name: 'Ünï 🐋' }, text = await seal(SECRET, 'walk', what);
    assert.deepStrictEqual(await unseal(SECRET, 'walk', text), what); assert.match(text, /^[\w-]+$/); assert.notStrictEqual(await seal(SECRET, 'walk', what), text);
    const other = text.slice(0, 30) + (text[30] === 'A' ? 'B' : 'A') + text.slice(31);
    for (const [s, k, t] of [[SECRET + '!', 'walk', text], [SECRET, 'switch', text], [SECRET, 'walk', other], [SECRET, 'walk', text.slice(0, -4)], [SECRET, 'walk', ''], [SECRET, 'walk', null], [SECRET, 'walk', 'x'.repeat(5000)], ['short', 'walk', text], [undefined, 'walk', text]]) assert.strictEqual(await unseal(s, k, t), null);
    await assert.rejects(seal('short', 'walk', what)); await assert.rejects(seal(undefined, 'walk', what));
});

/* ---------- a pretend IPFS ---------- */

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(9000, 7)]);
const asked = []; let ipfs = 'good';
const pictures = http.createServer((q, r) => {
    asked.push(q.url);
    const n = Number(q.url.split('/').pop());
    if (ipfs !== 'good') { r.writeHead(502).end('no'); return; }
    if (q.url.startsWith('/QmYsg')) { r.end(JSON.stringify({ name: 'Pixel Whale #' + n, attributes: [{ trait_type: 'Hat', value: 'Halo' }, { trait_type: 'Skin', value: n }, { trait_type: 5, value: 'x' }], image: 'https://gateway.pinata.cloud/ipfs/' + (n === 666 ? '../../evil' : 'QmPictureOfThatWhale' + n) })); return; }
    r.end(n === 13 || q.url.endsWith('QmPictureOfThatWhale13') ? '<html>not a picture</html>' : q.url.endsWith('QmPictureOfThatWhale14') ? Buffer.concat([PNG, Buffer.alloc(400000)]) : PNG);
}).listen(0, '127.0.0.1');
await new Promise((r) => pictures.once('listening', r));

/* ---------- the server ---------- */

const port = await free(), keep = mkdtempSync(path.join(tmpdir(), 'whale-town-')), base = 'http://127.0.0.1:' + port;
const args = ['-y', WRANGLER, 'dev', '--port', port, '--ip', '127.0.0.1', '--persist-to', keep, '--show-interactive-dev-session=false', '--inspector-port', await free(),
    '--var', '"SECRET:' + SECRET + '"', '--var', '"HOMES:https://ssow-fan-site.vercel.app ' + HOME + '"', '--var', '"IPFS:http://127.0.0.1:' + pictures.address().port + '/"',
    '--var', '"WORDS_FILIPINO:poop"'], BOTH = ['--var', '"WORDS_ENGLISH:darn"', '--env-file', '"' + path.join(keep, 'limits.env') + '"'];
/* the limits of the snowballs: made-up ones, in a file, because of all the quotes in them */
writeFileSync(path.join(keep, 'limits.env'), "SNOW_LIMITS='" + readFileSync(path.join(ROOT, 'tools/test-snow-limits.json'), 'utf8').trim() + "'\n");
let log = '', run;
const begin = (more = BOTH) => { run = spawn('npx', args.concat(more), { cwd: path.join(ROOT, 'cloudflare/whale-town'), shell: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' }, stdio: ['ignore', 'pipe', 'pipe'] }); run.stdout.on('data', (d) => { log += d; }); run.stderr.on('data', (d) => { log += d; }); };
const end = () => { try { if (process.platform === 'win32') execFileSync('taskkill', ['/pid', String(run.pid), '/t', '/f'], { stdio: 'ignore' }); else run.kill(); } catch { /* it is over */ } };
const stop = () => { end(); pictures.close(); };
begin();
const reply = (p, o) => fetch(base + p, o).then(async (r) => ({ status: r.status, text: await r.text() }), () => null);

const made = { at: 0 };
const pass = async (who, more = {}, secret = SECRET) => { made.at = Math.max(Date.now(), made.at + 1); return await seal(secret, 'walk', { who, name: 'N' + who, badge: false, whale: 1234, unseen: false, tester: false, at: made.at, until: Date.now() + 7 * MIN, ...more }); };
const turn = async (mode, more = {}, secret = SECRET, kind = 'switch') => { made.at = Math.max(Date.now(), made.at + 1); return (await reply('/switch', { method: 'POST', body: await seal(secret, kind, { mode, at: made.at, ...more }) })).status; };
/* → { got, code, say, all } ; code: why it was closed, 'refused' when it never opened */
async function line(text, o = {}) {
    const p = { got: [], code: null, open: false }, ws = new WebSocket(base.replace('http', 'ws') + '/walk', { protocols: text === null ? ['whale-town'] : ['whale-town', text], headers: { Origin: o.origin ?? HOME } });
    ws.onopen = () => { p.open = true; }; ws.onmessage = (m) => p.got.push(JSON.parse(m.data)); ws.onclose = (e) => { p.code = p.open ? e.code : 'refused'; }; ws.onerror = () => { /* the close says it */ };
    p.say = (m) => ws.send(typeof m === 'string' || m instanceof ArrayBuffer ? m : JSON.stringify(m)); p.close = () => ws.close(); p.all = (k) => p.got.flatMap((m) => m[k] || []);
    await until(() => p.open || p.code, 'an answer');
    if (p.open && o.at !== null) p.say([S.x * 10, S.y * 10, 0, 0]);
    return p;
}
const why = (p) => until(() => p.code, 'the end');

try {
    await until(async () => (await reply('/')) !== null, 'the server', 60000);

    await test('off: it begins with that, and refuses everybody, also with a good pass', async () => {
        assert.strictEqual((await line(await pass('a', { tester: true }))).code, 'refused');
    });
    await test('the switch: only our login server can turn it, and an old order counts for nothing', async () => {
        assert.strictEqual(await turn('everybody', {}, SECRET + 'x'), 403); assert.strictEqual(await turn('everybody', {}, SECRET, 'walk'), 403); assert.strictEqual(await turn('everybody', { at: Date.now() - 5 * MIN }), 403); assert.strictEqual(await turn('everybody', { at: Date.now() + 5 * MIN }), 403);
        assert.strictEqual((await reply('/switch', { method: 'POST', body: 'x'.repeat(100000) })).status, 403); assert.strictEqual((await line(await pass('a'))).code, 'refused');
        const order = await seal(SECRET, 'switch', { mode: 'everybody', at: (made.at = Date.now()) }), send = () => reply('/switch', { method: 'POST', body: order });
        assert.strictEqual((await send()).status, 200); await sleep(5); assert.strictEqual(await turn('off'), 200); assert.strictEqual((await send()).status, 403, 'the same order again');
        assert.strictEqual(await turn('nonsense'), 403);
    });
    await test('testers only: testers get in, others don’t', async () => {
        assert.strictEqual(await turn('testers'), 200); assert.strictEqual((await line(await pass('a'))).code, 'refused');
        const t = await line(await pass('t', { tester: true })); assert.strictEqual(t.open, true); assert.strictEqual(await turn('off'), 200); assert.strictEqual(await why(t), 4010);
    });
    await turn('everybody');
    await test('who has no good pass, or comes from another page, is refused', async () => {
        for (const [text, o] of [[null], ['made-up-'.repeat(12)], [await pass('a', {}, 'x'.repeat(40))], [await pass('a', { until: Date.now() - 1 })], [await pass('a'), { origin: 'https://evil.example' }], [await pass('a'), { origin: '' }], [await pass('a', { whale: 10000 })], [await pass('a', { name: '' })], [await pass('a', { who: 5 })]]) assert.strictEqual((await line(text, o)).code, 'refused', String(text).slice(0, 20));
        assert.strictEqual((await reply('/')).status, 404); assert.strictEqual((await reply('/walk')).status, 404); assert.strictEqual((await reply('/switch')).status, 404);
    });
    await test('two whales see each other, with their look, and no number anywhere', async () => {
        const a = await line(await pass('a', { whale: 4321 })), b = await line(await pass('b', { whale: 5678 }));
        const look = (await until(() => a.all('look')[0], 'the look')), id = a.all('in')[0][0]; assert.strictEqual(look[0], id); assert.deepStrictEqual(Buffer.from(look[1], 'base64'), PNG); assert.deepStrictEqual(look[2], { Hat: 'Halo' });
        await until(() => b.all('look')[0], 'the other look'); assert.ok(!/4321|5678|QmPicture|whale/i.test(JSON.stringify([a.got, b.got]).replaceAll(PNG.toString('base64'), '')));
        await sleep(300); b.say([S.x * 10 + 150, S.y * 10, 0, 1]); const at = await until(() => a.all('at')[0], 'a step'); assert.deepStrictEqual(at, [id, S.x * 10 + 150, S.y * 10, 0, 1]);
        const n = asked.length; b.close(); await until(() => a.all('out').includes(id), 'the goodbye'); const b2 = await line(await pass('b', { whale: 5678 })); await until(() => a.all('look')[1], 'the look again'); assert.strictEqual(asked.length, n, 'and it was kept');
        a.close(); b2.close();
    });
    await test('a picture that is none, is too big, or an address that leads somewhere else: no look, and the whale is there', async () => {
        const a = await line(await pass('a')); for (const whale of [13, 14, 666]) { const b = await line(await pass('b' + whale, { whale })); await until(() => a.all('in').some((m) => m[1] === 'Nb' + whale), 'whale ' + whale); await sleep(250); b.close(); }
        assert.strictEqual(a.all('look').length, 0); assert.ok(!asked.some((u) => /evil/.test(u))); a.close();
    });
    await test('a new pass over the same line: another name; and a made-up one ends it', async () => {
        const a = await line(await pass('a')), b = await line(await pass('b')); await until(() => a.all('in')[0], 'b');
        b.say({ pass: await pass('b', { name: 'Tide' }) }); assert.strictEqual((await until(() => a.all('name')[0], 'the name'))[1], 'Tide');
        b.say({ pass: await pass('b', {}, 'y'.repeat(40)) }); assert.strictEqual(await why(b), 4002);
        const c = await line(await pass('c')); c.say({ pass: await pass('a') }); assert.strictEqual(await why(c), 4002); a.close();
    });
    await test('nonsense, far too much, and data that is no text end the line', async () => {
        for (const m of ['hello', new ArrayBuffer(12), 'x'.repeat(200000), { pass: 'x'.repeat(3000) }]) { const p = await line(await pass('n' + Math.random())); p.say(m); assert.strictEqual(await why(p), 4002); }
        const f = await line(await pass('f')); for (let i = 0; i < 80; i++) f.say([S.x * 10, S.y * 10, 0, 0]); assert.strictEqual(await why(f), 4009);
        const g = await line(await pass('g')), text = await pass('g'); for (let i = 0; i < 80; i++) g.say({ pass: text }); assert.strictEqual(await why(g), 4009, 'also with passes');
    });
    await test('the chat: off until our login server turns it on, then messages, reports and mutes, and off again while whales go on walking', async () => {
        const order = (what, more) => turn(undefined, { ...what, ...more }), a = await line(await pass('a', { talk: false })), b = await line(await pass('b', { talk: false })); await until(() => a.all('in')[0], 'b'); a.say({ say: 'too early' }); await until(() => a.all('no').length || a.got.some((m) => m.no), 'the no');
        assert.strictEqual(await turn(undefined, { chat: 'everybody' }, SECRET + 'x'), 403); assert.strictEqual(await order({ chat: 'loud' }), 403); assert.strictEqual(await order({ chat: 'everybody' }), 200); await until(() => a.got.some((m) => m.chat === 'write'), 'the chat');
        a.say({ say: 'gm from the test' }); const m = await until(() => b.all('said')[0], 'the message'); assert.strictEqual(m[4], 'gm from the test'); b.say({ ping: 1 }); await until(() => b.got.some((x) => x.pong === 1), 'the room is there'); b.say({ missed: 1 }); await until(() => b.got.some((x) => 'missed' in x), 'what was missed'); await sleep(3100); a.say({ say: 'you darn' }); await until(() => a.got.some((x) => x.no === 'rude'), 'the word list');
        b.say({ report: m[0] }); const r = await until(() => b.all('report')[0], 'the report'), what = await unseal(SECRET, 'report', r[1], 4000); assert.deepStrictEqual([r[0], what.text, what.who, what.name, what.by], [m[0], 'gm from the test', 'a', 'Na', 'b']); assert.strictEqual(await unseal(SECRET, 'walk', r[1], 4000), null);
        assert.strictEqual(await order({ who: 'a', quiet: Date.now() + MIN }), 200); await until(() => a.got.some((x) => x.chat === 'muted'), 'muted'); assert.strictEqual(await order({ who: 'a', quiet: 'long' }), 403); assert.strictEqual(await order({ who: 'a', quiet: 0 }), 200); await until(() => a.got.at(-1).chat === 'write', 'not any more');
        assert.strictEqual(await order({ chat: 'off' }), 200); await until(() => b.got.some((x) => x.chat === 'off'), 'off'); assert.deepStrictEqual([a.code, b.code], [null, null]); const n = a.all('at').length; b.say([S.x * 10 + 50, S.y * 10, 0, 1]); await until(() => a.all('at').length > n, 'a step'); a.close(); b.close();
    });
    await test('the snowballs: off until our login server turns them on; then a pick-up, a throw that the other one sees, and off again while whales go on walking', async () => {
        const order = (what) => turn(undefined, what), snow = (p) => p.got.map((m) => m.snow).filter(Boolean).at(-1); let W = { x: 480, y: 640 }; while (!(Town.snowy(W.x, W.y) && Town.free(W.x, W.y))) W.x += 4;
        const stand = async (who) => { const p = await line(await pass(who, { snow: false }), { at: null }); p.say([W.x * 10, W.y * 10, 0, 0]); return p; }, a = await stand('sa'), b = await stand('sb'); await until(() => b.all('in')[0], 'a'); a.say({ scoop: 1 }); await until(() => snow(a), 'the no'); assert.strictEqual(snow(a)[0], 0);
        assert.strictEqual(await turn(undefined, { snow: 'everybody' }, SECRET + 'x'), 403); assert.strictEqual(await order({ snow: 'much' }), 403); assert.deepStrictEqual([await order({ still: 'testers' }), await order({ still: 'everybody' })], [410, 410]); assert.strictEqual(await order({ snow: 'everybody' }), 200); assert.deepStrictEqual([await order({ still: 'everybody' }), await order({ still: 'testers' }), await order({ still: 'much' }), await turn(undefined, { still: 'everybody' }, SECRET + 'x')], [200, 200, 403, 403]); await until(() => snow(a)[0] === 1, 'the switch'); assert.strictEqual(a.all('pace').length, 4);
        if (new Date().getUTCMonth() % 11 === 0) { a.say({ scoop: 1 }); await until(() => snow(a)[1] === 5, '5 balls'); a.say({ throw: [W.x * 10 + 900, W.y * 10] }); await until(() => b.all('throw')[0], 'the ball'); assert.strictEqual((await until(() => snow(a)[1] === 4 && snow(a), 'one less'))[1], 4); }
        assert.strictEqual(await order({ snow: 'off' }), 200); await until(() => snow(b)[0] === 0, 'off'); assert.deepStrictEqual([a.code, b.code], [null, null]); a.close(); b.close();
    });
    await test('a pass that runs out ends the line', async () => {
        const a = await line(await pass('a', { until: Date.now() + 1500 })); assert.strictEqual(await until(() => a.code, 'the end', 14000), 4004);
    });
    await test('twenty fit in, and the next one is told that it is full', async () => {
        const list = []; for (let i = 0; i < 20; i++) list.push(await line(await pass('w' + i))); await until(() => list[0].all('in').length === 19, 'the other nineteen');
        assert.strictEqual(await why(await line(await pass('x'))), 4003); assert.strictEqual(await turn('off'), 200); for (const p of list) assert.strictEqual(await why(p), 4010);
        assert.strictEqual((await line(await pass('w1'))).code, 'refused');
    });
    await test('a restart: all switches stay as they were, an old order for the chat counts for nothing, the chat needs both lists of words, and the snowballs their limits', async () => {
        const writes = async (who) => { const p = await line(await pass(who, { tester: true })); await sleep(300); p.say({ say: 'hello' }); await until(() => p.all('said')[0] || p.got.some((m) => m.no) || p.code, 'an answer'); const r = p.all('said')[0] ? 'heard' : p.got.find((m) => m.no)?.no || p.code; p.close(); return r; };
        const again = async (more) => { end(); await until(async () => (await reply('/')) === null, 'the end of it', 10000); await sleep(1000); begin(more); await until(async () => (await reply('/')) !== null, 'the server', 60000); };
        const send = async (body) => (await reply('/switch', { method: 'POST', body })).status; made.at = Math.max(Date.now(), made.at + 1);
        assert.strictEqual(await turn('testers'), 200); made.at++; const on = await seal(SECRET, 'switch', { chat: 'testers', at: made.at }); assert.strictEqual(await send(on), 200); assert.strictEqual(await writes('r1'), 'heard');
        assert.strictEqual(await turn(undefined, { chat: 'off' }), 200); assert.strictEqual(await send(on), 403, 'the old order once more'); assert.strictEqual(await writes('r2'), 'off');
        assert.strictEqual(await turn(undefined, { chat: 'testers' }), 200); assert.strictEqual(await turn(undefined, { snow: 'testers' }), 200); await again(); assert.strictEqual(await writes('r3'), 'heard', 'after the restart'); { const p = await line(await pass('r5', { tester: true })); await until(() => p.got.some((m) => m.snow && m.snow[0] === 1), 'the snowballs after the restart'); p.close(); }
        await again([]); assert.strictEqual(await turn(undefined, { chat: 'testers' }), 409, 'one list is missing'); assert.strictEqual(await writes('r4'), 'off'); assert.strictEqual(await turn(undefined, { snow: 'testers' }), 409, 'no limits'); assert.strictEqual(await turn(undefined, { snow: 'off' }), 200, 'off always works');
    });
    await test('its log names no player, no pass, no whale and nothing that was said', async () => { assert.ok(!/gm from|Nw1|1234|4321|only for tests/.test(log.replace(/env\.SECRET[^\n]*/g, '').replace(/SECRET[^\n]*/g, '')), log.slice(0, 1500)); });
} catch (e) { failed++; console.log('FAIL  ' + (e.stack || e) + '\n' + log.slice(-2500)); } finally { stop(); }
console.log('\n' + passed + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
