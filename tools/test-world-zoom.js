/* ============================================================
   Whale World — tests for zooming: how big the pixels are in each of
   the three views, the way from one to the other, fingers, the mouse
   wheel and the Z key.

       node tools/test-world-zoom.js

   Only the rules, without a browser. The page itself is tested in
   tools/test-world-page.js.
   ============================================================ */

'use strict';

const assert = require('assert');
const Zoom = require('../world/zoom.js');
const Draw = require('../world/draw.js');
const Map_ = require('../world/map.js');

const HAT = 102;                         /* so high is a whale with the tallest hat */
let passed = 0, failed = 0;
function test(name, run) {
    try { run(); passed++; console.log('ok    ' + name); }
    catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e && e.message || e).split('\n').slice(0, 6).join('\n        ')); }
}
const near = function (a, b, far, what) { assert(Math.abs(a - b) <= far, (what || '') + ' ' + a + ' is not near ' + b); };

/* the inside of the browser window in CSS pixels, how many screen pixels make one of those, and the normal view that the owner approved */
const SCREENS = [
    [390, 664, 3, 'iPhone', 3], [430, 739, 3, 'big iPhone', 3], [375, 553, 2, 'small iPhone', 2], [360, 640, 3, 'phone', 3], [412, 780, 2.625, 'phone', 3], [360, 560, 2, 'cheap phone', 2], [360, 720, 2, 'cheap, long phone', 2],
    [844, 330, 3, 'phone on its side', 3], [820, 1080, 2, 'tablet', 4], [1180, 720, 2, 'tablet on its side', 4],
    [1536, 730, 1.25, 'laptop', 2], [1280, 585, 1.5, 'laptop', 2], [1440, 790, 2, 'MacBook', 4], [1512, 860, 2, 'MacBook Pro', 5], [1920, 950, 1, 'desktop', 2], [1680, 920, 1, 'desktop', 2], [2560, 1300, 1, 'big desktop', 3], [2560, 1300, 1.5, '4K', 5]
];
const TINY = [[1366, 641, 1, 'old laptop'], [667, 300, 2, 'small phone on its side'], [320, 480, 2, 'smallest phone'], [1024, 600, 1, 'small window']];
const of = function (s) { return Zoom.levels(s[0], s[1], s[2], Map_); };
const NAMES = ['far', 'normal', 'close'];

/* ---------- three views ---------- */

test('three views on every screen, each a whole number of screen pixels per art pixel', function () {
    SCREENS.concat(TINY).forEach(function (s) {
        const l = of(s);
        NAMES.forEach(function (n) { assert(Number.isInteger(l[n]) && l[n] >= 1, s[3] + ' ' + n + ': ' + l[n]); });
        assert(l.far < l.normal && l.normal < l.close, s + ': ' + JSON.stringify(l));
    });
});

test('the normal view stays as it was approved', function () {
    SCREENS.forEach(function (s) { assert.strictEqual(of(s).normal, s[4], s.join()); });
});

test('in the normal view you see enough of the town, and the whales are big enough', function () {
    SCREENS.forEach(function (s) {
        const f = Zoom.fit(s[0], s[1], s[2], of(s).normal), whale = 85 * f.pixel / s[2];
        assert(f.w >= 340 && f.h >= 260, s[3] + ' sees only ' + f.w + 'x' + f.h);
        assert(whale >= 66, 'on a ' + s[3] + ' a whale is only ' + Math.round(whale) + ' high');
    });
});

test('on small windows the normal view is not tiny any more: a whale is at least 80 high', function () {
    TINY.forEach(function (s) { const l = of(s); assert(85 * l.normal / s[2] >= 80, s[3] + ': ' + 85 * l.normal / s[2]); });
});

test('the canvas fills the window in every view', function () {
    SCREENS.concat(TINY).forEach(function (s) {
        const l = of(s);
        NAMES.forEach(function (n) {
            const f = Zoom.fit(s[0], s[1], s[2], l[n]);
            assert.strictEqual(f.pixel, l[n]);
            assert(Number.isInteger(f.w) && Number.isInteger(f.h));
            assert(f.w * f.pixel >= s[0] * s[2] - 0.001 && f.h * f.pixel >= s[1] * s[2] - 0.001, s + ' ' + n + ' is not filled');
            near(f.w * f.pixel, s[0] * s[2], f.pixel); near(f.h * f.pixel, s[1] * s[2], f.pixel);
        });
    });
});

