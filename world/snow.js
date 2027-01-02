/* ============================================================
   Whale World — snowballs: pick up snow and throw it.

       const snow = WorldSnow.start({ scene, view, map, items, others, can, touch, keep, muted, hear });
       snow.may(yes, balls, holds, wait, open, pace)     the room: may you play, how many balls you have, are you still picking
                                       up, seconds until you may throw, can you be hit? pace: how quickly you may throw, see room.js
       snow.threw(whale, x, y)         somebody else throws a ball there
       snow.struck(whale, word, x, y, by)     the room: a ball that landed there has hit this whale; by: who threw it, or null
       snow.tell(text)                 a short line for a moment, also about something else
       snow.setting()                  the line for your profile: may snowballs hit you? null while there is no snow
       snow.step(past)                 one moment later
       snow.leave()                    you are out of town

   can(): may you do something in the town right now? The balls lie in
   the first slot of items.js. Hold E, or the round button on a phone,
   while you stand on snow; then click or tap where the ball has to go.

   There are snowballs only when the room says so: never while the owner
   has them off. It counts the balls; what stands in the slot is our own
   guess until its answer comes. When the line breaks after that, you
   play alone and nobody else sees it, until you leave the town. Only the room says who is hit: then a word pops up
   above that whale, over its name and never on it.

   hear(name, x, y, loud): plays one of our sounds there on the map.

   This file and snow.css come after the town, like items.js. Everything
   it draws goes through scene.over, see paint() in draw.js.
   ============================================================ */

