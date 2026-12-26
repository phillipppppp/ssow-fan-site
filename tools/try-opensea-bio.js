/* ============================================================
   Whale World — how long does it take until OpenSea's API shows a
   changed bio? Its handbook doesn't say. The check of the whales
   (a code in the bio) depends on it, so measure it with a real wallet.

       double-click tools/try-opensea-bio.cmd

   Three rounds: a code goes in, another code goes in, the code comes
   out again. Before the first one nobody has asked for this wallet, the
   second one comes right after a question: if OpenSea remembers its
   answers for a while, the second one takes longer. Every time it asks
   in two ways at once: the normal one, and with "include=wallets",
   which the handbook says is never remembered.

   The key is kept by tools/world-login.ps1 -OpenSea. The wallet is
   typed in and kept nowhere. The times go into a file without both:
   %LOCALAPPDATA%\whale-world\opensea-times.json
   ============================================================ */

'use strict';

const { spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const HOME = process.env.TRY_OPENSEA || 'https://api.opensea.io';      /* only a test of this tool has another one */
const TIMES = path.join(process.env.LOCALAPPDATA || '', 'whale-world', 'opensea-times.json');
const WAYS = { plain: '', fresh: '?include=wallets' };
const SIGNS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';                       /* no 0 and O, no 1, I and L */
const PATIENCE = 15 * 60000;
const HEADERS = ['cf-cache-status', 'age', 'cache-control', 'x-ratelimit-limit', 'x-ratelimit-remaining'];

const sleep = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
const makeCode = function () { return 'WHALE-' + Array.from(crypto.randomBytes(8), function (b) { return SIGNS[b % SIGNS.length]; }).join('').replace(/(.{4})/, '$1-'); };
const plain = function (text) { return String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); };

const lines = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = function (text) { return new Promise(function (ok) { lines.question(text, ok); }); };

function key() {
    if (process.env.TRY_OPENSEA) return 'a pretend key';
    const box = function (more) { return spawnSync('powershell', ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'world-login.ps1'), '-OpenSea'].concat(more), { encoding: 'utf8', windowsHide: true }).stdout; };
    let kept = box(['-Read']);
    if (!kept) { console.log('  First your OpenSea key: a box is open in the middle of your main screen.\n'); box([]); kept = box(['-Read']); }
    try { return JSON.parse(kept).key; } catch (e) { return null; }
}

/* one question about a wallet → { status, bio, same: is it this wallet?, name: has it a username?, head } */
async function look(secret, wallet, way) {
    const r = await fetch(HOME + '/api/v2/accounts/' + wallet + WAYS[way], { headers: { 'x-api-key': secret, accept: 'application/json' }, signal: AbortSignal.timeout(15000) }), body = await r.json().catch(function () { return {}; });
    const head = {}; HEADERS.forEach(function (h) { if (r.headers.get(h) !== null) head[h] = r.headers.get(h); });
    return { status: r.status, bio: body.bio, same: String(body.address).toLowerCase() === wallet, name: !!body.username, fields: Object.keys(body).length, head: head };
}

(async function () {
    const step = Number(process.env.TRY_OPENSEA_STEP || 5000), all = { rounds: [] };
    console.log('\n  How fast does OpenSea show a changed bio? This takes about five minutes.\n  Your key and your wallet stay on this computer.\n');
    const secret = key();
    if (!secret) { console.log('  There is no key, so there is nothing to try.'); process.exit(1); }

    /* a wallet that nobody has: is the key good, and what does OpenSea say about somebody without a profile? */
    const nobody = await look(secret, '0x' + crypto.randomBytes(20).toString('hex'), 'plain');
    all.nobody = { status: nobody.status, bio: typeof nobody.bio, same: nobody.same, fields: nobody.fields, head: nobody.head };
    if (nobody.status === 401 || nobody.status === 403) { console.log('  OpenSea does not take this key (HTTP ' + nobody.status + ').\n  Start again to type in another one.'); spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'world-login.ps1'), '-OpenSea', '-Forget'], { windowsHide: true }); process.exit(1); }

    let wallet = '';
    while (!wallet) { wallet = ((await ask('  Paste your wallet address (0x...) and press Enter: ')).match(/0x[0-9a-fA-F]{40}(?![0-9a-fA-F])/) || [''])[0].toLowerCase(); if (!wallet) console.log('  That is not a whole wallet address. It begins with 0x and has 42 signs.'); }

    const codes = [makeCode(), makeCode()];
    const ROUNDS = [
        { name: 'first code', want: function (bio) { return plain(bio).includes(plain(codes[0])); }, text: 'On opensea.io, log in with this wallet and open Settings, then Profile.\n  Write this code into your bio. Your own text can stay, just put the code behind it:\n\n        ' + codes[0] },
        { name: 'second code', want: function (bio) { return plain(bio).includes(plain(codes[1])); }, text: 'Now put this code there instead of the first one:\n\n        ' + codes[1] },
        { name: 'code removed', want: function (bio) { return typeof bio === 'string' && !plain(bio).includes(plain(codes[0])) && !plain(bio).includes(plain(codes[1])); }, text: 'Now take the code out again, so that your bio is as before.' }
    ];
    for (let n = 0; n < ROUNDS.length; n++) {
        const round = ROUNDS[n], seen = {}, log = [];
        console.log('\n  ROUND ' + (n + 1) + ' of 3\n  ' + round.text + '\n');
        await ask('  Press Save there, and right after it press Enter here: ');
        const from = Date.now();
        while (Date.now() - from < PATIENCE && Object.keys(seen).length < 2) {
            const at = Date.now() - from;
            await Promise.all(Object.keys(WAYS).map(async function (way) {
                const a = await look(secret, wallet, way).catch(function (e) { return { status: e.name, head: {} }; }), yes = a.status === 200 && round.want(a.bio);
                if (yes && seen[way] === undefined) seen[way] = at;
                log.push({ at: at, way: way, status: a.status, same: a.same, name: a.name, yes: yes, head: a.head });
            }));
            const now = Object.keys(seen);
            console.log('    after ' + Math.round(at / 1000) + ' s: ' + (now.length === 2 ? 'OpenSea shows it' : now.length ? 'one of the two ways shows it' : 'not yet'));
            if (now.length < 2) await sleep(at < 60000 ? step : at < 300000 ? 2 * step : 4 * step);
        }
        all.rounds.push({ name: round.name, plain: seen.plain === undefined ? null : seen.plain, fresh: seen.fresh === undefined ? null : seen.fresh, log: log });
        fs.mkdirSync(path.dirname(TIMES), { recursive: true }); fs.writeFileSync(TIMES, JSON.stringify(all, null, 1));
    }
    const say = function (ms) { return ms === null ? 'not in 15 minutes' : Math.round(ms / 1000) + ' s'; };
    console.log('\n  Done, thank you!\n');
    all.rounds.forEach(function (r) { console.log('    ' + r.name.padEnd(14) + 'normal: ' + say(r.plain).padEnd(20) + 'the other way: ' + say(r.fresh)); });
    console.log('\n  Tell Claude: "the bio test is done". The times are saved on this computer, without your key and your wallet.\n');
    lines.close();
})().catch(function (e) { console.log('\n  It stopped: ' + e.message); process.exit(1); });
