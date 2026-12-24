# Whale World: the plan

A cosy 2D pixel harbour town at `/world/`, where SSoW holders walk around as their own Pixel Whale.

**Status: APPROVED on 2026-12-24. The walk is finished and approved, for all 10,000 whales. Eight traits move by themselves, approved too. Session 2, the look test, is built and waits for the owner's OK.**

- **Branch:** `whale-world`, started from the live version of `main` (e4ec76a), in its own folder `Vibe-Athon-world`.
- **Not published.** The branch is on GitHub as a backup since 2026-12-24, when the owner asked for it. Vercel makes a preview site of every pushed branch, so `vercel.json` switches that off for this one. It goes live only after "publish it".
- **Off limits:** the live database, the game pages, and the owner's other folders. A Whale 2048 contest runs until about 1 January 2027.
- **Next step:** the owner looks at the corner with the Cigar Lounge: pictures in `originals/world-look/index.html`, the page to walk around in is `world/index.html`. **The rest of the map only after the owner's OK.**

## What was asked

1. **Phase 1, solo only:** walk with the keyboard or a phone joystick, with a camera that follows. One small, polished map: town square, beach, street of apartments. Buildings that open Whallion, Poker, Whale 2048 and Whale Pool. Day and night by real time, and snow in December (this winter until 31 January). Pick your whale by number, no wallet. Smooth on phones. Works with the site's menu and dark mode.
2. **Whales:** use the official Pixel Whale pictures (IPFS, by number). They breathe like in the Whale Fetcher bot and walk like the owner's reference GIF of whale #5172. The bot itself is never changed. Right is the walk, left is the walk flipped, up and down use the side view for now.
3. **First, a test:** 12 very different whales walking, and a count of how many of the 10,000 might look wrong.
4. **Whale drawing stays separate,** so sir Champ's sprite sheets can replace it later.
5. **Never commit** sir Champ's files, the reference GIF or a bulk copy of the collection. The repo is public.
6. **Phases 2 to 4:** plan only.

## The whales

### How the whales walk

Every Pixel Whale stands in the same pose on a picture of 100 x 100 art pixels. So one set of measurements fits all 10,000: where the head, arms, legs and clothes are, and where each item is held.

The first version used the Whale Fetcher bot's walk, which slides cut-out legs. The owner did not approve it, because the legs looked cut, and sent a GIF of #5172 as the reference. The walk is now redrawn after that GIF.

- **Walk:** 6 steps, 0.1 s each. Every step has its own drawing of the legs and arms: the knees bend, the feet take turns, the arms swing, the body goes down 1 or 2 pixels and the head nods.
- **One drawing for all whales:** `whale-poses.js` says for every spot of a step which spot of the standing whale to copy. So all whales take the same steps, each in its own skin and clothes. An outline spot always copies an outline spot, which keeps the dark line closed.
- **Clothes:** dresses, robes and coats hang over the legs in one piece. The short cape lies over the arms, the long one hangs behind the legs.
- **Held items** go along with the hand, in front of the body and behind the fingers. The second money bag hangs from the other hand, behind the body.
- **Idle:** 4 frames, 0.15 s each. The bot's breathing wave: head, then body, then hands.
- **Traits decide the hard parts:** Outfit says what hangs over the legs, Fin says what is held or worn on the arm.

All of it is JavaScript (`world/whale-walk.js`), so each visitor's browser builds the frames once, in about a hundredth of a second. The breathing is compared pixel by pixel with 23 GIFs from the bot.

### What the bot never had to handle

Counted from the traits of all 10,000 whales, after looking at every outfit, hat and item enlarged.

| Problem if the bot is copied unchanged | Whales | What is done instead |
|---|---|---|
| Background colour trapped inside a halo, a hoop or the crown: a coloured blob on a map | 1,188 | Everything in exactly the background's colour goes, except inside the whale's own outline, because a light blue whale can stand on light blue. No hat, outfit or item uses those colours |
| Writing reads backwards when walking left: "24" (128), ROCK (215), "$" on the bags (297) | 630 | The writing is turned first, so it reads right again after the flip. Nothing else on the whales can be read |
| Glass and glow tinted by the background: Fish Bowl, Ski Mask, green and red lasers | 277 | Real see-through colours; the laser beams fade out instead of ending in a hard cut |
| Golden and icy arms turn dull on two steps and hop at the shoulder | 265 | They keep their colours and bend like every other arm |
| King of the Sea's cape breaks open behind the hands and legs | 35 | The whole cape is completed and hangs behind them |
| **Clearly wrong, each whale counted once** | **2,266** | **All fixed** |
| Small flickers: the Astronaut's red bands and the Construction Worker's hem blink, a dot of a vest or dress goes along with the arm, an edge of the lifted leg shows beside dresses and coats | about 1,800 more | Fixed too |

