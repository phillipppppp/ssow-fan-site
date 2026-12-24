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
const Lounge = require('./world-lounge.js').LOUNGE;
const Steps = require('./world-lounge.js').STEPS;
const Boat = require('./world-boat.js').BOAT;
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
    assert(Lounge.door.h >= TALLEST + 2, 'the opening is ' + Lounge.door.h + ' high');
    assert(Lounge.door.w >= 56, 'the opening is ' + Lounge.door.w + ' wide');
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

/* everything that stands in the town, drawn once for the tests below */
const ALL = Make.ready() ? Make.things() : {};
const each = function (p, run) { for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.has(x, y)) run(x, y, p.get(x, y)); };
const share = function (p, x0, y0, w, h) { let n = 0; for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (p.has(x, y)) n++; return n / (w * h); };

test('in winter there is snow on everything that stands outside', function () {
    Object.keys(ALL).forEach(function (name) {
        if (name === 'gull' || name === 'lights') return;
        let n = 0;
        if (ALL[name].snow) each(ALL[name].snow, function () { n++; });
        assert(n > 20, name + ' has ' + n + ' spots of snow');
    });
}, Make.ready());

test('snow lies on something: under it there is more snow or the thing itself, not air', function () {
    Object.keys(ALL).forEach(function (name) {
        const t = ALL[name];
        if (!t.snow) return;
        assert.deepStrictEqual([t.snow.w, t.snow.h], [t.base.w, t.base.h], name + ': the two pictures do not fit on each other');
        each(t.snow, function (x, y) {
            let low = y;
            while (t.snow.has(x, low) && !t.base.has(x, low)) low++;
            assert(t.base.has(x, low) && low - y < 8, name + ': snow in the air at ' + x + ',' + y);
        });
    });
}, Make.ready());

test('snow never lies in front of something that shines', function () {
    Object.keys(ALL).forEach(function (name) {
        if (ALL[name].snow && ALL[name].lit) each(ALL[name].lit, function (x, y) { assert(!ALL[name].snow.has(x, y), name + ' at ' + x + ',' + y); });
    });
}, Make.ready());

test('what we look down on is white in winter: lids, the seat, the wall, the post', function () {
    /* [thing, from the left, up from the foot, width, height]: a part of its flat top */
    [['crates', 58, 58, 32, 20], ['crates', 10, 104, 30, 16], ['box', 8, 52, 28, 14], ['bench', 14, 31, 26, 14], ['wall', 0, 54, 192, 8], ['post', 5, 76, 4, 8], ['barrel', 12, 54, 12, 6], ['lamp', 14, 134, 8, 8]].forEach(function (t) {
        const p = ALL[t[0]].snow, part = share(p, t[1], p.h - t[2], t[3], t[4]);
        assert(part > 0.9, t.join() + ': only ' + Math.round(part * 100) + '% is white');
    });
}, Make.ready());

test('snow lies on all four sides of the roof of the lounge, on its sign, its awnings and its ledges', function () {
    const L = Lounge, s = ALL.lounge.snow, r = L.roof;
    [['near side', 160, r.ridge + 6, 90, 60], ['far side', 90, r.back + 6, 160, 20], ['left end', r.x0 + 4, 60, 18, 60], ['right end', r.x1 - 22, 60, 18, 60], ['sign', 30, L.sign, 300, 5], ['left awning', 40, L.shop + 4, 130, 12], ['right awning', 310, L.shop + 4, 40, 12], ['beam above the door', L.door.x, L.shop, 60, 3]].forEach(function (a) {
        const part = share(s, a[1], a[2], a[3], a[4]);
        assert(part > 0.8, a[0] + ': only ' + Math.round(part * 100) + '% is white');
    });
    assert(share(s, L.roof.x0, r.ridge, L.w - 8, r.front - r.ridge) < 0.97, 'some slates should still show');
}, Make.ready());

test('snow leaves the letters of the sign free, and the door', function () {
    const L = Lounge, s = ALL.lounge.snow;
    assert.strictEqual(share(s, 80, L.sign + 12, 220, 20), 0, 'on the letters');
    assert.strictEqual(share(s, L.door.x, L.foot - 100, L.door.w, 100), 0, 'on the door');
}, Make.ready());

