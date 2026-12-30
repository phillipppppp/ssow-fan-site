/* ============================================================
   Whale World — tests for the sky: which light belongs to which time
   of the day, the slow way from one to the next, and when snow lies.

       node tools/test-world-sky.js

   Only the rules, without a browser. The page itself is tested in
   tools/test-world-page.js.
   ============================================================ */

'use strict';

const assert = require('assert');
const path = require('path');
const { execFileSync } = require('child_process');
const Sky = require('../world/sky.js');
const Draw = require('../world/draw.js');
const Map_ = require('../world/map.js');

let passed = 0, failed = 0;
function test(name, run) {
    try { run(); passed++; console.log('ok    ' + name); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e && e.message || e).split('\n').slice(0, 6).join('\n        ')); }
}

const NAMES = ['night', 'dawn', 'sunrise', 'day', 'sunset'];
/* a time of the day here, where this computer is */
const at = function (hour, minute, second, ms) { return new Date(2026, 11, 26, hour, minute || 0, second || 0, ms || 0); };
/* how much of each look there is: { night: 1 } or { night: 0.3, dawn: 0.7 } */
const parts = function (date) { const l = Sky.light(date), p = {}; p[l.from] = 1 - l.k; p[l.to] = (l.from === l.to ? p[l.from] : 0) + l.k; return p; };
const only = function (date, name) { const p = parts(date); assert.strictEqual(p[name], 1, date.toTimeString().slice(0, 8) + ' is ' + JSON.stringify(p) + ', not ' + name); };

/* ---------- the time of the day ---------- */

test('the timetable of the owner: 5-6 dawn, 6:00 sunrise, 7-17 day, 18:00 sunset, 19-5 night', function () {
    only(at(5, 30), 'dawn');
    only(at(6, 0), 'sunrise');
    for (let m = 7 * 60; m <= 17 * 60; m += 5) only(at(0, m), 'day');
    only(at(18, 0), 'sunset');
    for (let m = 19 * 60; m <= 29 * 60; m += 5) only(at(0, m % 1440), 'night');
});

test('between five and six it is dawn for most of the time, and at the end the sun comes up', function () {
    let most = 0;
    for (let m = 0; m < 60; m++) if ((parts(at(5, m)).dawn || 0) >= 0.5) most++;
    assert(most >= 35, 'only ' + most + ' minutes');
    assert(parts(at(5, 55)).sunrise > 0.7);
});

test('sunrise and sunset stay for a while before they go over', function () {
    for (let m = 0; m <= 15; m++) { only(at(6, m), 'sunrise'); only(at(18, m), 'sunset'); }
});

test('it changes slowly: no jump, every way from one look to the next takes 20 minutes or more', function () {
    let last = parts(at(0, 0)), fades = [], began = null;
    for (let s = 1; s <= 86400; s++) {
        const date = at(0, 0, s % 86400), now = parts(date);
        NAMES.forEach(function (n) { assert(Math.abs((now[n] || 0) - (last[n] || 0)) < 0.0015, n + ' jumps at ' + date.toTimeString().slice(0, 8)); });
        const moving = Object.keys(now).length > 1;
        if (moving && began === null) began = s;
        if (!moving && began !== null) { fades.push(s - began); began = null; }
        last = now;
    }
    assert.strictEqual(fades.length, 5, 'night, dawn, sunrise, day, sunset and night again: ' + fades);
    fades.forEach(function (f) { assert(f >= 20 * 60 - 2, 'one takes only ' + f + ' seconds'); });
});

test('it moves on with every moment, not once a minute', function () {
    const a = Sky.light(at(17, 30, 0, 0)).k, b = Sky.light(at(17, 30, 0, 200)).k;
    assert(b > a && b - a < 0.001, a + ' and ' + b);
});

