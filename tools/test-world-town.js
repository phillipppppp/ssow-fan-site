/* ============================================================
   Whale World — tests for the town: its art, the map, walking
   around, the keys and the joystick, and what is drawn when.

       node tools/test-world-town.js

   Only the rules, without a browser. The page itself is tested in
   tools/test-world-page.js.
   ============================================================ */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Paint = require('./world-paint.js');
const Make = require('./world-art.js');
const Houses = require('./world-houses.js');
const Art = require('../world/art/town.js');
const Map_ = require('../world/map.js');
const Input = require('../world/input.js');
const Draw = require('../world/draw.js');
const Game = require('../world/game.js');

const WORLD = path.join(__dirname, '..', 'world');
const TALLEST = 102, WIDEST = 34;        /* the tallest hat above the ground (Bunny Ears), and how wide the feet stand */

let passed = 0, failed = 0, skipped = 0;
function test(name, run, ready) {
    if (ready === false) { skipped++; console.log('skip  ' + name + ' (the decorations are not on this computer)'); return; }
    try { run(); passed++; console.log('ok    ' + name); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e && e.message || e).split('\n').slice(0, 6).join('\n        ')); }
}
const near = function (a, b, far, what) { assert(Math.abs(a - b) <= far, (what || '') + ' ' + a + ' is not near ' + b); };

/* ============================================================
   The art
   ============================================================ */

test('the door is high and wide enough for a whale with a tall hat', function () {
    assert(Houses.LOUNGE.door.h >= TALLEST + 6, 'the opening is ' + Houses.LOUNGE.door.h + ' high');
    assert(Houses.LOUNGE.door.w >= 56, 'the opening is ' + Houses.LOUNGE.door.w + ' wide');
});

test('the files in world/art are exactly what the tool draws', function () {
    const made = Make.files();
    assert(fs.readFileSync(path.join(WORLD, 'art', 'town.png')).equals(made.png), 'town.png is old: run node tools/world-art.js');
    assert.strictEqual(fs.readFileSync(path.join(WORLD, 'art', 'town.js'), 'utf8').replace(/\r\n/g, '\n'), made.js, 'town.js is old: run node tools/world-art.js');
}, Make.ready());

test('world/art holds our own art and nothing else', function () {
    assert.deepStrictEqual(fs.readdirSync(path.join(WORLD, 'art')).sort(), ['town.js', 'town.png']);
});

test('only decorations 1 to 8 are used', function () {
    const allowed = ['whale-teacup.png', 'whable-ssow.png', 'whale-couch.png', 'chair.png', 'christmas-decor-for-coop.png', 'christmas-decor-for-silo.png', 'whale-peeking.png', 'sprite-0001.png', 'stacked-whale-icon.png'];
    Object.keys(Make.OWN).forEach(function (name) { assert(allowed.includes(Make.OWN[name]), Make.OWN[name]); });
});

test('everything the first visit loads is far below 1 MB', function () {
    let size = 0;
    const add = function (dir) { fs.readdirSync(dir, { withFileTypes: true }).forEach(function (f) { if (f.isDirectory()) add(path.join(dir, f.name)); else size += fs.statSync(path.join(dir, f.name)).size; }); };
    add(WORLD);
    assert(size < 600000, Math.round(size / 1024) + ' KB');
});

test('the picture is not too big for a phone', function () {
    const png = Paint.fromPng(fs.readFileSync(path.join(WORLD, 'art', 'town.png')));
    assert.strictEqual(png.w, Art.w);
    assert.strictEqual(png.h, Art.h);
    assert(png.w <= 2048 && png.h <= 2048, png.w + 'x' + png.h);
});

test('what shines is part of the thing: no light in the air', function () {
    const all = Make.things();
    Object.keys(all).forEach(function (name) {
        if (!all[name].lit) return;
        for (let y = 0; y < all[name].lit.h; y++) for (let x = 0; x < all[name].lit.w; x++) assert(!all[name].lit.has(x, y) || all[name].base.has(x, y), name + ' shines in the air at ' + x + ',' + y);
    });
}, Make.ready());

