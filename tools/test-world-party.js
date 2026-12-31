/* ============================================================
   Whale World — tests for New Year: when the party is on, the
   countdown, the fireworks, and the square with its party lights and
   the big 2027.

       node tools/test-world-party.js

   Only the rules and the pictures, without a browser. The page itself
   is tested in tools/test-world-page.js.
   ============================================================ */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Paint = require('./world-paint.js');
const Make = require('./world-art.js');
const Party = require('../world/party.js');
const TownArt = require('../world/art/town.js');
const PartyArt = require('../world/art/party.js');
const Map_ = require('../world/map.js');
const Draw = require('../world/draw.js');
const Game = require('../world/game.js');

let passed = 0, failed = 0;
function test(name, run) {
    try { run(); passed++; console.log('ok    ' + name); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e && e.message || e).split('\n').slice(0, 6).join('\n        ')); }
}

const SECOND = 1000, MINUTE = 60000, HOUR = 3600000;
const MIDNIGHT = new Date(2027, 0, 1).getTime();
const after = function (ms) { return new Date(MIDNIGHT + ms); };      /* below 0: before midnight */

/* ============================================================
   When
   ============================================================ */

test('the party is on from 31 December 18:00 to 1 January 23:59', function () {
    assert.strictEqual(Party.at(new Date(2026, 11, 31, 17, 59, 59, 999)), null);
    assert(Party.at(new Date(2026, 11, 31, 18, 0)));
    for (let t = -6 * HOUR; t < 24 * HOUR; t += 7 * MINUTE) assert(Party.at(after(t)), after(t) + '');
    assert(Party.at(new Date(2027, 0, 1, 23, 59, 59, 999)));
    assert.strictEqual(Party.at(new Date(2027, 0, 2, 0, 0)), null);
});

test('and on no other day, not in another year either', function () {
    for (let d = 0; d < 800; d++) {
        const noon = new Date(2026, 0, 1 + d, 20, 0), on = noon.getFullYear() === 2026 ? noon.getMonth() === 11 && noon.getDate() === 31 : noon.getFullYear() === 2027 && noon.getMonth() === 0 && noon.getDate() === 1;
        assert.strictEqual(!!Party.at(noon), on, noon.toDateString());
    }
});

test('its picture is fetched a few minutes ahead, so that it starts in time', function () {
    assert.strictEqual(Party.near(new Date(2026, 11, 31, 17, 40)), false);
    assert.strictEqual(Party.near(new Date(2026, 11, 31, 17, 58)), true);
    assert.strictEqual(Party.near(new Date(2027, 0, 1, 12, 0)), true);
    assert.strictEqual(Party.near(new Date(2027, 0, 2, 0, 0)), false);
    assert.strictEqual(Party.near(new Date(2026, 5, 15, 12, 0)), false);
});

test('ten seconds before midnight the countdown runs from 10 to 1, one number a second', function () {
    assert.strictEqual(Party.at(after(-10001)).count, 0);
    for (let n = 10; n >= 1; n--) [0, 1, 500, 999].forEach(function (ms) { assert.strictEqual(Party.at(after(-n * SECOND + ms)).count, n, n + ' and ' + ms + ' ms'); });
    [0, 1, 5000, HOUR].forEach(function (ms) { assert.strictEqual(Party.at(after(ms)).count, 0); });
});