test('the street is drawn with the colours of the paint box only', function () {
    ['lamp', 'bench', 'crates', 'box', 'barrel', 'barrels', 'topiary', 'board', 'wall', 'post', 'gate', 'potA', 'potB', 'potC', 'steps', 'boat'].forEach(function (name) {
        ['base', 'lit', 'snow'].forEach(function (part) { if (ALL[name][part]) each(ALL[name][part], function (x, y, c) { assert(c === Paint.INK || Paint.known(c), name + ' ' + part + ' at ' + x + ',' + y + ': 0x' + c.toString(16)); }); });
    });
}, Make.ready());

test('the steps are swept: hardly any snow on them, and none on the mat', function () {
    assert(share(ALL.steps.snow, 27, 3, 64, 13) === 0, 'snow on the mat');
    assert(share(ALL.steps.snow, 0, 0, ALL.steps.snow.w, ALL.steps.snow.h) < 0.2, 'too much snow');
}, Make.ready());

test('we look down on the boat too: snow lies on its deck and on the roof of its cabin', function () {
    [['roof', Boat.roof, 0.7], ['deck', Boat.deck, 0.4]].forEach(function (a) {         /* the wind blew a part of the deck clean */
        const r = a[1], part = share(ALL.boat.snow, r.x, r.y, r.w, r.h);
        assert(r.h >= 24, 'hardly any ' + a[0]);
        assert(part > a[2], a[0] + ': only ' + Math.round(part * 100) + '% is white');
    });
}, Make.ready());

test('small waves run along the boat where it meets the water, around its bow too', function () {
    const boat = ALL.boat, sea = Paint.RAMPS.sea, rows = [];
    assert(boat.moves && boat.moves.length >= 3 && boat.ms >= 150, 'the waves do not move');
    for (let x = Boat.stern + 6; x < Boat.stem - 2; x++) {
        let y = boat.base.h - 1;
        while (y > 0 && !boat.base.has(x, y)) y--;
        rows.push(y);
        assert(sea.includes(boat.base.get(x, y)), 'no wave under the boat at ' + x);
    }
    assert(Math.max(...rows) - Math.min(...rows) >= 10, 'the side of the boat is not round');
    /* each picture covers exactly the same spots, so that nothing is left of the one before */
    const spots = boat.moves.map(function (p) { const list = []; each(p, function (x, y, c) { list.push([x + ',' + y, c]); }); return new Map(list); }), first = [...spots[0].keys()];
    assert(first.length > 300, 'hardly any waves');
    spots.forEach(function (s) { assert.deepStrictEqual([...s.keys()], first); });
    const looks = spots.map(function (s) { return [...s.values()].join(); }).concat(first.map(function (k) { const at = k.split(','); return boat.base.get(Number(at[0]), Number(at[1])); }).join());
    assert.strictEqual(new Set(looks).size, looks.length, 'two of the pictures are the same');
}, Make.ready());