test('the numbers are never outside of 0 to 1, and the looks are known', function () {
    for (let s = 0; s < 86400; s += 7) {
        const l = Sky.light(at(0, 0, s));
        assert(l.k >= 0 && l.k <= 1 && NAMES.includes(l.from) && NAMES.includes(l.to), JSON.stringify(l));
        assert(l.next === null || NAMES.includes(l.next));
    }
});

test('the look that comes next is known a few minutes before, so that its shadows are painted in time', function () {
    assert.strictEqual(Sky.light(at(16, 50)).next, null, 'much too early');
    assert.strictEqual(Sky.light(at(16, 58)).next, 'sunset');
    assert.strictEqual(Sky.light(at(17, 1)).to, 'sunset');
    assert.strictEqual(Sky.light(at(4, 58)).next, 'dawn');
    assert.strictEqual(Sky.light(at(18, 12)).next, 'night');
    /* when the day goes by faster, it wants to know earlier */
    assert.strictEqual(Sky.light(at(16, 0), 90 * 60000).next, 'sunset');
    /* also while one look is still going over into another */
    assert.strictEqual(Sky.light(at(5, 50), 45 * 60000).next, 'day');
});

test('the time where the player is counts, not that of another country', function () {
    const ask = 'const S = require(' + JSON.stringify(path.join(__dirname, '..', 'world', 'sky.js')) + '); const d = new Date(Date.UTC(2026, 11, 26, 12, 0)); console.log(d.getHours() + " " + S.light(d).from);';
    const there = function (zone) { return execFileSync(process.execPath, ['-e', ask], { env: Object.assign({}, process.env, { TZ: zone }) }).toString().trim(); };
    /* noon in Greenwich is 7 in the morning in New York, 9 in the evening in Tokyo and 1 in the night in Auckland */
    assert.strictEqual(there('America/New_York'), '7 day');
    assert.strictEqual(there('Asia/Tokyo'), '21 night');
    assert.strictEqual(there('Pacific/Auckland'), '1 night');
});

/* ---------- snow ---------- */

test('snow lies in December, this winter until 31 January, and never in the rest of the year', function () {
    [[2026, 11, 1], [2026, 11, 26], [2026, 11, 31, 23, 59], [2027, 0, 1], [2027, 0, 31, 23, 59, 59], [2027, 11, 5], [2030, 11, 24]].forEach(function (d) { assert.strictEqual(Sky.snow(new Date(...d)), true, d.join('-')); });
    [[2026, 10, 30, 23, 59], [2027, 1, 1], [2027, 5, 15], [2027, 10, 30], [2028, 0, 1], [2028, 0, 15]].forEach(function (d) { assert.strictEqual(Sky.snow(new Date(...d)), false, d.join('-')); });
});

/* ---------- the looks themselves ---------- */

test('there are five looks, from the darkest to the lightest: night, dawn, sunset, sunrise, day', function () {
    assert.deepStrictEqual(Object.keys(Draw.LOOKS).sort(), NAMES.slice().sort());
    const dark = function (n) { return Draw.LOOKS[n].dark; };
    assert(dark('night') > dark('dawn') && dark('dawn') > dark('sunset') && dark('sunset') > dark('sunrise') && dark('sunrise') > dark('day') && dark('day') === 0, NAMES.map(function (n) { return n + ' ' + dark(n); }).join());
    NAMES.forEach(function (n) { Draw.LOOKS[n].ambient.concat(Draw.LOOKS[n].far).forEach(function (v) { assert(v >= 0 && v <= 255 && Number.isInteger(v)); }); });
});

