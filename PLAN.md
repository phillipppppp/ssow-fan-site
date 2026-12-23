# Whale Royale: the plan

The main game of the SSoW fan site: a battle royale on a map of tropical islands.
You play as your own SSoW whale against 20 bots, and the last whale swimming wins.

- **Branch:** `whale-royale`. Nothing goes to `main` until the owner says "publish it".
- **Preview:** the Vercel preview for the `whale-royale` branch, at `/royale/` (needs the Vercel login).
- **Code:** `royale/` (the game), `tools/whale3d/` (Blender scripts that build the 3D models),
  `tools/check-royale.js` (the rules) and `tools/check-whales.js` (every whale shows all of its traits).
  Both checks run on GitHub on every push that touches the game.
- **Last updated:** 2026-12-17. The plan for everything after milestone 1.5c was rewritten that day
  (official traits from the SSoW indexer, a Blender polish pass, phone speed, "Play as your whale").

## The goal

Polished 3D whales that match the official trait list exactly. They are modelled and polished in Blender
and run smoothly in three.js, phones included. Then the rest of the game is built around them.

## Decided

- **Home:** its own `royale/` folder (link `/royale`), with no arcade card. It has a menu link, a homepage
  banner, the gold "Play Whale Royale" button and a link preview. Whale Road stays easy to find.
- **Look:** 3D whales made in Blender from each whale's traits, with an ink outline.
  The islands use Kenney's Pirate Kit (CC0), and whales ride surfboards in the water.
- **Fair play:** traits never make a whale stronger (no pay-to-win). Every whale has the same hitbox,
  whatever it wears.
- **Ownership:** owning the OG or the Pixel Whale of a number counts. Staked whales count too (from step 1).
- **Official source (new, 2026-12-17):** the SSoW indexer is the official source for traits, rarity and
  ownership. IPFS is the backup.
- **Pearls:** shared with Whale Pool (`ssow-pool-locker`), from milestone 4.
- **Assets:** nothing paid or copyrighted. Every pack is listed in `royale/CREDITS.txt`.
  Never commit `royale/reference/` (the .blend style reference), the Mixamo files or the metadata download.
- **The 3D change leaves these alone:** the rules, the bots, the numbers in `data.js`, the map layout and the controls.

## What I recommend doing first

**Step 1, the indexer.** It is small, and it settles the trait list before any polishing starts, so no
work goes into a trait that turns out to be named or drawn differently. The full download then runs on
its own overnight. It needs only one thing from you: the two secrets below.

If the secrets aren't in yet, start with **step 3 (speed baseline)**. It needs nothing from you, and it
sets the budget the polish pass must fit in.

## The order

Steps marked P are the Blender polish pass. Steps marked M are the game milestones that were already
planned. I put polish batches between the game milestones on purpose: the most-seen parts (base whale and
faces) get polished early, the game keeps moving, and you can approve picture sheets in your own time
while I build the next milestone.

| # | Step | Sessions | What you do |
|---|---|---|---|
| 1 | Indexer: official traits, rarity and ownership, plus the trait audit | 1, then about 7 hours of downloading on its own | Add the 2 secrets. Say "deploy it" for the new function. Decide what wins wherever the indexer and the game differ |
| 2 | Play as your whale, through the indexer (staked whales included) | 1 | Try it with your own wallet, ideally one with a staked whale |
| 3 | Speed baseline, budgets and smaller model files | 1 | Open the preview on your phone and tell me the frame rate it shows |
| 4 | P1: fit check tool, then the base whale, 14 skins and the blowhole | 1 | Nothing until the sheet |
| 5 | P2: faces (28 eye looks, 17 mouths). Then **picture sheet 1** | 1 | Approve sheet 1 or mark what to change |
| 6 | M2: weapons, loot, health and armor, HUD, hitboxes | 2 to 3 | Take my weapon list or change it. Download extra Mixamo moves only if I ask |
| 7 | P3: the 46 outfits. Then **picture sheet 2** | 2 | Approve sheet 2 |
| 8 | M3: bots and difficulty | 1 to 2 | Play a few matches. Tell me if the bots are too easy or too hard |
| 9 | P4: the 29 hats. Then **picture sheet 3** | 1 to 2 | Approve sheet 3 |
| 10 | M4: whirlpool zone, kill feed, end screen, Pearls | 2 | OK the Pearls numbers. Decide whether this is the first public release |
| 11 | P5: eyewear, mouth items and blowhole rings. Then **picture sheet 4** | 1 | Approve sheet 4 |
| 12 | P6: fin items and the special skins. Then **picture sheet 5** | 1 | Approve sheet 5 |
| 13 | M5: trait weapons and skills (no pay-to-win) | 1 to 2 | Pick which traits get which weapon or skill, from my list |
| 14 | M6: sounds and polish, with a final phone speed pass | 1 to 2 | Listen and approve. Say "publish it" when you're happy |
| Later | Phase 2: online multiplayer and token gating | about 6 to 8 | Choose where the game server runs (see below) |

