/* ============================================================
   Whale World — draws the town's own art.

       node tools/world-art.js                  writes world/art/town2.png, square2.png and town.js,
                                                and party.png and party.js for New Year
       node tools/world-art.js --look <folder>  saves every picture on its own instead, to look at

   Everything is drawn with code, on the same pixels as the whales:
   the houses in world-lounge.js and world-neighbour.js, what stands in
   the street in world-street.js, trees and the harbour in
   world-things.js, the ground in world-ground.js, and everything that
   only stands on the town square in world-fountain.js, world-arcade.js,
   world-poolhall.js and world-square.js, with the tools of world-paint.js.
   What the square wears for New Year comes from world-party.js. The only pictures that come from somewhere else are
   the site owner's own decorations (OWN, below): they are read from
   originals/, which git ignores.

   A thing in the town has up to three pictures that fit on top of each
   other:
     base    the thing itself
     lit     what shines when it gets dark: windows, lamps, signs
     snow    the snow that lies on it
   and it says how much room it takes (solids), for its shadow. What moves
   has more pictures (moves): they go on top of the first one, or with
   `swap` they take its place.
   ============================================================ */

'use strict';

const fs = require('fs');
const path = require('path');
const Paint = require('./world-paint.js');
const Lounge = require('./world-lounge.js');
const Neighbour = require('./world-neighbour.js');
const Street = require('./world-street.js');
const Things = require('./world-things.js');
const Boat = require('./world-boat.js');
const Ground = require('./world-ground.js');
const Fountain = require('./world-fountain.js');
const Square = require('./world-square.js');
const Signs = require('./world-signs.js');
const Party = require('./world-party.js');

const OWNER = path.join(__dirname, '..', 'originals', 'whale-test', 'decorations');

/* the site owner's own decorations: which file is what */
const OWN = {
    logo: 'sprite-0001.png',                        /* 8: the whale logo, on the sign of the lounge */
    cup: 'whale-teacup.png',                        /* 1: the Whale Teacup, a statue on the square */
    lights: 'christmas-decor-for-silo.png'          /* 6: the long Christmas lights, in winter */
};

function owned() {
    const out = {};
    Object.keys(OWN).forEach(function (name) { out[name] = Paint.framesOf(fs.readFileSync(path.join(OWNER, OWN[name]))); });
    return out;
}
function ready() { return Object.keys(OWN).every(function (name) { return fs.existsSync(path.join(OWNER, OWN[name])); }); }

/* the steps of the lounge with a green mat, for the pool hall */
function stepsGreen() {
    const t = Lounge.steps(), wine = Paint.RAMPS.wine;
    t.base.each(function (c) { const n = wine.indexOf(c); return n < 0 ? c : Signs.BOTTLE[n]; });
    return t;
}

/* birds in four pictures: sitting, looking round or pecking, and flying with the wings up and down. They all look to the left. */
function birds() {
    return Object.assign({ gull: Things.gull(), gullLook: Things.gull(true), gullUp: Things.gullFlying(false), gullDown: Things.gullFlying(true) }, Square.pigeons());
}

/* what only stands on the town square: on a picture of its own */
function square() {
    return {
        fountain: Fountain.fountain(), jet: Fountain.jets(), hall: require('./world-poolhall.js').hall(), arcade: require('./world-arcade.js').arcade(), stepsGreen: stepsGreen(),
        benchBack: Square.benchBack(), benchSide: Square.benchSide(), benchSideB: Square.benchSideB(), signGate: Square.signGate(), barrier: Square.barrier(), signpost: Square.signpost(), notice: Square.notice(),
        stall: Square.stall(), bedA: Square.bedA(), bedB: Square.bedB(), ropes: Square.ropes(), bridge: Square.bridge(342), rowboat: Square.rowboat()
    };
}
function squareFloors() { return { plaza: Square.plaza(), floor: Square.floor(), pathDown: Square.pathDown(), pathAcross: Square.pathAcross(), carpet: Square.carpet() }; }

