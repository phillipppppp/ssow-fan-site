/* ============================================================
   Whale Royale — the lobby: your whale on its platform, slowly
   turning, with the sea behind it.

       Royale.lobby.setup({ canvas, stages, progress })   false if this device can't do 3D
       Royale.lobby.whale(5271)        who stands there
       Royale.lobby.run(true / false)  only draws while it's on screen
       Royale.lobby.renderer()         its WebGL renderer, which the match borrows

   A stage is an empty element: the whale is drawn over whichever one
   is showing, as big as it allows.
   ============================================================ */

(function (root) {
    'use strict';
    const R = root.Royale = root.Royale || {};
    const T3 = root.THREE;

    const TALL = 2.72;                   /* room for a whale and its hat */
    let els, gl, scene, camera, table, whale = null, want = null, on = false, last = 0, spin = 0.5, held = null, grow = 1, low = false;

    /* scenery fills the screen, so it gets the cheap kind of shading; only the whale gets the good kind */
    function flat(c) { return new T3.MeshLambertMaterial({ color: c }); }

    function build() {
        scene = new T3.Scene();
        scene.background = new T3.Color('#8fd3dc');
        scene.fog = new T3.Fog('#8fd3dc', 22, 60);
        const env = new T3.PMREMGenerator(gl);
        scene.environment = env.fromScene(new T3.RoomEnvironment(), 0.03).texture;
        scene.environmentIntensity = 0.6;
        env.dispose();
        camera = new T3.PerspectiveCamera(26, 1, 0.1, 120);

        scene.add(new T3.HemisphereLight('#dff3ff', '#e6bf86', 1.35));
        const sun = new T3.DirectionalLight('#fff1d6', 2.9);
        sun.position.set(-4, 9, 6);
        sun.castShadow = true;
        sun.shadow.mapSize.set(1024, 1024);
        Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, far: 30 });
        sun.shadow.bias = -0.0006;
        sun.shadow.normalBias = 0.025;
        const back = new T3.DirectionalLight('#9fd8ff', 0.8);
        back.position.set(5, 4, -6);
        scene.add(sun, back);

        const sea = new T3.Mesh(new T3.CircleGeometry(70, 40), flat('#45b4c6'));
        sea.rotation.x = -Math.PI / 2;
        sea.position.y = -0.62;
        sea.receiveShadow = true;
        scene.add(sea);
        [['#7fd6d0', 7.6, -0.60], ['#e9fbf6', 6.5, -0.585], ['#f2d9a0', 6.2, -0.57]].forEach(function (a) {       /* shallows, foam, beach */
            const m = new T3.Mesh(new T3.CircleGeometry(a[1], 48), flat(a[0]));
            m.rotation.x = -Math.PI / 2;
            m.position.y = a[2];
            m.scale.y = 0.72;
            m.receiveShadow = true;
            scene.add(m);
        });

        table = new T3.Group();
        [[1.28, 1.42, 0.36, '#c79a64', -0.24], [1.18, 1.22, 0.10, '#f4b740', -0.05], [1.06, 1.06, 0.03, '#f6e2b3', -0.002]].forEach(function (a) {
            const m = new T3.Mesh(new T3.CylinderGeometry(a[0], a[1], a[2], 40), flat(a[3]));
            m.position.y = a[4] - 0.015;
            m.castShadow = m.receiveShadow = true;
            table.add(m);
        });
        scene.add(table);
    }

    /* the beach around the platform: Kenney's Pirate Kit */
    function decorate() {
        const l = new T3.GLTFLoader();
        l.setMeshoptDecoder(T3.MeshoptDecoder);
        l.load('models/props.glb', function (file) {
            let plain = null;
            file.scene.traverse(function (m) { if (m.isMesh) m.material = plain = plain || new T3.MeshLambertMaterial({ map: m.material.map }); });
            [['palm_detailed_bend', -3.5, -2.2, 0.82, 0.4], ['palm_detailed_straight', 3.4, -2.7, 0.86, 1], ['barrel', 2.35, -1.5, 0.62, 0], ['barrel', 3.0, -1.2, 0.62, 1], ['crate', -2.3, -1.75, 0.8, 0.5], ['chest', -2.6, 0.5, 0.62, 0.9], ['rocks_sand_a', 4.9, -2.2, 0.28, 0], ['grass_plant', -4.2, -1.1, 0.9, 0], ['grass_plant', 2.2, 0.9, 0.8, 2]].forEach(function (a) {
                const found = file.scene.getObjectByName(a[0]);
                if (!found) return;
                const o = new T3.Group();
                o.add(found.clone());
                o.traverse(function (m) { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
                o.position.set(a[1], -0.57, a[2]);
                o.scale.setScalar(a[3]);
                o.rotation.y = a[4];
                scene.add(o);
            });
        });
    }

    function size() {
        const w = window.innerWidth, h = window.innerHeight;
        const shown = els.stages.find(function (e) { return e.offsetWidth && e.offsetHeight; }), s = shown ? shown.getBoundingClientRect() : { width: 0 };
        gl.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio || 1, 2));
        gl.setSize(w, h, false);
        R.whale3d.ink.value = 0.0135;                               /* the match draws them further off, with thicker ink */
        if (gl.shadowMap.enabled !== !low) {                         /* ...and may have turned the shadows off */
            gl.shadowMap.enabled = !low;
            scene.traverse(function (m) { if (m.material) [].concat(m.material).forEach(function (x) { x.needsUpdate = true; }); });
        }
        if (!s.width || !s.height) return;
        /* far enough back for the whale to fit the stage, then slide the view so it lands there */
        const fit = Math.min(s.height / TALL, s.width / 2.5);
        const away = h / fit / 2 / Math.tan(camera.fov * Math.PI / 360);
        camera.aspect = w / h;
        camera.position.set(0, 0.86 + away * 0.17, away);
        camera.lookAt(0, 0.86, 0);
        camera.setViewOffset(w, h, w / 2 - (s.left + s.width / 2), h / 2 - (s.top + s.height / 2), w, h);
    }

    function swap(id) {
        const next = R.whale3d.make(id, { size: low ? 512 : 1024 });
        if (whale) whale.dispose();
        whale = next;
        grow = 0.82;
        table.add(whale.root);
        whale.play('idle', 0);
    }

    function frame(now) {
        if (!on) return;
        requestAnimationFrame(frame);
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        R.whale3d.time.value += dt;
        if (!held) spin += dt * 0.28;
        table.rotation.y = spin;
        if (whale) {
            grow += (1 - grow) * Math.min(1, dt * 9);
            whale.root.scale.setScalar(grow);
            whale.update(dt);
        }
        gl.render(scene, camera);
    }

    function setup(parts) {
        els = parts;
        low = !!parts.low;
        if (!T3) return false;
        try {
            gl = new T3.WebGLRenderer({ canvas: els.canvas, antialias: !low, powerPreference: 'high-performance' });
        } catch (e) {
            return false;
        }
        gl.toneMapping = T3.NeutralToneMapping;
        gl.toneMappingExposure = 0.95;
        gl.shadowMap.enabled = !low;
        gl.shadowMap.type = T3.PCFShadowMap;
        build();
        size();
        decorate();
        window.addEventListener('resize', function () { if (on) size(); });
        /* drag to turn the whale yourself */
        els.stages.forEach(function (st) {
            st.addEventListener('pointerdown', function (e) { held = { x: e.clientX, spin: spin }; st.setPointerCapture(e.pointerId); });
            st.addEventListener('pointermove', function (e) { if (held) spin = held.spin + (e.clientX - held.x) * 0.011; });
            ['pointerup', 'pointercancel'].forEach(function (n) { st.addEventListener(n, function () { held = null; }); });
        });
        R.whale3d.load('models/whale' + (low ? '-low' : '') + '.glb', function (e) {
            if (e.total) els.progress.value = e.loaded / e.total;
        }).then(function () {
            els.progress.hidden = true;
            if (want !== null) swap(want);
            els.ready();
        }, function () {
            els.progress.hidden = true;                              /* the menus still work without it */
        });
        return true;
    }

    R.lobby = {
        setup: setup,
        size: function () { if (gl && on) size(); },
        renderer: function () { return gl; },
        whale: function (id) {
            if (want === id) return;
            want = id;
            if (gl && els.progress.hidden) swap(id);
        },
        run: function (yes) {
            if (!gl || on === !!yes) return;
            on = !!yes;
            last = performance.now();
            if (on) { size(); requestAnimationFrame(frame); }
        },
        /* for tests */
        peek: function () { return { on: on, id: whale && whale.id, triangles: whale && whale.triangles, low: low, spin: spin, calls: gl && gl.info.render.calls }; }
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);
