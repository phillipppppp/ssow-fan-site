/* ============================================================
   Does every one of the 10,000 whales show all of its traits in 3D?

       node tools/check-whales.js            both models; fails if anything is wrong
       node tools/check-whales.js --list     every problem with the whales it affects

   It runs the game's own code (traits, wardrobe, model files), then
   looks at each whale from all around, the way a camera would, and
   checks three things:

     1. No 3D model:   the trait has no pieces in the model file.
     2. Not shown:     there are pieces, but none of them can be seen
                       (inside the head, or under another item).
     3. Looks wrong:   partly covered, poking through something else,
                       on the wrong part of the body, or not the colours
                       it has in the NFT art (tools/whale-art.json).
   ============================================================ */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const GAME = path.join(__dirname, '..', 'royale');
const LIST = process.argv.includes('--list'), SHOW = process.argv.includes('--colours');

/* ---------- the game, without a screen ---------- */

globalThis.self = globalThis;
globalThis.ProgressEvent = globalThis.ProgressEvent || class { constructor(type, o) { Object.assign(this, o, { type: type }); } };
['lib/three.js', 'traits.js', 'outfits.js', 'wardrobe.js', 'whale3d.js'].forEach(function (f) { vm.runInThisContext(fs.readFileSync(path.join(GAME, f), 'utf8'), { filename: f }); });
const R = globalThis.Royale, T3 = globalThis.THREE;
const ART = JSON.parse(fs.readFileSync(path.join(__dirname, 'whale-art.json'), 'utf8'));
const glass = function (w, m) { const p = (w.paint && w.paint[m]) || R.wardrobe.paint[m]; return !!(p && p.glass); };

/* ---------- one piece, seen from one side: how far away it is at every dot ---------- */

const DOT = 0.0075;                                     /* metres */
const VIEWS = [];                                       /* the head from all around, then the whole whale */
[0, 42, 90, 138, 180, 222, 270, 318].forEach(function (turn) { VIEWS.push({ turn: turn, tip: 8, at: [0, 1.62, 0.18], w: 176, h: 176, dot: DOT, part: 'head' }); });
[0, 180].forEach(function (turn) { VIEWS.push({ turn: turn, tip: 55, at: [0, 1.62, 0.18], w: 176, h: 176, dot: DOT, part: 'head' }); });
[0, 60, 120, 180, 240, 300].forEach(function (turn) { VIEWS.push({ turn: turn, tip: 10, at: [0, 0.98, 0], w: 170, h: 230, dot: 0.0105, part: 'body' }); });
VIEWS.forEach(function (v) {
    const a = v.turn * Math.PI / 180, b = v.tip * Math.PI / 180;
    v.out = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)];       /* towards the camera */
    v.right = [Math.cos(a), 0, -Math.sin(a)];
    v.up = [-Math.sin(a) * Math.sin(b), Math.cos(b), -Math.cos(a) * Math.sin(b)];
});

function draw(parts, v) {
    const n = v.w * v.h, far = new Float32Array(n).fill(-1e9), what = new Uint8Array(n);
    let x0 = v.w, x1 = -1, y0 = v.h, y1 = -1;
    parts.forEach(function (p, k) {
        const at = p.at, s = new Float32Array(at.length);
        for (let i = 0; i < at.length; i += 3) {
            const x = at[i] - v.at[0], y = at[i + 1] - v.at[1], z = at[i + 2] - v.at[2];
            s[i] = v.w / 2 + (x * v.right[0] + y * v.right[1] + z * v.right[2]) / v.dot;
            s[i + 1] = v.h / 2 - (x * v.up[0] + y * v.up[1] + z * v.up[2]) / v.dot;
            s[i + 2] = x * v.out[0] + y * v.out[1] + z * v.out[2];
        }
        for (let i = 0; i < p.faces.length; i += 3) {
            const a = p.faces[i] * 3, b = p.faces[i + 1] * 3, c = p.faces[i + 2] * 3;
            const ax = s[a], ay = s[a + 1], bx = s[b], by = s[b + 1], cx = s[c], cy = s[c + 1];
            const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
            if (area >= 0) continue;                                                    /* facing away */
            const l = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), r = Math.min(v.w - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
            const t = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), d = Math.min(v.h - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
            for (let y = t; y <= d; y++) for (let x = l; x <= r; x++) {
                const px = x + 0.5, py = y + 0.5;
                const u = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area, w = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area;
                if (u < 0 || w < 0 || u + w > 1) continue;
                const z = u * s[a + 2] + w * s[b + 2] + (1 - u - w) * s[c + 2], q = y * v.w + x;
                if (z <= far[q]) continue;
                far[q] = z; what[q] = k + 1;
                if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
            }
        }
    });
    const w = Math.max(0, x1 - x0 + 1), h = Math.max(0, y1 - y0 + 1), out = { x: x0, y: y0, w: w, h: h, far: new Float32Array(w * h), what: new Uint8Array(w * h) };
    for (let y = 0; y < h; y++) {
        const row = (y + y0) * v.w + x0;
        out.far.set(far.subarray(row, row + w), y * w);
        out.what.set(what.subarray(row, row + w), y * w);
    }
    return out;
}

