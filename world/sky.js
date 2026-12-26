/* ============================================================
   Whale World — the sky: which light belongs to which time.

       WorldSky.light(new Date())    { from: 'day', to: 'sunset', k: 0.3, next: null }
       WorldSky.snow(new Date())     is it winter on the square?

   The time is the one where the player is. The light goes slowly from
   one look to the other: k says how far it is, 0 is still all `from`.
   `next` names the look that begins soon, so that draw.js can paint its
   shadows in time.

   What the looks look like is in draw.js. Only plain sums in here, for
   tools/test-world-sky.js.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.WorldSky = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const MINUTE = 60000, DAY = 1440;
    const SOON = 4 * MINUTE;

    /* [hour, minute, look]: from one line to the next the light stays or slowly turns into the other look */
    const TABLE = [
        [0, 0, 'night'], [5, 0, 'night'],
        [5, 20, 'dawn'], [5, 40, 'dawn'],
        [6, 0, 'sunrise'], [6, 15, 'sunrise'],
        [7, 0, 'day'], [17, 0, 'day'],
        [18, 0, 'sunset'], [18, 15, 'sunset'],
        [19, 0, 'night']
    ];
    /* the same as minutes, for today and tomorrow */
    const LINES = [0, DAY].flatMap(function (more) { return TABLE.map(function (l) { return { at: (more + l[0] * 60 + l[1]) * MINUTE, look: l[2] }; }); });

    /* soon: how many ms before a look begins to come it is named in `next` */
    function light(date, soon) {
        const now = date.getHours() * 60 * MINUTE + date.getMinutes() * MINUTE + date.getSeconds() * 1000 + date.getMilliseconds();
        let i = 0;
        while (LINES[i + 1].at <= now) i++;
        const a = LINES[i], b = LINES[i + 1], k = a.look === b.look ? 0 : (now - a.at) / (b.at - a.at);
        let j = i + 1;
        while (LINES[j].look === LINES[j + 1].look) j++;
        return { from: a.look, to: b.look, k: k * k * (3 - 2 * k), next: LINES[j].at - now <= (soon || SOON) ? LINES[j + 1].look : null };
    }

    /* December, and the first winter until the end of January 2027 */
    function snow(date) { return date.getMonth() === 11 || (date.getMonth() === 0 && date.getFullYear() === 2027); }

    return { light: light, snow: snow };
});