test('nothing is cut off: every thing has a free pixel above it', function () {
    const all = Make.things();
    Object.keys(all).forEach(function (name) {
        if (name === 'lights' || name === 'steps') return;         /* those hang from a line, these lie against the wall */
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

test('the upper edge of the map cuts nothing off', function () {
    Map_.things.forEach(function (t) { const top = t.y - Art.size[t.art][1]; assert(top >= 0, t.art + ' at ' + t.x + ',' + t.y + ' misses ' + -top + ' rows'); });
});

test('where the wind blew the snow away, there are cobbles below', function () {
    const flat = Make.ground(), here = function (r, x, y) { return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h; };
    const bare = Map_.drifts.filter(function (d) { return /^bare/.test(d.art); });
    assert(bare.length > 4);
    bare.forEach(function (d) {
        each(flat[d.art], function (x, y) {
            const under = Map_.ground.filter(function (g) { return here(g, d.x + x, d.y + y); }).pop();
            assert.strictEqual(under.art, 'cobbles', d.art + ' at ' + (d.x + x) + ',' + (d.y + y));
        });
    });
}, Make.ready());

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

const one = function (art) { return Map_.things.find(function (t) { return t.art === art; }); };

test('you can walk behind the lounge, up to its back wall, but not through it', function () {
    const L = one('lounge'), back = L.y - Lounge.deep, over = reach.filter(function (p) { return p[0] > L.x + Lounge.left + 20 && p[0] < L.x + Lounge.right - 20 && p[1] < L.y; });
    const near = over.filter(function (p) { return p[1] > back - 20; }), far = over.filter(function (p) { return p[1] < L.y - Lounge.h + 10; });
    assert(near.length > 100 && far.length > 100, 'behind it: ' + near.length + ' spots at the wall, ' + far.length + ' above the roof');
    over.forEach(function (p) { assert(p[1] < back, 'inside the lounge at ' + p); });
});

test('nobody walks through the house next to it', function () {
    const N = one('neighbour'), H = require('./world-neighbour.js').HOUSE;
    reach.forEach(function (p) { assert(!(p[0] > N.x + H.left && p[0] < N.x + H.right && p[1] > N.y - H.deep && p[1] < N.y), 'inside it at ' + p); });
});

test('you bump into a thing where it stands on the ground, and nowhere else', function () {
    Map_.things.forEach(function (t) {
        if (!t.solid) return;
        const low = Art.solids[t.art].filter(function (s) { return s[5] < 15; }), x0 = Math.min.apply(null, low.map(function (s) { return t.x + s[1]; })), x1 = Math.max.apply(null, low.map(function (s) { return t.x + s[1] + s[3]; }));
        const y0 = Math.min.apply(null, low.map(function (s) { return t.y + s[2] - s[4]; })), y1 = Math.max.apply(null, low.map(function (s) { return t.y + s[2]; }));
        t.solid.forEach(function (s) { assert(s[0] >= x0 - 3 && s[0] + s[2] <= x1 + 3 && s[1] >= y0 - 3 && s[1] + s[3] <= y1 + 3, t.art + ': ' + s + ' is not inside ' + [x0, y0, x1, y1]); });
    });
});

test('the steps: at the door you stand 10 pixels higher, on the lower step 5, in front of them on the ground', function () {
    const L = one('lounge'), x = L.x + Lounge.door.x + Lounge.door.w / 2;
    assert.deepStrictEqual([Map_.up(x, L.y + 7), Map_.up(x, L.y + 21), Map_.up(x, L.y + 30)], [10, 5, 0]);
    assert.deepStrictEqual([Map_.up(x - 53, L.y + 7), Map_.up(x + 53, L.y + 7), Map_.up(x - 70, L.y + 7), Map_.up(x + 70, L.y + 7)], [5, 5, 0, 0]);
    reach.forEach(function (p) { assert(Map_.up(p[0], p[1]) === 0 || (Math.abs(p[0] - x) < 60 && p[1] > L.y && p[1] < L.y + 26), 'higher at ' + p); });
});

test('the door: you can walk up to it, and only there it says so', function () {
    const at = reach.filter(function (p) { const d = Map_.doorAt(p[0], p[1]); return d && d.name === 'Cigar Lounge'; });
    assert(at.length > 20, 'only ' + at.length + ' spots');
    assert.strictEqual(Map_.doorAt(Map_.start.x, Map_.start.y), null, 'not yet at the start');
    const lounge = one('lounge'), door = Lounge.door;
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
    lamps.forEach(function (l) { assert(Map_.lights.some(function (s) { return Math.abs(s.x - (l.x + 22)) < 3 && s.y < l.y && s.y > l.y - 140; }), 'no light at ' + l.x); });
});

/* ============================================================
   Shadows
   ============================================================ */

/* the rows of a shadow as spots: 'x,y' */
const spots = function (solids, sun) { const all = new Set(); Draw.shade(solids, sun).forEach(function (r) { for (let x = r[0]; x < r[0] + r[2]; x++) all.add(x + ',' + r[1]); }); return all; };
const SUN = { right: 0.5, back: 0.1 };

test('a shadow falls to the right and a little to the back, never to the left or to the front', function () {
    const s = spots([['box', 0, 0, 10, 6, 0, 20]], SUN), xs = Array.from(s, function (k) { return Number(k.split(',')[0]); }), ys = Array.from(s, function (k) { return Number(k.split(',')[1]); });
    assert.deepStrictEqual([Math.min.apply(null, xs), Math.max.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, ys)], [0, 19, -8, -1]);
    for (let x = 0; x < 10; x++) for (let y = -6; y < 0; y++) assert(s.has(x + ',' + y), 'not under the thing itself, at ' + x + ',' + y);
    assert(s.has('18,-7') && !s.has('18,-1') && !s.has('1,-8'), 'it does not lean');
});

test('the shadow of something round is round, and what hangs in the air throws one further away', function () {
    const ball = spots([['oval', 0, 0, 20, 10, 0, 0]], SUN), high = spots([['box', 0, 0, 10, 6, 40, 40]], SUN);
    assert(ball.has('10,-1') && ball.has('10,-10') && ball.has('0,-5') && !ball.has('1,-10') && !ball.has('18,-1'));
    assert(high.has('20,-10') && !high.has('5,-3') && high.size === 60, high.size + ' spots');
});

test('everything that stands on the ground throws a shadow', function () {
    Map_.things.forEach(function (t) { assert(t.art === 'boat' || (Art.solids[t.art] || []).length, t.art + ' has none'); });
});

test('each look has its own sun: long shadows in the evening, faint ones at night', function () {
    const sun = function (look) { return Draw.LOOKS[look].sun; };
    ['day', 'sunset', 'night'].forEach(function (look) { assert(sun(look).right > 0.3 && sun(look).back > 0 && sun(look).back < sun(look).right / 2, look); });
    assert(sun('sunset').right > sun('day').right * 1.3 && sun('night').strength < sun('day').strength);
});

test('the lounge does not darken its own steps, but it does darken the ground beside them', function () {
    ['day', 'sunset', 'night'].forEach(function (look) {
        const s = spots(Art.solids.lounge, Draw.LOOKS[look].sun);
        for (let x = Steps.x; x < Steps.x + Steps.w; x++) for (let y = 0; y < Steps.h - Lounge.door.up; y++) assert(!s.has(x + ',' + y), look + ': on the steps at ' + x + ',' + y);
        for (let x = Lounge.door.x; x < Lounge.door.x + Lounge.door.w; x++) for (let y = -Lounge.door.up; y < 0; y++) assert(!s.has(x + ',' + y), look + ': in the door at ' + x + ',' + y);
        assert(s.has(Lounge.left + 20 + ',0') && s.has(Lounge.right - 20 + ',0') && s.has(Lounge.right + 30 + ',-60'), look + ': none along the wall');
    });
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

test('it goes up and down steps softly, not in one jump', function () {
    const map = { free: function () { return true; }, up: function (x) { return x > 150 ? 10 : 0; } }, me = fresh();
    let last = me.up, most = 0;
    assert.strictEqual(last, 0);
    for (let t = 0; t < 1000; t += 16) { Game.step(me, { x: 1, y: 0 }, 16, map); most = Math.max(most, Math.abs(me.up - last)); last = me.up; }
    assert.strictEqual(me.up, 10);
    assert(most > 0 && most <= 3, 'a jump of ' + most);
    Game.step(me, { x: 0, y: 0 }, 1000, OPEN);
    assert.strictEqual(me.up, 0, 'without steps it stands on the ground');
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

test('on every screen you see more of the houses above you than of the street below, and on a laptop the roof of the lounge right away', function () {
    /* a laptop, a big screen, a small one, a phone, a phone on its side, in art pixels: at least so much above the feet, and below them */
    [[960, 455, 340, 100], [960, 540, 380, 100], [640, 360, 230, 100], [390, 700, 430, 240], [422, 330, 220, 90]].forEach(function (s) {
        const above = 2000 - Draw.camera(2000, 2000, s[0], s[1], { w: 5000, h: 5000 }).y, below = s[1] - above;
        assert(above >= s[2] && below >= s[3], s[0] + ' x ' + s[1] + ': ' + above + ' above, ' + below + ' below');
    });
    const top = Draw.camera(Map_.start.x, Map_.start.y, 960, 455, Map_).y, edge = Map_.doors[0].y - Lounge.foot + Lounge.roof.front;
    assert(top <= edge - 60, 'the roof ends at ' + edge + ', the screen begins at ' + top);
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
