/* ============================================================
   Build world/whale-behind.js — what a laser beam or a moving hat
   hides on a Pixel Whale.

       node tools/world-behind.js

   The official pictures are flat: behind a beam, a flame, a halo or
   a hologram hat there is nothing. As soon as those move, the whale
   behind them has to be there. Other whales give it away, because a
   trait is the same drawing on every whale: one with the same hat
   and normal eyes shows what the beam hides.

   Only positions are written down, no colours and no pictures.
   "43,40": "26:43-60" means: the spots 43 to 60 of row 26 have the
   colour that this whale shows at spot 43,40. Where a hat or a mouth
   can cover such a spot there are three, and two of them are right.
   A whale is painted from back to front: skin, ring, mouth, hat, eye.

   Needs the pictures of all 10,000 whales, because every whale with
   one of these traits has to come out right:
   originals/whale-test/check-all/fetch.js gets them (about an hour).
   ============================================================ */

'use strict';

const fs = require('fs');
const path = require('path');
const Parts = require('./world-parts.js');

const N = 100, NONE = -1;
const LASERS = ['Laser', 'Green Lasers'];
const HATS = ['Flames', 'Halo', 'Hologram Hat'];           /* the hats that move */
const LAST = 34 * N;                                       /* everything here is above this row */

/* These skins are more than one colour in four shades, so each one gets its own list */
const PATTERNED = ['Lightning', 'Trippy', 'Mega Bot', 'Ice', 'Gold'];
/* eyes that are not wider than the normal ones, and rings that hide nothing here */
const SMALL_EYES = ['Unamused', 'Haughty', 'Skeptical', 'Sleepy', 'Bloodshot', 'Angry', 'Shy', 'Closed', 'Stoned', 'Battle Scar', 'Sad'];
const SMALL_RINGS = ['None', 'Gold Stud', 'Silver Stud'];

/* The normal eye, the most common one of the collection ("Unamused"): between two shots a
   laser whale looks like this. It lies on top of everything, and its shade is see-through. */
const NORMAL = 'Unamused';
const EYE = [
    { colour: [252, 252, 252], strength: 1, shape: '29:40-41,44;30:41-43' },
    { colour: [0, 0, 0], strength: 1, shape: '29:42-43' },
    { colour: [0, 0, 0], strength: 0.51, shape: '28:40-43' },
    { colour: [87, 87, 87], strength: 0.48, shape: '28:44' },
    { colour: [48, 48, 48], strength: 0.26, shape: '27:41-43;29:39,45;30:40,44;31:41-43' }
];

/* Two wide mouths reach with their upper corner into the glow of the green beams. The
   same colour shows again one row lower. */
const MOUTHS = { 'Grin': { '44,34': '33:43' }, 'Laughing': { '44,34': '33:44', '45,34': '33:45' } };

/* ---------- the collection ---------- */

const A = require('../originals/whale-test/check-all/whales.js');
const seen = new Map();
function traits(id) { return A.index[id].traits; }
function art(id) {
    if (!seen.has(id)) seen.set(id, Uint32Array.from(A.whale(id).art));
    return seen.get(id);
}
const IDS = A.ids();
/* a light blue whale on a light blue picture can't show what is background */
function telling(id) { return !(traits(id).Skin === 'Light Blue' && traits(id).Background === 'Light Blue'); }
/* the colour of a whale at a spot, NONE where the background shows */
function at(id, i) { const c = art(id)[i]; return c === art(id)[0] ? NONE : c; }

function channels(c) { return [c >> 16 & 255, c >> 8 & 255, c & 255]; }
function far(a, b) { return channels(a).reduce(function (sum, v, k) { return sum + Math.abs(v - channels(b)[k]); }, 0); }
/* [the most common value, how often] */
function usual(list) {
    const count = new Map();
    let best = [NONE, 0];
    list.forEach(function (c) { count.set(c, (count.get(c) || 0) + 1); if (count.get(c) > best[1]) best = [c, count.get(c)]; });
    return best;
}
function spotsOf(rows) {
    const list = [];
    rows.split(';').forEach(function (row) {
        row.split(':')[1].split(',').forEach(function (run) {
            const ends = run.split('-').map(Number);
            for (let x = ends[0]; x <= ends[ends.length - 1]; x++) list.push(parseInt(row, 10) * N + x);
        });
    });
    return list;
}
function rowsOf(spots) { return Parts.rows([...spots].map(function (i) { return [i % N, Math.floor(i / N)]; })); }
function xy(i) { return i % N + ',' + Math.floor(i / N); }

