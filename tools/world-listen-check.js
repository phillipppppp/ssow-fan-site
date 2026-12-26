/* ============================================================
   Whale World — measures how the town sounds.

       node tools/world-listen-check.js                 all scenes
       node tools/world-listen-check.js midnight         only this one
       node tools/world-listen-check.js midnight out     and saves it as out/midnight.wav

   Plays scenes with the real code of world/sound.js into numbers (in a
   browser without a window, much faster than in real life) and says how
   loud they are: LUFS as on the radio, -23 is a usual evening programme,
   10 more sound twice as loud; how high the highest peak is (0 would
   distort), and the biggest jump in loudness from one second to the next.

   Used by tools/test-world-sound.js too.
   ============================================================ */

'use strict';

const fs = require('fs');
const path = require('path');
const B = require('./world-browser.js');

const RATE = 44100;
/* what: { long: seconds, look or looks (a list: [second, look]), ms: from midnight, x, y, w, h: what is on the screen, walk, snowy, only: silence the rest,
   stem: only this instrument, or 'lead' } */
const SCENES = {
    day: { long: 60, look: 'day', x: 930, y: 1032, w: 960, h: 540 },
    night: { long: 60, look: 'night', x: 930, y: 1032, w: 960, h: 540 },
    sunset: { long: 60, look: 'sunset', x: 930, y: 1032, w: 960, h: 540 },
    blend: { long: 100, looks: [[0, 'day'], [30, 'night']], x: 400, y: 660, w: 960, h: 540 },
    music: { long: 262, look: 'day', x: 400, y: 660, w: 960, h: 540, only: 'music' },
    nightMusic: { long: 262, look: 'night', x: 400, y: 660, w: 960, h: 540, only: 'music' },
    walk: { long: 12, look: 'day', x: 1300, y: 660, w: 960, h: 540, walk: true, only: 'sounds' },
    snowWalk: { long: 12, look: 'day', x: 1300, y: 660, w: 960, h: 540, walk: true, snowy: true, only: 'sounds' },
    fountain: { long: 12, look: 'day', x: 930, y: 1032, w: 960, h: 540, only: 'sounds' },
    quay: { long: 20, look: 'day', x: 500, y: 1140, w: 960, h: 540, only: 'sounds' },
    evening: { long: 40, look: 'night', ms: -2 * 3600000, x: 930, y: 1032, w: 960, h: 540 },
    midnight: { long: 110, look: 'night', ms: -20000, x: 700, y: 1032, w: 960, h: 540 },
    phone: { long: 60, look: 'night', ms: -20000, x: 700, y: 1032, w: 390, h: 844 },
    wide: { long: 60, look: 'night', ms: -20000, x: 930, y: 1032, w: 1920, h: 1080 },
    enter: { long: 30, look: 'night', ms: 60000, x: 700, y: 1032, w: 1920, h: 1080 },
    calm: { long: 40, look: 'night', ms: -12000, x: 700, y: 1032, w: 960, h: 540, calm: true },
    fire: { long: 40, look: 'night', ms: -5000, x: 700, y: 1032, w: 960, h: 540, only: 'sounds' },
    song: { long: 78, look: 'night', ms: 7000, x: 700, y: 1032, w: 960, h: 540, only: 'music' }
};

/* runs in the browser: plays one scene, → the two sides as whole numbers, in one text */
async function play(s, rate) {
    const Make = window.WorldSoundMake, Sound = window.WorldSound, map = window.WorldMap, Game = window.WorldGame;
    const ctx = new OfflineAudioContext(2, Math.round(s.long * rate), rate), made = window.madeSounds = window.madeSounds || {};
    const get = function (name) {
        if (!made[name]) { const data = Make.make(name), b = ctx.createBuffer(1, data.length, Make.RATE); b.getChannelData(0).set(data); made[name] = b; }
        return made[name];
    };
    let n = 7;
    const dice = function () { n = n * 16807 % 2147483647; return n / 2147483647; };
    const desk = Sound.desk(ctx, get), band = Sound.band(desk, dice), flock = Game.birds(map.birds), me = Object.assign(Game.whale(s.x, s.y), s.walk ? { move: 'walk' } : {});
    if (s.stem) { const all = desk.note; desk.note = function (n, t, to) { return (n.lead ? s.stem === 'lead' : s.stem === n.i) && all(n, t, to); }; }      /* one instrument alone */
    desk.volumes({ music: s.only === 'sounds' ? 0 : 0.6, sounds: s.only === 'music' ? 0 : 0.7 }, 0.001);
    desk.fade(true, 0.5);
    let voices = 0;
    const STEP = 0.05;
    const step = function () {
        const t = ctx.currentTime, look = s.looks ? s.looks.filter(function (l) { return l[0] <= t; }).pop()[1] : s.look;
        if (s.walk) me.ms = t * 1000 * 100 / 60;
        flock.step([me], STEP * 1000);
        band.step({ me: me, eye: null, box: { x: s.x - s.w / 2, y: s.y - s.h * 0.62, w: s.w, h: s.h }, look: look, party: s.ms === undefined ? null : { ms: s.ms + t * 1000 }, calm: !!s.calm, snowy: !!s.snowy, birds: flock.list, trees: map.things.filter(function (o) { return o.art === 'tree' || o.art === 'pine'; }), map: map });
        voices = Math.max(voices, Array.from(desk.live).filter(function (l) { return l.until > t; }).reduce(function (sum, l) { return sum + l.nodes.length; }, 0));
    };
    for (let t = STEP; t < s.long; t += STEP) ctx.suspend(t).then(function () { step(); ctx.resume(); });
    step();
    const began = performance.now(), out = await ctx.startRendering(), took = performance.now() - began;
    const all = new Int16Array(out.length * 2), l = out.getChannelData(0), r = out.getChannelData(1);
    let peak = 0, broken = 0;
    for (let i = 0; i < l.length; i++) { if (!isFinite(l[i])) broken++; peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i])); all[2 * i] = Math.max(-1, Math.min(1, l[i])) * 32767; all[2 * i + 1] = Math.max(-1, Math.min(1, r[i])) * 32767; }
    const bytes = new Uint8Array(all.buffer);
    let text = '';
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
    return { peak: peak, broken: broken, voices: voices, took: took, pcm: btoa(text) };
}

