/* ============================================================
   Build world/whale-parts.js — where the body parts of a Pixel
   Whale are.

       node tools/world-parts.js path/to/pixel-whale-bot/whale_parts.json
       node tools/world-parts.js path/to/whale_parts.json clothes     only these parts, the rest stays as it is

   Every Pixel Whale stands in the same pose, so one set of shapes
   fits all 10,000. The arms, the torso and the hand items were
   measured for the Whale Fetcher bot; only their positions are
   taken from its file, no colours and no pictures. The bot's file
   is only read.

   Measured here, on the pictures saved by tools/world-pictures.js:
     body    the bare whale's outline: every spot that is never background
     glass   see-through colours. The pictures are flat, so glass there is
             mixed with the background; two whales on different backgrounds
             give away the glass's own colour and how strong it is
     beams   the laser beams
     clothes what hangs over the legs or the arms: dresses, robes, coats, an
             apron and a short cape. The walk moves the legs under them
   ============================================================ */

'use strict';

const fs = require('fs');
const path = require('path');
const P = require('./world-pictures.js');

/* [[x, y], ...] -> "66:25-35,40;67:25-35" (row, then runs of columns) */
function rows(points) {
    const by = new Map();
    points.forEach(function (p) { if (!by.has(p[1])) by.set(p[1], []); by.get(p[1]).push(p[0]); });
    return [...by.keys()].sort(function (a, b) { return a - b; }).map(function (y) {
        const xs = [...new Set(by.get(y))].sort(function (a, b) { return a - b; }), runs = [];
        xs.forEach(function (x) {
            const last = runs[runs.length - 1];
            if (last && last[1] === x - 1) last[1] = x; else runs.push([x, x]);
        });
        return y + ':' + runs.map(function (r) { return r[0] === r[1] ? r[0] : r[0] + '-' + r[1]; }).join(',');
    }).join(';');
}

function points(yes) {
    const out = [];
    yes.forEach(function (v, i) { if (v) out.push([i % 100, Math.floor(i / 100)]); });
    return out;
}

/* a light blue whale on a light blue picture can't show what is background */
function telling(whales) {
    return whales.filter(function (w) { return !(w.traits.Skin === 'Light Blue' && w.traits.Background === 'Light Blue'); });
}

function body(whales) {
    const kept = new Uint8Array(10000).fill(1);
    whales.forEach(function (w) { w.art.forEach(function (c, i) { if (c === w.art[0]) kept[i] = 0; }); });
    return kept;
}

const GLASS = [['Hat', 'Fish Bowl'], ['Eyes', 'Ski Mask'], ['Eyes', 'Laser'], ['Eyes', 'Green Lasers']];
const BEAMS = ['Laser', 'Green Lasers'];
const CLOSE = 2.5;      /* colours this near count as the same */

function channels(c) { return [c >> 16, c >> 8 & 255, c & 255]; }

/* one spot on several whales: [[background, colour], ...] -> its glass, or null when it is solid;
   share: how many of the whales must agree */
function glassAt(pairs, share) {
    let best = null;
    const fits = function (strength, colour) {
        return pairs.filter(function (p) {
            return p[0].every(function (b, k) { return Math.abs(p[1][k] - strength * colour[k] - (1 - strength) * b) <= CLOSE; });
        });
    };
    pairs.forEach(function (p, i) {
        pairs.slice(i + 1).forEach(function (q) {
            const k = [0, 1, 2].sort(function (a, b) { return Math.abs(p[0][b] - q[0][b]) - Math.abs(p[0][a] - q[0][a]); })[0];
            if (Math.abs(p[0][k] - q[0][k]) < 40) return;
            const strength = 1 - (p[1][k] - q[1][k]) / (p[0][k] - q[0][k]);
            if (strength < 0.04 || strength > 0.98) return;
            const colour = p[1].map(function (c, j) { return (c - (1 - strength) * p[0][j]) / strength; });
            const found = fits(strength, colour);
            if (!best || found.length > best.length) best = found;
        });
    });
    /* on three backgrounds or more */
    if (!best || best.length < pairs.length * (share || 0.6) || new Set(best.map(function (p) { return String(p[0]); })).size < 3) return null;
    /* the best fit through all that agree */
    const mean = function (part, k) { return best.reduce(function (s, p) { return s + p[part][k]; }, 0) / best.length; };
    let up = 0, down = 0;
    best.forEach(function (p) {
        for (let k = 0; k < 3; k++) { up += (p[0][k] - mean(0, k)) * (p[1][k] - mean(1, k)); down += Math.pow(p[0][k] - mean(0, k), 2); }
    });
    const strength = Math.round((1 - up / down) * 50) / 50;
    if (strength <= 0 || strength >= 1) return null;
    return { strength: strength, colour: [0, 1, 2].map(function (k) {
        return Math.max(0, Math.min(255, Math.round((mean(1, k) - (1 - strength) * mean(0, k)) / strength)));
    }) };
}