/* ---------- the colours an outfit is drawn with ---------- */

const prints = {};
function printed(outfit) {
    if (prints[outfit]) return prints[outfit];
    const o = R.outfits.all[outfit], out = {};
    let fill = '', stroke = '';
    const pen = new Proxy({}, {
        get: function (_, k) { return k === 'fill' || k === 'fillRect' || k === 'fillText' ? function () { out[fill] = 0; } : k === 'stroke' ? function () { out[stroke] = 0; } : function () {}; },
        set: function (_, k, v) { if (k === 'fillStyle') fill = v; if (k === 'strokeStyle') stroke = v; return true; }
    });
    globalThis.document = { createElement: function () { return { getContext: function () { return pen; } }; } };
    R.outfits.picture(outfit, 16);
    delete globalThis.document;
    out[o.top] = 1;
    return prints[outfit] = out;
}

/* ---------- one model file ---------- */

async function check(name) {
    const file = await R.whale3d.load('data:application/octet-stream;base64,' + fs.readFileSync(path.join(GAME, 'models', name + '.glb')).toString('base64'));
    const has = function (n) { return !!file.pieces[n]; };

    /* where every point is when the whale stands still, in each way of standing */
    function stand(clip) {
        const rig = T3.cloneRig(file.rig), bones = {};
        rig.traverse(function (o) { if (o.isBone) bones[o.name] = o; });
        const mixer = new T3.AnimationMixer(rig);
        mixer.clipAction(file.clips[clip]).play();
        mixer.setTime(0.6);
        rig.updateMatrixWorld(true);
        return file.bones.map(function (n, i) { return new T3.Matrix4().multiplyMatrices(bones[n].matrixWorld, file.inverses[i]).elements; });
    }
    const stance = {};
    function pose(m, clip, back) {
        const at = stance[clip] = stance[clip] || stand(clip), a = m.geometry.attributes, out = new Float32Array(a.position.count * 3);
        for (let i = 0; i < a.position.count; i++) {
            const at0 = [a.position.getX(i), a.position.getY(i), a.position.getZ(i)];
            if (back) R.whale3d.tip(at0, 0, back);
            const x = at0[0], y = at0[1], z = at0[2];
            for (let k = 0; k < 4; k++) {
                const w = a.skinWeight.getComponent(i, k), e = at[a.skinIndex.getComponent(i, k)];
                if (w) for (let d = 0; d < 3; d++) out[i * 3 + d] += w * (e[d] * x + e[4 + d] * y + e[8 + d] * z + e[12 + d]);
            }
        }
        return out;
    }

    const layers = new Map();
    const paintOf = function (m) { return m.paint; };
    /* kind: 'solid' things hide what's behind them, 'glass' things don't */
    function layer(w, clip, worn, kind) {
        const piece = w.piece, key = piece + '|' + kind + clip + (w.back || '') + (piece === 'body' || piece === 'bolts' ? worn : '');
        if (!layers.has(key)) {
            const parts = file.pieces[piece].filter(function (m) { return kind === 'all' || glass(w, paintOf(m)) === (kind === 'glass'); }).map(function (m) {
                let faces = m.geometry.index.array;
                if (worn && (piece === 'body' || piece === 'bolts')) {              /* the game leaves out skin that's under clothes */
                    const uv = m.geometry.attributes.uv, hid = function (i) { return Math.round(uv.getX(i)) & worn; };
                    faces = Array.from(faces).filter(function (p, i, all) { const f = i - i % 3; return !(hid(all[f]) && hid(all[f + 1]) && hid(all[f + 2])); });
                }
                return { at: pose(m, clip, w.back), faces: faces };
            });
            layers.set(key, parts.length ? VIEWS.map(function (v) { return draw(parts, v); }) : null);
        }
        return layers.get(key);
    }

    /* dress a whale and count the dots of each trait that can be seen, from the side that shows it best */
    const far = VIEWS.map(function (v) { return new Float32Array(v.w * v.h); }), who = VIEWS.map(function (v) { return new Uint8Array(v.w * v.h); });
    function look(wear, clip, kind) {
        const worn = R.whale3d.covered(wear), groups = [''], best = {};
        wear.forEach(function (w) { if (groups.indexOf(w.from) < 0) groups.push(w.from); });
        VIEWS.forEach(function (v, k) {
            const f = far[k].fill(-1e9), o = who[k].fill(0), n = new Int32Array(groups.length);
            wear.forEach(function (w) {
                const all = layer(w, clip, worn, kind || 'solid'), l = all && all[k], me = groups.indexOf(w.from);
                if (l) for (let y = 0, i = 0; y < l.h; y++) for (let x = 0, q = (y + l.y) * v.w + l.x; x < l.w; x++, i++, q++) if (l.far[i] > f[q]) { f[q] = l.far[i]; o[q] = me; }
            });
            for (let q = 0; q < o.length; q++) n[o[q]]++;
            if (!kind) wear.forEach(function (w) {
                const all = layer(w, clip, worn, 'glass'), l = all && all[k], me = groups.indexOf(w.from);
                if (l) for (let y = 0, i = 0; y < l.h; y++) for (let x = 0, q = (y + l.y) * v.w + l.x; x < l.w; x++, i++, q++) if (l.far[i] > f[q] && o[q] !== me) n[me]++;
            });
            for (let g = 1; g < groups.length; g++) best[groups[g]] = Math.max(best[groups[g]] || 0, n[g]);
        });
        return best;
    }

    /* small spots of one thing showing through another: where they meet there is hardly any step */
    function poking(wear, clip, t) {
        const groups = [''];
        wear.forEach(function (w) { if (groups.indexOf(w.from) < 0) groups.push(w.from); });
        look(wear, clip, 'all');
        const found = {};
        VIEWS.forEach(function (v, k) {
            const f = far[k], o = who[k], done = new Uint8Array(o.length);
            for (let q0 = 0; q0 < o.length; q0++) {
                if (!o[q0] || done[q0]) continue;
                const spot = [q0], me = o[q0], around = new Set();
                let step = 0, edges = 0, cut = false;
                done[q0] = 1;
                for (let i = 0; i < spot.length; i++) {
                    const q = spot[i];
                    [q - 1, q + 1, q - v.w, q + v.w].forEach(function (n) {
                        if (n < 0 || n >= o.length) { cut = true; return; }        /* goes on outside the picture */
                        if (o[n] === me) { if (!done[n]) { done[n] = 1; spot.push(n); } } else { around.add(o[n]); step += Math.abs(f[n] - f[q]); edges++; }
                    });
                }
                if (!cut && around.size === 1 && !around.has(0) && spot.length < 30 && spot.length > 4 && step / edges < 0.02) {
                    const what = groups[me] + ' through ' + groups[around.values().next().value];
                    found[what] = (found[what] || 0) + spot.length;
                    if (SHOW) {
                        const q = spot[spot.length >> 1], x = (q % v.w - v.w / 2) * v.dot, y = (v.h / 2 - Math.floor(q / v.w)) * v.dot;
                        console.log('spot', what, '|', groups.slice(1).map(function (g) { return t[g]; }).join(' + '), '|', spot.length, '@', [0, 1, 2].map(function (d) { return (v.at[d] + v.right[d] * x + v.up[d] * y + v.out[d] * f[q]).toFixed(2); }).join(' '), 'from', v.turn);
                    }
                }
            }
        });
        return found;
    }

    /* the colours a trait shows, and how much of it has each */
    function colours(type, value) {
        const out = {}, t = { Skin: 'Light Blue' };
        if (type === 'Skin') { out[R.wardrobe.skins[value].c] = 1; return out; }
        if (type === 'Outfit') return printed(value);
        t[type] = value;
        const wear = R.wardrobe.dress(t).filter(function (w) { return w.from === type && has(w.piece) && !/^(eyes|lid_.*|pupil.*|crystal_.*|mouth_line|stubble)$/.test(w.piece); });
        let sum = 0;
        wear.forEach(function (w) {
            ['solid', 'glass'].forEach(function (kind) {
                const l = layer(w, R.wardrobe.stand(t), 0, kind), parts = file.pieces[w.piece].filter(function (m) { return glass(w, paintOf(m)) === (kind === 'glass'); });
                if (l) [0, 1, 7, 8].forEach(function (k) { l[k].what.forEach(function (i) {
                    if (!i) return;
                    const p = (w.paint && w.paint[paintOf(parts[i - 1])]) || R.wardrobe.paint[paintOf(parts[i - 1])] || {};
                    const list = p.c ? [p.c] : p.mix || (p.fade || []).map(function (f) { return f[1]; });
                    list.forEach(function (c) { out[c] = (out[c] || 0) + 1 / list.length; sum += 1 / list.length; });
                }); });
            });
        });
        Object.keys(out).forEach(function (c) { out[c] /= sum; });
        return out;
    }

    /* ---------- the 10,000 ---------- */

    const problems = new Map();
    function report(kind, what, id) { const k = kind + '|' + what; if (!problems.has(k)) problems.set(k, []); problems.get(k).push(id); }
    const stands = R.wardrobe.stand;

    /* how much of a trait shows when the whale wears nothing else */
    const alone = new Map();
    function full(t, type, clip) {
        const key = type + '/' + t[type] + (type === 'Skin' ? t.Outfit : '');
        if (!alone.has(key)) {
            const only = { Skin: type === 'Skin' ? t.Skin : 'Light Blue' };
            only[type] = t[type];
            if (type === 'Skin' && t.Outfit) only.Outfit = t.Outfit;
            alone.set(key, look(R.wardrobe.dress(only).filter(function (w) { return has(w.piece) && (w.from === type || w.piece === 'body'); }), clip)[type] || 0);
        }
        return alone.get(key);
    }

    for (let id = 0; id < 10000; id++) {
        const t = R.traits.of(id), gone = R.wardrobe.missing(t, has), clip = stands(t);
        gone.forEach(function (v) { report('1 No 3D model', Object.keys(t).find(function (k) { return t[k] === v; }) + ': ' + v, id); });
        const seen = look(R.wardrobe.dress(t).filter(function (w) { return has(w.piece); }), clip);
        Object.keys(t).forEach(function (type) {
            if (gone.indexOf(t[type]) >= 0) return;
            const part = (seen[type] || 0) / Math.max(1, full(t, type, clip));
            if (part < 0.06) report('2 Not shown', type + ': ' + t[type], id);
            else if (type !== 'Skin' && part < (type === 'Eyes' || type === 'Mouth' ? 0.5 : 0.4)) report('3 Mostly hidden', type + ': ' + t[type], id);
        });
    }

    /* every item moves with the part of the body it's worn on. Treasure is held in front of the chest */
    const ON = { Hat: /Head/, Eyes: /Head/, Mouth: /Head/, 'Blowhole Ring': /Head/, Fin: /Hand|Spine2/ };
    const worn = new Map();
    for (let id = 0; id < 10000; id++) R.wardrobe.dress(R.traits.of(id)).forEach(function (w) { if (ON[w.from] && has(w.piece)) { if (!worn.has(w.piece)) worn.set(w.piece, { on: w.from, ids: [] }); worn.get(w.piece).ids.push(id); } });
    worn.forEach(function (u, piece) {
        const sum = {};
        file.pieces[piece].forEach(function (m) {
            const a = m.geometry.attributes;
            for (let i = 0; i < a.position.count; i++) for (let k = 0; k < 4; k++) { const b = file.bones[a.skinIndex.getComponent(i, k)]; sum[b] = (sum[b] || 0) + a.skinWeight.getComponent(i, k); }
        });
        const main = Object.keys(sum).sort(function (a, b) { return sum[b] - sum[a]; })[0];
        if (SHOW) console.log('bone', piece, main);
        if (!ON[u.on].test(main) && piece !== 'scarf') report('3 In the wrong place', u.on + ': ' + piece + ' is on the ' + main, u.ids);
    });

    /* the colours of every trait, next to those in the NFT art: the art's main one must be there, and nothing big may be a colour the art hasn't got */
    const apart = function (a, b) { const x = new T3.Color(a).getHex(), y = new T3.Color(b).getHex(); return Math.hypot((x >> 16) - (y >> 16), (x >> 8 & 255) - (y >> 8 & 255), (x & 255) - (y & 255)); };
    const nearest = function (c, list) { return Math.min.apply(null, list.map(function (a) { return apart(a, c); })); };
    const having = {};
    for (let id = 0; id < 10000; id++) { const t = R.traits.of(id); Object.keys(t).forEach(function (k) { const n = k + ': ' + t[k]; (having[n] = having[n] || []).push(id); }); }
    Object.keys(ART).forEach(function (type) { Object.keys(ART[type]).forEach(function (value) {
        const art = ART[type][value], mine = colours(type, value), what = type + ': ' + value, ids = having[what];
        if (!Object.keys(mine).length) return;                                     /* a look in the eyes, a line for a mouth */
        const lost = Math.min.apply(null, art.slice(0, 3).map(function (a) { return nearest(a, Object.keys(mine)); })), odd = Object.keys(mine).filter(function (c) { return mine[c] > 0.15 && nearest(c, art) > 60; });
        if (SHOW) console.log(what.padEnd(34), String(Math.round(lost)).padStart(4), Object.keys(mine).filter(function (c) { return mine[c] > 0.15; }).map(function (c) { return c + ' ' + Math.round(nearest(c, art)); }).join('  '), ' art', art.slice(0, 4).join(' '));
        if (lost > 60 || odd.length) report('3 Wrong colour', what + ' ' + (odd.join(' ') || 'no ' + art[0]), ids);
    }); });

    /* every trait on a bare whale, then every two traits that are worn together */
    const sets = new Map();
    for (let id = 0; id < 10000; id++) {
        const t = R.traits.of(id), types = Object.keys(t).filter(function (a) { return a !== 'Skin' || t[a] === 'Mega Bot'; });
        types.forEach(function (a, i) { types.slice(i).forEach(function (b) {
            const k = [a, t[a], b, t[b]].join('|');
            if (!sets.has(k)) sets.set(k, []);
            sets.get(k).push(id);
        }); });
    }
    sets.forEach(function (ids, k) {
        const p = k.split('|'), t = { Skin: 'Light Blue' };
        t[p[0]] = p[1]; t[p[2]] = p[3];
        const wear = R.wardrobe.dress(t).filter(function (w) { return has(w.piece) && (w.from === p[0] || w.from === p[2] || w.piece === 'body'); })
            .map(function (w) { return /^(eyes$|lid_|pupil|spiral|lash_)/.test(w.piece) ? { piece: w.piece, from: 'Skin' } : w; });
        const found = poking(wear, stands(t), t);
        Object.keys(found).forEach(function (what) {
            const bare = /Skin/.test(what);
            if (bare !== (p[0] === p[2]) || /through Skin|Skin through Blowhole Ring/.test(what)) return;       /* you can look through a ring */
            report('3 Pokes through', what + ' (' + (bare ? p[1] : p[1] + ' + ' + p[3]) + ')', ids);
        });
    });
    return problems;
}