test('the pixel letters: 17 high, every row as wide as the others, and there is one for every sign that is needed', function () {
    const Letters = require('../world/letters.js');
    Object.keys(Letters.rows).forEach(function (k) { const r = Letters.rows[k]; assert.strictEqual(r.length, 17, k); assert.ok(r.every(function (x) { return x.length === r[0].length && /^[#.]+$/.test(x); }), k); });
    Array.from('HAPPYNEWYEAR' + Party.YEAR + '!0123456789').forEach(function (c) { assert.ok(Letters.rows[c], 'no ' + c); });
    assert.deepStrictEqual(Letters.plan('Happy New Year 2027!', { w: 960, h: 200 }, 1).lines, ['HAPPY NEW YEAR 2027!']); assert.strictEqual(Letters.plan('Happy New Year 2027!', { w: 338, h: 120 }, 2).lines.length > 1, true);
});

/* what is written: 0 the town, 1 the dark edge, 2 gold; n: so many pixels for one of a letter */
const SAID = ['10', '9', '8', '7', '6', '5', '4', '3', '2', '1', 'HAPPY NEW YEAR ' + Party.YEAR + '!', 'HAPPY NEW YEAR', 'HAPPY', 'NEW YEAR', Party.YEAR + '!'];
function openings(m) {                                              /* where the town shows through and gold or edge is all around it */
    const h = m.length, w = m[0].length, seen = new Uint8Array(w * h), out = [];
    const fill = function (y, x) { const todo = [[y, x]], c = []; while (todo.length) { const p = todo.pop(), a = p[0], b = p[1]; if (a < 0 || b < 0 || a >= h || b >= w || seen[a * w + b] || m[a][b]) continue; seen[a * w + b] = 1; c.push(p); todo.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); } return c; };
    for (let x = 0; x < w; x++) { fill(0, x); fill(h - 1, x); }
    for (let y = 0; y < h; y++) { fill(y, 0); fill(y, w - 1); }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fill(y, x); if (c.length) out.push(c); }
    return out;
}
test('the pixel letters have a thin edge: one letter pixel, and one more of shadow below', function () {
    const Letters = require('../world/letters.js');
    SAID.forEach(function (text) { [1, 2, 4].forEach(function (n) {
        const m = Letters.cells([text], n), gold = function (y, x) { return !!m[y] && m[y][x] === 2; };
        m.forEach(function (row, y) { row.forEach(function (v, x) {
            if (v !== 1) return;
            let near = false; for (let a = -2 * n; a <= n && !near; a++) for (let b = -n; b <= n && !near; b++) near = gold(y + a, x + b);
            assert.ok(near, text + ' x' + n + ': too much edge at ' + x + ', ' + y);
        }); });
        m.forEach(function (row, y) { row.forEach(function (v, x) { if (v === 2) [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(function (d) { assert.ok(m[y + d[0]][x + d[1]], text + ' x' + n + ': gold without an edge at ' + x + ', ' + y); }); }); });
    }); });
});
test('the town shows cleanly through the numbers and the wish: open where they are open, and no small squares left over', function () {
    const Letters = require('../world/letters.js'), want = { 10: 1, 9: 1, 8: 2, 7: 0, 6: 1, 5: 0, 4: 1, 3: 0, 2: 0, 1: 0 };
    SAID.forEach(function (text) { [1, 2, 4].forEach(function (n) {
        const all = openings(Letters.cells([text], n));
        all.forEach(function (c) {
            const xs = c.map(function (p) { return p[1]; }), ys = c.map(function (p) { return p[0]; }), wide = Math.max.apply(null, xs) - Math.min.apply(null, xs) + 1, high = Math.max.apply(null, ys) - Math.min.apply(null, ys) + 1;
            assert.ok(c.length >= 5 * n * n && wide >= 2 * n && high >= 2 * n, text + ' x' + n + ': a leftover of ' + c.length / n / n + ' at ' + xs[0] / n + ', ' + ys[0] / n);
        });
        if (want[text] !== undefined) assert.strictEqual(all.length, want[text], text + ' x' + n);
    }); });
});

test('the wish comes at midnight and stays for a while, not longer', function () {
    assert.strictEqual(Party.at(after(-1)).wish, false);
    assert.strictEqual(Party.at(after(0)).wish, true);
    assert.strictEqual(Party.at(after(8000)).wish, true);
    assert.strictEqual(Party.at(after(20000)).wish, false);
});

/* ============================================================
   The fireworks
   ============================================================ */

const ALL = { x: 0, y: 0, w: Map_.w, h: Map_.h };
const burstsAt = function (ms, box, calm) { return Party.bursts(ms, box || ALL, !!calm); };

test('nothing bursts before midnight: only in the last second of the countdown the first rockets go up', function () {
    for (let t = -6 * HOUR; t < -SECOND; t += 3 * MINUTE) assert.strictEqual(burstsAt(t).length, 0, t + '');
    for (let t = -12000; t < -SECOND; t += 37) assert.strictEqual(burstsAt(t).length, 0, t + '');
    for (let t = -SECOND; t < 0; t += 9) burstsAt(t).forEach(function (b) { assert(b.age < 0, 'one bursts at ' + t); });
    assert(burstsAt(-300).length >= 12, 'only ' + burstsAt(-300).length + ' rockets on their way');
});

test('they burst exactly at midnight, everywhere on the square', function () {
    assert(burstsAt(0).filter(function (b) { return b.age === 0; }).length >= 12);
    for (let x = 0; x <= Map_.w - 390; x += 85) for (let y = 0; y <= Map_.h - 664; y += 68) assert(burstsAt(300, { x: x, y: y, w: 390, h: 664 }).some(function (b) { return b.age === 300 && b.x > x && b.x < x + 390 && b.y > y && b.y < y + 664; }), 'nothing to see at ' + x + ',' + y);
});

test('one of the first is the tail of a whale, right above the 2027', function () {
    const b = burstsAt(500, { x: Map_.open.x - 195, y: Map_.open.y - 332, w: 390, h: 664 }).find(function (one) { return one.kind === 'tail'; });
    assert(b, 'no tail');
    assert(Math.abs(b.x - Map_.open.x) <= 1, 'it is at ' + b.x + ', the 2027 at ' + Map_.open.x);
    assert(b.y < Map_.open.y - 58 - 120 && b.y > Map_.open.y - 332, 'it is at ' + b.y);
});

test('in the big show every phone has a few of them in the air, all the time', function () {
    for (let x = 0; x <= Map_.w - 390; x += 170) for (let y = 0; y <= Map_.h - 664; y += 136) {
        let quiet = 0, most = 0, sum = 0, n = 0;
        for (let t = 300; t < 60000; t += 100) {
            /* those that shine well and of which you see more than half */
            const here = burstsAt(t, { x: x, y: y, w: 390, h: 664 }).filter(function (b) { return b.age > 100 && Party.glow(b) > 0.15 && b.x > x - 50 && b.x < x + 440 && b.y > y - 50 && b.y < y + 714; }).length;
            quiet = here ? 0 : quiet + 100;
            most = Math.max(most, quiet);
            sum += here;
            n++;
        }
        assert(most <= 1000, 'nothing for ' + most + ' ms at ' + x + ',' + y);
        assert(sum / n >= 2.4, 'only ' + (sum / n).toFixed(1) + ' at ' + x + ',' + y);
    }
});

test('later there are fewer, and after one o\'clock none', function () {
    const count = function (from, to) { let n = 0; for (let t = from; t < to; t += 500) n += burstsAt(t).length; return n / ((to - from) / 500); };
    const big = count(10000, 5 * MINUTE), later = count(12 * MINUTE, 18 * MINUTE), late = count(40 * MINUTE, 50 * MINUTE);
    assert(later < big * 0.6, later + ' of ' + big);
    assert(late < later && late > 0, late + ' after ' + later);
    for (let t = HOUR + 5000; t < 18 * HOUR; t += 77000) assert.strictEqual(burstsAt(t).length, 0, after(t) + '');
});

test('on the evening of 1 January there is a small show now and then', function () {
    let n = 0;
    for (let t = 18 * HOUR; t < 24 * HOUR; t += 5000) n += burstsAt(t).length ? 1 : 0;
    assert(n > 20 && n < 6 * 720 * 0.15, n + ' of ' + 6 * 720);
});

test('everybody sees the same fireworks at the same time, whatever they look at', function () {
    const key = function (b) { return [b.kind, b.x, b.y, b.colour, Math.round(b.age)].join(); };
    [1500, 33333, 150000].forEach(function (t) {
        const all = burstsAt(t).map(key), here = burstsAt(t, { x: 700, y: 500, w: 400, h: 600 });
        assert.deepStrictEqual(burstsAt(t).map(key), all);
        here.forEach(function (b) { assert(all.includes(key(b)), key(b)); });
        assert(here.length < all.length);
    });
});

test('a view gets every burst that reaches into it', function () {
    [1500, 9000, 21000, 47700].forEach(function (t) {
        const box = { x: 760, y: 420, w: 360, h: 480 }, here = burstsAt(t, box).map(function (b) { return b.x + ',' + b.y; });
        burstsAt(t).forEach(function (b) {
            if (Party.sparks(b, false).some(function (s) { return s[0] >= box.x && s[0] < box.x + box.w && s[1] >= box.y && s[1] < box.y + box.h; })) assert(here.includes(b.x + ',' + b.y), b.kind + ' at ' + b.x + ',' + b.y + ' is missing');
        });
    });
});

/* every burst of the first minute, with all its moments */
const LIVES = new Map();
for (let t = -1000; t < MINUTE + 5000; t += 40) burstsAt(t).forEach(function (b) { if (b.born >= MINUTE) return; const k = b.x + ',' + b.y + ',' + b.kind; if (!LIVES.has(k)) LIVES.set(k, []); LIVES.get(k).push(b); });

test('there are balls, rings, golden rain and the tail of a whale', function () {
    const kinds = {};
    LIVES.forEach(function (l) { kinds[l[0].kind] = (kinds[l[0].kind] || 0) + 1; });
    assert.deepStrictEqual(Object.keys(kinds).sort(), ['ball', 'rain', 'ring', 'tail']);
    Object.keys(kinds).forEach(function (k) { assert(kinds[k] >= LIVES.size * 0.08, k + ': ' + kinds[k] + ' of ' + LIVES.size); });
});

test('a rocket goes up first, then it bursts, grows and fades away', function () {
    let n = 0;
    LIVES.forEach(function (life) {
        n++;
        const up = life.filter(function (b) { return b.age < 0; }).map(function (b) { return Party.sparks(b, false)[0][1]; });
        for (let i = 1; i < up.length; i++) assert(up[i] <= up[i - 1], 'the rocket falls');
        const wide = life.filter(function (b) { return b.age >= 0; }).map(function (b) { return Math.max(...Party.sparks(b, false).map(function (s) { return Math.abs(s[0] - b.x); }).concat(0)); });
        assert(wide[0] < 30, 'it starts ' + wide[0] + ' wide');
        assert(Math.max(...wide) >= 80 && Math.max(...wide) <= Party.FAR, life[0].kind + ' gets ' + Math.max(...wide) + ' wide');
        const strong = life.filter(function (b) { return b.age >= 0; }).map(function (b) { return Party.sparks(b, false).reduce(function (m, s) { return Math.max(m, s[4]); }, 0); });
        assert(strong[2] > 0.9 && strong[strong.length - 1] < 0.35, 'from ' + strong[2] + ' to ' + strong[strong.length - 1]);
    });
    assert(n > 40, n + ' bursts');
});

test('they are big and bright: rays are lines and not dots, and many of their spots are bigger than a snowflake', function () {
    LIVES.forEach(function (life) {
        const b = life.find(function (one) { return one.age > 380 && one.age < 460; });
        if (!b || b.kind === 'tail') return;
        const spots = Party.sparks(b, false);
        const big = spots.filter(function (s) { return s[2] >= 3; }).length, alone = spots.filter(function (s) { return !spots.some(function (o) { return o !== s && Math.max(Math.abs(o[0] - s[0]), Math.abs(o[1] - s[1])) <= 4; }); }).length;
        assert(big >= 20, b.kind + ' has only ' + big + ' big spots');
        assert(alone <= spots.length * 0.1, b.kind + ': ' + alone + ' of ' + spots.length + ' spots stand alone');
    });
});

test('the tail of a whale looks the same on both sides', function () {
    const tail = [...LIVES.values()].find(function (l) { return l[0].kind === 'tail' && l.some(function (b) { return b.age > 500 && b.age < 600; }); }).find(function (b) { return b.age > 500 && b.age < 600; });
    const spots = Party.sparks(tail, true).map(function (s) { return Math.round(s[0] + s[2] / 2 - tail.x) + ',' + Math.round(s[1] + s[2] / 2 - tail.y); });      /* where their middle is */
    let other = 0;
    spots.forEach(function (s) { const p = s.split(',').map(Number); if (!spots.some(function (o) { const q = o.split(',').map(Number); return Math.abs(q[0] + p[0]) <= 2 && Math.abs(q[1] - p[1]) <= 1; })) other++; });
    assert(spots.length >= 24, spots.length + ' sparks');
    assert(other <= spots.length * 0.1, other + ' of ' + spots.length + ' have no partner');
});

/* The rule for pages is: never more than three flashes a second in the part of the screen that you look at, which is
   about 340 x 260 CSS pixels. In no view is an art pixel smaller than a CSS pixel by much, so this is on the safe side. */
test('no fast flashing: where you look never more than three bursts start in a second, and their light comes and goes softly', function () {
    const starts = [];
    LIVES.forEach(function (l) { const f = l.find(function (b) { return b.age >= 0; }); if (f) starts.push(f); });
    for (let x = -60; x <= Map_.w; x += 60) for (let y = -60; y <= Map_.h; y += 60) {
        /* what bursts at the very same moment, as at midnight, is one flash */
        const here = [...new Set(starts.filter(function (b) { return b.x > x - 40 && b.x < x + 380 && b.y > y - 40 && b.y < y + 300; }).map(function (b) { return b.born; }))].sort(function (a, b) { return a - b; });
        for (let i = 3; i < here.length; i++) assert(here[i] - here[i - 3] > 1000, 'at ' + x + ',' + y + ': four bursts in ' + Math.round(here[i] - here[i - 3]) + ' ms');
    }
    LIVES.forEach(function (life) {
        for (let i = 1; i < life.length; i++) assert(Math.abs(Party.glow(life[i]) - Party.glow(life[i - 1])) < 0.3, 'the light jumps from ' + Party.glow(life[i - 1]) + ' to ' + Party.glow(life[i]));
        life.forEach(function (b) { assert(Party.glow(b) >= 0 && Party.glow(b) <= 1); if (b.age < 0) assert.strictEqual(Party.glow(b), 0); });
    });
});

test('with less motion there are fewer and calmer ones: no blinking sparks', function () {
    let all = 0, calm = 0;
    for (let t = 0; t < MINUTE; t += 400) { all += burstsAt(t).length; calm += burstsAt(t, ALL, true).length; }
    assert(calm < all * 0.6 && calm > 0, calm + ' of ' + all);
    /* the biggest spots are the sparks themselves, the smaller ones the lines behind them: there are always as many */
    const blinks = function (life, calm) {
        const numbers = life.filter(function (b) { return b.age >= 0; }).map(function (b) { const spots = Party.sparks(b, calm), most = Math.max(...spots.map(function (s) { return s[2]; })); return spots.filter(function (s) { return s[2] === most; }).length; });
        return new Set(numbers).size > 1;
    };
    const kinds = new Set();
    LIVES.forEach(function (life) { assert(!blinks(life, true), life[0].kind + ' blinks'); if (blinks(life, false)) kinds.add(life[0].kind); });
    assert.deepStrictEqual([...kinds].sort(), ['ball', 'rain', 'ring', 'tail'], 'this test does not see the blinking that is there without less motion');
});

/* Measured with 40 whales, snow and all lights, on a computer made four times slower: a thousand squares cost one ms for
   each picture. In the far view of a phone that is 42 pictures a second with fireworks and 49 without. */
test('there are not too many sparks for a phone or a laptop', function () {
    const most = function (w, h) {
        let n = 0;
        for (let t = 0; t < 40000; t += 130) [[0, 0], [600, 300], [Map_.w - w, Map_.h - h]].forEach(function (c) {
            const box = { x: Math.max(0, c[0]), y: Math.max(0, c[1]), w: w, h: h };
            const list = burstsAt(t, box);
            n = Math.max(n, list.reduce(function (sum, b) { return sum + Party.sparks(b, false, list.length).length; }, 0));
        });
        return n;
    };
    const phone = most(585, 996), laptop = most(1920, 913);
    assert(phone <= 6800, 'a phone in the far view: ' + phone);
    assert(laptop <= 8800, 'a laptop in the far view: ' + laptop);
});

/* ============================================================
   The square, dressed for the party
   ============================================================ */

const art = Party.art(TownArt, PartyArt), town = Party.dress(Map_, art);
const sign = town.things.find(function (t) { return t.art === 'year'; });

test('the town itself stays as it is: the party only adds something', function () {
    ['w', 'h', 'start', 'ground', 'floors', 'decks', 'water', 'snow', 'doors', 'birds', 'marks'].forEach(function (k) { assert.strictEqual(town[k], Map_[k], k); });
    ['things', 'tops', 'garlands', 'lights', 'mirrors'].forEach(function (k) {
        assert.deepStrictEqual(town[k].slice(0, Map_[k].length), Map_[k], k);
        assert(town[k].length > Map_[k].length || k === 'garlands' || k === 'mirrors', k);
    });
    Object.keys(TownArt.at).forEach(function (k) { assert.strictEqual(art.at[k], TownArt.at[k], k); });
    assert.strictEqual(Map_.things.some(function (t) { return t.art === 'year'; }), false);
});

test('2027 stands on the round floor with the whale tail, in the middle, and leaves the tail free', function () {
    const o = Map_.open, wide = art.size.year[0];
    assert(Math.abs(sign.x + wide / 2 - o.x) <= 1, 'its middle is at ' + (sign.x + wide / 2));
    sign.solid.forEach(function (s) {
        [[s[0], s[1]], [s[0] + s[2], s[1]], [s[0], s[1] + s[3]], [s[0] + s[2], s[1] + s[3]]].forEach(function (c) { assert(Math.hypot((c[0] - o.x) / o.rx, (c[1] - o.y) / o.ry) <= 1, 'it stands beside the floor at ' + c); });
        assert(o.y + o.ry - s[1] - s[3] >= 150, 'only ' + (o.y + o.ry - s[1] - s[3]) + ' pixels free in front of it');
    });
    assert(wide >= 300 && wide <= 350, 'it is ' + wide + ' wide');
    assert(art.size.year[1] > 100, 'it is ' + art.size.year[1] + ' high: a whale is 85');
});

/* every spot that a whale can walk to from the start */
function reach(map) {
    const G = 4, seen = new Set(), todo = [[Math.round(map.start.x / G), Math.round(map.start.y / G)]];
    seen.add(todo[0].join());
    while (todo.length) {
        const p = todo.pop();
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
            const q = [p[0] + d[0], p[1] + d[1]], k = q.join();
            if (!seen.has(k) && map.free(q[0] * G, q[1] * G)) { seen.add(k); todo.push(q); }
        });
    }
    return { G: G, seen: seen };
}
const before = reach(Map_), now = reach(town);

test('you walk around it on all sides, and every other spot can still be reached', function () {
    let lost = 0;
    before.seen.forEach(function (k) {
        if (now.seen.has(k)) return;
        const p = k.split(',').map(function (v) { return v * before.G; });
        assert(!town.free(p[0], p[1]), 'nobody can get to ' + p + ' any more');
        lost++;
    });
    assert(lost > 100, 'you walk through it');
    const x = sign.x + art.size.year[0] / 2, s = sign.solid[0];
    [[x, s[1] - 12], [x, s[1] + s[3] + 12], [s[0] - 24, s[1] + 5], [s[0] + s[2] + 24, s[1] + 5]].forEach(function (p) { assert(now.seen.has([Math.round(p[0] / now.G), Math.round(p[1] / now.G)].join()), 'not free at ' + p); });
});

test('who stands there when the party begins is put in front of it, and can walk on', function () {
    let n = 0;
    before.seen.forEach(function (k) {
        const p = k.split(',').map(function (v) { return v * before.G; }), spot = Party.aside(town, p[0], p[1]);
        if (town.free(p[0], p[1])) { assert.deepStrictEqual(spot, { x: p[0], y: p[1] }); return; }
        n++;
        assert(town.free(spot.x, spot.y), 'still stuck at ' + p);
        assert(Math.hypot(spot.x - p[0], spot.y - p[1]) < 60, 'far away from ' + p);
        const me = Game.whale(spot.x, spot.y);
        for (let i = 0; i < 60; i++) Game.step(me, { x: 0, y: 1 }, 16, town);
        assert(me.y > spot.y + 30, 'it cannot walk away from ' + spot.x + ',' + spot.y);
    });
    assert(n > 100);
});

test('every tree has its own lights, at exactly the same spot, and they move in the wind together', function () {
    [['tree', 'treeLights'], ['pine', 'pineLights']].forEach(function (k) {
        Map_.things.filter(function (t) { return t.art === k[0]; }).forEach(function (t) { assert(town.garlands.some(function (g) { return g.art === k[1] && g.x === t.x && g.y === t.y && g.on === t.y; }), k[0] + ' at ' + t.x + ',' + t.y + ' has none'); });
        assert.deepStrictEqual(art.size[k[1]], art.size[k[0]]);
        assert.strictEqual(art.sway[k[1]], art.sway[k[0]]);
        for (let row = 0; row < 160; row += 20) assert.strictEqual(Draw.sway(k[1], art.sway[k[1]], row, 1234, 500, false), Draw.sway(k[0], art.sway[k[0]], row, 1234, 500, false));
    });
});

test('all pictures of the party are there, and nothing hangs outside the map', function () {
    town.things.concat(town.garlands).forEach(function (t) {
        assert(art.at[t.art], t.art);
        assert(art.size[t.art], t.art);
        assert(t.x + art.size[t.art][0] > 0 && t.x < Map_.w && t.y > 0 && t.y - art.size[t.art][1] < Map_.h, t.art + ' at ' + t.x + ',' + t.y);
    });
    assert(town.tops.some(function (t) { return t.art === 'fountainLights' && Map_.things.some(function (f) { return f.art === 'fountain' && f.x === t.x && f.y === t.on; }); }), 'no lights on the fountain');
    const used = town.things.concat(town.garlands, town.tops).map(function (t) { return t.art; });
    Object.keys(PartyArt.size).forEach(function (k) { assert(used.includes(k), k + ' is never used'); });
});

test('no string of lights hangs where whales have their face, except high up in the lane', function () {
    /* the rows of a string against a whale that stands behind it: its face is 45 to 75 above its feet */
    town.garlands.filter(function (g) { return !Map_.garlands.includes(g) && /^(swags|quay)/.test(g.art); }).forEach(function (g) {
        const high = art.size[g.art][1];
        for (let x = Math.max(20, g.x); x < Math.min(Map_.w - 20, g.x + art.size[g.art][0]); x += 12) for (let y = g.on - 110; y <= g.on; y += 4) {
            if (!town.free(x, y) || !now.seen.has([Math.round(x / now.G), Math.round(y / now.G)].join())) continue;
            assert(g.y < y - 80 || g.y - high > y - 45, g.art + ' at ' + g.x + ',' + g.y + ' crosses the face of a whale at ' + x + ',' + y);
        }
    });
});

/* ============================================================
   Its pictures
   ============================================================ */

test('the files are exactly what the tool draws', function () {
    const made = Make.party();
    assert(fs.readFileSync(path.join(__dirname, '..', 'world', 'art', 'party.png')).equals(made.png), 'party.png is old: run node tools/world-art.js');
    assert.strictEqual(fs.readFileSync(path.join(__dirname, '..', 'world', 'art', 'party.js'), 'utf8').replace(/\r\n/g, '\n'), made.js, 'party.js is old: run node tools/world-art.js');
    assert(made.png.length < 60000, Math.round(made.png.length / 1024) + ' KB');
    const p = Paint.fromPng(made.png);
    assert(p.w <= 2048 && p.h <= 2048);
    Object.keys(PartyArt.at).forEach(function (k) { const a = PartyArt.at[k]; assert(a[0] + a[2] <= p.w && a[1] + a[3] <= p.h && a[6] === TownArt.sheets.length, k); });
});

const PICS = Make.partyThings(), HOSTS = Make.ready() ? Make.things() : null;
const each = function (p, run) { for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.has(x, y)) run(x, y, p.get(x, y)); };

test('lights hang on something: on trees, on the house, on the hall and on the ropes of the boat', function () {
    if (!HOSTS) return;
    [['treeLights', 'tree', 0], ['pineLights', 'pine', 0.13], ['gableLights', 'neighbour', 0], ['archLights', 'hall', 0], ['stallLights', 'stall', 0.1], ['fountainLights', 'fountain', 0], ['topiaryLights', 'topiary', 0]].forEach(function (k) {
        const p = PICS[k[0]].base, host = HOSTS[k[1]].base;
        assert.deepStrictEqual([p.w, p.h], [host.w, host.h], k[0] + ' has another size than ' + k[1]);
        let n = 0, air = 0;
        each(p, function (x, y) { n++; if (!host.has(x, y)) air++; });
        assert(n > 60, k[0] + ': ' + n + ' spots');
        assert(air <= n * k[2], k[0] + ': ' + air + ' of ' + n + ' spots hang in the air');
    });
    assert.deepStrictEqual([PICS.boatLights.base.w, PICS.boatLights.base.h], [HOSTS.boat.base.w, HOSTS.boat.base.h]);
});

test('the bulbs twinkle in turn: the same bulbs in every picture, only brighter or darker', function () {
    Object.keys(PICS).forEach(function (name) {
        const t = PICS[name];
        assert(t.moves && t.moves.length === 2, name + ' does not twinkle');
        assert(t.ms >= 500, name + ' twinkles every ' + t.ms + ' ms');
        if (t.swap) t.moves.forEach(function (m) { let other = 0, bright = 0; for (let i = 0; i < m.px.length; i++) { if (Paint.isClear(m.px[i]) !== Paint.isClear(t.base.px[i])) other++; if (m.px[i] !== t.base.px[i]) bright++; } assert.strictEqual(other, 0, name + ' changes its shape'); assert(bright > 8, name + ': only ' + bright + ' spots change'); });
    });
});

test('2027 shines at night, also its tops, has snow on its stage in winter, and says what year it is', function () {
    const y = PICS.year;
    assert(y.lit && y.snow);
    let lit = 0, all = 0, snow = 0;
    each(y.base, function () { all++; });
    each(y.lit, function (a, b) { lit++; assert(y.base.has(a, b), 'light in the air at ' + a + ',' + b); assert(!y.snow.has(a, b), 'snow in front of the light at ' + a + ',' + b); });
    each(y.snow, function () { snow++; });
    assert(lit > all * 0.6, 'only ' + Math.round(100 * lit / all) + '% of it shines');
    assert(snow > 100, snow + ' spots of snow');
    assert.strictEqual(Party.YEAR, 2027);
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exitCode = failed ? 1 : 0;