test('far shows clearly more of the square, close shows the whale clearly bigger', function () {
    SCREENS.concat(TINY).forEach(function (s) {
        const l = of(s);
        assert(l.normal / l.far >= 1.5, s[3] + ': far is only ' + l.normal / l.far + ' times as much');
        assert(l.close / l.normal >= 1.5 && l.close / l.normal <= 2, s[3] + ': close is ' + l.close / l.normal + ' times as big');
    });
});

test('in the close view a whale with the tallest hat still fits on the screen, with some room around it', function () {
    SCREENS.concat(TINY).forEach(function (s) {
        const f = Zoom.fit(s[0], s[1], s[2], of(s).close), stand = Draw.stand(Zoom.fit(s[0], s[1], s[2], of(s).normal).h), y = 700;
        const cam = Draw.camera(900, y, f.w, f.h, Map_, stand);
        assert(y - HAT - cam.y >= 4, s[3] + ': the hat is cut off, ' + (y - HAT - cam.y));
        assert(cam.y + f.h - y >= 20, s[3] + ': no ground below its feet');
        assert(f.w >= 150, s[3] + ': only ' + f.w + ' wide');
    });
});

test('no view ever shows anything outside the map, wherever the whale stands', function () {
    SCREENS.concat(TINY).forEach(function (s) {
        const l = of(s), stand = Draw.stand(Zoom.fit(s[0], s[1], s[2], l.normal).h);
        NAMES.forEach(function (n) {
            const f = Zoom.fit(s[0], s[1], s[2], l[n]);
            assert(f.w <= Map_.w && f.h <= Map_.h, s[3] + ' ' + n + ' sees ' + f.w + ' x ' + f.h);
            for (let x = 0; x <= Map_.w; x += 95) for (let y = 90; y <= 1160; y += 107) {
                const c = Draw.camera(x, y, f.w, f.h, Map_, stand);
                assert(c.x >= 0 && c.y >= 0 && c.x + f.w <= Map_.w && c.y + f.h <= Map_.h, s[3] + ' ' + n + ' at ' + x + ',' + y + ': ' + JSON.stringify(c));
            }
        });
    });
});

test('a screen that is too wide for the far view does not offer it, instead of showing emptiness', function () {
    const l = Zoom.levels(2560, 950, 1, Map_), z = Zoom.start('far');
    assert(2560 / l.far <= Map_.w && l.far === l.normal && l.close > l.normal, JSON.stringify(l));
    z.set(l);
    assert.strictEqual(z.level(), 'normal');
    assert.strictEqual(z.by(-1), false, 'there is nothing further away');
    z.next(); assert.strictEqual(z.level(), 'close'); z.next(); assert.strictEqual(z.level(), 'normal');
});

/* ---------- Z, + and - ---------- */

const LEVELS = { far: 1, normal: 2, close: 4 };
const fresh = function (name, levels) { const z = Zoom.start(name); z.set(levels || LEVELS); return z; };
/* the zoom of every picture until it stands still */
const glide = function (z, ms, calm) { const all = []; for (let i = 0; i < 200; i++) { all.push(z.step(ms || 16, calm)); if (all.length > 1 && all[all.length - 1] === all[all.length - 2]) break; } return all; };

test('Z goes from close to normal to far, and then back to the start', function () {
    const z = fresh('close'), seen = [];
    for (let i = 0; i < 6; i++) { z.next(); seen.push(z.level()); }
    assert.deepStrictEqual(seen, ['normal', 'far', 'close', 'normal', 'far', 'close']);
});

test('+ goes closer, - goes away, and both stop at the end', function () {
    const z = fresh('normal');
    assert.strictEqual(z.by(1), true); assert.strictEqual(z.level(), 'close');
    assert.strictEqual(z.by(1), false); assert.strictEqual(z.level(), 'close');
    assert.strictEqual(z.by(-1), true); assert.strictEqual(z.by(-1), true); assert.strictEqual(z.level(), 'far');
    assert.strictEqual(z.by(-1), false);
    assert.deepStrictEqual([z.can(1), z.can(-1)], [true, false]);
});

