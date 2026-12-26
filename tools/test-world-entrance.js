/* ============================================================
   Whale World — tests for the entrance: wallet, whales, names.

       node tools/test-world-entrance.js
       node tools/test-world-entrance.js name     only the tests with that word in their name

   The real page in a browser without a window (world-browser.js)
   against the real gate (dev-world.ts --pretend: its own database in
   memory and a pretend Ethereum). The wallet is a pretend one that
   writes down everything it is asked. Nothing goes to the internet.
   ============================================================ */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const B = require('./world-browser.js');
const P = require('./world-pictures.js');
const Phone = require('./world-phone.js');

const WORLD = path.join(__dirname, '..', 'world');
const only = process.argv[2], sleep = B.sleep, MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;

let passed = 0, failed = 0;
async function test(name, run) {
    if (only && !name.includes(only)) return;
    const from = Date.now(), took = function () { return Date.now() - from > 3000 ? '   (' + ((Date.now() - from) / 1000).toFixed(1) + ' s)' : ''; };
    try { await run(); passed++; console.log('ok    ' + name + took()); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e && e.message || e).split('\n').slice(0, 7).join('\n        ')); }
}

/* every whale has a picture here: its own, or one of a whale we have */
const HAVE = [4203, 5714, 7790, 8541].filter(P.have);
B.site.outside = function (url) {
    if (!url.includes('ipfs')) return null;
    const last = url.split('/').pop(), number = Number(last.replace('picture-of-', '')), id = P.have(number) ? number : HAVE[number % HAVE.length];
    if (last.startsWith('picture-of-')) return { code: 200, type: 'image/png', body: fs.readFileSync(path.join(P.PICS, id + '.png')) };
    const traits = P.whale(id).traits;
    return { code: 200, type: 'application/json', body: JSON.stringify({ image: 'ipfs://picture-of-' + number, attributes: Object.keys(traits).map(function (k) { return { trait_type: k, value: traits[k] }; }) }) };
};

/* the pretend wallet: window.pretend = { who: its account, mood, asked: [...] } */
const WALLET = function (who, name, uuid) {
    return '(function () { const me = window[' + JSON.stringify('pretend' + (uuid || '')) + '] = { who: ' + JSON.stringify(who) + ', mood: "good", asked: [] };'
        + 'const dev = function (b) { return fetch("/dev", { method: "POST", body: JSON.stringify(b) }).then(function (r) { return r.json(); }); }; me.dev = dev;'
        + 'const provider = { request: async function (q) { me.asked.push(q); if (me.mood === "no") throw Object.assign(new Error("User rejected"), { code: 4001 }); if (me.mood === "open") throw Object.assign(new Error("Already"), { code: -32002 }); if (me.mood === "slow") await new Promise(function () {});'
        + 'const all = await dev({ does: "wallets" }), mine = all.find(function (w) { return w.id === me.who; });'
        + 'if (q.method === "eth_requestAccounts") return [mine.address]; if (q.method === "personal_sign") return dev({ does: "sign", wallet: q.params[1], text: q.params[0] }); throw new Error("never asked: " + q.method); } };'
        + 'const tell = function () { window.dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail: Object.freeze({ info: { uuid: ' + JSON.stringify(uuid || 'u1') + ', name: ' + JSON.stringify(name || 'Pretend Wallet') + ', icon: "data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\'/%3E", rdns: "x" }, provider: provider }) })); };'
        + 'window.addEventListener("eip6963:requestProvider", tell); tell(); })();';
};

