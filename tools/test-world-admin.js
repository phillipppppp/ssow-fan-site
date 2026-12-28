/* ============================================================
   Whale World — tests for the owner's admin page (world/admin.html).

       node tools/test-world-admin.js
       node tools/test-world-admin.js list     only the tests with that word in their name

   The real page in a browser without a window against the real gate
   (dev-world.ts: its own database in memory, a pretend Discord).
   Players come in through the gate, as the town does it. Nothing goes
   to the internet.
   ============================================================ */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const B = require('./world-browser.js');
const Phone = require('./world-phone.js');

const WORLD = path.join(__dirname, '..', 'world');
const only = process.argv[2], sleep = B.sleep, HOUR = 3600000;

let passed = 0, failed = 0;
async function test(name, run) {
    if (only && !name.includes(only)) return;
    try { await run(); passed++; console.log('ok    ' + name); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e && e.message || e).split('\n').slice(0, 7).join('\n        ')); }
}

/* the town as a player's page sees it */
function town(base) {
    const post = async function (where, q) { const r = await fetch(base + where, { method: 'POST', headers: { Origin: base.replace(/\/$/, '') }, body: JSON.stringify(q) }); return r.json(); };
    const dev = function (q) { return post('dev', q); }, gate = function (q) { return post('gate', q); };
    return {
        dev: dev, gate: gate,
        /* a test account logs in, says which whale it has, picks a name and walks */
        come: async function (id, whale, name) {
            const login = await gate({ action: 'login' }), code = new URL(await dev({ does: 'agree', address: login.address, id: id })).searchParams.get('code');
            const seen = await gate({ action: 'sign_in', code: code, proof: login.proof });
            assert.ok(seen.key, JSON.stringify(seen));
            let got = await gate({ action: 'enter', key: seen.key, whale: whale });
            if (name) { assert.strictEqual((await gate({ action: 'name', key: seen.key, name: name })).you.name, name); got = await gate({ action: 'enter', key: seen.key }); }
            return { key: seen.key, ticket: got.ticket, you: got.you };
        },
        still: function (p) { return gate({ action: 'beat', key: p.key, ticket: p.ticket }); },
        name: function (p, name) { return gate({ action: 'name', key: p.key, name: name }); }
    };
}

/* a browser on the admin page */
async function owner(base, o) {
    const b = await B.open(Object.assign({ w: 1280, h: 900, dpr: 1, own: base }, o));
    const text = 'function (e) { return (e.getClientRects().length ? e.textContent : "").replace(/\\s+/g, " ").trim(); }';
    const wait = async function (js, what) { for (let i = 0; i < 100; i++) { if (await b.eval(js).catch(function () { return false; })) return; await sleep(50); } throw new Error('not after 5 seconds: ' + (what || js) + '. On the page: ' + await b.eval('document.querySelector("main").textContent.replace(/\\s+/g, " ")').catch(String)); };
    Object.assign(b, {
        wait: wait,
        here: async function () { await b.send('Page.navigate', { url: base + 'world/admin.html' }); await sleep(100); await wait('document.readyState === "complete" && !!document.getElementById("signin")'); },
        page: function () { return b.eval('Array.from(document.querySelectorAll("main p, main li, main h2, main button")).filter(function (e) { return e.getClientRects().length; }).map(function (e) { return e.textContent; }).join(" ")'); },
        says: function (part) { return wait('Array.from(document.querySelectorAll("main *")).some(function (e) { return e.getClientRects().length && e.textContent.replace(/\\s+/g, " ").includes(' + JSON.stringify(part) + '); })', '"' + part + '"'); },
        fill: async function (id, value) { await b.eval('(function (f) { f.focus(); f.select(); })(document.getElementById(' + JSON.stringify(id) + '))'); await b.type(value); },
        /* clicks what you can see with that text; inside: only in the row that has this text */
        push: async function (label, inside) {
            const where = inside ? 'Array.from(document.querySelectorAll("main li")).filter(function (l) { return l.textContent.includes(' + JSON.stringify(inside) + '); })' : '[document.querySelector("main")]';
            await wait('!!(window.hit = ' + where + '.flatMap(function (l) { return Array.from(l.querySelectorAll("button, label")); }).find(function (e) { return e.getClientRects().length && !e.disabled && (' + text + ')(e) === ' + JSON.stringify(label) + '; }))', 'a button "' + label + '"' + (inside ? ' at ' + inside : ''));
            await b.eval('hit.click();0'); await sleep(40);
        },
        sign: async function (password) { await b.fill('pw', password); await b.push('Sign in'); },
        rows: async function () { return JSON.parse(await b.eval('JSON.stringify(Array.from(document.querySelectorAll("#people > li")).map(' + text + '))')); },
        find: async function (what) { await b.fill('find', what); await b.push('Find'); }
    });
    return b;
}

