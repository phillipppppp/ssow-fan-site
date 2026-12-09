# Whale Royale: the plan

The main game of the SSoW fan site: a battle royale on a map of tropical islands.
You play as your own SSoW whale against 20 bots, and the last whale swimming wins.

- **Branch:** `whale-royale`. Nothing goes to `main` until the owner says "publish it".
- **Preview:** the Vercel preview for the `whale-royale` branch, at `/royale/` (needs the Vercel login).
- **Code:** `royale/` (the game), `tools/whale3d/` (Blender scripts that build the 3D models),
  `tools/check-royale.js` (the rules) and `tools/check-whales.js` (every whale shows all of its traits).
  Both checks run on GitHub on every push that touches the game.

## Decided

- **Home:** its own `royale/` folder (link `/royale`), with no arcade card. It has a menu link, a homepage
  banner, the gold "Play Whale Royale" button and a link preview. Whale Road stays easy to find.
- **Look:** 3D whales made in Blender from each whale's traits, with an ink outline.
  The islands use Kenney's Pirate Kit (CC0), and whales ride surfboards in the water.
- **Fair play:** traits never make a whale stronger (no pay-to-win).
- **Ownership:** owning the OG or the Pixel Whale of a number counts.
- **Pearls:** shared with Whale Pool (`ssow-pool-locker`), from milestone 4.
- **Assets:** nothing paid or copyrighted. Every pack is listed in `royale/CREDITS.txt`.
  Never commit `royale/reference/` (the .blend style reference), the Mixamo files or the metadata download.
- **The 3D change leaves these alone:** the rules, the bots, the numbers in `data.js`, the map layout and the controls.

## Milestones

| # | What | State |
|---|---|---|
| 1 | Whales, map and movement (2D) | Done (28b8145) |
| 1.5a | Look test: one 3D whale built by Blender scripts | Done (81a8823) |
| 1.5b | Every whale in 3D, and a 3D lobby | Done (59ed739) |
| 1.5b+ | A more compact whale, the blowhole, then every trait (0 problems for all 10,000 whales) | Done (ba40b82). Picture sheet approved on 2026-12-09 |
| 1.5c | The 3D match: Kenney islands, water with waves and foam, surfboards, warm light, a 55° camera, the minimap, Low/Medium/High graphics and a loading bar | Done (see the commit after ba40b82) |
| **2** | **Weapons, loot and health. Guns sit in the right hand** | **Next** |
| 3 | Bots and difficulty | |
| 4 | The whirlpool zone, kill feed, end screen and Pearls | |
| 5 | Trait weapons and skills | |
| 6 | Sounds and polish | |

After each milestone: commit, push to `whale-royale` and give the steps for testing it on the preview.

## Notes for whoever picks this up

- Rebuild the whale models after changing anything in `tools/whale3d`:
  `GLTFPACK=<path to gltfpack's cli.js> sh tools/whale3d/make.sh` (Blender 4.5, about 5 minutes),
  then `node tools/check-whales.js --list` must say 0 problems for both models.
- Rebuild the props after changing the list in `tools/whale3d/props.py`:
  `blender -b -P tools/whale3d/props.py -- originals/whale3d/built/props.glb`, then gltfpack into `royale/models/props.glb`.
- Weak computers: anything that fills the screen uses the cheap (Lambert) kind of shading.
  Only the whales get the good kind.
- Trident and Staff whales keep the "hold" arms while running. Bag, Jewels, Diamond Hands and Comic whales keep the "carry" arms.
- The 3D match is `royale/sea3d.js`. It borrows the lobby's WebGL renderer and canvas (`Royale.lobby.renderer()`),
  so each of the two sets its own pixel ratio, shadows and ink width before drawing.
  Devices without WebGL still get the 2D match from `game.js`.
- In 3D, `Royale.sea3d.toMap` turns the mouse into a spot on the map (a ray onto the plane at the whale's chest).
- The sea's colours come from a 512×512 chart of distances to land and to rocks and docks (`chart()`),
  built at load from `Royale.map.coast()`. The sea is painted, not lit: its colours are the ones on screen.
- Graphics levels live in `LEVELS` in `sea3d.js`. Automatic starts at Low on weak phones, Medium on other
  phones and High elsewhere. It steps down a level if the frame rate stays low.
- Whales are drawn 1.3 times bigger than the map says (`WHALE`), so they stand out among the palms.
  Plain whales run with the rifle-run arms for now. They will make sense once guns arrive in milestone 2.
- Huts are built in code (`hut()`), not from Kenney pieces: stretched Kenney roofs looked like tables from above.
