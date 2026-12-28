/* ============================================================
   Whale World — the pictures on its own page (whale-world.html),
   taken from the real game: images/world-page/*.webp

       node tools/world-page-art.js

   The same four whales as in the link picture (world-link.js). Their
   pictures are only on the owner's computer (originals/), so the
   results are in the repo. Run it again when the square has changed.
   ============================================================ */

'use strict';

const fs = require('fs');
const path = require('path');
const B = require('./world-browser.js');
const P = require('./world-pictures.js');

const OUT = path.join(__dirname, '..', 'images', 'world-page');
/* name, size, view, [hour, minute, date], snow, where the camera looks, and the whales: [whale, x, y, which way it looks, does it walk] */
const SHOTS = [
    ['town', 1600, 760, 'far', [18, 6], false, [934, 930], [[5271, 770, 1034, 'right', 'idle'], [5608, 868, 1050, 'right', 'walk'], [1212, 1000, 1050, 'left', 'walk'], [2724, 1096, 1034, 'left', 'idle']]],
    ['walk', 800, 600, 'close', [12, 0], false, [930, 1050], [[5608, 895, 1072, 'right', 'walk'], [1212, 965, 1072, 'left', 'walk']]],
    ['doors', 800, 600, 'normal', [21, 30], false, [1230, 520], [[2724, 1190, 590, 'right', 'walk']]],
    ['snow', 800, 600, 'normal', [16, 0, [2026, 11, 28]], true, [934, 1010], [[5271, 860, 1060, 'right', 'idle'], [1212, 1000, 1060, 'left', 'walk']]],
    ['new-year', 800, 600, 'far', [0, 0, [2027, 0, 1], 24], false, null, []]
];

(async function () {
    const only = process.argv[2];
    fs.mkdirSync(OUT, { recursive: true });
    await B.serve();
    for (const [name, w, h, view, when, snow, at, who] of SHOTS.filter(function (s) { return !only || s[0] === only; })) {
        const b = await B.open({ w: w, h: h });
        await b.go();
        await b.when(when[0], when[1], when[2], when[3]);
        await b.snow(snow);
        const all = who.map(function (one) { const p = P.whale(one[0]); return { id: one[0], x: one[1], y: one[2], view: one[3], move: one[4], art: Array.from(p.art), traits: p.traits }; });
        const eye = at || [394, 900];
        await b.eval('(function (all, eye) { World.scene.whales.length = 0; all.forEach(function (w) { World.scene.whales.push(Object.assign(WorldGame.whale(w.x, w.y), { view: w.view, way: w.view, move: w.move, ms: 210, whale: WhaleArt.from(Uint32Array.from(w.art), w.traits, w.id) })); }); World.me.x = eye[0]; World.me.y = eye[1]; World.me.tag = null;'
            + 'document.querySelectorAll(".Bar,.Zoom,.Hint,.Stick,.Door,.Tags,.Gate,.Count,.Wish,.Chat").forEach(function (e) { e.style.display = "none"; }); return 0; })(' + JSON.stringify(all) + ',' + JSON.stringify(eye) + ')');
        await b.view(view);
        await b.settle();
        const shot = await b.send('Page.captureScreenshot', { format: 'webp', quality: 86 }), file = path.join(OUT, name + '.webp');
        fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
        console.log('images/world-page/' + name + '.webp  ' + Math.round(fs.statSync(file).size / 1024) + ' KB');
        await b.close();
    }
    B.stop();
    setTimeout(function () { process.exit(0); }, 1400);
})().catch(function (e) { console.error(e); process.exit(1); });