Also different from the bot: no holes or shadow marks behind the arms, the second money bag is whole, and a pipe, a fish, a chin strap and the Fish Bowl move with the head in one piece. Trident and Staff are about 88 pixels wide, twice the whale, so in the town only the feet bump into things.

### How many of the 10,000 might look wrong

Checked on 2026-12-24 with the finished walk: all 10,000 whales, on all six steps, by program, and about 200 random ones by eye.

- **Holes in arms or legs: none. Loose pieces: none.** Walking left is always the mirror image, except for writing, which still reads right.
- **1,818 groups of outfit, item and step, and each group has exactly one shape.** So one whale per group shows how all the others look. All 47 outfits were looked at enlarged, on every step.
- **Found and fixed, biggest group first** (in brackets: how many whales wear it):
  1. The dark line stopped short at the armpit: Sailor, Astronaut and Basketball (651).
  2. The far shoulder lost its dark edge: Pilot and Bowler (364).
  3. The backpack was cut off where the arm had covered it: Student (251).
  4. A gap between the hand and the comic: Punks Comic (53).
- **For comparison:** with the bot's method copied unchanged, 2,266 whales (23%) would show something clearly wrong.

Left as they are, because nobody would notice them at normal size:

| What | Whales |
|---|---|
| Two white sparks on the legs are missing while walking | Lightning skin (167) |
| Where a staff or a trident covers the pattern of long clothes, the pattern behind it is a guess | 11: Actress, Caveman and Sun Dress, for example #475 |
| A thin row of the second money bag shows below the hem on step 4 | 8: #1091, #1417, #1853, #5065, #7430, #8424, #8732, #9996 |
| One pixel of the far shoulder has no dark edge under the pipe on steps 1 and 2 | 15: Pilot or Bowler with a pipe, for example #1102 |
| 1 to 4 pixels at the edge of the apron, under the second money bag | 2: #2208, #3081 |
| Three corner pixels of the cape behind the comic are dark red instead of bright red | 1: #6494 |
| One pixel under the rim of the fish bowl on step 2 | 1: #3061 |
| A single pixel of a pattern sticks out on one step | 8: #1145, #1306, #1886, #4210, #6302, #7358, #9134, #9430 |
| The shading along the inner side of the far arm is a little jagged on steps 4 and 5 | all |

### Traits that move

Built on 2026-12-24 after the owner's list, and approved the same day ("All eight animations are approved"). The local page `originals/whale-test/effects-check.html` shows each one on two real whales, standing and walking, both ways.

| Trait | Whales | What moves | When the device asks for less motion |
|---|---|---|---|
| Pipe | 287 | The tobacco glows brighter and dimmer, puffs of smoke drift up and fade | Glows slowly, no smoke |
| Cigar | 276 | The same at the tip | The same |
| Unshaved Cigar | 239 | The same at the tip | The same |
| Flames | 89 | Three tongues of fire take turns, like in the reference GIF, and a few sparks fly up | The shape stays, only the colours move slowly |
| Halo | 129 | Floats 2 pixels up and down while a shine goes round it | The shine goes round, no floating |
| Hologram Hat | 87 | Two short glitches (sideways jumps, colour split, flicker), calm in between | Gets a little weaker and stronger, slowly |
| Laser | 55 | Normal eyes, flash, longer, almost full, full with sparks, quickly back in. Then 0.95 s of rest | The whole beam stays, as on the official picture |
| Green Lasers | 34 | The same, slanting up as on the official picture | The same |

Together 1,160 whales. 35 of them have more than one of these traits, and #8766 has three.

