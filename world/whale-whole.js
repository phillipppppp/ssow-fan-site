/* ============================================================
   Whale World — everything that moves on a whale, put together.

       whole(art, traits)
         { set: its finished frames (whale-walk.js),
           layers: all that moves on them, in the order to draw them,
           strong: [{ name, steps: is it strong at this step of the loop }] }

   whale-effects.js   smoke, fire, halo, hologram, lasers
   whale-shines.js    gold, ice and jewels
   whale-moves.js     fourteen more, from propeller to goldfish

   Also makes them take turns: never more than two strong effects at
   the same moment. Shines wait for the laser. The skins that flow or
   flash come last and use the time that is left.

   Works in the browser (window.WhaleWhole) and in Node.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./whale-effects.js'), require('./whale-marks.js'), require('./whale-shines.js'), require('./whale-moves.js'));
    else root.WhaleWhole = factory(root.WhaleEffects, root.WhaleMarks, root.WhaleShines, root.WhaleMoves);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Effects, Marks, Shines, Moves) {
    'use strict';

    const STEPS = Marks.STEPS, MOST = 2;
    const SHORT = 14;                    /* a skin needs at least this many steps, or it stays still */

    function steps(yes) { return Array.from({ length: STEPS }, function (_, s) { return yes(s); }); }

    /* when the first eight traits are strong: fire always, a hologram while it glitches, a laser while it is out */
    function strongOnes(layers) {
        const list = [];
        layers.forEach(function (l) {
            if (l.name === 'flame') list.push({ name: 'Flames', steps: steps(function () { return true; }) });
            if (l.name === 'laser') list.push({ name: 'Laser', steps: steps(function (s) { return l.show[s] >= 0; }) });
            if (l.name === 'hologram') {
                const rest = l.show.slice().sort(function (a, b) { return l.show.filter(function (k) { return k === b; }).length - l.show.filter(function (k) { return k === a; }).length; })[0];
                list.push({ name: 'Hologram Hat', steps: steps(function (s) { return l.show[s] !== rest; }) });
            }
        });
        return list;
    }

    /* the longest time in a row in which one more strong effect fits: { start, long } */
    function room(strong) {
        const fits = steps(function (s) { return strong.filter(function (one) { return one.steps[s]; }).length < MOST; });
        let best = { start: 0, long: 0 };
        if (fits.every(Boolean)) return { start: 0, long: STEPS };
        for (let from = 0; from < STEPS; from++) {
            let long = 0;
            while (long < STEPS && fits[(from + long) % STEPS]) long++;
            if (long > best.long) best = { start: from, long: long };
        }
        return best;
    }

    function whole(art, traits) {
        const fx = Effects.of(art, traits), moves = Moves.of(fx.art, traits), shines = Shines.of(moves.art, traits);
        const strong = strongOnes(fx.layers);
        moves.strong.forEach(function (one) { strong.push({ name: one.name, steps: steps(function (s) { return s >= one.from && s < one.to; }) }); });
        shines.forEach(function (one) { strong.push({ name: one.name, steps: steps(function (s) { return s >= one.start && s < one.start + one.long; }) }); });

        const set = Marks.follow(moves.art, fx.traits, shines.concat(moves.bodies)), body = [];
        moves.bodies.forEach(function (one) {
            let time = null;
            if (one.strong) {
                time = room(strong);
                if (time.long < SHORT) return;
                /* in the middle of its room */
                if (time.long > one.most) time = { start: (time.start + Math.floor((time.long - one.most) / 2)) % STEPS, long: one.most };
                strong.push({ name: one.name, steps: steps(function (s) { return (s - time.start + STEPS) % STEPS < time.long; }) });
            }
            one.films(time).forEach(function (film) { body.push(Marks.layer(set, one, film)); });
        });
        shines.forEach(function (one) { body.push.apply(body, one.layers(set)); });
        /* under smoke, fire and beams */
        return { set: set, layers: body.concat(moves.layers, fx.layers), strong: strong };
    }

    return { whole: whole };
});
