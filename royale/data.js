/* ============================================================
   Whale Royale — every number you might want to change.

   Distances are in map units (about one screen pixel at normal
   zoom), speeds in units per second.
   ============================================================ */

(function (root) {
    'use strict';
    const R = root.Royale = root.Royale || {};

    R.data = {
        match: {
            players: 21,                /* you + 20 bots */
            traitWhales: 4              /* at least this many bots have a trait from the list below */
        },

        /* the traits that matter in this game (the OG collection's own names) */
        traits: {
            Fin: ['Trident', 'Staff', 'Diamond Hands', 'Jewels'],
            Skin: ['Lightning', 'Ice', 'Gold']
        },

        /* anyone can play as these: real OG whales without a trait above */
        guests: [3906, 3767, 6193, 2787, 591, 288],

        whale: {
            size: 78,                   /* how big a whale is drawn */
            radius: 26,                 /* how big it is for bumping into things */
            grip: 9,                    /* how quickly it reaches full speed (higher = snappier) */
            speed: { deep: 265, shallow: 250, sand: 215, dock: 230 }
        }
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);