test('small waves run along the boat where it meets the water', function () {
    const boat = Make.things().boat, hull = boat.base.h - 4, row = function (p, y) { let s = ''; for (let x = 0; x < p.w; x++) s += p.has(x, y) ? p.get(x, y).toString(16) + ' ' : '. '; return s; };
    const under = function (p) { return row(p, hull) + row(p, hull + 1); };
    assert(boat.moves && boat.moves.length >= 3 && boat.ms >= 150, 'the waves do not move');
    const all = [boat.base].concat(boat.moves).map(under), covered = function (s) { return s.replace(/[0-9a-f]+/g, 'x'); };
    assert(all[0].split(' ').filter(function (c) { return c !== '.'; }).length > 300, 'no waves under the boat');
    assert.strictEqual(new Set(all).size, all.length, 'two of the pictures are the same');
    all.forEach(function (s) { assert.strictEqual(covered(s), covered(all[0]), 'a picture leaves something of the one before'); });
}, Make.ready());

test('nothing is cut off: every thing has a free pixel above it', function () {
    const all = Make.things();
    Object.keys(all).forEach(function (name) {
        if (name === 'lights') return;                             /* it hangs from a line */
        ['base', 'snow'].forEach(function (part) {
            const p = all[name][part];
            if (!p) return;
            for (let x = 0; x < p.w; x++) assert(!p.has(x, 0), name + ' ' + part + ' touches the top at ' + x);
        });
    });
}, Make.ready());

/* ============================================================
   The map
   ============================================================ */

/* every spot (on a grid of 4) that a whale can reach from the start */
const reach = (function () {
    const seen = new Set(), todo = [[Map_.start.x, Map_.start.y]], step = 4;
    seen.add(Map_.start.x + ',' + Map_.start.y);
    while (todo.length) {
        const at = todo.pop();
        [[step, 0], [-step, 0], [0, step], [0, -step]].forEach(function (d) {
            const x = at[0] + d[0], y = at[1] + d[1], key = x + ',' + y;
            if (seen.has(key) || !Map_.free(x, y)) return;
            seen.add(key); todo.push([x, y]);
        });
    }
    return Array.from(seen, function (k) { return k.split(',').map(Number); });
})();

test('everything on the map has a picture', function () {
    Map_.things.forEach(function (t) { assert(Art.at[t.art], t.art); });
    Map_.marks.forEach(function (m) { assert(Art.at[m.art], m.art); });
    Map_.ground.concat(Map_.snow, Map_.drifts, Map_.garlands, Map_.birds).forEach(function (g) { assert(Art.at[g.art], g.art); });
});

test('you start on free ground, in front of the lounge', function () {
    assert(Map_.free(Map_.start.x, Map_.start.y));
});

test('there is room to walk, and it does not leave the map', function () {
    assert(reach.length * 16 > 200000, 'only ' + reach.length * 16 + ' pixels to walk on');
    reach.forEach(function (p) { assert(p[0] > 20 && p[0] < Map_.w - 20 && p[1] > 100 && p[1] < Map_.h, 'you can leave at ' + p); });
});

test('nobody walks into the water', function () {
    const edge = Map_.ground.find(function (g) { return g.art === 'quay'; });
    reach.forEach(function (p) { assert(p[1] <= edge.y + 16, 'in the water at ' + p); });
});

test('nobody stands inside a thing', function () {
    const solid = Map_.things.filter(function (t) { return t.solid; });
    assert(solid.length > 15);
    solid.forEach(function (t) {
        t.solid.forEach(function (s) { assert(!Map_.free(s[0] + s[2] / 2, s[1] + s[3] / 2), t.art + ' at ' + t.x + ',' + t.y + ' is not solid'); });
    });
});

test('nobody walks behind the houses', function () {
    const lounge = Map_.things.find(function (t) { return t.art === 'lounge'; });
    reach.forEach(function (p) { assert(!(p[0] > lounge.x && p[0] < lounge.x + Art.size.lounge[0] && p[1] < lounge.y), 'behind the lounge at ' + p); });
});

