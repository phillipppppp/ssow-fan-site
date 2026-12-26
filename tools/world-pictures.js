/* ============================================================
   Whale World — pictures for the whale tests (never published).

       node tools/world-pictures.js 1145 8694 475      fetch these whales
       node tools/world-pictures.js --list ids.txt     ... or a file of numbers
       node tools/world-pictures.js --fonts            fetch the letters of the site

   Saves each official Pixel Whale picture at its real size
   (100 x 100) with its traits, in originals/whale-test/pics/.
   That folder is git-ignored: whale pictures never go in the repo.

   The free IPFS servers refuse visitors who ask too fast, so each
   one gets a single request at a time with a pause in between.

   The letters are the ones that theme.css asks Google for. With a copy
   in fonts/, next to the pictures, the tests see the page as it really
   is, without the internet.

   Also used by the tests: reading PNG and GIF files.
   ============================================================ */

'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const DIR = path.join(__dirname, '..', 'originals', 'whale-test');
const PICS = path.join(DIR, 'pics');
const FONTS = path.join(DIR, 'fonts');
const LETTERS = /@import url\('(https:\/\/fonts\.googleapis\.com\/[^']+)'\)/.exec(fs.readFileSync(path.join(__dirname, '..', 'theme.css'), 'utf8'))[1];
const CID = 'QmYsgzpjiefYzYBY27mvb7y7RS8hpAKbGgN6HSYPvcZR1Q';
const SERVERS = [
    'https://ipfs2.seadn.io/ipfs/',
    'https://ipfs.filebase.io/ipfs/',
    'https://gateway.pinata.cloud/ipfs/'
];
const PAUSE = 500;          /* between two requests to the same server */
const COOL_DOWN = 15000;    /* after a server says "too many requests" */

/* ---------- PNG ---------- */

/* PNG file -> { w, h, rgb: [0xRRGGBB, ...] } */
function readPng(buf) {
    let at = 8, w, h, depth, type, laced, palette;
    const parts = [];
    while (at < buf.length) {
        const len = buf.readUInt32BE(at);
        const name = buf.toString('latin1', at + 4, at + 8);
        const data = buf.subarray(at + 8, at + 8 + len);
        if (name === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; type = data[9]; laced = data[12]; }
        if (name === 'PLTE') palette = data;
        if (name === 'IDAT') parts.push(data);
        at += 12 + len;
    }
    if (laced) throw new Error('interlaced PNG');
    const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
    if (depth !== 8 && type !== 3) throw new Error('unusual PNG depth ' + depth);
    const raw = zlib.inflateSync(Buffer.concat(parts));
    const step = Math.max(1, (channels * depth) >> 3);
    const stride = Math.ceil(w * channels * depth / 8);
    const out = Buffer.alloc(stride * h);
    for (let y = 0; y < h; y++) {
        const filter = raw[y * (stride + 1)];
        for (let x = 0; x < stride; x++) {
            const v = raw[y * (stride + 1) + 1 + x];
            const a = x >= step ? out[y * stride + x - step] : 0;
            const b = y ? out[(y - 1) * stride + x] : 0;
            const c = y && x >= step ? out[(y - 1) * stride + x - step] : 0;
            let p = 0;
            if (filter === 1) p = a;
            else if (filter === 2) p = b;
            else if (filter === 3) p = (a + b) >> 1;
            else if (filter === 4) {
                const q = a + b - c, qa = Math.abs(q - a), qb = Math.abs(q - b), qc = Math.abs(q - c);
                p = qa <= qb && qa <= qc ? a : qb <= qc ? b : c;
            }
            out[y * stride + x] = v + p;
        }
    }
    const rgb = new Array(w * h);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const s = y * stride + x * step;
            if (type === 3) {
                const v = depth === 8 ? out[y * stride + x]
                    : (out[y * stride + ((x * depth) >> 3)] >> (8 - depth - (x * depth & 7))) & ((1 << depth) - 1);
                rgb[y * w + x] = palette.readUIntBE(v * 3, 3);
            } else if (channels >= 3) {
                if (channels === 4 && out[s + 3] !== 255) throw new Error('see-through PNG');
                rgb[y * w + x] = out.readUIntBE(s, 3);
            } else rgb[y * w + x] = out[s] * 0x10101;
        }
    }
    return { w: w, h: h, rgb: rgb };
}

function crc(buf) {
    let c = -1;
    for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; }
    return (c ^ -1) >>> 0;
}