**In all: about 17 to 22 sessions before Phase 2.** After each step: commit, push to `whale-royale` and give
the steps for testing it on the preview. A good first public release point is after step 10 (milestone 4):
by then it is a whole game with weapons, bots, a zone and an end screen.

P6 comes before M5 on purpose: trait weapons use the fin items (Trident, Staff and the rest), so those
models should be final first.

---

## Step 1: the SSoW indexer

### What the indexer offers (checked 2026-12-17)

- Address: `https://indexer.secretsocietyofwhales.com`. The docs are at `/docs`, and the full API
  description is at `/openapi.json`, which is public.
- **Every data route needs the Basic login.** Without it, every `/api/v1/...` route answers 401
  `authentication_required`. Only `/healthz` is open.
- Limit: **60 requests a minute** (your number). The API description doesn't state it.
- Useful routes:
  - `/api/v1/collection-registry`: the official collections, with their chain names and contracts.
  - `.../tokens/{id}/metadata`: a token's traits (`attributes`) and image addresses.
  - `.../tokens/{id}/rarity`: rank, score and per-trait percentages, one record per source
    (`official`, `marketplace` or `rarity_tool`), plus a `live_rank`. A Pixel Whale carries its OG twin's
    official rank.
  - `.../tokens/{id}/current-owner`: custody and **effective** ownership, so a staked whale still belongs
    to its owner.
  - `/api/v1/wallets/{wallet}/tokens`: every token a wallet effectively owns (staked included), one page
    at a time, optionally for one collection.
- Answers can say `not_yet_observed`, meaning the indexer hasn't finished that kind of data yet. The game
  treats that as "unknown, use the backup", never as "owns nothing".

**There is no route that returns everyone's traits at once.** Traits and rarity come one whale per
request. All 10,000 OG whales take 10,000 requests for traits and another 10,000 for rarity: at a safe
50 a minute, about 3 hours 20 minutes each, so **about 7 hours in all, once.** Pixel Whale N has OG N's
traits (3,944 of 3,944 matched in December), so Pixel Whales get a spot check of about 200, not a full download.

### The login: your part

Add **two secrets** in Supabase, project **Whale-road**:
Dashboard → Edge Functions → **Secrets** → add each one.

| Name | Value |
|---|---|
| `SSOW_INDEXER_USER` | the indexer user name |
| `SSOW_INDEXER_PASSWORD` | the indexer password |

Use the dashboard, not the command line, so the password doesn't end up in your terminal history.
Only the server uses them: never `game-config.js`, never the page, never a log. The function builds the
login header itself and logs only status codes. The address isn't secret, so it lives in the code.

### How it works

- A new Supabase function, `royale`, with a migration for three tables:
  - `ri_whales`: one row per whale, with its traits, official rank and when it was read.
  - `ri_cache`: wallet lookups for 10 minutes, keyed by a hash of the address, as in the Lounge.
  - `ri_budget`: one shared counter, so all requests together stay **under 50 a minute**. Wallet lookups
    from players go first; the download uses whatever is left.
- **The one-time download:** a timer in the database (pg_cron) calls the function every minute. Each call
  reads the next batch of whales, about 45 requests' worth, until all 10,000 are in. A 429 answer (too
  many requests) pauses it for a minute.