test('sunrise is soft pink, sunset is orange, dawn is violet', function () {
    const pink = Draw.LOOKS.sunrise, orange = Draw.LOOKS.sunset, violet = Draw.LOOKS.dawn;
    [pink.ambient, pink.far].forEach(function (c) { assert(c[0] > c[2] && c[2] >= c[1] - 4 && c[0] - c[1] > 25, 'sunrise ' + c); });
    assert(orange.ambient[0] > orange.ambient[1] && orange.ambient[1] > orange.ambient[2] + 20, 'sunset ' + orange.ambient);
    [violet.ambient, violet.far].forEach(function (c) { assert(c[2] > c[0] && c[0] > c[1], 'dawn ' + c); });
    /* softer than the sunset: lighter, and less strong colours */
    const light = function (c) { return c[0] + c[1] + c[2]; };
    assert(light(pink.ambient) + light(pink.far) > light(orange.ambient) + light(orange.far));
});

test('as long as it is dark, dark whales have a soft glow around them: it comes at sunset and goes at sunrise', function () {
    const L = Draw.LOOKS;
    ['night', 'dawn'].forEach(function (n) { assert(L[n].glow > 0.15 && L[n].glow < 0.4 && L[n].soft > 0.2 && L[n].body > 0.1, n); });
    assert(L.night.glow > L.dawn.glow && ['sunset', 'sunrise'].every(function (n) { return L[n].glow > 0 && L[n].glow < L.night.glow / 3; }) && !L.day.glow);
    /* the whole day in steps of a minute: never a jump */
    const at = function (m) { const l = Sky.light(new Date(2026, 11, 28, 0, m)); return Draw.mix(l.from, l.to, l.k).glow; };
    for (let m = 0; m < 1440; m++) assert(Math.abs(at(m + 1) - at(m)) < 0.02, 'a jump at minute ' + m);
    assert(at(12 * 60) === 0 && at(17 * 60 + 40) > 0 && at(18 * 60 + 40) > at(18 * 60) && at(6 * 60 + 40) < at(6 * 60));
});

test('where the light glitters on the water is known for every look that has a lamp burning', function () {
    NAMES.forEach(function (n) { if (Draw.LOOKS[n].dark) { assert(Map_.glitter[n] && Map_.glitter[n].wide > 0, n); assert.strictEqual(Draw.LOOKS[n].glitter.length, 3, n); } });
});

/* ---------- between two looks ---------- */

test('between two looks everything is between them, and at both ends it is exactly one of them', function () {
    const L = Draw.LOOKS, num = ['dark', 'soft', 'glow', 'body', 'mist'];
    [['night', 'dawn'], ['dawn', 'sunrise'], ['sunrise', 'day'], ['day', 'sunset'], ['sunset', 'night']].forEach(function (p) {
        const a = L[p[0]], b = L[p[1]], same = function (one, other) { num.forEach(function (n) { assert.strictEqual(one[n], other[n] || 0, p + ' ' + n); }); assert.deepStrictEqual([one.ambient, one.far], [other.ambient, other.far]); };
        same(Draw.mix(p[0], p[1], 0), a);
        same(Draw.mix(p[0], p[1], 1), b);
        for (const k of [0.1, 0.5, 0.9]) {
            const m = Draw.mix(p[0], p[1], k), between = function (v, x, y, what) { assert(v >= Math.min(x, y) - 1e-9 && v <= Math.max(x, y) + 1e-9, p + ' ' + what + ' at ' + k + ': ' + v + ', from ' + x + ' to ' + y); };
            num.forEach(function (n) { between(m[n], a[n] || 0, b[n] || 0, n); });
            ['ambient', 'far'].forEach(function (n) { m[n].forEach(function (v, i) { between(v, a[n][i], b[n][i], n); assert(Number.isInteger(v)); }); });
        }
        assert(Math.abs(Draw.mix(p[0], p[1], 0.5).dark - (a.dark + b.dark) / 2) < 1e-9);
    });
});

test('the light of the haze fades in and out in its own colour', function () {
    const half = Draw.mix('day', 'sunset', 0.5);
    assert.deepStrictEqual(half.haze, Draw.LOOKS.sunset.haze);
    assert(Math.abs(half.mist - Draw.LOOKS.sunset.mist / 2) < 1e-9);
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exitCode = failed ? 1 : 0;
