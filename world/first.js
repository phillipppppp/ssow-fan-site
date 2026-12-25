/* ============================================================
   Whale World — runs before anything is drawn.

   Dark or light buttons, as on the other pages (see theme.js), and:
   is this page shown inside somebody else's page? Then there is no
   entrance here, only a link to the real one (see gate.js), so nobody
   can put a trap around it.
   ============================================================ */

(function (d) {
    'use strict';

    let t = null;
    try { t = localStorage.getItem('ssow-theme'); } catch (e) { /* as the device likes it */ }
    if (t !== 'dark' && t !== 'light') t = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    d.setAttribute('data-theme', t);
    if (window.top !== window.self) d.setAttribute('data-framed', '');
})(document.documentElement);