- **Refreshing:** traits never change. Once a month it re-reads a random 2% of whales. If any of them
  differ, it re-reads everything. Rarity gets the same check.
- **The game doesn't call the indexer for traits while you play.** `royale/traits.js` stays a small static
  file (40 KB compressed), so the game stays fast and unaffected by the limit. A tool rebuilds it from
  `ri_whales`: `node tools/royale-traits.js --from-index`.
- **Backup:** if the indexer is down, over its limit or not ready, traits still come from `traits.js`,
  which can always be rebuilt from the IPFS metadata (the current `tools/royale-traits.js` way). Ownership
  falls back to today's way (OpenSea for OG, the Polygon chain for Pixel), which can't see staked whales.
  In that case Choose Whale says "Staked whales may not show right now".

### The trait audit (the first thing step 1 reports)

I couldn't run it yet, because every indexer data route needs the login. Once the secrets are in, step 1
compares, for all 10,000 whales:

1. The registry: the exact chain names and contracts for OG and Pixel Whales, and which other official
   collections exist (collabs, honoraries). Those have no 3D recipe, so we decide together whether they
   can play.
2. Trait **types**: the game uses 7 (Skin, Outfit, Hat, Eyes, Mouth, Blowhole Ring, Fin).
   The metadata also has **Background** (11 values), which the 3D game leaves out on purpose.
3. Trait **values**: exact spelling, capitals, spaces and punctuation, for each of the game's 150 values
   (listed at the end). It also lists any value the indexer has and the game doesn't, and the reverse.
4. **Per whale:** every whale whose traits differ, compared three ways (indexer, IPFS metadata and the game).
5. **Rarity:** the official rank for every whale. It goes into the polish order and Choose Whale.

You get the result as a table and a list. **Nothing in the game changes until you decide** what wins.

Already known (2026-12-17):

- Whale #5915 in the game matches its official IPFS metadata exactly.
- 90 whales have no Mouth value. All 90 are Mega Bot skins (2 other Mega Bots do have one), so it looks
  like part of the art. The audit checks it against the indexer.

---

## Step 2: Play as your whale