(function () {
    'use strict';

    const Zoom = window.WorldZoom;
    const MOST = 99, ONCE = 5, EVERY = 600;      /* like in the room: balls in the slot, with one handful, ms between two handfuls */
    const REACH = 220;                           /* art pixels */
    const HAND = 36, ARC = 26;                   /* art pixels: so high above the feet a ball leaves; so high it flies over that */
    const SHAKE = 300, WORD = 900;               /* ms: a whale that is hit shakes, and its word is there. SHAKE also in draw.js */
    const OFF = 'Snowballs can’t hit you right now, so you can’t throw any either. Want to join in? Turn it on in your profile.';
    const COLD = 'Brr, cold flippers!';
    const PUFF = 460, LIFT = 280, NOTE = 3200, BRIEF = 1300;       /* ms */
    const TAP = 350, STAYS = 14;                 /* a tap is no longer than so many ms, and moves no more than so many CSS pixels */

    /* the light comes from the upper left, the edge is a darker blue of the snow itself */
    const INK = { o: '#86a5c9', w: '#fbfdff', l: '#e8f1fa', m: '#cfe0f0', s: '#adc6e0' };
    const BALL = ['...ooo...', '..owwlo..', '.owwwllo.', 'owwwlllmo', 'owwlllmmo', 'olllllmso', '.ollmmso.', '..ommso..', '...ooo...'];
    const CRUMBS = ['#fbfdff', '#e8f1fa', '#cfe0f0', '#adc6e0'];
    const SHADE = '#5b78ab';

    /* the words of a hit, in the order of the room: [text, light, colour, edge: a darker shade of the same] */
    const WORDS = [['HIT!', '#ffd0b8', '#ff8f6b', '#93352c'], ['SPLAT!', '#d2f0ff', '#79c8f7', '#1f5a96'], ['BONK!', '#dcf7bd', '#94d86c', '#2f6b35'], ['POOF!', '#ecdaff', '#c9a2f2', '#5d3a8f'], ['WHALE SHOT!', '#fff0b4', '#ffce61', '#8a5a10']];
    /* seven rows from top to bottom */
    const FONT = {
        H: '#..# #..# #..# #### #..# #..# #..#',
        I: '### .#. .#. .#. .#. .#. ###',
        T: '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..',
        '!': '## ## ## ## ## .. ##',
        S: '.### #... #... .##. ...# ...# ###.',
        P: '###. #..# #..# ###. #... #... #...',
        L: '#... #... #... #... #... #... ####',
        A: '.##. #..# #..# #### #..# #..# #..#',
        B: '###. #..# #..# ###. #..# #..# ###.',
        O: '.##. #..# #..# #..# #..# #..# .##.',
        N: '#...# ##..# ##..# #.#.# #..## #..## #...#',
        K: '#..# #..# #.#. ##.. #.#. #..# #..#',
        F: '#### #... #... ###. #... #... #...',
        W: '#...# #...# #...# #.#.# #.#.# ##.## #...#',
        E: '#### #... #... ###. #... #... ####'
    };
    const drawn = {};
    /* a word as a small picture: 7 pixels high, with an edge all around */
    function word(n) {
        if (drawn[n]) return drawn[n];
        const w = WORDS[n], dots = [];
        let x = 1;
        Array.from(w[0]).forEach(function (c) {
            if (c === ' ') { x += 3; return; }
            const rows = FONT[c].split(' ');
            rows.forEach(function (row, y) { for (let i = 0; i < row.length; i++) if (row[i] === '#') dots.push([x + i, y + 1]); });
            x += rows[0].length + 3;
        });
        const p = Object.assign(document.createElement('canvas'), { width: x - 1, height: 10 }), to = p.getContext('2d');
        to.fillStyle = w[3];
        dots.forEach(function (d) { to.fillRect(d[0] - 1, d[1] - 1, 3, 4); });
        dots.forEach(function (d) { to.fillStyle = d[1] < 4 ? w[1] : w[2]; to.fillRect(d[0], d[1], 1, 1); });
        return drawn[n] = p;
    }

    /* What you hear is made beside the game, in snow-sound.js, once for this visit. Until it is there, or when it can't be made, it is quiet. */
    const sounds = {};
    function makeSounds() {
        try {
            const worker = new Worker('snow-sound.js');
            worker.onmessage = function (e) { if (e.data) sounds[e.data.name] = e.data.data; else worker.terminate(); };
            worker.onerror = function () { worker.terminate(); };
        } catch (e) { /* then without */ }
    }

    const WHERE = { right: [12, 0], left: [-12, 0], down: [8, 2], up: [-8, -2] };      /* the hand of a whale that looks there */

    /* where the ball lands: not farther than anybody can throw */
    function reach(from, to) {
        const dx = to.x - from.x, dy = to.y - from.y, far = Math.hypot(dx, dy), k = far > REACH ? REACH / far : 1;
        return { x: from.x + dx * k, y: from.y + dy * k };
    }
    const flight = function (far) { return 260 + far * 1.3; };
    const towards = function (dx, dy) { return Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down'; };

    function start(o) {
        makeSounds();
        const scene = o.scene, $ = function (id) { return document.getElementById(id); };
        let room = null;                         /* what the room said on this visit: may you play? null: nothing yet */
        let balls = 0, shown = 0;
        let held = null, picks = false, next = 0;        /* what holds: 'key' or 'finger'; picking up right now; when the next handful comes */
        /* so many quick throws, ms between them, ms between the slow ones after that, ms of rest until a quick one comes back */
        let pace = [1, EVERY, EVERY, EVERY], quick = 0, last = -MOST * EVERY, told = false;
        let tips = { pick: false, toss: false };
        let flying = [];                         /* { from, to, at, ms, lift } */
        let puffs = [];                          /* { x, y, at, size, seed } */
        let hits = [];                           /* { w, word, at } */
        let open = o.keep.get('snow-hits') !== 'no', ready = 0;      /* may snowballs hit you? from when on you may throw */

        /* ---------- on the page ---------- */

        const button = Object.assign(document.createElement('button'), { type: 'button', id: 'scoop', className: 'Scoop', title: 'Hold to pick up snow', hidden: true });
        button.setAttribute('aria-label', 'Hold to pick up snow');
        button.append(window.WorldItems.picture('snowball'));
        const note = Object.assign(document.createElement('p'), { id: 'snow-note', className: 'Snow-note', hidden: true });
        note.setAttribute('role', 'status');
        $('stick').after(button, note);
        const keys = document.querySelector('.Keys'), line = document.createElement('div');      /* in the list of all keys, while there are snowballs */
        if (keys) {
            const kbd = Object.assign(document.createElement('kbd'), { textContent: 'Hold E' }), dd = document.createElement('dd');
            dd.append(kbd);
            line.hidden = true;
            line.append(Object.assign(document.createElement('dt'), { textContent: 'Pick up snow' }), dd);
            keys.append(line);
        }
        let noteUntil = 0;
        function tell(text, now, ms) { note.textContent = text; note.hidden = false; noteUntil = now + (ms || Math.max(NOTE, text.length * 55)); if (text) $('hint').hidden = true; }
        function fill() { if (balls === shown) return; shown = balls; o.items.show(0, balls ? { kind: 'snowball', count: balls } : null); }

        /* ---------- may you, and where ---------- */

        const plays = function () { return !!scene.me && scene.snow && room === true; };
        const white = function () { const me = scene.me; return o.map().snowy(me.x, me.y); };

        function may(yes, n, holds, wait, is, how) {
            room = yes;
            if (how && how !== pace) { pace = how; quick = pace[0] - 1; told = false; }
            if (yes && wait !== undefined) ready = scene.now + wait * 1000;
            /* this browser remembers what you want, the room only for a while */
            if (yes && is !== undefined && is !== open) o.others.hits(open);
            if (picks && holds) return;
            if (picks) { picks = false; held = null; }
            balls = yes ? n : 0;
            fill();
        }

        function setting() {
            if (!plays()) return null;
            const box = Object.assign(document.createElement('input'), { type: 'checkbox', id: 'snow-hits', checked: open }), row = Object.assign(document.createElement('label'), { className: 'Check' });
            row.append(box, Object.assign(document.createElement('span'), { textContent: 'Snowballs can hit me' }));
            box.addEventListener('change', function () {
                open = box.checked;
                o.keep.set('snow-hits', open ? 'yes' : 'no');
                o.others.hits(open);                                         /* its answer says how long you wait now */
                tell(open ? 'Snowballs can hit you again. You can throw in a moment.' : OFF, scene.now);
            });
            return row;
        }

        /* ---------- picking up ---------- */

        function grab(what) {
            if (!plays() || !o.can()) return;
            held = what;
            const now = scene.now;
            if (balls >= MOST) tell('Your flippers are full. ' + MOST + ' is the most.', now);
            else if (!white()) tell('No snow here. Stand on the white ground.', now);
        }
        function letGo(what) { if (held === what || what === undefined) held = null; }
        function pick(now) {
            const me = scene.me, want = !!held && plays() && o.can() && me.move !== 'walk' && white() && balls < MOST;
            /* not before the next handful is due: every start and end is a message, and with too many the room closes the line */
            if (want && !picks && now >= next) { picks = true; next = now; o.others.scoop(true); }
            if (picks && want) while (now >= next && balls < MOST) {
                next += EVERY;
                balls = Math.min(MOST, balls + ONCE);
                const side = me.way === 'left' ? -1 : 1, y = me.y - (me.up || 0);
                puffs.push({ x: me.x + side * 17, y: y - 1, at: now, size: 0.55, seed: next });
                o.hear('scoop', me.x, me.y, 0.5);
                if (!scene.calm) flying.push({ from: { x: me.x + side * 17, y: y - 2, high: 0 }, to: { x: me.x + side * 9, y: y - 2, high: HAND - 8 }, at: now, ms: LIFT, lift: true });
                if (o.items.chosen() === null) o.items.choose(0);
                fill();
            }
            if (picks && (!want || balls >= MOST)) {
                picks = false;
                o.others.scoop(false);
                if (balls >= MOST) { held = null; tell('Your flippers are full. ' + MOST + ' is the most.', now); }
                else if (!tips.toss) tell(o.touch() ? 'Tap where you want to throw.' : 'Click where you want to throw.', now);
            }
        }

        /* ---------- throwing ---------- */

        /* may you throw now? Quickly while you have quick ones, then slowly */
        const warm = function (now) { return now - last >= pace[2] || now - last >= pace[1] && quick >= 1; };

        function toss(clientX, clientY) {
            const now = scene.now, me = scene.me, size = o.view().size, cam = o.view().cam;
            if (!plays() || o.items.chosen() !== 0) return;
            if (!open) { tell(OFF, now); return; }
            if (now < ready) { const s = Math.ceil((ready - now) / 1000); tell('You can throw in ' + s + (s === 1 ? ' second.' : ' seconds.'), now); return; }
            if (!balls) { tell(o.touch() ? 'No snowballs yet. Hold the round button on the snow.' : 'No snowballs yet. Hold E on the snow.', now); return; }
            if (!warm(now)) {
                /* once, when it gets slower, and not again before you have rested */
                if (now - last >= pace[1] && !told) { told = true; tell(COLD, now, BRIEF); }
                return;
            }
            if (now - last < pace[2]) quick--; else quick = Math.min(pace[0] - 1, quick + (now - last - pace[2]) / pace[3]);
            if (quick >= pace[0] / 2) told = false;
            last = now;
            if (picks) { picks = false; held = null; }
            const to = reach(me, { x: cam.x + (clientX - size.left) / size.css, y: cam.y + (clientY - size.top) / size.css });
            balls--;
            tips.toss = true;
            if (note.textContent !== COLD) note.hidden = true;
            me.way = towards(to.x - me.x, to.y - me.y);
            me.view = me.whale.turn(me.way, me.view);
            fill();
            rest(true);
            fly(me, to);
            o.others.toss(to.x, to.y);
        }
        let resting = false;
        function rest(yes) { if (resting === yes) return; resting = yes; const s = document.querySelector('.Slot'); if (s) s.classList.toggle('is-resting', yes); }
        function fly(w, to) {
            const from = WHERE[towards(to.x - w.x, to.y - w.y)], y = w.y - (w.up || 0);
            o.hear('throw', w.x, w.y, w === scene.me ? 0.34 : 0.26);
            flying.push({ from: { x: w.x + from[0], y: y + from[1], high: HAND }, to: { x: to.x, y: to.y, high: 0 }, at: scene.now, ms: flight(Math.hypot(to.x - w.x, to.y - w.y)) });
        }
        /* A tab nobody looks at stands still: there the balls would pile up and all fly at once when you come back */
        function threw(w, x, y) { if (!document.hidden && scene.snow && !(w.tag && o.muted && o.muted(w.tag.name))) fly(w, reach(w, { x: x, y: y })); }

        /* The ball is often still in the air when we hear of it: then it waits until the ball is there */
        function struck(w, n, x, y, by) {
            if (document.hidden || !scene.snow || !WORDS[n] || by && by !== scene.me && by.tag && o.muted && o.muted(by.tag.name)) return;
            const hit = { w: w, word: n }, far = function (b) { return b.lift || b.hit ? Infinity : Math.hypot(b.to.x - x, b.to.y - y); };
            const ball = flying.slice().sort(function (a, b) { return far(a) - far(b); })[0];
            if (ball && far(ball) < 30) ball.hit = hit; else bang(hit, x, y, scene.now);
        }
        function bang(hit, x, y, at) {
            puffs.push({ x: x, y: y, at: at, size: 1.7, seed: at + x });
            o.hear(hit.word === 4 ? 'shot' : 'hit', x, y, hit.w === scene.me ? 0.4 : 0.3);
            if (!scene.calm) hit.w.shook = at;
            hits = hits.filter(function (h) { return h.w !== hit.w; }).concat({ w: hit.w, word: hit.word, at: at });
        }

        /* ---------- keys, the mouse and fingers ---------- */

        window.addEventListener('keydown', function (e) { if (Zoom.letter(e, 'e')) grab('key'); });
        window.addEventListener('keyup', function (e) { if (String(e.key).toLowerCase() === 'e') letGo('key'); });
        window.addEventListener('blur', function () { letGo(); });
        document.addEventListener('visibilitychange', function () { if (document.hidden) letGo(); });
        button.addEventListener('pointerdown', function (e) { e.preventDefault(); button.setPointerCapture(e.pointerId); grab('finger'); });
        ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (what) { button.addEventListener(what, function () { letGo('finger'); }); });
        button.addEventListener('contextmenu', function (e) { e.preventDefault(); });

        /* A click that closes a menu or the chat is no throw: so we look before they do. Two fingers zoom. */
        let tap = null;
        const fingers = new Set();
        window.addEventListener('pointerdown', function (e) {
            if (e.target !== $('town')) return;
            const free = o.can() && !(o.touch() && !$('chat').hidden) && !document.querySelector('.Bar .Menu:not([hidden])');
            if (e.pointerType !== 'touch') { if (free && e.button === 0) toss(e.clientX, e.clientY); return; }
            fingers.add(e.pointerId);
            tap = free && fingers.size === 1 ? { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp } : null;
        }, true);
        window.addEventListener('pointerup', function (e) {
            fingers.delete(e.pointerId);
            if (!tap || tap.id !== e.pointerId) return;
            if (e.timeStamp - tap.at < TAP && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < STAYS && o.can()) toss(e.clientX, e.clientY);
            tap = null;
        });
        window.addEventListener('pointercancel', function (e) { fingers.delete(e.pointerId); if (tap && tap.id === e.pointerId) tap = null; });

        /* ---------- one moment ---------- */

        function step() {
            const now = scene.now, on = plays();
            if (scene.me) pick(now);
            if (warm(now)) rest(false);
            if (button.hidden === on) button.hidden = line.hidden = !on;
            if (on) button.classList.toggle('is-off', !white() || balls >= MOST);
            if (!note.hidden && now > noteUntil) note.hidden = true;
            if (on && !tips.pick && o.can() && white() && scene.me.move !== 'walk' && $('seen').hidden && $('hint').hidden) { tips.pick = true; if (!balls) tell(o.touch() ? 'Hold the round button to pick up snow.' : 'Hold E to pick up snow.', now); }
            flying = flying.filter(function (b) {
                if (now - b.at < b.ms) return true;
                if (b.hit) bang(b.hit, b.to.x, b.to.y, b.at + b.ms);
                else if (!b.lift) { puffs.push({ x: b.to.x, y: b.to.y, at: b.at + b.ms, size: 1, seed: b.at + b.to.x }); o.hear('land', b.to.x, b.to.y, 0.2); }
                return false;
            });
            puffs = puffs.filter(function (p) { return now - p.at < PUFF; });
            hits = hits.filter(function (h) { return now - h.at < WORD && scene.whales.includes(h.w); });
        }

        /* ---------- drawing ---------- */

        function ball(ctx, x, y) { BALL.forEach(function (row, j) { for (let i = 0; i < 9; i++) if (INK[row[i]]) { ctx.fillStyle = INK[row[i]]; ctx.fillRect(x - 4 + i, y - 4 + j, 1, 1); } }); }
        /* With less motion there is no flight, only the puff, and that doesn't spread. */
        function paint(ctx, cam, bright) {
            const now = scene.now, strength = bright ? 0.5 : 1;
            ctx.globalAlpha = strength;
            flying.forEach(function (b) {
                const k = Math.max(0, Math.min(1, (now - b.at) / b.ms)), x = Math.round(b.from.x + (b.to.x - b.from.x) * k - cam.x), y = b.from.y + (b.to.y - b.from.y) * k - cam.y;
                if (scene.calm) return;
                if (!bright && !b.lift && k > 0.12) { ctx.globalAlpha = 0.3; ctx.fillStyle = SHADE; ctx.fillRect(x - 4, Math.round(y), 9, 1); ctx.fillRect(x - 3, Math.round(y) + 1, 7, 1); ctx.globalAlpha = strength; }
                ball(ctx, x, Math.round(y - b.from.high * (1 - k) - b.to.high * k - (b.lift ? 0 : ARC * 4 * k * (1 - k)) - 4));
            });
            puffs.forEach(function (p) {
                const k = (now - p.at) / PUFF, open = scene.calm ? 0.6 : 1 - (1 - k) * (1 - k);
                ctx.globalAlpha = strength * (k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55);
                for (let i = 0; i < 20; i++) {
                    const turn = i / 20 * Math.PI * 2 + p.seed % 7, far = (8 + (i * 5 + Math.floor(p.seed)) % 13) * p.size * open, up = (6 + i * 7 % 11) * p.size * 4 * open * (1 - open * 0.8), size = (i % 3 ? 2 : 4) - (p.size < 1 ? 1 : 0);
                    const x = Math.round(p.x + Math.cos(turn) * far - cam.x), y = Math.round(p.y + Math.sin(turn) * far * 0.5 - up - 2 - cam.y);
                    ctx.fillStyle = INK.o; ctx.fillRect(x, y + 1, size + (size > 2 ? 1 : 0), size);
                    ctx.fillStyle = CRUMBS[i % 4]; ctx.fillRect(x, y, size, size);
                }
            });
            hits.forEach(function (h) {
                const k = (now - h.at) / WORD, p = word(h.word), s = o.view().size, w = h.w, feet = w.y - (w.up || 0);
                /* over the name, and over what the whale is saying: tags.js knows where that ends. At the upper end of the screen beside its head */
                const roof = w.tag && w.roof !== undefined ? (w.roof - s.top) / s.css : feet - w.whale.high - cam.y, top = -s.top / s.css;
                let x = Math.round(w.x - p.width / 2) - cam.x, y = Math.floor(roof) - p.height - 2 - (scene.calm ? 0 : Math.round(5 * Math.min(1, k * 4)));
                if (y < top + 1) { x = Math.round(w.x) + 26 - cam.x; y = Math.round(Math.max(top + 1, feet - w.whale.high + 14 - cam.y)); }
                ctx.globalAlpha = k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45;
                ctx.drawImage(p, x, y);
            });
            ctx.globalAlpha = 1;
        }
        scene.over = paint;

        return {
            tell: function (text) { tell(text, scene.now); }, may: may, threw: threw, struck: struck, setting: setting, step: step,
            leave: function () { held = null; picks = false; balls = 0; room = null; flying = []; puffs = []; hits = []; button.hidden = line.hidden = note.hidden = true; fill(); },
            state: function () { return { balls: balls, picks: picks, held: held, room: room, flying: flying.length, puffs: puffs.length, hits: hits.map(function (h) { return WORDS[h.word][0]; }), open: open }; }
        };
    }

    window.WorldSnow = { start: start, reach: reach, word: word, WORDS: WORDS, sounds: sounds };
})();
