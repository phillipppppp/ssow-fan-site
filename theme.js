/* ============================================================
   Theme switch: the 🌙/☀️ button in the top menu, on every page.

   The tiny script at the top of each page has already set
   <html data-theme="light|dark"> before anything was drawn, from
   the visitor's own pick or else the device setting, and the button
   is in each page's menu markup (CSS shows the moon or the sun from
   data-theme, so nothing moves or flickers on load). This file:
     - makes the button work (and adds one to any menu without it);
     - remembers a pick in localStorage 'ssow-theme';
     - with no pick, follows the device, live (e.g. at sunset);
     - picking the same mode as the device forgets the pick, so the
       site goes back to following the device;
     - keeps other open tabs in step;
     - tells canvas-drawn pages with a 'ssow-theme' window event
       (event.detail.theme) and window.SSOWTheme.color('--name').
   All colours themselves live in theme.css.
   ============================================================ */

(function () {
    'use strict';

    var KEY = 'ssow-theme';
    var root = document.documentElement;
    var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    var buttons = [];

    function device() { return media && media.matches ? 'dark' : 'light'; }

    function stored() {
        try {
            var t = localStorage.getItem(KEY);
            return t === 'dark' || t === 'light' ? t : null;
        } catch (e) { return null; }
    }

    function current() { return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }

    function label(button) {
        var text = current() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
        button.setAttribute('aria-label', text);
        button.title = text;
    }

    function apply(theme) {
        var changed = current() !== theme;
        root.setAttribute('data-theme', theme);
        root.style.colorScheme = theme;
        buttons.forEach(label);
        if (!changed) return;
        var event;
        try { event = new CustomEvent('ssow-theme', { detail: { theme: theme } }); }
        catch (e) { event = document.createEvent('CustomEvent'); event.initCustomEvent('ssow-theme', false, false, { theme: theme }); }
        window.dispatchEvent(event);
    }

    function choose(theme) {
        try {
            if (theme === device()) localStorage.removeItem(KEY);
            else localStorage.setItem(KEY, theme);
        } catch (e) { /* private mode: it still switches, just isn't remembered */ }
        apply(theme);
    }

    function toggle() { choose(current() === 'dark' ? 'light' : 'dark'); }

    function icon(cls, glyph) {
        var span = document.createElement('span');
        span.className = cls;
        span.setAttribute('aria-hidden', 'true');
        span.textContent = glyph;
        return span;
    }

    function mount() {
        var navs = document.querySelectorAll('.Nav');
        for (var i = 0; i < navs.length; i++) {
            if (navs[i].querySelector('.Theme-toggle')) continue;
            var button = document.createElement('button');
            button.type = 'button';
            button.className = 'Theme-toggle';
            button.appendChild(icon('Theme-toggle-moon', '🌙'));
            button.appendChild(icon('Theme-toggle-sun', '☀️'));
            navs[i].appendChild(button);
        }
        var all = document.querySelectorAll('.Theme-toggle');
        for (var j = 0; j < all.length; j++) {
            if (buttons.indexOf(all[j]) !== -1) continue;
            all[j].addEventListener('click', toggle);
            buttons.push(all[j]);
            label(all[j]);
        }
    }

    function follow() { apply(stored() || device()); }

    if (media) {
        if (media.addEventListener) media.addEventListener('change', follow);
        else if (media.addListener) media.addListener(follow);
    }
    window.addEventListener('storage', function (e) { if (e.key === KEY || e.key === null) follow(); });
    /* a page brought back by the Back button keeps its old look: check again */
    window.addEventListener('pageshow', follow);

    window.SSOWTheme = {
        get: current,
        set: choose,
        color: function (name) { return getComputedStyle(root).getPropertyValue(name).trim(); }
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
    else mount();
})();
