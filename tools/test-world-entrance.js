/* ============================================================
   Whale World — tests for the entrance: Discord, whale, name.

       node tools/test-world-entrance.js
       node tools/test-world-entrance.js name     only the tests with that word in their name
       node tools/test-world-entrance.js :logins  only that group: names, logins, whales, checks, wallets, many, places, phones, tags, back or others

   The real page in a browser without a window (world-browser.js)
   against the real gate (dev-world.ts: its own database in memory, and
   a pretend Discord and OpenSea with pages of their own). Nothing goes
   to the internet.
   ============================================================ */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const B = require('./world-browser.js');
const P = require('./world-pictures.js');
const Phone = require('./world-phone.js');

const WORLD = path.join(__dirname, '..', 'world');
const group = /^:/.test(process.argv[2] || '') ? process.argv[2].slice(1) : null, only = group ? '' : process.argv[2], sleep = B.sleep, MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const CLOUD = 'https://brinxceqiczxanmxvoph.supabase.co/functions/v1/whale-world?forceFunctionRegion=ap-northeast-1', LOGIN = 'https://discord.com/oauth2/authorize';

let passed = 0, failed = 0;
async function test(name, run) {
    if (only && !name.includes(only)) return;
    const from = Date.now(), took = function () { return Date.now() - from > 3000 ? '   (' + ((Date.now() - from) / 1000).toFixed(1) + ' s)' : ''; };
    try { await run(); passed++; console.log('ok    ' + name + took()); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e && e.message || e).split('\n').slice(0, 7).join('\n        ')); }
}

/* every whale has a picture here, its own or one of a whale we have; only whale 13 never arrives */
const HAVE = [4203, 5714, 7790, 8541].filter(P.have), LOST = 13;
const OG = 'QmdAxHGSCS2NftXn52WbumMn2ENMKXcmk55QgXbmWr86KL', OG_LOST = [5714];      /* the OG picture of this one never arrives, its pixel whale does */
B.site.outside = function (url) {
    if (url.includes(OG)) return { code: 200, type: 'application/json', body: JSON.stringify({ image: 'https://gateway.pinata.cloud/ipfs/og-' + url.split('/').pop(), attributes: [] }) };
    if (url.includes('/ipfs/og-')) {
        const small = /^https:\/\/ipfs2\.seadn\.io\/ipfs\/og-(\d+)\?img-width=\d{3}&img-format=webp$/.exec(url);
        return small && !OG_LOST.includes(Number(small[1])) ? { code: 200, type: 'image/png', body: fs.readFileSync(path.join(P.PICS, HAVE[0] + '.png')) } : { code: 404, type: 'text/plain', body: 'lost' };
    }
    if (url === CLOUD) return { code: 200, type: 'application/json', body: JSON.stringify({ address: LOGIN + '?client_id=1&state=' + 'ab'.repeat(32), state: 'ab'.repeat(32), proof: 'cd'.repeat(32), now: Date.now() }) };
    if (!url.includes('ipfs')) return null;
    const last = url.split('/').pop(), number = Number(last.replace('picture-of-', '')), id = P.have(number) ? number : HAVE[number % HAVE.length];
    if (number === LOST) return { code: 404, type: 'text/plain', body: 'lost' };
    if (last.startsWith('picture-of-')) return { code: 200, type: 'image/png', body: fs.readFileSync(path.join(P.PICS, id + '.png')) };
    const traits = P.whale(id).traits;
    return { code: 200, type: 'application/json', body: JSON.stringify({ image: 'ipfs://picture-of-' + number, attributes: Object.keys(traits).map(function (k) { return { trait_type: k, value: traits[k] }; }) }) };
};

/* writes down what the page asks the gate, also over a visit at Discord; hold: so many ms every answer takes longer, or -1: no internet */
const SPY = '(function () { const real = window.fetch; window.fetch = function (url, o) { if (url === "/gate") sessionStorage.setItem("spy", (sessionStorage.getItem("spy") || "") + JSON.parse(o.body).action + " "); const hold = url === "/gate" ? Number(sessionStorage.getItem("hold")) : 0, all = arguments; if (hold < 0) return Promise.reject(new TypeError("offline")); return hold ? new Promise(function (ok) { setTimeout(ok, hold); }).then(function () { return real.apply(window, all); }) : real.apply(this, all); }; })();';

/* a browser at the entrance. o: like in world-browser.js */
async function visitor(base, o) {
    const b = await B.open(Object.assign({ w: 1280, h: 720, dpr: 1, own: base }, o));
    await b.send('Page.addScriptToEvaluateOnNewDocument', { source: SPY });
    const wait = async function (js, what) { for (let i = 0; i < 100; i++) { if (await b.eval(js).catch(function () { return false; })) return; await sleep(50); } throw new Error('not after 5 seconds: ' + (what || js) + '. On the card: ' + await b.card()); };
    const post = function (where, q) { return b.eval('fetch(' + JSON.stringify(where) + ', { method: "POST", body: ' + JSON.stringify(JSON.stringify(q)) + ' }).then(function (r) { return r.json(); }).then(JSON.stringify)').then(JSON.parse); };
    const write = async function (id, text) { await wait('!!document.getElementById(' + JSON.stringify(id) + ')', 'a field for ' + id); await b.eval('(function (f) { f.focus(); f.select(); })(document.getElementById(' + JSON.stringify(id) + '))'); if (text) await b.type(text); else await b.eval('(function (f) { f.value = ""; f.dispatchEvent(new Event("input")); })(document.getElementById(' + JSON.stringify(id) + '))'); await b.settle(); };
    const SHOWN = 'document.readyState === "complete" && !!document.getElementById("gate") && (!document.getElementById("gate").hidden || document.body.classList.contains("is-inside"))';
    Object.assign(b, {
        wait: wait,
        here: async function (address) { await b.eval('1'); await b.send('Page.navigate', { url: address || base + 'world/' }); await sleep(150); await wait(SHOWN, 'the page'); },
        card: function () { return b.eval('(function (c) { return c && !c.closest("[hidden]") ? c.innerText.replace(/\\s+/g, " ").trim() : ""; })(document.getElementById("card"))'); },
        says: async function (part) { await wait('(function (c) { return !c.closest("[hidden]") && c.innerText.replace(/\\s+/g, " ").includes(' + JSON.stringify(part) + '); })(document.getElementById("card"))', 'a card with "' + part + '"'); return b.card(); },
        /* a button or link that you can see, by its text */
        push: async function (text) {
            await wait('!!(window.hit = Array.from(document.querySelectorAll("#gate button, #gate a, #menu button, .Bar button")).find(function (e) { return e.getClientRects().length && !e.disabled && e.innerText.replace(/\\s+/g, " ").trim().startsWith(' + JSON.stringify(text) + '); }))', 'a button "' + text + '"');
            await b.eval('hit.scrollIntoView({ block: "nearest" }); hit.click(); 0'); await sleep(30);
        },
        /* to Discord's page */
        leave: async function (label) { await b.push(label || 'Log in with Discord'); await wait('location.pathname === "/discord" && document.querySelectorAll("#people button").length > 0', 'the page of Discord'); },
        /* and back: who is the name of a test account, or null for Cancel */
        agree: async function (who) {
            await b.eval('(function (b) { b.click(); })(' + (who === null ? 'document.getElementById("cancel")' : 'Array.from(document.querySelectorAll("#people button")).find(function (b) { return b.innerText.startsWith(' + JSON.stringify('@' + who) + '); })') + ');0');
            await sleep(60); await wait('location.pathname === "/world/" && ' + SHOWN, 'back from Discord');
        },
        login: async function (who, label) { await b.leave(label); await b.agree(who); },
        hold: function (ms) { return b.eval('sessionStorage.setItem("hold", ' + ms + ');0'); },
        /* where the head of the whale of the fountain is on the screen, and the title and the card. title: null when it can’t be seen */
        face: async function () { return JSON.parse(await b.eval('(function (f, s, c, t, k) { const x = function (v) { return Math.round(s.left + (v - c.x) * s.css); }, y = function (v) { return Math.round(s.top + (v - c.y) * s.css); }; return JSON.stringify({ left: x(f.left), top: y(f.top), right: x(f.right), bottom: y(f.bottom), title: getComputedStyle(t).visibility === "hidden" ? null : Math.round(t.getBoundingClientRect().bottom), card: Math.round(k.getBoundingClientRect().top) }); })(WorldMap.face, World.view.size, World.view.cam, document.querySelector(".Gate-title"), document.getElementById("card"))')); },
        /* what the page has asked the gate since the last look */
        asks: async function () { return b.eval('(function (t) { sessionStorage.removeItem("spy"); return t.trim(); })(sessionStorage.getItem("spy") || "")'); },
        inside: async function (number) { await wait('document.body.classList.contains("is-inside")' + (number === undefined ? '' : ' && World.number === ' + number), 'inside with #' + number); },
        where: function () { return b.eval('World.scene.whales.length + " " + document.body.classList.contains("is-inside")'); },
        dev: function (q) { return post('/dev', q); },
        gate: function (q) { return post('/gate', q); },
        /* another device: the same way in, but without a page. → what sign_in says */
        device: async function (who) {
            const l = await b.gate({ action: 'login' }), id = (await b.dev({ does: 'people' })).find(function (p) { return p.username === who; }).id;
            return b.gate({ action: 'sign_in', code: new URL(await b.dev({ does: 'agree', address: l.address, id: id })).searchParams.get('code'), proof: l.proof });
        },
        key: function () { return b.eval('localStorage.getItem("ssow-world:key")'); },
        kept: function () { return b.eval('JSON.stringify(Object.keys(localStorage).filter(function (k) { return !/zoom/.test(k); }))').then(JSON.parse); },
        /* the names above the whales change with the next picture */
        tag: async function () { await b.settle(); return b.eval('(function (t) { return t ? t.innerText.replace(/\\s+/g, " ").trim() : ""; })(document.querySelector("#tags .Tag"))'); },
        sample: function () { return b.eval('document.querySelector(".Gate-preview .Tag").innerText.trim()'); },
        picture: function () { return wait('!!document.querySelector(".Gate-preview canvas, .Og-one .Og :is(img, canvas)")', 'the picture of the whale'); },
        write: write,
        name: async function (text) { await write('name', text); await b.push('That’s me'); },
        whale: async function (number) { await write('my-whale', String(number)); await b.push('That’s my whale'); },
        menu: async function () { if (await b.eval('document.getElementById("menu").hidden')) { await b.eval('document.getElementById("who").click();0'); await b.settle(); } return b.eval('document.getElementById("menu").innerText.replace(/\\s+/g, " ").trim()'); }
    });
    return b;
}

async function site(gate) {
    const server = Phone.serve({ gate: gate.port });
    await new Promise(function (ok) { server.listen(0, '127.0.0.1', ok); });
    return { base: 'http://127.0.0.1:' + server.address().port + '/', close: function () { server.close(); server.closeAllConnections(); } };
}
const OPEN = 'open to all verified OG whale holders of the SSoW Discord', SERVER = 'https://discord.com/invite/bbjkvw29VY';

/* ---------- the code itself ---------- */