/* loudness as in the rules of the radio (ITU BS.1770): the ear hears high notes louder than deep ones. → for every 0.1 s the
   mean square of the 0.4 s before it */
function loudness(pcm) {
    const n = pcm.length / 2, sum = new Float64Array(Math.floor(n / RATE * 10) + 1);
    for (let side = 0; side < 2; side++) {
        const biquad = function (b, a) { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return function (x) { const y = b[0] * x + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; }; };
        const shelf = biquad([1.5308412300, -2.6509799952, 1.1690790799], [-1.6636551132, 0.7125954281]), cut = biquad([1, -2, 1], [-1.9891696736, 0.9891990357]);
        for (let i = 0; i < n; i++) { const v = cut(shelf(pcm[2 * i + side] / 32768)); sum[Math.floor(i / RATE * 10)] += v * v; }
    }
    return Array.from({ length: sum.length - 4 }, function (_, i) { return (sum[i] + sum[i + 1] + sum[i + 2] + sum[i + 3]) / (0.4 * RATE); });
}
const lufs = function (v) { return -0.691 + 10 * Math.log10(v + 1e-12); };
const mean = function (list) { return list.reduce(function (a, b) { return a + b; }, 0) / (list.length || 1); };

function measure(pcm) {
    const parts = loudness(pcm), loud = parts.filter(function (v) { return lufs(v) > -70; }), gate = lufs(mean(loud)) - 10, seconds = [];
    for (let i = 0; i + 10 <= parts.length; i += 10) seconds.push(lufs(mean(parts.slice(i, i + 10))));
    /* how much louder a moment is than the second before it, only counted where it is loud enough to startle anybody */
    let jump = 0, at = 0;
    for (let i = 14; i < parts.length; i++) { const before = Math.max(lufs(mean(parts.slice(i - 14, i - 4))), -38), up = lufs(parts[i]) - before; if (i > 30 && up > jump) { jump = up; at = i / 10; } }
    return { all: lufs(mean(loud.filter(function (v) { return lufs(v) > gate; }))), most: Math.max.apply(null, parts.map(lufs)), jump: jump, jumpAt: at, seconds: seconds };
}

function wav(file, pcm) {
    const head = Buffer.alloc(44), data = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength);
    head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22);
    head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(data.length, 40);
    fs.writeFileSync(file, Buffer.concat([head, data]));
}

/* a page with the real files of the town, but without the game */
async function open() {
    await B.serve();
    const b = await B.open({ w: 400, h: 300 });
    await b.send('Page.navigate', { url: B.site.base + 'world/admin.html' });
    await B.sleep(500);
    for (const f of ['art/town.js', 'art/party.js', 'map.js', 'game.js', 'party.js', 'sound-make.js', 'music.js', 'sound.js']) await b.eval('new Promise(function (ok, no) { const s = document.createElement("script"); s.src = "/world/' + f + '"; s.onload = function () { ok(0); }; s.onerror = no; document.head.append(s); })');
    await b.eval('window.playScene = ' + play.toString() + ';0');
    return {
        scene: async function (s) {
            const r = await b.eval('window.playScene(' + JSON.stringify(s) + ',' + RATE + ')'), bytes = Buffer.from(r.pcm, 'base64');
            r.pcm = new Int16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
            return Object.assign(r, measure(r.pcm));
        },
        close: async function () { await b.close(); B.stop(); }
    };
}

module.exports = { SCENES: SCENES, open: open, measure: measure, wav: wav, RATE: RATE };

if (require.main === module) (async function () {
    const wanted = process.argv[2] ? process.argv[2].split(',') : Object.keys(SCENES), out = process.argv[3], page = await open();
    for (const name of wanted) {
        const r = await page.scene(SCENES[name]);
        console.log(name.padEnd(11) + ' loudness ' + r.all.toFixed(1) + '  loudest ' + r.most.toFixed(1) + '  peak ' + (20 * Math.log10(r.peak)).toFixed(1) + ' dB  jump ' + r.jump.toFixed(1) + ' at ' + r.jumpAt.toFixed(1) + ' s  voices ' + r.voices + (r.broken ? '  BROKEN ' + r.broken : '') + '  worked ' + (r.took / SCENES[name].long / 10).toFixed(1) + '%');
        console.log('            ' + r.seconds.slice(0, 110).map(function (v) { return Math.round(v); }).join(' '));
        if (out) { fs.mkdirSync(out, { recursive: true }); wav(path.join(out, name + '.wav'), r.pcm); }
    }
    await page.close();
})().catch(function (e) { console.error(e); process.exit(1); });
