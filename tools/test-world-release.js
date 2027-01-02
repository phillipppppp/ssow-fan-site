/* ============================================================
   Whale World — tests for what really gets published.

       npm install --no-save esbuild@0.25.12
       node tools/test-world-release.js

   Builds the site (tools/build.js) and opens the town from _site/, the
   way Vercel and GitHub Pages show it. The game itself has tests of its
   own; here it is about the way there: which files ship, /world without
   the slash, the picture under a link and the privacy note.
   ============================================================ */

'use strict';

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { execFileSync } = require('child_process');
const B = require('./world-browser.js');

const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, '_site'), LIVE = 'https://ssow-fan-site.vercel.app/';
const text = function (f) { return fs.readFileSync(path.join(ROOT, f), 'utf8'); };

let passed = 0, failed = 0;
async function test(name, run) {
    try { await run(); passed++; console.log('ok    ' + name); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e && e.message || e).split('\n').slice(0, 7).join('\n        ')); }
}

/* Vercel shows the page at /world too; GitHub Pages has the site in a folder and sends /world on by itself */
const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer(function (req, res) {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/ssow-fan-site\//, '/');
    let file = path.join(OUT, p);
    if (file.startsWith(OUT) && fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file.startsWith(OUT) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'text/plain' });
    res.end(fs.readFileSync(file));
});

/* width and height of a jpeg */
function size(file) {
    const d = fs.readFileSync(file);
    for (let i = 2; i < d.length;) { const m = d[i + 1]; if (m >= 0xC0 && m <= 0xC2) return [d.readUInt16BE(i + 7), d.readUInt16BE(i + 5)]; i += 2 + d.readUInt16BE(i + 2); }
    return null;
}
const tag = function (html, name) { const m = new RegExp('<meta (?:property|name)="' + name + '" content="([^"]*)"').exec(html); return m && m[1]; };

