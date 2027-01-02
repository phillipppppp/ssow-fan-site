/* ============================================================
   Whale World — tests for the sound: world/sound-make.js, music.js,
   sound.js and sound-panel.js.

       node tools/test-world-sound.js            everything, about a minute
       node tools/test-world-sound.js quick      only what needs no browser
   ============================================================ */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Make = require('../world/sound-make.js');
const Music = require('../world/music.js');
const Sound = require('../world/sound.js');
const Party = require('../world/party.js');
const Map_ = require('../world/map.js');
const Sky = require('../world/sky.js');
const Game = require('../world/game.js');

const ROOT = path.join(__dirname, '..'), MINUTE = 60000, HOUR = 3600000;
let passed = 0, failed = 0;
async function test(name, run) {
    try { await run(); passed++; console.log('ok    ' + name); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e.message).split('\n').slice(0, 6).join('\n        ')); }
}
const near = function (a, b, off, what) { assert.ok(Math.abs(a - b) <= off, (what || '') + ' ' + a + ' is not ' + b); };

/* a desk without a loudspeaker: it writes down what is played, and when */
function paper(latency) {
    const d = {
        ctx: { currentTime: 0, outputLatency: latency || 0 }, played: [], levels: {}, loops: {}, cuts: [],
        hit: function (name, t, o, to) { d.played.push({ name: name, t: t, v: o.v, to: to, at: d.ctx.currentTime }); return true; },
        note: function (n, t, to) { d.played.push({ note: n, t: t, v: n.v, to: to, at: d.ctx.currentTime }); return true; },
        loop: function (name, level) { d.loops[name] = level; }, bus: function (name, level) { d.levels[name] = level; }, cut: function (g) { d.cuts.push(g.join()); }
    };
    return d;
}
const TREES = Map_.things.filter(function (t) { return t.art === 'tree' || t.art === 'pine'; });
/* plays `long` seconds. o: { from: ms from midnight, look, box, x, y, calm, walk, snowy, turn: [[second, ms from midnight], ...] } */
function play(o, long, d, band) {
    const desk = d || paper(o.latency), b = band || Sound.band(desk, function () { return 0.37; }), me = Object.assign(Game.whale(o.x || 640, o.y || 1030), { move: o.walk ? 'walk' : 'idle' }), birds = o.birds || [];
    const box = o.box || { x: me.x - 480, y: me.y - 330, w: 960, h: 540 }, from = desk.ctx.currentTime;
    for (let i = 0; i <= long * 60; i++) {
        const t = i / 60;
        desk.ctx.currentTime = from + t;
        const turn = (o.turn || []).filter(function (x) { return x[0] <= t; }).pop(), ms = turn ? turn[1] + (t - turn[0]) * 1000 : o.from + t * 1000;
        me.ms = t * 1000 * 100 / 60;
        if (o.each) o.each(t, birds);
        b.step({ me: me, eye: null, box: box, look: typeof o.look === 'function' ? o.look(t) : o.look || 'day', party: o.from === undefined ? null : { ms: ms }, calm: !!o.calm, snowy: !!o.snowy, birds: birds, trees: TREES, map: Map_ });
    }
    return { desk: desk, band: b, box: box };
}