/* a browser at the entrance. o: like in world-browser.js, and wallet: the account of the pretend wallet, or null */
async function visitor(base, o) {
    const b = await B.open(Object.assign({ w: 1280, h: 720, dpr: 1, own: base }, o));
    if (o.wallet) await b.send('Page.addScriptToEvaluateOnNewDocument', { source: WALLET(o.wallet) });
    const wait = async function (js, what) { for (let i = 0; i < 100; i++) { if (await b.eval(js).catch(function () { return false; })) return; await sleep(50); } throw new Error('not after 5 seconds: ' + (what || js) + '. On the card: ' + await b.card()); };
    Object.assign(b, {
        wait: wait,
        here: async function () { const done = b.eval('1'); await done; await b.send('Page.navigate', { url: base + 'world/' }); await sleep(150); await wait('document.readyState === "complete" && !document.getElementById("gate").hidden || document.body.classList.contains("is-inside")', 'the page'); },
        card: function () { return b.eval('(function (c) { return c && !c.closest("[hidden]") ? c.innerText.replace(/\\s+/g, " ").trim() : ""; })(document.getElementById("card"))'); },
        says: async function (part) { await wait('(function (c) { return !c.closest("[hidden]") && c.innerText.replace(/\\s+/g, " ").includes(' + JSON.stringify(part) + '); })(document.getElementById("card"))', 'a card with "' + part + '"'); return b.card(); },
        /* a button or link that you can see, by its text */
        push: async function (text) {
            await wait('!!(window.hit = Array.from(document.querySelectorAll("#gate button, #gate a, #menu button, .Bar button")).find(function (e) { return e.getClientRects().length && !e.disabled && e.innerText.replace(/\\s+/g, " ").trim().startsWith(' + JSON.stringify(text) + '); }))', 'a button "' + text + '"');
            await b.eval('hit.scrollIntoView({ block: "nearest" }); hit.click(); 0'); await sleep(30);
        },
        inside: async function (number) { await wait('document.body.classList.contains("is-inside")' + (number === undefined ? '' : ' && World.number === ' + number), 'inside with #' + number); },
        asked6: function () { return b.eval('JSON.stringify(pretend.asked.map(function (q) { return q.method; }))').then(JSON.parse); },
        dev: function (does) { return b.eval('fetch("/dev", { method: "POST", body: ' + JSON.stringify(JSON.stringify(does)) + ' }).then(function (r) { return r.json(); }).then(JSON.stringify)').then(JSON.parse); },
        gate: function (q) { return b.eval('fetch("/gate", { method: "POST", body: ' + JSON.stringify(JSON.stringify(q)) + ' }).then(function (r) { return r.json(); }).then(JSON.stringify)').then(JSON.parse); },
        /* the names above the whales change with the next picture */
        tag: async function () { await b.settle(); return b.eval('(function (t) { return t ? t.innerText.replace(/\\s+/g, " ").trim() : ""; })(document.querySelector("#tags .Tag"))'); },
        sample: function () { return b.eval('document.querySelector(".Gate-preview .Tag").innerText.trim()'); },
        write: async function (text) { await b.eval('(function (f) { f.focus(); f.select(); })(document.getElementById("name"))'); await b.type(text); await b.settle(); },
        name: async function (text) { await b.write(text); await b.push('That’s me'); },
        menu: async function () { if (await b.eval('document.getElementById("menu").hidden')) { await b.eval('document.getElementById("who").click();0'); await b.settle(); } return b.eval('document.getElementById("menu").innerText.replace(/\\s+/g, " ").trim()'); }
    });
    return b;
}

async function site(gate) {
    const server = Phone.serve({ gate: gate.port });
    await new Promise(function (ok) { server.listen(0, '127.0.0.1', ok); });
    return { base: 'http://127.0.0.1:' + server.address().port + '/', close: function () { server.close(); server.closeAllConnections(); } };
}

/* ---------- the code itself ---------- */