const EYE_AT = new Map();
EYE.forEach(function (tone) { spotsOf(tone.shape).forEach(function (i) { EYE_AT.set(i, tone); }); });
function nearEye(i) { const x = i % N, y = Math.floor(i / N); return x >= 37 && x <= 49 && y >= 23 && y <= 33; }

/* What a whale shows at a spot, below its eye: around the eye only whales with normal eyes can say it.
   Their eye is taken off again: a shade is see-through, and below the solid middle of the eye it is
   like to the left of it. The result is a colour that this whale has beside its eye. */
function belowEye(id, i) {
    const tone = EYE_AT.get(i);
    if (!tone) return at(id, i);
    if (tone.strength === 1) return belowEye(id, i - 1);
    const c = channels(art(id)[i]).map(function (v, k) { return (v - tone.strength * tone.colour[k]) / (1 - tone.strength); });
    let best = NONE, least = Infinity;
    for (let dy = -6; dy <= 6; dy++) for (let dx = -8; dx <= 8; dx++) {
        const j = i + dy * N + dx, off = EYE_AT.has(j) ? Infinity : channels(art(id)[j]).reduce(function (sum, v, k) { return sum + Math.abs(v - c[k]); }, 0);
        if (off < least) { least = off; best = art(id)[j]; }
    }
    return best;
}
function normal(ids) { return ids.filter(function (id) { return traits(id).Eyes === NORMAL; }); }

/* what most of these whales show at every spot */
function common(ids) {
    const calm = normal(ids), out = new Array(LAST);
    for (let i = 0; i < LAST; i++) out[i] = usual((nearEye(i) ? calm : ids).map(function (id) { return belowEye(id, i); }))[0];
    return out;
}

/* ---------- the layers of the collection, from back to front ---------- */

const MOST = 40;        /* so many whales say enough */
const some = function (test) { return IDS.filter(function (id) { return telling(id) && SMALL_EYES.includes(traits(id).Eyes) && test(traits(id)); }); };
const SIMPLE = [...new Set(IDS.map(function (id) { return traits(id).Skin; }))].filter(function (s) { return !PATTERNED.includes(s); });

const skins = {};
SIMPLE.forEach(function (skin) {
    skins[skin] = common(some(function (t) { return t.Skin === skin && t.Hat === 'None' && SMALL_RINGS.includes(t['Blowhole Ring']); }).slice(0, MOST));
});

/* The spots that a ring or a hat paints: the same colour on whales of different skins, and not their skin.
   A few whales of each skin are enough. */
function painted(ids, below) {
    const few = SIMPLE.flatMap(function (skin) { return ids.filter(function (id) { return traits(id).Skin === skin; }).slice(0, 6); });
    const calm = normal(few), out = new Map();
    for (let i = 0; i < LAST; i++) {
        const asked = nearEye(i) ? calm : few, best = usual(asked.map(function (id) { return belowEye(id, i); }));
        if (best[0] === NONE || best[1] < asked.length * 0.6) continue;
        const kinds = new Set(asked.filter(function (id) { return belowEye(id, i) === best[0]; }).map(function (id) { return traits(id).Skin; }));
        if (kinds.size < 3 || asked.every(function (id) { return belowEye(id, i) === below(id, i); })) continue;
        out.set(i, best[0]);
    }
    return out;
}
const rings = {}, hats = {};
function ring(name) {
    if (!rings[name]) rings[name] = name === 'None' ? new Map() : painted(some(function (t) { return t.Hat === 'None' && t['Blowhole Ring'] === name && SIMPLE.includes(t.Skin); }),
        function (id, i) { return skins[traits(id).Skin][i]; });
    return rings[name];
}
function hat(name) {
    if (!hats[name]) hats[name] = name === 'None' ? new Map() : painted(some(function (t) { return t.Hat === name && SMALL_RINGS.includes(t['Blowhole Ring']) && SIMPLE.includes(t.Skin); }),
        function (id, i) { return skins[traits(id).Skin][i]; });
    return hats[name];
}
PATTERNED.forEach(function (skin) {
    const ids = some(function (t) { return t.Skin === skin && t.Hat !== 'Fish Bowl'; }), out = common(ids);
    for (let i = 0; i < LAST; i++) {
        if (nearEye(i)) continue;
        const free = ids.filter(function (id) { return !hat(traits(id).Hat).has(i) && !ring(traits(id)['Blowhole Ring']).has(i); });
        if (free.length) out[i] = usual(free.map(function (id) { return at(id, i); }))[0];
    }
    skins[skin] = out;
});

