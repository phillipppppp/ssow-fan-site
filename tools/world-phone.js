/* ============================================================
   Whale World — the game on your phone, over the same Wi-Fi.

       node tools/world-phone.js        (or double-click tools/play-on-phone.cmd)

   Prints an address to type on the phone. It works as long as the
   window is open and this computer is on. Nothing is published: only
   devices in your own network can open it, and they only get what the
   site itself shows to everybody, nothing else of this folder.

   The doors of the town open real pages: poker, Whale Pool and the
   minigames play on the real servers there, like on the site.
   ============================================================ */

'use strict';

const dgram = require('dgram');
const fs = require('fs');
const http = require('http');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TYPES = {
    '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
    '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.svg': 'image/svg+xml'
};
const FOLDERS = ['world', 'data', 'images'];                    /* like tools/build.js: these folders ... */
const PAGES = /\.(html|js|css)$/;                               /* ... and the pages beside them */
const NEVER = /^config\.|admin/;                                /* no settings, and no admin pages */
const PORT = 8080;

/* '/world/map.js' -> the file on this computer: made fresh at every visit, so only names that are on the list can be asked for */
function files() {
    const list = new Map();
    const add = function (name) { if (TYPES[path.extname(name)]) list.set('/' + name, path.join(ROOT, name)); };
    const all = function (folder) {
        fs.readdirSync(path.join(ROOT, folder), { withFileTypes: true }).forEach(function (one) {
            const name = folder + '/' + one.name;
            if (one.isDirectory()) all(name); else if (one.isFile()) add(name);
        });
    };
    FOLDERS.forEach(all);
    fs.readdirSync(ROOT, { withFileTypes: true }).forEach(function (one) { if (one.isFile() && PAGES.test(one.name) && !NEVER.test(one.name)) add(one.name); });
    list.set('/world/', path.join(ROOT, 'world', 'index.html'));
    return list;
}

/* addresses that only exist inside a home network, and this computer itself */
function isHome(address) {
    const a = String(address || '').replace(/^::ffff:/, '');
    return a === '::1' || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)\d+(\.\d+){1,2}$/.test(a);
}

function serve() {
    return http.createServer(function (req, res) {
        const say = function (code, text, head) { res.writeHead(code, Object.assign({ 'Content-Type': 'text/plain; charset=utf-8' }, head)); res.end(text); };
        if (!isHome(req.socket.remoteAddress)) { req.socket.destroy(); return; }
        if (req.method !== 'GET' && req.method !== 'HEAD') { say(405, 'only for looking', { Allow: 'GET, HEAD' }); return; }
        const asked = req.url.split('?')[0];
        if (asked === '/' || asked === '/world') { say(302, '', { Location: '/world/' }); return; }
        const file = files().get(asked);
        if (!file) { say(404, 'not here'); return; }
        fs.readFile(file, function (error, data) {
            if (error) { say(404, 'not here'); return; }
            res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)], 'Content-Length': data.length, 'Cache-Control': 'no-store' });
            res.end(req.method === 'HEAD' ? undefined : data);
        });
    });
}

/* This computer's address in the network that leads to the internet (the Wi-Fi), not one of a virtual network.
   Asking for the way there sends nothing. */
function address() {
    return new Promise(function (ok) {
        const probe = dgram.createSocket('udp4'), done = function (a) { try { probe.close(); } catch (e) { /* already closed */ } ok(a); };
        probe.on('error', function () { done(null); });
        probe.connect(53, '1.1.1.1', function () { done(probe.address().address); });
    });
}

async function start(port) {
    const here = await address();
    if (!here || !isHome(here)) { console.log('This computer is not on a home network right now. Connect it to your Wi-Fi and try again.' + (here ? ' If a VPN is on, turn it off first.' : '')); process.exitCode = 1; return; }
    const server = serve();
    server.on('error', function (e) {
        if (e.code === 'EADDRINUSE' && port < PORT + 10) { start(port + 1); return; }
        console.log('It did not start: ' + e.message);
        process.exitCode = 1;
    });
    server.listen(port, here, function () {      /* only on the Wi-Fi, not on every network of this computer */
        console.log('\n  Whale World is ready for your phone.\n\n  1. Connect the phone to the same Wi-Fi as this computer.\n  2. Open this address on the phone:\n\n       http://' + here + ':' + port
            + '\n\n  Leave this window open while you play. Close it to stop.\n  If Windows asks, allow Node.js on private networks.\n');
    });
}

module.exports = { serve: serve, isHome: isHome };

if (require.main === module) start(PORT);