- **One clock, not the steps.** Every effect follows the time of the page, so nothing restarts when a whale starts, stops or turns. The whale's number sets its own time, so whales do not move in sync.
- **Clean loops.** All of it fits in 3.6 s, and so do the walk and the breathing (6 times 0.6 s). After 3.6 s the whole whale is exactly back at the start. The official picture is one moment of every loop.
- **For the Discord bot later:** `tools/world-moment.js` gives a whale at any moment as pixels, without a browser. One GIF is the 72 moments of 50 ms, and moments that look the same become one longer frame.
- **Same pixel size, own colours, no blur.** Only smoke, glow and the hologram are see-through.
- **No fast flashing:** nothing gets bright and dark more than three times a second.
- **What a beam or a hat hides** is not on the official picture. Other whales show it: `whale-behind.js` says where the same whale has that colour. Between two shots a laser whale has the most common eyes of the collection (Unamused).
- **Small pictures on top of the walk.** Whole whales for every moment would be 720 pictures each. Now it is 10 whole ones and a few small ones.

Checked by program on all 1,160 whales: everything stays inside the frame, left is the mirror image, no fast flashing, few enough colours for a GIF, and the official picture comes by on every step. The 115,649 spots that a beam or a hat uncovers were compared with the rest of the collection. After that all 10,000 walks were checked again.

- **Found and fixed:** a thin dotted line in the colour of the old background beside the green beams, on all 34 whales with green lasers. The approved walk had it too.
- **Speed:** 40 whales with effects on a phone-sized screen, with the computer slowed down 4 times: 2.3 ms for one picture, so far more than 60 a second. Slowed down 6 times: 94 a second. Without a graphics chip: about 31. A real phone comes in session 5.
- **Preparing a whale** takes 16 ms, and 47 ms when slowed down 4 times. Only once per whale.

Left as they are, because nobody would notice them at normal size:

| What | Whales |
|---|---|
| Less motion only: where the green beam fades out, the hat or flame behind it shows a little more than in the approved still version | #5121, #7727, #8766 |
| Less motion only: 2 to 5 spots on the edge of the head are a little less green | #5121, #6773, #7727, #8766 |
| Behind the beam, one row at the foot of the flame has the flame's colour | #5121 |
| A few spots in the fish bowl are one shade off (1 of 255) | #6759 |

### Other traits for later (not built)

Saved for later on the owner's request (2026-12-24). Don't build them before the owner picks some. With all of these, 4,384 whales would have something that moves.

- **Start with these:** Spinner 151 (the propeller spins), Fish Bowl 31 (the goldfish swims), Lightning skin 169 (lightning runs over the body), Trippy skin 108 (the colours flow), Mega Bot skin 92 (the lights blink), Cyborg eyes 95 (the red eye pulses), Third Eye 406 (blinks and glows), Sad eyes 383 (tears run down).
- **Small, but nice:** Bunny Ears 229, Winged Helmet 277, Jesters Hat 342, Headphones 210, King of the Sea 35 (the long cape waves), Astronaut 141, Fish in the mouth 86, Sleepy eyes 519.
- **A shine or a sparkle:** Jewels 162, Diamond Hands 103, Trident 90, Staff 67, Gold skin 49, Ice skin 86, Rainbow Grill 94, Gold Grill 63, Ice Grill 74, Ego Death 60, Crown of Neptune 61, Gold Laurel Wreath 72.

### The 12 test whales

| Whale | Why |
|---|---|
| #6494 | Cape, Fish Bowl and comic, all in one: the hardest whale |
| #1145 | Cape, halo, Lightning skin |
| #8694 | Trident and Wizard Hat, light blue on light blue |
| #475 | Staff, long dress, Hologram Hat, light blue on light blue |
| #3015 | "24" shirt, "$" bag, halo, cigar |
| #4901 | Crown of Neptune, Diamond Hands, Ice skin |
| #8002 | Astronaut, Bunny Ears, Diamond Hands |
| #742 | Trippy skin, doctor's coat, Heart Eyes |
| #2152 | Trident, Pimp Hat, robe, fish in the mouth |
| #2227 | Flames, pipe, Lightning skin |
| #3022 | Fish Bowl with a gold hoop inside it, no clothes |
| #5969 | Plain whale with a gold hoop: no hat, no clothes |

#5172, the whale of the reference GIF, comes with them. The local page `originals/whale-test/final-check.html` shows all 13 walking right and left, and every step 6 times as big next to the same step of the GIF.

### Loading a whale

- The browser asks IPFS for the whale's details, then its picture. That took 0.5 to 1.6 s in the latest tests, and 8.8 s at worst. Three IPFS servers are tried in turn.
- Your whale is then saved in your browser, so the next visit is instant. Only the last whale is saved (about 10,000 characters).
- While it loads, or if IPFS is down, you walk as a plain blue guest whale that then changes into yours.
- The page reads the picture file itself, because some browsers (Brave, for example) change the colours when a page reads a drawn picture back.
- The free IPFS servers refused requests after about 34 quick ones. That is fine for one player, but Phase 2 needs our own cache.
- Numbers run from 0 to 9999. No wallet, so anyone can type any number. The name tag shows only the number.