test('the door: you can walk up to it, and only there it says so', function () {
    const at = reach.filter(function (p) { const d = Map_.doorAt(p[0], p[1]); return d && d.name === 'Cigar Lounge'; });
    assert(at.length > 20, 'only ' + at.length + ' spots');
    assert.strictEqual(Map_.doorAt(Map_.start.x, Map_.start.y), null, 'not yet at the start');
    const lounge = Map_.things.find(function (t) { return t.art === 'lounge'; }), door = Houses.LOUNGE.door;
    at.forEach(function (p) {
        assert(p[0] > lounge.x + door.x - 10 && p[0] < lounge.x + door.x + door.w + 10, 'beside the door: ' + p);
        assert(p[1] - lounge.y < 44, 'too far from the door: ' + p);
    });
    const middle = lounge.x + door.x + door.w / 2;
    assert(at.some(function (p) { return Math.abs(p[0] - middle) < 4; }), 'the middle of the door is blocked');
});

test('you can walk behind the lamps, the statue and the tree, and in front of them', function () {
    ['lamp', 'teacup', 'tree', 'bench', 'crates'].forEach(function (name) {
        const list = Map_.things.filter(function (t) { return t.art === name; });
        assert(list.length, 'no ' + name);
        const both = list.some(function (t) {
            const w = Art.size[name][0], h = Art.size[name][1];
            const over = reach.filter(function (p) { return Math.abs(p[0] - (t.x + w / 2)) < w / 2 && p[1] > t.y - h * 0.7 && p[1] < t.y + 80; });
            return over.some(function (p) { return p[1] < t.y; }) && over.some(function (p) { return p[1] > t.y; });
        });
        assert(both, 'only one side of a ' + name + ' can be reached');
    });
});

test('every lamp gives light', function () {
    const lamps = Map_.things.filter(function (t) { return t.art === 'lamp'; });
    assert(lamps.length >= 3);
    lamps.forEach(function (l) { assert(Map_.lights.some(function (s) { return Math.abs(s.x - (l.x + 20)) < 3 && s.y < l.y && s.y > l.y - 140; }), 'no light at ' + l.x); });
});

/* ============================================================
   Walking
   ============================================================ */

/* a simple place for these tests: a wall on the right from 200 on, a post in the middle */
function place(rects) {
    return { free: function (x, y) { return !rects.some(function (r) { return x + 15 > r[0] && x - 15 < r[0] + r[2] && y + 2 > r[1] && y - 6 < r[1] + r[3]; }); } };
}
const OPEN = place([]);
function walk(me, way, ms, map, every) { for (let t = 0; t < ms; t += every || 16) Game.step(me, way, Math.min(every || 16, ms - t), map); return me; }
const fresh = function (x, y) { return Game.whale(x === undefined ? 100 : x, y === undefined ? 100 : y); };

test('one second of walking is the same distance at any number of pictures a second', function () {
    const a = walk(fresh(), { x: 1, y: 0 }, 1000, OPEN, 16), b = walk(fresh(), { x: 1, y: 0 }, 1000, OPEN, 40), c = walk(fresh(), { x: 1, y: 0 }, 1000, OPEN, 7);
    near(a.x, 100 + Game.SPEED, 0.5); near(b.x, a.x, 0.5); near(c.x, a.x, 0.5);
});

test('slanting is not faster than straight', function () {
    const me = walk(fresh(), { x: Math.SQRT1_2, y: Math.SQRT1_2 }, 1000, OPEN);
    near(Math.hypot(me.x - 100, me.y - 100), Game.SPEED, 0.5);
});

test('a joystick that is pushed halfway walks slower', function () {
    const me = walk(fresh(), { x: 0.5, y: 0 }, 1000, OPEN);
    near(me.x - 100, Game.SPEED / 2, 0.5);
});

test('it walks while it moves, stands when it stops, and keeps the side it showed', function () {
    const me = fresh();
    Game.step(me, { x: -1, y: 0 }, 16, OPEN);
    assert.strictEqual(me.move, 'walk'); assert.strictEqual(me.way, 'left');
    Game.step(me, { x: 0, y: -1 }, 16, OPEN);
    assert.strictEqual(me.way, 'up');
    Game.step(me, { x: 0, y: 0 }, 16, OPEN);
    assert.strictEqual(me.move, 'idle'); assert.strictEqual(me.way, 'up');
});