const PAST_HATS = 0.3;  /* beside the head many hats are in front of a beam */

/* { 'Fish Bowl': [{ colour, strength, shape }, ...] }: spots with (nearly) the same glass go together */
function glass(whales, inBody) {
    const out = {};
    GLASS.forEach(function (g) {
        const some = whales.filter(function (w) { return w.traits[g[0]] === g[1]; }), kinds = [];
        for (let i = 0; i < 10000; i++) {
            if (inBody[i]) continue;
            const at = glassAt(some.map(function (w) { return [channels(w.art[0]), channels(w.art[i])]; }), BEAMS.includes(g[1]) ? PAST_HATS : 0);
            if (!at) continue;
            let kind = kinds.find(function (k) {
                return k.strength === at.strength && k.colour.every(function (c, j) { return Math.abs(c - at.colour[j]) * at.strength <= 1.5; });
            });
            if (!kind) kinds.push(kind = { strength: at.strength, colour: at.colour, spots: [] });
            kind.spots.push([i % 100, Math.floor(i / 100)]);
        }
        out[g[1]] = kinds.sort(function (a, b) { return b.spots.length - a.spots.length; }).map(function (k) {
            return { colour: k.colour, strength: k.strength, shape: rows(k.spots) };
        });
        console.log(g[1] + ': ' + some.length + ' whales, ' + kinds.reduce(function (n, k) { return n + k.spots.length; }, 0) + ' see-through spots, ' + kinds.length + ' kinds');
    });
    return out;
}

/* what is never background on the whales with this trait, outside the body */
function beams(whales, inBody) {
    const out = {};
    BEAMS.forEach(function (name) {
        const kept = body(whales.filter(function (w) { return w.traits.Eyes === name; }));
        out[name] = rows(points(kept.map(function (v, i) { return v && !inBody[i] ? 1 : 0; })));
    });
    return out;
}

/* An outfit is the same drawing on every whale that wears it. These are the colours of
   the cloth that hangs over the legs; trousers, boots and cuffs below it are not in it. */
const HIP = 74;         /* the first row of the legs */
const OVER_LEGS = {
    'Actress': [0xbf0000, 0xff2245, 0xff8f8f, 0xe70025],
    'Barista': [0x4ab907, 0x0a5d45, 0x053f3e, 0x3c9d16],
    'Caveman': [0x49252f, 0x793d4e, 0xb15c51, 0xa05248, 0x62323f],
    'Crusader': [0x62507e, 0xc3cbdb, 0xa096d1],
    'Doctor': [0x3b4963, 0xfcfcfc, 0xc3cbdb, 0x8f9ebc, 0x453c3c],
    'Philosopher': [0x585651, 0xefefef],
    'Play Boy': [0x990000, 0xff2245, 0xe70025, 0xbf0000, 0xa50000],
    'Sun Dress': [0x915816, 0xebb70a, 0xff8f8f, 0xff2245],
    'Tech CEO': [0xa9720c, 0xeea011, 0xebb70a, 0xd38e0f]
};
/* King of the Sea has a short cape over the arms: red cloth, and a white and dark trim
   beside it. Below row 68 the same red is the edge of the long cape. */
const CAPE = { cloth: [0xcb1f37, 0xff2245, 0xd50964], trim: [0xfcfcfc, 0x424556], top: 40, end: 68 };

