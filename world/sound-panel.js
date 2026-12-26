/* ============================================================
   Whale World — the sound buttons in the upper right corner.

       WorldSoundPanel.start({ sound, bar, town })

   The loudspeaker turns everything off and on again. The button beside
   it opens two sliders, one for the music and one for the sounds. What
   you choose is remembered, see sound.js.
   ============================================================ */

(function () {
    'use strict';

    const make = function (tag, set, inside) { const e = Object.assign(document.createElement(tag), set || {}); (inside || []).forEach(function (one) { e.append(one); }); return e; };
    const picture = function (paths) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('aria-hidden', 'true'); paths.forEach(function (d) { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); }); return s; };
    const BOX = 'M3 8v4h3l4 4V4L6 8z', LOUD = [BOX, 'M13 7.5q2 2.5 0 5', 'M15.5 5q4 5 0 10'], QUIET = [BOX, 'M13.5 7.5l4.5 5', 'M18 7.5l-4.5 5'];
    const SLIDERS = ['M3 6h14', 'M3 14h14', 'M7 3.5v5', 'M13 11.5v5'];

    function start(o) {
        const sound = o.sound;
        if (!sound.can) return;
        const mute = make('button', { id: 'mute', type: 'button' }), more = make('button', { id: 'mixer', type: 'button', title: 'Music and sounds' }, [picture(SLIDERS)]), menu = make('div', { id: 'mixer-menu', className: 'Menu', hidden: true });
        more.setAttribute('aria-label', 'Music and sounds');
        more.setAttribute('aria-controls', 'mixer-menu');

        const slider = function (name, text) {
            const field = make('input', { id: 'volume-' + name, type: 'range', min: 0, max: 100, step: 5 });
            field.addEventListener('input', function () { const v = { mute: false }; v[name] = Number(field.value) / 100; sound.set(v); show(); });
            /* the arrow keys walk again after the mouse or a finger let go */
            field.addEventListener('pointerup', function () { field.blur(); });
            menu.append(make('label', { className: 'Volume' }, [make('span', { textContent: text }), field]));
            return field;
        };
        const music = slider('music', 'Music'), sounds = slider('sounds', 'Sounds');

        function show() {
            const v = sound.volumes(), text = v.mute ? 'Turn the sound on' : 'Turn the sound off';
            mute.replaceChildren(picture(v.mute ? QUIET : LOUD));
            mute.title = text;
            mute.setAttribute('aria-label', text);
            music.value = Math.round(v.music * 100);
            sounds.value = Math.round(v.sounds * 100);
            [music, sounds].forEach(function (f) { f.style.setProperty('--at', f.value + '%'); });
        }
        function open(yes) { menu.hidden = !yes; more.setAttribute('aria-expanded', yes); }
        mute.addEventListener('click', function () { sound.set({ mute: !sound.volumes().mute }); show(); });
        more.addEventListener('click', function () { open(menu.hidden); });
        o.town.addEventListener('pointerdown', function () { open(false); });
        window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { open(false); more.focus(); } });
        show();
        open(false);
        o.bar.append(make('div', { className: 'Sound' }, [mute, more, menu]));
    }

    window.WorldSoundPanel = { start: start };
})();