test('mostly sideways counts as sideways', function () {
    const me = fresh();
    Game.step(me, { x: 0.6, y: 0.7 }, 16, OPEN);
    assert.strictEqual(me.way, 'right');
});

test('a wall stops it, also when the page was asleep for a moment', function () {
    const wall = place([[200, 0, 10, 300]]);
    [16, 500, 5000].forEach(function (every) {
        const me = walk(fresh(), { x: 1, y: 0 }, 5000, wall, every);
        assert(me.x <= 185, 'went into the wall: ' + me.x);
        near(me.x, 185, 1.5, every + ' ms:');
    });
});

test('it slides along a wall instead of sticking to it', function () {
    const wall = place([[200, -500, 10, 1500]]), me = walk(fresh(180, 100), { x: Math.SQRT1_2, y: Math.SQRT1_2 }, 1000, wall);
    assert(me.y > 100 + Game.SPEED * 0.6, 'stuck at ' + me.y);
});

test('against a wall it stands still instead of walking on the spot', function () {
    const wall = place([[200, -500, 10, 1500]]), me = walk(fresh(184, 100), { x: 1, y: 0 }, 500, wall);
    assert.strictEqual(me.move, 'idle');
});

test('it goes round a post that it only touches with its side', function () {
    const post = place([[200, 98, 20, 10]]);
    assert(!post.free(200, 100), 'the post is not in the way');
    const me = walk(fresh(100, 100), { x: 1, y: 0 }, 3000, post);
    assert(me.x > 260, 'stuck at ' + me.x + ',' + me.y);
});

test('it does not slip away sideways in front of a wide wall', function () {
    const wall = place([[200, 0, 10, 300]]), me = walk(fresh(100, 150), { x: 1, y: 0 }, 3000, wall);
    near(me.y, 150, 0.01);
});

test('the feet leave prints in turn, one with every step', function () {
    const prints = Game.prints(), me = fresh();
    for (let t = 0; t < 2000; t += 16) { Game.step(me, { x: 1, y: 0 }, 16, OPEN); prints.walk(me, t); }
    assert(prints.list.length >= 6 && prints.list.length <= 26, prints.list.length + ' prints');
    const sides = prints.list.map(function (p) { return p.side; });
    for (let i = 1; i < sides.length; i++) assert.notStrictEqual(sides[i], sides[i - 1], 'two times the same foot');
    for (let i = 1; i < prints.list.length; i++) assert(prints.list[i].x > prints.list[i - 1].x);
});

test('footprints fade and then they are gone', function () {
    const prints = Game.prints(), me = fresh();
    for (let t = 0; t < 1000; t += 16) { Game.step(me, { x: 1, y: 0 }, 16, OPEN); prints.walk(me, t); }
    const one = prints.list[0];
    near(prints.strength(one, one.at), 1, 0.01);
    assert(prints.strength(one, one.at + Game.FADE * 0.7) < 0.7);
    assert.strictEqual(prints.strength(one, one.at + Game.FADE), 0);
    prints.walk(me, one.at + 3 * Game.FADE);
    assert.strictEqual(prints.list.length, 0);
});

test('there are never too many footprints', function () {
    const prints = Game.prints(), me = fresh();
    for (let t = 0; t < 60000; t += 50) { Game.step(me, { x: Math.cos(t / 900), y: Math.sin(t / 900) }, 50, OPEN); prints.walk(me, t); }
    assert(prints.list.length < 120, prints.list.length + ' prints');
});

/* ============================================================
   Keys and joystick
   ============================================================ */

test('arrow keys and WASD', function () {
    assert.deepStrictEqual(Input.way(['ArrowRight']), { x: 1, y: 0 });
    assert.deepStrictEqual(Input.way(['KeyA']), { x: -1, y: 0 });
    assert.deepStrictEqual(Input.way(['KeyW']), { x: 0, y: -1 });
    assert.deepStrictEqual(Input.way(['ArrowDown']), { x: 0, y: 1 });
    assert.deepStrictEqual(Input.way([]), { x: 0, y: 0 });
});

