/* ============================================================
   Whale Road — tests for the page: your name, your whale, the list.

       node tools/test-road-page.js
       node tools/test-road-page.js wallet     only the tests with that word in their name
       node tools/test-road-page.js 2/3        the second of three parts, to run them next to each other
       PICTURES=folder node tools/test-road-page.js     also keeps pictures of what it sees

   The real page in a browser without a window (world-browser.js)
   against the real server with a database in memory (dev-backend.ts).
   The whales in a wallet are made up. Nothing goes to the internet.
   ============================================================ */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const B = require('./world-browser.js');
const Phone = require('./world-phone.js');

const ROOT = path.join(__dirname, '..'), only = process.argv[2] || '', sleep = B.sleep;
const A = '0x' + '12ab'.repeat(10), EMPTY = '0x' + '99cd'.repeat(10), OLD = 'aa'.repeat(32), HELD = [5969, 6494];

/* the two whales: what each looks like, and its picture under a name of its own, like the real ones */
const about = function (id) { return fs.readFileSync(path.join(B.FULL, id + '.json'), 'utf8'); };
B.site.outside = function (url) {
    if (!url.includes('/ipfs/')) return null;
    const last = url.split('/').pop();
    if (HELD.includes(Number(last))) return { code: 200, type: 'application/json', body: about(last) };
    const whose = HELD.find(function (id) { return about(id).includes('/ipfs/' + last); });
    return whose ? { code: 200, type: 'image/png', body: fs.readFileSync(path.join(B.FULL, whose + '.png')) } : { code: 404, type: 'text/plain', body: '' };
};

let passed = 0, failed = 0, nr = 0;
const share = /^(\d+)\/(\d+)$/.exec(only);
async function test(name, run) {
    if (share ? nr++ % Number(share[2]) !== Number(share[1]) - 1 : !name.includes(only)) return;
    const from = Date.now();
    try { await run(); passed++; console.log('ok    ' + name + '   (' + ((Date.now() - from) / 1000).toFixed(1) + ' s)'); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e && e.message || e).split('\n').slice(0, 8).join('\n        ')); }
}

/* players from before: one by wallet with coins and the best score, and some by name */
const SQL = [['Old_Bluefin', "'" + A + "'", 'null', 240, 311], ['Blubber', 'null', "'b'", 60, 204], ['Captain_Fin', 'null', "'c'", 25, 96]].map(function (p, i) {
    return "with p as (insert into wr_players (username, wallet, guest_key_hash, coins) values ('" + p[0] + "', " + p[1] + ', ' + p[2] + ', ' + p[3] + ') returning id), r as (insert into wr_runs (player_id, seed, sim_version, finished_at, score) select id, 1, 1, now(), ' + p[4] +
        " from p returning id, player_id) insert into wr_leaderboard (player_id, username, score, run_id) select player_id, '" + p[0] + "', " + p[4] + ', id from r';
}).concat("insert into wr_sessions select encode(sha256('" + OLD + "'), 'hex'), id, now() + interval '9 days' from wr_players where username = 'Old_Bluefin'").join(';\n');

/* in the page before anything else: sends what goes to our server to the one of this test and writes it down, and answers
   for the blockchain: one wallet with two whales */
function spy(port) {
    return '(' + function (port, A, HELD) {
        const real = window.fetch, word = function (n) { return BigInt(n).toString(16).padStart(64, '0'); };
        window.sent = [];
        const chain = function (data) {
            const who = '0x' + data.slice(34, 74);
            if (data.startsWith('0x70a08231')) return '0x' + word(who === A ? HELD.length : 0);
            if (data.startsWith('0x2f745c59')) return '0x' + word(HELD[parseInt(data.slice(74), 16)]);
            return '0x' + word(HELD.includes(parseInt(data.slice(10), 16)) ? A : 0);
        };
        window.fetch = function (url, o) {
            if (String(url).startsWith('http://localhost:8787')) { window.sent.push(o.body); return real.call(window, 'http://127.0.0.1:' + port, o); }
            const q = o && o.body && /eth_call/.test(o.body) ? JSON.parse(o.body) : null;
            if (!q) return real.apply(window, arguments);
            const one = function (x) { return { jsonrpc: '2.0', id: x.id, result: chain(x.params[0].data) }; };
            return Promise.resolve(new Response(JSON.stringify(Array.isArray(q) ? q.map(one) : one(q)), { status: 200 }));
        };
    } + ')(' + port + ', ' + JSON.stringify(A) + ', ' + JSON.stringify(HELD) + ');';
}

