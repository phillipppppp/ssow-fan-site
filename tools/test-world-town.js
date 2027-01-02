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
const Hall = require('./world-poolhall.js').HALL;
const Arcade = require('./world-arcade.js').ARCADE;
const Timber = require('./world-neighbour.js').HOUSE;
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
    [Hall, Arcade].forEach(function (h) { assert(h.door.h >= TALLEST + 2 && h.door.w >= 56, h.door.w + ' x ' + h.door.h); });
});

test('the files in world/art are exactly what the tool draws', function () {
    const made = Make.files();
    Object.keys(made.png).forEach(function (name) { assert(fs.readFileSync(path.join(WORLD, 'art', name + '.png')).equals(made.png[name]), name + '.png is old: run node tools/world-art.js'); });
    assert.strictEqual(fs.readFileSync(path.join(WORLD, 'art', 'town.js'), 'utf8').replace(/\r\n/g, '\n'), made.js, 'town.js is old: run node tools/world-art.js');
}, Make.ready());

test('world/art holds our own art and nothing else', function () {
    assert.deepStrictEqual(fs.readdirSync(path.join(WORLD, 'art')).sort(), ['party.js', 'party.png', 'square.png', 'square2.png', 'town.js', 'town.png', 'town2.png']);
});

test('only decorations 1 to 8 are used', function () {
    const allowed = ['whale-teacup.png', 'whable-ssow.png', 'whale-couch.png', 'chair.png', 'christmas-decor-for-coop.png', 'christmas-decor-for-silo.png', 'whale-peeking.png', 'sprite-0001.png', 'stacked-whale-icon.png'];
    Object.keys(Make.OWN).forEach(function (name) { assert(allowed.includes(Make.OWN[name]), Make.OWN[name]); });
});

test('everything the first visit loads is far below 1 MB', function () {
    let size = 0;
    /* not the pictures before these (see SHEETS in world-art.js), which nobody loads any more,
       not the owner's test panel and admin page, not the page about privacy, and not the pictures that only come at New Year. Counted as they are here: on the way to the visitor the programs are packed to about a third. 73 KB of it is the sound, in place of files of many MB, 17 KB the other whales, 10 KB the chat and 8 KB the emojis and the mouse pointer. */
    const add = function (dir) { fs.readdirSync(dir, { withFileTypes: true }).forEach(function (f) { if (/^(try\.js|party\.png|items\.\w+|snow(-sound)?\.\w+|privacy\.\w+|town\.png|square\.png|admin\.\w+)$/.test(f.name)) return; if (f.isDirectory()) add(path.join(dir, f.name)); else size += fs.readFileSync(path.join(dir, f.name), 'latin1').replace(/\r\n/g, '\n').length; }); };
    add(WORLD);
    assert(size < 860000, Math.round(size / 1024) + ' KB');
});