- Paste a wallet, or connect one (connecting only reads the address and never asks for a signature,
  in line with the site's no-signing rule).
- The `royale` function's `wallet` action asks the indexer which OG Whales and Pixel Whales the wallet
  effectively owns, **staked included**. That costs 2 requests or more per wallet, and the answer is
  cached for 10 minutes.
- Choose Whale shows them all, marks staked ones with a small badge, and shows each whale's official rank.
  Pick one and play as it.
- If the indexer can't answer, it falls back to today's lookup, as described above.

---

## Step 3: phone speed and download size

### Targets

- **21 whales on screen** is the case to test (the end of a match, inside the zone).
- **Phones (Low and Medium):** a steady 30 frames a second, with no frame slower than 50 ms in a
  60-second test.
- **Computers (High):** 60 frames a second.
- Automatic graphics stays as it is: it steps down a level after 45 slow frames.

### Budgets the polish pass has to fit

| | High | Low |
|---|---|---|
| Triangles per dressed whale | 8,000 or fewer (about 7,200 today) | 3,500 or fewer |
| Draw calls per frame | 250 or fewer | 150 or fewer (a whale is about 3: body, ink outline, glass or held item) |
| Outfit texture per whale | 512 × 512 | 256 × 256 |
| Shadows | 2048 map | none |

- **No image textures for whales.** Skins and trait pieces are painted onto the model (vertex colours) and
  outfits are drawn by code (`outfits.js`), so polishing adds no picture downloads. Shading details from
  Blender (ambient occlusion) are baked into the vertex colours for the same reason.
- **Lighter models for far-away whales (LOD):** whales far from the camera switch to the Low model and drop
  their outline. Whales off screen don't update their animation, and on Low, distant whales animate at
  30 frames a second.
- Today the Low model file is only 17% smaller than the High one. Step 3 measures triangles per whale and
  brings Low down to its budget.
- Step 3 adds a frame-rate readout to the preview (`?debug`), so you can read it on your phone.

### Download size for a match (measured 2026-12-17, compressed as the site sends it)

| | High or Medium | Low |
|---|---|---|
| Code (HTML, CSS, scripts) | 287 KB, of which three.js is 173 KB | 287 KB |
| Whale model | 1,169 KB (`whale.glb`) | 964 KB (`whale-low.glb`) |
| Islands and props | 45 KB | 45 KB |
| Title and Choose Whale pictures | 231 KB | 231 KB |
| **First visit, total** | **about 1.7 MB** | **about 1.5 MB** |

Add about 60 KB of fonts, plus the pictures of your own wallet's whales. **A 3D match downloads no NFT
pictures,** and every match after the first downloads almost nothing, because the browser keeps the files.

Plan: compress the models with meshopt (gltfpack's `-cc`, plus three.js's small decoder, about 20 KB).
That usually halves model files, and step 3 measures it before anyone relies on it. Weapons and polish
add a little.
**Target after all the steps: 1.5 MB or less on High and 1.2 MB or less on Low, never over 2 MB.**

---

## Steps 4, 5, 7, 9, 11 and 12: the Blender polish pass

### How the work is done

- Blender 4.5, driven by the Python scripts in `tools/whale3d/`, as now. Every change is repeatable,
  rebuilt by `make.sh` and checked by `check-whales.js`.
- The look follows your reference `.blend`: **style only**. Its geometry is never copied, and the file is
  never committed.
- To be clear: I shape models with scripts, not by hand-sculpting. If you want a piece hand-sculpted, you
  (or an artist) sculpt it in Blender, and the scripts take it in under the same name, on the same skeleton.
- "Polish" for each piece means:
  - proportions and colours matched to the NFT art, side by side;
  - cleaner outlines: more detail on curves the camera sees, less where it doesn't;
  - small bevels on hard edges, so the ink outline reads;
  - baked shading (ambient occlusion) in the vertex colours;
  - outline thickness tuned per piece.

### The order: most-used first

Numbers are how many of the 10,000 whales use each trait (from `royale/traits.js`; step 1 confirms them).

| Batch | What | Whales affected | Most used → least used |
|---|---|---|---|
| P1 | Base whale, 14 skins, the blowhole | all 10,000 | Light Blue 1,610 · Light Gray 1,441 · Tan 1,399 · Dark Gray 1,216 · White 1,138 · Pink 885 · Black 787 · Blue 558 · Red 462 |
| P2 | Faces: 28 eye looks, 17 mouths (grills and stubble included) | all 10,000 | Eyes: Unamused 1,936 · Haughty 1,016 · Skeptical 762 … Green Lasers 34. Mouths: Unamused 2,284 · Cheeky 1,361 · Grin 1,306 … Gold Grill 63 |
| P3 | 46 outfits | 8,213 (1,787 wear none) | Sailor 382 · Nurse 331 · Butler 320 · Salesman 301 · Hipster 295 … Magnate 42 · King of the Sea 35 |
| P4 | 29 hats | 7,551 (2,449 wear none) | Fisherman Hat 569 · Seaman Hat 531 · Beanie 522 · Cowboy Hat 394 · Sushi Chef 385 … Crown of Neptune 61 · Fish Bowl 31 |
| P5 | Eyewear, mouth items, blowhole rings | about 7,000 (rings 5,036, eyewear about 2,500, mouth items 1,806) | Glasses 507 · Toothpick 498 · Silver Stud 1,430 · Gold Stud 1,048 … Chandelier 107 · Green Lasers 34 |
| P6 | 7 fin items and the 5 special skins | 772 fin items, 504 special skins | Bag Holder 173 · Jewels 162 · Money Bags 124 · Diamond Hands 103 · Trident 90 · Staff 67 · Punks Comic 53. Lightning 169 · Trippy 108 · Mega Bot 92 · Ice 86 · Gold 49 |

Within each batch, the most-used values go first. The full counts are at the end of this file.

### The fit check (built in P1, run after every batch)

- A new Blender script, `tools/whale3d/fitcheck.py`, plays **all 19 Mixamo moves** (and, from M2, the weapon
  holds) on every piece, checking every second frame.
- It measures how far any piece pushes **into the body** or **into another piece worn with it**: hat and
  hood, eyewear and hat, ring and hat, fin item and hands or weapon. Only pairs that real whales actually
  wear are checked, from the trait data, not every possible combination.
- A piece fails if it pushes in by more than about 2 mm at whale scale, or if it drifts away from its bone.
  The report lists the whale numbers affected, with close-up pictures of the worst frames.
- It runs with `check-whales.js` before every push of model changes. Today's checks only look at the
  standing pose.

### Picture sheets: nothing goes into the game before you approve

After each batch, a private picture page shows every trait in that batch:

- the NFT art beside the polished 3D, from the front at an angle and from the side;
- the old 3D version, for comparison;
- how many whales use it;
- the fit check's worst frame.

You mark each one OK or say what to change. The polished models are committed to the branch only after
that sheet is approved.

---

## The game milestones

### M2: weapons, loot, health and armor, HUD, hitboxes (step 6)

- Pickups on the map: weapons, ammo, health and armor. About 5 weapon types from Kenney's Blaster Kit
  (CC0). I propose the list in that session.
- Guns sit in the right hand, as decided before.
- Health 100, armor up to 100 in two tiers, reloading.
- A HUD with health and armor bars, ammo and weapon slots. The minimap stays.
- **Hitboxes:** one fixed capsule per whale, the same size for everyone, whatever the hat or outfit.
  Drawing whales 1.3 times bigger doesn't change it.
- The Mixamo moves you already have cover it: Rifle Idle/Run, both strafes, Backwards Rifle Run, Firing
  Rifle, Reloading, Picking Up, Toss Grenade, Hit Reaction, Hook Punch, Dying. If pistols need their own
  moves, I'll ask you to download them from Mixamo.
- Rules stay separate from drawing (ready for a server), and `check-royale.js` gains the new rules.

### M3: bots and difficulty (step 8)

Bots loot, fight, take cover and get out of the zone, at three difficulties. They are real OG whales,
dressed from their traits.

### M4: whirlpool zone, kill feed, end screen, Pearls (step 10)

- The whirlpool shrinks in phases and hurts whales outside it.
- A kill feed.
- An end screen with placing, kills, damage and Pearls earned.
- Pearls move into a small shared file used by Whale Pool and Royale, with the same saved balance.

### M5: trait weapons and skills (step 13)

No pay-to-win: a trait gives a different look or a different-but-equal option, never more strength.
For example, a Trident whale's spear does the same damage per second as the standard one anyone can find
on the map. You pick from a list I prepare.

### M6: sounds and polish (step 14)

Sound effects and music (synthesised in the browser like the other games, or CC0), menu polish, a final
phone speed pass against the step 3 targets, and an updated link preview.

### Later: Phase 2, online multiplayer and token gating

- **Supabase's free plan can't carry a live 21-player match.** Its limit is 100 Realtime messages a second.
  21 players sending 20 updates a second, each sent to all 21, comes to about 8,800 a second.
- So Phase 2 needs a real game server. Candidates: the Azure VM that already runs the Discord bot (already
  paid for from the student credit), or a hosted game server service. We decide when we get there.
- Token gating (who may play which whale, staked included) uses the step 1 indexer.

---

## Done so far

| # | What | State |
|---|---|---|
| 1 | Whales, map and movement (2D) | Done (28b8145) |
| 1.5a | Look test: one 3D whale built by Blender scripts | Done (81a8823) |
| 1.5b | Every whale in 3D, and a 3D lobby | Done (59ed739) |
| 1.5b+ | A more compact whale, the blowhole, then every trait (0 problems for all 10,000 whales) | Done (ba40b82). Picture sheet approved on 2026-12-09 |
| 1.5c | The 3D match: Kenney islands, water with waves and foam, surfboards, warm light, a 55° camera, the minimap, Low/Medium/High graphics and a loading bar | Done (0b93b88) |

## Every trait value the game uses (from `royale/traits.js`, 2026-12-17)

Count of whales in brackets. Step 1 checks every name and number here against the indexer.

- **Skin (14):** Light Blue (1,610), Light Gray (1,441), Tan (1,399), Dark Gray (1,216), White (1,138), Pink (885),
  Black (787), Blue (558), Red (462), Lightning (169), Trippy (108), Mega Bot (92), Ice (86), Gold (49).
- **Outfit (46; none: 1,787):** Sailor (382), Nurse (331), Butler (320), Salesman (301), Hipster (295), Fisherman (273),
  Caveman (267), Doctor (264), Student (251), Lumberjack (246), Construction Worker (242), Vacationer (232),
  Barista (230), Surfer (229), Bowler (219), Rockstar (215), Mime (202), Philosopher (200), Software Engineer (196),
  Raver (188), Stylist (172), Digital Marketer (164), Pimp (154), Actress (152), Night Club Owner (150),
  Day Trader (147), Crusader (146), Pilot (145), Tech CEO (145), Sports Bettor (142), Astronaut (141),
  Sun Dress (136), Venture Capitalist (132), Sports Card Collector (130), Nice Suit Guy (129), Basketball (128),
  Play Boy (125), Fashion Designer (120), Hip Hop Artist (115), Trust Fund Kid (114), NFT Artist (80),
  Bullet Proof (73), Chocolate Factory Owner (64), NFT Degen (49), Magnate (42), King of the Sea (35).
- **Hat (29; none: 2,449):** Fisherman Hat (569), Seaman Hat (531), Beanie (522), Cowboy Hat (394), Sushi Chef (385),
  Graduation Cap (382), Bandana (369), Fez (349), Jesters Hat (342), Pirate Hat (327), Mohawk (317), SSoW Cap (306),
  Commie (292), Winged Helmet (277), Bunny Ears (229), Headphones (210), Wizard Hat (207), Pimp Hat (204),
  Mouse Ears (202), Knight Helmet (192), Top Hat (187), Spinner (151), Straw Hat (138), Halo (129), Flames (89),
  Hologram Hat (87), Gold Laurel Wreath (72), Crown of Neptune (61), Fish Bowl (31).
- **Eyes (28):** Unamused (1,936), Haughty (1,016), Skeptical (762), Bloodshot (730), Sleepy (519), Glasses (507),
  Closed (497), Stoned (444), Angry (441), Shy (437), Sad (383), Eyepatch (286), Tripping (285), Heart Eyes (265),
  Battle Scar (230), Colored Lenses (179), Ski Mask (158), Circle Shades (132), 3D Glasses (126),
  Pimp Glasses (111), Groucho Glasses (105), Cyborg (95), VR (78), Turtle Glasses (69), Ego Death (60),
  Monocle (60), Laser (55), Green Lasers (34).
- **Mouth (17; none: 90, all Mega Bot):** Unamused (2,284), Cheeky (1,361), Grin (1,306), Unshaved Unamused (1,107),
  Lip Bite (617), Laughing (598), Toothpick (498), Unshaved Toothpick (420), Tongue Out (335), Pipe (287),
  Cigar (276), Grill Smile (265), Unshaved Cigar (239), Rainbow Grill (94), Fish (86), Ice Grill (74), Gold Grill (63).
- **Blowhole Ring (9; none: 4,964):** Silver Stud (1,430), Gold Stud (1,048), Silver Hoop (548), Round Diamond (532),
  Gold Hoop (469), Third Eye (406), Cross (255), Diamond (241), Chandelier (107).
- **Fin (7; none: 9,228):** Bag Holder (173), Jewels (162), Money Bags (124), Diamond Hands (103), Trident (90),
  Staff (67), Punks Comic (53).
- **Not used by the game:** Background (11 values), on purpose.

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
- The 3D match uses no NFT pictures (`sprite: null`). Only Choose Whale and the 2D fallback load them.
- **Indexer:** the API description is public at `/openapi.json`, but every data route needs Basic auth
  (`SSOW_INDEXER_USER` / `SSOW_INDEXER_PASSWORD` in Whale-road's secrets). There is no bulk route, so
  traits and rarity cost one request per whale. Keep every caller under the shared `ri_budget` counter.
- **OpenSea:** Whale-road's `OPENSEA_API_KEY` was checked on 2026-12-17. It is the same key the Discord bot
  uses, and OpenSea answers it with HTTP 200. It is still the fallback for OG ownership and Choose Whale pictures.