/* every thing that stands in the town: { name: { base, lit, snow, solids, moves, ms, swap } } */
/* every line in its own colour, see ownLines in world-paint.js. What shines or moves lies on top of the thing, so it gets the same lines. */
function inColour(t) {
    const old = t.base, own = Paint.ownLines(old), out = Object.assign({}, t, { base: own });
    const over = function (p) {
        const all = old.copy();
        p.px.forEach(function (c, i) { if (!Paint.isClear(c)) all.px[i] = c; });
        const done = Paint.ownLines(all), q = p.copy();
        p.px.forEach(function (c, i) { if (!Paint.isClear(c)) q.px[i] = c === old.px[i] ? own.px[i] : done.px[i]; });
        return q;
    };
    const top = function (p) { return p.w === old.w && p.h === old.h && !t.swap ? over(p) : Paint.ownLines(p); };
    if (t.lit) out.lit = top(t.lit);
    if (t.snow) out.snow = Paint.ownLines(t.snow);
    if (t.moves) out.moves = t.moves.map(top);
    return out;
}
function allInColour(all) { const out = {}; Object.keys(all).forEach(function (n) { out[n] = all[n].px ? Paint.ownLines(all[n]) : inColour(all[n]); }); return out; }
function things() {
    const own = owned(), all = Object.assign({
        lounge: Lounge.lounge({ logo: own.logo[0].pic }), steps: Lounge.steps(), neighbour: Neighbour.neighbour(), teacup: Things.teacup(own.cup), lights: Things.lights(own.lights, 4),
        lamp: Street.lamp(), bench: Street.bench(), crates: Street.crates(), box: Street.box(), barrel: Street.barrel(), barrels: Street.barrels(), board: Street.board(),
        topiary: Street.topiary(), potA: Street.pots.coral(), potB: Street.pots.blue(), potC: Street.pots.rose(), wall: Street.wall(192), post: Street.post(), gate: Street.gate(),
        bush: Things.bush(), tree: Things.tree(), pine: Things.pine(), bollard: Things.bollard(), lifebuoy: Things.lifebuoy(), lobsterPot: Things.lobsterPot(),
        net: Things.net(), rope: Things.rope(), boat: Boat.boat()
    }, birds(), square());
    /* the owner's own two decorations: the string of the lights is dark green, and the one black spot on the cup is not black */
    const swap = function (t, from, to) { [t.base].concat(t.moves).forEach(function (p) { p.each(function (c) { return c === from ? to : c; }); }); };
    swap(all.lights, 0x222034, Paint.RAMPS.leaf[1]);
    swap(all.teacup, 0x000000, Paint.RAMPS.iron[2]);
    return allInColour(all);
}

const WAVES = 8;
function ground() {
    const out = Object.assign({ cobbles: Ground.cobbles(), grass: Ground.grass(), pavement: Ground.pavement(), curb: Ground.curb(), curbSide: Ground.curbSide(), quay: Ground.quay(), quayWall: Ground.quayWall(), snowField: Ground.snowField(), snowGarden: Ground.snowField(true), snowCurb: Ground.snowCurb(), snowCurbSide: Ground.snowCurbSide(), bareA: Ground.bare(46, 48, 44, 30, 11), bareB: Ground.bare(80, 78, 42, 34, 12), bareC: Ground.bare(60, 40, 38, 24, 13) }, Ground.marks(), squareFloors());
    for (let n = 0; n < WAVES; n++) out['water' + n] = Ground.water(n, WAVES);
    return allInColour(out);
}

/* ---------- the files ---------- */

/* The pictures, and how wide they are. When places on them move, give them new names: a browser may keep an old list or an
   old picture for ten minutes, and together with a new one the town would be a jumble. The ones before stay a few days. */
const SHEETS = { town2: 1024, square2: 1280 };
const SHINES = ['lights', 'fountain', 'jet', 'arcade'];      /* what moves on these shines at night, too */
const SWAY = { tree: 0.78, pine: 0.9, bush: 0.9 };       /* what moves in the wind, and how much of it, from the top down */
const AIR = 0x6f80b4;                    /* the thin line round snow that ends in the air */