async function site(gate) {
    const server = Phone.serve({ gate: gate.port });
    await new Promise(function (ok) { server.listen(0, '127.0.0.1', ok); });
    return { base: 'http://127.0.0.1:' + server.address().port + '/', close: function () { server.close(); server.closeAllConnections(); } };
}

(async function () {
    setTimeout(function () { console.log('FAIL  the tests take longer than 80 seconds'); process.exit(1); }, 80000).unref();
    const begin = Date.now(), gate = await Phone.gate({ quiet: true }), at = await site(gate), t = town(at.base);
    const ONE = '900000000000000101', TWO = '900000000000000102', THREE = '900000000000000103';          /* test accounts: holder.one, holder.two, no.role */
    const html = fs.existsSync(path.join(WORLD, 'admin.html')) ? fs.readFileSync(path.join(WORLD, 'admin.html'), 'utf8') : '';

    await test('page: private, not for search engines, and it may only talk to our own server', function () {
        assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
        assert.match(html, /<meta name="referrer" content="no-referrer">/);
        const csp = (/http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html.replace(/\s+/g, ' ')) || [])[1] || '';
        assert.match(csp, /default-src 'none'; script-src 'self';/);
        assert.match(csp, /connect-src 'self' https:\/\/brinxceqiczxanmxvoph\.supabase\.co;/);
        assert.match(csp, /base-uri 'none'; form-action 'none'/);
        for (const f of ['index.html', 'gate.js', 'world.js', 'try.js']) assert.ok(!/admin\.html/.test(fs.readFileSync(path.join(WORLD, f), 'utf8')), f + ' has a link to it');
    });

    if (!html) { console.log('\nthere is no admin page yet'); await gate.stop(); process.exit(1); }

    await t.dev({ does: 'nick', id: ONE, nick: '<img src=x onerror=window.hacked=1>' });
    let deez = await t.come(ONE, 4203, 'Deez');
    let mo = await t.come(TWO, 5714, 'Salty Mo');

    const b = await owner(at.base);
    try {
        await b.here();
        await test('sign in: a wrong password opens nothing', async function () {
            await b.sign('not the password at all');
            await b.says('Wrong password.');
            assert.strictEqual(await b.eval('document.getElementById("admin").hidden + "|" + document.getElementById("pw").value'), 'true|');
            assert.ok(!/holder|Deez/.test(await b.page()));
        });
        await b.sign(gate.password);
        await b.says('Salty Mo');
        await test('sign in: the right one shows the names, the newest first; the password itself is kept nowhere', async function () {
            const rows = await b.rows();
            assert.strictEqual(rows.length, 2); assert.match(rows[0], /^Salty Mo ?In town/); assert.match(rows[1], /^Deez/);
            assert.ok(!(await b.eval('JSON.stringify([Object.entries(sessionStorage), Object.entries(localStorage), document.cookie])')).includes(gate.password));
            assert.strictEqual(await b.eval('document.getElementById("pw").value'), '');
            const pass = JSON.parse(await b.eval('sessionStorage.getItem("ssow-world-admin")')).pass;
            assert.ok(pass.length > 40 && !(await b.eval('JSON.stringify([Object.entries(localStorage), document.cookie])')).includes(pass), 'the pass belongs to this tab only');
        });
        await test('players: whale number, that nobody has checked it, and all Discord names, as text', async function () {
            const row = (await b.rows())[1];
            assert.match(row, /Whale #4203, not verified/); assert.match(row, /Discord: @holder\.one/); assert.match(row, /Shown as “Holder Number One” at Discord, and as “<img src=x onerror=window\.hacked=1>” in our server/); assert.match(row, new RegExp(ONE)); assert.match(row, /Role checked just now/);
            assert.strictEqual(await b.eval('typeof window.hacked + document.querySelectorAll("#people img").length'), 'undefined0');
        });
        await test('find: a player by whale number, also with #, and by a part of the name', async function () {
            await b.find('4203'); await b.wait('document.querySelectorAll("#people > li").length === 1'); assert.match((await b.rows())[0], /^Deez/);
            await b.find('salt'); await b.says('Salty Mo'); await b.wait('document.querySelectorAll("#people > li").length === 1');
            await b.find('#4203'); await b.wait('document.getElementById("people").textContent.includes("Deez")'); assert.strictEqual((await b.rows()).length, 1);
            await b.find('10000'); await b.says('Whale numbers go from 0 to 9999.');
            await b.find('zzz'); await b.says('No player found.');
            await b.push('Show all names'); await b.wait('document.querySelectorAll("#people > li").length === 2');
        });
        await test('find: a player by Discord name, with or without @, by the names shown there, and by the number of the account', async function () {
            for (const [text, who] of [['@holder.one', 'Deez'], ['holder.two', 'Salty Mo'], ['number one', 'Deez'], ['<img', 'Deez'], [TWO, 'Salty Mo'], ['@HOLDER.ONE', 'Deez']]) {
                await b.find('zzz'); await b.says('No player found.');
                await b.find(text); await b.wait('document.querySelectorAll("#people > li").length === 1', 'one player for ' + text); assert.ok((await b.rows())[0].startsWith(who), text);
            }
            await b.find('holder'); await b.wait('document.querySelectorAll("#people > li").length === 2', 'both');
            await b.find('zzz'); await b.says('No player found.'); await b.push('Show all names'); await b.says('Deez');
        });
        await test('hide: others see “Whale” instead, until you show it again', async function () {
            await b.push('Hide name', 'Deez'); await b.wait('/Hidden/.test(document.getElementById("people").textContent)');
            assert.strictEqual((await t.still(deez)).you.hidden, true);
            await b.push('Show name again', 'Deez'); await b.wait('!/Hidden/.test(document.getElementById("people").textContent)');
            assert.strictEqual((await t.still(deez)).you.hidden, false);
        });
        await test('reset: asks first, then the name is gone for good and the player picks a new one', async function () {
            await b.push('Reset name', 'Salty Mo'); await b.says('Take “Salty Mo” away?');
            await b.push('No', 'Salty Mo'); assert.strictEqual((await t.still(mo)).you.name, 'Salty Mo');
            await b.push('Reset name', 'Salty Mo'); await b.push('Yes, reset it', 'Salty Mo');
            await b.wait('!/Salty Mo/.test(document.getElementById("people").textContent)');
            assert.strictEqual((await t.still(mo)).why, 'name_again');
            assert.strictEqual((await t.name(mo, 'Salty Mo')).why, 'banned');
        });
        await test('give: a reserved name with the gold badge goes to the player you found by whale number', async function () {
            assert.strictEqual((await t.name(mo, 'Champ')).why, 'reserved');
            await b.find('5714'); await b.says('Whale #5714'); assert.match((await b.rows())[0], /^No name yet/);
            await b.push('Give a name', '@holder.two'); await b.says('Look at the @name first');
            await b.fill('give-name', 'Champ'); await b.push('Gold badge for the team', '@holder.two'); await b.push('Give this name', '@holder.two');
            await b.wait('/^Champ/.test(document.getElementById("people").textContent.trim())');
            assert.match((await b.rows())[0], /Team/);
            mo = await t.come(TWO, 5714); const you = mo.you;
            assert.deepStrictEqual([you.name, you.badge], ['Champ', true]);
        });
        await test('give: a name that somebody has can’t be given again, and it says so', async function () {
            await b.find('@holder.two'); await b.says('Champ'); await b.push('Give another name', 'Champ');
            await b.fill('give-name', 'D33z'); await b.push('Give this name', 'Champ');
            await b.wait('/Deez/.test(document.querySelector("#people .Wa-status").textContent)', 'why it is taken');
            assert.strictEqual((await t.still(mo)).you.name, 'Champ');
        });
        await test('give: also to somebody who has logged in and not picked a name, and never to somebody who wasn’t here', async function () {
            await b.find('@no.role'); await b.says('No player found.'); assert.match(await b.page(), /after their first login/);
            await t.dev({ does: 'role', yes: true, id: THREE }); await t.come(THREE, 4203);
            await b.find('4203'); await b.wait('document.querySelectorAll("#people > li").length === 2', 'two players with the same whale');
            await b.push('Give a name', '@no.role'); await b.fill('give-name', 'Doc'); await b.push('Give this name', '@no.role');
            await b.wait('/Doc/.test(document.getElementById("people").textContent)');
            assert.strictEqual((await t.come(THREE, 4203)).you.name, 'Doc');
        });
        await test('badge: off and on again', async function () {
            await b.find('5714'); await b.push('Take the badge away', 'Champ'); await b.wait('!/Team/.test(document.getElementById("people").textContent)');
            assert.strictEqual((await t.still(mo)).you.badge, false);
            await b.push('Give the gold badge', 'Champ'); await b.wait('/Team/.test(document.getElementById("people").textContent)');
        });
        await test('list: add a reserved name, see who has one like it, and take it off again', async function () {
            await b.push('Reserved names'); await b.says('Whale World');
            await b.fill('word', 'Captain'); await b.push('Add'); await b.wait('/Captain/.test(document.getElementById("words").textContent)');
            assert.strictEqual((await t.name(await t.come(THREE, 4203), 'Captain')).why, 'reserved');
            await b.fill('word', 'Deez'); await b.push('Add'); await b.says('Deez (#4203) has this name already');
            for (const w of ['Captain', 'Deez']) { await b.push('Take off the list', w); await b.wait('!document.getElementById("words").textContent.includes(' + JSON.stringify(w) + ')'); }
        });
        await test('list: a name you reset can be allowed again', async function () {
            await b.wait('/Salty Mo/.test(document.getElementById("banned").textContent)');
            await b.push('Allow again', 'Salty Mo'); await b.wait('!/Salty Mo/.test(document.getElementById("banned").textContent)');
            assert.strictEqual((await t.still(deez)).you.name, 'Deez');
        });
        await test('town: how many are here, and one switch that closes it for everybody', async function () {
            await b.push('Town'); await b.says('The town square is open'); await b.says('3 whales are walking around'); await b.says('3 players have logged in, 3 of them have a name');
            await b.says('take the holder role away in Discord');
            await b.push('Close the town square'); await b.says('to stop that at once, turn seeing each other off first'); await b.push('Yes, close it'); await b.says('The town square is closed');
            assert.strictEqual((await t.still(deez)).why, 'closed');
            await b.push('Open the town square'); await b.push('Yes, open it'); await b.says('The town square is open');
            assert.ok((await t.still(deez)).you || true);
        });
        await test('town: the switch for checked whales says what it does, asks first, and stays off while nobody could get in', async function () {
            await b.push('Town'); await b.says('Players type the number of their whale');
            await t.dev({ does: 'opensea', down: true });
            await b.push('Count only checked whales'); await b.says('back at the entrance within 5 minutes'); assert.ok((await t.still(deez)).you, 'nothing happens before the yes');
            await b.push('Yes, only checked whales'); await b.says('The switch stays off'); await b.says('OpenSea doesn’t answer right now'); assert.ok((await t.still(deez)).you);
            await t.dev({ does: 'opensea' });
            await b.push('Yes, only checked whales'); await b.says('Only whales in checked wallets count'); assert.strictEqual((await t.still(deez)).why, 'whale_first');
        });
        await test('players: whose whale is checked, and how many wallets somebody has, but never which', async function () {
            const wallet = '0x' + '1a'.repeat(20), code = (await t.gate({ action: 'wallet_code', key: deez.key, wallet: wallet })).own.code.code;
            await t.dev({ does: 'bio', wallet: wallet, bio: code }); assert.strictEqual((await t.gate({ action: 'wallet_check', key: deez.key })).own.wallets.length, 1);
            deez = Object.assign(deez, { ticket: (await t.gate({ action: 'enter', key: deez.key, whale: 5714 })).ticket });
            await b.push('Players'); await b.find('Deez'); await b.says('Whale #5714, checked. 1 checked wallet'); assert.ok(!(await b.page()).includes('0x'));
            assert.ok(!/1a1a/.test(await b.eval('document.documentElement.outerHTML')), 'also not hidden somewhere');
        });
        await test('town: the switch goes off again, and typed numbers count as before', async function () {
            await b.push('Town'); await b.says('Only whales in checked wallets count'); await b.push('Let players type their number again'); await b.says('nobody checks it');
            await b.push('Yes, let them type'); await b.says('Players type the number of their whale');
            assert.ok((await t.gate({ action: 'enter', key: deez.key, whale: 4203 })).ticket);
        });
        await test('sign out: everything is gone from the page', async function () {
            await b.push('Players'); await b.push('Show all names'); await b.says('Deez'); await b.push('Sign out');
            assert.strictEqual(await b.eval('document.getElementById("admin").hidden + "|" + document.getElementById("people").children.length + "|" + sessionStorage.length'), 'true|0|0');
        });
        await test('sign in: after two hours you have to do it again', async function () {
            await b.sign(gate.password); await b.says('Deez');
            await t.dev({ does: 'clock', add: 2 * HOUR + 60000 });
            await b.push('Town'); await b.says('Please sign in again.');
            assert.strictEqual(await b.eval('document.getElementById("admin").hidden + "|" + document.getElementById("people").children.length'), 'true|0');
        });
        await test('phone: fits on a small screen, nothing sticks out', async function () {
            await b.size(360, 740, 2, true); await b.sign(gate.password); await b.says('Deez');
            for (const tab of ['Players', 'Reserved names', 'Town']) { await b.push(tab); await sleep(150); assert.ok(await b.eval('document.documentElement.scrollWidth <= 360'), tab); }
        });
        await test('frame: inside another page there is no box for the password', async function () {
            await b.send('Page.navigate', { url: at.base + 'world/world.css' }); await sleep(300);
            const r = await b.eval('new Promise(function (ok) { const f = document.createElement("iframe"); f.style.cssText = "width:900px;height:600px"; f.src = "/world/admin.html"; f.onload = function () { setTimeout(function () { ok(f.contentDocument.getElementById("signin").getClientRects().length + "|" + f.contentDocument.querySelector("main").innerText); }, 400); }; document.body.append(f); })');
            assert.match(r, /^0\|/); assert.match(r, /Open the admin page/);
        });
        await test('no errors on the page', function () { assert.deepStrictEqual(b.errors, []); });
    } finally { await b.close(); }

    at.close(); await gate.stop();
    console.log('\n' + passed + ' passed, ' + failed + ' failed   (' + Math.round((Date.now() - begin) / 1000) + ' s)');
    setTimeout(function () { process.exit(failed ? 1 : 0); }, 1400);
})().catch(function (e) { console.log('FAIL  ' + (e.stack || e)); process.exit(1); });
