/* ============================================================
   Whale World — makes every sound of the town out of numbers.

       WorldSoundMake.make('boom1')     the sound as numbers from -1 to 1, RATE of them a second
       WorldSoundMake.NAMES             all of them, what is needed first comes first
       WorldSoundMake.LOOPS             these go round and round without a seam
       WorldSoundMake.kit               the tools, for snow-sound.js

   CREDITS / LICENSE: no recordings, no samples and nothing from the
   internet. Every sound is worked out here from noise and sine waves,
   so they are original to this site, CC0 like our other code-made
   assets. That also keeps the page small: nothing has to be loaded.

   In the browser this file runs beside the game, as a worker, so that
   the town never stutters while the sounds are made: sound.js sends a
   name and gets the numbers back. The dice always fall the same way, so
   a sound is the same on every device. It also runs in Node, for
   tools/test-world-sound.js.
   ============================================================ */

(function (root, factory) {
    const made = factory();
    if (typeof module === 'object' && module.exports) { module.exports = made; return; }
    root.WorldSoundMake = made;
    if (typeof root.WorkerGlobalScope !== 'undefined' && root instanceof root.WorkerGlobalScope) {
        root.onmessage = function (e) { const data = made.make(e.data); root.postMessage({ name: e.data, data: data }, [data.buffer]); };
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const RATE = 22050, TAU = 2 * Math.PI;

    /* ---------- the workshop ---------- */

    function dice(seed) {
        let a = seed * 2654435761 >>> 0;
        return function () { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    }
    const between = function (d, a, b) { return a + (b - a) * d(); };
    const blank = function (s) { return new Float32Array(Math.round(s * RATE)); };
    /* one number after the other: does(seconds, which) */
    const fill = function (s, does) { const out = blank(s); for (let i = 0; i < out.length; i++) out[i] = does(i / RATE, i); return out; };
    /* puts one sound into another, at a time and with a strength */
    const add = function (to, what, at, strength) { const from = Math.round(at * RATE); for (let i = Math.max(0, -from); i < what.length && from + i < to.length; i++) to[from + i] += what[i] * strength; return to; };
    const smooth = function (x) { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };

    /* filters: a sound goes in number by number. low and high: a soft one; band: only around one pitch, the narrower the bigger q */
    const low = function (f) { let y = 0; const k = 1 - Math.exp(-TAU * f / RATE); return function (x) { y += k * (x - y); return y; }; };
    const high = function (f) { const l = low(f); return function (x) { return x - l(x); }; };
    const band = function (f, q) {
        let a = 0, b = 0, g = 0, k = 0, n = 0;
        const run = function (x) { const v = (x - b * 1 - a * (g + k)) * n, o = a + g * v; a = o + g * v; const p = b + g * o; b = p + g * o; return o * k; };
        run.to = function (f2, q2) { g = Math.tan(Math.PI * Math.min(f2, RATE * 0.45) / RATE); k = 1 / (q2 || q); n = 1 / (1 + g * (g + k)); return run; };
        return run.to(f);
    };

    /* the loudest spot gets this loud, and both ends come and go without a click */
    function done(data, loud, into, out) {
        let most = 0;
        const a = Math.round((into === undefined ? 0.002 : into) * RATE), b = Math.round((out === undefined ? 0.02 : out) * RATE);
        for (let i = 0; i < data.length; i++) most = Math.max(most, Math.abs(data[i]));
        for (let i = 0; i < data.length; i++) data[i] *= loud / (most || 1) * Math.min(1, a ? i / a : 1, b ? (data.length - 1 - i) / b : 1);
        return data;
    }
    /* the end flows into the beginning. data is `over` seconds longer than the loop */
    function round(data, over, loud) {
        const n = Math.round(over * RATE), out = data.slice(0, data.length - n);
        for (let i = 0; i < n; i++) { const k = i / n * Math.PI / 2; out[i] = data[i] * Math.sin(k) + data[out.length + i] * Math.cos(k); }
        return done(out, loud, 0, 0);
    }

    /* ---------- fireworks ---------- */

    /* a rocket on its way up: 0.8 seconds, as long as in party.js. It gets quiet just before it bursts */
    function whistle(seed, f0, f1) {
        const d = dice(seed), air = band(2000, 3);
        let a = 0;
        return done(fill(0.8, function (t) {
            const k = t / 0.8, f = f0 + (f1 - f0) * Math.pow(k, 0.75) + 22 * Math.sin(TAU * 17 * t);
            a += TAU * f / RATE;
            return (Math.sin(a) + 0.16 * Math.sin(2 * a) + 0.9 * air.to(f * 1.5)(d() * 2 - 1)) * smooth(k / 0.45) * smooth((1 - k) / 0.28);
        }), 0.5, 0.01, 0.02);
    }

    /* The burst: a thump that gets deeper, a cloud of noise, and a rumble that rolls away. deep: 1 as usual, more is deeper.
       There is enough in the middle too, because the speaker of a phone has no deep notes. */
    function boom(seed, long, deep) {
        const d = dice(seed), cloud = low(900), cloud2 = low(1500), roll = low(170 / deep), roll2 = low(260 / deep), snap = high(1800), sway = between(d, 4, 7);
        let a = 0;
        return done(fill(long, function (t) {
            const n = d() * 2 - 1;
            a += TAU * (52 + 105 * Math.exp(-t / 0.055)) / deep / RATE;
            return 0.85 * Math.sin(a) * Math.exp(-t / (0.2 * deep)) + 0.5 * Math.sin(2.02 * a) * Math.exp(-t / 0.09)
                + 2.3 * cloud(cloud2(n)) * Math.exp(-t / (0.13 * deep)) + 5.5 * roll(roll2(n)) * Math.exp(-t / (0.42 * deep)) * (0.75 + 0.25 * Math.sin(TAU * sway * t)) * smooth(t / 0.06)
                + 0.12 * snap(n) * Math.exp(-t / 0.018);
        }), 0.9, 0.006, long * 0.35);
    }
    /* a small one, for the rings */
    function pop(seed) {
        const d = dice(seed), cloud = band(620, 0.8);
        let a = 0;
        return done(fill(0.7, function (t) {
            a += TAU * (118 + 190 * Math.exp(-t / 0.03)) / RATE;
            return 0.8 * Math.sin(a) * Math.exp(-t / 0.08) + 1.5 * cloud(d() * 2 - 1) * Math.exp(-t / 0.12);
        }), 0.8, 0.005, 0.3);
    }
    /* sparks: many tiny snaps, many: how many a second. They get fewer, as the sparks go out */
    function crackle(seed, long, many, hiss) {
        const d = dice(seed), out = blank(long), air = high(3200);
        for (let t = 0.01; t < long - 0.02; t += -Math.log(1 - d() * 0.999) / (many * (1.15 - t / long))) {
            const f = band(between(d, 1700, 5600), 1.4), loud = Math.pow(d(), 2.2), n = Math.round(between(d, 0.002, 0.007) * RATE), at = Math.round(t * RATE);
            for (let i = 0; i < 6 * n && at + i < out.length; i++) out[at + i] += f(d() * 2 - 1) * Math.exp(-i / n) * (0.12 + loud);
        }
        for (let i = 0; i < out.length; i++) { const k = i / out.length; out[i] = (out[i] + hiss * air(d() * 2 - 1)) * smooth(k / 0.12) * smooth((1 - k) / 0.5); }
        return done(out, 0.6);
    }

    /* ---------- midnight ---------- */

    /* the ticks of the last seconds: a small piece of wood. f: how high */
    function tick(f) {
        const d = dice(f), wood = band(f * 2.4, 2);
        return done(fill(0.16, function (t) { return Math.sin(TAU * f * t) * Math.exp(-t / 0.022) + 0.45 * Math.sin(TAU * f * 2.71 * t) * Math.exp(-t / 0.009) + 0.5 * wood(d() * 2 - 1) * Math.exp(-t / 0.006); }), 0.7, 0.0015);
    }
    /* the big bell: the notes that a real one has, each with its own time to fade */
    function bell() {
        const f = 146.83, notes = [[0.5, 0.5, 2.6], [1, 1, 2.2], [1.19, 0.42, 1.5], [1.5, 0.3, 1.2], [2, 0.62, 1.4], [2.51, 0.2, 0.7], [3.01, 0.18, 0.6], [4.1, 0.12, 0.35]];
        return done(fill(4.2, function (t) { return notes.reduce(function (sum, n) { return sum + n[1] * Math.sin(TAU * f * n[0] * t) * (1 + 0.18 * Math.sin(TAU * 0.9 * n[0] * t)) * Math.exp(-t / n[2]); }, 0); }), 0.8, 0.008, 1.2);
    }
    /* the ships in the harbour blow their horns, softly and from far away */
    function horn(f) {
        const l = low(520), l2 = low(700);
        return done(fill(2.6, function (t) {
            let sum = 0;
            [1, 1.004, 1.4983].forEach(function (k, n) { for (let h = 1; h < 9; h++) sum += Math.sin(TAU * f * k * h * t + n) / h * (n === 2 ? 0.6 : 1); });
            return l(l2(sum)) * smooth(t / 0.35) * smooth((2.6 - t) / 0.9);
        }), 0.6, 0.02, 0.05);
    }

    /* ---------- voices ----------
       One person: a hum like that of the vocal cords, through two or three filters like those of a mouth. */

    const MOUTH = { a: [740, 1200], e: [520, 1800], i: [320, 2150], o: [480, 860], u: [350, 760], w: [390, 1000] };
    function voice(d, pitch) {
        const one = band(500, 5), two = band(1200, 7), three = band(2600, 6);
        let a = d(), n = 0;
        three.to(2650 * pitch);
        /* f: how high; m: the shape of the mouth; air: how much breath is in it */
        return function (f, m, air) {
            if (n++ % 48 === 0) { one.to(m[0] * pitch); two.to(m[1] * pitch); }      /* a mouth is not faster than that */
            a += f / RATE; if (a > 1) a -= 1;
            const hum = (a < 0.6 ? Math.sin(Math.PI * a / 0.6) - 0.5 : a < 0.8 ? -0.5 - 0.6 * Math.exp(-(a - 0.6) * 24) : -0.5) + air * (d() - 0.5);
            return one(hum) + 0.6 * two(hum) + 0.16 * three(hum);
        };
    }

    /* People who chat somewhere on the square: nobody says a real word. Each talks a while, then listens. */
    function crowd() {
        const LONG = 12, OVER = 1.5, out = blank(LONG + OVER), all = 'aeiouaeo';
        for (let who = 0; who < 15; who++) {
            const d = dice(100 + who), woman = who % 2, say = voice(d, woman ? 1.14 : 0.98), base = woman ? between(d, 175, 235) : between(d, 95, 140), loud = between(d, 0.35, 1), far = low(between(d, 900, 1900));
            let at = -Math.floor(d() * 2 * RATE);
            while (at < out.length) {
                const words = 3 + Math.floor(d() * 9), lift = between(d, 0.94, 1.12);                       /* one sentence, in syllables */
                let from = MOUTH[all[Math.floor(d() * 8)]];
                for (let s = 0; s < words; s++) {
                    const to = MOUTH[all[Math.floor(d() * 8)]], n = Math.round(between(d, 0.12, 0.27) * RATE), up = lift * between(d, 0.93, 1.13) * (1 - 0.14 * s / words), strong = between(d, 0.45, 1) * loud, m = [0, 0];
                    for (let i = 0; i < n; i++, at++) {
                        const k = i / n, mix = smooth(k * 2);
                        m[0] = from[0] + (to[0] - from[0]) * mix; m[1] = from[1] + (to[1] - from[1]) * mix;
                        const v = far(say(base * up * (1 + 0.04 * Math.sin(Math.PI * k)), m, 0.3)) * Math.pow(Math.sin(Math.PI * Math.min(1, k * 1.08)), 0.7) * strong;
                        if (at >= 0 && at < out.length) out[at] += v;
                    }
                    from = to;
                }
                at += Math.round(between(d, 0.4, 2.6) * RATE);
            }
        }
        /* the air between them and us */
        const d = dice(99), air = band(420, 0.5), all_ = low(1700), body = high(140);
        for (let i = 0; i < out.length; i++) out[i] = body(all_(out[i] + 0.05 * air(d() * 2 - 1)));
        return round(out, OVER, 0.55);
    }

    /* everybody cheers: "wooo", "yeah", clapping hands. It swells up, it doesn't jump at you */
    function cheer() {
        const LONG = 6.5, out = blank(LONG);
        for (let who = 0; who < 20; who++) {
            const d = dice(300 + who), woman = who % 2, say = voice(d, woman ? 1.15 : 1), base = woman ? between(d, 300, 420) : between(d, 170, 250), far = low(between(d, 1300, 2600)), loud = between(d, 0.4, 1);
            for (let at = between(d, 0, 0.8), go = 0; at < 4.6; at += between(d, 0.4, 1.3), go++) {
                const long = between(d, 0.7, 1.7), n = Math.round(long * RATE), woo = d() < 0.6, from = woo ? MOUTH.u : MOUTH.e, to = woo ? MOUTH.w : MOUTH.a, m = [0, 0], start = Math.round(at * RATE), shake = between(d, 5, 7);
                for (let i = 0; i < n && start + i < out.length; i++) {
                    const k = i / n, mix = smooth(k * 1.6);
                    m[0] = from[0] + (to[0] - from[0]) * mix; m[1] = from[1] + (to[1] - from[1]) * mix;
                    const f = base * (0.82 + 0.3 * smooth(k * 3) - 0.24 * smooth((k - 0.55) / 0.45)) * (1 + 0.012 * Math.sin(TAU * shake * i / RATE));
                    out[start + i] += far(say(f, m, 0.55)) * smooth(k / 0.16) * smooth((1 - k) / 0.4) * loud * (go ? 0.75 : 1);
                }
                at += long;
            }
        }
        const d = dice(98);
        for (let who = 0; who < 14; who++) for (let t = between(d, 0.5, 1.2), beat = between(d, 0.17, 0.26); t < 6; t += beat * between(d, 0.9, 1.1)) {
            const hands = band(between(d, 900, 1700), 1.5), n = Math.round(0.03 * RATE), at = Math.round(t * RATE), loud = between(d, 0.15, 0.4);
            for (let i = 0; i < n && at + i < out.length; i++) out[at + i] += hands(d() * 2 - 1) * Math.exp(-i / 130) * loud;
        }
        const soft = low(3000);
        for (let i = 0; i < out.length; i++) { const t = i / RATE; out[i] = soft(out[i]) * smooth(t / 0.9) * smooth((LONG - t) / 2.6); }
        return done(out, 0.7, 0.01, 0.1);
    }

    /* ---------- walking ---------- */

    function stone(seed) {
        const d = dice(seed), hit = low(between(d, 1300, 2000)), hit2 = low(2600), f = between(d, 125, 165), toe = between(d, 0.045, 0.06);
        return done(fill(0.14, function (t) {
            const late = t - toe, n = hit2(hit(d() * 2 - 1));
            return 0.75 * Math.sin(TAU * f * t) * Math.exp(-t / 0.02) + 2.2 * n * Math.exp(-t / 0.011) + (late > 0 ? 1.1 * n * Math.exp(-late / 0.009) : 0);
        }), 0.6, 0.002);
    }
    /* snow is made of many small crunches */
    function snow(seed) {
        const d = dice(seed), out = blank(0.26), under = low(240);
        for (let i = 0; i < 46; i++) {
            const t = 0.01 + 0.2 * Math.pow(d(), 0.8), f = band(between(d, 900, 3300), 1.1), n = Math.round(between(d, 0.002, 0.007) * RATE), at = Math.round(t * RATE), loud = between(d, 0.3, 1) * Math.sin(Math.PI * Math.min(1, t / 0.23));
            for (let k = 0; k < 5 * n && at + k < out.length; k++) out[at + k] += f(d() * 2 - 1) * Math.exp(-k / n) * loud;
        }
        for (let i = 0; i < out.length; i++) out[i] += 2.2 * under(d() * 2 - 1) * Math.exp(-i / RATE / 0.05);
        return done(out, 0.55, 0.004, 0.04);
    }

    /* ---------- water ---------- */

    /* a drop: a short note that jumps up */
    const drop = function (d, f) { const long = between(d, 0.02, 0.07); let a = 0; return done(fill(long * 2, function (t) { a += TAU * f * (1 + 0.5 * t / long) / RATE; return Math.sin(a) * Math.exp(-t / long * 2.4); }), 1, 0.003); };

    function fountain() {
        const LONG = 7, OVER = 1, d = dice(7), rush = band(1500, 0.6), deep = band(480, 0.7), slow = low(3), slow2 = low(5), top = low(4200);
        const out = fill(LONG + OVER, function () { const n = d() * 2 - 1; return top((0.55 + 9 * slow(d() * 2 - 1)) * rush(n) * 0.5 + (0.6 + 9 * slow2(d() * 2 - 1)) * deep(n) * 0.6); });
        for (let t = 0; t < LONG + OVER; t += -Math.log(1 - d() * 0.999) / 26) add(out, drop(d, between(d, 420, 1500)), t, 0.05 + 0.16 * Math.pow(d(), 3));
        return round(out, OVER, 0.5);
    }
    /* small waves that lap against the wall of the quay */
    function sea() {
        const LONG = 16, OVER = 2, d = dice(8), wash = low(620), wash2 = low(1100), foam = band(2100, 0.6), out = blank(LONG + OVER), waves = [];
        for (let t = -2; t < LONG + OVER; t += between(d, 2.6, 4.4)) waves.push([t, between(d, 0.55, 1), between(d, 1.5, 2.2)]);
        for (let i = 0; i < out.length; i++) {
            const t = i / RATE, n = d() * 2 - 1;
            let up = 0;
            for (let w = 0; w < waves.length; w++) { const k = (t - waves[w][0]) / waves[w][2]; if (k > 0 && k < 2) up += waves[w][1] * Math.pow(Math.sin(Math.PI * Math.pow(k / 2, 0.62)), 2); }
            out[i] = wash(wash2(n)) * (0.5 + 1.7 * up) + 0.11 * foam(n) * up * up;
        }
        for (let t = 0.3; t < LONG + OVER; t += between(d, 0.25, 1.3)) add(out, drop(d, between(d, 210, 520)), t, between(d, 0.03, 0.12));
        return round(out, OVER, 0.5);
    }

    /* ---------- birds ---------- */

    function gull(seed) {
        const d = dice(seed), out = blank(1.9), body = band(1500, 1.1), base = between(d, 930, 1080);
        [[0, 0.42, 1], [0.5, 0.26, 0.7], [0.8, 0.24, 0.6], [1.08, 0.24, 0.5], [1.38, 0.3, 0.36]].forEach(function (c) {
            let a = 0;
            const n = Math.round(c[1] * RATE), at = Math.round(c[0] * RATE);
            for (let i = 0; i < n; i++) {
                const k = i / n, f = base * (1 + 0.42 * Math.sin(Math.PI * Math.pow(k, 0.6)) - 0.12 * k);
                a += TAU * f / RATE;
                out[at + i] += (Math.sin(a) + 0.55 * Math.sin(2 * a) + 0.3 * Math.sin(3 * a)) * (1 + 0.25 * Math.sin(TAU * 62 * i / RATE)) * Math.pow(Math.sin(Math.PI * k), 0.6) * c[2];
            }
        });
        for (let i = 0; i < out.length; i++) out[i] = body(out[i]);
        return done(out, 0.5);
    }
    function coo(seed) {
        const d = dice(seed), out = blank(1.7), base = between(d, 420, 470);
        [[0, 0.24, 0.55, 1], [0.32, 0.62, 1, 1.12], [1.08, 0.46, 0.7, 0.97]].forEach(function (c) {
            let a = 0;
            const n = Math.round(c[1] * RATE), at = Math.round(c[0] * RATE);
            for (let i = 0; i < n; i++) {
                const k = i / n;
                a += TAU * base * c[3] * (1 + 0.07 * Math.sin(Math.PI * k)) / RATE;
                out[at + i] += (Math.sin(a) + 0.12 * Math.sin(2 * a)) * (1 + 0.3 * Math.sin(TAU * 24 * i / RATE)) * Math.pow(Math.sin(Math.PI * k), 0.9) * c[2];
            }
        });
        return done(out, 0.45);
    }
    /* a small bird in a tree: a few quick whistles, each bird with a song of its own */
    function chirp(seed) {
        const d = dice(seed), many = 3 + Math.floor(d() * 4), out = blank(1.5);
        let t = 0.02;
        for (let i = 0, f = between(d, 2700, 3500); i < many; i++) {
            const long = between(d, 0.05, 0.14), bend = between(d, -0.24, 0.24), n = Math.round(long * RATE), at = Math.round(t * RATE), loud = between(d, 0.5, 1);
            let a = 0;
            for (let k = 0; k < n; k++) { a += TAU * f * (1 + bend * k / n) / RATE; out[at + k] += Math.sin(a) * Math.sin(Math.PI * k / n) * loud; }
            t += long + between(d, 0.03, 0.1);
            if (d() < 0.6) f = between(d, 2500, 3900);
        }
        return done(out, 0.4);
    }
    function wings() {
        const d = dice(41), air = band(900, 0.7);
        return done(fill(1.1, function (t) { const beat = t * 10.5 % 1; return air(d() * 2 - 1) * Math.exp(-beat * 5) * smooth(beat / 0.06) * (1 - t / 1.1); }), 0.5, 0.01, 0.1);
    }

    /* ---------- doors ---------- */

    const TINY = function (f, long) { return fill(long, function (t) { return (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * f * 2.76 * t) * Math.exp(-t / 0.12) + 0.12 * Math.sin(TAU * f * 5.4 * t) * Math.exp(-t / 0.05)) * Math.exp(-t / (long * 0.28)); }); };
    const clack = function (seed, f) { const d = dice(seed), wood = band(f, 1.6); return fill(0.09, function (t) { return wood(d() * 2 - 1) * Math.exp(-t / 0.012) + 0.5 * Math.sin(TAU * f * 0.4 * t) * Math.exp(-t / 0.018); }); };
    /* old wood on old hinges */
    function creak(seed, long) {
        const d = dice(seed), one = band(640, 9), two = band(1330, 8);
        let a = 0;
        return fill(long, function (t) {
            const k = t / long;
            a += (34 + 46 * Math.sin(Math.PI * k) + 6 * Math.sin(TAU * 3.1 * t)) / RATE;
            const rub = a % 1 < 0.08 ? 1 : 0;
            return (one(rub * (0.7 + 0.6 * d())) + 0.6 * two(rub)) * Math.pow(Math.sin(Math.PI * k), 0.8);
        });
    }
    /* somebody steps up to a door: only the handle */
    function handle() { const out = blank(0.24); add(out, clack(51, 1900), 0, 0.7); add(out, clack(52, 1300), 0.09, 1); return done(out, 0.4); }
    function door(kind) {
        const out = blank(1.7);
        add(out, clack(53, 1200), 0, 1);
        if (kind === 'arcade') {                                     /* it slides, and the arcade says hello */
            const d = dice(54), air = band(1100, 0.8);
            add(out, fill(0.5, function (t) { return air(d() * 2 - 1) * Math.sin(Math.PI * t / 0.5); }), 0.04, 0.9);
            [659.3, 880, 1108.7, 1318.5].forEach(function (f, i) { add(out, fill(0.16, function (t) { return (t * f % 1 < 0.25 ? 0.75 : -0.25) * Math.exp(-t / 0.06); }), 0.34 + i * 0.09, 0.3); });
        } else add(out, creak(kind === 'lounge' ? 55 : 57, 0.75), 0.06, 0.8);
        if (kind === 'lounge') { add(out, TINY(1568, 0.9), 0.34, 0.26); add(out, TINY(2093, 0.8), 0.46, 0.2); }      /* a small bell over the door */
        if (kind === 'hall') { add(out, clack(58, 2500), 0.72, 0.9); add(out, clack(59, 2300), 0.93, 0.5); add(out, clack(60, 2700), 1.01, 0.3); }      /* somebody is playing */
        const soft = low(3800);
        for (let i = 0; i < out.length; i++) out[i] = soft(out[i]);
        return done(out, 0.6, 0.001, 0.2);
    }

    /* ---------- instruments: one note each, sound.js plays it higher or lower ---------- */

    const pitch = function (midi) { return 440 * Math.pow(2, (midi - 69) / 12); };
    /* A string that is plucked near its end: a wave that runs round and round in a circle as long as the string and gets softer
       each time. It begins with the same mix of overtones for every note, so none of them sticks out. */
    function string(midi) {
        const f = pitch(midi), d = dice(midi), dull = Math.max(0.12, Math.min(0.5, 95 / f)), whole = RATE / f - dull,      /* dull: how much softer the high overtones get each time */
             n = Math.floor(whole), part = whole - n, ring = new Float32Array(n + 1), LONG = 2.3, hold = Math.pow(0.001, 1 / (f * (midi < 55 ? 3.4 : 2.6)));
        for (let h = 1; h * f < 6000; h++) {
            const loud = Math.sin(Math.PI * 0.19 * h) / Math.pow(h, 1.05) / (1 + Math.pow(h * f / 2600, 2)), turn = d();
            for (let i = 0; i <= n; i++) ring[i] += loud * Math.sin(TAU * (h * i / whole + turn));
        }
        const box = band(196, 1.6), out = blank(LONG);
        let at = 0, was = 0;
        for (let i = 0; i < out.length; i++) {
            const a = ring[at], b = ring[(at + 1) % (n + 1)], v = b + (a - b) * part;      /* between two numbers, so that every note is in tune */
            ring[at] = hold * (v + (was - v) * dull);
            was = v;
            at = (at + 1) % (n + 1);
            out[i] = v + 0.7 * box(v);
        }
        /* all notes equally loud for the ear, not just at their highest spot */
        let sum = 0;
        for (let i = 0; i < RATE * 0.6; i++) sum += out[i] * out[i];
        const loud = 0.16 / Math.sqrt(sum / (RATE * 0.6));
        return done(out, Math.min(0.95, loud * out.reduce(function (m, v) { return Math.max(m, Math.abs(v)); }, 0)), 0.003, 0.5);
    }
    function musicBox(midi) {
        const f = pitch(midi);
        return done(fill(2.4, function (t) { return Math.sin(TAU * f * t) * Math.exp(-t / 0.62) + 0.2 * Math.sin(TAU * f * 2 * t) * Math.exp(-t / 0.4) + 0.16 * Math.sin(TAU * f * 4.02 * t) * Math.exp(-t / 0.09); }), 0.7, 0.004, 0.4);
    }
    const kick = function () { let a = 0; return done(fill(0.22, function (t) { a += TAU * (55 + 150 * Math.exp(-t / 0.025)) / RATE; return Math.sin(a) * Math.exp(-t / 0.07); }), 0.8, 0.002, 0.05); };
    const snare = function () { const d = dice(71), f = band(1900, 0.6); return done(fill(0.18, function (t) { return f(d() * 2 - 1) * Math.exp(-t / 0.045) + 0.35 * Math.sin(TAU * 190 * t) * Math.exp(-t / 0.03); }), 0.6, 0.002, 0.04); };
    const hat = function () { const d = dice(72), f = high(5200); return done(fill(0.07, function (t) { return f(d() * 2 - 1) * Math.exp(-t / 0.014); }), 0.4, 0.001, 0.01); };

    /* ---------- the list: what the first minute needs comes first ---------- */

    const STRINGS = [38, 42, 46, 50, 54, 58, 62, 66, 70, 74, 78], BOXES = [69, 76, 83, 90];
    const SOUNDS = {};
    [1, 2, 3, 4].forEach(function (i) { SOUNDS['stone' + i] = function () { return stone(10 + i); }; SOUNDS['snow' + i] = function () { return snow(20 + i); }; });
    STRINGS.forEach(function (m) { SOUNDS['string' + m] = function () { return string(m); }; });
    BOXES.forEach(function (m) { SOUNDS['box' + m] = function () { return musicBox(m); }; });
    Object.assign(SOUNDS, {
        fountain: fountain, sea: sea, wings: wings, coo1: function () { return coo(31); }, coo2: function () { return coo(32); }, gull1: function () { return gull(33); }, gull2: function () { return gull(34); },
        chirp1: function () { return chirp(35); }, chirp2: function () { return chirp(36); }, chirp3: function () { return chirp(39); }, chirp4: function () { return chirp(38); },
        handle: handle, doorLounge: function () { return door('lounge'); }, doorArcade: function () { return door('arcade'); }, doorHall: function () { return door('hall'); }
    });
    /* only at New Year, so only made then */
    const PARTY = {
        crowd: crowd, cheer: cheer, tick: function () { return tick(880); }, tock: function () { return tick(1174.7); }, bell: bell, horn1: function () { return horn(110); }, horn2: function () { return horn(82.4); },
        whistle1: function () { return whistle(61, 900, 1900); }, whistle2: function () { return whistle(62, 1100, 2300); }, whistle3: function () { return whistle(63, 760, 1650); },
        boom1: function () { return boom(64, 1.5, 1); }, boom2: function () { return boom(65, 1.7, 1.12); }, boom3: function () { return boom(66, 1.4, 0.9); }, big: function () { return boom(67, 2.4, 1.4); }, pop1: function () { return pop(68); }, pop2: function () { return pop(69); },
        crackle1: function () { return crackle(73, 1, 70, 0.02); }, crackle2: function () { return crackle(74, 1.1, 90, 0.02); }, rain: function () { return crackle(75, 1.7, 150, 0.05); }, kick: kick, snare: snare, hat: hat
    };
    const LOOPS = ['fountain', 'sea', 'crowd'];

    function make(name) { return (SOUNDS[name] || PARTY[name])(); }

    return { RATE: RATE, NAMES: Object.keys(SOUNDS), PARTY: Object.keys(PARTY), LOOPS: LOOPS, STRINGS: STRINGS, BOXES: BOXES, make: make, kit: { TAU: TAU, dice: dice, fill: fill, add: add, low: low, high: high, band: band, done: done, smooth: smooth, snow: snow, note: musicBox } };
});