function clothes(whales, items) {
    const wearing = function (outfit) { return whales.filter(function (w) { return w.traits.Outfit === outfit; }); };
    /* the colour that most of them have at a spot, where nothing they hold is in front of it */
    const usual = function (some, i) {
        const count = new Map();
        some.forEach(function (w) {
            const item = items[w.traits.Fin];
            if (!item || !item[i]) count.set(w.art[i], (count.get(w.art[i]) || 0) + 1);
        });
        return count.size ? [...count].sort(function (a, b) { return b[1] - a[1]; })[0][0] : -1;
    };
    const out = {};
    Object.keys(OVER_LEGS).forEach(function (outfit) {
        const some = wearing(outfit), spots = [];
        for (let i = HIP * 100; i < 10000; i++) if (OVER_LEGS[outfit].includes(usual(some, i))) spots.push([i % 100, Math.floor(i / 100)]);
        out[outfit] = rows(spots);
        console.log(outfit + ': ' + some.length + ' whales, ' + spots.length + ' spots of cloth over the legs');
    });
    const kings = wearing('King of the Sea'), cloth = [];
    for (let i = CAPE.top * 100; i < (CAPE.end + 1) * 100; i++) if (CAPE.cloth.includes(usual(kings, i))) cloth.push([i % 100, Math.floor(i / 100)]);
    const trim = [];
    for (let i = CAPE.top * 100; i < (CAPE.end + 3) * 100; i++) {
        const x = i % 100, y = Math.floor(i / 100);
        if (CAPE.trim.includes(usual(kings, i)) && cloth.some(function (p) { return Math.abs(p[0] - x) <= 2 && Math.abs(p[1] - y) <= 2; })) trim.push([x, y]);
    }
    out['King of the Sea'] = rows(cloth.concat(trim));
    console.log('King of the Sea: ' + kings.length + ' whales, ' + (cloth.length + trim.length) + ' spots of the short cape');
    return out;
}

function build(bot, whales) {
    const inBody = body(whales);
    const both = function (o) { return { near: rows(o.near), far: rows(o.far) }; };
    const items = {}, hides = {};
    Object.keys(bot.items).forEach(function (name) {
        items[name] = { kind: bot.items[name].kind, shape: rows(bot.items[name].pixels) };
        hides[name] = new Uint8Array(10000);
        bot.items[name].pixels.forEach(function (p) { hides[name][p[1] * 100 + p[0]] = 1; });
    });
    return {
        body: rows(points(inBody)),
        arm: both(bot.arm_zones), bareArm: both(bot.bare_arms), torso: rows(bot.torso), items: items,
        clothes: clothes(whales, hides),
        glass: glass(whales, inBody), beams: beams(whales, inBody)
    };
}

module.exports = { rows: rows, glassAt: glassAt };

if (require.main === module) {
    const whales = telling(P.all().map(P.whale));
    const out = path.join(__dirname, '..', 'world', 'whale-parts.js'), only = process.argv.slice(3);
    const parts = build(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), whales);
    if (only.length) {
        const before = require(out);
        Object.keys(parts).forEach(function (name) { if (!only.includes(name)) parts[name] = before[name]; });
    }
    fs.writeFileSync(out, [
        '/* Auto-generated by tools/world-parts.js - do not edit.',
        '   Where the parts of a Pixel Whale are, on its 100 x 100 picture.',
        '   "66:25-35,40" means: on row 66, columns 25 to 35, and column 40. */',
        '(function (root, factory) {',
        '    const api = factory();',
        "    if (typeof module === 'object' && module.exports) module.exports = api;",
        '    else root.WhaleParts = api;',
        "})(typeof globalThis !== 'undefined' ? globalThis : this, function () {",
        '    return ' + JSON.stringify(parts, null, 4).replace(/\n/g, '\n    ') + ';',
        '});',
        ''
    ].join('\n'));
    console.log('measured on ' + whales.length + ' whales: ' + path.relative(process.cwd(), out) + ' ' + (fs.statSync(out).size / 1024).toFixed(1) + ' KB');
}
