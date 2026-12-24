/* ============================================================
   Whale World — shadows on the ground.

   There is one sun for the whole town: it stands to the left, a bit in
   front of the houses. So every shadow falls to the right and a little
   to the back, and the front walls stay bright.

   A thing says how much room it takes, as simple solid shapes:
       ['box' or 'oval', left, foot, wide, deep, from, to]
   left and foot: where its left side and its near edge are on the
   ground, from the left side and the foot of the thing. wide, deep: its
   size on the ground. from, to: between which heights it is solid.

   shadow(solids, put) calls put(x, y) for every spot in the shadow.
   ============================================================ */

'use strict';

/* so far does the shadow move for every pixel of height */
const SUN = { right: 0.42, back: 0.12 };

function shadow(solids, put) {
    solids.forEach(function (s) {
        const [kind, left, foot, wide, deep, from, to] = s;
        for (let high = from; high <= to; high += 2) {
            const X = Math.round(left + high * SUN.right), Y = Math.round(foot - deep - high * SUN.back);
            for (let y = 0; y < deep; y++) {
                const k = (y + 0.5 - deep / 2) / (deep / 2), half = kind === 'oval' ? wide / 2 * Math.sqrt(Math.max(0, 1 - k * k)) : wide / 2;
                for (let x = Math.round(wide / 2 - half); x < Math.round(wide / 2 + half); x++) put(X + x, Y + y);
            }
        }
    });
}

module.exports = { SUN: SUN, shadow: shadow };
