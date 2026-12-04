/* ============================================================
   Whale Royale — the 3D whales.

       await Royale.whale3d.load()
       const w = Royale.whale3d.make(5271)     // dressed from its traits
       scene.add(w.root); w.play('idle'); w.update(seconds); w.dispose()

   One model file holds the body and everything a whale can wear.
   make() picks the pieces this whale needs and fuses them into a
   single mesh, so each whale costs one draw plus its ink outline.
   A trait without a 3D piece yet simply shows nothing.
   ============================================================ */

(function (root) {
    'use strict';
    const R = root.Royale = root.Royale || {};
    const T3 = root.THREE;

    const time = { value: 0 };
    const ink = { value: 0.0135 };
    let file = null, loading = null;

    /* ---------- what things are made of: colour, metal, roughness, glow; noInk: no outline, fine: a thin outline for small things lying on the skin ---------- */

    const SKINS = {
        'Light Blue': { c: '#8cc3d4' }, 'Light Gray': { c: '#c3c9c8' }, Tan: { c: '#ecdab2' }, 'Dark Gray': { c: '#6c777e' }, White: { c: '#f3f3ef' },
        Pink: { c: '#e27d8d' }, Black: { c: '#4b4c53' }, Blue: { c: '#14699a' }, Red: { c: '#ae3532' },
        Lightning: { c: '#f7c513', rough: 0.5, glow: 0.06 },
        Ice: { c: '#8fd0e8', rough: 0.22, kind: 2 },
        Gold: { c: '#ffc338', metal: 1, rough: 0.5 },
        Trippy: { c: '#4fa35a', kind: 1, glow: 0.06 },
        'Mega Bot': { c: '#4d9fd6', metal: 0.45, rough: 0.38, kind: 3 }
    };

    const PAINT = {
        eye: { c: '#f7f5ee', rough: 0.25 }, pupil: { c: '#0b0b10', rough: 0.1, noInk: 1 }, line: { c: '#2b2f36', noInk: 1 }, gum: { c: '#231b20', noInk: 1 }, ink: { c: '#060608', rough: 1, noInk: 1, flat: 1 },
        teeth: { c: '#ffffff', rough: 0.3, glow: 0.16, noInk: 1 }, stubble: { c: '#4a4a50', noInk: 1 }, bolt: { c: '#fffdf2', glow: 1, noInk: 1 }, spark: { c: '#ff8410', glow: 0.5, noInk: 1 },
        shoe: { c: '#17181d' }, sole: { c: '#ece8df' }, pearl: { c: '#f3efe6', rough: 0.2, metal: 0.1 }, steel: { c: '#3a7fb5', metal: 0.5, rough: 0.35 },
        gold: { c: '#ffc338', metal: 1, rough: 0.4 }, gem: { c: '#7b3fe0', rough: 0.1, glow: 0.22 }, ring: { c: '#b9c2cc', metal: 0.9, rough: 0.35, fine: 1 },
        straw: { c: '#e9c667', rough: 0.9 }, red: { c: '#c4262b' }, khaki: { c: '#cdb6a0', rough: 0.9 }, cord: { c: '#3f3026', noInk: 1 }, white: { c: '#f5f4f0' },
        navy: { c: '#22356b' }, indigo: { c: '#4a60a8' }, charcoal: { c: '#33383f', rough: 0.95 }, charcoal2: { c: '#434a53', rough: 0.95 },
        leather: { c: '#8c4a22', rough: 0.75 }, leather2: { c: '#4e2812', noInk: 1 }, blue: { c: '#1f74b8' }, sky: { c: '#9ad0f0', noInk: 1 }, maroon: { c: '#8a1f2d', rough: 0.85 },
        black: { c: '#1b1c22' }, green: { c: '#4a9c44' }, yellow: { c: '#f9d12a', rough: 0.35 },
        visor: { c: '#181b24', rough: 0.12 }, led: { c: '#8fd6ff', glow: 0.7, noInk: 1 }, rubber: { c: '#23262e' }, gloss: { c: '#14151b', rough: 0.14 }, shine: { c: '#eef4fa', glow: 0.35, noInk: 1 },
        lens: { c: '#bfe6f2', rough: 0.05, noInk: 1 }, cigar: { c: '#5a3122', rough: 0.85 }, paper: { c: '#d9a441', noInk: 1 }, ember: { c: '#ff5a2a', glow: 0.9 },
        wood: { c: '#d8a468' }, sapphire: { c: '#12699f', rough: 0.08, glow: 0.1, noInk: 1 }, bead: { c: '#12699f', rough: 0.08, glow: 0.1, fine: 1 }, cream: { c: '#f3e6bd', rough: 0.3, noInk: 1 }, emerald: { c: '#146b38', rough: 0.08, glow: 0.08, fine: 1 }, trinket: { c: '#ffc338', metal: 1, rough: 0.4, fine: 1 }, tear: { c: '#39a6e6', rough: 0.05, glow: 0.15, noInk: 1 }
    };

    /* ---------- faces ---------- */

    const EYES = {
        Haughty: { lid: 'angry' }, Skeptical: { lid: 'angry' }, Bloodshot: { eye: '#f3a79d' }, Sleepy: { lid: 'sleepy' }, Closed: { lid: 'closed', eye: '#26282f' }, Stoned: { lid: 'sleepy', eye: '#f0938a' },
        Angry: { lid: 'angry' }, Shy: { lid: 'wide' }, Sad: { lid: 'sad', add: 'tears' }, Tripping: { lid: 'wide', pupil: '#8a3fe0' }, 'Ego Death': { lid: 'wide', pupil: '#e04a9a' },
        Cyborg: { pupil: '#ff3b2a', glow: 1 }, Laser: { lid: 'wide', pupil: '#ff2a1c', glow: 1 }, 'Green Lasers': { lid: 'wide', pupil: '#2bff4e', glow: 1 }
    };
    const MOUTHS = { Grin: 'grin', 'Lip Bite': 'grin', Toothpick: 'grin', Laughing: 'laugh', 'Grill Smile': 'grin', 'Rainbow Grill': 'grin', 'Ice Grill': 'grin', 'Gold Grill': 'grin' };
    const GRILLS = { 'Grill Smile': { c: '#cfd6df', metal: 0.8, rough: 0.25 }, 'Ice Grill': { c: '#9fe4ff', rough: 0.08, glow: 0.25 }, 'Gold Grill': { c: '#ffbe3a', metal: 0.75, rough: 0.28, glow: 0.05 }, 'Rainbow Grill': { rainbow: 1, glow: 0.12 } };

    function slug(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, '_'); }

    /* a whale's traits -> { piece: paints that differ from the usual } */
    function wardrobe(t) {
        const wear = { body: 0, eyes: {} };
        function add(name, paints) { if (name && file.pieces[name]) wear[name] = paints || wear[name] || 0; }

        const e = EYES[t.Eyes] || {};
        if (e.eye) wear.eyes.eye = { c: e.eye, rough: 0.25 };
        if (e.pupil) wear.eyes.pupil = { c: e.pupil, glow: e.glow ? 0.9 : 0.1, noInk: 1 };
        add('lid_' + (e.lid || 'half'));
        add(e.add);
        add(slug(t.Eyes || ''));                                       /* glasses and so on */
        if (wear.vr !== undefined || wear.turtle_glasses !== undefined) { delete wear.eyes; delete wear['lid_' + (e.lid || 'half')]; }

        const mouth = t.Mouth || '';
        add(MOUTHS[mouth] || 'mouth_line', GRILLS[mouth] && { teeth: Object.assign({ noInk: 1 }, GRILLS[mouth]) });
        if (/^Unshaved/.test(mouth)) add('stubble');
        add(slug(mouth.replace('Unshaved ', '')));

        add(slug(t.Hat || ''));
        add(slug(t.Fin || ''));
        add('blowhole');
        const ring = t['Blowhole Ring'] || '';
        if (/Stud|Hoop/.test(ring)) add(slug(ring.split(' ')[1]), /Gold/.test(ring) ? { ring: PAINT.trinket } : 0);
        else add(slug(ring));

        if (t.Skin === 'Lightning') add('bolts');
        if (t.Skin === 'Mega Bot') add('robot');

        const o = R.outfits.all[t.Outfit];
        if (o) {
            const list = o.wear.split(' ');
            list.forEach(function (n) {
                const under = /trousers|shorts/.test(n) && list.indexOf('skirt') >= 0;     /* worn under a coat: plain */
                add(n, { trim: { c: o.trim || o.top, rough: 0.75 }, cloth: under ? { c: o.under || '#4a3038', rough: 0.8 } : null });
            });
        }
        return wear;
    }

    /* ---------- one material for a whole whale ---------- */

    const blank = {};
    function clothPicture(name, size) {
        if (name) return R.outfits.picture(name, size);
        if (!blank.c) { blank.c = document.createElement('canvas'); blank.c.width = blank.c.height = 4; }
        return blank.c;
    }

    const textures = new Map();
    function texture(name, size) {
        const key = (name || '') + size;
        if (!textures.has(key)) {
            const t = new T3.CanvasTexture(clothPicture(name, size));
            t.flipY = false;
            t.colorSpace = T3.SRGBColorSpace;
            t.anisotropy = 4;
            textures.set(key, t);
        }
        return textures.get(key);
    }

    const VERTEX = 'attribute vec3 paint; attribute vec4 look; attribute vec4 tag; varying vec3 vPaint; varying vec4 vLook; varying vec2 vTag; varying vec3 vAt;\n';
    const FRAGMENT = `uniform float time; uniform float shine; varying vec3 vPaint; varying vec4 vLook; varying vec2 vTag; varying vec3 vAt; float clothK = 0.0;
        float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float noise3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
    `;
    const SPECIAL = [
        '',
        /* Trippy: rings of colour, drifting */
        `float near = 9.0, who = 0.0; vec3 q = vAt * 2.1; vec3 b = floor(q);
         for (int i = 0; i < 27; i++) { vec3 o = b + vec3(float(i % 3), float((i / 3) % 3), float(i / 9)) - 1.0; vec3 c = o + 0.25 + 0.5 * vec3(hash3(o), hash3(o + 7.0), hash3(o + 13.0)); float d = distance(q, c); if (d < near) { near = d; who = hash3(o + 3.0); } }
         float band = floor(near * 5.5 - time * 0.45 + who * 5.0); float h = fract(band * 0.381 + who);
         vec3 trip = h < 0.2 ? vec3(0.06, 0.32, 0.10) : h < 0.4 ? vec3(0.72, 0.05, 0.16) : h < 0.6 ? vec3(0.05, 0.22, 0.55) : h < 0.8 ? vec3(0.82, 0.62, 0.08) : vec3(0.34, 0.09, 0.50);
         base = mix(base, trip, vTag.x);`,
        /* Ice: frost patches and pale edges */
        `float frost = smoothstep(0.42, 0.72, noise3(vAt * 5.0) * 0.65 + noise3(vAt * 15.0) * 0.35);
         base = mix(base, mix(vec3(0.20, 0.52, 0.72), vec3(0.86, 0.96, 1.0), frost), vTag.x * 0.85);`,
        /* Mega Bot: panel lines */
        `vec3 g = abs(fract(vAt * vec3(3.1, 4.2, 3.1) + vec3(0.5, 0.15, 0.1)) - 0.5); float seam = smoothstep(0.030, 0.012, min(g.y, max(g.x, 0.0) + step(0.62, fract(floor(vAt.y * 4.2 + 0.15) * 0.5)) * 1.0));
         base = mix(base, vec3(0.015, 0.06, 0.14), vTag.x * seam * 0.8);`
    ];

    /* Metal is painted on: dark below, a bright band, a glint on top. It reads as
       gold from any angle, and unlike a real mirror it keeps the whale's shape clear.
       Then a soft bright rim, so whales stand out from the ground. */
    const METAL = `
        if (metalK > 0.01) {
            float k = normal.y * 0.62 + normal.x * 0.22 + 0.42 + 0.05 * sin(vAt.x * 9.0 + vAt.y * 7.0);
            float b = mix(0.50, 0.98, smoothstep(0.02, 0.34, k)) + 0.62 * smoothstep(0.40, 0.47, k) * smoothstep(0.64, 0.55, k) + 0.75 * smoothstep(0.80, 0.93, k);
            vec3 warm = mix(vec3(0.92, 0.62, 0.45), vec3(1.0), smoothstep(0.0, 0.4, k));
            outgoingLight = mix(outgoingLight, outgoingLight * b * warm + vec3(0.42, 0.37, 0.20) * smoothstep(1.1, 1.8, b), metalK);
        }
        float rim = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.2) * vLook.w * vLook.w;
        outgoingLight += vec3(0.86, 0.95, 1.0) * rim * 0.30 * (0.4 + 0.6 * saturate(normal.y));
    `;

    const materials = new Map();
    function material(outfit, kind, size) {
        const o = R.outfits.all[outfit], key = [outfit, kind, size].join();
        if (materials.has(key)) return materials.get(key);
        const m = new T3.MeshStandardMaterial({ map: texture(o ? outfit : '', size), envMapIntensity: 0.55 });
        m.defines.WHALE = kind;                                         /* a program per kind of skin, not per whale */
        m.onBeforeCompile = function (s) {
            s.uniforms.time = time;
            s.uniforms.shine = { value: o && o.shine ? 1 : 0 };
            s.vertexShader = s.vertexShader.replace('void main() {', VERTEX + 'void main() { vPaint = paint; vLook = look; vTag = tag.xy; vAt = position;');
            s.fragmentShader = s.fragmentShader
                .replace('void main() {', FRAGMENT + 'void main() {')
                .replace('#include <map_fragment>', 'vec4 tx = texture2D(map, vMapUv); clothK = tx.a * vTag.y; vec3 base = vPaint;\n' + SPECIAL[kind] + '\ndiffuseColor.rgb = mix(base, tx.rgb, clothK) * vLook.w;')
                .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vLook.y, mix(0.78, 0.42, shine), clothK);')
                .replace('#include <metalnessmap_fragment>', 'float metalK = mix(vLook.x, 0.75 * shine, clothK); float metalnessFactor = 0.25 * metalK;')
                .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vLook.z * 1.7 * (1.0 - clothK);')
                .replace('#include <opaque_fragment>', METAL + '#include <opaque_fragment>');
        };
        m.customProgramCacheKey = function () { return 'whale' + kind; };
        materials.set(key, m);
        return m;
    }

    let inkPaint = null;
    function outline() {
        if (inkPaint) return inkPaint;
        inkPaint = new T3.MeshBasicMaterial({ color: '#14131a', side: T3.BackSide });
        inkPaint.onBeforeCompile = function (s) {
            s.uniforms.ink = ink;
            s.vertexShader = s.vertexShader.replace('void main() {', 'uniform float ink; attribute vec4 tag;\nvoid main() {')
                .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normalize(normal) * ink * tag.z;')
                .replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position = projectionMatrix * vec4(mvPosition.xyz + normalize(mvPosition.xyz) * mix(0.045, 0.004, tag.w), 1.0);');
        };
        return inkPaint;
    }

    /* ---------- fusing the pieces ---------- */

    const tint = new T3.Color(), glow = new T3.Color('#fff3b0');

    /* skin that can't be seen under clothes is left out. Every bit of skin knows what hides it
       (tools/whale3d/build.py, in this same order). */
    const UNDER = ['long', 'short', 'tank', 'trousers', 'shorts', 'shoes'];

    function fuse(t) {
        const wear = wardrobe(t), skin = SKINS[t.Skin] || SKINS['Light Blue'];
        const worn = UNDER.reduce(function (bits, name, i) { return bits | (wear[name] === undefined ? 0 : 1 << i); }, 0);
        const list = [];
        let verts = 0, faces = 0;
        Object.keys(wear).forEach(function (name) {
            file.pieces[name].forEach(function (m) {
                list.push([m, (wear[name] || {})[m.paint], name]);
                verts += m.geometry.attributes.position.count;
                faces += m.geometry.index.count;
            });
        });
        const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), uv = new Float32Array(verts * 2), paint = new Float32Array(verts * 3);
        const look = new Uint8Array(verts * 4), tag = new Uint8Array(verts * 4), si = new Uint8Array(verts * 4), sw = new Float32Array(verts * 4);
        const idx = verts > 65535 ? new Uint32Array(faces) : new Uint16Array(faces);
        let v0 = 0, f0 = 0;
        list.forEach(function (entry) {
            const m = entry[0], a = m.geometry.attributes, n = a.position.count;
            const isSkin = m.paint === 'skin', isCloth = m.paint === 'cloth' && !entry[1];
            const p = isSkin || isCloth ? skin : entry[1] || PAINT[m.paint] || { c: '#cccccc' };
            tint.set(p.c || '#ffffff');
            for (let i = 0; i < n; i++) {
                const v = v0 + i;
                for (let k = 0; k < 3; k++) { pos[v * 3 + k] = a.position.getComponent(i, k); nor[v * 3 + k] = a.normal.getComponent(i, k); }
                if (a.uv) { uv[v * 2] = a.uv.getX(i); uv[v * 2 + 1] = a.uv.getY(i); }
                for (let k = 0; k < 4; k++) { si[v * 4 + k] = a.skinIndex.getComponent(i, k); sw[v * 4 + k] = a.skinWeight.getComponent(i, k); }
                let r = tint.r, g = tint.g, b = tint.b, shineOut = p.glow || 0;
                if (p.rainbow) { tint.setHSL(((pos[v * 3 + 2] - pos[v * 3] * 0.6) * 1.7 + 2.2) % 1, 0.85, 0.55); r = tint.r; g = tint.g; b = tint.b; }
                if (isSkin && t.Skin === 'Lightning') {                  /* the skin lights up near its bolts */
                    const z = a.color ? a.color.getY(i) : 0;
                    r += (glow.r - r) * z * 0.75; g += (glow.g - g) * z * 0.75; b += (glow.b - b) * z * 0.75;
                    shineOut += z * 0.35;
                }
                paint[v * 3] = r; paint[v * 3 + 1] = g; paint[v * 3 + 2] = b;
                look[v * 4] = 255 * (p.metal || 0);
                look[v * 4 + 1] = 255 * (p.rough === undefined ? 0.62 : p.rough);
                look[v * 4 + 2] = 255 * Math.min(1, shineOut);
                look[v * 4 + 3] = p.flat ? 0 : 255 * (a.color ? a.color.getX(i) : 1);
                tag[v * 4] = isSkin || isCloth ? 255 : 0;
                tag[v * 4 + 1] = isCloth ? 255 : 0;
                tag[v * 4 + 2] = p.noInk ? 0 : p.fine ? 140 : 255;
                tag[v * 4 + 3] = p.fine ? 255 : 0;
            }
            const ix = m.geometry.index, skinny = worn && (entry[2] === 'body' || entry[2] === 'bolts');
            const hid = function (i) { return skinny && Math.round(a.uv.getX(i)) & worn; };
            for (let i = 0; i < ix.count; i += 3) {
                const p0 = ix.getX(i), p1 = ix.getX(i + 1), p2 = ix.getX(i + 2);
                if (hid(p0) && hid(p1) && hid(p2)) continue;
                idx[f0++] = p0 + v0; idx[f0++] = p1 + v0; idx[f0++] = p2 + v0;
            }
            v0 += n;
        });
        const g = new T3.BufferGeometry();
        const set = function (name, array, size, norm) { g.setAttribute(name, new T3.BufferAttribute(array, size, !!norm)); };
        set('position', pos, 3); set('normal', nor, 3); set('uv', uv, 2); set('paint', paint, 3);
        set('look', look, 4, true); set('tag', tag, 4, true); set('skinIndex', si, 4); set('skinWeight', sw, 4);
        g.setIndex(new T3.BufferAttribute(idx.slice(0, f0), 1));
        g.boundingSphere = new T3.Sphere(new T3.Vector3(0, 1.1, 0), 2.2);       /* roomy: it moves */
        return g;
    }

    /* ---------- the model file ---------- */

    function load(url, onProgress) {
        if (loading) return loading;
        loading = new Promise(function (ok, bad) {
            const l = new T3.GLTFLoader();
            l.setMeshoptDecoder(T3.MeshoptDecoder);
            l.load(url || 'models/whale.glb', ok, onProgress, bad);
        }).then(function (gltf) {
            const pieces = {}, meshes = [];
            gltf.scene.traverse(function (m) { if (m.isSkinnedMesh) meshes.push(m); });
            meshes.forEach(function (m) {
                const name = m.name.split('__');
                m.paint = name[1].replace(/\d{3}$/, '').replace(/_\d+$/, '');
                (pieces[name[0]] = pieces[name[0]] || []).push(m);
            });
            const s = meshes[0].skeleton, holder = meshes[0].parent;
            meshes.forEach(function (m) { m.parent.remove(m); });
            const clips = {};
            gltf.animations.forEach(function (c) { clips[c.name] = c; });
            file = { pieces: pieces, rig: gltf.scene, holder: holder.name, bones: s.bones.map(function (b) { return b.name; }), inverses: s.boneInverses, clips: clips };
            return file;
        });
        loading.catch(function () { loading = null; });                  /* worth another try */
        return loading;
    }

    /* opts: { size: how sharp the clothes are (512), outline: false to leave it off } */
    function make(id, opts) {
        opts = opts || {};
        const t = opts.traits || R.traits.of(id), g = fuse(t);
        const rig = T3.cloneRig(file.rig), bones = {};
        rig.traverse(function (o) { if (o.isBone) bones[o.name] = o; });
        const skeleton = new T3.Skeleton(file.bones.map(function (n) { return bones[n]; }), file.inverses);
        const holder = rig.getObjectByName(file.holder) || rig;
        const kind = (SKINS[t.Skin] || {}).kind || 0;
        const parts = [new T3.SkinnedMesh(g, material(t.Outfit, kind, opts.size || 512))];
        if (opts.outline !== false) parts.push(new T3.SkinnedMesh(g, outline()));
        parts.forEach(function (m, i) {
            holder.add(m);
            m.bind(skeleton, new T3.Matrix4());
            m.castShadow = m.receiveShadow = i === 0;
        });
        const mixer = new T3.AnimationMixer(rig);
        const out = {
            id: id, root: new T3.Group(), body: parts[0], mixer: mixer, traits: t, now: '',
            triangles: g.index.count / 3,
            play: function (name, fade) {
                if (name === 'idle' && (t.Fin === 'Trident' || t.Fin === 'Staff') && file.clips.hold) name = 'hold';
                if (out.now === name || !file.clips[name]) return;
                const next = mixer.clipAction(file.clips[name]).reset().play();
                if (out.now) mixer.clipAction(file.clips[out.now]).crossFadeTo(next, fade === undefined ? 0.2 : fade, false);
                out.now = name;
            },
            update: function (dt) { mixer.update(dt); },
            dispose: function () { mixer.stopAllAction(); g.dispose(); skeleton.dispose(); if (out.root.parent) out.root.parent.remove(out.root); }
        };
        out.root.add(rig);
        return out;
    }

    R.whale3d = { load: load, make: make, time: time, ink: ink, pieces: function () { return Object.keys(file.pieces); } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