async function main() {
    const deno = Phone.deno(), what = ['run', '-A', 'tools/dev-backend.ts'], how = { cwd: ROOT, env: Object.assign({}, process.env, { PORT: '0', SQL: SQL }) };
    const server = deno ? spawn(deno, what, how) : spawn('npx --yes deno@2 ' + what.join(' '), Object.assign({ shell: true }, how));
    let said = '';
    const port = await new Promise(function (ok, no) {
        const read = function (d) { said += d; const m = /backend on http:\/\/localhost:(\d+)/.exec(said); if (m) ok(Number(m[1])); };
        server.stdout.on('data', read); server.stderr.on('data', read);
        server.on('exit', function () { no(new Error('the server stopped: ' + said.slice(-600))); });
    });
    await B.serve();
    const PAGE = B.site.base + 'game.html?backend=local';

    /* a browser with these things saved in it, on the page */
    async function visitor(saved, o) {
        const b = await B.open(Object.assign({ w: 1280, h: 900, dpr: 1, own: 'http://' }, o));
        await b.send('Page.addScriptToEvaluateOnNewDocument', { source: spy(port) });
        b.wait = async function (js, why) { for (const end = Date.now() + 15000; Date.now() < end; await sleep(50)) if (await b.eval(js).catch(function () { return false; })) return; throw new Error('not after 15 seconds: ' + (why || js) + '. ' + JSON.stringify(await b.says())); };
        b.text = function (id) { return b.eval('(function (e) { return e.hidden ? null : e.textContent.replace(/\\s+/g, " ").trim(); })(document.getElementById(' + JSON.stringify(id) + '))'); };
        b.says = async function () { const out = {}; for (const id of ['walletStatus', 'whaleName', 'whaleStatus', 'nameStatus', 'walletNote', 'overlayKicker', 'overlayTitle', 'overlayText']) out[id] = await b.text(id); return out; };
        b.write = async function (id, text) { await b.eval('(function (f) { f.focus(); f.select(); })(document.getElementById(' + JSON.stringify(id) + '))'); await b.type(text); };
        b.push = function (id) { return b.eval('document.getElementById(' + JSON.stringify(id) + ').click(); 0'); };
        b.list = async function () { return JSON.parse(await b.eval('JSON.stringify(Array.from(document.querySelectorAll("#leaders .Leader")).map(function (li) { return Array.from(li.children).map(function (s) { return s.textContent; }); }))')); };
        b.sent = async function () { return JSON.parse(await b.eval('JSON.stringify(window.sent)')); };
        b.picture = async function (name, selector) {
            if (!process.env.PICTURES) return;
            fs.mkdirSync(process.env.PICTURES, { recursive: true });
            const clip = JSON.parse(await b.eval('(function (r) { document.documentElement.classList.add("booted"); return JSON.stringify({ x: Math.max(0, r.left + scrollX - 14), y: r.top + scrollY - 14, width: Math.min(innerWidth, r.width + 32), height: r.height + 32, scale: 1 }); })(document.querySelector(' + JSON.stringify(selector) + ').getBoundingClientRect())'));
            await sleep(300);
            fs.writeFileSync(path.join(process.env.PICTURES, name + '.png'), Buffer.from((await b.send('Page.captureScreenshot', { format: 'png', clip: clip, captureBeyondViewport: true })).data, 'base64'));
        };
        b.open = async function () { await b.send('Page.navigate', { url: PAGE }); await sleep(150); await b.wait('document.readyState === "complete" && document.querySelectorAll("#leaders .Leader").length > 0', 'the page with its list'); };
        await b.open();
        if (saved) { await b.eval('Object.entries(' + JSON.stringify(saved) + ').forEach(function (e) { localStorage.setItem(e[0], e[0] === "ssow-theme" ? e[1] : JSON.stringify(e[1])); }); 0'); await b.open(); }
        return b;
    }
    /* hops a little and waits for the seagull */
    async function play(b) {
        await b.push('overlayButton');
        await b.wait('document.getElementById("overlay").hidden', 'the run begins');
        for (let i = 0; i < 3; i++) { await b.press('ArrowUp', 40); await sleep(260); }
        await b.wait('!document.getElementById("overlay").hidden && document.getElementById("overlayButton").textContent === "Play again" && !document.getElementById("overlayButton").hidden', 'the run is over');
        return b.says();
    }

    await test('a new player: a name, a run and a place in the list', async function () {
        const b = await visitor();
        try {
            assert.deepStrictEqual(await b.says(), Object.assign(await b.says(), { whaleName: 'Guest whale', nameStatus: 'pick a name to get on the board', walletNote: null, walletStatus: '' }));
            await b.write('playerName', 'Fresh_Fin'); await b.push('claimName');
            await b.wait('document.getElementById("nameStatus").textContent === "playing as Fresh_Fin"');
            assert.strictEqual(await b.text('bankedCoins'), '25');
            const end = await play(b);
            assert.match(end.overlayText, /^New best! #\d+ on the board\./);
            const score = Number(end.overlayTitle);
            await b.wait('!!document.querySelector(".Leader.is-me")', 'your own row');
            const mine = (await b.list()).find(function (r) { return r[1] === 'Fresh_Fin'; });
            assert.deepStrictEqual(mine.slice(1), ['Fresh_Fin', String(score)]);
            await b.open(); await b.wait('document.getElementById("nameStatus").textContent === "playing as Fresh_Fin"', 'still you after a reload');
            await b.write('playerName', 'Fresh_Fin_2'); await b.push('claimName');
            await b.wait('document.getElementById("nameStatus").textContent === "playing as Fresh_Fin_2"', 'another name');
            assert.deepStrictEqual(b.errors, []);
        } finally { await b.close(); }
    });

    await test('the list: a place, a name and a score, nothing else', async function () {
        const b = await visitor();
        try {
            const list = await b.list();
            assert.ok(list.length >= 3);
            list.forEach(function (r, i) { assert.strictEqual(r.length, 3); assert.strictEqual(r[0], '#' + (i + 1)); assert.match(r[2], /^\d+$/); });
            assert.deepStrictEqual(list[0], ['#1', 'Old_Bluefin', '311'], 'a player by wallet keeps the place');
            assert.doesNotMatch(await b.eval('document.getElementById("leaderboard").innerText'), /0x|Pixel|whale #/i);
            await b.picture('list', '#leaderboard');
        } finally { await b.close(); }
    });

    await test('an old sign-in by wallet: the name is safe, and you play on under another one', async function () {
        const b = await visitor({ 'ssow-road-sessions': { [A]: { token: OLD, username: 'Old_Bluefin' } }, 'ssow-road-wallet': A, 'ssow-road-whale': 6494, 'ssow-theme': 'light' });
        try {
            await b.wait('document.getElementById("whaleName").textContent === "Pixel Whale #6494"', 'the picture of last time');
            assert.deepStrictEqual(await b.says(), Object.assign(await b.says(), { nameStatus: 'pick a name to get on the board',
                walletNote: '“Old_Bluefin” is safe, with its $CIGAR and scores. Signing in with a wallet is paused, so play under another name for now.' }));
            assert.strictEqual(await b.text('bankedCoins'), '—', 'not signed in');
            await b.picture('old-sign-in', '.Picker');
            await b.write('playerName', 'Old_Bluefin'); await b.push('claimName');
            await b.wait('/^that name is taken\\. If it is yours from your wallet, it is safe/.test(document.getElementById("nameStatus").textContent)', 'nobody can take it');
            await b.write('playerName', 'Bluefin_Too'); await b.push('claimName');
            await b.wait('document.getElementById("nameStatus").textContent === "playing as Bluefin_Too"');
            assert.strictEqual(await b.text('bankedCoins'), '25');
            const end = await play(b), sent = (await b.sent()).join('\n');
            assert.match(end.overlayText, /^New best!/);
            assert.ok(!sent.includes(OLD), 'the old sign-in is not sent'); assert.ok(!sent.includes(A.slice(2)), 'nor the wallet'); assert.doesNotMatch(sent, /whale|6494|"wallet"/i);
            assert.match(await b.text('walletNote'), /“Old_Bluefin” is safe/);
            assert.deepStrictEqual((await b.list())[0], ['#1', 'Old_Bluefin', '311']);
            assert.deepStrictEqual(b.errors, []);
        } finally { await b.close(); }
    });

    await test('a wallet finds your whale, and our server never hears of it', async function () {
        const b = await visitor();
        try {
            await b.write('playerName', 'Looker'); await b.push('claimName');
            await b.wait('document.getElementById("nameStatus").textContent === "playing as Looker"');
            await b.write('walletAddress', A); await b.push('checkWallet');
            await b.wait('document.getElementById("whaleName").textContent === "Pixel Whale #5969"', 'the first one');
            assert.strictEqual(await b.text('walletStatus'), '2 OG whales');
            assert.strictEqual(await b.text('nameStatus'), 'playing as Looker', 'you are still you');
            await b.eval('document.querySelector(".Holding[data-id=\\"6494\\"]").click(); 0');
            await b.wait('document.getElementById("whaleName").textContent === "Pixel Whale #6494"', 'the other one');
            await b.picture('whale', '.Picker');
            await play(b);
            const sent = (await b.sent()).join('\n');
            assert.match(sent, /"start"/); assert.doesNotMatch(sent, /0x|whale|5969|6494/i);
            await b.write('walletAddress', EMPTY); await b.push('checkWallet');
            await b.wait('/no OG whales here/.test(document.getElementById("walletStatus").textContent)');
            assert.deepStrictEqual([await b.text('whaleName'), await b.text('nameStatus')], ['Guest whale', 'playing as Looker']);
            assert.deepStrictEqual(b.errors, []);
        } finally { await b.close(); }
    });

    await test('on a phone: everything fits, in the dark too', async function () {
        const b = await visitor({ 'ssow-road-sessions': { [A]: { token: OLD, username: 'Old_Bluefin' } } }, { w: 390, h: 800, dpr: 2, phone: true });
        try {
            for (const t of ['light', 'dark']) {
                await b.eval('localStorage.setItem("ssow-theme", "' + t + '"); 0'); await b.open();
                assert.ok(await b.eval('document.documentElement.scrollWidth <= innerWidth'), 'no scrolling to the side');
                assert.ok(await b.eval('Array.from(document.querySelectorAll(".Leader span, .Picker-note")).every(function (e) { const r = e.getBoundingClientRect(); return !r.width || (r.left >= 0 && r.right <= innerWidth); })'), 'nothing is cut off');
                await b.picture('phone-' + t + '-list', '#leaderboard'); await b.picture('phone-' + t + '-name', '.Picker');
            }
        } finally { await b.close(); }
    });

    server.removeAllListeners('exit'); server.kill(); B.stop();
    console.log('\n' + passed + ' passed, ' + failed + ' failed');
    setTimeout(function () { process.exit(failed ? 1 : 0); }, 300);
}

main().catch(function (e) { console.error(e); process.exit(1); });
