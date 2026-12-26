/* ============================================================
   Whale World — the picture that Discord and X show under a link to
   the town: images/world-link.jpg, 1200 x 630.

       node tools/world-link.js

   The real square at sunset, with a few of the whales from the tests.
   Their pictures are only on the owner's computer (originals/), so the
   result is in the repo. Run it again when the square has changed.
   ============================================================ */

'use strict';

const fs = require('fs');
const path = require('path');
const B = require('./world-browser.js');
const P = require('./world-pictures.js');

/* [whale, x, y, which way it looks, does it walk] */
const WHO = [[2804, 800, 1030, 'right', 'idle'], [5172, 872, 1046, 'right', 'walk'], [4890, 996, 1046, 'left', 'idle'], [1145, 1068, 1030, 'left', 'walk']];

(async function () {
    await B.serve();
    const b = await B.open({ w: 1200, h: 630 });
    await b.go();
    await b.when(18, 6, [2026, 5, 15]);
    await b.snow(false);
    const all = WHO.map(function (w) { const one = P.whale(w[0]); return { id: w[0], x: w[1], y: w[2], view: w[3], move: w[4], art: Array.from(one.art), traits: one.traits }; });
    await b.eval('(function (all) { World.scene.whales.length = 0; all.forEach(function (w) { World.scene.whales.push(Object.assign(WorldGame.whale(w.x, w.y), { view: w.view, way: w.view, move: w.move, ms: 210, whale: WhaleArt.from(Uint32Array.from(w.art), w.traits, w.id) })); }); World.me.x = 934; World.me.y = 914; World.me.tag = null;'
        + 'document.querySelectorAll(".Bar,.Zoom,.Hint,.Stick,.Door,.Tags,.Gate-card").forEach(function (e) { e.style.display = "none"; });'
        + 'const t = document.querySelector(".Gate-title"); document.getElementById("gate").hidden = false; t.style.visibility = "visible"; t.style.fontSize = "104px"; t.style.marginTop = "-6px"; return 0; })(' + JSON.stringify(all) + ')');
    await b.view('far');
    await b.eval('document.fonts.ready.then(function () {})');
    await b.settle();
    const shot = await b.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 }), file = path.join(__dirname, '..', 'images', 'world-link.jpg');
    fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
    console.log('images/world-link.jpg  ' + Math.round(fs.statSync(file).size / 1024) + ' KB');
    await b.close();
    B.stop();
    setTimeout(function () { process.exit(0); }, 1400);
})().catch(function (e) { console.error(e); process.exit(1); });