(async function () {
    /* ---------- the sounds ---------- */

    const all = {};
    Make.NAMES.concat(Make.PARTY).forEach(function (n) { all[n] = Make.make(n); });
    await test('every sound is there, clean, and not silent', function () {
        Object.keys(all).forEach(function (n) {
            let most = 0;
            all[n].forEach(function (v) { assert.ok(Number.isFinite(v), n); most = Math.max(most, Math.abs(v)); });
            assert.ok(most > 0.25 && most <= 1, n + ' is ' + most + ' loud');
        });
    });
    await test('nothing clicks: every sound begins and ends in silence', function () {
        Object.keys(all).filter(function (n) { return !Make.LOOPS.includes(n); }).forEach(function (n) { const d = all[n]; assert.ok(Math.abs(d[0]) < 0.01 && Math.abs(d[d.length - 1]) < 0.01, n + ' ' + d[0] + ' ' + d[d.length - 1]); });
    });
    await test('what goes round and round has no seam', function () {
        Make.LOOPS.forEach(function (n) {
            const d = all[n];
            let usual = 0;
            for (let i = 1; i < d.length; i++) usual = Math.max(usual, Math.abs(d[i] - d[i - 1]));
            assert.ok(Math.abs(d[0] - d[d.length - 1]) <= usual, n);
        });
    });
    await test('a sound is the same every time, and on every device', function () { ['crowd', 'boom1', 'string50'].forEach(function (n) { assert.deepStrictEqual(Make.make(n), all[n]); }); });
    await test('the instruments are in tune', function () {
        const off = function (data, midi) {
            let best = 0, at = 0;
            for (let c = -40; c <= 40; c += 2) {
                const f = 440 * Math.pow(2, (midi - 69) / 12 + c / 1200);
                let a = 0, b = 0;
                for (let i = 0; i < 12000; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / 12000), v = data[i + 1500] * w; a += v * Math.cos(2 * Math.PI * f * i / Make.RATE); b += v * Math.sin(2 * Math.PI * f * i / Make.RATE); }
                if (a * a + b * b > best) { best = a * a + b * b; at = c; }
            }
            return at;
        };
        Make.STRINGS.forEach(function (m) { near(off(all['string' + m], m), 0, 4, 'string' + m); });
        Make.BOXES.forEach(function (m) { near(off(all['box' + m], m), 0, 4, 'box' + m); });
    });
    await test('a whistle is as long as a rocket needs to go up', function () { ['whistle1', 'whistle2', 'whistle3'].forEach(function (n) { near(all[n].length / Make.RATE * 1000, Party.RISE, 1); }); });
    await test('all sounds together take less memory than one photo', function () { assert.ok(Object.values(all).reduce(function (sum, d) { return sum + d.length * 4; }, 0) < 12e6); });

    /* ---------- the notes ---------- */

    const S = Music.SCORE, sum = function (bar) { return bar.reduce(function (n, x) { return n + x[1]; }, 0); };
    await test('every bar is full, and every melody is as long as its chords', function () {
        ['DAY', 'NIGHT'].forEach(function (when) { Object.keys(S[when]).forEach(function (k) { const bars = Music.read(S[when][k]); assert.strictEqual(bars.length, S[k[0]].split(' ').length, when + k); bars.forEach(function (b, i) { near(sum(b), 3, 1e-9, when + k + ' bar ' + (i + 1)); }); }); });
        [S.TUNE, S.SECOND].forEach(function (t) { const bars = Music.read(t); assert.strictEqual(bars.length, 16); bars.forEach(function (b, i) { near(sum(b), 4, 1e-9, 'bar ' + (i + 1)); }); });
    });
    await test('day and night fit together: every melody note that begins a bar belongs to the chord, or is one step beside it', function () {
        ['DAY', 'NIGHT'].forEach(function (when) {
            Object.keys(S[when]).forEach(function (k) {
                Music.read(S[when][k]).forEach(function (bar, i) {
                    if (bar[0][0] === null) return;
                    const c = Music.chord(S[k[0]].split(' ')[i]), notes = c.notes.concat(c.bass).map(function (m) { return m % 12; }), far = Math.min.apply(null, notes.map(function (n) { const d = Math.abs(n - bar[0][0] % 12); return Math.min(d, 12 - d); }));
                    assert.ok(far <= 2, when + k + ' bar ' + (i + 1));
                });
            });
        });
    });
    await test('"Auld Lang Syne" is the real melody', function () {
        /* the first line as it stands in every song book, in F: Should auld acquaintance be forgot, and never brought to mind? */
        assert.strictEqual(Music.read(S.TUNE).slice(0, 4).flat().map(function (n) { return n[0]; }).join(), 'F4 F4 F4 A4 G4 F4 G4 A4 F4 F4 A4 C5 D5 D5'.split(' ').map(Music.midi).join());
        const a = Music.auld(), tune = a.notes.filter(function (n) { return n.lead; });
        assert.strictEqual(tune[0].m % 12, 0); assert.strictEqual(tune[1].m - tune[0].m, 5);       /* "Should auld": up a fourth */
        assert.ok(a.long > 60 && a.long < 90);
    });
    await test('the harbour music is long, different every time, and rests at its end', function () {
        const one = Music.harbour(0), two = Music.harbour(1);
        assert.ok(one.long > 200, 'only ' + one.long + ' s');
        assert.strictEqual(one.long, two.long);
        [one.day, one.night].forEach(function (l) { const end = Math.max.apply(null, l.map(function (n) { return n.t + n.d; })); assert.ok(one.long - end > 8, 'the rest is only ' + (one.long - end)); });
        const who = function (h) { return h.day.filter(function (n) { return n.lead; }).map(function (n) { return n.i; }).join(); };
        assert.notStrictEqual(who(one), who(two));
        const guitar = function (h) { return h.day.filter(function (n) { return !n.lead; }).map(function (n) { return n.m; }).join(); };
        assert.notStrictEqual(guitar(one), guitar(two)); assert.notStrictEqual(guitar(one), guitar(Music.harbour(2)));
        assert.deepStrictEqual(Music.harbour(1), two);
    });
    await test('the notes come one after the other, and every one has a sound', function () {
        const known = ['string', 'box', 'flute', 'reed', 'pad', 'bass', 'pulse', 'soft', 'tri', 'kick', 'snare', 'hat'];
        [Music.harbour(0).day, Music.harbour(0).night, Music.auld().notes].forEach(function (l) { l.forEach(function (n, i) { assert.ok(known.includes(n.i) && Number.isInteger(n.m) && n.d > 0 && n.v > 0 && n.v <= 1.05 && n.t >= (i ? l[i - 1].t : 0), JSON.stringify(n)); }); });
    });

    /* ---------- close and far ---------- */

    await test('close is louder: fountain, water', function () {
        const f = function (x, y) { return Sound.places(x, y, Map_); };
        assert.ok(f(930, 1010).fountain.level > 0.6); assert.ok(f(1300, 880).fountain.level < f(1130, 880).fountain.level); assert.strictEqual(f(200, 300).fountain.level, 0);
        assert.ok(f(500, 1146).sea.level > 0.9 && f(500, 900).sea.level < 0.4 && f(500, 400).sea.level === 0);
        assert.ok(f(1200, 880).fountain.side < 0 && f(600, 880).fountain.side > 0, 'it comes from the side where it is');
        let last = 2;
        for (let y = 1140; y > 300; y -= 20) { const l = f(500, y).sea.level; assert.ok(l <= last); last = l; }
    });
    await test('steps sound when the foot comes down: on stone and in snow, and not while standing', function () {
        const names = function (o) { return play(Object.assign({ x: 1180, y: 990 }, o), 3).desk.played.filter(function (p) { return /^(stone|snow)/.test(p.name); }); };
        const stone = names({ walk: true }), snow = names({ walk: true, snowy: true });
        assert.strictEqual(stone.length, 16, 'one every 0.18 seconds'); assert.ok(stone.every(function (p) { return /^stone/.test(p.name); }) && snow.every(function (p) { return /^snow/.test(p.name); }) && snow.length === 16);
        assert.strictEqual(names({}).length, 0);
        /* and the same moment as the footprint of game.js */
        const me = Object.assign(Game.whale(0, 0), { move: 'walk' }), prints = Game.prints(), at = [];
        for (let i = 0; i <= 180; i++) { me.ms = i / 60 * 1000 * 100 / 60; const n = prints.list.length; prints.walk(me, i * 1000 / 60, true); if (prints.list.length > n && i) at.push(i / 60); }
        snow.forEach(function (p, i) { near(p.t, at[i], 0.001); });
    });
    await test('doves that fly off flap their wings, birds sing by day and sleep at night', function () {
        const birds = function () { return [{ kind: 'dove', home: 660, x: 660, on: 1030, y: 1030, state: 'sit' }]; }, off = function (t, b) { if (t > 1) b[0].state = 'off'; };
        assert.strictEqual(play({ birds: birds(), each: off }, 3).desk.played.filter(function (p) { return p.name === 'wings'; }).length, 1);
        const songs = function (look) { return play({ birds: birds(), look: look, x: 420, y: 800 }, 60).desk.played.filter(function (p) { return /^(chirp|coo|gull)/.test(p.name); }).length; };
        assert.ok(songs('day') > 5); assert.strictEqual(songs('night'), 0);
    });

    /* ---------- the music in the game ---------- */

    await test('by day the day track, at night the night track, in the evening both', function () {
        const level = function (look) { const r = play({ look: look }, 6); return [r.desk.levels.day, r.desk.levels.night]; };
        assert.deepStrictEqual(level('day').map(function (v) { return v > 0.01; }), [true, false]); assert.deepStrictEqual(level('night').map(function (v) { return v > 0.01; }), [false, true]);
        assert.deepStrictEqual(level('sunset').map(function (v) { return v > 0.2; }), [true, true]);
        assert.ok(level('night')[1] < level('day')[0], 'the night is softer');
    });
    await test('they blend slowly: even when the clock is turned, it takes over half a minute', function () {
        const r = play({ look: function (t) { return t < 5 ? 'day' : 'night'; } }, 15);
        assert.ok(r.desk.levels.day > 0.85, 'after 10 seconds there is still most of the day: ' + r.desk.levels.day);
        play({ look: 'night' }, 32, r.desk, r.band); assert.ok(r.desk.levels.day < 0.01);
    });
    await test('through a real evening the blend follows the sky', function () {
        let last = -1;
        for (let m = 16 * 60; m <= 19 * 60 + 5; m += 5) { const n = Sound.night(Sky.light(new Date(2026, 11, 28, 0, m))); assert.ok(n >= last - 1e-9 && n - last < 0.15 || last < 0, m + ' ' + n); last = n; }
        assert.strictEqual(last, 1); assert.strictEqual(Sound.night(Sky.light(new Date(2026, 11, 28, 12))), 0);
    });
    await test('only one melody plays at a time', function () {
        const lead = play({ look: 'sunset' }, 60).desk.played.filter(function (p) { return p.note && p.note.lead; });
        assert.ok(lead.length > 15); assert.strictEqual(new Set(lead.map(function (p) { return p.to + p.note.part; })).size, new Set(lead.map(function (p) { return p.note.part; })).size);
    });
    await test('the music goes on and on, no note is missing or late', function () {
        const r = play({}, 270), notes = r.desk.played.filter(function (p) { return p.note; }), first = Music.harbour(0).day.length;
        assert.ok(notes.length > first && notes.slice(0, first).every(function (p, i) { return p.note.m === Music.harbour(0).day[i].m; }));
        notes.forEach(function (p) { assert.ok(p.t >= p.at && p.t < p.at + 1, 'at ' + p.at + ' for ' + p.t); });
    });

    /* ---------- New Year ---------- */

    const T0 = 0;                                                                 /* the desk begins at 0 and the party at `from` */
    const heard = function (r, name) { return r.desk.played.filter(function (p) { return name.test(p.name || ''); }); };
    await test('a tick for each of the last ten seconds, right when the number changes, and none after', function () {
        const ticks = heard(play({ from: -15000 }, 25), /^(tick|tock)$/);
        assert.strictEqual(ticks.length, 10);
        ticks.forEach(function (p, i) { near(p.t - T0, 5 + i, 0.02); const ms = -15000 + p.t * 1000 + 25; assert.strictEqual(Party.at(new Date(new Date(Party.YEAR, 0, 1).getTime() + ms)).count, 10 - i); });
    });
    await test('midnight: the bell, everybody cheers, the ships answer, and then the song', function () {
        const r = play({ from: -5000 }, 100);
        near(heard(r, /^bell$/)[0].t, 5, 0.02); near(heard(r, /^cheer$/)[0].t, 5.06, 0.02); assert.ok(heard(r, /^horn/).length >= 2);
        const song = r.desk.played.filter(function (p) { return p.to === 'song'; });
        assert.strictEqual(song.length, Music.auld().notes.length); near(song[0].t, 5 + Sound.SONG / 1000, 0.02);
    });
    await test('the harbour music is gone before the ticks, stays away for the song, and comes back', function () {
        assert.strictEqual(Sound.party(-10000).music, 0); assert.strictEqual(Sound.party(60000).music, 0); assert.ok(Sound.party(10 * MINUTE).music > 0.4); assert.ok(Sound.party(-2 * HOUR).music > 0.5);
        const r = play({ from: -10000 }, 20); assert.strictEqual(r.desk.played.filter(function (p) { return p.to === 'day' || p.to === 'night'; }).length, 0);
    });
    await test('people talk in the evening, more and more until midnight, and go home in the night', function () {
        const c = function (h) { return Sound.party(h * HOUR).crowd; };
        assert.strictEqual(c(-6), 0); assert.ok(c(-5) > 0.2 && c(-1) > c(-5) && c(-0.02) > c(-1)); assert.strictEqual(c(3), 0); assert.ok(c(20) > 0.3);
        assert.strictEqual(play({}, 1).desk.loops.crowd, 0);
    });

    /* what flies in the part of the map on the screen: every burst from one moment to another */
    const flying = function (box, from, to, calm) { const list = new Map(); for (let ms = from; ms <= to; ms += 100) Party.bursts(ms, box, calm).forEach(function (b) { list.set(b.born + ' ' + b.x + ' ' + b.y, b); }); return Array.from(list.values()); };
    for (const s of [['a computer', 960, 540], ['a phone', 390, 844], ['a small phone, close', 200, 420], ['a big screen, far', 1920, 1080]]) {
        await test('fireworks, ' + s[0] + ': every boom belongs to a burst that you see, and comes at that moment', function () {
            const from = 30000, r = play({ from: from, box: { x: 960 - s[1] / 2, y: 740 - s[2] / 2, w: s[1], h: s[2] } }, 20), seen = flying(r.box, from - 3000, from + 23000);
            const booms = heard(r, /^(boom|pop|big)/), whistles = heard(r, /^whistle/), crackles = heard(r, /^(crackle|rain)/), ms = function (p) { return from + p.t * 1000; };
            assert.ok(booms.length > 12, 'only ' + booms.length);
            booms.forEach(function (p) { assert.ok(seen.some(function (b) { return Math.abs(b.born - ms(p)) < 25; }), 'a boom at ' + ms(p) + ' without a burst'); });
            whistles.forEach(function (p) { assert.ok(seen.some(function (b) { return Math.abs(b.born - Party.RISE - ms(p)) < 25; }), 'a whistle without a rocket'); });
            crackles.forEach(function (p) { assert.ok(seen.some(function (b) { return Math.abs(b.born + Party.blinks(b.kind) - ms(p)) < 25; }), 'a crackle without sparks'); });
            /* and the other way round: nothing bursts in silence, once everything is on its way */
            seen.filter(function (b) { return b.born > from + 1000 && b.born < from + 18000; }).forEach(function (b) { assert.ok(booms.some(function (p) { return Math.abs(b.born - ms(p)) < 25; }), 'a silent ' + b.kind + ' at ' + b.born); });
        });
    }
    await test('fireworks: the big golden one booms the deepest, a ring only pops', function () {
        const box = { x: 0, y: 0, w: 900, h: 900 }, one = function (kind) { return Sound.rocket({ kind: kind, x: 450, y: 450, born: 5000, turn: 0.1 }, box, 1, false); };
        assert.strictEqual(one('tail')[1][1], 'big'); assert.match(one('ring')[1][1], /^pop/); assert.match(one('ball')[1][1], /^boom/); assert.strictEqual(one('rain')[2][1], 'rain');
        assert.ok(Sound.rocket({ kind: 'ball', x: 890, y: 450, born: 0, turn: 0 }, box, 1)[1][2] < one('ball')[1][2], 'at the edge it is quieter'); assert.ok(Sound.rocket({ kind: 'ball', x: 890, y: 450, born: 0, turn: 0 }, box, 1)[1][4] > 0.5, 'and on the right');
    });
    await test('fireworks: with less motion nothing blinks, so nothing crackles', function () { const r = play({ from: 30000, calm: true }, 20); assert.strictEqual(heard(r, /^(crackle|rain)/).length, 0); assert.ok(heard(r, /^(boom|pop|big)/).length > 3); });
    await test('fireworks begin softly, and there are never too many sounds at once', function () {
        assert.strictEqual(Sound.gently(0), 0.5); assert.strictEqual(Sound.gently(12000), 1); assert.strictEqual(Sound.gently(19 * HOUR + 500) < 0.6, true);
        const r = play({ from: -3000, box: { x: 0, y: 0, w: 1920, h: 1480 } }, 5);
        assert.ok(heard(r, /^(boom|pop|big)/).filter(function (p) { return Math.abs(p.t - 3) < 0.03; }).length <= 5, 'the first ones at midnight');
    });
    await test('headphones that are slow get everything a bit earlier', function () {
        const late = heard(play({ from: -15000, latency: 0.2 }, 25), /^(tick|tock)$/); assert.strictEqual(late.length, 10); near(late[0].t, 4.8, 0.02);
    });
    await test('when the clock is turned, or the page was away, nothing old is played', function () {
        const r = play({ from: -9500, turn: [[5, 60000]] }, 12);
        assert.ok(r.desk.cuts.length >= 1); assert.strictEqual(heard(r, /^(bell|cheer)$/).length, 0); assert.ok(heard(r, /^(tick|tock)$/).length <= 6);
        const song = r.desk.played.filter(function (p) { return p.to === 'song'; }), into = (60000 - Sound.SONG) / 1000;
        assert.ok(song.length > 20); near(song[0].note.t, into, 0.6, 'the song goes on in the middle:');
    });
    await test('on the evening of 1 January the song and the fireworks come every half hour', function () {
        const half = 18.5 * HOUR; assert.ok(Sound.party(half + 4000).song !== null && Sound.party(half + 30 * MINUTE + 4000).song !== null); assert.strictEqual(Sound.party(half + 15 * MINUTE).song, null);
    });

    /* ---------- what is remembered ---------- */

    await test('volumes: remembered, and nonsense is forgotten', function () {
        assert.deepStrictEqual(Sound.remembered(null), { music: 0.6, sounds: 0.7, mute: false });
        assert.deepStrictEqual(Sound.remembered('{"music":0,"sounds":1,"mute":true}'), { music: 0, sounds: 1, mute: true });
        ['{', '[]', 'null', '{"music":7,"sounds":"x","mute":"yes"}', '{"music":-1}'].forEach(function (t) { assert.deepStrictEqual(Sound.remembered(t), { music: 0.6, sounds: 0.7, mute: false }); });
    });
    await test('nothing is loaded from anywhere: no sound files, no addresses', function () {
        ['sound-make.js', 'music.js', 'sound.js', 'sound-panel.js'].forEach(function (f) { const t = fs.readFileSync(path.join(ROOT, 'world', f), 'utf8'); assert.ok(!/fetch\(|XMLHttpRequest|decodeAudioData|https?:\/\/(?!www\.w3\.org\/2000\/svg)|\.(mp3|ogg|wav|m4a)\b/.test(t), f); });
        const files = []; (function walk(d) { fs.readdirSync(d, { withFileTypes: true }).forEach(function (e) { if (e.isDirectory()) walk(path.join(d, e.name)); else files.push(e.name); }); })(path.join(ROOT, 'world'));
        assert.ok(!files.some(function (f) { return /\.(mp3|ogg|wav|m4a|flac|webm|mid)$/i.test(f); }));
    });

    if (process.argv[2] !== 'quick') await inBrowser();
    console.log('\n' + passed + ' passed, ' + failed + ' failed');
    setTimeout(function () { process.exit(failed ? 1 : 0); }, 1400);

    async function inBrowser() {
        /* ---------- how loud it really is: played into numbers, see world-listen-check.js ---------- */

        const Listen = require('./world-listen-check.js'), page = await Listen.open(), S_ = Listen.SCENES, r = {};
        for (const n of ['day', 'night', 'midnight', 'phone', 'wide', 'enter', 'calm']) r[n] = await page.scene(S_[n]);
        const quiet = await page.scene({ long: 14, look: 'day', x: 200, y: 660, w: 960, h: 540, only: 'sounds' }), beside = await page.scene({ long: 14, look: 'day', x: 930, y: 1032, w: 960, h: 540, only: 'sounds' });
        await page.close();
        await test('loudness: nothing ever distorts, also not in the big show', function () { Object.keys(r).forEach(function (n) { assert.strictEqual(r[n].broken, 0); assert.ok(r[n].peak < 0.7, n + ' ' + r[n].peak); }); });
        await test('loudness: the music is a background, and the night is softer than the day', function () { near(r.day.all, -26, 3, 'day'); assert.ok(r.night.all < r.day.all - 1.5, r.night.all + ' and ' + r.day.all); });
        await test('loudness: fireworks are never suddenly loud', function () {
            ['midnight', 'phone', 'wide', 'enter', 'calm'].forEach(function (n) { assert.ok(r[n].jump < 9, n + ' jumps by ' + r[n].jump.toFixed(1) + ' at ' + r[n].jumpAt); assert.ok(r[n].most < -16, n + ' ' + r[n].most.toFixed(1)); });
        });
        await test('loudness: beside the fountain it is louder than far away', function () { assert.ok(beside.all > quiet.all + 4, beside.all + ' ' + quiet.all); });

        /* ---------- on the page ---------- */

        const B = require('./world-browser.js'), Phone = require('./world-phone.js'), server = Phone.serve({});
        await new Promise(function (ok) { server.listen(0, '127.0.0.1', ok); });
        const own = 'http://127.0.0.1:' + server.address().port + '/', b = await B.open({ w: 1000, h: 700, own: own, flags: ['--autoplay-policy=user-gesture-required'] });
        const state = function () { return b.eval('(function () { const a = World.sound.inside(); return a.ctx ? a.ctx.state : "none"; })()'); };
        const until = async function (js, what) { for (let i = 0; i < 100; i++) { if (await b.eval('!!(' + js + ')')) return; await B.sleep(100); } throw new Error('waited too long for: ' + what); };
        const visit = async function () { await b.send('Page.navigate', { url: own + 'world/listen' }); await B.sleep(400); await until('window.World && World.scene && World.scene.me && document.getElementById("listen")', 'the town'); };
        const gain = function (js) { return b.eval('World.sound.inside().desk.' + js + '.gain.value'); };
        try {
            await visit();
            await test('page: silent before the first tap, then it fades in', async function () {
                assert.strictEqual(await state(), 'none');
                await B.sleep(600); assert.strictEqual(await state(), 'none');
                await b.click('#who'); await until('World.sound.inside().ctx && World.sound.inside().ctx.state === "running"', 'the sound');
                await B.sleep(700); const early = await gain('soft'); assert.ok(early > 0.02 && early < 0.5, 'after a moment ' + early);
                await B.sleep(4000); near(await gain('soft'), 1, 0.01);
                await b.click('#who');
            });
            await test('page: the sounds are made beside the game, by a worker', async function () { await until('World.sound.inside().made.size >= ' + Make.NAMES.length, 'all sounds'); assert.strictEqual(await b.eval('World.sound.inside().worker'), true); assert.strictEqual(await b.eval('World.sound.inside().made.has("crowd")'), false, 'New Year is only made when it is needed'); });
            await test('page: mute is the first thing in the settings, and turns everything off and on again', async function () {
                await b.click('#mixer'); assert.strictEqual(await b.eval('(function (e) { return e.querySelector("input").id + " " + e.innerText.trim(); })(document.getElementById("mixer-menu").firstElementChild)'), 'mute Mute all sound');
                await b.click('#mute'); await until('World.sound.inside().ctx.state === "suspended"', 'silence'); assert.strictEqual(await b.eval('document.getElementById("mute").checked'), true);
                const bar = function () { return b.eval('getComputedStyle(document.getElementById("volume-music")).getPropertyValue("--gold").trim()'); }, grey = await bar();
                await b.click('#town'); await B.sleep(300); assert.strictEqual(await state(), 'suspended', 'a tap on the town must not turn it on again');
                await b.press('KeyM', 30); await until('World.sound.inside().ctx.state === "running"', 'the sound'); assert.strictEqual(await b.eval('document.getElementById("mute").checked'), false, 'the M key and the settings say the same');
                assert.notStrictEqual(await bar(), grey, 'the bars are grey only while it is muted');
            });
            await test('page: music and sounds have a volume each', async function () {
                await b.click('#mixer');
                const slide = function (id, v) { return b.eval('(function () { const f = document.getElementById("' + id + '"); f.value = ' + v + '; f.dispatchEvent(new Event("input", { bubbles: true })); return 0; })()'); };
                await slide('volume-music', 0); await B.sleep(400);
                assert.ok(await gain('buses.music') < 0.001 && await gain('buses.sounds') > 0.3);
                await slide('volume-sounds', 100); await B.sleep(400); assert.ok(await gain('buses.sounds') > 0.8);
                await b.click('#mixer'); assert.strictEqual(await b.eval('document.getElementById("mixer-menu").hidden'), true);
            });
            await test('page: a hidden tab is silent, and goes on when you come back', async function () {
                const hide = function (yes) { return b.eval('Object.defineProperty(document, "hidden", { configurable: true, get: function () { return ' + yes + '; } }); document.dispatchEvent(new Event("visibilitychange"));0'); };
                await hide(true); await until('World.sound.inside().ctx.state === "suspended"', 'silence');
                const at = await b.eval('World.sound.inside().ctx.currentTime'); await B.sleep(400); assert.strictEqual(await b.eval('World.sound.inside().ctx.currentTime'), at);
                await hide(false); await until('World.sound.inside().ctx.state === "running"', 'the sound');
            });
            await test('page: the choice is remembered, also that it is off', async function () {
                await b.click('#mixer'); await b.click('#mute'); await visit(); assert.strictEqual(await b.eval('document.getElementById("mute").checked'), true);
                assert.deepStrictEqual(await b.eval('World.sound.volumes()'), { music: 0, sounds: 1, mute: true });
                await b.click('#who'); await B.sleep(300); assert.strictEqual(await state(), 'none', 'who turned it off hears nothing next time');
                await b.click('#who'); await b.click('#mixer'); await b.click('#mute'); await b.click('#mixer'); await until('World.sound.inside().ctx && World.sound.inside().ctx.state === "running"', 'the sound');
            });
            await test('page: at a door you hear the handle, and the door when you go in', async function () {
                const spot = Map_.doors[0].back;
                await b.eval('window.heard = []; (function () { const d = World.sound.inside().desk, hit = d.hit; d.hit = function (name) { heard.push(name); return hit.apply(null, arguments); }; })(); document.getElementById("enter").addEventListener("click", function (e) { e.preventDefault(); });0');
                await until('World.sound.inside().made.size >= ' + Make.NAMES.length, 'all sounds');
                await b.put(spot.x, spot.y); await B.sleep(200); assert.ok((await b.eval('heard.join()')).includes('handle'));
                await b.press('Enter', 30); assert.ok((await b.eval('heard.join()')).includes('doorLounge'));
            });
            await test('page: every button of the listening page does something, without an error', async function () {
                const n = await b.eval('document.querySelectorAll("#listen .Listen-row button").length'); assert.ok(n > 30);
                for (let i = 0; i < n; i++) { await b.eval('document.querySelectorAll("#listen .Listen-row button")[' + i + '].click();0'); await B.sleep(60); }
                await B.sleep(900); assert.deepStrictEqual(b.errors, []);
            });
            await test('page: the game itself has the sound too, with its buttons', async function () {
                await b.send('Page.navigate', { url: own + 'world/' }); await B.sleep(500); await until('window.World && World.ready', 'the town'); assert.deepStrictEqual(await b.eval('[!!World.sound && World.sound.can].concat(["mute", "mixer", "volume-music", "volume-sounds"].map(function (id) { return !!document.getElementById(id); })).join()'), 'true,true,true,true,true');
                assert.strictEqual(await b.eval('!!document.getElementById("listen")'), false, 'the list for listening stays at home');
            });
        } finally { await b.close(); server.close(); }
    }
})();