/* The fish bowl is glass: how strong it is at each spot, from what other bowl whales show there */
const BOWL = 'Fish Bowl';
const bowl = some(function (t) { return t.Hat === BOWL && SMALL_RINGS.includes(t['Blowhole Ring']) && SIMPLE.includes(t.Skin); });
function throughBowl(id, i, below) {
    const seenThere = bowl.filter(function (w) { return !nearEye(i) || traits(w).Eyes === NORMAL; });
    const pairs = seenThere.map(function (w) { const s = skins[traits(w).Skin][i]; return [channels(s === NONE ? art(w)[0] : s), channels(nearEye(i) ? belowEye(w, i) : art(w)[i])]; });
    if (pairs.filter(function (p) { return String(p[0]) === String(p[1]); }).length > pairs.length / 2) return below;
    const glass = Parts.glassAt(pairs);
    if (!glass) return usual(seenThere.map(function (w) { return nearEye(i) ? belowEye(w, i) : art(w)[i]; }))[0];
    return channels(below).reduce(function (c, v, k) { return c * 256 + Math.round(glass.strength * glass.colour[k] + (1 - glass.strength) * v); }, 0);
}

/* the whale without its beam or, with `hatless`, without its hat too; NONE where the background shows */
function clean(id, i, hatless) {
    const t = traits(id), below = ring(t['Blowhole Ring']).has(i) ? ring(t['Blowhole Ring']).get(i) : skins[t.Skin][i];
    if (hatless) return below;
    if (t.Hat === BOWL) return throughBowl(id, i, below === NONE ? art(id)[0] : below);
    return hat(t.Hat).has(i) ? hat(t.Hat).get(i) : below;
}

/* ---------- where the beams and the three hats are ---------- */

/* a beam is where whales with this laser look different from the whale without it */
const RED_ENDS = 32;    /* the last row of the red beam; below it only a mouth can differ */
const beams = {};
LASERS.forEach(function (eyes) {
    const ids = IDS.filter(function (id) { return traits(id).Eyes === eyes && traits(id).Hat !== BOWL && telling(id); });
    beams[eyes] = [];
    for (let i = 0; i < LAST; i++) {
        const lit = ids.filter(function (id) { return at(id, i) !== clean(id, i); }).length;
        if (lit >= ids.length * 0.12 && !(eyes === 'Laser' && i >= (RED_ENDS + 1) * N)) beams[eyes].push(i);
    }
});

/* the three hats, without the pupil of the eye that all their whales have */
const shapes = {};
HATS.forEach(function (name) { shapes[name] = [...hat(name).keys()].filter(function (i) { return i < 26 * N; }); });

/* The room in which a hat moves, as [left, top, right, bottom]: whatever stands there has to be known */
const ROOM = { across: 6, up: 4 };
const rooms = {};
HATS.forEach(function (name) {
    const xs = shapes[name].map(function (i) { return i % N; }), ys = shapes[name].map(function (i) { return Math.floor(i / N); });
    rooms[name] = [Math.min(...xs) - ROOM.across, Math.max(0, Math.min(...ys) - ROOM.up), Math.max(...xs) + ROOM.across, Math.max(...ys)];
});
function inRoom(name) {
    const r = rooms[name], list = [];
    for (let y = r[1]; y <= r[3]; y++) for (let x = r[0]; x <= r[2]; x++) list.push(y * N + x);
    return list;
}

/* ---------- who needs what ---------- */