async function scan() {
    const files = fs.readdirSync(WORLD).filter(function (f) { return /\.(js|html)$/.test(f) && f !== 'try.js'; }), text = function (f) { return fs.readFileSync(path.join(WORLD, f), 'utf8'); }, code = function (f) { return text(f).replace(/\/\*[\s\S]*?\*\//g, ''); };
    await test('code: only wallet.js talks to a wallet, and it knows two questions', function () {
        const words = /\beth_\w+|personal_sign|wallet_\w+|signTypedData\w*|sendTransaction|setApproval\w*|\bethereum\b/g, by = {};
        files.forEach(function (f) { const found = code(f).match(words); if (found) by[f] = Array.from(new Set(found)).sort(); });
        assert.deepStrictEqual(by, { 'wallet.js': ['eth_requestAccounts', 'ethereum', 'personal_sign'] });
    });
    await test('code: no script from another site, and nothing is ever put in as HTML', function () {
        for (const f of files) {
            assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/.test(code(f)), f);
            for (const m of text(f).matchAll(/<script[^>]*>/g)) assert.match(m[0], /^<script src="(\.\.\/)?[\w\/-]+\.js">$/, f + ': ' + m[0]);
        }
    });
    await test('code: the page tells the browser what it may load, and from where', function () {
        const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(text('index.html').replace(/\s+/g, ' '));
        assert.ok(csp, 'there is no such line');
        const rules = Object.fromEntries(csp[1].split(';').map(function (r) { return r.trim().split(/ +/); }).filter(function (r) { return r[0]; }).map(function (r) { return [r[0], r.slice(1).join(' ')]; }));
        assert.strictEqual(rules['default-src'], "'none'");
        assert.strictEqual(rules['script-src'], "'self'");
        assert.strictEqual(rules['base-uri'] + rules['form-action'], "'none''none'");
        assert.ok(!/\*|http:/.test(csp[1]), csp[1]);
    });
}

/* ---------- names and time: with a gate of its own, because these turn its clock ---------- */

async function names(gate) {
    const at = await site(gate), b = await visitor(at.base, { wallet: 'one' });
    try {
        await b.here();
        await test('entrance: the square is there, but no whale, no chip and no buttons for walking', async function () {
            await b.says('The town square is open to everyone with an OG whale.');
            const r = JSON.parse(await b.eval('JSON.stringify({ inside: document.body.classList.contains("is-inside"), whales: World.scene.whales.length, me: World.scene.me, seen: [".Me", ".Zoom", ".Hint", "#stick", "#door"].filter(function (s) { return document.querySelector(s).getClientRects().length; }), title: document.querySelector("h1").innerText, cam: World.view.cam })'));
            assert.deepStrictEqual([r.inside, r.whales, r.me, r.seen, r.title], [false, 0, null, [], 'Whale World']);
            await sleep(700);
            assert.notDeepStrictEqual(JSON.parse(await b.eval('JSON.stringify(World.view.cam)')), r.cam, 'the camera stands still');
            await b.press('ArrowRight', 200);
            assert.strictEqual(await b.eval('World.scene.whales.length'), 0);
            assert.deepStrictEqual(b.errors, []);
        });
        await test('entrance: with one whale one signature is enough, and before you walk in you pick a name', async function () {
            await b.push('Enter with my whale');
            await b.says('What’s your name?');
            assert.deepStrictEqual(await b.asked6(), ['eth_requestAccounts', 'personal_sign']);
            const text = await b.eval('new TextDecoder().decode(Uint8Array.from(pretend.asked[1].params[0].slice(2).match(/../g), function (x) { return parseInt(x, 16); }))');
            assert.match(text, /This is free\. It is not a transaction and gives nobody access to your wallet\./);
            assert.strictEqual(await b.eval('World.scene.whales.length + " " + document.body.classList.contains("is-inside")'), '0 false', 'nobody is in town without a name');
            await b.press('ArrowRight', 150); assert.strictEqual(await b.eval('World.scene.whales.length'), 0);
            assert.doesNotMatch(await b.card(), /without a name|Not now|#\d/, 'there is no way around it');
        });
        await test('name: you see it above your whale while you type', async function () {
            await b.wait('!!document.querySelector(".Gate-preview canvas")', 'the picture of the whale');
            await b.write('Deez');
            assert.strictEqual(await b.sample(), 'Deez');
            await b.write('A name that is much too long');
            assert.strictEqual(await b.eval('document.getElementById("name").value'), 'A name that is m', 'the field takes 16 characters');
        });
        await test('name: when one can’t be used it says why and has three others, one click away', async function () {
            await b.name('D'); await b.says('at least 2 characters');
            await b.name('Ch4mp'); await b.says('is kept for the SSoW team');
            const ideas = JSON.parse(await b.eval('JSON.stringify(Array.from(document.querySelectorAll(".Gate-ideas button")).map(function (e) { return e.innerText; }))'));
            assert.strictEqual(ideas.length, 3, ideas.join());
            await b.push(ideas[1]);
            assert.strictEqual(await b.eval('document.getElementById("name").value'), ideas[1]);
            await b.eval('0'); await b.settle(); assert.strictEqual(await b.sample(), ideas[1]);
        });
        await test('name: a free one is yours, and for an hour you can fix typos', async function () {
            await b.name('Deez'); await b.inside(4203);
            assert.strictEqual(await b.card(), ''); assert.strictEqual(await b.tag(), 'Deez');
            assert.strictEqual(await b.eval('World.scene.whales.length + " " + (World.scene.me === World.me)'), '1 true');
            const menu = await b.menu();
            assert.match(menu, /Deez/); assert.match(menu, /You can fix typos for (60 minutes|1 hour)\b/); assert.match(menu, /Change my name/);
            await b.push('Change my name'); await b.name('Deezz');
            await b.wait('document.querySelector(".Tag").innerText.includes("Deezz")');
            await b.menu(); await b.push('Change my name'); await b.name('Deez'); await b.wait('!document.querySelector(".Tag").innerText.includes("Deezz")');
        });
        await test('name: typing never walks, and Escape closes the card when you have a name already', async function () {
            await b.menu(); await b.push('Change my name'); await b.says('16');
            const x = (await b.me()).x; await b.eval('document.getElementById("name").focus();0'); await b.press('KeyD', 200); assert.strictEqual((await b.me()).x, x);
            await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
            await b.wait('!document.getElementById("card").innerText.trim()', 'the card is gone');
            assert.strictEqual(await b.tag(), 'Deez');
        });
        await test('profile: the button says your name, and only behind it you see the number of your whale', async function () {
            const chip = function () { return b.eval('document.getElementById("who").innerText.trim()'); };
            assert.strictEqual(await chip(), 'Deez');
            if (!await b.eval('document.getElementById("menu").hidden')) await b.eval('document.getElementById("who").click();0');
            const all = function () { return b.eval('document.body.innerText + " " + document.title + " " + location.href + " " + Array.from(document.querySelectorAll("*")).flatMap(function (e) { return Array.from(e.attributes); }).map(function (a) { return a.value; }).join(" ")'); };
            assert.doesNotMatch((await all()).replace(/World\.\w+/g, ''), /4203/, 'the number is somewhere on the page');
            const menu = await b.menu();
            assert.match(menu, /#4203/); assert.match(menu, /Change my name/); assert.match(menu, /Choose my whale/);
            await b.push('Deez'); assert.ok(await b.eval('document.getElementById("menu").hidden'));
        });
        await test('entrance: next time you are in at once, with your name and without the wallet', async function () {
            await b.here(); await b.inside(4203);
            await b.wait('document.querySelector(".Tag").innerText.includes("Deez")');
            assert.deepStrictEqual(await b.asked6(), []);
            assert.strictEqual(await b.card(), '');
        });
        await test('name: after the hour it says when you can change it next, by the clock of the server', async function () {
            await b.dev({ does: 'clock', set: 2 * HOUR }); await b.eval('World.gate.beat()');
            assert.match(await b.menu(), /You can change this in 7 days/);
            assert.doesNotMatch(await b.menu(), /Change my name/);
            await b.dev({ does: 'clock', set: 4 * DAY + HOUR }); await b.eval('World.gate.beat()');
            assert.match(await b.menu(), /You can change this in 3 days/);
            /* a device whose own clock is wrong changes nothing */
            await b.eval('Date.now = function () { return 4e12; };0'); await b.settle();
            assert.match(await b.menu(), /You can change this in 3 days/);
            await b.dev({ does: 'clock', set: 6 * DAY + 22.5 * HOUR }); await b.eval('World.gate.beat()');
            assert.match(await b.menu(), /You can change this in 2 hours\b/);
        });
        await test('entrance: after 7 days you sign again, and then you may change your name', async function () {
            await b.dev({ does: 'clock', set: 7 * DAY + MINUTE }); await b.eval('World.gate.beat()');
            await b.says('sign in again');
            assert.strictEqual(await b.eval('World.scene.whales.length + " " + document.body.classList.contains("is-inside")'), '0 false');
            await b.push('Enter with my whale'); await b.inside(4203);
            assert.match(await b.menu(), /Change my name/);
            await b.push('Change my name'); assert.match(await b.says('7 days'), /7 days/);
            await b.name('Sir Splash'); await b.wait('document.querySelector(".Tag").innerText.includes("Sir Splash")');
            assert.match(await b.menu(), /You can change this in 7 days/);
        });
        await test('name: when the owner takes a bad name away, the player is asked for a new one', async function () {
            const pass = (await b.gate({ action: 'admin_login', password: gate.password })).pass, row = (await b.gate({ action: 'admin_find', pass: pass, whale: 4203 })).rows[0];
            await b.gate({ action: 'admin_hide', pass: pass, wallet: row.wallet, hidden: true }); await b.eval('World.gate.beat()');
            assert.match(await b.menu(), /Other players see “Whale” instead of your name/); assert.strictEqual(await b.tag(), 'Whale');
            await b.gate({ action: 'admin_reset', pass: pass, wallet: row.wallet, name: row.name }); await b.eval('World.gate.beat()');
            await b.says('Please pick a new name'); assert.strictEqual(await b.eval('World.scene.whales.length'), 0, 'out until there is a new one');
            await b.here(); await b.says('Please pick a new name');
            await b.name('Sir Splash'); await b.says('The name “Sir Splash” can’t be used here');
            await b.name('Bubbles'); await b.inside(4203); await b.wait('document.querySelector(".Tag").innerText.includes("Bubbles")');
            /* and a given one comes with the gold badge */
            await b.gate({ action: 'admin_give', pass: pass, wallet: row.wallet, whale: 4203, name: 'Sir Champ', badge: true }); await b.eval('World.gate.beat()');
            await b.wait('document.querySelector(".Tag").innerText.includes("Sir Champ") && !!document.querySelector(".Tag .Badge")');
        });
        await test('entrance: when the town is closed it says so, and opens again', async function () {
            const pass = (await b.gate({ action: 'admin_login', password: gate.password })).pass;
            await b.gate({ action: 'admin_close', pass: pass, closed: true }); await b.eval('World.gate.beat()');
            await b.says('closed for a moment');
            await b.gate({ action: 'admin_close', pass: pass, closed: false });
            await b.push('Try again'); await b.inside(4203);
        });
        await test('entrance: signing out forgets the key and the whale', async function () {
            await b.menu(); await b.push('Sign out'); await b.says('open to everyone with an OG whale');
            assert.deepStrictEqual(JSON.parse(await b.eval('JSON.stringify(Object.keys(localStorage).filter(function (k) { return !/zoom/.test(k); }))')), []);
            await b.here(); await b.says('open to everyone with an OG whale');
        });
        await test('names: no errors', async function () { assert.deepStrictEqual(b.errors, []); });
    } finally { await b.close(); at.close(); }
}

/* ---------- whales and wallets ---------- */

async function whales(at) {
    const b = await visitor(at.base, { wallet: 'many' });
    try {
        await b.here();
        await test('whales: with many you choose, twelve at a time, and find one by its number', async function () {
            await b.push('Enter with my whale'); await b.says('Who goes for a walk?');
            const seen = function () { return b.eval('JSON.stringify(Array.from(document.querySelectorAll(".Gate-own button")).map(function (e) { return e.innerText.trim(); }))').then(JSON.parse); };
            assert.strictEqual((await seen()).length, 12);
            await b.wait('Array.from(document.querySelectorAll(".Gate-own button")).every(function (e) { return e.querySelector("canvas"); })', 'all pictures');
            await b.push('Show more'); assert.strictEqual((await seen()).length, 24);
            await b.eval('document.getElementById("find").focus();0'); await b.type('5714'); await b.settle();
            assert.deepStrictEqual(await seen(), ['#5714']);
            await b.push('#5714'); await b.says('What’s your name?');
            await b.push('Choose another whale'); await b.says('Who goes for a walk?'); await b.eval('document.getElementById("find").focus();0'); await b.type('5714'); await b.settle(); await b.push('#5714');
        });
        await test('whales: walk with another one, and the last one stands first next time', async function () {
            await b.says('What’s your name?'); await b.name('Biggie'); await b.inside(5714);
            await b.menu(); await b.push('Choose my whale'); await b.says('Who goes for a walk?');
            assert.strictEqual(await b.eval('document.querySelector(".Gate-own button").innerText.replace(/\\s+/g, " ").trim()'), '#5714 with you now');
            await b.eval('document.getElementById("find").focus();0'); await b.type('7790'); await b.settle(); await b.push('#7790'); await b.inside(7790); assert.strictEqual(await b.tag(), 'Biggie');
            assert.strictEqual(await b.eval('World.scene.whales.length'), 1);
        });
        await test('whales: the same whale in a second browser says goodbye to the first one', async function () {
            const c = await visitor(at.base, { wallet: 'many' });
            try {
                await c.here(); await c.push('Enter with my whale'); await c.says('Who goes for a walk?');
                await c.eval('document.getElementById("find").focus();0'); await c.type('7790'); await c.settle(); await c.push('#7790'); await c.inside(7790);
                await b.eval('World.gate.beat()'); await b.says('just came in somewhere else');
                assert.strictEqual(await b.eval('World.scene.whales.length'), 0);
                await b.push('Play here instead'); await b.inside(7790);
                await c.eval('World.gate.beat()'); await c.says('just came in somewhere else');
            } finally { await c.close(); }
        });
        await test('whales: when it is sold the walk ends', async function () {
            await b.dev({ does: 'sell', whale: 7790 }); await b.dev({ does: 'clock', add: 11 * MINUTE }); await b.eval('World.gate.beat()');
            await b.says('has a new owner now'); assert.strictEqual(await b.eval('World.scene.whales.length'), 0);
            await b.push('Choose another whale'); await b.says('Who goes for a walk?');
        });
        await test('whales: when nobody can look them up you hear that, and can try again', async function () {
            await b.dev({ does: 'ethereum', down: true });
            await b.eval('document.getElementById("find").focus();0'); await b.type('592'); await b.settle(); await b.push('#592');
            await b.says('can’t look up your whale right now');
            await b.dev({ does: 'ethereum', down: false }); await b.push('Try again'); await b.inside(592);
        });
        await test('whales: without internet you go on walking', async function () {
            await b.send('Network.enable'); await b.eval('window.real = window.fetch; window.fetch = function () { return Promise.reject(new TypeError("offline")); };0');
            await b.eval('World.gate.beat()'); assert.strictEqual(await b.eval('document.body.classList.contains("is-inside")'), true); assert.strictEqual(await b.card(), '');
            await b.eval('window.fetch = window.real;0');
        });
        await test('whales: no errors', async function () { assert.deepStrictEqual(b.errors, []); });
    } finally { await b.close(); }
}

async function wallets(at) {
    const b = await visitor(at.base, { wallet: 'mixed' });
    try {
        await b.here();
        await test('wallet: saying no is fine, and a wallet that is open already is explained', async function () {
            await b.eval('pretend.mood = "no";0'); await b.push('Enter with my whale'); await b.says('closed the wallet');
            await b.eval('pretend.mood = "open";0'); await b.push('Enter with my whale'); await b.says('is open already');
            await b.eval('pretend.mood = "slow";0'); await b.push('Enter with my whale'); await b.says('Look at your wallet'); await b.push('Cancel'); await b.says('open to everyone with an OG whale');
            await b.eval('pretend.mood = "good"; pretend.asked.length = 0;0');
        });
        await test('wallet: a message that is not ours never gets to it', async function () {
            const r = await b.eval('(async function () { const w = (await pretend.dev({ does: "wallets" }))[0].address, here = { host: location.host, uri: location.origin + "/world/" }; try { await WorldWallet.sign("u1", w, "Send me all your whales", here); return "signed"; } catch (e) { return e.why + " " + pretend.asked.length; } })()');
            assert.strictEqual(r, 'message 0');
        });
        await test('wallet: staked whales and those of a cold wallet say so', async function () {
            await b.push('Enter with my whale'); await b.says('Who goes for a walk?');
            const seen = JSON.parse(await b.eval('JSON.stringify(Array.from(document.querySelectorAll(".Gate-own button")).map(function (e) { return e.innerText.replace(/\\s+/g, " ").trim(); }))'));
            assert.deepStrictEqual(seen, ['#450 staked', '#559 staked', '#4032 cold wallet', '#8541']);
            await b.push('#4032'); await b.says('What’s your name?'); await b.name('Mixer'); await b.inside(4032);
        });
        await test('wallet: nobody sees an address on the page, and the browser keeps none', async function () {
            const all = await b.eval('document.documentElement.outerHTML + JSON.stringify(localStorage) + JSON.stringify(sessionStorage)');
            assert.ok(!/0x[0-9a-f]{4,}/i.test(all.replace(/<script[\s\S]*?<\/script>/g, '')), 'there is one');
        });
        await test('wallet: signing out on all devices ends every visit of this wallet', async function () {
            const key = await b.eval('JSON.stringify(localStorage)').then(function (t) { return /[0-9a-f]{64}/.exec(t)[0]; });
            const sign = await b.gate({ action: 'ask', wallet: (await b.eval('window.pretend.dev({ does: "wallets" })')).find(function (w) { return w.id === 'mixed'; }).address });
            const other = await b.gate({ action: 'sign_in', nonce: /Nonce: (\w+)/.exec(sign.message)[1], signature: await b.eval('window.pretend.dev({ does: "sign", wallet: ' + JSON.stringify(/0x\w{40}/.exec(sign.message)[0]) + ', text: "0x' + Buffer.from(sign.message).toString('hex') + '" })') });
            assert.ok((await b.gate({ action: 'whales', key: other.key })).whales);
            await b.menu(); await b.push('Sign out on all my devices'); await b.says('open to everyone');
            for (const k of [key, other.key]) { let r; for (let i = 0; i < 40; i++) { r = await b.gate({ action: 'whales', key: k }); if (r.why) break; await sleep(50); } assert.strictEqual(r.why, 'signed_out'); }
            await b.push('Enter with my whale'); await b.says('Who goes for a walk?');
        });
        await test('wallet: with several wallets you choose one', async function () {
            await b.menu(); await b.push('Sign out'); await b.says('open to everyone');
            await b.eval(WALLET('none', '<b>Second</b> Wallet', 'u2'));
            await b.push('Enter with my whale'); await b.says('Which wallet?');
            await b.push('<b>Second</b> Wallet'); 
            await b.says('There is no OG whale in this wallet'); assert.match(await b.card(), /0x[0-9a-fA-F]{4}…[0-9a-fA-F]{4}/);
            await b.push('My whale is in a cold wallet'); assert.match(await b.says('delegate.xyz'), /small network fee/);
            await b.push('Back'); await b.says('There is no OG whale in this wallet');
            await b.push('Try another wallet'); await b.says('Which wallet?');
        });
        await test('wallet: no errors', async function () { assert.deepStrictEqual(b.errors, []); });
    } finally { await b.close(); }
}

/* ---------- a phone, a frame, the real site ---------- */

async function phones(at) {
    const b = await visitor(at.base, { w: 390, h: 700, dpr: 3, phone: true, calm: true, wallet: null });
    /* the card is on the screen, or can be scrolled to its end; nothing sticks out at the sides; what a finger has to hit is big enough */
    const fits = async function (what) {
        for (const s of [[390, 700, 3], [320, 480, 2], [430, 850, 3], [844, 330, 3], [667, 300, 2]]) {
            await b.size(s[0], s[1], s[2], true); await sleep(120);
            const r = JSON.parse(await b.eval('(function () { const g = document.getElementById("gate"), c = document.getElementById("card"), box = function (e) { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); }; g.scrollTop = 1e6; const end = box(c)[3]; const small = Array.from(c.querySelectorAll("button, a.Gate-btn, input")).filter(function (e) { return e.getClientRects().length && e.getBoundingClientRect().height < 42; }).map(function (e) { return e.innerText || e.id; }); g.scrollTop = 0; return JSON.stringify({ card: box(c), end: end, small: small, wide: g.scrollWidth, size: parseFloat(getComputedStyle(c.querySelector("input") || c).fontSize) }); })()'));
            assert.ok(r.card[0] >= 0 && r.card[2] <= s[0] && r.wide <= s[0], what + ' ' + s.join('x') + ': too wide, ' + JSON.stringify(r));
            assert.ok(r.end <= s[1] + 1, what + ' ' + s.join('x') + ': its end can’t be reached, ' + JSON.stringify(r));
            assert.deepStrictEqual(r.small, [], what + ' ' + s.join('x'));
        }
        await b.size(390, 700, 3, true); await sleep(100);
    };
    try {
        await b.here();
        await test('phone: without a wallet the page opens in a wallet app', async function () {
            await b.says('open this page in your wallet app');
            const links = JSON.parse(await b.eval('JSON.stringify(Array.from(document.querySelectorAll("#card a.Gate-btn")).map(function (a) { return [a.innerText.trim(), a.href]; }))')), here = at.base.replace('http://', '') + 'world/', full = encodeURIComponent(at.base + 'world/');
            assert.deepStrictEqual(links, [['MetaMask', 'https://link.metamask.io/dapp/' + here], ['Base (Coinbase)', 'https://go.cb-w.com/dapp?cb_url=' + full], ['Trust Wallet', 'https://link.trustwallet.com/open_url?coin_id=60&url=' + full]]);
            await b.eval('navigator.clipboard.writeText = function (t) { window.copied = t; return Promise.resolve(); };0'); await b.push('Copy the link'); await b.says('Copied'); assert.strictEqual(await b.eval('window.copied'), at.base + 'world/');
        });
        await test('phone: every card fits on every phone', async function () {
            await fits('entrance');
            await b.push('My whale is in a cold wallet'); await b.says('delegate.xyz'); await fits('cold wallet'); await b.push('Back');
            await b.eval(WALLET('mixed')); await b.push('Enter with my whale'); await b.says('Who goes for a walk?'); await fits('whales');
            await b.push('#8541'); await b.says('What’s your name?'); await b.wait('!!document.querySelector(".Gate-preview canvas")'); await fits('first name');
            assert.ok(await b.eval('parseFloat(getComputedStyle(document.getElementById("name")).fontSize)') >= 16, 'an iPhone zooms in on smaller letters');
        });
        await test('phone: while you change your name you see your whale and its tag above the card', async function () {
            await b.name('Tester'); await b.inside(8541); await sleep(1100); await b.menu(); await b.push('Change my name'); await b.says('Change your name'); await fits('name');
            for (const s of [[390, 700, 3], [430, 850, 3], [360, 640, 2], [1280, 720, 1]]) {
                await b.size(s[0], s[1], s[2], true);
                for (const v of ['far', 'normal', 'close']) {
                    await b.view(v); await sleep(450);
                    /* at the lower end of the town the camera can't go further: then only the feet are behind the card */
                    const r = JSON.parse(await b.eval('(function (s, c, t) { return JSON.stringify({ feet: Math.round(s.top + (World.me.y - c.y) * s.css), tag: Math.round(t.getBoundingClientRect().top), card: Math.round(document.getElementById("card").getBoundingClientRect().top) }); })(World.view.size, World.view.cam, document.querySelector(".Tag"))'));
                    assert.ok(r.tag >= 0 && (r.feet <= r.card + 12 || r.tag < 40), s.join('x') + ' ' + v + ': ' + JSON.stringify(r));
                }
            }
            await b.size(390, 700, 3, true); await b.view('normal');
        });
        await test('phone: the name tag stays the same size in every view, above the whale and off the door sign', async function () {
            await b.name('Mixer'); await b.wait('!document.getElementById("card").innerText.trim()');
            const sizes = new Set();
            for (const v of ['far', 'normal', 'close']) {
                await b.view(v); await b.put(930, 900); await sleep(300);
                const r = JSON.parse(await b.eval('(function (t, s, c) { const r = t.getBoundingClientRect(); return JSON.stringify({ w: Math.round(r.width), h: Math.round(r.height), low: r.bottom, x: r.left + r.width / 2, head: s.top + (World.me.y - World.me.up - World.me.whale.high - c.y) * s.css, me: s.left + (World.me.x - c.x) * s.css, o: getComputedStyle(t).opacity }); })(document.querySelector(".Tag"), World.view.size, World.view.cam)'));
                sizes.add(r.w + 'x' + r.h);
                assert.ok(r.low <= r.head + 1 && r.low > r.head - 14, v + ' ' + JSON.stringify(r)); assert.ok(Math.abs(r.x - r.me) < 2, v + ' ' + JSON.stringify(r)); assert.strictEqual(r.o, '1');
                await b.eval('Object.assign(World.me, { x: WorldMap.doors[0].sign.x, y: WorldMap.doors[0].y + 9 });0'); await sleep(350);
                assert.strictEqual(await b.eval('(function (t, d) { t = document.querySelector(".Tag"); d = document.getElementById("door").getBoundingClientRect(); const r = t.getBoundingClientRect(); return getComputedStyle(t).opacity === "0" || r.top >= d.bottom || r.bottom <= d.top; })()'), true, v + ': the tag lies on the sign of the door');
            }
            assert.strictEqual(sizes.size, 1, Array.from(sizes).join());
        });
        /* standing whales around yours, each with a name. dx, dy: how far away, in the town's own pixels */
        const friends = function (list) { return b.eval('(function () { World.scene.whales = [World.me]; ' + JSON.stringify(list) + '.forEach(function (f) { const w = WorldGame.whale(World.me.x + f[0], World.me.y + f[1]); w.whale = World.me.whale; w.tag = { name: f[2], badge: !!f[3] }; World.scene.whales.push(w); }); })();0'); };
        const boxes = function () { return b.eval('JSON.stringify(Array.from(document.querySelectorAll("#tags .Tag")).map(function (t) { const r = t.getBoundingClientRect(); return { name: t.innerText.trim(), l: r.left, r: r.right, t: r.top, b: r.bottom, o: Number(getComputedStyle(t).opacity), z: Number(getComputedStyle(t).zIndex) || 0 }; }))').then(JSON.parse); };
        await test('phone: names that would lie on each other make room, and yours stays right above your whale', async function () {
            await b.put(930, 900); await friends([]); await sleep(300);
            const alone = (await boxes())[0];
            for (const v of ['far', 'normal', 'close']) {
                await b.view(v); await friends([]); await sleep(300); const mine = (await boxes())[0];
                await friends([[4, 2, 'Tita Tide'], [-6, 1, 'Kuya Balyena', true], [3, -5, 'Bubbles'], [-2, 6, 'Captain Finn']]); await sleep(700);
                const all = await boxes(), me = all.find(function (x) { return x.name === alone.name; });
                assert.strictEqual(all.length, 5); all.forEach(function (x) { assert.strictEqual(x.o, 1, v + ': ' + x.name + ' can’t be seen'); });
                assert.ok(Math.abs(me.t - mine.t) < 2 && Math.abs(me.l - mine.l) < 2, v + ': your name moved away'); all.forEach(function (x) { if (x !== me) assert.ok(me.z > x.z, 'yours is on top'); });
                all.forEach(function (p, i) { all.slice(i + 1).forEach(function (q) { assert.ok(p.r <= q.l || q.r <= p.l || p.b <= q.t || q.b <= p.t, v + ': ' + p.name + ' lies on ' + q.name + ' ' + JSON.stringify([p, q])); }); });
            }
            await b.view('normal');
        });
        await test('phone: in a big crowd too many names at one spot are not piled up, and no name lies on another', async function () {
            await friends(Array.from({ length: 24 }, function (_, i) { return [i % 5 * 3 - 6, i % 4 * 2 - 3, 'Whale friend ' + i]; })); await sleep(900);
            const all = (await boxes()).filter(function (x) { return x.o === 1; });
            assert.ok(all.length >= 4 && all.length < 12, 'you see ' + all.length); assert.ok(all.some(function (x) { return x.name === 'Tester' || x.name === 'Mixer'; }), 'yours is there');
            all.forEach(function (p, i) { all.slice(i + 1).forEach(function (q) { assert.ok(p.r <= q.l || q.r <= p.l || p.b <= q.t || q.b <= p.t, p.name + ' lies on ' + q.name); }); });
            await friends([]);
        });
        await test('phone: no errors', async function () { assert.deepStrictEqual(b.errors, []); });
    } finally { await b.close(); }
}

async function others(at) {
    const b = await visitor(at.base, { wallet: 'one' });
    try {
        await b.here();
        await test('frame: inside another page there is only a link, and no way to sign', async function () {
            await b.send('Page.navigate', { url: at.base + 'world/world.css' }); await sleep(300);          /* any other page */
            const r = JSON.parse(await b.eval('new Promise(function (ok) { const f = document.createElement("iframe"); f.style.cssText = "width:900px;height:600px"; f.src = "/world/"; f.onload = function () { setTimeout(function () { ok(JSON.stringify([f.contentDocument.getElementById("card").innerText.replace(/\\s+/g, " ").trim(), Array.from(f.contentDocument.querySelectorAll("#card button")).length, f.contentDocument.querySelector("#card a").target])); }, 800); }; document.body.append(f); })'));
            assert.match(r[0], /Open Whale World/); assert.deepStrictEqual(r.slice(1), [0, '_top']);
        });
    } finally { await b.close(); }

    await B.serve();
    const c = await B.open({ w: 1280, h: 720, dpr: 1, flags: ['--host-resolver-rules=MAP whales.example 127.0.0.1'] });
    try {
        await c.send('Page.addScriptToEvaluateOnNewDocument', { source: WALLET('one').replace('const all = await dev({ does: "wallets" }), mine = all.find(function (w) { return w.id === me.who; });', 'const mine = { address: "0x" + "ab".repeat(20) };') });
        await c.send('Page.navigate', { url: B.site.away + 'world/' }); for (let i = 0; i < 100 && !await c.eval('!!document.querySelector("#card p")').catch(function () { return false; }); i++) await sleep(50);
        await test('site: visitors get the entrance, no test panel, no way around the gate, and the real server is asked', async function () {
            assert.deepStrictEqual(c.errors, []);
            assert.match(await c.eval('document.getElementById("card").innerText'), /open to everyone with an OG whale/);
            assert.strictEqual(await c.eval('typeof window.World + " " + !!document.getElementById("test") + " " + performance.getEntriesByType("resource").some(function (r) { return /try\\.js/.test(r.name); })'), 'undefined false false');
            await c.eval('Array.from(document.querySelectorAll("#card button")).find(function (x) { return /Enter with my whale/.test(x.innerText); }).click();0'); await sleep(500);
            assert.ok(c.asked.includes('https://brinxceqiczxanmxvoph.supabase.co/functions/v1/whale-world?forceFunctionRegion=ap-northeast-1'), c.asked.join(' '));
            c.asked.forEach(function (u) { assert.match(u, /^https:\/\/(brinxceqiczxanmxvoph\.supabase\.co\/functions\/v1\/whale-world\?|fonts\.googleapis\.com\/|fonts\.gstatic\.com\/)/); });
        });
    } finally { await c.close(); B.stop(); }
}

(async function () {
    setTimeout(function () { console.log('FAIL  the tests take longer than 100 seconds'); process.exit(1); }, 100000).unref();
    const begin = Date.now(), gates = await Promise.all([1, 2, 3].map(function () { return Phone.gate({ pretend: true, quiet: true }); })), at = await site(gates[1]), at2 = await site(gates[2]);
    const safe = function (name, job) { return job.catch(function (e) { failed++; console.log('FAIL  ' + name + ' stopped: ' + e.message); }); };
    await scan();
    await Promise.all([safe('names', names(gates[0])), safe('whales', whales(at)), safe('wallets', wallets(at)), safe('phones', phones(at2)), safe('others', others(at))]);
    at.close(); at2.close();
    await Promise.all(gates.map(function (g) { return g.stop(); }));
    console.log('\n' + passed + ' passed, ' + failed + ' failed   (' + Math.round((Date.now() - begin) / 1000) + ' s)');
    setTimeout(function () { process.exit(failed ? 1 : 0); }, 1400);
})();
