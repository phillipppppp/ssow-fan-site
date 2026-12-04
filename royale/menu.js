/* ============================================================
   Whale Royale — the screens: title, choose your whale, how to
   play, settings, loading, pause. Starts everything up.
   ============================================================ */

(function (root) {
    'use strict';
    const R = root.Royale;
    const D = R.data;
    const $ = function (id) { return document.getElementById(id); };

    const WHALE = 'ssow-royale-whale';          /* the whale you last picked */
    const OPTIONS = 'ssow-royale-settings';
    const WALLET = 'ssow-lounge-wallet';        /* shared with the Cigar Lounge: paste it once */

    function read(k, other) { try { return JSON.parse(localStorage.getItem(k)) || other; } catch (e) { return other; } }
    function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* fine */ } }

    let me = read(WHALE, null);                 /* { id, image, guest } */
    let pod = null;                             /* the other whales, loading since the title screen */
    let at = 'title', start = 0;
    let solid = false;                          /* can this device show the 3D lobby? */

    /* ---------- moving between screens ---------- */

    function show(name) {
        at = name;
        document.querySelectorAll('[data-screen]').forEach(function (s) { s.hidden = s.dataset.screen !== name; });
        const playing = name === 'match' || name === 'paused';
        $('hud').hidden = !playing;
        document.body.classList.toggle('is-playing', name === 'match');
        document.body.classList.toggle('is-lobby', solid && !playing);
        R.lobby.run(solid && !playing);
        R.lobby.size();
        const h = document.querySelector('[data-screen="' + name + '"] h2');
        if (h) h.focus({ preventScroll: true });
        if (name === 'choose' && $('wallet').value && !$('mine').children.length) findWhales();
    }

    /* ---------- your whale ---------- */

    function choose(w) {
        me = w;
        write(WHALE, w);
        mark();
    }

    function mark() {
        document.querySelectorAll('.Pick').forEach(function (b) { b.setAttribute('aria-pressed', String(!!me && Number(b.dataset.id) === me.id)); });
        $('choosePlay').disabled = !me;
        $('choosePlay').textContent = me ? 'Play as #' + me.id : 'Pick a whale';
        $('titleMe').hidden = !me;
        $('titleMe').textContent = me ? '#' + me.id : '';
        R.lobby.whale(me ? me.id : D.guests[0]);
        soon();
        if (me) R.whales.load(me);              /* ready for Play */
    }

    /* traits that don't have a 3D model yet */
    function soon() {
        const list = me ? R.whale3d.missing(me.id) : [];
        $('soon').hidden = !list.length;
        $('soon').textContent = 'Coming soon: ' + list.join(', ');
    }

    function copy(s) {
        const c = document.createElement('canvas');
        c.width = s.img.width;
        c.height = s.img.height;
        c.getContext('2d').drawImage(s.img, 0, 0);
        return c;
    }

    function pick(w) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'Pick';
        b.dataset.id = w.id;
        b.setAttribute('aria-label', 'Whale #' + w.id);
        const img = document.createElement('img');
        img.alt = '';
        img.loading = 'lazy';
        img.width = img.height = 96;
        function fill() {
            if (!w.image) return;
            img.crossOrigin = 'anonymous';      /* so the game can reuse this very download */
            img.onerror = function () { img.onerror = null; img.removeAttribute('crossorigin'); img.src = w.image; };
            img.src = w.image;
            b.prepend(img);
        }
        fill();
        b.need = !w.image && function () { R.whales.picture(w.id).then(function (u) { w.image = u; fill(); }); };
        const tag = document.createElement('span');
        tag.textContent = '#' + w.id;
        b.appendChild(tag);
        b.addEventListener('click', function () { choose(w); });
        return b;
    }

    /* pictures that aren't known yet are looked up when you scroll to them */
    const seen = new IntersectionObserver(function (list) {
        list.forEach(function (e) { if (e.isIntersecting) { seen.unobserve(e.target); e.target.need(); } });
    }, { rootMargin: '120px' });

    function say(text, kind) {
        $('walletStatus').textContent = text;
        $('walletStatus').className = 'Wallet-note' + (kind ? ' is-' + kind : '');
    }

    async function findWhales() {
        const address = $('wallet').value.trim();
        if (!/^0x[0-9a-fA-F]{40}$/.test(address)) {
            say('That doesn’t look like a wallet address: it starts with 0x, then 40 letters and numbers.', 'error');
            return;
        }
        $('walletLoad').disabled = true;
        say('Looking for your whales…');
        try {
            const list = await R.whales.inWallet(address);
            write(WALLET, address);
            $('mine').replaceChildren.apply($('mine'), list.map(pick));
            $('mineBox').hidden = !list.length;
            Array.from($('mine').children).forEach(function (b) { if (b.need) seen.observe(b); });
            if (list.length) say(list.length === 1 ? 'Found 1 whale.' : 'Found ' + list.length + ' whales.', 'ok');
            else say('No SSoW whales in that wallet. Pick a guest whale below.');
            /* sold it? then it isn't yours to swim as any more */
            if (list.complete && me && !me.guest && !list.some(function (w) { return w.id === me.id; })) { me = null; write(WHALE, null); }
            mark();
        } catch (e) {
            say('Couldn’t load your whales (' + e.message + '). Try again in a minute, or pick a guest whale.', 'error');
        } finally {
            $('walletLoad').disabled = false;
        }
    }

    /* ---------- into the water ---------- */

    async function play() {
        if (!me) { show('choose'); return; }
        const mine = ++start;                   /* a later Play or Cancel makes this one stale */
        const all = pod || newPod();
        show('loading');
        $('crowd').replaceChildren();
        const shown = new Set();
        let hero = null;
        R.whales.load(me).then(function (s) {
            if (mine !== start) return;
            hero = { id: me.id, sprite: s };
            $('crowd').prepend(copy(s));
        });
        const progress = function () {
            all.whales.forEach(function (w) {
                if (w.sprite && !shown.has(w.id) && w.id !== me.id && shown.size < D.match.players - 1) { shown.add(w.id); $('crowd').appendChild(copy(w.sprite)); }
            });
            const n = shown.size + (hero ? 1 : 0);
            $('progress').value = n;
            $('loadingText').textContent = n + ' of ' + D.match.players + ' whales ready';
        };
        progress();
        const timer = setInterval(progress, 120);
        const got = await Promise.all([
            R.whales.load(me),
            all.ready,
            Promise.race([document.fonts ? document.fonts.load('400 34px "Lilita One"') : null, new Promise(function (r) { setTimeout(r, 2500); })]).catch(function () { /* another font will do */ })
        ]);
        clearInterval(timer);
        if (mine !== start) return;
        hero = { id: me.id, sprite: got[0] };
        const others = all.whales.filter(function (w) { return w.id !== me.id; }).slice(0, D.match.players - 1);
        R.game.play({ me: hero, others: others });
        pod = null;                             /* new opponents next time */
        show('match');
        tip();
    }

    function newPod() { pod = R.whales.pod(); return pod; }

    function leave() {
        start++;
        if (!pod) newPod();
        if (solid) R.game.stop(); else R.game.watch(pod);
        show('title');
    }

    function tip() {
        const el = $('tip');
        el.textContent = document.body.classList.contains('is-touch')
            ? 'Left thumb swims, right thumb aims'
            : 'WASD to swim, mouse to aim';
        if (document.body.classList.contains('is-touch') && options.swap) el.textContent = 'Right thumb swims, left thumb aims';
        el.classList.remove('is-gone');
        setTimeout(function () { el.classList.add('is-gone'); }, 5000);
    }

    function pause() { if (at === 'match') { R.game.pause(true); show('paused'); } }
    function resume() { R.game.pause(false); show('match'); }

    /* ---------- settings ---------- */

    const options = Object.assign({ quality: 'auto', swap: false, fps: false }, read(OPTIONS, {}));

    function apply() {
        R.game.quality(options.quality);
        R.input.swap(options.swap);
        document.body.classList.toggle('is-swapped', options.swap);
        $('fps').hidden = !options.fps;
        write(OPTIONS, options);
    }

    [['setQuality', 'quality', 'value'], ['setSwap', 'swap', 'checked'], ['setFps', 'fps', 'checked']].forEach(function (s) {
        const el = $(s[0]);
        el[s[2]] = options[s[1]];
        el.addEventListener('change', function () { options[s[1]] = el[s[2]]; apply(); });
    });

    /* ---------- starting up ---------- */

    const touch = window.matchMedia('(pointer: coarse)');
    document.body.classList.toggle('is-touch', touch.matches);
    /* a laptop with a touch screen: follow whichever is used */
    window.addEventListener('pointerdown', function (e) { document.body.classList.toggle('is-touch', e.pointerType !== 'mouse'); }, true);

    R.game.setup({ canvas: $('sea'), mini: $('minimap'), fps: $('fps') });
    R.input.attach($('sea'), { move: $('stickMove'), aim: $('stickAim') });
    apply();

    document.addEventListener('click', function (e) {
        const b = e.target.closest('[data-go], [data-do]');
        if (!b) return;
        if (b.dataset.go) show(b.dataset.go);
        else ({ play: play, leave: leave, resume: resume })[b.dataset.do]();
    });
    $('pause').addEventListener('click', pause);
    $('walletForm').addEventListener('submit', function (e) { e.preventDefault(); findWhales(); });
    window.addEventListener('keydown', function (e) {
        if (e.code !== 'Escape') return;
        if (at === 'match') pause();
        else if (at === 'paused') resume();
        else if (at === 'loading') leave();
        else if (at !== 'title') show('title');
    });
    document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); });
    /* phones: no pinch-zoom or long-press menu in the middle of a match */
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
    $('sea').addEventListener('contextmenu', function (e) { e.preventDefault(); });

    $('guests').replaceChildren.apply($('guests'), D.guests.map(function (id) { return pick(R.whales.guest(id)); }));
    $('wallet').value = read(WALLET, '');
    newPod();
    const weak = navigator.deviceMemory <= 3 || (touch.matches && navigator.hardwareConcurrency <= 4);
    solid = R.lobby.setup({
        canvas: $('lobby'), progress: $('lobbyLoad'), ready: soon, stages: Array.from(document.querySelectorAll('.Stage')),
        low: options.quality === 'fast' || (options.quality === 'auto' && weak)
    });
    if (!solid) { $('lobbyLoad').hidden = true; R.game.watch(pod); }
    mark();
    show('title');
})(typeof globalThis !== 'undefined' ? globalThis : this);