const laserWhales = IDS.filter(function (id) { return LASERS.includes(traits(id).Eyes); });
const hatWhales = IDS.filter(function (id) { return HATS.includes(traits(id).Hat); });
/* The spots that a sample can't come from, because something moves there. The colours of a hat
   are taken while only the beam is in the way. */
function moving(id, layer) {
    const t = traits(id);
    return new Set((beams[t.Eyes] || []).concat(layer !== 'hat' && shapes[t.Hat] || []));
}

const SAME = 3;         /* colours this near (all channels together) look the same */
const VOTERS = 60;
let wrong = 0;
/* For every colour of a layer: a spot that has this colour on all whales that need it. If there is none,
   three spots, and the colour that two of them have. needs: [{ id, i, colour }] */
function samples(layer, name, needs) {
    const spots = new Map(), skinOf = function (id) { return name === 'usual' ? traits(id).Skin : ''; };
    needs.forEach(function (n) { if (!spots.has(n.i)) spots.set(n.i, new Map()); spots.get(n.i).set(n.id, n.colour); });
    /* spots with the same colour go together; on skins of a single colour, the same one of its four shades */
    const groups = [];
    [...spots].sort(function (a, b) { return b[1].size - a[1].size; }).forEach(function (one) {
        const mine = new Map();
        one[1].forEach(function (c, id) { mine.set(skinOf(id), c); });
        let group = groups.find(function (g) {
            const both = [...mine].filter(function (m) { return g.colours.has(m[0]); });
            return both.length && both.every(function (m) { return g.colours.get(m[0]) === m[1]; });
        });
        if (!group) groups.push(group = { colours: new Map(), spots: [], who: new Map() });
        mine.forEach(function (c, k) { group.colours.set(k, c); });
        group.spots.push(one[0]);
        one[1].forEach(function (c, id) { group.who.set(id, c); });
    });
    const out = {};
    groups.forEach(function (g) {
        const who = [...g.who].map(function (w) { return { id: w[0], art: art(w[0]), colour: w[1], moving: moving(w[0], layer) }; });
        const middle = [0, 1].map(function (k) { return g.spots.reduce(function (s, i) { return s + (k ? Math.floor(i / N) : i % N); }, 0) / g.spots.length; });
        const all = [];
        for (let i = 0; i < N * N; i++) {
            let off = 0;
            const right = who.map(function (w) { const d = w.moving.has(i) ? 765 : far(w.art[i], w.colour); off += d; return d <= SAME; });
            all.push({ i: i, right: right, count: right.filter(Boolean).length, off: off, near: Math.hypot(i % N - middle[0], Math.floor(i / N) - middle[1]) });
        }
        all.sort(function (a, b) { return b.count - a.count || a.off - b.off || a.near - b.near; });
        let chosen = [all[0]], count = all[0].count;
        if (count < who.length && count) {
            /* voters that are not beside each other, so nothing covers two of them at once */
            const voters = [];
            all.some(function (one) { if (voters.every(function (v) { return Math.hypot(one.i % N - v.i % N, Math.floor(one.i / N) - Math.floor(v.i / N)) >= 4; })) voters.push(one); return voters.length === VOTERS; });
            for (let a = 0; a < voters.length; a++) for (let b = a + 1; b < voters.length; b++) for (let c = b + 1; c < voters.length; c++) {
                const three = [voters[a], voters[b], voters[c]], right = who.filter(function (w, k) { return three[0].right[k] + three[1].right[k] + three[2].right[k] >= 2; }).length;
                if (right > count) { count = right; chosen = three; }
            }
        }
        const like = chosen.map(function (one) { return xy(one.i); }).join(' ');
        if (count < who.length) {
            const bad = who.filter(function (w, k) { return chosen.filter(function (one) { return one.right[k]; }).length * 2 <= chosen.length; });
            wrong += bad.length;
            console.log('  ' + layer + ' ' + name + ': no spots show this colour on all ' + who.length + ' whales (' + g.spots.length + ' spots, like ' + xy(g.spots[0]) + '); ' + like + ' not on '
                + bad.slice(0, 6).map(function (w) { return '#' + w.id + ' (' + w.colour.toString(16) + ', gets ' + w.art[chosen[0].i].toString(16) + ')'; }).join(', '));
        }
        out[like] = (out[like] || []).concat(g.spots);
    });
    Object.keys(out).forEach(function (like) { out[like] = rowsOf(out[like]); });
    return out;
}

