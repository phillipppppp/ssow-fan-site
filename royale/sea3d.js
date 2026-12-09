/* ============================================================
   Whale Royale — the match in 3D: islands, water with waves and
   foam, and every whale on its own surfboard.

       Royale.sea3d.setup(renderer)                 the lobby's renderer, shared
       await Royale.sea3d.load(step)                builds the islands, once
       await Royale.sea3d.dress(list, step, gone)   makes the 21 whales for a match
       Royale.sea3d.start(game, list, made)         ...and puts them in it
       Royale.sea3d.draw(t, part)                   one frame
       Royale.sea3d.toMap(x, y)                     a point on screen -> on the map
       Royale.sea3d.level('low' | 'medium' | 'high')
       Royale.sea3d.footprint()                     the part of the map in view

   step(share, words) reports progress for the loading bar; gone()
   says the player cancelled.

   The rules don't know any of this exists: map units become world
   units at U. The map's x is the world's x, the map's y is the
   world's z, and up is y. Whales are drawn a little bigger than
   their 52-unit footprint (about 80 map units tall), so they stand
   out among the palms, as the 2D pictures did.
   ============================================================ */

(function (root) {
    'use strict';
    const R = root.Royale = root.Royale || {};
    const T3 = root.THREE;
    const M = R.map;

    const U = 1 / 32;                       /* world units per map unit */
    const SIZE = M.SIZE * U;                /* the map, 112.5 units across */
    const PITCH = 55 * Math.PI / 180;       /* how steeply the camera looks down */
    const WHALE = 1.3;                      /* whales stand taller than the map says, or they'd be lost among the palms */
    const FOV = 30;
    const DECK = 0.62;                      /* the top of a dock's planks */
    const INK = 0.045;                      /* whales' outlines: thicker than in the lobby, as they're further off */
    const LEVELS = {
        low: { ratio: 1, shadows: 0, waves: 0, decor: 0.45, cloth: 256, sparkle: 0 },
        medium: { ratio: 1.5, shadows: 1024, waves: 1, decor: 1, cloth: 512, sparkle: 0 },
        high: { ratio: 2, shadows: 2048, waves: 1, decor: 1, cloth: 512, sparkle: 1 }
    };
    const SAND = '#ecd29a', WET = '#d2b47e', GRASS = '#86b45e', GRASS_EDGE = '#78a453', DEEP_SAND = '#bfa375';
    const BOARDS = [['#ff7a59', '#fff4e0'], ['#3cc4d8', '#fff4e0'], ['#ffd23f', '#e2533b'], ['#8bd46b', '#1f6f8b'], ['#f6f1e6', '#ff5d8f'], ['#7f6bd6', '#ffd23f']];

    let gl = null, scene, camera, sun, hemi, water, wakeMesh, buoyMesh, marker, built = null;
    let level = LEVELS.high, levelName = 'high', game = null, actors = [], W = 1, H = 1, zoom = 1, last = 0;
    const hole = { value: new T3.Vector4(0, 0, 0, 0) };          /* where things in front of your whale turn see-through */
    const time = { value: 0 };
    const waves = { value: 1 };
    const sparkle = { value: 0 };
    const tmp = new T3.Vector3(), ray = new T3.Raycaster(), ground = new T3.Plane(new T3.Vector3(0, 1, 0), 0), mtx = new T3.Matrix4();
    const look = { x: SIZE / 2, y: 0, z: SIZE / 2 };

    /* ---------- the shape of the land ---------- */

    /* height of the land, from how far in from the shore it is (map units, below 0 inland) */
    function height(c) {
        if (c >= 0) return 0.1 - Math.min(1.9, c * 0.022);
        const k = Math.min(1, -c / 150);
        return 0.1 + 0.52 * k * k * (3 - 2 * k);
    }

    /* the waves, the same here as on the screen, so boards ride them */
    function wave(x, z, t) {
        return waves.value * 0.07 * (Math.sin(x * 0.55 + t * 1.3) * 0.6 + Math.sin(z * 0.43 - t * 1.1 + x * 0.2) * 0.4);
    }

    function floor(p, x, y, t) {
        if (p.ground === M.DOCK) return DECK;
        if (p.ground === M.SAND) return height(M.coast(x, y));
        return Math.max(wave(x * U, y * U, t), height(M.coast(x, y))) + 0.1;
    }

    /* ---------- materials ---------- */

    /* the cheap kind of light for everything that fills the screen; whales get the good kind */
    function lambert(o) { return new T3.MeshLambertMaterial(o); }

    /* screen-door holes in whatever stands between the camera and your whale */
    function seeThrough(m, calm) {
        const before = m.onBeforeCompile;
        m.onBeforeCompile = function (s) {
            if (before) before(s);
            s.uniforms.hole = hole;
            /* Kenney's colours, a little calmer under this much sun */
            if (calm) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.8) * 0.9;');
            s.fragmentShader = s.fragmentShader
                .replace('void main() {', 'uniform vec4 hole;\nvoid main() {')
                .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
                    if (hole.z > 0.0 && vViewPosition.z < hole.w) { vec2 d = gl_FragCoord.xy - hole.xy; if (dot(d, d) < hole.z * hole.z && mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 1.0) discard; }`);
        };
        m.customProgramCacheKey = function () { return 'hole' + (before ? '+' : '') + (calm ? 'calm' : ''); };
        return m;
    }

    /* the ink outline: the back of a slightly bigger copy */
    function inkFor(thick) {
        const m = new T3.MeshBasicMaterial({ color: '#14131a', side: T3.BackSide });
        m.onBeforeCompile = function (s) {
            s.uniforms.hole = hole;
            s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec3 inkDir;\nvarying vec3 vViewPosition;\nvoid main() {')
                .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += inkDir * ' + thick.toFixed(4) + ';')
                .replace('#include <project_vertex>', '#include <project_vertex>\n vViewPosition = -mvPosition.xyz;');
            s.fragmentShader = s.fragmentShader
                .replace('void main() {', 'uniform vec4 hole;\nvarying vec3 vViewPosition;\nvoid main() {')
                .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
                    if (hole.z > 0.0 && vViewPosition.z < hole.w) { vec2 d = gl_FragCoord.xy - hole.xy; if (dot(d, d) < hole.z * hole.z && mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 1.0) discard; }`);
        };
        m.customProgramCacheKey = function () { return 'ink' + thick; };
        return m;
    }

    /* normals shared by every corner at the same spot, so a pushed-out copy has no cracks */
    function smoothed(g) {
        const p = g.attributes.position, n = g.attributes.normal, sum = new Map(), out = new Float32Array(p.count * 3);
        const key = function (i) { return Math.round(p.getX(i) * 500) + ',' + Math.round(p.getY(i) * 500) + ',' + Math.round(p.getZ(i) * 500); };
        for (let i = 0; i < p.count; i++) {
            const k = key(i), v = sum.get(k) || [0, 0, 0];
            v[0] += n.getX(i); v[1] += n.getY(i); v[2] += n.getZ(i);
            sum.set(k, v);
        }
        for (let i = 0; i < p.count; i++) {
            const v = sum.get(key(i)), l = Math.hypot(v[0], v[1], v[2]) || 1;
            out[i * 3] = v[0] / l; out[i * 3 + 1] = v[1] / l; out[i * 3 + 2] = v[2] / l;
        }
        g.setAttribute('inkDir', new T3.BufferAttribute(out, 3));
        return g;
    }

    /* ---------- the sea ---------- */

    /* how far every spot is from land and from rocks, as a picture the water reads */
    function chart(n) {
        const data = new Uint8Array(n * n * 4), k = M.SIZE / n;
        const rocks = M.solids.filter(function (s) { return s.kind === 'searock'; });
        for (let j = 0; j < n; j++) {
            for (let i = 0; i < n; i++) {
                const x = (i + 0.5) * k, y = (j + 0.5) * k, o = (j * n + i) * 4;
                const c = M.coast(x, y);
                let r = 1e9;
                for (const s of rocks) { const dx = x - s.x, dy = y - s.y; if (Math.abs(dx) < 140 && Math.abs(dy) < 140) r = Math.min(r, Math.sqrt(dx * dx + dy * dy) - s.r); }
                for (const d of M.docks) { const dx = Math.max(d.x - x, 0, x - d.x - d.w), dy = Math.max(d.y - y, 0, y - d.y - d.h); r = Math.min(r, Math.sqrt(dx * dx + dy * dy)); }
                data[o] = Math.max(0, Math.min(255, Math.round((c + 30) / 330 * 255)));
                data[o + 1] = Math.max(0, Math.min(255, Math.round((r + 40) / 100 * 255)));      /* below 0 inside, so the edge stays sharp */
                data[o + 3] = 255;
            }
        }
        const t = new T3.DataTexture(data, n, n);
        t.magFilter = t.minFilter = T3.LinearFilter;
        t.needsUpdate = true;
        return t;
    }

    const NOISE = `
        float wh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }`;

    /* the sea's surface: one square for a flat sea, a fine grid for waves */
    function plane() {
        const big = SIZE + 120, seg = level.waves ? 180 : 1;
        const g = new T3.PlaneGeometry(big, big, seg, seg);
        g.rotateX(-Math.PI / 2);
        g.translate(SIZE / 2, 0, SIZE / 2);
        return g;
    }

    /* a colour for a shader, in the renderer's linear light */
    function glsl(hex) { const c = new T3.Color(hex); return 'vec3(' + [c.r, c.g, c.b].map(function (v) { return v.toFixed(4); }).join(', ') + ')'; }

    /* The sea is painted, not lit: these are its colours on screen, darker only in shadow.
       The chart says how far each spot is from land (d) and from rocks and docks (rk), in map units. */
    function sea(map) {
        const g = plane();
        const m = lambert({ color: '#ffffff' });
        m.onBeforeCompile = function (s) {
            Object.assign(s.uniforms, { time: time, waves: waves, chart: { value: map }, sparkle: sparkle });
            s.vertexShader = s.vertexShader.replace('void main() {', 'uniform float time, waves;\nvarying vec3 vWorld;\nvoid main() {')
                .replace('#include <begin_vertex>', `#include <begin_vertex>
                    transformed.y += waves * 0.07 * (sin(position.x * 0.55 + time * 1.3) * 0.6 + sin(position.z * 0.43 - time * 1.1 + position.x * 0.2) * 0.4);
                    vWorld = transformed;`);
            s.fragmentShader = s.fragmentShader.replace('void main() {', '#include <shadowmask_pars_fragment>\nuniform float time, sparkle;\nuniform sampler2D chart;\nvarying vec3 vWorld;' + NOISE + '\nvoid main() {')
                .replace('#include <color_fragment>', `#include <color_fragment>
                    vec4 ch = texture2D(chart, vWorld.xz / ${SIZE.toFixed(2)});
                    float d = ch.r * 330.0 - 30.0, rk = ch.g * 100.0 - 40.0;
                    vec3 col = mix(${glsl('#86e3d8')}, ${glsl('#4fc6d0')}, smoothstep(10.0, 105.0, d));
                    col = mix(col, ${glsl('#2ea6c6')}, smoothstep(105.0, 220.0, d));
                    col = mix(col, ${glsl('#2493bb')}, smoothstep(220.0, 300.0, d));
                    vec2 q = vWorld.xz;
                    float r = wn(q * 0.3 + vec2(time * 0.17, time * 0.09)) + 0.5 * wn(q * 0.8 - vec2(time * 0.13, -time * 0.2));
                    col = mix(col, ${glsl('#b4f2ee')}, smoothstep(0.0, 0.025, abs(fract(r * 2.0) - 0.5) - 0.46) * 0.45);
                    float wob = wn(q * 1.4 + time * 0.35) * 6.0;
                    float foam = 1.0 - smoothstep(4.0 + wob, 8.0 + wob, d);
                    float ph = fract(time * 0.15 + wn(q * 0.07) * 0.6);
                    foam = max(foam, (1.0 - smoothstep(1.5, 4.0, abs(d - mix(56.0, 12.0, ph)))) * smoothstep(0.0, 0.25, ph) * smoothstep(1.0, 0.7, ph) * 0.8);
                    foam = max(foam, smoothstep(-10.0, -6.0, rk + wob * 0.5) * (1.0 - smoothstep(0.0, 3.0, rk - wob * 0.5)) * 0.9);     /* a ring where you'd bump into it */
                    col = mix(col, ${glsl('#f4fffb')}, foam);
                    col += sparkle * step(0.975, wn(q * 3.1 + time * vec2(0.5, 0.2)) * wn(q * 2.3 - time * 0.3)) * 0.5;`)
                .replace('#include <opaque_fragment>', 'outgoingLight = col * mix(0.7, 1.0, getShadowMask());\n#include <opaque_fragment>');
        };
        m.customProgramCacheKey = function () { return 'sea'; };
        const mesh = new T3.Mesh(g, m);
        mesh.receiveShadow = true;
        return mesh;
    }

    /* ---------- islands ---------- */

    function islands() {
        const pos = [], col = [], idx = [], c = new T3.Color(), N = 120;
        const F = [0.25, 0.5, 0.56, 0.6, 0.75, 0.88, 0.95, 1], OUT = [8, 22, 48, 90];
        M.islands.forEach(function (isle) {
            const shore = M.outline(isle, 0, N), rings = [];
            const put = function (x, y, cc, paint) { pos.push(x * U, height(cc), y * U); c.set(paint); col.push(c.r, c.g, c.b); return pos.length / 3 - 1; };
            const centre = put(isle.x, isle.y, -400, isle.grass ? GRASS : SAND);
            F.forEach(function (f) {
                rings.push(shore.map(function (p) {
                    const dx = p[0] - isle.x, dy = p[1] - isle.y, len = Math.hypot(dx / isle.wide, dy / isle.tall);
                    const cc = (f - 1) * len;
                    const paint = isle.grass && f <= 0.5 ? GRASS : isle.grass && f <= 0.56 ? GRASS_EDGE : f >= 0.95 ? WET : SAND;
                    return put(isle.x + dx * f, isle.y + dy * f, cc, paint);
                }));
            });
            OUT.forEach(function (grow) {
                rings.push(M.outline(isle, grow, N).map(function (p) { return put(p[0], p[1], grow, DEEP_SAND); }));
            });
            for (let k = 0; k < N; k++) idx.push(centre, rings[0][(k + 1) % N], rings[0][k]);
            for (let r = 0; r + 1 < rings.length; r++) {
                for (let k = 0; k < N; k++) {
                    const a = rings[r][k], b = rings[r][(k + 1) % N], d = rings[r + 1][k], e = rings[r + 1][(k + 1) % N];
                    idx.push(a, b, d, b, e, d);
                }
            }
        });
        const g = new T3.BufferGeometry();
        g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3));
        g.setAttribute('color', new T3.Float32BufferAttribute(col, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        const mesh = new T3.Mesh(g, lambert({ vertexColors: true }));
        mesh.receiveShadow = true;
        return mesh;
    }

    /* ---------- the Kenney props ---------- */

    function propsFile() {
        return new Promise(function (ok, bad) {
            const l = new T3.GLTFLoader();
            l.setMeshoptDecoder(T3.MeshoptDecoder);
            l.load('models/props.glb', ok, null, bad);
        });
    }

    /* a copy in plain numbers: gltfpack packs positions into small whole numbers, which can't be moved or scaled in place */
    function floats(src) {
        const g = new T3.BufferGeometry();
        Object.keys(src.attributes).forEach(function (k) {
            const a = src.attributes[k], out = new Float32Array(a.count * a.itemSize);
            for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) out[i * a.itemSize + j] = a.getComponent(i, j);
            g.setAttribute(k, new T3.BufferAttribute(out, a.itemSize));
        });
        if (src.index) g.setIndex(src.index.clone());
        return g;
    }

    /* a Kenney prop: every one of a kind in one draw (and one more for its outline) */
    function herd(file, name, list, opts) {
        if (!list.length) return [];
        let found = file.scene.getObjectByName(name);
        if (found && !found.isMesh) found.traverse(function (m) { if (m.isMesh && !found.isMesh) found = m; });     /* gltfpack may wrap it in a node */
        if (!found || !found.isMesh) return [];
        found.updateWorldMatrix(true, false);
        const g = smoothed(floats(found.geometry).applyMatrix4(found.matrixWorld));
        g.computeBoundingBox();
        return flock(g, seeThrough(lambert({ map: found.material.map }), true), list, opts, -g.boundingBox.min.y);
    }

    function flock(g, paint, list, opts, base) {
        base = base || 0;
        const body = new T3.InstancedMesh(g, paint, list.length), ink = new T3.InstancedMesh(g, inkFor(opts && opts.ink || 0.05), list.length);
        const q = new T3.Quaternion(), s = new T3.Vector3(), p = new T3.Vector3(), up = new T3.Vector3(0, 1, 0);
        list.forEach(function (o, i) {
            q.setFromAxisAngle(up, o.yaw || 0);
            s.set(o.sx || o.s, o.sy || o.s, o.sz || o.s);
            p.set(o.x * U, o.y + base * (o.sy || o.s), o.z * U);
            mtx.compose(p, q, s);
            body.setMatrixAt(i, mtx);
            ink.setMatrixAt(i, mtx);
        });
        body.castShadow = !(opts && opts.flat);
        body.receiveShadow = true;
        body.userData.casts = body.castShadow;
        return [body, ink];
    }

    /* shapes glued into one, each in its own colour */
    function glue(shapes) {
        const pos = [], nor = [], col = [], c = new T3.Color();
        shapes.forEach(function (s) {
            const a = (s[0].index ? s[0].toNonIndexed() : s[0]).attributes;
            c.set(s[1]);
            for (let i = 0; i < a.position.count; i++) {
                pos.push(a.position.getX(i), a.position.getY(i), a.position.getZ(i));
                nor.push(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i));
                col.push(c.r, c.g, c.b);
            }
        });
        const g = new T3.BufferGeometry();
        g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new T3.Float32BufferAttribute(nor, 3));
        g.setAttribute('color', new T3.Float32BufferAttribute(col, 3));
        return g;
    }

    /* a beach hut as big as its solid: plank walls, a door facing the camera, and a
       straw roof in layers, its ridge running away from you so both slopes show */
    function hut(w, d) {
        const box = function (x, y, z, px, py, pz) { const b = new T3.BoxGeometry(x, y, z); b.translate(px, py, pz); return b; };
        const eave = 1.75, rise = 1.7, hw = w / 2 + 0.4, deep = d + 0.9, slope = Math.atan2(rise, hw), long = Math.hypot(rise, hw), N = 4;
        const parts = [
            [box(w + 0.2, 0.3, d + 0.2, 0, 0.15, 0), '#8a5a36'],
            [box(w - 0.5, eave - 0.3, d - 0.5, 0, 0.3 + (eave - 0.3) / 2, 0), '#c8955c'],
            [box(1.0, 1.15, 0.08, 0, 0.88, d / 2 - 0.21), '#5a3a22'],
            [box(0.7, 0.5, 0.08, -1.6, 1.15, d / 2 - 0.21), '#5a3a22'],
            [box(0.7, 0.5, 0.08, 1.6, 1.15, d / 2 - 0.21), '#5a3a22'],
            [box(0.36, 0.26, deep + 0.1, 0, eave + rise + 0.06, 0), '#a8743f']
        ];
        [1, -1].forEach(function (side) {
            for (let k = 0; k < N; k++) {                       /* the thatch, lower layers sitting a little proud */
                const t = (k + 0.5) / N, b = new T3.BoxGeometry(long / N + 0.08, 0.2 + k * 0.025, deep - k * 0.04);
                b.rotateZ(-side * slope);
                b.translate(side * hw * t, eave + rise * (1 - t) + k * 0.02, 0);
                parts.push([b, k % 2 ? '#dcae58' : '#ebc46e']);
            }
            const tri = new T3.Shape();                          /* the triangle of wall under each end of the roof */
            tri.moveTo(-(w / 2 - 0.25), 0); tri.lineTo(w / 2 - 0.25, 0); tri.lineTo(0, rise * (1 - 0.25 / hw) - 0.12); tri.closePath();
            const g = new T3.ExtrudeGeometry(tri, { depth: 0.15, bevelEnabled: false });
            g.translate(0, eave, side > 0 ? d / 2 - 0.4 : -(d / 2 - 0.25));
            parts.push([g, '#b98550']);
        });
        return glue(parts);
    }

    function props(file) {
        const d = M.dice(4242), out = [], by = {}, huts = [];
        const add = function (name, o) { (by[name] = by[name] || []).push(o); };
        const on = function (x, y) { return height(M.coast(x, y)); };
        M.solids.forEach(function (s) {
            const r = d(), yaw = d() * Math.PI * 2;
            if (s.kind === 'palm') add(r < 0.5 ? 'palm_detailed_bend' : r < 0.8 ? 'palm_detailed_straight' : 'palm_bend', { x: s.x, z: s.y, y: on(s.x, s.y) - 0.05, s: 1.0 + d() * 0.15, yaw: yaw });
            else if (s.kind === 'rock') add(['rocks_sand_a', 'rocks_sand_b', 'rocks_sand_c'][Math.floor(r * 3)], { x: s.x, z: s.y, y: on(s.x, s.y) - 0.15, s: s.r * U / 2.05, yaw: yaw });
            else if (s.kind === 'searock') add(['rocks_a', 'rocks_b', 'rocks_c'][Math.floor(r * 3)], { x: s.x, z: s.y, y: -0.55, s: s.r * U / 1.95, yaw: yaw });
            else if (s.kind === 'crate') add(r < 0.7 ? 'crate' : 'crate_bottles', { x: s.x, z: s.y, y: on(s.x, s.y) - 0.04, s: 1.3, sx: 1.42, sz: 1.18, yaw: Math.round(r * 4) * Math.PI / 2 + (d() - 0.5) * 0.3 });
            else if (s.kind === 'barrel') add('barrel', { x: s.x, z: s.y, y: DECK, s: 0.9, yaw: yaw });
            else if (s.kind === 'hut') huts.push({ x: s.x, z: s.y, y: on(s.x, s.y) - 0.1, s: 1 });
        });
        /* docks: Kenney's dock pieces end to end */
        M.docks.forEach(function (k) {
            const wide = k.w > k.h, long = (wide ? k.w : k.h) * U, n = Math.max(1, Math.round(long / (wide ? k.h : k.w) / U));
            for (let i = 0; i < n; i++) {
                const t = (i + 0.5) / n;
                add('structure_platform_dock', { x: wide ? k.x + k.w * t : k.x + k.w / 2, z: wide ? k.y + k.h / 2 : k.y + k.h * t, y: DECK - 1.25 * 0.94, s: 0.94, sx: (wide ? long / n : k.w * U) / 2.5, sz: (wide ? k.h * U : long / n) / 2.51, yaw: 0 });
            }
        });
        /* grass and bushes that don't get in the way */
        M.islands.forEach(function (isle, n) {
            const want = Math.round((isle.palms * 2 + 3) * level.decor);
            for (let k = 0, tries = 0; k < want && tries < 200; tries++) {
                const a = d() * Math.PI * 2, f = Math.sqrt(d()) * 0.9;
                const x = isle.x + Math.cos(a) * isle.r * f * isle.wide, y = isle.y + Math.sin(a) * isle.r * f * isle.tall;
                if (M.terrain(x, y) !== M.SAND || !M.clear(x, y, 30)) continue;
                const inner = isle.grass && f < 0.45;
                if (k % 5 === 4 && level.decor >= 1) add(inner ? 'patch_grass_foliage' : 'patch_sand_foliage', { x: x, z: y, y: on(x, y) - 0.25, s: inner ? 0.55 : 0.36, yaw: d() * 6.28 });
                else add('grass_plant', { x: x, z: y, y: on(x, y) - 0.04, s: 0.9 + d() * 0.5, yaw: d() * 6.28 });
                k++;
            }
        });
        Object.keys(by).forEach(function (name) {
            const flat = /patch|grass_plant|structure_platform_dock/.test(name);
            out.push.apply(out, herd(file, name, by[name], { flat: flat, ink: /rocks/.test(name) ? 0.08 : /palm/.test(name) ? 0.045 : 0.05 }));
        });
        if (huts.length) out.push.apply(out, flock(smoothed(hut(172 * U, 108 * U)), seeThrough(lambert({ vertexColors: true })), huts, { ink: 0.06 }));
        return out;
    }

    /* the buoy line round the edge of the map */
    function buoys() {
        const parts = [], c = new T3.Color();
        const shape = [[new T3.CylinderGeometry(0.32, 0.4, 0.55, 12), '#e9503d', 0.2], [new T3.CylinderGeometry(0.33, 0.33, 0.16, 12), '#fff4e0', 0.42], [new T3.SphereGeometry(0.16, 10, 6), '#ffd23f', 0.62]];
        const g = new T3.BufferGeometry(), pos = [], nor = [], col = [];
        shape.forEach(function (s) {
            const ng = s[0].toNonIndexed();
            ng.translate(0, s[2], 0);
            c.set(s[1]);
            for (let i = 0; i < ng.attributes.position.count; i++) {
                pos.push(ng.attributes.position.getX(i), ng.attributes.position.getY(i), ng.attributes.position.getZ(i));
                nor.push(ng.attributes.normal.getX(i), ng.attributes.normal.getY(i), ng.attributes.normal.getZ(i));
                col.push(c.r, c.g, c.b);
            }
        });
        g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new T3.Float32BufferAttribute(nor, 3));
        g.setAttribute('color', new T3.Float32BufferAttribute(col, 3));
        const spots = [], e = M.EDGE * U, gap = 5.5;
        for (let a = e; a < SIZE - e; a += gap) spots.push([a, e], [SIZE - e, a], [SIZE - a, SIZE - e], [e, SIZE - a]);
        const mesh = new T3.InstancedMesh(g, lambert({ vertexColors: true }), spots.length);
        mesh.userData.spots = spots;
        return mesh;
    }

    function bob(t) {
        const s = buoyMesh.userData.spots, p = new T3.Vector3(), q = new T3.Quaternion(), e = new T3.Euler(), one = new T3.Vector3(1, 1, 1);
        for (let i = 0; i < s.length; i++) {
            e.set(Math.sin(t * 1.7 + i) * 0.12, 0, Math.cos(t * 1.3 + i * 1.7) * 0.12);
            p.set(s[i][0], wave(s[i][0], s[i][1], t) - 0.15, s[i][1]);
            mtx.compose(p, q.setFromEuler(e), one);
            buoyMesh.setMatrixAt(i, mtx);
        }
        buoyMesh.instanceMatrix.needsUpdate = true;
    }

    /* ---------- wakes: foam behind surfers, dust behind runners ---------- */

    const WAKES = 90;
    function wakes() {
        const g = new T3.CircleGeometry(1, 20);
        g.rotateX(-Math.PI / 2);
        const m = new T3.ShaderMaterial({
            transparent: true, depthWrite: false,
            vertexShader: 'attribute float age; attribute float dust; varying vec2 vUv; varying float vAge, vDust;\nvoid main() { vUv = uv; vAge = age; vDust = dust; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }',
            fragmentShader: 'varying vec2 vUv; varying float vAge, vDust;\nvoid main() { float r = length(vUv - 0.5) * 2.0; float a = vDust > 0.5 ? (1.0 - smoothstep(0.5, 1.0, r)) * 0.55 : smoothstep(0.7, 0.84, r) * (1.0 - smoothstep(0.88, 1.0, r)) * 0.55; gl_FragColor = vec4(mix(vec3(0.93, 0.99, 0.97), vec3(0.86, 0.76, 0.55), vDust), a * (1.0 - vAge)); if (gl_FragColor.a < 0.01) discard; }'
        });
        const mesh = new T3.InstancedMesh(g, m, WAKES);
        g.setAttribute('age', new T3.InstancedBufferAttribute(new Float32Array(WAKES).fill(1), 1));
        g.setAttribute('dust', new T3.InstancedBufferAttribute(new Float32Array(WAKES), 1));
        mesh.frustumCulled = false;
        mesh.renderOrder = 2;
        mesh.userData.list = [];
        mesh.userData.at = 0;
        return mesh;
    }

    function stir(t) {
        const u = wakeMesh.userData, list = u.list, ages = wakeMesh.geometry.attributes.age, dust = wakeMesh.geometry.attributes.dust;
        if (t > u.at) {
            u.at = t + 0.12;
            actors.forEach(function (o) {
                const p = o.p, sp = Math.hypot(p.vx, p.vy);
                if (sp < 70 || p.ground === M.DOCK || !o.seen) return;
                if (list.length >= WAKES) list.shift();
                const wet = p.ground !== M.SAND, back = sp > 1 ? 1 / sp : 0;
                list.push({ x: o.root.position.x - p.vx * back * (wet ? 1.1 : 0.4), z: o.root.position.z - p.vy * back * (wet ? 1.1 : 0.4), y: wet ? wave(o.root.position.x, o.root.position.z, t) + 0.05 : o.root.position.y + 0.06, born: t, wet: wet });
            });
        }
        const q = new T3.Quaternion(), p = new T3.Vector3(), s = new T3.Vector3();
        for (let i = 0; i < WAKES; i++) {
            const k = list[i];
            const age = k ? Math.min(1, (t - k.born) / (k.wet ? 1.2 : 0.5)) : 1;
            ages.setX(i, age);
            if (!k) { mtx.makeScale(0, 0, 0); wakeMesh.setMatrixAt(i, mtx); continue; }
            dust.setX(i, k.wet ? 0 : 1);
            const r = k.wet ? 0.5 + age * 1.0 : 0.25 + age * 0.45;
            mtx.compose(p.set(k.x, k.y + (k.wet ? 0 : age * 0.3), k.z), q, s.set(r, 1, r * (k.wet ? 0.8 : 1)));
            wakeMesh.setMatrixAt(i, mtx);
        }
        while (list.length && t - list[0].born > 1.3) list.shift();
        ages.needsUpdate = dust.needsUpdate = true;
        wakeMesh.instanceMatrix.needsUpdate = true;
    }

    /* ---------- surfboards, labels, your marker ---------- */

    const boards = [];
    function board(n) {
        if (boards[n]) return boards[n];
        const g = new T3.SphereGeometry(1, 24, 10), p = g.attributes.position, col = [], a = new T3.Color(BOARDS[n][0]), b = new T3.Color(BOARDS[n][1]);
        for (let i = 0; i < p.count; i++) {
            const z = p.getZ(i);
            p.setXYZ(i, p.getX(i) * 0.42 * (1 - 0.5 * Math.max(0, z) * Math.max(0, z)), p.getY(i) * 0.065, z * 1.05);
            const c = Math.abs(p.getX(i)) < 0.05 || p.getY(i) < -0.02 ? b : a;
            col.push(c.r, c.g, c.b);
        }
        g.setAttribute('color', new T3.Float32BufferAttribute(col, 3));
        g.computeVertexNormals();
        smoothed(g);
        boards[n] = { g: g, paint: lambert({ vertexColors: true }), ink: inkFor(0.03) };
        return boards[n];
    }

    function tag(canvas) {
        const t = new T3.CanvasTexture(canvas);
        t.colorSpace = T3.SRGBColorSpace;
        const s = new T3.Sprite(new T3.SpriteMaterial({ map: t, depthTest: false, depthWrite: false, toneMapped: false }));
        s.scale.set(0.56 * canvas.width / canvas.height, 0.56, 1);
        s.renderOrder = 10;
        return s;
    }

    /* a gold arrow on the ground, pointing where you aim */
    function arrow() {
        const shape = function (k) { const s = new T3.Shape(); s.moveTo(11 * k, 0); s.lineTo(-7 * k, -9 * k); s.lineTo(-3 * k, 0); s.lineTo(-7 * k, 9 * k); s.closePath(); return s; };
        const m = new T3.Group();
        [[1.6, '#14131a', 0], [1.0, '#ffcd5e', 1]].forEach(function (a) {
            const g = new T3.ShapeGeometry(shape(a[0] * U * 1.5));
            g.rotateX(Math.PI / 2);
            const mesh = new T3.Mesh(g, new T3.MeshBasicMaterial({ color: a[1], depthTest: false, depthWrite: false, toneMapped: false }));
            mesh.renderOrder = 8 + a[2];
            mesh.position.x = a[2] ? 0 : -0.04;
            m.add(mesh);
        });
        return m;
    }

    /* ---------- the world, built once ---------- */

    function settle() { return new Promise(function (r) { setTimeout(r, 0); }); }

    async function load(step) {
        if (built) return built;
        step = step || function () {};
        step(0.02, 'Filling the sea');
        await settle();
        scene = new T3.Scene();
        scene.background = new T3.Color('#8fd3dc');
        scene.fog = new T3.Fog('#8fd3dc', 70, 150);
        camera = new T3.PerspectiveCamera(FOV, 1, 1, 220);
        hemi = new T3.HemisphereLight('#fff3dc', '#e6bf86', 1.3);
        sun = new T3.DirectionalLight('#ffe3b8', 2.8);
        sun.shadow.bias = -0.0005;
        sun.shadow.normalBias = 0.03;
        const back = new T3.DirectionalLight('#9fd8ff', 0.6);
        back.position.set(30, 20, -40);
        scene.add(hemi, sun, sun.target, back);
        const env = new T3.PMREMGenerator(gl);                  /* the same soft room light on the whales as in the lobby */
        scene.environment = env.fromScene(new T3.RoomEnvironment(), 0.03).texture;
        scene.environmentIntensity = 0.6;
        env.dispose();
        const map = chart(512);
        step(0.12, 'Raising the islands');
        await settle();
        water = sea(map);
        scene.add(water, islands());
        const file = await propsFile().catch(function () { return null; });
        step(0.3, 'Planting the palms');
        await settle();
        if (file) props(file).forEach(function (m) { scene.add(m); });
        buoyMesh = buoys();
        wakeMesh = wakes();
        marker = arrow();
        scene.add(buoyMesh, wakeMesh, marker);
        built = { scene: scene };
        apply();
        step(0.4, 'Islands ready');
        return built;
    }

    /* the whales for one match. Kept apart from start(), so the loading bar can show it */
    async function dress(list, step, gone) {
        step = step || function () {};
        gone = gone || function () { return false; };
        await R.whale3d.load();
        const out = [];
        for (let i = 0; i < list.length; i++) {
            if (gone()) break;
            out.push(R.whale3d.make(list[i].id, { size: level.cloth }));
            step(0.4 + 0.5 * (i + 1) / list.length, 'Dressing the whales: ' + (i + 1) + ' of ' + list.length);
            if (i % 3 === 2) await settle();
        }
        return out;
    }

    /* ---------- a match ---------- */

    function start(g, list, made) {
        stop();
        game = g;
        actors = g.players.map(function (p, i) {
            const w = made[i], n = (list[i].id * 7 + 3) % BOARDS.length, b = board(n);
            const ride = new T3.Group(), top = new T3.Mesh(b.g, b.paint), ink = new T3.Mesh(b.g, b.ink);
            top.castShadow = true;
            ride.add(top, ink);
            ride.position.y = -0.07;
            w.root.add(ride);
            w.root.position.set(p.x * U, 0, p.y * U);
            w.root.scale.setScalar(WHALE);
            scene.add(w.root);
            const label = tag(list[i].label);
            scene.add(label);
            const stand = R.wardrobe.stand(w.traits);
            return { w: w, p: p, root: w.root, board: ride, label: label, y: floor(p, p.x, p.y, 0), yaw: Math.PI / 2 - p.aim, wet: 1, arms: stand === 'idle' ? '' : stand, seen: true };
        });
        marker.visible = true;
        wakeMesh.userData.list.length = 0;
        last = 0;
        apply();
        gl.compile(scene, camera);
        draw(0, 1);                         /* the first picture is the slow one (shadows, textures): draw it behind the loading screen */
        last = 0;
    }

    function stop() {
        actors.forEach(function (o) { o.w.dispose(); o.label.material.map.dispose(); o.label.material.dispose(); scene.remove(o.label); });
        actors = [];
        game = null;
    }

    function turnTo(a, b, k) {
        let d = b - a;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        return a + d * k;
    }

    /* which run: forwards, backwards or sideways, from where it's going and where it looks */
    function gait(p) {
        let d = Math.atan2(p.vy, p.vx) - p.aim;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        if (Math.abs(d) < 0.8) return 'run';
        if (Math.abs(d) > 2.35) return 'back';
        return d > 0 ? 'right' : 'left';
    }

    /* on screen, or near enough to walk on soon */
    function onScreen(o) {
        tmp.copy(o.root.position);
        tmp.y += WHALE;
        tmp.project(camera);
        return tmp.z < 1 && Math.abs(tmp.x) < 1.25 && tmp.y > -1.3 && tmp.y < 1.4;
    }

    function draw(t, part) {
        if (!game) return;
        const dt = last ? Math.min(0.1, t - last) : 0;
        last = t;
        time.value = t;
        R.whale3d.time.value = t;
        R.whale3d.ink.value = INK;
        if (gl.shadowMap.enabled !== level.shadows > 0) apply();        /* the lobby shares the renderer, and may have changed it */

        /* everyone where the rules put them, between the last two ticks */
        actors.forEach(function (o) {
            const p = o.p, x = p.px + (p.x - p.px) * part, y = p.py + (p.y - p.py) * part;
            const wet = p.ground === M.DEEP || p.ground === M.SHALLOW;
            const want = floor(p, x, y, t);
            o.y += (want - o.y) * Math.min(1, dt * 14);
            if (!dt) o.y = want;
            o.yaw = turnTo(o.yaw, Math.PI / 2 - p.aim, Math.min(1, dt * 22));
            o.root.position.set(x * U, o.y, y * U);
            o.root.rotation.y = o.yaw;
            o.wet += ((wet ? 1 : 0) - o.wet) * Math.min(1, dt * 10);
            o.board.visible = o.wet > 0.05;
            o.board.scale.setScalar(Math.max(0.05, o.wet));
            o.board.rotation.z = Math.sin(t * 2.1 + p.i) * 0.05;
            o.board.rotation.x = Math.sin(t * 1.6 + p.i * 2) * 0.04;
            o.label.position.set(x * U, o.y + 2.95 * WHALE, y * U);
        });

        /* the camera follows your whale */
        const me = actors[0];
        look.x = me.root.position.x; look.z = me.root.position.z;
        look.y += ((me.y + WHALE) - look.y) * Math.min(1, dt * 4);
        if (!dt) look.y = me.y + WHALE;
        const away = (H / zoom * U) * Math.sin(PITCH) / (2 * Math.tan(FOV * Math.PI / 360));
        camera.position.set(look.x, look.y + Math.sin(PITCH) * away, look.z + Math.cos(PITCH) * away);
        camera.lookAt(look.x, look.y, look.z);
        camera.updateMatrixWorld();
        sun.position.set(look.x - 18, look.y + 40, look.z + 20);     /* from the front left, as in the lobby: faces in the light */
        sun.target.position.set(look.x, look.y, look.z);
        sun.target.updateMatrixWorld();

        /* only the whales on screen move their arms and legs */
        actors.forEach(function (o) {
            o.seen = onScreen(o);
            o.label.visible = o.seen;
            if (!o.seen) return;
            const p = o.p, sp = Math.hypot(p.vx, p.vy);
            if (o.wet > 0.5) { o.w.play('surf', 0.3, o.arms); o.w.pace(0.6 + Math.min(1, sp / 265) * 0.5); }
            else if (sp < 30) o.w.play('idle', 0.25);
            else { o.w.play(gait(p), 0.2, o.arms); o.w.pace(Math.max(0.5, sp / 215)); }
            o.w.update(dt);
        });

        /* your aim, and the holes in whatever hides you */
        const a = game.players[0].aim;
        marker.position.set(me.root.position.x + Math.cos(a) * 2.5, me.y + 0.06, me.root.position.z + Math.sin(a) * 2.5);
        marker.rotation.y = -a;
        tmp.copy(me.root.position); tmp.y += WHALE;
        const depth = tmp.clone().applyMatrix4(camera.matrixWorldInverse).z;
        tmp.project(camera);
        const pr = gl.getPixelRatio();
        hole.value.set((tmp.x + 1) / 2 * W * pr, (tmp.y + 1) / 2 * H * pr, 70 * pr * Math.min(1.4, zoom), -depth - 1.5);

        bob(t);
        stir(t);
        gl.render(scene, camera);
    }

    /* ---------- the screen ---------- */

    function size() {
        if (!gl || !camera || !game) return;
        W = window.innerWidth; H = window.innerHeight;
        /* the same view of the map as in 2D, a little closer */
        zoom = 1.12 * Math.max(0.85, Math.min(1.03, Math.sqrt(W * H / (1280 * 720))), W / 1900, H / 1150);
        gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, level.ratio));
        gl.setSize(W, H, false);
        camera.aspect = W / H;
        camera.clearViewOffset();
        camera.updateProjectionMatrix();
    }

    /* a point on the screen -> the spot on the map at your whale's height */
    function toMap(sx, sy, atHeight) {
        if (!camera) return null;
        ray.setFromCamera({ x: sx / W * 2 - 1, y: -(sy / H) * 2 + 1 }, camera);
        ground.constant = -(atHeight === undefined ? (actors[0] ? actors[0].y + WHALE : WHALE) : atHeight);
        return ray.ray.intersectPlane(ground, tmp) ? { x: tmp.x / U, y: tmp.z / U } : null;
    }

    /* the corners of the view, on the map, for the minimap */
    function footprint() {
        return [[0, 0], [W, 0], [W, H], [0, H]].map(function (c) { return toMap(c[0], c[1], 0); }).filter(Boolean);
    }

    /* shadows, waves and sharpness for one graphics level */
    function apply() {
        if (!gl) return;
        waves.value = level.waves;
        sparkle.value = level.sparkle;
        const shade = level.shadows > 0;
        if (sun) {
            sun.castShadow = shade;
            if (shade) {
                sun.shadow.mapSize.set(level.shadows, level.shadows);
                Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 30, bottom: -30, near: 1, far: 110 });
                sun.shadow.camera.updateProjectionMatrix();
                if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
            }
        }
        if (!game) return;                                          /* the lobby has the renderer till the match starts */
        gl.shadowMap.enabled = shade;
        gl.shadowMap.type = T3.PCFShadowMap;
        if (scene) scene.traverse(function (m) { if (m.material) [].concat(m.material).forEach(function (x) { x.needsUpdate = true; }); });
        size();
    }

    R.sea3d = {
        setup: function (renderer) { gl = renderer; return !!gl; },
        load: load, dress: dress, start: start, stop: stop, draw: draw, size: size, toMap: toMap, footprint: footprint,
        level: function (name) {
            if (!LEVELS[name] || name === levelName) return;
            const wasLow = !LEVELS[levelName].waves;
            levelName = name;
            level = LEVELS[name];
            if (water && wasLow !== !level.waves) {             /* a flat sea has no room for waves: give it some */
                water.geometry.dispose();
                water.geometry = plane();
            }
            apply();
        },
        /* for tests */
        peek: function () { return { level: levelName, actors: actors.length, yaw: actors[0] && actors[0].yaw, built: !!built, ratio: gl && gl.getPixelRatio(), calls: gl && gl.info.render.calls, triangles: gl && gl.info.render.triangles, wet: actors.map(function (o) { return o.wet > 0.5; }), anim: actors.map(function (o) { return o.w.now; }) }; }
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);
