/* ============================================================
   Whale Royale — the 3D whales.

       await Royale.whale3d.load()
       const w = Royale.whale3d.make(5271)     // dressed from its traits
       scene.add(w.root); w.play('idle'); w.update(seconds); w.dispose()

   One model file holds the body and everything a whale can wear.
   make() picks the pieces this whale needs and fuses them into a
   single mesh, so each whale costs one draw plus its ink outline.
   Which pieces a trait is made of is in wardrobe.js.
   ============================================================ */

(function (root) {
    'use strict';
    const R = root.Royale = root.Royale || {};
    const T3 = root.THREE;

    const time = { value: 0 };
    const ink = { value: 0.0135 };
    const SKINS = R.wardrobe.skins, PAINT = R.wardrobe.paint;
    let file = null, loading = null;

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
        vec3 trippy(float h) { return h < 0.2 ? vec3(0.08, 0.20, 0.04) : h < 0.36 ? vec3(0.66, 0.05, 0.17) : h < 0.52 ? vec3(0.02, 0.15, 0.34) : h < 0.68 ? vec3(0.30, 0.03, 0.08) : h < 0.82 ? vec3(0.01, 0.25, 0.42) : h < 0.93 ? vec3(0.20, 0.51, 0.65) : vec3(0.78, 0.66, 0.08); }
        float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float noise3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
    `;
    const SPECIAL = [
        '',
        /* Trippy: rings of colour, drifting */
        `float near = 9.0, who = 0.0; vec3 q = vAt * 2.1; vec3 b = floor(q);
         for (int i = 0; i < 27; i++) { vec3 o = b + vec3(float(i % 3), float((i / 3) % 3), float(i / 9)) - 1.0; vec3 c = o + 0.25 + 0.5 * vec3(hash3(o), hash3(o + 7.0), hash3(o + 13.0)); float d = distance(q, c); if (d < near) { near = d; who = hash3(o + 3.0); } }
         float ring = near * 5.5 - time * 0.45 + who * 5.0, band = floor(ring);
         base = mix(base, mix(trippy(fract(band * 0.381 + who)), trippy(fract((band + 1.0) * 0.381 + who)), smoothstep(0.72, 1.0, ring - band)), vTag.x);`,
        /* Ice: frost patches and pale edges */
        `float frost = smoothstep(0.42, 0.72, noise3(vAt * 5.0) * 0.65 + noise3(vAt * 15.0) * 0.35);
         base = mix(base, mix(vec3(0.085, 0.36, 0.48), vec3(0.42, 0.74, 0.82), frost), vTag.x * 0.85);
         base += vTag.x * 0.95 * pow(1.0 - saturate(dot(normalize(vViewPosition), normalize(vNormal))), 2.2);`,
        /* Mega Bot: panel lines */
        `vec3 g = abs(fract(vAt * vec3(3.1, 4.2, 3.1) + vec3(0.5, 0.15, 0.1)) - 0.5); float seam = smoothstep(0.030, 0.012, min(g.y, max(g.x, 0.0) + step(0.62, fract(floor(vAt.y * 4.2 + 0.15) * 0.5)) * 1.0));
         base = mix(base, vec3(0.015, 0.06, 0.14), vTag.x * seam * 0.8);`
    ];

    /* A whale in full light has exactly the colours of its picture, and in the shade they darken the way
       they do there, whatever the scene's lights are like.
       Metal is painted on: dark below, a bright band, a glint on top. It reads as
       gold from any angle, and unlike a real mirror it keeps the whale's shape clear.
       Then a soft bright rim, so whales stand out from the ground. */
    const METAL = `
        vec3 lit = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(diffuseColor.rgb, vec3(0.004));
        float bright = dot(lit, vec3(0.3, 0.6, 0.1));
        outgoingLight = diffuseColor.rgb * mix(vec3(1.0), lit / max(bright, 0.01), 0.18) * 1.12 * (1.0 - exp(-1.25 * bright)) + totalSpecular * 0.55 + totalEmissiveRadiance;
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
        const m = new T3.MeshStandardMaterial({ map: texture(o ? outfit : '', size), envMapIntensity: 0.55, toneMapped: false });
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
                .replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position = projectionMatrix * vec4(mvPosition.xyz + normalize(mvPosition.xyz) * mix(0.045, 0.004, tag.w), 1.0);\n if (tag.z < 0.01) gl_Position = vec4(0.0, 0.0, 9.0, 1.0);');
        };
        return inkPaint;
    }

    /* see-through things: clear in the middle, stronger at the edges, with a glint */
    let glassPaint = null;
    function glass() {
        if (glassPaint) return glassPaint;
        glassPaint = new T3.MeshLambertMaterial({ transparent: true, depthWrite: false, toneMapped: false });
        glassPaint.onBeforeCompile = function (s) {
            s.vertexShader = s.vertexShader.replace('void main() {', VERTEX + 'void main() { vPaint = paint; vLook = look; vTag = tag.xy; vAt = position;');
            s.fragmentShader = s.fragmentShader
                .replace('void main() {', 'varying vec3 vPaint; varying vec4 vLook; void main() {')
                .replace('#include <opaque_fragment>', `float edge = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.5), glint = smoothstep(0.86, 0.93, dot(normal, normalize(vec3(-0.45, 0.62, 0.64))));
                    outgoingLight = mix(vPaint, vec3(1.0), glint * 0.7 + vLook.z * edge * 0.5);
                    float ink = vLook.x * smoothstep(0.70, 0.82, 1.0 - abs(dot(normalize(vViewPosition), normal)));
                    outgoingLight = mix(outgoingLight, vec3(0.006), ink);
                    diffuseColor.a = min(1.0, max(vLook.w + edge * 0.6 + glint * 0.5, ink));
                    #include <opaque_fragment>`);
        };
        return glassPaint;
    }

    /* ---------- fusing the pieces ---------- */

    const tint = new T3.Color(), glow = new T3.Color('#fff3b0'), amber = new T3.Color('#eca83a');

    /* a colour that changes with height */
    const other = new T3.Color();
    function fade(steps, y) {
        let k = 1;
        while (k < steps.length - 1 && y > steps[k][0]) k++;
        const a = steps[k - 1], b = steps[k];
        tint.set(a[1]).lerp(other.set(b[1]), Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0]))));
    }

    /* skin that can't be seen under clothes is left out. Every bit of skin knows what hides it
       (tools/whale3d/build.py, in this same order). */
    const UNDER = ['long', 'short', 'tank', 'trousers', 'shorts', 'shoes'];
    function covered(wear) { return UNDER.reduce(function (bits, name, i) { return bits | (wear.some(function (w) { return w.piece === name; }) ? 1 << i : 0); }, 0); }

    /* a hat worn further back: turned round the middle of the head, degrees at a time */
    const HEAD = [1.55, 0.04];
    function tip(p, i, deg, about) {
        const o = about || HEAD, a = -deg * Math.PI / 180, y = p[i + 1] - o[0], z = p[i + 2] - o[1];
        p[i + 1] = o[0] + y * Math.cos(a) - z * Math.sin(a);
        p[i + 2] = o[1] + y * Math.sin(a) + z * Math.cos(a);
    }

    function fuse(t) {
        const wear = R.wardrobe.dress(t).filter(function (w) { return file.pieces[w.piece]; }), skin = SKINS[t.Skin] || SKINS['Light Blue'];
        const worn = covered(wear);
        const list = [];
        let verts = 0, faces = 0;
        wear.forEach(function (w) {
            file.pieces[w.piece].forEach(function (m) {
                list.push([m, (w.paint || {})[m.paint], w.piece, w.held, w.back]);
                verts += m.geometry.attributes.position.count;
                faces += m.geometry.index.count;
            });
        });
        const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), uv = new Float32Array(verts * 2), paint = new Float32Array(verts * 3);
        const look = new Uint8Array(verts * 4), tag = new Uint8Array(verts * 4), si = new Uint8Array(verts * 4), sw = new Float32Array(verts * 4);
        const idx = verts > 65535 ? new Uint32Array(faces) : new Uint16Array(faces), clear = [], held = [];
        let v0 = 0, f0 = 0;
        list.forEach(function (entry) {
            const m = entry[0], a = m.geometry.attributes, n = a.position.count;
            const isSkin = m.paint === 'skin', isCloth = m.paint === 'cloth' && !entry[1];
            const p = isSkin || isCloth ? skin : entry[1] || PAINT[m.paint] || { c: '#cccccc' };
            tint.set(p.c || '#ffffff');
            for (let i = 0; i < n; i++) {
                const v = v0 + i;
                for (let k = 0; k < 3; k++) { pos[v * 3 + k] = a.position.getComponent(i, k); nor[v * 3 + k] = a.normal.getComponent(i, k); }
                if (entry[4]) { tip(pos, v * 3, entry[4]); tip(nor, v * 3, entry[4], [0, 0]); }
                if (a.uv) { uv[v * 2] = a.uv.getX(i); uv[v * 2 + 1] = a.uv.getY(i); }
                for (let k = 0; k < 4; k++) { si[v * 4 + k] = a.skinIndex.getComponent(i, k); sw[v * 4 + k] = a.skinWeight.getComponent(i, k); }
                let r = tint.r, g = tint.g, b = tint.b, shineOut = p.glow || 0;
                if (p.fade) { fade(p.fade, pos[v * 3 + 1]); r = tint.r; g = tint.g; b = tint.b; }
                if (p.mix) { tint.set(p.mix[(i * 7 + (i >> 2) * 3) % p.mix.length]); r = tint.r; g = tint.g; b = tint.b; }
                if (p.rainbow) { tint.setHSL(((pos[v * 3 + 2] - pos[v * 3] * 0.6) * 1.7 + 2.2) % 1, 0.85, 0.55); r = tint.r; g = tint.g; b = tint.b; }
                if (isSkin && t.Skin === 'Lightning') {                  /* the skin lights up near its bolts, and its cheeks are amber */
                    const h = pos[v * 3 + 1] - 1.42, d = pos[v * 3 + 2] - 0.30, q = Math.exp(-(h * h + d * d) / 0.045) * 0.7;
                    r += (amber.r - r) * q; g += (amber.g - g) * q; b += (amber.b - b) * q;
                    const z = a.color ? Math.pow(a.color.getY(i), 3) * 0.6 : 0;
                    r += (glow.r - r) * z; g += (glow.g - g) * z; b += (glow.b - b) * z;
                    shineOut += z * 0.3;
                }
                paint[v * 3] = r; paint[v * 3 + 1] = g; paint[v * 3 + 2] = b;
                look[v * 4] = 255 * (p.metal || p.rim || 0);
                look[v * 4 + 1] = 255 * (p.rough === undefined ? 0.62 : p.rough);
                look[v * 4 + 2] = 255 * Math.min(1, shineOut);
                look[v * 4 + 3] = 255 * (p.glass || (p.flat ? 0 : a.color ? a.color.getX(i) : 1));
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
                if (p.glass || entry[3]) { (p.glass ? clear : held).push(p0 + v0, p1 + v0, p2 + v0); continue; }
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
        /* drawn apart: lenses and so on, after the rest; treasure, only when the hands are free to hold it */
        g.parts = [[clear, 'glass'], [held, 'held']].filter(function (p) { return p[0].length; }).map(function (p) {
            const s = new T3.BufferGeometry();
            Object.assign(s.attributes, g.attributes);
            s.setIndex(new T3.BufferAttribute(new Uint32Array(p[0]), 1));
            s.boundingSphere = g.boundingSphere;
            s.kind = p[1];
            return s;
        });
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
        const held = [];
        g.parts.forEach(function (s) {
            if (s.kind === 'glass') { parts.push(new T3.SkinnedMesh(s, glass())); return; }
            held.push(new T3.SkinnedMesh(s, parts[0].material));
            if (opts.outline !== false) held.push(new T3.SkinnedMesh(s, outline()));
        });
        parts.push.apply(parts, held);
        parts.forEach(function (m, i) {
            holder.add(m);
            m.bind(skeleton, new T3.Matrix4());
            m.castShadow = m.receiveShadow = i === 0;
        });
        const mixer = new T3.AnimationMixer(rig);
        let acting = [];
        const out = {
            id: id, root: new T3.Group(), body: parts[0], mixer: mixer, traits: t, now: '',
            triangles: g.parts.reduce(function (n, s) { return n + s.index.count; }, g.index.count) / 3,
            /* arms: take the arms from another clip, like running while holding a trident */
            play: function (name, fade, arms) {
                const stand = R.wardrobe.stand(t);
                if (name === 'idle' && file.clips[stand]) name = stand;
                if (arms === name || !file.clips[arms]) arms = '';
                held.forEach(function (m) { m.visible = name === 'carry' || arms === 'carry'; });
                const key = name + '+' + arms;
                if (out.now === key || !file.clips[name]) return;
                const f = fade === undefined ? 0.2 : fade;
                const next = arms ? [mixer.clipAction(part(name, false)), mixer.clipAction(part(arms, true))] : [mixer.clipAction(file.clips[name])];
                acting.forEach(function (a) { if (next.indexOf(a) < 0) a.fadeOut(f); });
                next.forEach(function (a) { if (acting.indexOf(a) < 0) a.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).fadeIn(f).play(); });
                acting = next;
                out.now = key;
            },
            /* how fast the legs go: 1 is the clip's own speed */
            pace: function (k) { acting[0] && acting[0].setEffectiveTimeScale(k); },
            update: function (dt) { mixer.update(dt); },
            dispose: function () { mixer.stopAllAction(); g.dispose(); g.parts.forEach(function (s) { s.dispose(); }); skeleton.dispose(); if (out.root.parent) out.root.parent.remove(out.root); }
        };
        out.root.add(rig);
        return out;
    }

    /* half a clip: only the arms, or everything but the arms */
    const ARMS = /(Shoulder|Arm|Hand)/;
    function part(name, arms) {
        const key = name + (arms ? '|arms' : '|rest');
        file.parts = file.parts || {};
        if (!file.parts[key]) {
            const c = file.clips[name];
            file.parts[key] = new T3.AnimationClip(key, c.duration, c.tracks.filter(function (k) { return ARMS.test(k.name.split('.')[0]) === arms; }));
        }
        return file.parts[key];
    }

    /* which of a whale's traits can't be shown yet */
    function missing(id) { return file ? R.wardrobe.missing(R.traits.of(id), function (n) { return !!file.pieces[n]; }) : []; }

    R.whale3d = { load: load, make: make, missing: missing, covered: covered, tip: tip, forget: function () { loading = file = null; }, time: time, ink: ink, file: function () { return file; } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