function build() {
    const needs = { skin: {}, ring: {}, hat: {} };
    const need = function (layer, name, id, i, colour) { (needs[layer][name] = needs[layer][name] || []).push({ id: id, i: i, colour: colour }); };
    const look = function (id, i, withHat) {
        const t = traits(id), c = withHat && (hat(t.Hat).has(i) || t.Hat === BOWL) ? 'hat' : ring(t['Blowhole Ring']).has(i) ? 'ring' : 'skin';
        if (c === 'hat') need('hat', t.Hat, id, i, clean(id, i) === NONE ? art(id)[0] : clean(id, i));
        else if (c === 'ring') need('ring', t['Blowhole Ring'], id, i, clean(id, i, true));
        else if (skins[t.Skin][i] !== NONE) need('skin', PATTERNED.includes(t.Skin) ? t.Skin : 'usual', id, i, skins[t.Skin][i]);
    };
    laserWhales.forEach(function (id) { beams[traits(id).Eyes].forEach(function (i) { look(id, i, true); }); });
    hatWhales.forEach(function (id) { inRoom(traits(id).Hat).forEach(function (i) { look(id, i, false); }); });

    const out = { eye: EYE, beams: {}, hats: {}, rooms: rooms };
    LASERS.forEach(function (name) { out.beams[name] = rowsOf(beams[name]); });
    HATS.forEach(function (name) { out.hats[name] = rowsOf(shapes[name]); });
    out.behind = { mouth: MOUTHS };
    ['skin', 'ring', 'hat'].forEach(function (layer) {
        out.behind[layer] = {};
        Object.keys(needs[layer]).sort().forEach(function (name) { out.behind[layer][name] = samples(layer, name, needs[layer][name]); });
    });
    return out;
}

module.exports = { clean: clean, traits: traits, art: art, NONE: NONE, EYE_AT: EYE_AT, laserWhales: laserWhales, hatWhales: hatWhales, beams: beams, shapes: shapes };

if (require.main === module) {
    if (IDS.length < 10000) { console.error('only ' + IDS.length + ' of the 10,000 pictures are here; see the top of this file'); process.exit(1); }
    const data = build(), out = path.join(__dirname, '..', 'world', 'whale-behind.js');
    fs.writeFileSync(out, [
        '/* Auto-generated by tools/world-behind.js - do not edit.',
        '   What a laser beam or a moving hat hides on a Pixel Whale. Only positions on the',
        '   100 x 100 picture, no pictures: "26:43-60" means row 26, columns 43 to 60.',
        '     eye     the normal eye that a laser whale has between two shots',
        '     beams   where the laser beams are, with the eye they come from',
        '     hats    where the three hats are that move',
        '     rooms   how much room each of them has for that: left, top, right, bottom',
        '     behind  what they hide, from back to front: the skin (one list for all skins of',
        '             a single colour), the ring, the mouth, the hat. "43,40": rows means that these spots',
        '             have the colour that the whale shows at column 43, row 40 (or, of three',
        '             places, the colour that two of them have). */',
        '(function (root, factory) {',
        '    const api = factory();',
        "    if (typeof module === 'object' && module.exports) module.exports = api;",
        '    else root.WhaleBehind = api;',
        "})(typeof globalThis !== 'undefined' ? globalThis : this, function () {",
        '    return ' + JSON.stringify(data, null, 4).replace(/\[[\d,\s]+\]/g, function (list) { return list.replace(/\s+/g, ' ').replace('[ ', '[').replace(' ]', ']'); }).replace(/\n/g, '\n    ') + ';',
        '});',
        ''
    ].join('\n'));
    console.log('for ' + laserWhales.length + ' laser whales and ' + hatWhales.length + ' whales with a hat that moves: ' + path.relative(process.cwd(), out) + ' '
        + (fs.statSync(out).size / 1024).toFixed(1) + ' KB, ' + (wrong ? wrong + ' colours only nearly right' : 'every colour is right'));
}
