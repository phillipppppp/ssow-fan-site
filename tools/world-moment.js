/* ============================================================
   Whale World — a whole whale at one moment, as pixels.

       const moment = require('./world-moment.js');
       moment.of({ set, layers }, 'right', 'walk', ms, clock)

   The game lets the browser put a whale together (whale-art.js).
   This does the same without a browser: for the tests, for looking
   at a whale enlarged, and later for GIFs. One GIF of a whale is
   every 50 ms from clock 0 to 3600; pictures that stay the same can
   be one longer frame.
   ============================================================ */

'use strict';

const Effects = require('../world/whale-effects.js');

/* set: the frames of whale-walk.js; layers: what moves on them (whale-effects.js); ms: how long it stands
   or walks; clock: the time that everything else follows. Gives RGBA pixels, set.w by set.h. */
function of(whale, view, move, ms, clock, calm) {
    const set = whale.set, frames = set[move][view], n = Math.floor(ms / set[move].ms) % frames.length;
    const out = frames[n].slice(), step = Math.floor(clock % Effects.LOOP / Effects.STEP);
    whale.layers.forEach(function (l) {
        const k = (calm ? l.calm : l.show)[step];
        if (k < 0) return;
        const picture = l.pictures[k], at = Effects.place(l, set, view, move, n);
        for (let y = 0; y < l.h; y++) {
            for (let x = 0; x < l.w; x++) {
                const from = (y * l.w + (view === 'left' ? l.w - 1 - x : x)) * 4, a = picture[from + 3] / 255;
                const X = at[0] + x, Y = at[1] + y, to = (Y * set.w + X) * 4;
                if (!a || X < 0 || Y < 0 || X >= set.w || Y >= set.h) continue;
                const below = out[to + 3] / 255 * (1 - a), sum = a + below;
                for (let c = 0; c < 3; c++) out[to + c] = Math.round((picture[from + c] * a + out[to + c] * below) / sum);
                out[to + 3] = Math.round(sum * 255);
            }
        }
    });
    return out;
}

module.exports = { of: of };
