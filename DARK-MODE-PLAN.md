# Dark mode for the whole site (plan and notes)

Branch: `dark-mode` (from `main` at f676e5d). Approved 2026-12-18 with **option A**: the interface goes dark, the play areas and all artwork keep their light look.

## Status

| Step | What | Status |
|---|---|---|
| 0 | Plan | **Approved 2026-12-18** (option A; publish once every check passes, not between 23:00 and 01:00 UTC) |
| 1 | One theme file, dark roles, the 🌙/☀️ button, no-flash start | **Done 2026-12-18** |
| 2 | Checks: light unchanged, contrast, no flash, button, every page on phone and desktop in both modes | **Done 2026-12-18** (results below) |
| 3 | Release | Merged into `main` on 2026-12-18 |

## How it works

- **`theme.css`** holds every interface colour and the fonts, in four blocks:
  1. **Brand palette** (`--c-*`) and fonts. To re-brand (for example with the official SSoW colours), change this block only. The "deep" and "light" lines are the dark-mode versions of the same colours: re-pick those too.
  2. **Light roles**: what each colour is for (`--text`, `--paper`, `--ink`, `--shadow-ink`, `--bg-coral` …). This is the default look.
  3. **Dark roles** (`:root[data-theme="dark"]`): only the roles that change.
  4. **Light-island fixes**: three small dark-only rules for things a selector list can't reach (pseudo-elements).
- **Light islands.** Block 2's selector also matches a list of elements *inside* a dark page (gold buttons and chips, playing cards, the game boards, the Whallion dive scene, the race pool …). In dark mode they get the light roles at zero specificity, so they and everything inside them look exactly as in light mode. To keep something else light, add it to that list.
- **Rule for the page stylesheets.** Use a role for anything that should change with the mode. Use a palette colour (`--c-*`) only for things that look the same in both modes: the drawn page titles, the boards, the pool balls, the card face.
- **No flash.** A tiny script at the top of every page's `<head>` sets `<html data-theme>` and `color-scheme` before anything is drawn: the visitor's own pick if they made one, else the device setting.
- **`theme.js`** makes the 🌙/☀️ button work (it also adds the button to any top menu that lacks one). It follows the device setting until the visitor picks; a pick that matches the device is forgotten, so the page keeps following the device. Other open tabs follow at once. Pages can read `window.SSOWTheme.get()` and listen for the `ssow-theme` event; nothing uses them yet.
- **Storage:** one `localStorage` key, `ssow-theme` (`dark` or `light`). Nothing is sent anywhere.

### Adding a new page

Copy the `<script>` block, `theme.js` and `theme.css` lines from the top of any page's `<head>` (theme.css loads before base.css), and give the menu a `.Nav`. Use roles, not raw colours.

## What stays light in dark mode (option A)

- **Play areas:** the poker felt and table, the pool table, the Whale Road harbour, the 2048 board and sea, the Whallion dive scene and the race pool.
- **Artwork, the same in both modes:** whales, creatures, cues, playing-card faces, NFT pictures, avatar backdrops, and the ID card and meme downloads. These are drawn by the games' own scripts, which were not changed.
- **Gold buttons, chips and tags** keep dark text on gold.

## Checks (2026-12-18, all passed)

Run on all 13 pages, desktop (1366×900) and phone (390×844), with a headless browser. The minified build (`_site`) was checked as well as the source.

- **Light mode unchanged.**
  - Every CSS rule resolves to the same value as before (5,986 rules; 0 changed, 0 gone).
  - Computed styles: 0 differences on any element except `<html>` itself, whose own text colour is now set (hidden by `<body>`).
  - Pixels: every row of every page is identical except the top menu, where the new button sits and the menu links shift left.
- **Contrast (WCAG AA).** Dark mode: 0 failures. Light mode: the same results as before.
- **No flash:** 78 of 78 loads (13 pages × 2 sizes × 3 cases: device dark with no pick; device light, picked dark; device dark, picked light). The stylesheets were held back 1.2 s and every frame was checked.
- **Button:** 20 of 20 checks (switching, remembering, following the device, other tabs, keyboard, labels).
- **Game logic untouched:** no `.js` file, Supabase function, data or image changed. Only stylesheets, the `<head>` and menu of each page, and the two new theme files.

### Light-mode contrast issues that were already there (not changed)

Reported, not fixed, so light mode stays exactly as it was. Dark mode has none of these.

- Cigar Lounge: "every 8 hands" (3.85:1).
- Whale 2048: the leaderboard network line (4.09:1) and 11 ladder names (4.25:1).
- Whale Pool: "better cues see further" (3.55:1).