test('a page that is half from before still starts: the old programs find their two buttons, hidden, and the new ones hand over what the old ones need', function () {
    const page = fs.readFileSync(path.join(WORLD, 'index.html'), 'utf8'), world = fs.readFileSync(path.join(WORLD, 'world.js'), 'utf8');
    ['further', 'closer'].forEach(function (id) { assert((page.match(/<button [^>]*>/g) || []).some(function (b) { return b.includes('id="' + id + '"') && / hidden\b/.test(b); }), id); assert(world.includes(id + ": $('" + id + "')"), id + ' in world.js'); });
    assert(/Chat\.start\(\{ bar: /.test(world), 'the bar for the old chat.js');
});

test('the picture is not too big for a phone', function () {
    assert.deepStrictEqual(Art.sheets, ['town2', 'square2']);
    Art.sheets.forEach(function (name, n) {
        const png = Paint.fromPng(fs.readFileSync(path.join(WORLD, 'art', name + '.png')));
        assert(png.w <= 2048 && png.h <= 2048, name + ': ' + png.w + 'x' + png.h);
        Object.keys(Art.at).forEach(function (k) { const p = Art.at[k]; if (p[6] === n) assert(p[0] + p[2] <= png.w && p[1] + p[3] <= png.h, k + ' is not on ' + name); });
    });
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
        if (/^(gull|dove)/.test(name) || name === 'lights' || name === 'jet') return;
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
        if (['lights', 'steps', 'stepsGreen', 'bridge'].includes(name) || /^dove/.test(name)) return;         /* those hang from a line, these lie against the wall; pigeons are as small as can be */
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

test('where the wind blew the snow away, there are cobbles below, and nobody shovelled', function () {
    const flat = Make.ground(), here = function (r, x, y) { return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h; };
    const bare = Map_.drifts.filter(function (d) { return /^bare/.test(d.art); });
    assert(bare.length > 4);
    bare.forEach(function (d) {
        each(flat[d.art], function (x, y) {
            const under = Map_.ground.filter(function (g) { return here(g, d.x + x, d.y + y); }).pop();
            assert.strictEqual(under.art, 'cobbles', d.art + ' at ' + (d.x + x) + ',' + (d.y + y));
            assert(Map_.snowy(d.x + x, d.y + y), d.art + ' at ' + (d.x + x) + ',' + (d.y + y) + ' is on a path that is free already');
        });
    });
}, Make.ready());

const one = function (art) { return Map_.things.find(function (t) { return t.art === art; }); };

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
    Map_.birds.forEach(function (b) { Game.birds([b]).list.forEach(function (one) { ['sit', 'look', 'up', 'down'].forEach(function (p) { ['', 'R'].forEach(function (side) { assert(Art.at[Game.BIRDS[one.kind][p] + side], one.kind + ' ' + p); }); }); }); });
    Map_.ground.concat(Map_.floors, Map_.decks, Map_.snow, Map_.drifts, Map_.garlands, Map_.tops).forEach(function (g) { assert(Art.at[g.art], g.art); });
});

test('you start on free ground, in front of the fountain', function () {
    const F = one('fountain'); assert(Map_.start.x > F.x && Map_.start.x < F.x + 356 && Map_.start.y > F.y && Map_.start.y < F.y + 150);
    assert(Map_.free(Map_.start.x, Map_.start.y));
});

test('the map knows where the big whale of the fountain has its head', function () {
    const F = one('fountain'), pic = ALL.fountain.base, f = Map_.face, x0 = F.x, y0 = F.y - Art.size.fountain[1], own = [];
    /* its eye: the dark round with a white spark. The one of the calf is further down */
    each(pic, function (x, y, c) { if (c === 0xffffff && pic.get(x + 1, y + 1) === 0x143844 && pic.get(x + 3, y + 1) === 0x143844) own.push([x + x0, y + y0]); });
    assert(own.length >= 2 && own[0][0] > f.left + 45 && own[0][0] < f.right - 15 && own[0][1] > f.top + 40 && own[0][1] < f.bottom - 30 && own[own.length - 1][1] > f.bottom, JSON.stringify([own, f]));
    /* nothing of it looks out of the box: above it, also with a cap of snow, or in front of its nose, where the basin is */
    const over = [], before = [], GREEN = [0x1c464e, 0x2a6263, 0x3f8078, 0x5f9f8d, 0x8cc0a4];
    for (let x = f.left - x0; x < f.right - x0; x++) for (let y = 0; y < f.top - y0; y++) if (pic.has(x, y) || ALL.fountain.snow.has(x, y)) over.push([x + x0, y + y0]);
    for (let x = f.left - x0 - 9; x < f.left - x0; x++) for (let y = 0; y < f.top - y0 + 60; y++) if (GREEN.includes(pic.get(x, y))) before.push([x + x0, y + y0]);
    assert.deepStrictEqual([over.slice(0, 3), before.slice(0, 3)], [[], []]);
}, Make.ready());

test('there is room to walk, and it does not leave the map', function () {
    assert(reach.length * 16 > 200000, 'only ' + reach.length * 16 + ' pixels to walk on');
    reach.forEach(function (p) { assert(p[0] > 20 && p[0] < Map_.w - 20 && p[1] > 100 && p[1] < Map_.h, 'you can leave at ' + p); });
});

test('nobody walks into the water', function () {
    const edge = Map_.ground.find(function (g) { return g.art === 'quay'; });
    const deck = Map_.decks[0], stop = one('barrier').y;
    reach.forEach(function (p) { assert(p[1] <= edge.y + 16 || (p[0] > deck.x + 28 && p[0] < deck.x + 128 && p[1] < stop), 'in the water at ' + p); });
});

test('nobody stands inside a thing', function () {
    const solid = Map_.things.filter(function (t) { return t.solid; });
    assert(solid.length > 15);
    solid.forEach(function (t) {
        t.solid.forEach(function (s) { assert(!Map_.free(s[0] + s[2] / 2, s[1] + s[3] / 2), t.art + ' at ' + t.x + ',' + t.y + ' is not solid'); });
    });
});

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
    const P = one('hall'), q = P.x + Hall.door.x + Hall.door.w / 2;
    assert.deepStrictEqual([Map_.up(q, P.y + 7), Map_.up(q, P.y + 21), Map_.up(q, P.y + 30)], [10, 5, 0]);
    reach.forEach(function (p) { assert(Map_.up(p[0], p[1]) === 0 || [[x, L.y], [q, P.y]].some(function (d) { return Math.abs(p[0] - d[0]) < 60 && p[1] > d[1] && p[1] < d[1] + 26; }), 'higher at ' + p); });
});