/* one line per picture or thing: "'lamp': [44, 151]," */
const lines = function (o) { return Object.keys(o).map(function (k) { return "        '" + k + "': " + JSON.stringify(o[k]).replace(/"(\w+)":/g, '$1: ').replace(/"/g, '\'').replace(/,/g, ', '); }).join(',\n'); };

/* { png: { town, square }, js }: all pictures on two sheets, and a script that says where each one is */
function files() {
    const all = things(), flat = ground(), pics = {}, size = {}, solids = {}, moves = {}, sway = {}, clocks = {}, where = {}, png = {};
    const own = Object.keys(square()).concat(Object.keys(squareFloors()));
    Object.keys(all).forEach(function (name) {
        const t = all[name];
        size[name] = [t.base.w, t.base.h];
        pics[name] = t.base;
        if (t.solids && t.solids.length) solids[name] = t.solids;
        if (t.lit) pics[name + '.lit'] = t.lit;
        if (t.snow) pics[name + '.snow'] = Paint.rimmed(t.snow, t.base, AIR);
        (t.moves || []).forEach(function (m, n) { pics[name + '.' + (n + 1)] = m; });
        if (t.moves) moves[name] = Object.assign({ n: t.moves.length + 1, ms: t.ms }, t.swap ? { swap: 1 } : {}, SHINES.includes(name) ? { lit: 1 } : {});
        if (SWAY[name]) sway[name] = Math.round(t.base.h * SWAY[name]);
    });
    Object.keys(birds()).forEach(function (name) { const p = all[name].base; pics[name + 'R'] = new Paint.Pic(p.w, p.h).paste(p, 0, 0, true); });
    const K = Neighbour.HOUSE.clock;
    clocks.neighbour = [K.x, Neighbour.HOUSE.foot - K.up, K.hour, K.minute];
    Object.assign(pics, flat);
    Object.keys(SHEETS).forEach(function (name, n) {
        const mine = {};
        Object.keys(pics).forEach(function (k) { if (own.includes(k.split('.')[0]) === (n === 1)) mine[k] = pics[k]; });
        const sheet = Paint.pack(mine, SHEETS[name]);
        Object.keys(sheet.where).forEach(function (k) { where[k] = sheet.where[k].concat(n); });
        png[name] = Paint.toPng(sheet.pic);
    });
    const js = `/* ============================================================
   Whale World — where each picture is in town2.png and square2.png.

   Made by tools/world-art.js. Don't change it by hand: change the
   drawing and run the tool again.

     sheets  the names of those files
     at      [x, y, width, height, left, top, sheet]: its place on the sheet,
             how much empty space around it was left out on the left and on
             top, and which sheet it is on
     size    width and height of a thing with that empty space
     solids  how much room a thing takes, for its shadow: see "shadows" in
             world/draw.js
     moves   things that move: how many pictures, and how long each one lasts
             in ms. The first one is the thing itself, the others are
             '<name>.1', '<name>.2' ... and go on top of it, or with "swap"
             take its place. "lit": they shine at night too
     sway    what moves in the wind: so many rows of it, from the top
     clocks  where a clock has its middle, from the left and from the top, and
             how long its two hands are
   ============================================================ */

(function (root, art) {
    if (typeof module === 'object' && module.exports) module.exports = art;
    else root.TownArt = art;
})(typeof globalThis !== 'undefined' ? globalThis : this, {
    sheets: ${JSON.stringify(Object.keys(SHEETS)).replace(/"/g, '\'').replace(',', ', ')},
    waves: ${WAVES},
    at: {
${lines(where)}
    },
    size: {
${lines(size)}
    },
    solids: {
${lines(solids)}
    },
    moves: {
${lines(moves)}
    },
    sway: {
${lines(sway)}
    },
    clocks: {
${lines(clocks)}
    }
});
`;
    return { png: png, js: js };
}

function partyThings() { return allInColour(Party.party()); }

/* { png, js }: what the square wears for New Year, on a small sheet of its own that is only fetched when it is needed */
function party() {
    const all = partyThings(), own = { tree: Things.tree().base, pine: Things.pine().base }, pics = {}, size = {}, solids = {}, moves = {}, sway = {}, where = {}, n = Object.keys(SHEETS).length;
    Object.keys(all).forEach(function (name) {
        const t = all[name], like = Party.LIKE[name];
        size[name] = [t.base.w, t.base.h];
        pics[name] = t.base;
        if (t.solids) solids[name] = t.solids;
        if (t.lit) pics[name + '.lit'] = t.lit;
        if (t.snow) pics[name + '.snow'] = Paint.rimmed(t.snow, t.base, AIR);
        t.moves.forEach(function (m, i) { pics[name + '.' + (i + 1)] = m; });
        moves[name] = Object.assign({ n: t.moves.length + 1, ms: t.ms, lit: 1 }, t.swap ? { swap: 1 } : {});
        if (like) sway[name] = Math.round(own[like].h * SWAY[like]);
    });
    const sheet = Paint.pack(pics, 768);
    Object.keys(sheet.where).forEach(function (k) { where[k] = sheet.where[k].concat(n); });
    const js = `/* ============================================================
   Whale World — where each picture is in party.png: the 2027 and the
   lights of New Year, see world/party.js. The same lists as in town.js,
   and these come on top of them.

   Made by tools/world-art.js. Don't change it by hand: change the
   drawing (tools/world-party.js) and run the tool again.
   ============================================================ */

(function (root, art) {
    if (typeof module === 'object' && module.exports) module.exports = art;
    else root.PartyArt = art;
})(typeof globalThis !== 'undefined' ? globalThis : this, {
    sheets: ['party'],
    at: {
${lines(where)}
    },
    size: {
${lines(size)}
    },
    solids: {
${lines(solids)}
    },
    moves: {
${lines(moves)}
    },
    sway: {
${lines(sway)}
    }
});
`;
    return { png: Paint.toPng(sheet.pic), js: js };
}

module.exports = { things: things, ground: ground, files: files, party: party, partyThings: partyThings, ready: ready, OWN: OWN, WAVES: WAVES };

if (require.main === module) {
    const at = process.argv.indexOf('--look');
    if (at > 0) {                                                   /* every picture on its own, to look at */
        const dir = process.argv[at + 1], all = things(), flat = ground();
        fs.mkdirSync(dir, { recursive: true });
        Object.keys(all).forEach(function (name) { ['base', 'lit', 'snow'].forEach(function (part) { if (all[name][part]) fs.writeFileSync(path.join(dir, name + '-' + part + '.png'), Paint.toPng(all[name][part])); }); });
        Object.keys(flat).forEach(function (name) { fs.writeFileSync(path.join(dir, 'ground-' + name + '.png'), Paint.toPng(flat[name])); });
        console.log(Object.keys(all).length + ' things, ' + Object.keys(flat).length + ' pictures for the ground');
    } else {
        const dir = path.join(__dirname, '..', 'world', 'art'), made = files();
        fs.mkdirSync(dir, { recursive: true });
        Object.keys(made.png).forEach(function (name) { fs.writeFileSync(path.join(dir, name + '.png'), made.png[name]); });
        fs.writeFileSync(path.join(dir, 'town.js'), made.js);
        const more = party();
        fs.writeFileSync(path.join(dir, 'party.png'), more.png);
        fs.writeFileSync(path.join(dir, 'party.js'), more.js);
        console.log(Object.keys(made.png).map(function (name) { return name + '.png ' + Math.round(made.png[name].length / 1024) + ' KB, '; }).join('') + 'town.js ' + Math.round(made.js.length / 1024) + ' KB, party.png ' + Math.round(more.png.length / 1024) + ' KB');
    }
}