test('without a wish it starts with the normal view; a wish it does not know is no wish', function () {
    [undefined, null, '', 'huge', 'constructor'].forEach(function (w) { assert.strictEqual(fresh(w).level(), 'normal', String(w)); });
    NAMES.forEach(function (n) { const z = fresh(n); assert.strictEqual(z.level(), n); assert.strictEqual(z.step(16), LEVELS[n], 'it starts there at once, without a glide'); });
});

test('a wish that does not fit on this screen is kept for a screen where it does', function () {
    const z = fresh('far', { far: 2, normal: 2, close: 4 });
    assert.strictEqual(z.level(), 'normal'); assert.strictEqual(z.wish(), 'far');
    z.set(LEVELS);
    assert.strictEqual(z.level(), 'far'); assert.strictEqual(z.step(16), 1);
});

/* ---------- the glide ---------- */

test('it glides from one view to the next, without a jump, and lands exactly on whole pixels', function () {
    [['normal', 1, 4], ['normal', -1, 1]].forEach(function (c) {
        const z = fresh(c[0]), was = z.step(16);
        z.by(c[1]);
        const all = glide(z);
        assert.strictEqual(all[all.length - 1], c[2]);
        assert(all.length * 16 >= 150 && all.length * 16 <= 450, 'it takes ' + all.length * 16 + ' ms');
        let last = was;
        all.forEach(function (p) { assert(c[1] > 0 ? p >= last : p <= last, 'it goes back and forth'); assert(Math.max(p, last) / Math.min(p, last) < 1.2, 'a jump from ' + last + ' to ' + p); last = p; });
        assert(all.filter(function (p) { return !Number.isInteger(p); }).length > 6, 'no glide at all');
    });
});

test('pressed again on the way, it turns round where it is', function () {
    const z = fresh('normal'); z.step(16); z.by(1);
    let p = 0; for (let i = 0; i < 6; i++) p = z.step(16);
    assert(p > 2 && p < 4);
    z.by(-1);
    const next = z.step(16);
    assert(Math.abs(next - p) < 0.4, 'a jump from ' + p + ' to ' + next);
    const all = glide(z); assert.strictEqual(all[all.length - 1], 2);
});

test('with less motion there is no glide', function () {
    const z = fresh('normal'); z.step(16, true); z.by(-1);
    assert.strictEqual(z.step(16, true), 1);
});

test('on the way the window never looks past the canvas, and the whale keeps its spot on the screen', function () {
    [[1536, 730, 1.25], [390, 664, 3], [1920, 950, 1], [844, 330, 3]].forEach(function (s) {
        const l = Zoom.levels(s[0], s[1], s[2], Map_), stand = Draw.stand(Zoom.fit(s[0], s[1], s[2], l.normal).h);
        for (let p = l.far; p <= l.close; p += 0.07) {
            const whole = Math.floor(p + 1e-6), f = Zoom.fit(s[0], s[1], s[2], whole), k = p / s[2];
            [[930, 1032], [30, 110], [1890, 1140], [500, 700], [1200, 600]].forEach(function (at) {
                const cam = Draw.camera(at[0], at[1], f.w, f.h, Map_, stand), v = Draw.place(at[0], at[1], s[0], s[1], k, f, cam, Map_, stand);
                assert(v.left <= 0.001 && v.top <= 0.001 && v.left + f.w * k >= s[0] - 0.001 && v.top + f.h * k >= s[1] - 0.001, s + ' at zoom ' + p.toFixed(2) + ': the edge of the canvas shows, ' + JSON.stringify(v));
                /* where nothing stops the camera, its feet stay on one spot */
                const w = s[0] / k, h = s[1] / k, x = at[0] - w / 2, y = at[1] - h * stand;
                if (x > 1 && x + w < Map_.w - 1) near(v.left + (at[0] - cam.x) * k, s[0] / 2, 0.6 * k + 0.01, 'x at zoom ' + p.toFixed(2));
                if (y > 1 && y + h < Map_.h - 1) near(v.top + (at[1] - cam.y) * k, s[1] * stand, 0.6 * k + 0.01, 'y at zoom ' + p.toFixed(2));
            });
        }
    });
});

/* ---------- two fingers ---------- */

const pinch = function (z, ratios) { z.hold(); let p = 0; ratios.forEach(function (r) { z.pinch(r); p = z.step(16); }); return p; };

test('two fingers: the town grows and shrinks with them', function () {
    const z = fresh('normal'); z.step(16);
    near(pinch(z, [1, 1.1, 1.25]), 2.5, 0.001);
    z.pinch(0.75); near(z.step(16), 1.5, 0.001);
});

