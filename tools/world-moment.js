/* ============================================================
   Whale World — a whole whale at one moment, as pixels.

       const moment = require('./world-moment.js');
       moment.of({ set, layers }, 'right', 'walk', ms, clock)
       moment.loop({ set, layers })     how many ms until all of it repeats

   The game lets the browser put a whale together (whale-art.js).
   This does the same without a browser: for the tests, for looking
   at a whale enlarged, and later for GIFs. One GIF of a whale is
   every 50 ms from clock 0 to loop(whale): 3.6 seconds, or 7.2 with
   ears, a wing, a blink or a tear. Pictures that stay the same can be
   one longer frame.
   ============================================================ */

'use strict';

const Effects = require('../world/whale-effects.js');

/* set: the frames of whale-walk.js; layers: what moves on them (whale-effects.js); ms: how long it stands
   or walks; clock: the time that everything else follows. Gives RGBA pixels, set.w by set.h. */
function of(whale, view, move, ms, clock, calm) {
    const set = whale.set, frames = set[move][view], n = Math.floor(ms / set[move].ms) % frames.length;
    const out = frames[n].slice(), step = Math.floor(clock / Effects.STEP);
    whale.layers.forEach(function (l) {
        const p = Effects.now(l, set, view, move, n, step, calm), picture = p && p.picture;
        if (!p) return;
        for (let y = 0; y < p.h; y++) {
            for (let x = 0; x < p.w; x++) {
                const from = (y * p.w + (view === 'left' ? p.w - 1 - x : x)) * 4, a = picture[from + 3] / 255;
                const X = p.x + x, Y = p.y + y, to = (Y * set.w + X) * 4;
                if (!a || X < 0 || Y < 0 || X >= set.w || Y >= set.h) continue;
                const below = out[to + 3] / 255 * (1 - a), sum = a + below;
                for (let c = 0; c < 3; c++) out[to + c] = Math.round((picture[from + c] * a + out[to + c] * below) / sum);
                out[to + 3] = Math.round(sum * 255);
            }
        }
    });
    return out;
}

function loop(whale) {
    return Math.max.apply(null, [Effects.LOOP].concat(whale.layers.map(function (l) { return (l.poses ? l.poses.idle[0] : l).show.length * Effects.STEP; })));
}

module.exports = { of: of, loop: loop };