test('three doors: each one can be reached, and says its name right in front of it', function () {
    assert.deepStrictEqual(Map_.doors.map(function (d) { return d.name; }).sort(), ['Cigar Lounge', 'Pool Hall', 'Whale Arcade']);
    [['Pool Hall', one('hall'), Hall.door], ['Whale Arcade', one('arcade'), Arcade.door]].forEach(function (h) {
        const at = reach.filter(function (p) { const d = Map_.doorAt(p[0], p[1]); return d && d.name === h[0]; }), middle = h[1].x + h[2].x + h[2].w / 2;
        assert(at.length > 20, h[0] + ': only ' + at.length + ' spots');
        at.forEach(function (p) { assert(Math.abs(p[0] - middle) < h[2].w / 2 + 10 && p[1] - h[1].y < 44, h[0] + ' at ' + p); });
        assert(at.some(function (p) { return Math.abs(p[0] - middle) < 4; }), 'the middle of the door is blocked: ' + h[0]);
    });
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
    ['lamp', 'teacup', 'tree', 'bench', 'crates', 'fountain', 'hall', 'arcade', 'stall', 'notice', 'signpost', 'bedA', 'bedB', 'benchBack', 'topiary'].forEach(function (name) {
        const list = Map_.things.filter(function (t) { return t.art === name; });
        assert(list.length, 'no ' + name);
        const both = list.some(function (t) {
            const w = Art.size[name][0], h = Art.size[name][1];
            const over = reach.filter(function (p) { return Math.abs(p[0] - (t.x + w / 2)) < w / 2 && p[1] > t.y - h * 0.9 && p[1] < t.y + 80; });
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
    Map_.things.forEach(function (t) { assert(['boat', 'rowboat'].includes(t.art) || (Art.solids[t.art] || []).length, t.art + ' has none'); });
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

test('the camera follows the whale and stops at the edges', function () {
    const map = { w: 1000, h: 800 };
    const mid = Draw.camera(500, 500, 400, 300, map);
    near(500 - mid.x, 200, 1); assert(500 - mid.y > 150 && 500 - mid.y < 260, 'the whale is at ' + (500 - mid.y));
    assert.deepStrictEqual(Draw.camera(10, 10, 400, 300, map), { x: 0, y: 0 });
    assert.deepStrictEqual(Draw.camera(990, 790, 400, 300, map), { x: 600, y: 500 });
    const c = Draw.camera(500.6, 500.4, 400, 300, map);
    assert(Number.isInteger(c.x) && Number.isInteger(c.y));
});

test('on every screen you see more of the houses above you than of the street below, and on a laptop the whole whale fountain right away', function () {
    /* a laptop, a big screen, a small one, a phone, a phone on its side, in art pixels: at least so much above the feet, and below them */
    [[960, 455, 340, 100], [960, 540, 380, 100], [640, 360, 230, 100], [390, 700, 430, 240], [422, 330, 220, 90]].forEach(function (s) {
        const above = 2000 - Draw.camera(2000, 2000, s[0], s[1], { w: 5000, h: 5000 }).y, below = s[1] - above;
        assert(above >= s[2] && below >= s[3], s[0] + ' x ' + s[1] + ': ' + above + ' above, ' + below + ' below');
    });
    const top = Draw.camera(Map_.start.x, Map_.start.y, 960, 455, Map_).y, edge = one('fountain').y - Art.size.fountain[1];
    assert(top <= edge - 30, 'the fountain begins at ' + edge + ', the screen begins at ' + top);
});

test('at the entrance the big whale of the fountain looks out below the title, and above the card when there is room', function () {
    const f = Map_.face;
    /* windows: how wide and high; CSS pixels of an art pixel; the free rows between the title and the card */
    [[1280, 720, 2, 130, 350], [1366, 650, 2, 130, 280], [1536, 730, 1.6, 130, 360], [1920, 1080, 3, 130, 710], [1920, 1080, 2, 130, 710], [1280, 720, 4, 130, 350], [390, 760, 1, 86, 405], [360, 640, 1, 82, 261], [844, 390, 1, 52, 60], [320, 480, 1, 75, 101]].forEach(function (s) {
        const css = s[2], w = Math.ceil(s[0] / css), h = Math.ceil(s[1] / css), low = Draw.stand(h), free = { top: s[3], bottom: s[4] }, name = s.join(' ');
        const at = function (turn) { const eye = Draw.stroll(turn, f, free, css, low * s[1]), cam = Draw.camera(eye.x, eye.y, w, h, Map_, low); return { left: (f.left - cam.x) * css, right: (f.right - cam.x) * css, top: (f.top - cam.y) * css, bottom: (f.bottom - cam.y) * css, cam: cam }; };
        const rest = at(0), above = rest.top - free.top, below = free.bottom - rest.bottom;
        if ((f.bottom - f.top) * css <= s[4] - s[3]) assert(Math.abs(above - below) <= 3 * css, name + ': it should be in the middle, but there are ' + above + ' above it and ' + below + ' below');
        else assert(Math.abs(above) <= 2 * css, name + ': it should be right below the title, not at ' + rest.top);
        assert(rest.left > s[0] * 0.15 && rest.right < s[0] * 0.85, name + ': from ' + rest.left + ' to ' + rest.right);
        let far = 0;
        for (let i = 0; i <= 400; i++) {
            const now = at(i / 400), side = now.left - rest.left;
            assert(now.top >= free.top - css, name + ': the title lies on its face at ' + i / 400 + ', from ' + now.top);
            if (Math.abs(side) < 150 * css) assert(now.bottom <= rest.bottom + 10 * css, name + ': it sinks behind the card at ' + i / 400);
            far = Math.max(far, Math.abs(side) / css);
        }
        assert(far > 300, name + ': the camera only goes ' + far);
    });
});

test('at the entrance the camera stays a while at the whale, and then strolls to both sides without a jump', function () {
    const at = function (turn) { return Draw.stroll(turn, Map_.face, { top: 130, bottom: 350 }, 2, 500); }, rest = at(0);
    assert.deepStrictEqual(rest, at(1)); assert.strictEqual(rest.x, Map_.start.x);
    assert(Math.abs(at(0.06).x - rest.x) < 25 && Math.abs(at(0.94).x - rest.x) < 25);
    assert(at(0.25).x > rest.x + 330 && at(0.75).x < rest.x - 330); assert(at(0.25).y < rest.y - 100, 'there it looks up to the houses');
    for (let i = 0; i < 1000; i++) assert(Math.hypot(at(i / 1000).x - at((i + 1) / 1000).x, at(i / 1000).y - at((i + 1) / 1000).y) < 4, 'at ' + i / 1000);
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

test('the sun and the moon glitter as thickly on the water as approved, however big the water is, and never beside it', function () {
    const small = { x: 0, y: 1198, w: 1900, h: 132 }, big = { x: 0, y: 1198, w: 1920, h: 282 }, spot = { x: 700, wide: 150 };
    const count = function (water) { let n = 0; for (let t = 0; t < 40; t++) n += Draw.sparks(t * 310, water, spot).length; return n / 40; };
    assert(count(small) > 45 && count(small) < 75, count(small) + ' at a time');
    assert(Math.abs(count(big) / count(small) - 282 / 132) < 0.15, count(big) + ' and ' + count(small));
    Draw.sparks(4321, big, spot).forEach(function (s) { assert(s.y >= big.y && s.y < big.y + big.h && s.w >= 1 && [0, 1, 2].includes(s.tone) && s.strength > 0 && s.strength <= 1 && Math.abs(s.x + s.w / 2 - spot.x) <= spot.wide * 1.1 + 1, JSON.stringify(s)); });
});

test('snowflakes: never outside the screen, fewer and slower with less motion', function () {
    const all = Draw.flakes(400, 300, 5000, false), few = Draw.flakes(400, 300, 5000, true);
    assert(all.length > 40 && few.length < all.length / 2 && few.length > 8, all.length + ' and ' + few.length);
    all.forEach(function (f) { assert(f.x >= 0 && f.x < 400 && f.y >= 0 && f.y < 300, f.x + ',' + f.y); });
    const a = Draw.flakes(400, 300, 1000, false), b = Draw.flakes(400, 300, 1100, false), c = Draw.flakes(400, 300, 1000, true), d = Draw.flakes(400, 300, 1100, true);
    const fall = function (p, q) { const l = p.map(function (f, i) { return q[i].y - f.y; }).filter(function (v) { return v >= 0; }); return l.reduce(function (s, v) { return s + v; }, 0) / l.length; };
    assert(fall(a, b) > 1.5 && fall(c, d) < fall(a, b) * 0.7, fall(a, b) + ' and ' + fall(c, d));
});

test('the more of the town you see, the thinner the snow gets: a phone draws at most 620 flakes in the far view, a laptop 800', function () {
    const n = function (w, h) { return Draw.flakes(w, h, 1000, false).length; };
    assert.strictEqual(n(390, 664), 216, 'the normal view stays as it was approved');
    assert(n(585, 996) > 1.7 * 216 && n(585, 996) < 486, 'phone, far: ' + n(585, 996));
    assert(n(720, 1400) > n(585, 996) && n(720, 1400) <= 620, 'cheap long phone, far: ' + n(720, 1400));
    assert(n(1920, 912) > n(720, 1400) && n(1920, 912) <= 800, 'laptop, far: ' + n(1920, 912));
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

/* ============================================================
   The town square
   ============================================================ */

test('behind every door is a real page of the site: poker, Whale Pool and all minigames', function () {
    assert.deepStrictEqual(Map_.doors.map(function (d) { return [d.name, d.page]; }), [['Cigar Lounge', 'poker.html'], ['Whale Arcade', 'minigames.html'], ['Pool Hall', 'whale-pool.html']]);
    Map_.doors.forEach(function (d) { assert(fs.existsSync(path.join(__dirname, '..', d.page)), d.page); });
});

test('who comes back from a game has room to stand in front of its door', function () {
    Map_.doors.forEach(function (d) {
        assert(Map_.free(d.back.x, d.back.y), d.name + ': nobody can stand at ' + d.back.x + ',' + d.back.y);
        assert.strictEqual(Map_.doorAt(d.back.x, d.back.y), d);
        assert.strictEqual(d.back.x, d.sign.x, 'right in front of it');
    });
});

test('the way to the bridge and to the gate is clear, and a sign says "coming soon" where it ends', function () {
    const F = one('fountain'), axis = F.x + 178, B = one('barrier'), S = one('signGate');
    const near = function (x, y) { return reach.some(function (p) { return Math.abs(p[0] - x) < 5 && Math.abs(p[1] - y) < 5; }); };
    assert(near(axis, B.y - 20), 'you cannot get to the barrier'); assert(near(axis, S.y + 20), 'you cannot get to the sign at the gate');
    assert(!reach.some(function (p) { return p[1] > B.y; }), 'you can get past the barrier');
    for (let y = S.y + 30; y < F.y - 220; y += 10) assert(near(axis, y), 'the way to the gate is blocked at ' + y);
    for (let x = F.x + 380; x < one('hall').x + 186; x += 10) assert([996, 1040, 1064].some(function (y) { return near(x, y); }), 'the way to the pool hall is blocked at ' + x);
});

test('the floor with the whale tail stays empty, for events', function () {
    const f = Map_.open, inside = function (x, y) { return Math.hypot((x - f.x) / f.rx, (y - f.y) / f.ry) < 1; };
    assert(f.rx > 180 && f.ry > 110);
    Map_.things.forEach(function (t) { (t.solid || []).forEach(function (s) { for (let x = s[0]; x <= s[0] + s[2]; x += 2) for (let y = s[1]; y <= s[1] + s[3]; y += 2) assert(!inside(x, y), t.art + ' stands on it at ' + x + ',' + y); }); });
    Map_.birds.concat(Map_.marks).forEach(function (b) { assert(!inside(b.x, b.y), b.art || b.kind); });
    for (let a = 0; a < 6.28; a += 0.1) for (const k of [0, 0.4, 0.8, 0.97]) assert(Map_.free(f.x + Math.cos(a) * f.rx * k, f.y + Math.sin(a) * f.ry * k), 'not free');
});

/* where a thing is sorted, for the column of the map at x */
const sortAt = function (t, x) { const c = Draw.fronts(Art.solids[t.art] || [], Art.size[t.art][0]).find(function (p) { return x >= t.x + p.x && x < t.x + p.x + p.w; }); return t.y + (c ? c.y : 0); };

test('something wide and round is cut into columns, each sorted where it stands', function () {
    const all = Draw.fronts([['oval', 0, 0, 200, 100, 0, 20]], 200);
    assert(all.length > 6, all.length + ' columns');
    assert.strictEqual(all.reduce(function (s, c) { return s + c.w; }, 0), 200);
    let x = 0; all.forEach(function (c) { assert.strictEqual(c.x, x); x += c.w; });
    const y = function (at) { return all.find(function (c) { return at >= c.x && at < c.x + c.w; }).y; };
    near(y(100), 0, 1); assert(y(2) <= -36 && y(197) <= -36, y(2) + ' at the side');
    assert.deepStrictEqual(Draw.fronts([['box', 5, 0, 90, 60, 0, 80]], 100), [{ x: 0, w: 100, y: 0 }], 'a house stays in one piece');
    assert.deepStrictEqual(Draw.fronts([], 30), [{ x: 0, w: 30, y: 0 }]);
});

test('wherever you stand, you are behind what is in front of you and in front of what is behind you', function () {
    Map_.things.forEach(function (t) {
        (t.solid || []).forEach(function (s) {
            reach.forEach(function (p) {
                if (p[0] + 9 <= s[0] || p[0] - 9 >= s[0] + s[2] || Math.abs(p[1] - s[1]) > s[3] + 40) return;       /* 9: not only a toe beside it */
                const x = Math.max(s[0], Math.min(s[0] + s[2] - 1, p[0])), y = sortAt(t, x);
                if (p[1] <= s[1] + 1) assert(p[1] < y, 'behind ' + t.art + ' ' + t.x + ',' + t.y + ' you are drawn in front of it, at ' + p);
                if (p[1] >= s[1] + s[3]) assert(p[1] >= y, 'in front of ' + t.art + ' ' + t.x + ',' + t.y + ' you are drawn behind it, at ' + p + ', it is sorted at ' + y);
            });
        });
    });
});

/* a way back over the grid of "reach", as steps for a real walk */
const HOME = (function () {
    const from = new Map(), key = function (x, y) { return x + ',' + y; }, todo = [[Map_.start.x, Map_.start.y]], ok = new Set(reach.map(function (p) { return key(p[0], p[1]); }));
    from.set(key(Map_.start.x, Map_.start.y), null);
    for (let i = 0; i < todo.length; i++) [[4, 0], [-4, 0], [0, 4], [0, -4]].forEach(function (d) { const n = [todo[i][0] + d[0], todo[i][1] + d[1]], k = key(n[0], n[1]); if (ok.has(k) && !from.has(k)) { from.set(k, todo[i]); todo.push(n); } });
    return from;
})();

test('nobody gets stuck: after a long walk in all directions, everybody finds the way back to the start', function () {
    const r = Paint.chance(2027), X = Map_.start.x, Y = Map_.start.y, edges = [];
    for (let n = 0; n < 40; n++) {
        const at = reach[Math.floor(r() * reach.length)], me = Game.whale(at[0], at[1]);
        /* against walls, into corners, slanting, with a slow and with a fast computer */
        for (let i = 0; i < 40; i++) { const a = r() < 0.6 ? Math.floor(r() * 8) * Math.PI / 4 : r() * 7, push = r() < 0.8 ? 1 : 0.4; for (let t = 0, ms = r() < 0.5 ? 16 : 45; t < 1200; t += ms) { Game.step(me, { x: Math.cos(a) * push, y: Math.sin(a) * push }, ms, Map_); assert(Map_.free(me.x, me.y), 'inside something at ' + me.x + ',' + me.y); } }
        edges.push([me.x, me.y]);
        let goal = [Math.round((me.x - X) / 4) * 4 + X, Math.round((me.y - Y) / 4) * 4 + Y];
        if (!HOME.has(goal.join())) goal = [[4, 0], [-4, 0], [0, 4], [0, -4], [4, 4], [-4, -4], [4, -4], [-4, 4]].map(function (d) { return [goal[0] + d[0], goal[1] + d[1]]; }).find(function (g) { return HOME.has(g.join()); });
        assert(goal, 'closed in at ' + me.x + ',' + me.y);
        for (let left = 9000; HOME.get(goal.join()) !== null || Math.hypot(me.x - X, me.y - Y) > 4; left--) {
            assert(left > 0, 'stuck at ' + me.x + ',' + me.y + ' on the way to ' + goal);
            if (Math.hypot(goal[0] - me.x, goal[1] - me.y) < 2.5 && HOME.get(goal.join())) goal = HOME.get(goal.join());
            const dx = goal[0] - me.x, dy = goal[1] - me.y, far = Math.hypot(dx, dy) || 1;
            Game.step(me, { x: dx / far, y: dy / far }, 16, Map_);
        }
    }
    assert(new Set(edges.map(String)).size > 30);
});

test('there is no free spot on the map that you cannot get to: no pocket to be locked in', function () {
    const ok = new Set(reach.map(function (p) { return p.join(); })), lost = [];
    for (let x = Map_.start.x % 4; x < Map_.w; x += 4) for (let y = Map_.start.y % 4; y < Map_.h; y += 4) if (Map_.free(x, y) && !ok.has(x + ',' + y)) lost.push(x + ',' + y);
    assert.strictEqual(lost.length, 0, lost.length + ' spots, like ' + lost.slice(0, 8).join(' '));
});

/* ---------- the clock ---------- */

test('the clock shows the time: both hands point the right way', function () {
    const turn = function (list) { const far = list.reduce(function (a, b) { return Math.hypot(b[0], b[1]) > Math.hypot(a[0], a[1]) ? b : a; }); return ((Math.atan2(far[0], -far[1]) * 180 / Math.PI) + 360) % 360; };
    [[3, 0, 90, 0], [9, 30, 285, 180], [0, 0, 0, 0], [15, 0, 90, 0], [6, 15, 187.5, 90], [23, 45, 352.5, 270], [12, 20, 10, 120]].forEach(function (t) {
        const h = Draw.hands(t[0], t[1], 13, 21), off = function (a, b) { return Math.abs(((a - b) % 360 + 540) % 360 - 180); };
        assert(off(turn(h.hour), t[2]) < 7, t + ': the hour hand is at ' + turn(h.hour));
        assert(off(turn(h.minute), t[3]) < 5, t + ': the minute hand is at ' + turn(h.minute));
        const long = function (l) { return Math.max.apply(null, l.map(function (p) { return Math.hypot(p[0], p[1]); })); };
        near(long(h.minute), 21, 2); near(long(h.hour), 13, 2);
        assert(h.hour.length > h.minute.length * 0.8, 'the hour hand is not thicker');
    });
});

test('the hands have a face to go round on', function () {
    const c = Art.clocks.neighbour, p = ALL.neighbour.base, pale = p.get(c[0] + 5, c[1] - 5);
    assert.strictEqual(c[3], Timber.clock.minute);
    for (let a = 0; a < 6.28; a += 0.05) for (let r = 0; r < c[2]; r++) assert.strictEqual(p.get(Math.round(c[0] + Math.sin(a) * r), Math.round(c[1] - Math.cos(a) * r)), pale, 'something is in the way');
    assert(ALL.neighbour.lit.has(c[0] + 5, c[1] - 5), 'it does not shine at night');
}, Make.ready());

/* ---------- trees, water and birds ---------- */

test('trees move in the wind: the top a little, the trunk not at all, and never in jumps', function () {
    let most = 0;
    ['tree', 'pine', 'bush'].forEach(function (name) {
        const h = Art.sway[name];
        for (let now = 0; now < 9000; now += 100) for (let row = 0; row < h; row += 6) {
            const a = Draw.sway(name, h, row, now, 300, false);
            most = Math.max(most, Math.abs(a));
            assert(Math.abs(a - Draw.sway(name, h, row + 6, now, 300, false)) <= 1, name + ' tears at row ' + row);
            assert(Math.abs(a - Draw.sway(name, h, row, now + 16, 300, false)) <= 1);
            assert.strictEqual(Draw.sway(name, h, row, now, 300, true), 0, 'with less motion it stands still');
        }
        assert.strictEqual(Draw.sway(name, h, h, 700, 300, false), 0);
    });
    assert(most >= 1 && most <= 3, most + ' pixels');
});

test('the water of the fountain moves, and falls through the air without leaving anything behind', function () {
    assert(Art.moves.fountain.n >= 4 && Art.moves.fountain.lit);
    assert(Art.moves.jet.n >= 5 && Art.moves.jet.swap, 'its pictures have to replace each other');
    assert(Map_.tops.some(function (t) { return t.art === 'jet'; }));
}, Make.ready());

test('rings on the water: always inside it, they grow and fade, and there are fewer with less motion', function () {
    const w = Map_.water; let many = 0, few = 0, last = null;
    for (let now = 0; now < 60000; now += 16) {
        const all = Draw.rings(now, w, false);
        many += all.length; few += Draw.rings(now, w, true).length;
        all.forEach(function (r) { assert(r.x > w.x + 18 && r.x < w.x + w.w - 18 && r.y > w.y + 7 && r.y < w.y + w.h - 7 && r.strength >= 0 && r.strength <= 1, JSON.stringify(r)); });
        const one = all[0], same = last && one && last.x === one.x && last.y === one.y;
        if (same) assert(one.r >= last.r && one.r - last.r < 0.5 && one.strength <= last.strength);
        last = one;
    }
    assert(many > few * 1.8 && few > 0, many + ' and ' + few);
});

const flock = function (x, y) { return Game.birds([{ kind: 'dove', x: x, y: y }, { kind: 'dove', x: x + 30, y: y + 8 }, { kind: 'gull', x: x + 600, y: y, on: y + 28 }]); };

test('birds stay when you are far away, and fly off when you come near', function () {
    const all = flock(300, 300), far = [{ x: 100, y: 300 }], close = [{ x: 270, y: 305 }];
    for (let t = 0; t < 5000; t += 16) all.step(far, 16);
    all.list.forEach(function (b) { assert.strictEqual(b.state, 'sit'); assert.strictEqual(b.high, 0); });
    for (let t = 0; t < 900; t += 16) all.step(close, 16);
    const a = all.list[0];
    assert.strictEqual(a.state, 'off'); assert(a.high > 15 && a.x > 330, 'away from you and up: ' + a.x + ', ' + a.high);
    assert.strictEqual(all.list[1].state, 'off', 'the one beside it goes too'); assert.strictEqual(all.list[2].state, 'sit', 'the one far away stays');
    for (let t = 0; t < 6000; t += 16) all.step(close, 16);
    assert.strictEqual(a.state, 'away');
});

test('they come back to their own spot, but not while somebody is there', function () {
    const all = flock(300, 300), close = [{ x: 280, y: 305 }], a = all.list[0];
    for (let t = 0; t < 60000; t += 16) all.step(close, 16);
    assert.strictEqual(a.state, 'away', 'it comes back to somebody who is standing there');
    let jump = 0, was = null;
    for (let t = 0; t < 30000; t += 16) { all.step([{ x: 900, y: 900 }], 16); if (a.state !== 'away') { if (was) jump = Math.max(jump, Math.hypot(a.x - was[0], a.high - was[1])); was = [a.x, a.high]; } }
    assert.deepStrictEqual([a.state, a.x, a.y, a.high], ['sit', 300, 300, 0]);
    assert(jump < 8, 'it jumps ' + jump + ' pixels');
});

test('a bird that is landing turns round when you walk up', function () {
    const all = flock(300, 300), a = all.list[0];
    for (let t = 0; t < 1000; t += 16) all.step([{ x: 280, y: 300 }], 16);
    let n = 0; while (a.state !== 'back' && n++ < 4000) all.step([{ x: 900, y: 900 }], 16);
    assert.strictEqual(a.state, 'back');
    while (a.high > 60) all.step([{ x: 900, y: 900 }], 16);
    all.step([{ x: 290, y: 300 }], 16);
    assert.strictEqual(a.state, 'off');
});

test('the birds on the map: pigeons near the fountain, where a whale can come close', function () {
    const doves = Map_.birds.filter(function (b) { return b.kind === 'dove'; });
    assert(doves.length >= 6);
    doves.forEach(function (d) { assert(Map_.free(d.x, d.y), 'a pigeon sits inside something at ' + d.x + ',' + d.y); });
    assert(Map_.birds.some(function (b) { return b.kind === 'gull'; }));
});

/* ---------- winter ---------- */

test('in winter somebody shovelled the ways: from the start you can walk to every door without a footprint', function () {
    const clear = new Set(reach.filter(function (p) { return !Map_.snowy(p[0], p[1]); }).map(String)), seen = new Set(), todo = [[Map_.start.x, Map_.start.y]];
    assert(clear.has(String(todo[0])), 'there is snow at the start');
    while (todo.length) { const p = todo.pop(), k = String(p); if (seen.has(k) || !clear.has(k)) continue; seen.add(k); [[4, 0], [-4, 0], [0, 4], [0, -4]].forEach(function (d) { todo.push([p[0] + d[0], p[1] + d[1]]); }); }
    Map_.doors.forEach(function (d) { assert(Array.from(seen).some(function (k) { const p = k.split(',').map(Number), at = Map_.doorAt(p[0], p[1]); return at && at.name === d.name; }), d.name); });
    assert(seen.has(String([Map_.start.x + Math.round((Map_.open.x - Map_.start.x) / 4) * 4, Map_.start.y + Math.round((Map_.open.y - Map_.start.y) / 4) * 4])), 'the floor for events');
    assert(reach.filter(function (p) { return Map_.snowy(p[0], p[1]); }).length > reach.length * 0.5, 'hardly any snow is left');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed' + (skipped ? ', ' + skipped + ' skipped' : ''));
process.exit(failed ? 1 : 0);