test('two keys: slanting, or nothing when they are opposite', function () {
    const d = Input.way(['ArrowRight', 'ArrowDown']);
    near(Math.hypot(d.x, d.y), 1, 1e-9); assert(d.x > 0 && d.y > 0);
    assert.deepStrictEqual(Input.way(['ArrowRight', 'ArrowLeft']), { x: 0, y: 0 });
    assert.deepStrictEqual(Input.way(['ArrowRight', 'KeyD']), { x: 1, y: 0 });
});

test('the joystick: nothing in the middle, full speed at the edge and beyond', function () {
    assert.deepStrictEqual(Input.stick(0, 0, 40), { x: 0, y: 0 });
    assert.deepStrictEqual(Input.stick(4, 3, 40), { x: 0, y: 0 });
    near(Input.stick(40, 0, 40).x, 1, 1e-9);
    const far = Input.stick(300, 400, 40);
    near(Math.hypot(far.x, far.y), 1, 1e-9); near(far.x, 0.6, 1e-9);
    const half = Input.stick(20, 0, 40);
    assert(half.x > 0.3 && half.x < 0.8, 'halfway: ' + half.x);
});

test('the joystick grows steadily, without a jump', function () {
    let last = 0;
    for (let d = 0; d <= 50; d++) { const v = Input.stick(d, 0, 40).x; assert(v >= last && v - last < 0.35, 'a jump at ' + d); last = v; }
});

/* ============================================================
   What is drawn when
   ============================================================ */

test('the pixels are always a whole number of screen pixels', function () {
    [[390, 700, 3], [360, 640, 2], [412, 780, 2.625], [1536, 730, 1.25], [1920, 950, 1], [2560, 1300, 1], [844, 330, 3], [320, 480, 1]].forEach(function (s) {
        const z = Draw.zoom(s[0], s[1], s[2]);
        assert(Number.isInteger(z.pixel) && z.pixel >= 1, s + ': ' + z.pixel);
        assert(z.w * z.pixel >= s[0] * s[2] - 1 && z.h * z.pixel >= s[1] * s[2] - 1, s + ' is not filled');
        near(z.w * z.pixel, s[0] * s[2], z.pixel + 1); near(z.h * z.pixel, s[1] * s[2], z.pixel + 1);
    });
});

test('on every screen you see enough of the town, and the whales are big enough', function () {
    [[390, 700, 3, 'phone'], [360, 560, 2, 'small phone'], [412, 780, 2.625, 'phone'], [844, 330, 3, 'phone on its side'], [1536, 730, 1.25, 'laptop'], [1920, 950, 1, 'desktop']].forEach(function (s) {
        const z = Draw.zoom(s[0], s[1], s[2]), whale = 85 * z.pixel / s[2];
        assert(z.w >= 340 && z.h >= 260, s[3] + ' sees only ' + z.w + 'x' + z.h);
        assert(whale >= 66, 'on a ' + s[3] + ' a whale is only ' + Math.round(whale) + ' high');
    });
});

test('the camera follows the whale and stops at the edges', function () {
    const map = { w: 1000, h: 800 };
    const mid = Draw.camera(500, 500, 400, 300, map);
    near(500 - mid.x, 200, 1); assert(500 - mid.y > 150 && 500 - mid.y < 260, 'the whale is at ' + (500 - mid.y));
    assert.deepStrictEqual(Draw.camera(10, 10, 400, 300, map), { x: 0, y: 0 });
    assert.deepStrictEqual(Draw.camera(990, 790, 400, 300, map), { x: 600, y: 500 });
    const c = Draw.camera(500.6, 500.4, 400, 300, map);
    assert(Number.isInteger(c.x) && Number.isInteger(c.y));
});

test('a screen that is bigger than the town shows it in the middle', function () {
    const c = Draw.camera(500, 400, 1400, 300, { w: 1000, h: 800 });
    assert.strictEqual(c.x, -200);
});