(async function () {
    execFileSync(process.execPath, [path.join(__dirname, 'build.js')], { stdio: 'pipe' });
    const has = function (f) { return fs.existsSync(path.join(OUT, f)); };

    await test('build: the town ships, and what is only for this computer does not', function () {
        for (const f of ['world/index.html', 'world/admin.html', 'world/privacy.html', 'world/world.js', 'images/world-link.jpg', 'index.html', 'whale-2048.html']) assert.ok(has(f), f + ' is missing');
        for (const f of ['world/try.js', 'tools', 'originals', 'supabase', 'cloudflare', 'WORLD-PLAN.md']) assert.ok(!has(f), f + ' ships');
    });
    await test('build: everything the three pages ask for is there', function () {
        for (const page of ['index', 'admin', 'privacy']) {
            const html = fs.readFileSync(path.join(OUT, 'world', page + '.html'), 'utf8');
            for (const m of html.matchAll(/(?:src|href)="([^"#:]+)"/g)) assert.ok(fs.existsSync(path.join(OUT, 'world', m[1])), page + '.html: ' + m[1]);
        }
    });
    await test('link: a title, a sentence and a picture of 1200 x 630 for Discord and X', function () {
        const html = text('world/index.html'), picture = tag(html, 'og:image');
        assert.strictEqual(tag(html, 'og:title'), 'Whale World');
        assert.ok(tag(html, 'og:description').length > 30);
        assert.strictEqual(tag(html, 'og:url'), null, 'the page has more than one address: the link that was shared counts');
        assert.strictEqual(tag(html, 'twitter:card'), 'summary_large_image');
        assert.ok(picture.startsWith(LIVE), picture);
        const file = path.join(ROOT, picture.slice(LIVE.length));
        assert.deepStrictEqual(size(file), [1200, 630]);
        assert.ok(fs.statSync(file).size < 300000, 'too big');
        assert.ok(tag(html, 'og:image:alt'));
        assert.match(html, /name="robots" content="noindex"/);
    });
    await test('links: only its own page leads to the town, and the button for those who come from there; no other page leads to that page', function () {
        const others = fs.readdirSync(ROOT).filter(function (f) { return /\.(html|js)$/.test(f); });
        /* move.html takes one file from there, for dark or light and against frames. It doesn't lead there. */
        const said = function (f) { return f === 'move.html' ? text(f).replace('<script src="world/first.js"></script>', '') : text(f); };
        assert.deepStrictEqual(others.filter(function (f) { return /["'(\/]world\//.test(said(f)); }), ['way-back.js', 'whale-world.html']);
        assert.deepStrictEqual(others.filter(function (f) { return f !== 'whale-world.html' && /whale-world\.html/.test(text(f)); }), []);
    });
    await test('privacy: whoever adds something to the tables has to look at the note again', function () {
        const sql = text('supabase/migrations/20261226000000_whale_world.sql'), all = {};
        const more = fs.readdirSync(path.join(ROOT, 'supabase/migrations')).filter(function (f) { return /whale_world/.test(f) && f > '20261226000000_whale_world.sql'; }).map(function (f) { return text('supabase/migrations/' + f); }).join('\n');
        for (const m of sql.matchAll(/create table if not exists public\.(ww_\w+) \(([\s\S]*?)\n\);/g)) all[m[1]] = m[2].split('\n').map(function (l) { return (/^ {4}([a-z_]+) +(?:text|timestamptz|integer|boolean|bigint|uuid)/.exec(l) || [])[1]; }).filter(Boolean).join(' ');
        for (const m of more.matchAll(/create table (?:if not exists )?public\.(ww_\w+)/g)) all[m[1]] = 'new';
        for (const m of more.matchAll(/alter table public\.(ww_\w+) add column if not exists ([a-z_]+)/g)) all[m[1]] += ' ' + m[2];
        assert.deepStrictEqual(all, {
            ww_players: 'discord handle shown nick at checked_at whale name name_read name_look first_at changed_at fixes hidden badge seen_at unseen tester quiet_until room',
            ww_reports: 'new',
            ww_wallets: 'wallet player at whales looked_at staked',
            ww_codes: 'player wallet code until whales looked_at staked',
            ww_visits: 'id player key_hash token at until',
            ww_seats: 'player visit ticket_hash at beat_at',
            ww_counts: 'what who slot n',
            ww_state: 'what at',
            ww_old_names: 'id name name_read name_look player until',
            ww_reserved: 'name inside at'
        });
    });

    await new Promise(function (ok) { server.listen(0, '127.0.0.1', ok); });
    const base = 'http://127.0.0.1:' + server.address().port + '/', b = await B.open({ w: 390, h: 760, dpr: 1, own: base });
    const go = async function (address) { b.errors.length = 0; await b.send('Page.navigate', { url: base + address }); for (let i = 0; i < 100; i++) { await B.sleep(60); if (await b.eval('document.readyState === "complete" && (!document.getElementById("card") || document.getElementById("card").innerText.length > 40)').catch(function () { return false; })) break; } await B.sleep(200); return b.eval('location.pathname + location.search + location.hash'); };
    try {
        for (const [from, to] of [['world/', '/world/'], ['world', '/world/'], ['world?a=1#b', '/world/?a=1#b'], ['ssow-fan-site/world/', '/ssow-fan-site/world/']]) await test('address: /' + from + ' shows the entrance, without an error', async function () {
            assert.strictEqual(await go(from), to);
            assert.match(await b.eval('document.getElementById("card").innerText'), /Log in with Discord/);
            assert.deepStrictEqual(b.errors, []);
        });
        await test('sound: it also works in the smaller copy that goes online, made beside the game', async function () {
            await go('world/');
            await b.eval('World.arrive(null, null)');
            await b.press('ArrowRight', 60);
            for (let i = 0; i < 100 && !(await b.eval('!!World.sound.inside().ctx && World.sound.inside().made.size > 5')); i++) await B.sleep(60);
            assert.deepStrictEqual(await b.eval('(function (s) { return [s.ctx && s.ctx.state, s.worker, s.made.size > 5].join(); })(World.sound.inside())'), 'running,true,true');
            assert.deepStrictEqual(b.errors, []);
        });
        await test('privacy: the entrance has a link to the note, and the way back works', async function () {
            await go('world/');
            assert.strictEqual(await b.eval('(function (a) { return a ? new URL(a.href).pathname : ""; })(Array.from(document.querySelectorAll("#card a")).find(function (a) { return a.innerText.trim() === "Privacy"; }))'), '/world/privacy.html');
            await go('world/privacy.html');
            assert.deepStrictEqual(b.errors, []);
            assert.strictEqual(await b.eval('new URL(document.querySelector("a").href).pathname'), '/world/');
            assert.ok(await b.eval('document.documentElement.scrollWidth <= innerWidth'), 'wider than the phone');
        });
    } finally { await b.close(); server.close(); server.closeAllConnections(); }
    console.log('\n' + passed + ' passed, ' + failed + ' failed');
    process.exitCode = failed ? 1 : 0;
})().catch(function (e) { console.error(e); process.exit(1); });