async function scan() {
    const files = fs.readdirSync(WORLD).filter(function (f) { return /\.(js|html)$/.test(f); }), visitors = files.filter(function (f) { return f !== 'try.js'; });
    const text = function (f) { return fs.readFileSync(path.join(WORLD, f), 'utf8'); }, code = function (f) { return text(f).replace(/\/\*[\s\S]*?\*\//g, ''); };
    await test('code: nothing in the town can connect a wallet or ask it to sign', function () {
        const left = files.concat(fs.readdirSync(WORLD).filter(function (f) { return /\.css$/.test(f); })).flatMap(function (f) { return (text(f).replace("'Never share your seed phrase. The team will never ask for it.'", '').match(/.{0,30}(\beth_\w+|_sign\b|signTyped|signMessage|eip-?\d{3,4}|delegate\.xyz|\bethereum\b|\bweb3|walletconnect|coinbase|metamask|seed phrase|private key|connect\w* (your |a |the )?wallet).{0,30}/gi) || []).map(function (m) { return f + ': ' + m.trim(); }); });
        assert.deepStrictEqual(left, []);
        assert.match(text('gate.js'), /'No wallet connection needed\.'/);
    });
    await test('code: no script from another site, and nothing is ever put in as HTML', function () {
        for (const f of visitors) {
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

/* ---------- the first visit, names and time: with a gate of its own, because these turn its clock ---------- */

async function names(at, gate) {
    const b = await visitor(at.base);
    try {
        await b.here();
        await test('entrance: the square is there, but no whale, no chip and no buttons for walking', async function () {
            await b.says(OPEN);
            const r = JSON.parse(await b.eval('JSON.stringify({ inside: document.body.classList.contains("is-inside"), whales: World.scene.whales.length, me: World.scene.me, seen: [".Me", ".Zoom", ".Hint", "#stick", "#door", ".Sound"].filter(function (s) { return document.querySelector(s).getClientRects().length; }), title: document.querySelector("h1").innerText, cam: World.view.cam })'));
            assert.deepStrictEqual([r.inside, r.whales, r.me, r.seen, r.title], [false, 0, null, [], 'Whale World']);
            await b.eval('World.round = 18000;0'); await sleep(700);
            assert.ok(await b.eval('World.view.cam.x') > r.cam.x + 100, 'the camera strolls to the houses');
            await b.eval('World.round = 0;0');
            await b.press('ArrowRight', 200);
            assert.strictEqual(await b.eval('World.scene.whales.length'), 0);
            assert.strictEqual(await b.eval('World.sound.inside().ctx'), null, 'it is quiet out here: the button to turn it off is only in town');
            assert.deepStrictEqual(b.errors, []);
        });
        await test('entrance: no wallet is needed, and it says what we ask Discord for and what not', async function () {
            const card = await b.card();
            assert.match(card, /No wallet connection needed/);
            assert.match(card, /your Discord name and your roles in the SSoW server\. Never your email, messages or friends/);
            assert.strictEqual(await b.eval('Array.from(document.querySelectorAll("#card a")).map(function (a) { return a.href + " " + a.rel; }).join()'), at.base + 'world/privacy.html noopener noreferrer,https://opensea.io/collection/secretsocietyofwhales noopener noreferrer');
            assert.strictEqual(await b.asks(), '', 'just looking asks nobody anything');
        });
        await test('entrance: how to get verified in the server, step by step', async function () {
            await b.push('How do I get verified?'); const card = await b.says('How to get verified');
            assert.ok(card.indexOf('Join the SSoW Discord') < card.indexOf('Verify your OG whale') && card.indexOf('Verify your OG whale') < card.indexOf('log in with the same Discord account'), card);
            assert.match(card, /#whale-wallet-verification/, 'where in the server');
            assert.strictEqual(await b.eval('document.querySelector("#card a").href'), SERVER);
            await b.push('Back'); await b.says(OPEN);
        });
        await test('login: it is Discord’s own page, with two questions, and you come back to a clean address', async function () {
            await b.leave();
            const q = Object.fromEntries(new URLSearchParams(await b.eval('location.search')));
            assert.deepStrictEqual([q.scope, q.response_type, q.code_challenge_method, q.redirect_uri], ['identify guilds.members.read', 'code', 'S256', at.base + 'world/']);
            await b.agree('holder.one'); await b.says('Which whale is yours?');
            assert.strictEqual(await b.eval('location.pathname + location.search + location.hash'), '/world/');
            assert.strictEqual(await b.asks(), 'login sign_in enter');
            assert.strictEqual(await b.where(), '0 false', 'nobody is in town yet');
        });
        await test('whale: you type its number and see its picture, and it says that nobody has checked it', async function () {
            for (const wrong of ['', '10000', 'abc', '-5', '1.5']) { await b.whale(wrong); await b.says('Whale numbers go from 0 to 9999.'); }
            assert.strictEqual(await b.asks(), '', 'the gate is not asked for that');
            assert.strictEqual(await b.eval('document.querySelectorAll(".Gate-preview canvas").length'), 0);
            await b.write('my-whale', '#4203'); await b.picture();
            const card = await b.card(); assert.match(card, /“not verified”/); assert.match(card, /Other players never see/); assert.doesNotMatch(card, /go from 0 to 9999/);
            await b.push('That’s my whale'); await b.says('What’s your name?');
        });
        await test('name: before you walk in you pick one, and there is no way around it', async function () {
            assert.strictEqual(await b.where(), '0 false', 'nobody is in town without a name');
            await b.press('ArrowRight', 150); assert.strictEqual(await b.eval('World.scene.whales.length'), 0);
            assert.doesNotMatch(await b.card(), /without a name|Not now|#\d/);
        });
        await test('name: you see it above your whale while you type', async function () {
            await b.picture();
            await b.write('name', 'Deez');
            assert.strictEqual(await b.sample(), 'Deez');
            await b.write('name', 'A name that is much too long');
            assert.strictEqual(await b.eval('document.getElementById("name").value'), 'A name that is m', 'the field takes 16 characters');
        });
        await test('name: after a reload you go on where you were, with the picture of your whale', async function () {
            await b.asks(); await b.here(); await b.says('What’s your name?'); await b.picture();
            assert.strictEqual(await b.asks(), 'enter', 'without Discord');
            await b.push('Choose another whale'); await b.says('Which whale is yours?'); assert.strictEqual(await b.eval('document.getElementById("my-whale").value'), '4203');
            await b.push('That’s my whale'); await b.says('What’s your name?');
        });
        await test('name: when one can’t be used it says why and has three others, one click away', async function () {
            await b.name('D'); await b.says('at least 2 characters');
            await b.name('Ch4mp'); await b.says('is kept for the SSoW team');
            const ideas = JSON.parse(await b.eval('JSON.stringify(Array.from(document.querySelectorAll(".Gate-ideas button")).map(function (e) { return e.innerText; }))'));
            assert.strictEqual(ideas.length, 3, ideas.join());
            await b.push(ideas[1]);
            assert.strictEqual(await b.eval('document.getElementById("name").value'), ideas[1]);
            await b.settle(); assert.strictEqual(await b.sample(), ideas[1]);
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
        await test('profile: the button says your name, and only behind it you see your number and your Discord name', async function () {
            const chip = function () { return b.eval('document.getElementById("who").innerText.trim()'); };
            assert.strictEqual(await chip(), 'Deez');
            if (!await b.eval('document.getElementById("menu").hidden')) await b.eval('document.getElementById("who").click();0');
            const all = await b.eval('document.body.innerText + " " + document.title + " " + location.href + " " + Array.from(document.querySelectorAll("*")).flatMap(function (e) { return Array.from(e.attributes); }).map(function (a) { return a.value; }).join(" ")');
            for (const secret of [/4203/, /holder\.one/, /9000000000000/]) assert.doesNotMatch(all, secret, 'it is somewhere on the page');
            const menu = await b.menu();
            assert.match(menu, /whale #4203 \(not verified\)\. Only you see this number/); assert.match(menu, /Discord as @holder\.one/); assert.match(menu, /Change my name/); assert.match(menu, /Choose my whale/);
            await b.push('Deez'); assert.ok(await b.eval('document.getElementById("menu").hidden'));
        });
        await test('entrance: next time you are in at once, with your name and without Discord', async function () {
            await b.asks(); await b.here(); await b.inside(4203);
            await b.wait('document.querySelector(".Tag").innerText.includes("Deez")');
            assert.strictEqual(await b.asks(), 'enter'); assert.strictEqual(await b.card(), '');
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
        await test('entrance: after 7 days you log in again, are in at once, and may change your name', async function () {
            await b.dev({ does: 'clock', set: 7 * DAY + MINUTE }); await b.eval('World.gate.beat()');
            await b.says('Please log in again');
            assert.strictEqual(await b.where(), '0 false');
            await b.login('holder.one'); await b.inside(4203);
            assert.match(await b.menu(), /Change my name/);
            await b.push('Change my name'); assert.match(await b.says('7 days'), /7 days/);
            await b.name('Sir Splash'); await b.wait('document.querySelector(".Tag").innerText.includes("Sir Splash") && document.getElementById("gate").hidden', 'the answer to the new name');   /* the tag alone shows it while you type */
            assert.match(await b.menu(), /You can change this in 7 days/);
        });
        await test('name: when the owner takes a bad name away, the player is asked for a new one', async function () {
            const pass = (await b.gate({ action: 'admin_login', password: gate.password })).pass, row = (await b.gate({ action: 'admin_find', pass: pass, whale: 4203 })).rows[0];
            await b.gate({ action: 'admin_hide', pass: pass, id: row.id, hidden: true }); await b.eval('World.gate.beat()');
            assert.match(await b.menu(), /Other players see “Whale” instead of your name/); assert.strictEqual(await b.tag(), 'Whale');
            await b.gate({ action: 'admin_reset', pass: pass, id: row.id, name: row.name }); await b.eval('World.gate.beat()');
            await b.says('Please pick a new name'); assert.strictEqual(await b.eval('World.scene.whales.length'), 0, 'out until there is a new one');
            await b.here(); await b.says('Please pick a new name');
            await b.name('Sir Splash'); await b.says('The name “Sir Splash” can’t be used here');
            await b.name('Bubbles'); await b.inside(4203); await b.wait('document.querySelector(".Tag").innerText.includes("Bubbles")');
            /* and a given one comes with the gold badge */
            await b.gate({ action: 'admin_give', pass: pass, id: row.id, name: 'Sir Champ', badge: true }); await b.eval('World.gate.beat()');
            await b.wait('document.querySelector(".Tag").innerText.includes("Sir Champ") && !!document.querySelector(".Tag .Badge")');
        });
        await test('name: when the owner gives you one while you are still thinking, you are in with it', async function () {
            const pass = (await b.gate({ action: 'admin_login', password: gate.password })).pass, id = (await b.gate({ action: 'admin_find', pass: pass, whale: 4203 })).rows[0].id;
            await b.gate({ action: 'admin_reset', pass: pass, id: id, name: 'Sir Champ' }); await b.eval('World.gate.beat()'); await b.says('Please pick a new name');
            await b.gate({ action: 'admin_give', pass: pass, id: id, name: 'Doc', badge: false });
            await b.name('Bubbly'); await b.inside(4203); await b.wait('document.querySelector(".Tag").innerText.includes("Doc")');
        });
        await test('entrance: when the town is closed it says so, and opens again', async function () {
            const pass = (await b.gate({ action: 'admin_login', password: gate.password })).pass;
            await b.gate({ action: 'admin_close', pass: pass, closed: true }); await b.eval('World.gate.beat()');
            await b.says('closed for a moment');
            await b.gate({ action: 'admin_close', pass: pass, closed: false });
            await b.push('Try again'); await b.inside(4203);
        });
        await test('entrance: in town the sound begins, with its buttons, and signing out ends it', async function () {
            await b.press('ArrowRight', 60);
            await b.wait('World.sound.inside().ctx && World.sound.inside().ctx.state === "running"', 'the sound');
            assert.ok(await b.eval('document.getElementById("mute").getClientRects().length') && await b.eval('document.getElementById("mixer").getClientRects().length'));
            await b.eval('World.sound.town(false)'); await b.wait('World.sound.inside().ctx.state === "suspended"', 'silence');
            await b.press('ArrowRight', 60); assert.strictEqual(await b.eval('World.sound.inside().ctx.state'), 'suspended', 'and it stays silent out there');
            await b.eval('World.sound.town(true)'); await b.wait('World.sound.inside().ctx.state === "running"', 'the sound again');
        });
        await test('entrance: signing out forgets the key and the whale', async function () {
            await b.menu(); await b.push('Sign out'); await b.says(OPEN);
            await b.wait('World.sound.inside().ctx.state === "suspended"', 'silence');
            const sound = await b.eval('document.getElementById("mute").title'); await b.press('KeyP', 30); await b.press('KeyM', 30); assert.deepStrictEqual(await b.eval('[document.getElementById("menu").hidden, document.getElementById("mute").title]'), [true, sound], 'no keys out here');
            assert.deepStrictEqual(await b.kept(), []);
            await b.here(); await b.says(OPEN);
        });
        await test('names: no errors', async function () { assert.deepStrictEqual(b.errors, []); });
    } finally { await b.close(); }
}

/* ---------- to Discord and back ---------- */

async function logins(at) {
    const b = await visitor(at.base);
    try {
        await b.here();
        await test('login: pressing Cancel at Discord is fine', async function () {
            await b.asks(); await b.login(null); await b.says('You pressed Cancel on Discord’s page'); await b.says(OPEN);
            assert.strictEqual(await b.asks(), 'login'); assert.strictEqual(await b.eval('location.search'), ''); assert.deepStrictEqual(await b.kept(), []);
        });
        await test('login: the back button on Discord’s page leads to the entrance again', async function () {
            await b.leave(); await b.eval('history.back();0'); await sleep(100); await b.wait('location.pathname === "/world/"', 'back'); await b.says(OPEN);
            await b.login(null); await b.says('You pressed Cancel');
        });
        await test('login: without the role you hear how to get it, and with it you are in', async function () {
            await b.login('no.role'); const card = await b.says('No holder role yet');
            assert.match(card, /@no\.role/); assert.match(card, /Verify your OG whale/); assert.doesNotMatch(card, /Join the SSoW Discord/, 'they are there already');
            assert.strictEqual(await b.eval('document.querySelector("#card a").href'), SERVER);
            assert.deepStrictEqual(await b.kept(), [], 'the browser keeps nothing'); assert.strictEqual(await b.where(), '0 false');
            await b.dev({ does: 'role', yes: true }); await b.login('no.role', 'Log in again'); await b.says('Which whale is yours?');
            await b.push('Sign out'); await b.says(OPEN);
        });
        await test('login: who is not in the server joins it first', async function () {
            await b.login('not.in.server'); assert.match(await b.says('No holder role yet'), /Join the SSoW Discord/);
        });
        await test('login: a link with somebody else’s login does nothing', async function () {
            await b.here();
            const l = await b.gate({ action: 'login' }), theirs = await b.dev({ does: 'agree', address: l.address, id: '900000000000000102' });
            await b.asks(); await b.here(theirs);
            await b.says('log in once more'); assert.strictEqual(await b.asks(), ''); assert.strictEqual(await b.eval('location.search'), '');
            /* also not while you are in town, and not while you are on the way to Discord yourself */
            await b.leave(); const mine = await b.dev({ does: 'agree', address: await b.eval('location.href'), id: '900000000000000101' });
            await b.here(theirs); await b.says('log in once more'); await b.here(mine); await b.says('Which whale is yours?');
            await b.whale(5714); await b.name('Biggie'); await b.inside(5714);
            await b.asks(); await b.here(theirs); await b.inside(5714); assert.strictEqual(await b.asks(), 'enter'); assert.match(await b.menu(), /@holder\.one/);
            await b.push('Sign out'); await b.says(OPEN);
        });
        await test('login: a token in the address is thrown away, because we never ask for one', async function () {
            await b.send('Page.navigate', { url: 'about:blank' }); await sleep(100); await b.here(at.base + 'world/#access_token=abc.def&token_type=Bearer&state=1');
            await b.says('log in once more'); assert.strictEqual(await b.eval('location.href'), at.base + 'world/');
        });
        await test('login: an answer that comes from anybody else than Discord doesn’t count', async function () {
            await b.leave(); const back = new URL(await b.dev({ does: 'agree', address: await b.eval('location.href'), id: '900000000000000101' }));
            back.searchParams.set('iss', 'https://discord.example'); await b.asks();
            await b.here(back.href); await b.says('log in once more'); assert.strictEqual(await b.asks(), '');
        });
        await test('login: the page goes nowhere else than to Discord', async function () {
          try {
            for (const bad of ['https://discord.example/oauth2/authorize?x', at.base + 'discord.html?x', 'javascript:window.hacked=1', '//discord.com/', undefined]) {
                await b.eval('window.real = window.real || window.fetch; window.fetch = function () { return Promise.resolve(new Response(' + JSON.stringify(JSON.stringify({ address: bad, state: 'a', proof: 'b' })) + ')); };0');
                await b.push('Log in with Discord'); await b.says('Something went wrong');
                assert.strictEqual(await b.eval('location.href + " " + window.hacked'), at.base + 'world/ undefined');
            }
            /* the real one is fine too: tools/play-with-real-discord.cmd */
            await b.eval('window.fetch = function () { return Promise.resolve(new Response(' + JSON.stringify(JSON.stringify({ address: LOGIN + '?client_id=1', state: 'a', proof: 'b' })) + ')); };0');
            await b.push('Log in with Discord'); for (let i = 0; i < 40 && !b.asked.includes(LOGIN + '?client_id=1'); i++) await sleep(50);
            assert.ok(b.asked.includes(LOGIN + '?client_id=1'), 'the page doesn’t go to the real Discord');
          } finally { await b.here(); await b.says(OPEN); }
        });
        await test('login: while Discord doesn’t answer nobody gets in, and it says so', async function () {
            await b.dev({ does: 'discord', down: true }); await b.login('holder.one'); await b.says('Discord doesn’t answer right now');
            assert.strictEqual(await b.where(), '0 false');
            await b.dev({ does: 'discord', down: false }); await b.login('holder.one'); await b.inside(5714); await b.menu(); await b.push('Sign out'); await b.says(OPEN);
        });
        await test('login: a browser that can remember nothing hears that before it goes to Discord', async function () {
            await b.eval('(function (set) { Storage.prototype.setItem = function (k, v) { if (this === localStorage) throw new Error("full"); set.call(this, k, v); }; })(Storage.prototype.setItem);0');
            await b.push('Log in with Discord'); await b.says('doesn’t let this page remember'); assert.strictEqual(await b.eval('location.pathname'), '/world/');
        });
        await test('login: no errors', async function () { assert.deepStrictEqual(b.errors, []); });
    } finally { await b.close(); }
}

/* ---------- which whale, and one place for each player ---------- */

async function whales(at) {
    const b = await visitor(at.base);
    try {
        await b.here(); await b.login('holder.one'); await b.says('Which whale is yours?'); await b.whale(5714); await b.says('What’s your name?'); await b.name('Biggie'); await b.inside(5714);
        await test('whales: in your profile you choose another one, as often as you like', async function () {
            await b.menu(); await b.push('Choose my whale'); await b.says('Choose your whale');
            assert.strictEqual(await b.eval('document.getElementById("my-whale").value'), '5714'); await b.picture();
            const x = (await b.me()).x; await b.write('my-whale', '7790'); await b.press('KeyD', 150); assert.strictEqual((await b.me()).x, x, 'typing never walks');
            await b.whale(7790); await b.inside(7790);
            assert.strictEqual(await b.tag(), 'Biggie'); assert.strictEqual(await b.eval('World.scene.whales.length'), 1); assert.match(await b.menu(), /#7790/);
            await b.push('Choose my whale'); await b.says('Choose your whale'); await b.push('Back to the square'); assert.strictEqual(await b.card(), '');
        });
        await test('whales: one that doesn’t arrive changes nothing', async function () {
            await b.asks(); await b.menu(); await b.push('Choose my whale'); await b.whale(LOST); await b.says('didn’t arrive');
            assert.strictEqual(await b.asks(), '', 'the gate is only asked when the picture is there');
            await b.push('Choose another whale'); await b.says('Choose your whale'); await b.push('Back to the square');
            assert.strictEqual(await b.eval('World.number + " " + World.scene.whales.length'), '7790 1');
        });
        await test('whales: the one you chose on another device comes here too', async function () {
            const other = await b.device('holder.one'); assert.deepStrictEqual([other.you.name, other.own.whale], ['Biggie', 7790]);
            assert.ok((await b.gate({ action: 'enter', key: other.key, whale: 592 })).ticket);
            await b.here(); await b.inside(592); assert.strictEqual(await b.tag(), 'Biggie');
        });
        await test('whales: two players may walk with the same number', async function () {
            const other = await b.device('holder.two');
            await b.gate({ action: 'enter', key: other.key, whale: 592 }); await b.gate({ action: 'name', key: other.key, name: 'Smalls' });
            const r = await b.gate({ action: 'enter', key: other.key }); assert.deepStrictEqual([r.you.name, r.own.whale], ['Smalls', 592]);
            await b.eval('World.gate.beat()'); await b.inside(592); assert.strictEqual(await b.card(), '');
        });
        await test('places: the same player in a second browser says goodbye to the first one', async function () {
            const c = await visitor(at.base);
            try {
                await c.here(); await c.login('holder.one'); await c.inside(592);
                await b.eval('World.gate.beat()'); await b.says('just came in somewhere else'); assert.strictEqual(await b.where(), '0 false');
                await b.push('Play here instead'); await b.inside(592);
                await c.eval('World.gate.beat()'); await c.says('just came in somewhere else');
            } finally { await c.close(); }
        });
        await test('role: whoever loses it is out, hears why, and finds the name again when it is back', async function () {
            const id = '900000000000000101';
            await b.dev({ does: 'role', yes: false, id: id }); await b.dev({ does: 'clock', add: 11 * MINUTE }); await b.eval('World.gate.beat()');
            const card = await b.says('Your holder role is gone'); assert.match(card, /@holder\.one/); assert.match(card, /Your name stays yours/);
            assert.strictEqual(await b.where(), '0 false'); assert.deepStrictEqual((await b.kept()).filter(function (k) { return /key|login/.test(k); }), []);
            await b.here(); await b.says(OPEN); await b.login('holder.one'); await b.says('No holder role yet');
            await b.dev({ does: 'role', yes: true, id: id }); await b.login('holder.one', 'Log in again'); await b.inside(592); assert.strictEqual(await b.tag(), 'Biggie');
        });
        await test('role: while Discord doesn’t answer you go on walking, and after an hour nobody comes in', async function () {
            await b.dev({ does: 'discord', down: true }); await b.dev({ does: 'clock', add: 30 * MINUTE }); await b.eval('World.gate.beat()'); assert.strictEqual(await b.where(), '1 true');
            await b.here(); await b.inside(592);
            await b.dev({ does: 'clock', add: 31 * MINUTE }); await b.here(); await b.says('Discord doesn’t answer right now'); assert.strictEqual(await b.where(), '0 false');
            await b.dev({ does: 'discord', down: false }); await b.push('Try again'); await b.inside(592);
        });
        await test('places: without internet you go on walking', async function () {
            await b.eval('window.real = window.fetch; window.fetch = function () { return Promise.reject(new TypeError("offline")); };0');
            await b.eval('World.gate.beat()'); assert.strictEqual(await b.where(), '1 true'); assert.strictEqual(await b.card(), '');
            await b.eval('window.fetch = window.real;0');
        });
        await test('places: after a long sleep you come in again by yourself', async function () {
            await b.dev({ does: 'clock', add: 2 * DAY }); await b.device('holder.two'); await sleep(200);          /* somebody comes in, and what is over is thrown away */
            await b.asks(); await b.eval('World.gate.beat()'); await b.inside(592); assert.strictEqual(await b.asks(), 'beat enter'); assert.strictEqual(await b.card(), '');
        });
        await test('places: the browser keeps a key and your whale, and nothing about your Discord account', async function () {
            const all = await b.eval('JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie])');
            assert.ok(!/holder|900000000000/.test(all)); assert.ok((await b.kept()).every(function (k) { return /key|whale|door|og$/.test(k); }), (await b.kept()).join());
        });
        await test('whales: no errors', async function () { assert.deepStrictEqual(b.errors, []); });
    } finally { await b.close(); }
}

/* ---------- only whales in checked wallets ---------- */

/* the made-up wallets of dev-world.ts. BACK: the player was at OpenSea, and is here again */
const THREE = '0x' + '1a'.repeat(20), ONE = '0x' + '2b'.repeat(20), MANY = '0x' + '3c'.repeat(20), NONE = '0x' + '4d'.repeat(20), NO_PROFILE = '0x' + '5e'.repeat(20), PRIVATE = '0x' + '6f'.repeat(20);
const BACK = 'window.dispatchEvent(new Event("focus"));0', YOURS = 'Which wallet has your whale?', BIO = 'Put this code in your OpenSea bio', LOOKING = 'OpenSea can take up to a minute. We keep checking for you.';

/* what a visitor does with wallets */
function walleter(b) {
    const w = {
        bio: function (wallet, text) { return b.dev({ does: 'bio', wallet: wallet, bio: text }); },
        code: function () { return b.eval('document.getElementById("code").textContent'); },
        button: function () { return b.eval('(function (e) { return e.innerText + " " + e.disabled; })(document.querySelector("#card .Gate-btn.is-gold"))'); },
        paste: async function (text) { await b.write('my-wallet', text); await b.push('Next'); },
        /* the numbers below the pictures that can be seen */
        whales: function () { return b.eval('Array.from(document.querySelectorAll(".Og")).filter(function (e) { return e.getClientRects().length; }).map(function (e) { return "#" + e.dataset.number; }).join(" ")'); },
        /* taps a card, and then goes for a walk */
        tap: async function (n) { await b.wait('!!document.querySelector(".Og[data-number=\\"' + n + '\\"]")', 'the card of ' + n); await b.eval('document.querySelector(".Og[data-number=\\"' + n + '\\"]").click();0'); },
        pick: async function (n) { await w.tap(n); await b.push('Walk with this whale'); },
        /* the whole way with one of them, from its address to your whales */
        prove: async function (wallet) { await w.paste(wallet); await b.says(BIO); await w.bio(wallet, 'Hello! ' + await w.code()); await b.push('Check'); await b.says('You can take the code out of your bio now'); }
    };
    return w;
}

async function checks(at) {
    const b = await visitor(at.base), w = walleter(b);
    /* needs CLOCK: so many seconds go by, for the page and for the server. → what the page asks in that time */
    const after = async function (seconds) { await b.dev({ does: 'clock', add: seconds * 1000 }); await b.eval('window.skip += ' + seconds * 1000 + ';0'); await sleep(250); return b.asks(); };
    try {
        await b.here(); await b.dev({ does: 'check', on: true }); await b.login('holder.one');
        await test('checks: after the login you paste your wallet, and nothing but an address ever leaves the page', async function () {
            assert.doesNotMatch(await b.says(YOURS), /number|not verified/); await b.asks();
            /* also not what nobody should ever paste: a private key, or the words that open a wallet */
            for (const wrong of ['', 'deez.eth', THREE.slice(0, -1), THREE + '1', '0x' + '1a'.repeat(32), '1a'.repeat(32), 'witch collapse practice feed shame open despair creek road again ice least']) { await w.paste(wrong); await b.says('It begins with 0x and has 42 characters'); }
            assert.strictEqual(await b.asks(), ''); assert.strictEqual(await b.eval('document.getElementById("my-wallet").value'), '', 'and it does not stay in the field');
        });
        await test('checks: a wallet without an OG whale says so at once', async function () {
            await w.paste(NONE); await b.says('There is no OG whale in this wallet');
            assert.strictEqual(await b.asks(), 'wallet_code');
        });
        await test('checks: you get a code with a button to copy it, the three steps, and the way to OpenSea', async function () {
            await w.paste('https://opensea.io/' + THREE.toUpperCase().replace('0X', '0x') + '?tab=items'); const card = await b.says(BIO);
            assert.match(await w.code(), /^WhaleWorld-\w{4}-\w{4}$/);
            assert.match(card, /0x1a1a…1a1a/); assert.match(card, /works for 15 more minutes/); assert.match(card, /Never use a code from somebody else/);
            assert.strictEqual(await b.eval('document.querySelectorAll("#card .Gate-steps li").length'), 3);
            assert.strictEqual(await b.eval('(function (a) { return a.href + " " + a.target + " " + a.rel; })(document.querySelector("#card a"))'), at.base + 'opensea _blank noopener noreferrer');
            await b.push('Copy'); await b.wait('/Copied|Copy it by hand/.test(document.getElementById("card").innerText)');
            assert.strictEqual(await b.eval('getSelection().toString()'), await w.code(), 'it is selected, so copying by hand works too');
        });
        await test('checks: the same code is still there when the phone has loaded the page again', async function () {
            const code = await w.code(); await b.send('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK }).then(function (r) { w.clock = r; });
            await b.here(); await b.says(BIO); assert.strictEqual(await w.code(), code);
        });
        await test('checks: you press Check once, then it goes on by itself for a minute, and says that OpenSea can take so long', async function () {
            await b.asks(); await b.push('Check'); const card = await b.says(LOOKING); assert.match(card, /in the bio of 0x1a1a…1a1a/); assert.match(card, /WhaleWorld-/, 'you can still see the code');
            assert.strictEqual(await b.asks(), 'wallet_check'); assert.match(await w.button(), /^Next check in \d+ s true$/);
            assert.deepStrictEqual([await after(9), await after(1), await after(19), await after(1), await after(29)], ['', 'wallet_check', '', 'wallet_check', '']);
            await b.says(LOOKING); assert.strictEqual(await after(1), 'wallet_check');
            const end = await b.says('The code still isn’t there. Did you save it'); assert.ok(!end.includes('We keep')); assert.match(end, /in the bio of 0x1a1a…1a1a/);
            assert.strictEqual(await w.button(), 'Check false', 'now you can press it again'); assert.strictEqual(await after(100), '');
        });
        await test('checks: it asks nothing while you are at OpenSea, and at once when you are back', async function () {
            await b.push('Check'); await b.says(LOOKING); await b.asks(); await b.eval('window.unseen = true;0');
            assert.deepStrictEqual([await after(11), await after(100)], ['', '']);
            await b.eval('window.unseen = false; document.dispatchEvent(new Event("visibilitychange"));0'); await sleep(250); assert.strictEqual(await b.asks(), 'wallet_check'); await b.says(LOOKING);
            await b.eval(BACK); assert.strictEqual(await after(2), '', 'however often you come and go, five seconds lie between two of them');
            assert.strictEqual(await after(3), 'wallet_check');
            assert.deepStrictEqual([await after(10), await after(20), await after(30), await after(60)], ['wallet_check', 'wallet_check', 'wallet_check', ''], 'and there is a whole minute again'); await b.says('The code still isn’t there');
        });
        await test('checks: when it was very often in a minute it says so, and goes on by itself', async function () {
            await after(60); await b.push('Check'); await b.says(LOOKING);
            for (let n = 0; n < 8; n++) { await b.eval('window.skip += 5000;' + BACK); await sleep(150); }
            assert.doesNotMatch(await b.says('It is very busy right now. We keep trying for you.'), /network/);
            await after(60); await b.says(LOOKING);
        });
        await test('checks: when the time of a code is over, its card says so by itself', async function () {
            await after(0); await b.eval('window.skip += 16 * 60000;0'); await b.says('This code is over'); assert.strictEqual(await b.asks(), '', 'nobody has to be asked for that');
            await b.push('Get a new code'); await b.says(BIO);
        });
        await test('checks: with the code in the bio you see your whales and pick one', async function () {
            await b.push('Check'); await b.says(LOOKING); await w.bio(THREE, 'I like to swim. ' + (await w.code()).toLowerCase());
            /* it finds the code by itself, but this time the answer gets lost on the way */
            await b.eval('(function (real) { window.fetch = function (u, o) { if (u !== "/gate") return real(u, o); window.fetch = real; return real(u, o).then(function () { throw new TypeError("lost"); }); }; })(window.fetch);0');
            await after(10); await b.says('We can’t reach the town. We keep trying for you.'); await after(20);
            assert.match(await b.says('Choose your whale'), /You can take the code out of your bio now/);
            assert.strictEqual(await w.whales(), '#4203 #5714 #7790');
            await b.wait('document.querySelectorAll(".Og img").length === 2 && document.querySelectorAll(".Og canvas").length === 1', 'two OG pictures, and the pixel whale where that fails');
            assert.strictEqual(await b.eval('document.querySelector(".Og canvas").closest(".Og").dataset.number'), '5714');
            assert.strictEqual(await b.eval('Array.from(document.querySelectorAll(".Og")).map(function (e) { return e.innerText.replace(/\\s+/g, " ").trim(); }).join(", ")'), 'OG Whale #4203, OG Whale #5714 Staked, OG Whale #7790');
            assert.match(await b.card(), /You have 3 OG whales, 1 staked\./);
            await b.send('Page.removeScriptToEvaluateOnNewDocument', w.clock); await b.here(); await b.says('Choose your whale');
            await w.pick(5714); await b.says('What’s your name?'); await b.name('Tidewalker'); await b.inside(5714);
            assert.deepStrictEqual(b.errors, []);
        });
        await test('checks: no errors on the way in', async function () { assert.deepStrictEqual(b.errors, []); });
    } finally { await b.close(); }
}

/* somebody with 200 whales */
async function many(at) {
    const b = await visitor(at.base), w = walleter(b), ALL = '0x' + '7a'.repeat(20), MINE = 30 + 120 * 49;
    /* what is in sight, which cards have their picture, and where things are */
    const seen = async function () { return JSON.parse(await b.eval('(function (l, all) { const box = l.getBoundingClientRect(), top = Math.max(0, box.top), end = Math.min(innerHeight, box.bottom), r = all.map(function (c) { const q = c.getBoundingClientRect(); return { n: Number(c.dataset.number), top: q.top, end: q.bottom, w: q.width, left: q.left, has: !c.querySelector("svg") }; }); const go = document.querySelector("#card .Gate-btn.is-gold").getBoundingClientRect(), walk = document.querySelector(".Og-walk").getBoundingClientRect(), c = document.getElementById("card").getBoundingClientRect(); return JSON.stringify({ first: r[0].n, count: r.length, wide: r[0].w, row: r.filter(function (q) { return Math.abs(q.top - r[0].top) < 2; }).length, sight: r.filter(function (q) { return q.end > top && q.top < end; }), next: r.filter(function (q) { return q.top >= end && q.top < end + (end - top) * 0.8; }), loaded: r.filter(function (q) { return q.has; }).length, room: (end - top) / innerHeight, go: [go.top, go.bottom, go.left, go.right], walk: [walk.top, walk.bottom], card: [c.left, c.top, c.right, c.bottom] }); })(document.querySelector(".Og-list"), Array.from(document.querySelectorAll(".Og")))')); };
    const calm = async function () { await sleep(150); let r = await seen(); for (let i = 0; i < 60 && !r.sight.concat(r.next).every(function (c) { return c.has; }); i++) { await sleep(60); r = await seen(); } await sleep(350); return seen(); };
    const scroll = function (y) { return b.eval('(function (l) { (l.scrollHeight > l.clientHeight + 1 && getComputedStyle(l).overflowY === "auto" ? l : document.getElementById("gate")).scrollBy(0, ' + y + '); })(document.querySelector(".Og-list"));0'); };
    const sizes = function () { return Array.from(new Set(b.asked.map(function (u) { return (/og-\d+\?img-width=(\d+)/.exec(u) || [])[1]; }).filter(Boolean))).join(); };
    try {
        await b.here(); await b.dev({ does: 'check', on: true }); await b.login('holder.one'); await w.prove(ALL);
        await test('200 whales: the whole window is for them, and only what is in sight and the next rows are fetched', async function () {
            const r = await calm(); assert.strictEqual(r.count, 200); assert.strictEqual(r.first, 30, 'without a whale of your own yet they are in order');
            assert.ok(r.sight.every(function (c) { return c.has; }) && r.next.length && r.next.every(function (c) { return c.has; }), 'in sight ' + r.sight.length + ', next ' + r.next.length + ', loaded ' + r.loaded);
            assert.ok(r.loaded < 100, r.loaded + ' of 200'); assert.strictEqual(sizes(), '200', 'the smallest that is sharp');
        });
        await w.pick(MINE); await b.name('Collector'); await b.inside(MINE);
        await b.menu(); await b.push('Choose my whale'); await b.says('Choose your whale');
        for (const s of [[1280, 720, 1, 5], [1536, 730, 1.25, 6], [1920, 950, 1, 8], [900, 640, 1, 3]]) await test('200 whales: on a computer with ' + s[0] + ' x ' + s[1], async function () {
            await b.size(s[0], s[1], s[2], false); const r = await calm(), at = JSON.stringify(Object.assign({}, r, { sight: r.sight.length, next: r.next.length }));
            assert.strictEqual(r.first, MINE, 'the one you walk with comes first'); assert.ok(r.row >= s[3], at); assert.ok(r.wide >= 145, at); assert.ok(r.room > 0.5, at);
            assert.ok(r.card[2] - r.card[0] > Math.min(1690, s[0] - 40) && r.card[3] <= s[1] && r.go[1] <= s[1] && r.go[0] > 0 && r.walk[1] <= r.go[0], at);
            assert.ok(r.sight.every(function (c) { return c.has; }) && r.next.every(function (c) { return c.has; }), at);
        });
        await test('200 whales: scrolling through all of them, the next rows are there before you are', async function () {
            await b.size(1280, 720, 1, false); await calm(); let late = 0, steps = 0;
            for (; steps < 60; steps++) { await scroll(160); const r = await seen(); late += r.sight.filter(function (c) { return !c.has; }).length; await sleep(90); if (r.sight.some(function (c) { return c.n === 30 + 199 * 49; })) break; }
            assert.ok(steps < 60 && steps > 10, steps + ' steps'); assert.ok(late <= 5, late + ' came too late');        /* 1800 pixels a second, and these pictures are big ones */
            assert.strictEqual((await calm()).loaded, 200);
        });
        await test('200 whales: far down at once, what you see there comes first', async function () {
            await b.here(); await b.inside(MINE); await b.menu(); await b.push('Choose my whale'); await b.wait('document.querySelectorAll(".Og").length === 200', '200 cards');
            await scroll(4000); const r = await calm(); assert.ok(r.sight.every(function (c) { return c.has; }) && r.loaded < 130, r.loaded + ' loaded');
            await b.write('find-whale', '97'); assert.strictEqual(await w.whales(), '#9732 #9781'); await b.wait('!document.querySelector(".Og:not([hidden]) svg")', 'the pictures of what you look for'); await b.write('find-whale', '');
        });
        for (const s of [[390, 760, 3, 2], [412, 780, 2.625, 2], [320, 560, 2, 2], [844, 330, 3, 3]]) await test('200 whales: on a phone with ' + s[0] + ' x ' + s[1] + ' it takes the whole screen', async function () {
            await b.size(s[0], s[1], s[2], true); await b.eval('document.getElementById("gate").scrollTop = 0; document.querySelector(".Og-list").scrollTop = 0;0'); const r = await calm(), at = JSON.stringify(Object.assign({}, r, { sight: r.sight.length, next: r.next.length }));
            assert.strictEqual(r.first, MINE); assert.ok(r.row >= s[3] && r.wide >= 118, at); assert.ok(r.card[0] <= 0 && r.card[2] >= s[0] && r.card[1] <= 0 && r.card[3] >= s[1] - 1, at);
            assert.ok(r.sight[0].top < s[1] * (s[1] < 600 ? 0.6 : 0.45), 'the first cards are in sight at once, from ' + r.sight[0].top + ' ' + at); assert.ok(r.go[0] > 0 && r.go[1] <= s[1] && r.go[3] <= s[0] && r.walk[0] >= 0 && r.walk[1] <= s[1], 'the whale and the button are always in sight ' + at);
            assert.strictEqual(await b.eval('(function (t) { const r = t.getBoundingClientRect(); return !r.width || t.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) && t.contains(document.elementFromPoint(r.left + 40, r.top + r.height / 2)); })(document.querySelector("#card h2"))'), true, 'nothing lies on the title');
            for (let i = 0; i < 6; i++) { await scroll(s[1] / 3); await sleep(90); const q = await seen(); assert.ok(q.sight.every(function (c) { return c.has; }), 'after ' + i); assert.ok(q.go[0] > 0 && q.go[1] <= s[1] && q.walk[0] >= 0, 'the button stays ' + JSON.stringify(q.go)); }
        });
        await test('200 whales: a tap far down, and you walk with that one', async function () {
            await b.size(390, 760, 3, true); await w.pick(30 + 150 * 49); await b.inside(30 + 150 * 49); assert.strictEqual(await b.card(), ''); assert.deepStrictEqual(b.errors, []);
        });
    } finally { await b.close(); }
}

/* the same player later: more whales, more wallets, and what can be in the way */
async function wallets(at) {
    const b = await visitor(at.base), w = walleter(b);
    try {
        await b.here(); await b.dev({ does: 'check', on: true }); await b.login('holder.one'); await w.prove(THREE); await w.pick(5714); await b.name('Tidewalker'); await b.inside(5714);
        await test('checks: in your profile you choose among your own whales, and nothing says “not verified”', async function () {
            const menu = await b.menu(); assert.match(menu, /You walk with whale #5714\./); assert.doesNotMatch(menu, /not verified|0x/);
            await b.push('Choose my whale'); await b.says('Choose your whale');
            assert.strictEqual(await b.eval('document.querySelector(".Og[aria-pressed=true]").dataset.number'), '5714');
            await w.pick(7790); await b.inside(7790); assert.strictEqual(await b.card(), ''); assert.strictEqual(await b.tag(), 'Tidewalker');
        });
        await test('choose: a tap on a card gives it the gold border and shows its pixel whale walking', async function () {
            const pressed = function () { return b.eval('Array.from(document.querySelectorAll(".Og[aria-pressed=true]")).map(function (e) { return e.dataset.number; }).join()'); };
            const drawn = function () { return b.eval('(function (c) { return Array.from(c.getContext("2d").getImageData(0, 0, c.width, c.height).data).reduce(function (s, v, i) { return (s * 31 + v * (i % 97 + 1)) % 1000003; }, 7); })(document.querySelector(".Og-walk canvas"))'); };
            await b.menu(); await b.push('Choose my whale'); await b.says('You’ll walk as this one');
            assert.strictEqual(await pressed(), '7790', 'it begins with the one you have');
            assert.match(await b.eval('document.querySelector(".Og[data-number=\\"7790\\"]").innerText'), /Current/); assert.strictEqual(await b.eval('document.querySelectorAll(".Og-current").length'), 1);
            await b.asks(); await w.tap(4203); assert.strictEqual(await pressed(), '4203'); await b.wait('document.querySelector(".Og-walk").innerText.includes("#4203")', 'its name'); await b.wait('!document.querySelector(".Og-walk.is-coming")', 'its pixel whale');
            assert.strictEqual(await b.eval('getComputedStyle(document.querySelector(".Og[aria-pressed=true]")).borderTopColor'), await b.eval('(function () { const e = document.createElement("i"); e.style.color = "var(--gold)"; document.getElementById("card").append(e); const c = getComputedStyle(e).color; e.remove(); return c; })()'));
            const one = await drawn(); await sleep(260); assert.notStrictEqual(await drawn(), one, 'it walks');
            assert.strictEqual(await b.asks(), '', 'just looking tells the server nothing'); assert.strictEqual(await b.eval('World.number'), 7790);
            await w.tap(7790); await b.push('Walk with this whale'); assert.strictEqual(await b.card(), ''); assert.strictEqual(await b.asks(), '', 'you walk with that one already');
        });
        await test('choose: four cards side by side on a computer, two on a phone', async function () {
            await b.dev({ does: 'whales', wallet: THREE, whales: [1, 2, 3, 4, 5, 7790] }); await b.dev({ does: 'clock', add: 2 * MINUTE }); await b.menu(); await b.push('Choose my whale'); await b.wait('document.querySelectorAll(".Og").length === 6', 'six cards');
            const row = function () { return b.eval('(function (all) { return all.filter(function (e) { return Math.abs(e.getBoundingClientRect().top - all[0].getBoundingClientRect().top) < 2; }).length; })(Array.from(document.querySelectorAll(".Og")))'); };
            try { for (const s of [[1280, 720, 4], [1000, 640, 4], [390, 700, 2], [320, 560, 2]]) { await b.size(s[0], s[1], 1, s[2] === 2); await sleep(120); assert.strictEqual(await row(), s[2], s.join()); } } finally { await b.size(1280, 720, 1, false); }
            await b.push('Back to the square');
        });
        await test('choose: next time the page knows where the pictures are, and asks nobody for it', async function () {
            const list = await b.eval('localStorage.getItem("ssow-world:og")'); assert.match(list, /"4203":"og-4203"/);
            b.asked.length = 0; await b.here(); await b.inside(7790); await b.menu(); await b.push('Choose my whale'); await b.wait('document.querySelectorAll(".Og img").length > 2', 'the pictures');
            assert.deepStrictEqual(b.asked.filter(function (u) { return u.includes(OG); }), []); await b.push('Back to the square');
        });
        await test('checks: a whale that you have just bought is there, and one that you have sold is gone', async function () {
            await b.dev({ does: 'whales', wallet: THREE, whales: [4203, 7790, 9001] }); await b.dev({ does: 'clock', add: 2 * MINUTE });
            await b.menu(); await b.push('Choose my whale'); await b.wait('document.getElementById("card").innerText.includes("#9001")', 'the new one'); assert.strictEqual(await w.whales(), '#7790 #4203 #9001', 'yours first');
            await b.dev({ does: 'whales', wallet: THREE, whales: [4203, 9001] }); await b.dev({ does: 'clock', add: 61 * MINUTE });
            await b.eval('World.gate.beat()'); await b.says('#7790 isn’t in your checked wallets'); assert.strictEqual(await b.where(), '0 false', 'nobody walks with a whale that is sold');
            await w.pick(9001); await b.inside(9001);
        });
        await test('checks: when the list of whales is old it says so, until it no longer is', async function () {
            const NOTE = 'New trades can take longer to show right now.';
            await b.menu(); await b.push('Choose my whale'); await b.says('Choose your whale'); await sleep(400); assert.ok(!(await b.card()).includes(NOTE)); await b.push('Back to the square');
            await b.dev({ does: 'indexer', hours: 41 }); await b.dev({ does: 'clock', add: 6 * MINUTE }); await b.menu(); await b.push('Choose my whale'); await b.says(NOTE); assert.strictEqual(await w.whales(), '#9001 #4203');
            await b.push('Add another wallet'); await b.dev({ does: 'whales', wallet: NONE, whales: [] }); await w.paste(NONE); await b.says('There is no OG whale in this wallet right now. Is it in another one? ' + NOTE); await b.push('Back to the square');
            await b.dev({ does: 'indexer' }); await b.dev({ does: 'clock', add: 6 * MINUTE }); await b.menu(); await b.push('Choose my whale'); await b.wait('!document.getElementById("card").innerText.includes(' + JSON.stringify(NOTE) + ')', 'the note goes'); await b.push('Back to the square');
        });
        await test('checks: another wallet, all wallets at a glance, and one that goes again', async function () {
            await b.menu(); await b.push('Choose my whale'); await b.push('Add another wallet'); await b.asks(); await w.prove(ONE); assert.strictEqual(await w.whales(), '#9001 #4203 #8541');
            assert.strictEqual(await b.asks(), 'wallet_code wallet_check', 'the whales came with the check, so nobody has to look once more');
            await b.push('My wallets'); const card = await b.says('Your wallets');
            assert.match(card, /0x1a1a…1a1a 2 OG whales/); assert.match(card, /0x2b2b…2b2b 1 OG whale\b/); assert.match(card, /Nobody else/);
            await b.push('Remove'); assert.doesNotMatch(await b.asks(), /wallet_drop/, 'it asks first');
            await b.push('Really remove it?'); await b.says('#9001 isn’t in your checked wallets'); assert.strictEqual(await w.whales(), '#8541');
            await w.pick(8541); await b.inside(8541);
            await b.menu(); await b.push('My wallets'); assert.doesNotMatch(await b.says('Your wallets'), /0x1a1a/); await b.push('Back to the square'); assert.strictEqual(await b.card(), '');
        });
        await test('checks: somebody with very many whales finds one by its number, and only the pictures in sight are fetched', async function () {
            await b.menu(); await b.push('Choose my whale'); await b.push('Add another wallet'); await w.prove(MANY);
            assert.strictEqual((await w.whales()).split(' ').length, 65); await sleep(700);
            assert.ok(await b.eval('document.querySelectorAll(".Og :is(img, canvas)").length') < 62, 'not all of them');
            await b.write('find-whale', '#24'); assert.strictEqual(await w.whales(), '#248 #2431');
            await b.eval('document.getElementById("find-whale").focus();0'); const sound = await b.eval('document.getElementById("mute").title'); await b.press('KeyP', 30); await b.press('KeyM', 30); assert.deepStrictEqual(await b.eval('[document.getElementById("menu").hidden, document.getElementById("mute").title]'), [true, sound], 'P and M are only letters here');
            await b.write('find-whale', '7'); assert.strictEqual(await w.whales(), '#729 #766'); await b.wait('document.querySelectorAll(".Og:not([hidden]) :is(img, canvas)").length === 2', 'their pictures');
            await b.write('find-whale', '77'); await b.says('None of your whales begins with 77'); await b.write('find-whale', '');
            await w.pick(100); await b.inside(100);
        });
        await test('checks: “Go on with” a wallet whose check has worked in the meantime leads to your whales', async function () {
            await b.menu(); await b.push('Choose my whale'); await b.push('Add another wallet'); await w.paste(THREE); await b.says(BIO); await w.bio(THREE, await w.code());
            /* the answer is there, but the page gets it later */
            await b.eval('(function (real) { window.fetch = function (u, o) { if (u !== "/gate") return real(u, o); window.fetch = real; return real(u, o).then(function (r) { return new Promise(function (ok) { window.hand = function () { ok(r); }; }); }); }; })(window.fetch);0');
            await b.push('Check'); await b.wait('!!window.hand', 'the answer'); await b.push('Another wallet'); await b.says(YOURS);
            await b.eval('window.hand(); new Promise(function (ok) { setTimeout(ok, 150); })'); await b.push('Go on with 0x1a1a…1a1a');
            await b.says('It worked! You can take the code out of your bio now.'); assert.match(await w.whales(), /^#100 .*#4203/); await b.push('Back to the square');
            await b.gate({ action: 'wallet_drop', key: await b.key(), wallet: THREE });
        });
        await test('checks: without a profile at OpenSea it says what to do', async function () {
            await b.menu(); await b.push('Choose my whale'); await b.push('Add another wallet'); await b.dev({ does: 'indexer', down: true }); await w.paste(NO_PROFILE); await b.says(BIO); await b.dev({ does: 'indexer' }); await b.push('Check'); assert.ok(!(await b.says('has no profile at OpenSea yet')).includes('We keep'), 'nobody has to wait for that');
            assert.match(await w.button(), /^Check again in \d+ s true$/); await b.eval(BACK); assert.strictEqual(await w.button(), 'Check false', 'whoever comes back from OpenSea can check at once');
        });
        await test('checks: when OpenSea doesn’t answer the code stays good', async function () {
            const code = await w.code(); await w.bio(NO_PROFILE, code); await b.dev({ does: 'opensea', down: true });
            await b.push('Check'); await b.says('OpenSea doesn’t answer right now. We keep trying for you.'); assert.strictEqual(await w.code(), code); await b.dev({ does: 'opensea' });
            await b.push('Another wallet'); await b.push('Back to the square'); await b.menu(); await b.push('Choose my whale'); await b.push('Go on with 0x5e5e…5e5e'); assert.strictEqual(await w.code(), code, 'and it isn’t lost when you look at something else');
        });
        await test('checks: when nobody knows the whales of a wallet right now, you can look again', async function () {
            await b.dev({ does: 'indexer', down: true }); await b.push('Check'); await b.says('We couldn’t look into 0x5e5e…5e5e yet'); assert.doesNotMatch(await b.card(), /Nobody could/);
            await b.push('Look again'); await b.says('Nobody could look right now. Please try again in a few minutes.');
            await b.dev({ does: 'indexer' }); await b.dev({ does: 'clock', add: MINUTE }); await b.push('Look again'); await b.wait('document.getElementById("card").innerText.includes("#2804")', 'its whale'); assert.doesNotMatch(await b.card(), /couldn’t look|Nobody could/);
            await b.push('Back to the square');
        });
        await test('checks: a wallet that is private at OpenSea: it says where to change that', async function () {
            await b.menu(); await b.push('Choose my whale'); await b.push('Add another wallet'); await w.paste(PRIVATE); await b.says(BIO); await w.bio(PRIVATE, await w.code()); await b.push('Check');
            const card = await b.says('OpenSea doesn’t show that this wallet belongs to your profile'); assert.match(card, /Settings, Linked Wallets/); assert.ok(!card.includes('We keep'));
            await b.push('Another wallet'); await b.push('Back to the square');
        });
        await test('checks: “Go on with” a code that is over in the meantime offers a new one', async function () {
            await b.menu(); await b.push('Choose my whale'); await b.dev({ does: 'clock', add: 16 * MINUTE }); await b.eval('World.gate.beat()'); await b.push('Go on with 0x6f6f…6f6f'); await b.says('This code is over');
            await b.push('Get a new code'); await b.says(BIO); await b.push('Another wallet'); await b.push('Back to the square');
        });
        await test('checks: what you have closed stays closed, also when its code is over in the meantime', async function () {
            await b.dev({ does: 'whales', wallet: NONE, whales: [77] }); await b.menu(); await b.push('My wallets'); await b.push('Add another wallet'); await w.paste(NONE); await b.says(BIO); await b.push('Back to the square');
            await b.dev({ does: 'clock', add: 16 * MINUTE }); await b.eval('World.gate.beat()'); await sleep(1300); assert.strictEqual(await b.card(), '');
        });
        await test('checks: after fifteen minutes the code is over, and there is a new one', async function () {
            await b.menu(); await b.push('My wallets'); await b.push('Add another wallet'); await w.paste(NONE); await b.says(BIO); const code = await w.code();
            await b.dev({ does: 'clock', add: 16 * MINUTE }); await b.push('Check'); await b.says('This code is over'); assert.strictEqual(await b.eval('!!document.getElementById("code")'), false);
            await b.push('Get a new code'); await b.says(BIO); assert.notStrictEqual(await w.code(), code);
        });
        await test('checks: when the switch goes off, you type your number as before, and back on it says why you are out', async function () {
            await b.dev({ does: 'check', on: false }); await b.push('Check'); await b.says('Type the number of your OG whale');
            await b.whale(4203); await b.inside(4203); assert.match(await b.menu(), /#4203 \(not verified\)/); await b.eval('document.getElementById("who").click();0');
            await b.dev({ does: 'check', on: true }); await b.eval('World.gate.beat()'); await b.says('#4203 isn’t in your checked wallets'); assert.strictEqual(await b.where(), '0 false');
            assert.ok((await b.kept()).includes('ssow-world:og'), 'the places of the pictures');
            /* also those that are still on their way when you sign out */
            await b.eval('window.slow = window.WhaleArt.ask; window.WhaleArt.ask = function () { const all = arguments; return new Promise(function (ok) { setTimeout(ok, 3000); }).then(function () { return window.slow.apply(null, all); }); }; window.OgArt.find(2076).then(function () { window.came = true; }); 0');
            await b.push('Sign out'); await b.says(OPEN); assert.deepStrictEqual(await b.kept(), []);
            for (let n = 0; n < 60 && !await b.eval('window.came === true'); n++) await new Promise(function (ok) { setTimeout(ok, 100); });
            assert.strictEqual(await b.eval('window.came'), true); assert.deepStrictEqual(await b.kept(), [], 'nothing comes back later'); await b.eval('window.WhaleArt.ask = window.slow; 0');
            await b.dev({ does: 'check', on: false }); await b.login('holder.two'); await b.says('Type the number of your OG whale');
            /* nor the number you were just typing */
            await b.eval('(function (f) { f.value = "4203"; f.dispatchEvent(new Event("input", { bubbles: true })); Array.from(document.querySelectorAll("#card button")).find(function (x) { return x.textContent === "Sign out"; }).click(); })(document.getElementById("my-whale"));0');
            await b.says(OPEN); await sleep(1200); assert.deepStrictEqual(await b.kept(), [], 'a whale typed just before signing out');
            await b.login('holder.two'); await b.whale(5714); await b.name('Second'); await b.inside(5714);
            await b.dev({ does: 'check', on: true }); await b.eval('World.gate.beat()'); assert.match(await b.says(YOURS), /Only checked whales can come in now\. #5714 isn’t checked yet/);
        });
        await test('checks: “no whale in there” and “nobody knows” are two things, and you can look again after both', async function () {
            const EMPTY = 'There is no OG whale in your wallets right now.';
            await b.dev({ does: 'whales', wallet: NONE, whales: [77] }); await b.dev({ does: 'indexer', down: true }); await w.prove(NONE);
            const card = await b.says('We couldn’t look into 0x4d4d…4d4d yet'); assert.ok(!card.includes(EMPTY), card); assert.strictEqual(await w.whales(), '');
            await b.dev({ does: 'indexer' }); await b.dev({ does: 'whales', wallet: NONE, whales: [] }); await b.dev({ does: 'clock', add: MINUTE });
            await b.push('Look again'); assert.doesNotMatch(await b.says(EMPTY), /couldn’t look/); await b.says('We have just looked. A new whale can take a while to show up here.');
            await b.dev({ does: 'whales', wallet: NONE, whales: [77] }); await b.dev({ does: 'clock', add: 2 * MINUTE });
            await b.push('Look again'); await b.wait('document.getElementById("card").innerText.includes("#77")', 'the new whale'); assert.doesNotMatch(await b.card(), /There is no OG whale|just looked/);
            await b.push('My wallets'); await b.push('Remove'); await b.push('Really remove it?'); await b.says(YOURS);
        });
        await test('checks: the buttons of the test panel turn the switch too, and let OpenSea fall silent', async function () {
            const panel = async function (text, note) { await b.eval('document.getElementById("test-panel").hidden && document.getElementById("test").click();0'); await b.push(text); await b.wait('document.getElementById("test-note").textContent.includes(' + JSON.stringify(note) + ')', note); };
            await panel('Typed numbers', 'Typed numbers count'); await b.here(); await b.inside(5714);
            await panel('Only checked whales', 'Only checked whales count'); await b.says(YOURS);
            await panel('OpenSea doesn’t answer', 'OpenSea doesn’t answer now'); await w.paste(MANY); await b.says(BIO); await b.push('Check'); await b.says('OpenSea doesn’t answer right now');
        });
        await test('checks: no errors', async function () { assert.deepStrictEqual(b.errors, []); });
    } finally { await b.close(); }
}

/* ---------- "still here", and signing out ---------- */

/* the clock of the page can jump ahead (window.skip, in ms), its timers look at it all the time, and window.unseen: nobody looks at this tab */
const CLOCK = '(function () { const every = window.setInterval, now = performance.now.bind(performance); window.skip = 0; performance.now = function () { return now() + window.skip; }; window.setInterval = function (f, ms) { return every(f, ms === 10000 || ms === 1000 ? 40 : ms); }; Object.defineProperty(document, "hidden", { configurable: true, get: function () { return !!window.unseen; } }); })();';

async function places(at) {
    const b = await visitor(at.base), over = async function (key) { return (await b.gate({ action: 'name', key: key, name: '' })).why === 'signed_out'; };
    try {
        await b.here(); await b.login('holder.one'); await b.whale(5714); await b.name('Biggie'); await b.inside(5714);
        await test('places: every five minutes the gate hears that you are still here, but not from a tab that nobody looks at', async function () {
            const clock = await b.send('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK }), after = async function (minutes) { await b.eval('window.skip += ' + minutes * MINUTE + ';0'); await sleep(250); return b.asks(); };
            await b.here(); await b.inside(5714); await b.asks();
            assert.deepStrictEqual([await after(0), await after(4.9), await after(0.2), await after(1)], ['', '', 'beat', '']);
            await b.hold(-1); assert.deepStrictEqual([await after(4.1), await after(0.5), await after(0.6)], ['beat', '', 'beat'], 'without internet it tries again after a minute');
            await b.hold(0); assert.strictEqual(await after(1.1), 'beat');
            await b.eval('window.unseen = true;0'); assert.strictEqual(await after(30), '');
            await b.eval('window.unseen = false; document.dispatchEvent(new Event("visibilitychange"));0'); await sleep(250); assert.strictEqual(await b.asks(), 'beat');
            assert.strictEqual(await b.where(), '1 true');
            await b.send('Page.removeScriptToEvaluateOnNewDocument', clock); await b.here(); await b.inside(5714);
        });
        await test('places: signing out here leaves your other devices in', async function () {
            const key = await b.key(), other = await b.device('holder.one'); assert.ok(/^[0-9a-f]{64}$/.test(key) && other.key !== key);
            await b.menu(); await b.push('Sign out'); await b.says(OPEN);
            for (let i = 0; i < 40 && !await over(key); i++) await sleep(50);
            assert.deepStrictEqual([await over(key), await over(other.key), await b.key()], [true, false, null]);
            await b.login('holder.one'); await b.inside(5714);
        });
        await test('places: signing out on all devices waits for the answer; when none comes it says so, and you can try again', async function () {
            const key = await b.key(), other = await b.device('holder.one');
            await b.hold(-1); await b.menu(); await b.push('Sign out on all my devices'); await b.says('We can’t reach the town');
            assert.deepStrictEqual([await b.key(), await b.where()], [key, '1 true'], 'nothing has changed');
            await b.push('Back to the square'); assert.strictEqual(await b.card(), '');
            await b.menu(); await b.push('Sign out on all my devices'); await b.says('We can’t reach the town'); await b.hold(0);
            await b.push('Try again'); await b.says(OPEN);
            assert.deepStrictEqual([await over(key), await over(other.key), await b.key(), await b.where()], [true, true, null, '0 false']);
            await b.login('holder.one'); await b.inside(5714);
        });
        await test('places: an old tab doesn’t throw away the login of a newer one', async function () {
            const key = await b.key(), newer = (await b.device('holder.one')).key;
            await b.eval('localStorage.setItem("ssow-world:key", ' + JSON.stringify(newer) + ');0'); await b.gate({ action: 'sign_out', key: key });
            await b.eval('World.gate.beat()'); await b.says('Your visit is over'); assert.strictEqual(await b.key(), newer);
            await b.here(); await b.inside(5714);
        });
        await test('places: whoever signs out while the whale is on its way stays outside', async function () {
            await b.menu(); await b.push('Choose my whale'); await b.write('my-whale', '7790'); await b.picture(); await b.hold(400); await b.asks();
            await b.push('That’s my whale'); await b.wait('(sessionStorage.getItem("spy") || "").includes("enter")', 'the gate is asked');
            await b.menu(); await b.push('Sign out'); await b.says(OPEN); await sleep(1000); await b.hold(0);
            await b.eval('World.gate.beat()'); await sleep(100); assert.strictEqual(await b.asks(), 'enter sign_out');
            assert.match(await b.card(), /^The town square is open/); assert.strictEqual(await b.where(), '0 false');
        });
        await test('places: no errors', async function () { assert.deepStrictEqual(b.errors, []); });
    } finally { await b.close(); }
}

/* ---------- a phone, a frame, the real site ---------- */

async function phones(at) {
    const b = await visitor(at.base, { w: 390, h: 700, dpr: 3, phone: true, calm: true });
    /* the card is on the screen, or can be scrolled to its end; nothing sticks out at the sides; what a finger has to hit is big enough */
    const fits = async function (what) {
        for (const s of [[390, 700, 3], [320, 480, 2], [430, 850, 3], [844, 330, 3], [667, 300, 2]]) {
            await b.size(s[0], s[1], s[2], true); await sleep(30); await b.settle();
            const r = JSON.parse(await b.eval('(function () { const g = document.getElementById("gate"), c = document.getElementById("card"), box = function (e) { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); }; g.scrollTop = 1e6; const end = box(c)[3]; const small = Array.from(c.querySelectorAll("button, a.Gate-btn, input")).filter(function (e) { return e.getClientRects().length && e.getBoundingClientRect().height < 47.5; }).concat(Array.from(c.querySelectorAll(".Gate-small, .Gate-link, .Gate-lead, .Gate-note, .Gate-steps li, .Gate-ideas button, .Gate-wallets li")).filter(function (e) { return e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 16.5; })).map(function (e) { return e.innerText || e.id; }); g.scrollTop = 0; return JSON.stringify({ card: box(c), end: end, small: small, wide: g.scrollWidth, size: parseFloat(getComputedStyle(c.querySelector("input") || c).fontSize) }); })()'));
            assert.ok(r.card[0] >= 0 && r.card[2] <= s[0] && r.wide <= s[0], what + ' ' + s.join('x') + ': too wide, ' + JSON.stringify(r));
            assert.ok(r.end <= s[1] + 1, what + ' ' + s.join('x') + ': its end can’t be reached, ' + JSON.stringify(r));
            assert.deepStrictEqual(r.small, [], what + ' ' + s.join('x'));
            const f = await b.face(); if (f.title !== null) assert.ok(f.top >= f.title - 1, what + ' ' + s.join('x') + ': the title lies on the face of the whale, ' + JSON.stringify(f));
        }
        await b.size(390, 700, 3, true); await sleep(100);
    };
    try {
        await b.here();
        await test('phone: every card fits on every phone, up to the first steps in town', async function () {
            await b.says(OPEN); await fits('entrance');
            await b.push('How do I get verified?'); await b.says('How to get verified'); await fits('how to get verified');
            for (const w of [320, 360, 390]) {
                await b.size(w, 700, 2, true); await sleep(100);
                assert.strictEqual(await b.eval('(function (e) { return e ? e.innerText + " in " + e.getClientRects().length : "none"; })(document.querySelector("#card .Gate-steps b"))'), '#whale-wallet-verification in 1', w + ': the name of the channel stays in one piece');
            }
            await b.size(390, 700, 3, true); await b.push('Back');
            await b.login(null); await b.says('You pressed Cancel'); await fits('cancelled');
            await b.login('not.in.server'); await b.says('No holder role yet'); await fits('no role');
            await b.login('holder.one', 'Log in again'); await b.says('Which whale is yours?'); await b.write('my-whale', '8541'); await b.picture(); await fits('whale');
            const big = function (id) { return b.eval('parseFloat(getComputedStyle(document.getElementById("' + id + '")).fontSize)'); };
            assert.ok(await big('my-whale') >= 16, 'an iPhone zooms in on smaller letters');
            await b.push('That’s my whale'); await b.says('What’s your name?'); await b.picture(); await fits('first name');
            assert.ok(await big('name') >= 16);
        });
        await test('phone: the cards for checked wallets fit on every phone too', async function () {
            const w = walleter(b), big = function (id) { return b.eval('parseFloat(getComputedStyle(document.getElementById("' + id + '")).fontSize)'); };
            await b.push('Choose another whale'); await b.dev({ does: 'check', on: true }); await b.whale(8541); await b.says(YOURS); await fits('wallet'); assert.ok(await big('my-wallet') >= 16);
            await w.paste('deez.eth'); await b.says('It begins with 0x'); await fits('no wallet');
            await w.paste(MANY); await b.says(BIO); await fits('code');
            const real = await w.code(), widest = 'WhaleWorld-WWWW-MMMM';
            assert.strictEqual(await b.eval('document.querySelector("#card .Gate-steps b").innerText'), '0x3c3c…3c3c', 'the wallet stays in one piece');
            for (const s of [320, 360, 390]) {
                await b.size(s, 700, 2, true); await b.eval('document.getElementById("code").textContent = "' + widest + '";0'); await sleep(100);
                const r = JSON.parse(await b.eval('(function (e, c) { const t = document.createRange(); t.selectNodeContents(e); const a = t.getBoundingClientRect(), box = e.getBoundingClientRect(), copy = c.getBoundingClientRect(); return JSON.stringify({ text: [a.left, a.right], box: [box.left, box.right], lines: new Set(Array.from(t.getClientRects(), function (q) { return Math.round(q.top); })).size, copy: copy.left }); })(document.getElementById("code"), document.querySelector(".Gate-code button"))'));
                assert.ok(r.text[0] >= r.box[0] && r.text[1] <= r.box[1] && r.box[1] <= r.copy && r.lines <= 2, s + ': the whole code can be seen, ' + JSON.stringify(r));
            }
            await b.size(390, 700, 3, true); await b.eval('document.getElementById("code").textContent = "' + real + '";0');
            const clock = await b.send('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK }); await b.here(); await b.says(BIO);
            await b.push('Check'); await b.says(LOOKING); await fits('looking for the code');
            for (const s of [10, 20, 30]) { await b.eval('window.skip += ' + s * 1000 + ';0'); await sleep(250); }
            await b.says('The code still isn’t there'); await fits('not there'); await b.send('Page.removeScriptToEvaluateOnNewDocument', clock);
            await w.bio(MANY, await w.code()); await b.push('Check'); await b.says('Choose your whale'); await fits('many whales'); assert.ok(await big('find-whale') >= 16);
            await b.push('My wallets'); await b.says('Your wallets'); await b.push('Remove'); await fits('wallets');
            await b.dev({ does: 'check', on: false }); await b.here(); await b.says('What’s your name?');
        });
        await test('phone: in town the letters are big enough to read, and the buttons and sliders for a finger', async function () {
            await b.name('Bigger'); await b.inside(8541);
            for (const s of [[390, 700, 3], [320, 480, 2], [412, 780, 2.625], [844, 330, 3]]) {
                await b.size(s[0], s[1], s[2], true); await b.eval('document.getElementById("menu").hidden && document.getElementById("who").click();0'); await b.settle();
                const sizes = async function (what) { return JSON.parse(await b.eval('JSON.stringify(Array.from(document.querySelectorAll(' + JSON.stringify(what) + ')).filter(function (e) { return e.getClientRects().length; }).map(function (e) { const r = e.getBoundingClientRect(); return { what: e.id || e.innerText, w: r.width, h: r.height, left: r.left, right: r.right, letters: parseFloat(getComputedStyle(e).fontSize) }; }))')); };
                const text = await sizes('#menu p, #menu button'), buttons = await sizes('#menu button, .Zoom button'), at = s.join('x') + ' ';
                await b.eval('document.getElementById("mixer").click();0'); await b.settle();
                const sliders = await sizes('.Volume input'), labels = await sizes('.Volume'); assert.deepStrictEqual(await sizes('.Keys'), [], at + 'a phone has no keys');
                assert.ok(text.length > 4 && buttons.length > 4 && sliders.length === 2, at + [text.length, buttons.length, sliders.length]);
                assert.deepStrictEqual(text.concat(labels).filter(function (t) { return t.letters < 16.5; }), [], at + 'letters');
                assert.deepStrictEqual(buttons.filter(function (t) { return t.h < 47.5 || t.w < 47.5; }), [], at + 'buttons');
                assert.deepStrictEqual((await sizes('.Zoom button')).filter(function (t) { return t.h < 58 || t.w < 58; }), [], at + 'zoom');
                assert.deepStrictEqual(sliders.filter(function (t) { return t.h < 52 || t.w < 150; }), [], at + 'sliders');
                assert.deepStrictEqual((await sizes('.Bar button, .Zoom button, .Stick, .Volume input')).filter(function (t) { return t.left < 0 || t.right > s[0]; }), [], at + 'beside the screen');
                await b.eval('document.getElementById("mixer").click();0');
            }
            await b.size(390, 700, 3, true); await b.eval('document.getElementById("menu").hidden || document.getElementById("who").click();0');
        });
        await test('phone: while you change your name you see your whale and its tag above the card', async function () {
            await b.menu(); await b.push('Choose my whale'); await b.says('Choose your whale'); await fits('another whale'); await b.push('Back to the square');
            await b.menu(); await b.push('Change my name'); await b.says('Change your name'); await fits('name');
            for (const s of [[390, 700, 3], [430, 850, 3], [360, 640, 2], [1280, 720, 1]]) {
                await b.size(s[0], s[1], s[2], true);
                for (const v of ['far', 'normal', 'close']) {
                    await b.view(v); await sleep(450);
                    /* at the lower end of the town the camera can't go further: then only the feet are behind the card */
                    const r = JSON.parse(await b.eval('(function (s, c, t) { return JSON.stringify({ feet: Math.round(s.top + (World.me.y - c.y) * s.css), tag: Math.round(t.getBoundingClientRect().top), card: Math.round(document.getElementById("card").getBoundingClientRect().top) }); })(World.view.size, World.view.cam, document.querySelector(".Tag"))'));
                    assert.ok(r.tag >= 0 && (r.feet <= r.card + 12 || r.tag < 40), s.join('x') + ' ' + v + ': ' + JSON.stringify(r));
                }
            }
            await b.name('Mixer'); await b.wait('!document.getElementById("card").innerText.trim()'); assert.strictEqual(await b.tag(), 'Mixer');
        });
        await test('phone: no errors on the cards', async function () { assert.deepStrictEqual(b.errors, []); });
    } finally { await b.close(); }
}

/* ---------- the names above the whales, on a phone ---------- */

async function tags(at) {
    const b = await visitor(at.base, { w: 390, h: 700, dpr: 3, phone: true, calm: true });
    try {
        await b.here(); await b.login('holder.two'); await b.whale(8541); await b.name('Mixer'); await b.inside(8541); await sleep(700);
        await test('phone: the name tag stays the same size in every view, above the whale and off the door sign', async function () {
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
        await test('phone: when whales pass each other their names make room slowly, without jumping back and forth', async function () {
            await b.view('normal'); await friends([[-110, 4, 'Tita Tide'], [112, 9, 'Kuya Balyena'], [8, -6, 'Bubbles']]); await sleep(700);
            const r = JSON.parse(await b.eval('new Promise(function (ok) { const w = World.scene.whales.slice(1), x = w.map(function (one) { return one.x; }), tags = Array.from(document.querySelectorAll("#tags .Tag")), all = w.map(function () { return []; }), from = performance.now(); (function next(t) { const past = Math.max(0, t - from), k = Math.min(1, past / 3000); w[0].x = x[0] + 220 * k; w[1].x = x[1] - 220 * k;'
                + ' w.forEach(function (one, i) { const tag = tags.find(function (e) { return e.innerText.trim() === one.tag.name; }), m = /translate\\((-?\\d+)px, ?(-?\\d+)px/.exec(tag.style.transform), s = World.view.size, c = World.view.cam; if (tag.wasX !== undefined) all[i].push([t, m[1] - tag.wasX, m[2] - tag.wasY]); tag.wasX = s.left + (one.x - c.x) * s.css; tag.wasY = s.top + (one.y - one.up - one.whale.high - c.y) * s.css; });'
                + ' if (past < 4200) requestAnimationFrame(next); else ok(JSON.stringify(all)); })(from); })'));
            r.forEach(function (list, i) {
                let fast = 0, way = 0;
                list.forEach(function (p, n) { const q = list.slice(0, n).reverse().find(function (o) { return p[0] - o[0] >= 60; }); if (n) way += Math.hypot(p[1] - list[n - 1][1], p[2] - list[n - 1][2]); if (q) fast = Math.max(fast, Math.hypot(p[1] - q[1], p[2] - q[2]) / (p[0] - q[0])); });
                console.log('        name ' + (i + 1) + ': at most ' + Math.round(fast * 1000) + ' pixels a second, ' + Math.round(way) + ' pixels altogether, ' + list.length + ' pictures'); assert.ok(fast < 0.42, 'it jumps: ' + fast); assert.ok(way < 420, 'it dances: ' + way);
            });
        });
        await test('phone: in a big crowd too many names at one spot are not piled up, and no name lies on another', async function () {
            await friends(Array.from({ length: 24 }, function (_, i) { return [i % 5 * 3 - 6, i % 4 * 2 - 3, 'Whale friend ' + i]; })); await sleep(900);
            const all = (await boxes()).filter(function (x) { return x.o === 1; });
            assert.ok(all.length >= 4 && all.length < 12, 'you see ' + all.length); assert.ok(all.some(function (x) { return x.name === 'Mixer'; }), 'yours is there');
            all.forEach(function (p, i) { all.slice(i + 1).forEach(function (q) { assert.ok(p.r <= q.l || q.r <= p.l || p.b <= q.t || q.b <= p.t, p.name + ' lies on ' + q.name); }); });
            await friends([]);
        });
        await test('phone: on your way back in there is no title, and the camera waits where your whale will stand; the title comes when something is in the way', async function () {
            await b.view('normal'); await b.hold(700); await b.here(); await b.says('on its way'); await b.settle();
            assert.strictEqual((await b.face()).title, null); assert.strictEqual(await b.eval('World.scene.eye.x + " " + World.scene.eye.y'), await b.eval('WorldMap.start.x + " " + WorldMap.start.y'));
            await b.inside(8541); await b.hold(-1); await b.here(); await b.says('No connection'); await b.settle();
            const f = await b.face(); assert.ok(f.title !== null && f.top >= f.title - 1 && f.top < f.title + 200, JSON.stringify(f));
            await b.hold(0); await b.push('Try again'); await b.inside(8541);
        });
        await test('phone: no errors', async function () { assert.deepStrictEqual(b.errors, []); });
    } finally { await b.close(); }
}

async function others(at) {
    const b = await visitor(at.base);
    try {
        await b.here(); await b.says(OPEN);
        await test('entrance: from the first picture on the whale of the fountain looks out between the title and the card, and stays there for a while', async function () {
            await b.here(); await b.settle(); const first = await b.face(), at = async function () { return JSON.stringify(await b.eval('JSON.stringify(World.view.cam)')); }, cam = await at();
            assert.ok(first.top >= first.title && first.bottom <= first.card, JSON.stringify(first)); assert.ok(first.left > 300 && first.right < 980, JSON.stringify(first));
            await sleep(900); assert.strictEqual(await at(), cam, 'the camera moves right away');
        });
        await test('entrance: the title, the gold button and the text have the letters of our site, not those of a backup font', async function () {
            const have = []; for (const s of ['.Gate-title', '#card .is-gold', '#card .Gate-lead']) have.push(await b.letters(s));
            assert.match(have.join(' | '), /^Lilita One \| Lilita One \| Nunito( \w+)?$/, 'is there a copy of them here? node tools/world-pictures.js --fonts');
        });
        await test('frame: inside another page there is only a link, and no way to log in', async function () {
            await b.send('Page.navigate', { url: at.base + 'world/world.css' }); await sleep(300);          /* any other page */
            const r = JSON.parse(await b.eval('new Promise(function (ok) { const f = document.createElement("iframe"); f.style.cssText = "width:900px;height:600px"; f.src = "/world/"; f.onload = function () { setTimeout(function () { ok(JSON.stringify([f.contentDocument.getElementById("card").innerText.replace(/\\s+/g, " ").trim(), Array.from(f.contentDocument.querySelectorAll("#card button")).length, f.contentDocument.querySelector("#card a").target])); }, 800); }; document.body.append(f); })'));
            assert.match(r[0], /Open Whale World/); assert.deepStrictEqual(r.slice(1), [0, '_top']);
        });
    } finally { await b.close(); }

    await B.serve();
    const c = await B.open({ w: 1280, h: 720, dpr: 1, flags: ['--host-resolver-rules=MAP whales.example 127.0.0.1'] });
    const until = async function (js) { for (let i = 0; i < 100; i++) { if (await c.eval(js).catch(function () { return false; })) return; await sleep(50); } throw new Error('not after 5 seconds: ' + js); };
    try {
        await c.send('Page.navigate', { url: B.site.away + 'world/' }); await until('!!document.querySelector("#card p")');
        await test('site: visitors get the entrance, no test panel, no way around the gate', async function () {
            assert.deepStrictEqual(c.errors, []);
            assert.ok((await c.eval('document.getElementById("card").innerText')).includes(OPEN));
            assert.strictEqual(await c.eval('typeof window.World + " " + !!document.getElementById("test") + " " + performance.getEntriesByType("resource").some(function (r) { return /try\\.js/.test(r.name); })'), 'undefined false false');
        });
        await test('site: the login asks the real server, and then goes to the real Discord', async function () {
            await c.eval('Array.from(document.querySelectorAll("#card button")).find(function (x) { return /Log in with Discord/.test(x.innerText); }).click();0');
            await until('location.host === "discord.com"');
            assert.ok(c.asked.includes(CLOUD), c.asked.join(' ')); assert.ok(c.asked.some(function (u) { return u.startsWith(LOGIN + '?client_id=1&state='); }), c.asked.join(' '));
            c.asked.forEach(function (u) { assert.match(u, /^https:\/\/(brinxceqiczxanmxvoph\.supabase\.co\/functions\/v1\/whale-world\?|discord\.com\/oauth2\/authorize\?|discord\.com\/favicon\.ico$|fonts\.googleapis\.com\/|fonts\.gstatic\.com\/)/); });
        });
    } finally { await c.close(); B.stop(); }
}

/* ---------- the way back from a game, see way-back.js ---------- */

const GAMES = ['game', 'orca-race', 'whale-race', 'whallion'], WITH = ['minigames', 'poker', 'whale-pool'].concat(GAMES);
async function back(at) {
    const SHOTS = process.env.WORLD_SHOTS;                                       /* a folder: then the last test leaves its pictures there */
    const b = await visitor(at.base), LINK = 'document.querySelector("main .Way-back a")';
    const page = async function (name) { await b.eval('window.old = true;0'); await b.send('Page.navigate', { url: at.base + name + '.html' }); await b.wait('!window.old', 'a new page'); await there(name); if (SHOTS && b.shot) await b.shot(name); };
    const there = async function (name) { await b.wait('location.pathname === "/' + name + '.html" && document.readyState === "complete"', 'the page ' + name); };
    const has = function () { return b.eval('!!' + LINK); };
    /* through the door, by its own sign */
    const door = async function (name) {
        await b.eval('(function (d) { Object.assign(World.me, { x: d.back.x, y: d.back.y }); })(World.town.doors.find(function (d) { return d.page === "' + name + '.html"; }));0');
        await b.wait('!document.getElementById("door").hidden && document.getElementById("enter").href.endsWith("/' + name + '.html")', 'the sign at the door'); await b.eval('document.getElementById("enter").click();0'); await there(name);
    };
    /* in front of which door the whale stands, once it is in town */
    const home = async function () { await b.wait('location.pathname === "/world/" && !!window.World', 'the town'); await b.inside(5714); return b.eval('(World.town.doors.find(function (d) { return d.back.x === World.me.x && d.back.y === World.me.y; }) || {}).page || "no door"'); };
    const answer = function (yes) { return b.eval('window.said = null; window.confirm = function (t) { window.said = t; return ' + yes + '; };0'); };
    try {
        await test('back: who does not come from the town sees every page as it was', async function () {
            for (const name of WITH) { await page(name); assert.strictEqual(await b.eval('!!document.querySelector(".Way-back") + " " + /Way-back/.test(document.head.innerHTML) + " " + /Whale World/.test(document.body.innerText)'), 'false false false', name); }
        });
        await b.here(); await b.login('holder.one'); await b.whale(5714); await b.name('Biggie'); await b.inside(5714);
        await test('back: from the page behind every door the button leads to the same door, logged in and with the same whale', async function () {
            const key = await b.key();
            for (const name of ['poker', 'minigames', 'whale-pool']) {
                await door(name); assert.ok(await has(), name + ': no button');
                assert.strictEqual(await b.eval(LINK + '.textContent'), 'Back to Whale World');
                await b.click('.Way-back a'); assert.strictEqual(await home(), name + '.html');
                assert.deepStrictEqual([await b.key(), await b.eval('document.getElementById("gate").hidden')], [key, true]);
            }
        });
        await test('back: it stays while you go from game to game, and leads to the door you went through', async function () {
            await door('minigames');
            for (const name of GAMES.concat('poker', 'whale-pool')) {
                await b.eval('document.querySelector(".Games a[href=\'' + name + '.html\']").click();0'); await there(name); assert.ok(await has(), name + ': no button');
                await b.eval('document.querySelector(".Crumbs a").click();0'); await there('minigames'); assert.ok(await has(), 'Minigames after ' + name);
            }
            await b.eval('document.querySelector(".Games a[href=\'whale-2048.html\']").click();0'); await there('whale-2048'); assert.ok(!await has(), 'Whale 2048 stays as it is');
            await b.eval('document.querySelector(".Crumbs a").click();0'); await there('minigames'); assert.ok(await has(), 'Minigames after Whale 2048');
            await b.click('.Way-back a'); assert.strictEqual(await home(), 'minigames.html');
        });
        await test('back: once you are in town again, the pages are as they were, also after the back button of the browser', async function () {
            await page('minigames'); assert.ok(!await has());
            await b.here(); await b.inside(5714); await door('poker'); assert.ok(await has());
            await b.eval('history.back();0'); await home(); await page('poker'); assert.ok(!await has());
        });
        await test('back: in the middle of poker it asks first, before and after it doesn’t', async function () {
            await b.here(); await b.inside(5714); await door('poker'); await b.wait('!!window.PokerTable', 'the table');
            await b.eval('document.getElementById("deal").click();0'); await b.wait('!document.getElementById("lounge").hidden', 'a game');
            await answer(false); await b.eval(LINK + '.click();0'); await sleep(200);
            assert.match(await b.eval('window.said + ""'), /^Leave the game\?\s+This practice game ends\.$/); assert.strictEqual(await b.eval('location.pathname + document.getElementById("lounge").hidden'), '/poker.htmlfalse');
            await b.eval('document.getElementById("room").hidden = false;0'); await answer(false); await b.eval(LINK + '.click();0');
            assert.match(await b.eval('window.said + ""'), /^Leave the game\?\s+The table goes on without you\. Its link brings you back\.$/);
            await b.eval('document.getElementById("room").hidden = true; document.getElementById("over").hidden = false;0'); await answer(false);
            await b.eval(LINK + '.addEventListener("click", function (e) { window.free = !e.defaultPrevented; e.preventDefault(); });' + LINK + '.click();0'); assert.strictEqual(await b.eval('window.said + " " + window.free'), 'null true', 'the game is over');
            await b.eval('document.getElementById("over").hidden = true;0'); await answer(true); await b.eval(LINK + '.click();0'); assert.strictEqual(await b.eval('/^Leave/.test(window.said) + " " + window.free'), 'true true');
        });
        await test('back: in the middle of pool it asks first, and the game is still saved when you come again', async function () {
            await b.here(); await b.inside(5714); await door('whale-pool'); await b.wait('!!window.WhalePoolGame', 'the table');
            await b.eval('document.getElementById("start").click();0'); await b.wait('!document.getElementById("game").hidden', 'a game');
            await answer(false); await b.eval(LINK + '.click();0'); await sleep(200);
            assert.match(await b.eval('window.said + ""'), /^Leave the game\?\s+It stays saved: Resume picks it up again\.$/); assert.strictEqual(await b.eval('location.pathname'), '/whale-pool.html');
            await answer(true); await b.eval(LINK + '.click();0'); assert.strictEqual(await home(), 'whale-pool.html');
            await door('whale-pool'); await b.wait('!document.getElementById("resume").hidden', 'Resume'); await b.click('.Way-back a'); await home();
        });
        await test('back: the button is at the top, big enough for a finger, and fits on a small phone and a computer', async function () {
            await door('minigames');
            for (const s of [[320, 568, true], [390, 844, true], [1280, 720, false]]) {
                await b.size(s[0], s[1], 1, s[2]);
                b.shot = async function (name) { await sleep(700); fs.writeFileSync(path.join(SHOTS, name + '-' + s[0] + '.png'), Buffer.from((await b.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
                for (const name of WITH) {
                    await page(name);
                    const r = JSON.parse(await b.eval('(function (r) { const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return JSON.stringify({ left: r.left, right: r.right, top: r.top, high: r.height, hit: hit === ' + LINK + ', lines: ' + LINK + '.getClientRects().length, wide: document.documentElement.scrollWidth, without: (function (w, n) { w.style.display = "none"; n = document.documentElement.scrollWidth; w.style.display = ""; return n; })(document.querySelector(".Way-back")), title: document.querySelector(".Intro").getBoundingClientRect().top }); })(' + LINK + '.getBoundingClientRect())')), what = name + ' ' + s[0] + ' ' + JSON.stringify(r);
                    assert.ok(r.high >= 48 && r.left >= 8 && r.right <= s[0] - 8 && r.top > 0 && r.top + r.high < s[1] / 2 && r.hit && r.title > 0 && r.wide === r.without, what);
                }
            }
            await b.size(1280, 720, 1);
        });
    } finally { await b.close(); }
}

(async function () {
    setTimeout(function () { console.log('FAIL  the tests take longer than 100 seconds'); process.exit(1); }, 100000).unref();
    const begin = Date.now();
    /* every group has a gate of its own: some turn its clock, or let its Discord fall silent */
    const run = async function (name, job) {
        if (group && group !== name) return;
        const gate = await Phone.gate({ quiet: true }), at = await site(gate);
        await job(at, gate).catch(function (e) { failed++; console.log('FAIL  ' + name + ' stopped: ' + e.message); });
        at.close(); await gate.stop();
    };
    await scan();
    await Promise.all([run('names', names), run('logins', logins), run('whales', whales), run('checks', checks), run('wallets', wallets), run('many', many), run('places', places), run('phones', phones), run('tags', tags), run('back', back), run('others', others)]);
    console.log('\n' + passed + ' passed, ' + failed + ' failed   (' + Math.round((Date.now() - begin) / 1000) + ' s)');
    setTimeout(function () { process.exit(failed ? 1 : 0); }, 1400);
})();
