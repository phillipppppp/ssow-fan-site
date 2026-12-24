/* ============================================================
   Whale World — draws the town's own art.

       node tools/world-art.js                  writes world/art/town.png and town.js
       node tools/world-art.js --look <folder>  saves every picture on its own instead, to look at

   Everything is drawn with code, on the same pixels as the whales:
   the houses in world-lounge.js and world-neighbour.js, what stands in
   the street in world-street.js, trees and the harbour in
   world-things.js, the ground in world-ground.js, with the tools of
   world-paint.js. The only pictures that come from somewhere else are
   the site owner's own decorations (OWN, below): they are read from
   originals/, which git ignores.

   A thing in the town has up to three pictures that fit on top of each
   other:
     base    the thing itself
     lit     what shines when it gets dark: windows, lamps, signs
     snow    the snow that lies on it
   and it says how much room it takes (solids), for its shadow.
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

/* every thing that stands in the town: { name: { base, lit, snow, solids, moves, ms } } */
function things() {
    const own = owned();
    return {
        lounge: Lounge.lounge({ logo: own.logo[0].pic }), steps: Lounge.steps(), neighbour: Neighbour.neighbour(), teacup: Things.teacup(own.cup), lights: Things.lights(own.lights, 4),
        lamp: Street.lamp(), bench: Street.bench(), crates: Street.crates(), box: Street.box(), barrel: Street.barrel(), barrels: Street.barrels(), board: Street.board(),
        topiary: Street.topiary(), potA: Street.pots.coral(), potB: Street.pots.blue(), potC: Street.pots.rose(), wall: Street.wall(192), post: Street.post(), gate: Street.gate(),
        bush: Things.bush(), tree: Things.tree(), pine: Things.pine(), bollard: Things.bollard(), lifebuoy: Things.lifebuoy(), lobsterPot: Things.lobsterPot(),
        net: Things.net(), rope: Things.rope(), boat: Boat.boat(), gull: Object.assign(Things.gull(), { moves: [Things.gull(true).base] })
    };
}

const WAVES = 8;
function ground() {
    const out = Object.assign({ cobbles: Ground.cobbles(), grass: Ground.grass(), pavement: Ground.pavement(), curb: Ground.curb(), curbSide: Ground.curbSide(), quay: Ground.quay(), quayWall: Ground.quayWall(), snowField: Ground.snowField(), snowGarden: Ground.snowField(true), snowCurb: Ground.snowCurb(), snowCurbSide: Ground.snowCurbSide(), bank: Ground.bank(124, 151), bareA: Ground.bare(46, 48, 44, 30, 11), bareB: Ground.bare(80, 78, 42, 34, 12), bareC: Ground.bare(60, 40, 38, 24, 13) }, Ground.marks());
    for (let n = 0; n < WAVES; n++) out['water' + n] = Ground.water(n, WAVES);
    return out;
}

/* ---------- the two files ---------- */

const WIDE = 1024;
const AIR = 0x6f80b4;                    /* the thin line round snow that ends in the air */

/* { png, js }: all pictures on one sheet, and a script that says where each one is */
function files() {
    const all = things(), flat = ground(), pics = {}, size = {}, solids = {}, moves = {};
    Object.keys(all).forEach(function (name) {
        const t = all[name];
        size[name] = [t.base.w, t.base.h];
        pics[name] = t.base;
        if (t.solids && t.solids.length) solids[name] = t.solids;
        if (t.lit) pics[name + '.lit'] = t.lit;
        if (t.snow) pics[name + '.snow'] = Paint.rimmed(t.snow, t.base, AIR);
        (t.moves || []).forEach(function (m, n) { pics[name + '.' + (n + 1)] = m; });
        if (t.moves) moves[name] = { n: t.moves.length + 1, ms: t.ms || 0 };
    });
    Object.assign(pics, flat);
    const sheet = Paint.pack(pics, WIDE), line = function (o) { return Object.keys(o).map(function (k) { return "        '" + k + "': " + JSON.stringify(o[k]).replace(/"(\w+)":/g, '$1: ').replace(/"/g, '\'').replace(/,/g, ', '); }).join(',\n'); };
    const js = `/* ============================================================
   Whale World — where each picture is in town.png.

   Made by tools/world-art.js. Don't change it by hand: change the
   drawing and run the tool again.

     at      [x, y, width, height, left, top]: its place on the sheet, and
             how much empty space around it was left out on the left and on top
     size    width and height of a thing with that empty space
     solids  how much room a thing takes, for its shadow: see "shadows" in
             world/draw.js
     moves   things that move: how many pictures, and how long each one lasts
             (0: the town decides). The first one is the thing itself, the
             others are '<name>.1', '<name>.2' ... and go on top of it
   ============================================================ */

(function (root, art) {
    if (typeof module === 'object' && module.exports) module.exports = art;
    else root.TownArt = art;
})(typeof globalThis !== 'undefined' ? globalThis : this, {
    w: ${sheet.pic.w},
    h: ${sheet.pic.h},
    waves: ${WAVES},
    at: {
${line(sheet.where)}
    },
    size: {
${line(size)}
    },
    solids: {
${line(solids)}
    },
    moves: {
${line(moves)}
    }
});
`;
    return { png: Paint.toPng(sheet.pic), js: js };
}

module.exports = { things: things, ground: ground, files: files, ready: ready, OWN: OWN, WAVES: WAVES };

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
        fs.writeFileSync(path.join(dir, 'town.png'), made.png);
        fs.writeFileSync(path.join(dir, 'town.js'), made.js);
        console.log('town.png ' + Math.round(made.png.length / 1024) + ' KB, town.js ' + Math.round(made.js.length / 1024) + ' KB');
    }
}
