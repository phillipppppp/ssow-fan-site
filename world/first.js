/* ============================================================
   Whale World — runs before anything is drawn.

   Dark or light buttons, as on the other pages (see theme.js), and:
   is this page shown inside somebody else's page? Then there is no
   entrance here, only a link to the real one (see gate.js), so nobody
   can put a trap around it.

   And at /world, without the slash at the end, the browser would look for
   everything of this page in the wrong folder: on to /world/.
   ============================================================ */

(function (d) {
    'use strict';

    const at = window.location;
    if (/\/world$/.test(at.pathname)) { at.replace(at.pathname + '/' + at.search + at.hash); return; }

    let t = null;
    try { t = localStorage.getItem('ssow-theme'); } catch (e) { /* as the device likes it */ }
    if (t !== 'dark' && t !== 'light') t = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    d.setAttribute('data-theme', t);
    if (window.top !== window.self) d.setAttribute('data-framed', '');
})(document.documentElement);