### Swapping in sir Champ's sheets later

One file, `world/whale-art.js`, turns a whale number into a finished set of frames: idle and walk for right, left, up and down, plus where the feet are. The game only ever asks for "whale 1234, walking left, frame 3". Champ's version answers the same question from his layers, stacked by trait, and nothing else changes.

**Agreed with the owner (2026-12-24):** his sheets sit in private storage, and our server sends only the finished whale that was asked for, never the separate layers. The reason: anything a website shows, visitors can download, and keeping his files out of the repo does not change that. The owner will ask him. Until he agrees, his files belong in a folder outside both the repo and OneDrive, because OneDrive uploads what is in it.

## The map

About 96 x 64 tiles of 32 pixels (3072 x 2048). That is roughly 2 to 3 screens each way on a desktop, and about 20 seconds to cross. Whales are shown at their real pixel size, about 85 pixels tall, and everything else is drawn to match.

```
  ^^^^^^^^^^^^^^^^^  pine hills (edge of the world)  ^^^^^^^^^^^^^^^^^
  [Apt 1]   [Apt 2]   [Apt 3]   [Apt 4]   [Apt 5]     APARTMENT STREET
  ====== lamps ==== mailboxes ==== benches ==== trees ===============
                              |  |
  [ CIGAR LOUNGE ]        TOWN SQUARE           [ WHALE ARCADE ]
      Poker             fountain, statue            Whale 2048
                        benches, notice board
  [ POOL HALL ]              |  |
      Whale Pool        (you arrive here)
  ================= harbour promenade, welcome gate ================
   HARBOUR                                    BEACH
   fishing boats, crates,                     palms, towels,
   lighthouse                                 sandcastle, picnic
   |pier|--[ DIVE SHOP ]                      . . . . . . . . . .
   |    |     Whallion                       . . . . . . . . . . .
  ~~~~~~~~~~~~~~~~~~~~~~~~~~~ sea ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
```

- **Game buildings:** walk into a door and a small card asks, for example, "Cigar Lounge: play poker?" with **Go in** and **Stay**. Go in opens the normal game page. When you come back, you stand outside that same door. The game pages are not changed.
- **Apartments:** good-looking from outside, with lit windows at night. The doors say "Opening later" (Phase 3).
- **Little life:** waves, smoke, gulls, a turning lighthouse lamp, footprints in sand and snow.
- **Props:** only decorations the owner drew, and only from the owner's own files. Nothing that came from Pixels or Reforge. The owner confirmed numbers 1 to 8 of the list below.
- **The rest** (ground, houses, trees, water) is original pixel art made for this map.

### The look test: one corner of the square

Built in session 2, on 2026-12-25. A piece of the real map, 1152 x 832 art pixels: the Cigar Lounge, a neighbour's house, the garden wall with a gate, the square with a statue, and the quay with a fishing boat.