test('while it walks, the whale keeps its spot on the screen: no trembling', function () {
    const map = { w: 5000, h: 5000 }, spots = new Set();
    for (let x = 1000; x < 1100; x += 0.37) spots.add(Math.round(x) - Draw.camera(x, 2000, 401, 300, map).x);
    assert.strictEqual(spots.size, 1);
});

test('who stands lower on the screen is in front', function () {
    const list = Draw.order([{ n: 'lamp', y: 300 }, { n: 'far', y: 100 }, { n: 'whale', y: 301 }, { n: 'near', y: 400 }]);
    assert.deepStrictEqual(list.map(function (t) { return t.n; }), ['far', 'lamp', 'whale', 'near']);
});

test('at the same height the thing comes first and the whale in front of it', function () {
    const list = Draw.order([{ n: 'whale', y: 300, whale: true }, { n: 'lamp', y: 300 }]);
    assert.deepStrictEqual(list.map(function (t) { return t.n; }), ['lamp', 'whale']);
});

test('four looks: day, sunset, night, and snow that goes with each of them', function () {
    assert.deepStrictEqual(Object.keys(Draw.LOOKS), ['day', 'sunset', 'night']);
    assert(Draw.LOOKS.day.dark < Draw.LOOKS.sunset.dark && Draw.LOOKS.sunset.dark < Draw.LOOKS.night.dark);
    Object.keys(Draw.LOOKS).forEach(function (name) { Draw.LOOKS[name].ambient.forEach(function (v) { assert(v >= 0 && v <= 255); }); });
});

test('snowflakes: never outside the screen, fewer and slower with less motion', function () {
    const all = Draw.flakes(400, 300, 5000, false), few = Draw.flakes(400, 300, 5000, true);
    assert(all.length > 40 && few.length < all.length / 2 && few.length > 8, all.length + ' and ' + few.length);
    all.forEach(function (f) { assert(f.x >= 0 && f.x < 400 && f.y >= 0 && f.y < 300, f.x + ',' + f.y); });
    const a = Draw.flakes(400, 300, 1000, false), b = Draw.flakes(400, 300, 1100, false), c = Draw.flakes(400, 300, 1000, true), d = Draw.flakes(400, 300, 1100, true);
    const fall = function (p, q) { const l = p.map(function (f, i) { return q[i].y - f.y; }).filter(function (v) { return v >= 0; }); return l.reduce(function (s, v) { return s + v; }, 0) / l.length; };
    assert(fall(a, b) > 1.5 && fall(c, d) < fall(a, b) * 0.7, fall(a, b) + ' and ' + fall(c, d));
});

test('snowflakes come in three sizes: the nearer, the bigger, the faster and the fewer', function () {
    const all = Draw.flakes(800, 600, 1000, false), later = Draw.flakes(800, 600, 1100, false), of = function (size) { return all.filter(function (f) { return f.size === size; }); };
    const speed = function (size) { const l = all.map(function (f, i) { return f.size === size ? later[i].y - f.y : -1; }).filter(function (v) { return v > 0; }); return l.reduce(function (s, v) { return s + v; }, 0) / l.length; };
    assert.strictEqual(of(1).length + of(3).length + of(4).length, all.length);
    assert(of(1).length > of(4).length && of(3).length > of(4).length && of(4).length > all.length / 12, [1, 3, 4].map(function (s) { return of(s).length; }).join());
    assert(speed(1) < speed(3) && speed(3) < speed(4), [1, 3, 4].map(speed).join());
});

test('snowflakes stay where they are in the town when the camera moves', function () {
    const a = Draw.flakes(400, 300, 1000, false, 0, 0), b = Draw.flakes(400, 300, 1000, false, 5, 0);
    let same = 0;
    a.forEach(function (f, i) { if (Math.abs(((f.x - b[i].x) % 400 + 400) % 400 - 5 * f.near) < 1.01) same++; });
    assert(same > a.length * 0.95, same + ' of ' + a.length);
});

console.log('\n' + passed + ' passed, ' + failed + ' failed' + (skipped ? ', ' + skipped + ' skipped' : ''));
process.exit(failed ? 1 : 0);