/* RGBA bytes -> PNG file */
function writePng(w, h, rgba) {
    const rows = Buffer.alloc((w * 4 + 1) * h);
    for (let y = 0; y < h; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(rows, y * (w * 4 + 1) + 1);
    const chunk = function (name, data) {
        const body = Buffer.concat([Buffer.from(name, 'latin1'), data]);
        const out = Buffer.alloc(body.length + 8);
        out.writeUInt32BE(data.length, 0);
        body.copy(out, 4);
        out.writeUInt32BE(crc(body), body.length + 4);
        return out;
    };
    const head = Buffer.alloc(13);
    head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4);
    head[8] = 8; head[9] = 6;
    return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head),
        chunk('IDAT', zlib.deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/* the picture at its real size: one number per art pixel, 100 x 100 */
function artOf(png) {
    const block = png.w / 100;
    if (png.w !== png.h || block !== Math.floor(block)) throw new Error('not a Pixel Whale: ' + png.w + 'x' + png.h);
    const art = new Uint32Array(10000);
    for (let y = 0; y < 100; y++) {
        for (let x = 0; x < 100; x++) {
            const c = png.rgb[y * block * png.w + x * block];
            for (let j = 0; j < block; j++) {
                for (let i = 0; i < block; i++) {
                    if (png.rgb[(y * block + j) * png.w + x * block + i] !== c) throw new Error('art pixel ' + x + ',' + y + ' is not one colour');
                }
            }
            art[y * 100 + x] = c;
        }
    }
    return art;
}

/* ---------- GIF (the bot's finished animations) ---------- */

/* GIF file -> { w, h, frames: [{ ms, rgb: [...] }] }, every frame complete; -1 where nothing is drawn */
function readGif(buf) {
    const w = buf.readUInt16LE(6), h = buf.readUInt16LE(8);
    let at = 13, global = null, ms = 0, clear = -1, wipe = false;
    if (buf[10] & 128) { const n = 3 * (2 << (buf[10] & 7)); global = buf.subarray(at, at + n); at += n; }
    let screen = new Array(w * h).fill(-1);
    const frames = [];
    while (buf[at] !== 0x3b) {
        if (buf[at] === 0x21) {
            if (buf[at + 1] === 0xf9) { ms = buf.readUInt16LE(at + 4) * 10; clear = buf[at + 3] & 1 ? buf[at + 6] : -1; wipe = (buf[at + 3] >> 2 & 7) === 2; }
            at += 2;
            while (buf[at]) at += buf[at] + 1;
            at++;
            continue;
        }
        const fx = buf.readUInt16LE(at + 1), fy = buf.readUInt16LE(at + 3);
        const fw = buf.readUInt16LE(at + 5), fh = buf.readUInt16LE(at + 7), flags = buf[at + 9];
        at += 10;
        let table = global;
        if (flags & 128) { const n = 3 * (2 << (flags & 7)); table = buf.subarray(at, at + n); at += n; }
        if (flags & 64) throw new Error('interlaced GIF');
        const min = buf[at++], bytes = [];
        while (buf[at]) { bytes.push(buf.subarray(at + 1, at + 1 + buf[at])); at += buf[at] + 1; }
        at++;
        const index = unpack(Buffer.concat(bytes), min, fw * fh);
        screen = screen.slice();
        for (let i = 0; i < index.length; i++) {
            if (index[i] !== clear) screen[(fy + Math.floor(i / fw)) * w + fx + i % fw] = table.readUIntBE(index[i] * 3, 3);
        }
        frames.push({ ms: ms, rgb: screen });
        if (wipe) screen = screen.map(function (c, i) { const x = i % w - fx, y = Math.floor(i / w) - fy; return x >= 0 && y >= 0 && x < fw && y < fh ? -1 : c; });
    }
    return { w: w, h: h, frames: frames };
}

function unpack(data, min, count) {
    const CLEAR = 1 << min, END = CLEAR + 1, out = [];
    let bits = 0, have = 0, size = min + 1, at = 0, words = [], last = null;
    const reset = function () { words = []; for (let i = 0; i < CLEAR + 2; i++) words.push([i]); size = min + 1; last = null; };
    reset();
    while (out.length < count) {
        while (have < size) { bits |= data[at++] << have; have += 8; }
        const code = bits & ((1 << size) - 1);
        bits >>= size; have -= size;
        if (code === CLEAR) { reset(); continue; }
        if (code === END) break;
        const word = code < words.length ? words[code] : last.concat(last[0]);
        for (const v of word) out.push(v);
        if (last && words.length < 4096) {
            words.push(last.concat(word[0]));
            if (words.length === 1 << size && size < 12) size++;
        }
        last = word;
    }
    return out;
}

/* ---------- whales ---------- */

/* a saved whale: { id, art, traits, background } */
function whale(id) {
    const meta = JSON.parse(fs.readFileSync(path.join(PICS, id + '.json'), 'utf8'));
    return { id: id, art: artOf(readPng(fs.readFileSync(path.join(PICS, id + '.png')))), traits: meta };
}

function have(id) { return fs.existsSync(path.join(PICS, id + '.png')) && fs.existsSync(path.join(PICS, id + '.json')); }

function all() {
    if (!fs.existsSync(PICS)) return [];
    return fs.readdirSync(PICS).filter(function (f) { return /^\d+\.png$/.test(f); })
        .map(function (f) { return parseInt(f, 10); }).filter(have).sort(function (a, b) { return a - b; });
}

/* Keep one whale: its picture at real size, and its traits as { Hat: 'Halo', ... } */
function save(id, pngFile, attributes) {
    const art = artOf(readPng(pngFile));
    const rgba = new Uint8Array(40000);
    art.forEach(function (c, i) { rgba.set([c >> 16, c >> 8 & 255, c & 255, 255], i * 4); });
    const traits = {};
    attributes.forEach(function (a) { traits[a.trait_type] = a.value; });
    fs.mkdirSync(PICS, { recursive: true });
    fs.writeFileSync(path.join(PICS, id + '.png'), writePng(100, 100, rgba));
    fs.writeFileSync(path.join(PICS, id + '.json'), JSON.stringify(traits));
}

function wait(ms) { return new Promise(function (done) { setTimeout(done, ms); }); }

async function download(ids, seconds) {
    const queue = ids.filter(function (id) { return !have(id); });
    const until = Date.now() + seconds * 1000, tries = new Map(), report = {};
    const wanted = queue.length;
    await Promise.all(SERVERS.map(async function (server) {
        const stats = report[server.split('/')[2]] = { saved: 0, refused: 0, failed: 0 };
        const get = async function (what) {
            const res = await fetch(server + what, { signal: AbortSignal.timeout(20000) });
            await wait(PAUSE);
            if (res.status === 429) { stats.refused++; await wait(COOL_DOWN); }
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return Buffer.from(await res.arrayBuffer());
        };
        while (queue.length && Date.now() < until && stats.failed < 12) {
            const id = queue.shift();
            try {
                const meta = JSON.parse(await get(CID + '/' + id));
                await wait(PAUSE);
                save(id, await get(/ipfs(?::\/\/|\/)(?:ipfs\/)?(.+)$/.exec(meta.image)[1]), meta.attributes);
                stats.saved++;
            } catch (e) {
                stats.failed++;
                tries.set(id, (tries.get(id) || 0) + 1);
                if (tries.get(id) < 4) queue.push(id);
                await wait(2000);
            }
        }
    }));
    return { wanted: wanted, left: ids.filter(function (id) { return !have(id); }).length, servers: report };
}

/* ---------- the letters of the site ---------- */

/* what Google gives the browser of a visitor: a list, and the files that are in it */
async function fetchFonts() {
    const get = async function (url) {
        const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36' }, signal: AbortSignal.timeout(20000) });
        if (!res.ok) throw new Error('HTTP ' + res.status + ': ' + url);
        return Buffer.from(await res.arrayBuffer());
    };
    const list = await get(LETTERS), urls = Array.from(new Set(list.toString('utf8').match(/https:\/\/fonts\.gstatic\.com\/[^)]+\.woff2/g)));
    const files = await Promise.all(urls.map(get));
    fs.mkdirSync(FONTS, { recursive: true });
    urls.forEach(function (url, i) { fs.writeFileSync(path.join(FONTS, url.split('/').pop()), files[i]); });
    fs.writeFileSync(path.join(FONTS, 'list.css'), list);
    return { files: files.length, bytes: files.reduce(function (sum, f) { return sum + f.length; }, 0) };
}

/* the answer to a request for the letters; null when there is no copy of them here */
function font(url) {
    const file = url === LETTERS ? ['list.css'] : /^https:\/\/fonts\.gstatic\.com\/.+\/([\w-]+\.woff2)$/.exec(url), at = file && path.join(FONTS, file[file.length - 1]);
    return at && fs.existsSync(at) ? { code: 200, type: url === LETTERS ? 'text/css' : 'font/woff2', body: fs.readFileSync(at) } : null;
}

module.exports = { DIR: DIR, PICS: PICS, font: font, readPng: readPng, writePng: writePng, readGif: readGif, artOf: artOf, whale: whale, have: have, all: all, save: save, download: download };

if (require.main === module) {
    const args = process.argv.slice(2);
    const ids = (args[0] === '--list' ? fs.readFileSync(args[1], 'utf8').split(/\s+/) : args)
        .filter(function (s) { return /^\d+$/.test(s); }).map(Number);
    (args[0] === '--fonts' ? fetchFonts() : download(ids, Number(process.env.SECONDS_MAX) || 50)).then(function (r) { console.log(JSON.stringify(r)); });
}