test('two fingers: never closer than close and never further than far', function () {
    const z = fresh('normal'); z.step(16);
    assert.strictEqual(pinch(z, [1, 3, 9]), 4); z.pinch(0.01); assert.strictEqual(z.step(16), 1);
});

test('when the fingers let go, it glides to the nearest view', function () {
    [[1.02, 'normal'], [0.97, 'normal'], [1.2, 'close'], [1.9, 'close'], [0.8, 'far'], [0.4, 'far']].forEach(function (c) {
        const z = fresh('normal'); z.step(16); pinch(z, [1, c[0]]); z.drop();
        assert.strictEqual(z.level(), c[1], 'pinched to ' + c[0]);
        const all = glide(z); assert.strictEqual(all[all.length - 1], LEVELS[c[1]]);
    });
    const all = fresh('far'); all.step(16); pinch(all, [1, 4]); all.drop(); assert.strictEqual(all.level(), 'close', 'one wide pinch goes all the way');
    const one = fresh('far', { far: 2, normal: 3, close: 5 }); one.step(16); pinch(one, [1, 1.4]); one.drop(); assert.strictEqual(one.level(), 'normal', 'a middle one goes one view');
});

test('letting go without having held anything does nothing', function () {
    const z = fresh('close'); z.step(16); z.drop(); z.pinch(0.2);
    assert.strictEqual(z.level(), 'close'); assert.strictEqual(z.step(16), 4);
});

/* ---------- the mouse wheel ---------- */

test('one click of the wheel is one view: up is closer, down is further away', function () {
    [100, 120, 80, 66.7].forEach(function (d) {
        const w = Zoom.wheel();
        assert.strictEqual(w(-d, 1000), 1); assert.strictEqual(w(-d, 1300), 1); assert.strictEqual(w(d, 1600), -1);
    });
});

test('small moves on a touchpad add up, and one swipe does not run through all views at once', function () {
    const w = Zoom.wheel(); let n = 0, first = 0;
    for (let t = 0; t < 5; t++) { const s = w(6, 1000 + t * 16); n += s; }
    assert.strictEqual(n, 0, 'a touch is not a swipe yet');
    for (let t = 5; t < 12; t++) { const s = w(12, 1000 + t * 16); n += s; if (s && !first) first = t; }
    assert.strictEqual(n, -1);
    assert.strictEqual(Zoom.wheel()(4, 5000), 0);
    /* what is left of an old move is forgotten */
    const v = Zoom.wheel(); v(45, 1000); assert.strictEqual(v(10, 3000), 0);
});

/* ---------- which key is Z ---------- */

test('the Z key: on every keyboard, but not together with Ctrl, not held down, and not while you type', function () {
    const key = function (o) { return Zoom.isZ(Object.assign({ key: 'z', code: 'KeyZ', target: { tagName: 'BODY' } }, o)); };
    assert(key({}) && key({ key: 'Z', shiftKey: true }) && key({ code: 'KeyY' }), 'English, with Caps Lock, and German');
    assert(!key({ code: 'KeyW' }), 'on a French keyboard this one walks up');
    assert(!key({ ctrlKey: true }) && !key({ metaKey: true }) && !key({ altKey: true }) && !key({ repeat: true }) && !key({ key: 'x', code: 'KeyX' }));
    ['INPUT', 'TEXTAREA', 'SELECT'].forEach(function (t) { assert(!key({ target: { tagName: t } }), t); });
    assert(!key({ target: { tagName: 'DIV', isContentEditable: true } }), 'a chat field');
});

test('the other letters: P and M follow the same rules, and a slider is not typing', function () {
    const key = function (letter, o) { return Zoom.letter(Object.assign({ key: letter, code: 'KeyP', target: { tagName: 'BODY' } }, o), 'p'); };
    assert(key('p') && key('P') && key('p', { target: { tagName: 'BUTTON' } }) && key('p', { target: { tagName: 'INPUT', type: 'range' } }));
    assert(!key('m') && !key('p', { ctrlKey: true }) && !key('p', { metaKey: true }) && !key('p', { altKey: true }) && !key('p', { repeat: true }) && !key('p', { isComposing: true }));
    ['text', 'number', undefined].forEach(function (type) { assert(!key('p', { target: { tagName: 'INPUT', type: type } }), type); });
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
