/* ============================================================
   Whale World — the sounds of the snowballs, made out of numbers like
   every other sound of the town.

       require('./snow-sound.js').hit()     the sound as numbers from -1 to 1, see sound-make.js

   CREDITS / LICENSE: no recordings, no samples and nothing from the
   internet: original to this site, CC0 like our other code-made assets.

   In the browser this file runs beside the game, as a worker: snow.js
   starts it, it makes all of them once, sends them, and then null. It
   also runs in Node, for the tests.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) { module.exports = factory(require('./sound-make.js')); return; }
    root.importScripts('sound-make.js');
    const all = factory(root.WorldSoundMake);
    Object.keys(all).forEach(function (name) { const data = all[name](); root.postMessage({ name: name, data: data }, [data.buffer]); });
    root.postMessage(null);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Make) {
    'use strict';

    const K = Make.kit;
    /* snow that bursts: a soft thump with much powder. deep: how high the thump is; dust: how long the powder falls */
    function burst(seed, long, deep, thump, dust) {
        const d = K.dice(seed), cloud = K.low(1500), cloud2 = K.low(2600), powder = K.band(2300, 0.5), grains = K.snow(seed);
        let a = 0;
        const out = K.fill(long, function (t) {
            const n = d() * 2 - 1;
            a += K.TAU * deep * (1 + 1.1 * Math.exp(-t / 0.018)) / Make.RATE;
            return thump * Math.sin(a) * Math.exp(-t / 0.045) + 1.7 * cloud(cloud2(n)) * Math.exp(-t / 0.028) + 0.3 * powder(n) * K.smooth(t / 0.02) * Math.exp(-t / dust);
        });
        return K.done(K.add(out, grains, 0.015, 0.4), 0.7, 0.002, long * 0.4);
    }
    return {
        /* two flippers press snow together */
        scoop: function () { const out = K.fill(0.36, function () { return 0; }); return K.done(K.add(K.add(out, K.snow(81), 0, 0.8), K.snow(82), 0.09, 1), 0.5, 0.004, 0.05); },
        /* only air: it gets quicker and is gone */
        'throw': function () { const d = K.dice(83), air = K.band(700, 1.1), soft = K.low(3200); return K.done(K.fill(0.24, function (t) { const k = t / 0.24; air.to(650 + 1500 * Math.sin(Math.PI * Math.pow(k, 0.7))); return soft(air(d() * 2 - 1)) * Math.pow(Math.sin(Math.PI * Math.pow(k, 0.6)), 1.5); }), 0.45, 0.01, 0.05); },
        land: function () { return burst(84, 0.3, 105, 0.35, 0.07); },
        hit: function () { return burst(85, 0.42, 165, 0.95, 0.1); },
        /* a hit from far away: two small bells on top */
        shot: function () { const out = K.add(K.fill(1.1, function () { return 0; }), burst(86, 0.42, 165, 0.95, 0.1), 0, 1); K.add(out, K.note(83), 0.05, 0.24); return K.done(K.add(out, K.note(90), 0.14, 0.22), 0.75, 0.002, 0.4); }
    };
});