/* ---------- the answer ---------- */

(async function () {
    let bad = 0;
    for (const name of process.argv.slice(2).filter(function (a) { return a[0] !== '-'; }).concat([]).length ? process.argv.slice(2).filter(function (a) { return a[0] !== '-'; }) : ['whale', 'whale-low']) {
        R.whale3d.forget();
        const t0 = Date.now(), problems = await check(name), whales = new Set();
        const list = Array.from(problems, function (p) { const ids = new Set(p[1].flat()); ids.forEach(function (i) { whales.add(i); }); return [p[0], ids]; });
        list.sort(function (a, b) { return a[0][0] < b[0][0] ? -1 : a[0][0] > b[0][0] ? 1 : b[1].size - a[1].size; });
        console.log('\n' + name + '.glb: ' + (whales.size ? whales.size + ' whales with a problem' : 'all 10,000 whales show all of their traits') + ' (' + Math.round((Date.now() - t0) / 1000) + ' s)');
        (LIST ? list : list.slice(0, 40)).forEach(function (p) { console.log('  ' + p[0].replace('|', ': ').slice(2).padEnd(64) + String(p[1].size).padStart(5) + ' whales, like #' + Array.from(p[1]).slice(0, 3).join(' #')); });
        bad += whales.size;
    }
    process.exit(bad ? 1 : 0);
})();
