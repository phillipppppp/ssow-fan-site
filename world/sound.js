/* ============================================================
   Whale World — what you hear.

       const sound = WorldSound.start({ keep });     from world.js
       sound.step(scene)                             in every moment of the game, see step()
       sound.knock()   sound.enter('Pool Hall')      somebody stands at a door, and goes in
       sound.at(name, data, x, y, loud, me)          a sound of another file, there on the map. data: its numbers
       sound.set({ music: 0.5 })   sound.volumes()   0 to 1: music and sounds; mute: yes or no. Remembered.

   sound-make.js makes the sounds, music.js knows the notes, party.js
   says when a rocket goes up and bursts. This file plays them:

   - Nothing begins before the first tap or key, and then it fades in.
   - When the page is hidden everything pauses, and with it the work.
   - Fireworks: every whistle, boom and crackle belongs to a rocket on
     the screen. They are known a moment ahead, so they come on time even
     when headphones are slow. The show begins softly, and a limiter at
     the very end holds back whatever would be too loud.
   - Close by is loud, far away is quiet: the fountain, the water, the
     birds, the doors.

   The upper half has only plain sums, for tools/test-world-sound.js.
   desk() also plays into a file: tools/world-listen-check.js measures
   how loud everything is.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./sound-make.js'), require('./music.js'), require('./party.js'));
    else root.WorldSound = factory(root.WorldSoundMake, root.WorldMusic, root.WorldParty);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Make, Music, Party) {
    'use strict';

    const SECOND = 1000, MINUTE = 60000, HOUR = 3600000;
    const between = function (lines, x) {                                          /* [[x, y], ...]: straight lines from one to the next */
        if (x <= lines[0][0]) return lines[0][1];
        for (let i = 1; i < lines.length; i++) if (x < lines[i][0]) { const a = lines[i - 1], b = lines[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); }
        return lines[lines.length - 1][1];
    };

    /* ---------- how loud, and from which side ---------- */

    /* 1 right there, a half after `half` art pixels, nothing from `far` on */
    function near(d, half, far) { return d >= far ? 0 : (1 - d / far) / (1 + d * d / half / half); }
    const side = function (dx) { return Math.max(-0.7, Math.min(0.7, dx / 420)); };
    /* what always sounds, for somebody who stands at x, y */
    function places(x, y, map) {
        const f = { x: map.face.x, y: map.face.bottom + 40 }, d = Math.hypot(x - f.x, (y - f.y) * 1.15);
        return { fountain: { level: near(Math.max(0, d - 90), 120, 620), side: side(f.x - x) * Math.min(1, d / 200) }, sea: { level: near(Math.max(0, map.water.y - 60 - y), 130, 620), side: 0 } };
    }

    /* how much of the music is that of the night: 0 by day, 1 at night, see sky.js */
    const NIGHT = { day: 0, sunrise: 0.25, sunset: 0.55, dawn: 0.75, night: 1 };
    function night(look) { return typeof look === 'string' ? NIGHT[look] : NIGHT[look.from] + (NIGHT[look.to] - NIGHT[look.from]) * look.k; }

    /* ---------- New Year: what sounds when, in ms from midnight ---------- */

    const SONG = 7500;                   /* when "Auld Lang Syne" begins, after the first big burst */
    const AGAIN = 18.5 * HOUR, HALF = 30 * MINUTE, LAST = 23.5 * HOUR;      /* on the evening of 1 January there are fireworks every half hour, see party.js */

    /* people on the square: more and more until midnight */
    const PEOPLE = [[-6 * HOUR, 0], [-5.9 * HOUR, 0.3], [-3 * HOUR, 0.45], [-HOUR, 0.6], [-5 * MINUTE, 0.75], [-MINUTE, 0.9], [-12 * SECOND, 1.1], [-SECOND, 1.9], [0, 1.9], [2 * SECOND, 0.9], [6 * SECOND, 0.8], [5 * MINUTE, 0.7], [HOUR, 0.4], [2 * HOUR, 0],
        [17.5 * HOUR, 0], [18 * HOUR, 0.4], [23 * HOUR, 0.4], [23.9 * HOUR, 0]];
    /* the music of the harbour makes room for the last seconds, the song and the big show, and comes back while the show gets smaller */
    const ROOM = [[-6 * HOUR, 1], [-5.9 * HOUR, 0.75], [-40 * SECOND, 0.75], [-14 * SECOND, 0], [5 * MINUTE, 0], [6 * MINUTE, 0.45], [20 * MINUTE, 0.6], [HOUR, 0.85], [2 * HOUR, 1]];
    const SHORT = [[0, 1], [6 * SECOND, 0], [2.1 * MINUTE, 0], [2.6 * MINUTE, 0.85], [29.8 * MINUTE, 0.85], [30 * MINUTE, 1]];

    /* { music: how much room the harbour music has, crowd: how many people, song: ms since the song began, or null } */
    function party(ms) {
        const again = ms >= AGAIN, since = again ? (ms - AGAIN) % HALF : ms, song = since - (again ? 3000 : SONG), on = song >= -2000 && song < 90000;
        return { music: again ? between(SHORT, since) : between(ROOM, ms), crowd: between(PEOPLE, ms), song: on ? song : null };
    }

    /* the last ten seconds, and midnight itself: [ms, sound, how loud, how much higher or lower] */
    const CUES = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(function (n) { return [-n * SECOND, n > 3 ? 'tick' : 'tock', 0.5 + 0.03 * (10 - n), 1]; })
        .concat([[0, 'bell', 0.3, 1], [60, 'cheer', 0.4, 1], [900, 'horn1', 0.14, 1], [1500, 'horn2', 0.14, 1], [2600, 'bell', 0.26, 1], [4300, 'horn1', 0.1, 1.122], [5200, 'bell', 0.2, 1]])
        .concat([74, 78, 81, 86, 90, 93].map(function (m, i) { return [120 + i * 130, 'box', 0.24, m]; }));
    /* those from one moment (not itself) to the next */
    function cues(from, to) { return CUES.filter(function (c) { return c[0] > from && c[0] <= to; }); }

    /* What one rocket sounds like. Its whistle goes up with it, it booms when it bursts, and it crackles when its sparks
       begin to blink: so with less motion, where nothing blinks, nothing crackles. b: from Party.bursts(), box: the part of the map that is on the
       screen, many: how many burst at about the same time. → [[ms, sound, how loud, how much higher or lower, side], ...] */
    const BURST = { ball: ['boom1', 'boom2', 'boom3'], ring: ['pop1', 'pop2'], rain: ['boom2', 'boom3'], tail: ['big'] };
    const LOUD = { ball: 0.8, ring: 0.62, rain: 0.78, tail: 1 };
    function rocket(b, box, many, calm) {
        const dx = (b.x - box.x - box.w / 2) / (box.w / 2), dy = (b.y - box.y - box.h / 2) / (box.h / 2), away = Math.min(1.3, Math.hypot(dx, dy));
        const which = Math.floor((b.turn + 0.5) * 997), of = function (list) { return list[which % list.length]; }, rate = 0.92 + (which % 17) / 100;
        const level = (1 - 0.45 * away) / Math.sqrt(Math.max(1, many / 1.5)), at = Math.max(-0.75, Math.min(0.75, dx * 0.7));
        const out = [[b.born - Party.RISE, of(['whistle1', 'whistle2', 'whistle3']), 0.19 * level, rate, at], [b.born, of(BURST[b.kind]), LOUD[b.kind] * level, rate, at]];
        if (!calm) out.push([b.born + Party.blinks(b.kind), b.kind === 'rain' ? 'rain' : of(['crackle1', 'crackle2']), (b.kind === 'ring' ? 0.4 : 0.7) * level, rate, at]);
        return out;
    }
    /* a show never begins at full loudness: ms since it began */
    function gently(ms) { return between([[-SECOND, 0.5], [0, 0.5], [12 * SECOND, 1]], ms >= AGAIN ? (ms - AGAIN) % HALF : ms); }

    /* ---------- the desk: everything that sounds runs through here ----------
       music and sounds have a volume each; soft: fades in and out, and is 0 when it is muted. get: the name of a sound → its
       AudioBuffer, or nothing while it is not made yet */

    const LEVEL = { music: 0.62, sounds: 0.85 };
    const curve = function (v) { return Math.pow(v, 1.6); };                         /* so that the middle of the slider sounds like half */

    function desk(ctx, get) {
        const gain = function (v, to) { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
        /* The limiter: quiet things pass as they are, loud ones are held down. It makes everything louder by itself, HOLD takes that back. */
        const HOLD = 0.6, end = gain(HOLD, ctx.destination), limit = ctx.createDynamicsCompressor();
        limit.threshold.value = -12; limit.knee.value = 8; limit.ratio.value = 14; limit.attack.value = 0.002; limit.release.value = 0.22;
        limit.connect(end);
        const soft = gain(0, limit), music = gain(0, soft), sounds = gain(0, soft), buses = { music: music, sounds: sounds };
        ['day', 'night', 'song'].forEach(function (n) { buses[n] = gain(n === 'song' ? 1 : 0, music); });
        ['fire', 'near'].forEach(function (n) { buses[n] = gain(1, sounds); });
        /* the walls round the harbour answer a little: two echoes that get duller */
        const echo = gain(1), one = ctx.createDelay(1), two = ctx.createDelay(1), dull = ctx.createBiquadFilter(), back = gain(0.36), out = gain(0.8, soft);
        one.delayTime.value = 0.19; two.delayTime.value = 0.27; dull.type = 'lowpass'; dull.frequency.value = 1700;
        echo.connect(one); one.connect(dull); dull.connect(two); two.connect(back); back.connect(one); dull.connect(out); two.connect(out);
        /* what goes into the echo has the same volume as where it comes from, or you would still hear music that is turned off */
        const into = { music: gain(0, echo), sounds: gain(0, echo) };
        [['day', 0.2, 'music'], ['night', 0.34, 'music'], ['song', 0.1, 'music'], ['fire', 0.22, 'sounds']].forEach(function (e) { buses[e[0]].connect(gain(e[1], into[e[2]])); });

        /* the voices of the instruments that hold a note: how strong each overtone is */
        const wave = function (list) { return ctx.createPeriodicWave(new Float32Array(list.length + 1), new Float32Array([0].concat(list))); };
        const pulse = function (wide) { return Array.from({ length: 24 }, function (_, i) { return 2 / (i + 1) / Math.PI * Math.sin(Math.PI * (i + 1) * wide) / (1 + Math.pow(i / 14, 2)); }); };
        /* wave, loudness, ms to come and to go, how loud it stays, shaking in cents, a second one a bit out of tune */
        const HOLDS = {
            flute: { wave: wave([1, 0.16, 0.09, 0.02, 0.01]), v: 0.42, in: 0.07, out: 0.1, stay: 0.8, shake: 9 },
            reed: { wave: wave([1, 0.62, 0.42, 0.3, 0.16, 0.1, 0.05, 0.03]), v: 0.24, in: 0.09, out: 0.13, stay: 0.85, shake: 5, twin: 7 },
            pad: { wave: wave([1, 0.24, 0.12, 0.05, 0.02]), v: 0.2, in: 0.8, out: 0.9, stay: 1, shake: 0, twin: 6 },
            bass: { wave: wave([1, 0.4, 0.16, 0.05]), v: 0.8, in: 0.03, out: 0.3, stay: 0.4, shake: 0 },
            pulse: { wave: wave(pulse(0.25)), v: 0.95, in: 0.006, out: 0.04, stay: 0.62, shake: 10 },
            soft: { wave: wave(pulse(0.5)), v: 1, in: 0.008, out: 0.05, stay: 0.5, shake: 0 },
            tri: { wave: wave([1, 0, -0.111, 0, 0.04, 0, -0.02]), v: 0.42, in: 0.006, out: 0.05, stay: 0.8, shake: 0 }
        };
        const shaker = ctx.createOscillator();
        shaker.frequency.value = 5.2;
        shaker.start();

        const live = new Set();          /* what sounds now or soon: { nodes, group, until } */
        const keepTrack = function (nodes, group, until, last) { const one = { nodes: nodes, group: group, until: until }; live.add(one); last.onended = function () { live.delete(one); }; return one; };

        /* a made sound, once. o: { v, rate, side, long, group } */
        function hit(name, t, o, to) {
            const buffer = get(name);
            if (!buffer) return false;
            const src = ctx.createBufferSource(), g = gain(o.v), at = Math.max(ctx.currentTime, t);
            src.buffer = buffer;
            src.playbackRate.value = o.rate || 1;
            src.connect(g);
            if (o.side && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.side; g.connect(p); p.connect(buses[to]); } else g.connect(buses[to]);
            if (o.long) { g.gain.setValueAtTime(o.v, at + o.long); g.gain.setTargetAtTime(0, at + o.long, 0.12); }
            src.start(at);
            if (o.long) src.stop(at + o.long + 0.7);
            keepTrack([src], o.group || to, at + buffer.duration / (o.rate || 1), src);
            return true;
        }
        const closest = function (list, m) { return list.reduce(function (a, b) { return Math.abs(b - m) < Math.abs(a - m) ? b : a; }); };
        /* a note of music.js */
        function note(n, t, to) {
            if (n.i === 'string' || n.i === 'box') { const base = closest(n.i === 'box' ? Make.BOXES : Make.STRINGS, n.m); return hit(n.i + base, t, { v: n.v * (n.i === 'box' ? 0.62 : 0.85), rate: Math.pow(2, (n.m - base) / 12), long: n.d }, to); }
            if (!HOLDS[n.i]) return hit(n.i, t, { v: n.v }, to);                     /* the drums */
            const h = HOLDS[n.i], at = Math.max(ctx.currentTime, t), g = ctx.createGain(), v = n.v * h.v, stop = at + Math.max(n.d, h.in), nodes = [];
            g.gain.setValueAtTime(0, at);
            g.gain.linearRampToValueAtTime(v, at + h.in);
            g.gain.setTargetAtTime(v * h.stay, at + h.in, 0.12);
            g.gain.setTargetAtTime(0, stop, h.out / 2.5);
            g.connect(buses[to]);
            let shake = null;
            if (h.shake && n.d > 0.5) { shake = gain(0); shake.gain.setValueAtTime(0, at + 0.25); shake.gain.linearRampToValueAtTime(h.shake, at + 0.6); shaker.connect(shake); }
            (h.twin ? [-h.twin / 2, h.twin / 2] : [0]).forEach(function (off) {
                const osc = ctx.createOscillator();
                osc.setPeriodicWave(h.wave);
                osc.frequency.value = 440 * Math.pow(2, (n.m - 69) / 12);
                osc.detune.value = off;
                if (shake) shake.connect(osc.detune);
                osc.connect(g);
                osc.start(at);
                osc.stop(stop + h.out * 2.2);
                nodes.push(osc);
            });
            const one = keepTrack(nodes, to, stop + h.out * 2.2, nodes[0]);
            if (shake) { const ended = nodes[0].onended; nodes[0].onended = function () { ended(); shaker.disconnect(shake); }; }
            return one;
        }
        /* round and round, only while somebody can hear it */
        const loops = {};
        function loop(name, level, where, to, slow) {
            let l = loops[name];
            if (!l) {
                if (level < 0.004 || !get(name)) return;
                const src = ctx.createBufferSource(), g = gain(0), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
                src.buffer = get(name); src.loop = true;
                src.connect(g);
                if (p) { g.connect(p); p.connect(buses[to]); } else g.connect(buses[to]);
                src.start();
                l = loops[name] = { src: src, g: g, p: p, quiet: 0, level: 0 };
            }
            if (Math.abs(level - l.level) > 0.002 || !level !== !l.level) { l.g.gain.setTargetAtTime(level, ctx.currentTime, slow || 0.15); l.level = level; }
            if (l.p) l.p.pan.setTargetAtTime(where, ctx.currentTime, 0.15);
            if (level >= 0.004) l.quiet = 0;
            else if (!l.quiet) l.quiet = ctx.currentTime;
            else if (ctx.currentTime - l.quiet > 3) { l.src.stop(); delete loops[name]; }
        }
        /* stops what a clock that was turned, or a pause, has made wrong */
        function cut(groups) { live.forEach(function (one) { if (groups.includes(one.group)) { one.nodes.forEach(function (n) { try { n.stop(); } catch (e) { /* it was over */ } }); live.delete(one); } }); }
        const glide = function (param, to, slow) { param.cancelScheduledValues(ctx.currentTime); param.setTargetAtTime(to, ctx.currentTime, slow); };
        return {
            ctx: ctx, hit: hit, note: note, loop: loop, loops: loops, cut: cut, live: live, buses: buses, soft: soft, limit: limit,
            bus: function (name, level, slow) { glide(buses[name].gain, level, slow || 0.05); },
            volumes: function (v, slow) { ['music', 'sounds'].forEach(function (n) { [buses[n], into[n]].forEach(function (g) { glide(g.gain, LEVEL[n] * curve(v[n]), slow || 0.03); }); }); },
            /* from silence to normal in so many seconds, or back at once */
            fade: function (yes, seconds) { const g = soft.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(yes ? 0 : g.value, t); g.linearRampToValueAtTime(yes ? 1 : 0, t + seconds); }
        };
    }

    /* ---------- the band: plays the scene on a desk ---------- */

    const AHEAD = 0.9, SOON = 400;       /* the notes are written down so many seconds ahead, rockets and ticks so many ms */
    const BLEND = 40;                    /* seconds from day to night music at the quickest. By the sky it takes two hours */
    const FOOT = 300;                    /* ms: a foot comes down after every third picture of the walk, as in game.js */
    const FLUTTER = 3;                   /* no more rockets than this whistle at the same time */

    function band(d, random) {
        const ctx = d.ctx, dice = random || Math.random;
        let piece = null, number = 0, dark = null, lastStep = 0, lastSlow = -1, foot = -1, call = 4, leads = {};
        let clock = null, until = 0, song = null;                                    /* clock: { ms, t }: the last moment of the party */
        const flown = new Set(), birds = [];
        const later = function () { const l = ctx.outputLatency || ctx.baseLatency || 0; return l > 0 ? Math.min(0.35, l) : 0; };      /* so late it reaches the ear */

        function harbour(room, t) {
            if (room <= 0) { if (piece) { d.cut(['day', 'night']); piece = null; } return; }
            if (!piece) { piece = { from: t + 0.6, data: Music.harbour(number), day: 0, night: 0 }; leads = {}; }
            if (t > piece.from + piece.data.long - AHEAD) { piece = { from: piece.from + piece.data.long, data: Music.harbour(++number), day: 0, night: 0 }; leads = {}; }
            ['day', 'night'].forEach(function (which) {
                const list = piece.data[which], much = which === 'day' ? 1 - dark : dark;
                for (; piece[which] < list.length && piece.from + list[piece[which]].t < t + AHEAD; piece[which]++) {
                    const n = list[piece[which]], at = piece.from + n.t;
                    if (at < t - 0.05 || much < 0.02) continue;
                    /* only one melody at a time: for each part, that of the time of day which is stronger when it begins */
                    if (n.lead) { if (!leads[n.part]) leads[n.part] = dark > 0.5 ? 'night' : 'day'; if (leads[n.part] !== which) continue; }
                    d.note(n, at, which);
                }
            });
        }

        function newYear(s, t) {
            const p = s.party;
            if (!p) { if (clock) { d.cut(['fire', 'song', 'party']); flown.clear(); clock = song = null; } return null; }
            const plan = party(p.ms);
            /* the clock was turned, or the page was away: forget what was planned, and go on from here */
            if (!clock || Math.abs(p.ms - clock.ms - (t - clock.t) * 1000) > 250) { d.cut(['fire', 'song', 'party']); flown.clear(); until = p.ms; song = null; clock = { ms: p.ms, t: t }; }
            const late = later(), when = function (ms) { return clock.t + (ms - clock.ms) / 1000 - late; };
            cues(until, p.ms + SOON).forEach(function (c) { if (c[1] === 'box') d.note({ i: 'box', m: c[3], d: 2, v: c[2] }, when(c[0]), 'fire'); else d.hit(c[1], when(c[0]), { v: c[2], rate: c[3], group: 'party' }, 'near'); });
            until = Math.max(until, p.ms + SOON);

            const box = s.box, soon = Party.bursts(p.ms + SOON, box, s.calm), fresh = soon.filter(function (b) { return b.age < SOON && !flown.has(b.born + ' ' + b.x + ' ' + b.y); });
            fresh.forEach(function (b, i) {
                const many = soon.filter(function (o) { return Math.abs(o.born - b.born) < 450; }).length;
                flown.add(b.born + ' ' + b.x + ' ' + b.y);
                /* many at the same moment, like the first ones at midnight: the closest are enough, the ear can't tell the others apart */
                const rank = fresh.filter(function (o, k) { const da = Math.hypot(o.x - box.x - box.w / 2, o.y - box.y - box.h / 2), db = Math.hypot(b.x - box.x - box.w / 2, b.y - box.y - box.h / 2); return Math.abs(o.born - b.born) < 200 && (da < db || da === db && k < i); }).length;
                if (rank >= 5) return;
                rocket(b, box, Math.min(many, 6), s.calm).forEach(function (r, part) {
                    if (r[0] < p.ms - 60 || part === 0 && rank >= FLUTTER) return;     /* too late, it would no longer fit the picture */
                    d.hit(r[1], when(r[0]), { v: r[2] * gently(r[0]), rate: r[3], side: r[4] }, 'fire');
                });
            });
            if (flown.size > 400) Array.from(flown).slice(0, 200).forEach(function (k) { flown.delete(k); });

            if (plan.song === null) song = null;
            else {
                if (!song) song = { from: p.ms - plan.song, data: Music.auld(), next: 0 };
                for (const list = song.data.notes; song.next < list.length && song.from + list[song.next].t * 1000 < p.ms + AHEAD * 1000; song.next++) {
                    const ms = song.from + list[song.next].t * 1000;
                    if (ms >= p.ms - 30) d.note(list[song.next], when(ms), 'song');
                }
            }
            return plan;
        }

        /* the birds: the ones that sit close by, and small ones in the trees. None at night, and none during the fireworks */
        function nature(s, t, at) {
            s.birds.forEach(function (b, i) {
                if (birds[i] === 'sit' && b.state === 'off') d.hit('wings', t, { v: 0.5 * near(Math.hypot(b.home - at.x, b.on - at.y), 150, 520), rate: b.kind === 'gull' ? 0.8 : 0.95 + dice() * 0.15, side: side(b.home - at.x) }, 'near');
                birds[i] = b.state;
            });
            const light = Math.max(0, 1 - dark * 1.25);
            if (t < call) return;
            call = t + 2.2 + dice() * 5;
            if (!light || s.party && s.party.ms > -MINUTE && s.party.ms < 2 * HOUR) return;
            const trees = s.trees, sitting = s.birds.filter(function (b) { return b.state === 'sit'; }), tree = !sitting.length || dice() < 0.55, all = tree ? trees : sitting;
            const spots = all.map(function (o) { return { o: o, d: Math.hypot((tree ? o.x : o.home) - at.x, (tree ? o.y : o.on) - at.y) }; }).filter(function (o) { return o.d < 700; });
            if (!spots.length) return;
            const one = spots[Math.floor(dice() * spots.length)], kind = tree ? 'chirp' + (1 + Math.floor(dice() * 4)) : one.o.kind === 'gull' ? 'gull' + (1 + Math.floor(dice() * 2)) : 'coo' + (1 + Math.floor(dice() * 2));
            d.hit(kind, t, { v: (tree ? 0.2 : one.o.kind === 'gull' ? 0.22 : 0.3) * light * near(one.d, 210, 700), rate: 0.94 + dice() * 0.12, side: side((tree ? one.o.x : one.o.home) - at.x) }, 'near');
        }

        /* s: { me: the player or null, eye: where the camera looks then, box: the part of the map on the screen, look: from sky.js, party: from
           party.js or null, calm, snowy: is there snow under the player, birds, trees: [{ x, y }], map } */
        function step(s) {
            const t = ctx.currentTime, past = Math.min(1, t - lastStep), at = s.me || s.eye;
            lastStep = t;
            const to = night(s.look);
            dark = dark === null ? to : dark + Math.max(-past / BLEND, Math.min(past / BLEND, to - dark));
            const plan = newYear(s, t), room = plan ? plan.music : 1;
            if (clock) clock = { ms: s.party.ms, t: t };
            harbour(room, t);
            /* a step is heard when the foot is down: the same moment as the footprint */
            const now = s.me && s.me.move === 'walk' ? Math.floor(s.me.ms / FOOT) : -1;
            if (now !== foot) { if (now >= 0 && foot >= 0) d.hit((s.snowy ? 'snow' : 'stone') + (1 + Math.floor(dice() * 4)), t, { v: (s.snowy ? 0.42 : 0.55) * (0.85 + dice() * 0.3), rate: 0.93 + dice() * 0.14, side: now % 2 ? 0.08 : -0.08 }, 'near'); foot = now; }
            nature(s, t, at);
            if (t - lastSlow < 0.12) return;
            lastSlow = t;
            d.bus('day', Math.cos(dark * Math.PI / 2) * room, 0.4);
            d.bus('night', Math.sin(dark * Math.PI / 2) * room * 0.5, 0.4);
            const here = places(at.x, at.y, s.map);
            d.loop('fountain', 0.55 * here.fountain.level, here.fountain.side, 'near');
            d.loop('sea', 0.08 + 0.7 * here.sea.level, 0, 'near');
            d.loop('crowd', plan ? 0.34 * plan.crowd : 0, 0, 'near', 0.6);
        }
        return { step: step, state: function () { return { dark: dark, piece: piece, song: song, number: number, leads: leads }; }, skip: function () { d.cut(['day', 'night']); number++; piece = null; }, blend: function (k) { dark = k; } };
    }

    /* ---------- on the page ---------- */

    const FIRST = { music: 0.6, sounds: 0.7, mute: false };
    function remembered(text) {
        let v = null;
        try { v = JSON.parse(text); } catch (e) { /* as if it was the first visit */ }
        const ok = function (n) { return typeof n === 'number' && n >= 0 && n <= 1; };
        return { music: v && ok(v.music) ? v.music : FIRST.music, sounds: v && ok(v.sounds) ? v.sounds : FIRST.sounds, mute: !!(v && v.mute === true) };
    }

    /* o.keep: get and set, from world.js; o.changed(volumes) */
    function start(o) {
        const Context = window.AudioContext || window.webkitAudioContext, vol = remembered(o.keep.get('sound')), made = new Map();
        let ctx = null, d = null, b = null, worker = null, fresh = true, ran = false, there = false;
        const waiting = new Set();

        /* the sounds are made one after the other, beside the game; without a worker one in every pause of the page */
        function put(name, data) { const buffer = ctx.createBuffer(1, data.length, Make.RATE); buffer.getChannelData(0).set(data); made.set(name, buffer); }
        function make(names) {
            const list = names.filter(function (n) { return !made.has(n) && !waiting.has(n); });
            list.forEach(function (n) { waiting.add(n); });
            const slowly = function () { const n = list.shift(); if (!n) return; if (!made.has(n)) put(n, Make.make(n)); setTimeout(slowly, 30); };
            if (!list.length) return;
            if (worker === null) {
                try {
                    worker = new Worker(o.worker || 'sound-make.js');
                    worker.onmessage = function (e) { put(e.data.name, e.data.data); };
                    worker.onerror = function () { worker = false; make(Array.from(waiting).filter(function (n) { waiting.delete(n); return !made.has(n); })); };
                } catch (e) { worker = false; }
            }
            if (worker) list.forEach(function (n) { worker.postMessage(n); }); else slowly();
        }

        function wake() {
            if (vol.mute || !there || document.hidden || !Context) return;
            if (!ctx) {
                try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) { /* then not */ }      /* an iPhone goes on with your own music, and its mute switch works */
                ctx = new Context({ latencyHint: 'balanced' });
                d = desk(ctx, function (name) { return made.get(name); });
                b = band(d);
                d.volumes(vol);
                make(Make.NAMES);
                /* some browsers tell it twice, some start at once and tell nothing */
                ctx.onstatechange = function () { const runs = ctx.state === 'running'; if (runs && !ran) { d.fade(true, fresh ? 4 : 1); fresh = false; } ran = runs; };
                ctx.onstatechange();
            }
            if (ctx.state !== 'running') ctx.resume().catch(function () { /* at the next tap */ });
        }
        function rest() { if (!ctx) return; d.cut(['fire', 'song', 'party']); ctx.suspend().catch(function () { /* it sleeps already */ }); }
        ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach(function (what) { window.addEventListener(what, function () { if (!ctx || ctx.state !== 'running') wake(); }, { capture: true, passive: true }); });
        document.addEventListener('visibilitychange', function () { if (document.hidden) rest(); else if (ctx) wake(); });
        window.addEventListener('pagehide', rest);
        window.addEventListener('pageshow', function () { if (ctx) wake(); });

        const on = function () { return ctx && ctx.state === 'running' && !document.hidden; };
        return {
            can: !!Context,
            /* is your whale in town? At the entrance it is quiet. It begins at once if the browser lets it, or else at the next tap */
            town: function (yes) { there = yes; if (!yes) rest(); else if (ctx || (navigator.userActivation && navigator.userActivation.hasBeenActive)) wake(); },
            step: function (s) {
                if (!on()) return;
                if (s.party) make(Make.PARTY);
                b.step(s);
            },
            knock: function () { if (on()) d.hit('handle', 0, { v: 0.3 }, 'near'); },
            enter: function (name) { if (on()) d.hit({ 'Cigar Lounge': 'doorLounge', 'Whale Arcade': 'doorArcade' }[name] || 'doorHall', 0, { v: 0.55 }, 'near'); },
            at: function (name, data, x, y, loud, me) {
                const v = loud * near(Math.hypot(x - me.x, y - me.y), 240, 760);
                if (!on() || v < 0.01) return;
                if (!made.has(name)) put(name, data);
                d.hit(name, 0, { v: v, rate: 0.92 + Math.random() * 0.16, side: side(x - me.x) }, 'near');
            },
            volumes: function () { return Object.assign({}, vol); },
            set: function (v) {
                const was = vol.mute;
                Object.assign(vol, v);
                o.keep.set('sound', JSON.stringify(vol));
                if (d) d.volumes(vol);
                if (vol.mute && !was) rest(); else if (!vol.mute) wake();
                if (o.changed) o.changed(vol);
            },
            /* for the listening page and the tests */
            play: function (name, set) {
                if (!on()) return;
                make([name]);
                (function soon(left) { if (!d.hit(name, 0, Object.assign({ v: 0.5 }, set), 'near') && left) setTimeout(function () { soon(left - 1); }, 50); })(80);
            },
            prepare: function () { if (ctx) make(Make.PARTY); },
            inside: function () { return { ctx: ctx, desk: d, band: b, made: made, worker: !!worker }; }
        };
    }

    return { near: near, places: places, night: night, party: party, cues: cues, rocket: rocket, gently: gently, remembered: remembered, desk: desk, band: band, start: start, SONG: SONG };
});