- **Four looks:** day, sunset and night with three buttons, and a snow button that goes with each of them. Later the clock decides, as described below.
- **Same pixels as the whales.** Everything is drawn at the whales' size, with the same dark outline, and made bigger by a whole number only. So no pixel is ever blurred or bigger than another. On every screen at least 360 x 330 art pixels of the town fit.
- **The door** is 64 wide and 110 high. The tallest hat (Bunny Ears, for example #3) ends 102 above the ground.
- **In front and behind:** whoever stands lower on the screen is in front. Something big in front of your whale turns half see-through. Whales stop at walls, slide along them, and walk round a post by themselves.
- **At the door** a sign says "Enter Cigar Lounge". Nothing opens yet.
- **Night:** the picture gets darker and bluer, except where lamps, windows, fire, halos and lasers light it up. Every whale has a thin pale edge, a little moonlight around it and keeps a quarter of its own colours, so all-black whales are easy to see too.
- **Snow:** flakes in three sizes, snow on roofs, benches and trees, a swept path to the door, and footprints that are gone after 9 seconds.
- **Which whale:** type a number, or take one of nine quick picks. The whale picker of session 4 is therefore already there in a simple form.
- **All art is our own,** drawn by code in `tools/world-*.js`, plus three of the owner's decorations (table below).

**Speed**, on a phone-sized screen, walking, with the computer slowed down 4 times: more than 120 pictures a second in every look, also with 40 whales. Without a graphics chip: about 60, and about 50 at night in snow. Slowed down 6 times and without a graphics chip: 31 at the least. A real phone has not been tested yet. The first load of the town is about 140 KB, not counting your whale and the fonts.

### The owner's own decorations (1 to 8 confirmed)

The numbers are the same as on the test page. Used so far: **1** as the statue on the square, **6** on the lounge while there is snow, **8** on the lounge's sign. Not used yet: 2, 3, 4, 5 and 7, because they did not fit this corner.

| | Decoration | Where in the town |
|---|---|---|
| Own original file found, fits the town | 1 Whale Teacup, 2 "Whable" table, 3 Whale couch, 4 whale-tail chair, 5 and 6 Christmas lights (short and long), 7 peeking whale, 8 whale logo | Square, promenade, beach, winter lights |
| Own original file found, suggest leaving out: each looks like a member's own whale | 9 Champ toy, 10 Doc toy, 11 Kyoya toy, 12 Kyren toy, 13 Meta toy, 14 Statue Mouseeared Mime, 15 Statue King Coop | - |
| Own original file found, suggest leaving out for now | 16 Valentines Whale (better in February), 17 DZNTS picture and 18 Whale Stacked (another project's character or logo) | - |
| Only a copy that came back from Pixels on this computer, so not used | Whale Gate, Whaling Frenzy arcade, Photobooth, Whale Motto, Hologram, Stoned Statue, standee booth and the other listed pieces. The Whale Cup file is only half finished | The town gets newly drawn ones instead, unless the owner has the original files |

### Day, night and snow

- The clock of the visitor's own device decides: dawn 5 to 7, day 7 to 17, dusk 17 to 19, then night with lit lamps and windows.
- Snow in December, and this winter until 31 January 2027: falling snow, white roofs and white ground. The sea stays open.
- For testing, a preview link can force any hour or date.

### Menu and dark mode

The normal site menu sits on top and the town fills the rest of the screen. Dark mode changes the menu, cards and buttons. The town itself follows the clock, not the dark mode button, just as the game boards elsewhere on the site stay the same in both modes. A plain list of links to the four games sits below the town, for keyboards and screen readers.

## How it is built

### Approaches considered

| Approach | For | Against |
|---|---|---|
| **A. Our own small canvas engine (chosen)** | Tiny download, same style as the other games on the site, full control of pixel sharpness | We write the camera and collisions ourselves (small for one map) |
| B. Phaser, a ready-made game engine | Camera, map loading and collisions included | A large download for one small map, and a new library to maintain |
| C. three.js, as in Whale Royale | Already used there | Made for 3D; pixel art gains nothing and phones work harder |

### Files (all in `world/`)

| File | Job |
|---|---|
| `index.html`, `world.css` | The page: town, buttons, whale picker, the sign at a door, joystick. Later the site's menu and the cards |
| `world.js` | Puts it all together: the clock, the buttons, the sign at the door |
| `whale-art.js` | Whale number to finished frames. The only file that knows where whales come from |
| `whale-walk.js` | One picture in, walking and standing frames out |
| `whale-poses.js` | The six steps of the walk, made by `tools/world-poses.js`. Positions only, no pictures |
| `whale-parts.js` | Where the body parts, clothes and items are, made by `tools/world-parts.js`. Positions only, no pictures |
| `whale-effects.js` | What moves by itself on a whale: smoke, fire, halo, hologram, lasers |
| `whale-behind.js` | What a beam or a moving hat hides, made by `tools/world-behind.js`. Positions only, no pictures |
| `map.js` | The map: ground, buildings, walls, doors, lamps |
| `draw.js` | Drawing: camera, draw order, light, snow |
| `input.js` | Keyboard and joystick |
| `game.js` | Walking, walls, footprints. Later: saving your place |
| `art/town.png`, `art/town.js` | One sheet with all our own art, and where each picture is on it. Made by `tools/world-art.js`, never by hand |

The art is drawn by `tools/world-paint.js` (the paint box), `tools/world-houses.js`, `tools/world-things.js` and `tools/world-ground.js`. After a change, `node tools/world-art.js` makes the sheet again.

The tests are `tools/test-world-whales.js`, `tools/test-world-effects.js` and `tools/test-world-art.js` for the whales, `tools/test-world-paint.js` and `tools/test-world-town.js` for the art, the map, the walking and the camera, and `tools/test-world-page.js` for the page itself, in an invisible browser with keys and a finger on the joystick. The official pictures they need are fetched by `tools/world-pictures.js` and stay in `originals/whale-test/`, which git ignores. The local pages are in that folder too and never leave this computer: `effects-check.html` (traits that move), `final-check.html` (the finished walk) and `walk-test.html` (steer any whale). So are the checks of all 10,000 walks and all 1,160 whales with moving traits, in `check-all/`. The pictures of the look test, and the tools that take them and measure the speed, are in `originals/world-look/`.

- **Outside this folder:** one line in `tools/build.js` so `world/` ships with the site. Links from the Minigames page and home page are added only at release.
- **Subfolder links:** the page must work at `/world`, `/world/` and on GitHub Pages, where the site sits in a subfolder. All three get tested.
- **Saved in the browser only:** whale number, whale frames, position, sound on or off.

### Smooth on phones: the targets

- 60 frames a second on a mid-range phone, tested first with the computer slowed down 4 times, then on a real phone.
- Under 1 MB for the first load, not counting your whale.
- Only the visible part of the map is drawn. Everything pauses when the tab is hidden.
- With "reduce motion" on, there is less snow, no camera glide, and calmer traits (done).
- Every whale starts its breathing at a different moment, so a crowd does not breathe in sync. The game has to do this; the traits already do.

### Safety checks before every commit

- No whale picture is added to the repo. The test whales stay in a temporary folder.
- A check lists every new image and stops if one is not on the list of our own art.
- No game page, database file or server function has changed.

## Phase 1: 5 sessions, maybe 6

| Session | What gets done | You check |
|---|---|---|
| 1 (done) | The whales: idle, right and left, redrawn after the reference GIF, and all 10,000 checked | **Do the 12 whales and #5172 look right?** |
| Extra (done) | Eight traits move: smoke, fire, halo, hologram and lasers | Approved |
| 2 (built) | Look test: one corner of the square with the Cigar Lounge, by day, at sunset, at night and in snow. A whale you can already walk around, with the keyboard or a joystick | **Is this the style you want?** |
| 3 | The whole map: square, harbour, beach, apartments, walls and doors | Walk around it |
| 4 | Buildings open the games, whale picker, day and night, snow, menu, dark mode | Try it all |
| 5 | Phone speed, sounds, full tests on desktop and phone, release rehearsal | **Test on your phone, then "publish it"** |

The sixth session is for your changes to the look. Your phone can open the test version over your home Wi-Fi, so nothing has to be published for that.

## Later phases (plan only)

### Phase 2: together

See who is online, chat bubbles, emotes.

- **Server:** a small always-on program (Node with WebSockets). The free Supabase plan is not suited to many whales moving at once. It can still keep names, blocks and reports.
- **The owner's own small server can do it.** Checked 2026-12-24, reading only: almost idle, with enough free memory. Other programs run there too, so the world gets a memory limit and cannot push them out.
- **What that server still needs:** a web address with a security certificate (browsers require this from an https site), one open port, automatic restart, and an alert if it stops.
- **Size:** start with 40 whales per copy of the town. When one is full, a second opens. A full town for one hour sends roughly 0.5 GB, so check the server's data allowance before big events.
- **Many new whales at once:** preparing 40 takes 0.1 s, or 0.2 s when slowed down 4 times. A background worker can do it, so the town does not stutter when it fills up.
- **Whale pictures:** our own cache, because the free IPFS servers block busy visitors. The same service can later send the finished whales made from sir Champ's sheets.
- **Chat safety, all of it before chat opens:** word filter on the server, a limit on message speed, no links, mute, block, report with the last few messages attached, and a page where moderators can remove someone. Somebody has to read the reports, so choose the moderators first.
- **Estimate:** 6 sessions, maybe 7.

| Session | What gets done |
|---|---|
| 1 | The world program on the server: web address, certificate, memory limit, restart, alert |
| 2 | Seeing each other: smooth movement, name tags, full towns, reconnecting |
| 3 | The whale picture service and its cache. **From here, people can walk around together, without chat** |
| 4 | Chat bubbles and emotes, word filter, speed limit, no links |
| 5 | Mute, block, report, and the moderator page |
| 6 | Test with 40 pretend whales, security check, phones, release |

The seventh is for what the test with real people brings up.

### Phase 3: holders

Holder-only entry, your own apartment to decorate, events.

- Typing a number proves nothing, so this needs real proof: a free wallet signature, or a Discord login with the holder role. The site has avoided signing so far, so that is the owner's decision.
- Apartments need a database for the furniture. The Whale Cove decorations are a ready first set.
- Events start simple: an announced time, a decorated square, a notice board.

### Phase 4: wallet card

An Apple or Google Wallet card with your whale on it that opens the world.

- **Apple** needs a paid developer account (99 US dollars a year when last checked) and a signing certificate kept on the server. The link sits on the back of the card.
- **Google** needs an issuer account that Google approves.
- It makes the most sense after Phase 3, when the card can stand for a proven holder.

## Decisions (owner, 2026-12-24)

1. **Snow:** yes, until 31 January this winter.
2. **Whale Cove decorations:** only the ones the owner made. Nothing that came from Pixels or Reforge. The list above comes first, for confirmation.
3. **Sir Champ:** agreed, the server only sends finished whales. The owner will ask him.
4. **The walk:** like the reference GIF. The GIF is only a reference, never published and never in the repo. Walking left is the same walk flipped, up and down use the side view.
5. **Decorations 1 to 8** are okay.
6. **Session 1:** also fix the halo and hoop background and the flipped "24". The 12 whales must include a halo, a hoop, a cape, a trident, a dress and a very big hat. Stop after the test and show it.
7. **The 12 whales and #5172** look right. The tiny leftovers can stay.
8. **Backup:** the branch goes to GitHub, without merging or publishing.
9. **Traits that move:** they play while standing and walking, on their own timing, never in sync, in the whale's own colours and without blur. No fast full flashing, and calmer when the device asks for less motion. Clean loops for the Discord bot. The two laser GIFs only show the movement; their art is not copied.

10. **The eight moving traits** are approved. The other traits are saved for later, not built before the owner picks some.
11. **Session 2:** one corner of the square with the Cigar Lounge, by day, at sunset, at night and in snow, with buttons to switch. Cosy pixel harbour town, same pixel size as the whales, dark outlines, warm colours, our own art, decorations 1 to 8 only where they fit. The door fits a whale with a tall hat, dark whales stay easy to see at night, it runs smoothly on a phone. At the door only the text "Enter Cigar Lounge". Then stop until the owner's OK.

## Log

- **2026-12-24, session 1:** the walk in JavaScript (`whale-walk.js`, `whale-parts.js`), the loader with the guest whale (`whale-art.js`), 163 tests, the test page with the 12 whales and a field where you steer any whale, the count for all 10,000, and the numbered decorations. Nothing pushed, nothing published, the database and the bot not touched.
- **2026-12-24, the walk redrawn:** the owner did not approve the first walk (the legs looked cut) and sent a reference GIF. Six new drawings of the legs and arms, first for bare legs and trousers (approved), then for the four hard whales: dress, cape, trident, writing (approved). After that the last details: the second money bag's hand, golden and icy arms, trouser bands, the pipe. The old tests now describe the new walk: 306 for the walk, 23 for the loader. Checked all 10,000 whales, fixed the four groups listed above. The pictures for that check were only in a temporary folder of this computer. Nothing pushed, nothing published, the database and the bot not touched.
- **2026-12-24, the backup:** checked that no official pictures, GIFs or private files are included, then pushed the branch. One line in `vercel.json` stops the preview site. Not merged, not published.
- **2026-12-24, traits that move:** the eight traits from the owner's list, 189 tests for them, and a check of all 1,160 whales. The dotted line beside the green beams is gone. Approved, then pushed as a backup. Not merged, not published, the database and the bot not touched.
- **2026-12-24, GIFs for Discord:** nine GIFs, one for each moving trait and one with all eight whales, in the owner's folder `whale-gifs` on the Desktop. They are not in the repo. `originals/whale-test/make-gifs.js` makes them.
- **2026-12-25, session 2, the look test:** the corner with the Cigar Lounge in every look, walking with keys and joystick, walls, doors, night light, snow and footprints. 140 tests for it (22 paint box, 46 town, 41 whales, 31 page), and all older tests and the checks of all 10,000 whales ran again. The evening and night light was made cheaper for devices without a graphics chip: it was 40 to 47 pictures a second. Only on this computer: not pushed, not merged, not published, the database and the bot not touched.
