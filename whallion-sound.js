/* ============================================================
   WhallionSound — Whallion's sound effects.

   Built on the arcade's shared kit (arcade-sound.js, which must load
   first): the same quiet master volume and limiter as the other games,
   unlocked on the first tap or key, mute remembered in this browser
   (ssow-whallion-muted). Sound is on until the player mutes it.

   CREDITS / LICENSE: every sound here is synthesized with the Web
   Audio API (sine and triangle blips, filtered-noise splashes). No
   recordings or sample packs, nothing third-party to license;
   original to this site and released as CC0.
   ============================================================ */

(function () {
    'use strict';
    if (!window.ArcadeSound) return;

    window.WhallionSound = window.ArcadeSound.create({
        store: 'ssow-whallion-muted',
        volume: 0.28,
        sounds: function (kit) {
            const tone = kit.tone;
            const noise = kit.noise;

            function bubble(t, f, gain) {
                tone(t, f, 0.07, { to: f * 1.7, gain: gain || 0.06 });
            }

            return {
                /* a right answer: a bubbly blip, with more bubbles the rarer it is (tier 1 to 6) */
                right: function (t, tier) {
                    const n = Math.max(1, Math.min(6, tier || 1));
                    const f = 420 * Math.pow(2, (n - 1) / 8);
                    tone(t, f, 0.12, { to: f * 1.8, gain: 0.16 });
                    tone(t + 0.02, f * 2, 0.07, { gain: 0.04 });
                    for (let i = 0; i < n; i++) bubble(t + 0.06 + i * 0.055, f * (1.6 + i * 0.25), 0.045);
                    if (n >= 5) tone(t + 0.1 + n * 0.055, f * 3, 0.35, { type: 'triangle', gain: 0.05 });
                },
                /* a near miss ("Check your spelling?", "Which one?"): a soft up-and-down blip */
                near: function (t) {
                    tone(t, 520, 0.08, { to: 700, gain: 0.08 });
                    tone(t + 0.09, 700, 0.1, { to: 480, gain: 0.07 });
                },
                /* not on the list, doesn't count, the wrong letter, time's up: a soft low thud */
                wrong: function (t) {
                    tone(t, 170, 0.14, { to: 105, gain: 0.13 });
                    noise(t, 0.06, { type: 'lowpass', f0: 380, q: 0.7, gain: 0.08 });
                },
                /* each of the last 5 seconds: a quiet tick */
                tick: function (t) {
                    tone(t, 1250, 0.03, { type: 'triangle', gain: 0.045 });
                },
                /* the dive is over: a short whale-song swoop, then a splash */
                finish: function (t) {
                    tone(t, 260, 0.55, { to: 420, type: 'sine', gain: 0.1, attack: 0.05 });
                    tone(t + 0.4, 420, 0.5, { to: 230, type: 'sine', gain: 0.08, attack: 0.04 });
                    noise(t + 0.75, 0.35, { f0: 1600, f1: 420, q: 0.6, gain: 0.16, attack: 0.01 });
                    bubble(t + 0.85, 800, 0.05);
                    bubble(t + 0.95, 1100, 0.04);
                },
                /* a 1v1 won: a three-note rise */
                win: function (t) {
                    [523.25, 659.25, 783.99].forEach(function (f, i) { tone(t + i * 0.12, f, 0.2, { type: 'triangle', gain: 0.14 }); });
                    tone(t + 0.36, 1046.5, 0.5, { type: 'triangle', gain: 0.12 });
                    bubble(t + 0.45, 900, 0.04);
                },
                /* a 1v1 lost: a two-note fall */
                lose: function (t) {
                    tone(t, 392, 0.3, { type: 'triangle', gain: 0.12 });
                    tone(t + 0.28, 293.66, 0.55, { type: 'triangle', gain: 0.11 });
                }
            };
        }
    });
})();
