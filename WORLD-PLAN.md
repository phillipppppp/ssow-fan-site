# Whale World: the plan

A cosy 2D pixel harbour town at `/world/`, where SSoW holders walk around as their own Pixel Whale.

**Status: plan APPROVED on 2026-12-24. Finished and approved: the walk for all 10,000 whales, eight traits that move, the look of the town (session 2), the Cigar Lounge in 3/4 top-down view in every look and in the game (step 1), 26 more traits that move or shine (step 2), and the plan for the big map. The picture of the town square is approved too, and the square is built in the game (Map 1). Now: the owner walks around in it.**

- **Branch:** `whale-world`, started from the live version of `main` (e4ec76a), in its own folder `Vibe-Athon-world`.
- **Not published.** The branch is on GitHub as a backup, only when the owner asks for it: last on 2026-12-25, with the 14 traits of batches B and C. Vercel makes a preview site of every pushed branch, so `vercel.json` switches that off for this one. It goes live only after "publish it".
- **Off limits:** the live database, the game pages, and the owner's other folders. A Whale 2048 contest runs until about 1 January 2027.
- **Next step:** the owner looks at the finished town square. Commits on this branch are allowed, a push only after the owner has seen it and says yes. After the OK: Map 2, the harbour.
- **To walk around** in the corner: `world/index.html`. Pictures: `originals/world-look/index.html`. The sketch of the big map: `originals/world-look/next.html`. The shines: `originals/whale-test/shines-check.html`. The 14 traits: `originals/whale-test/moves-check.html`. All on the owner's computer.
- **On a phone, same Wi-Fi:** double-click `tools/play-on-phone.cmd` and type the address it shows. It only gives out the files of the game, only to devices at home, and stops when the window closes.

## What was asked

1. **Phase 1, solo only:** walk with the keyboard or a phone joystick, with a camera that follows. One polished map, first a small one, since 2026-12-25 a big one (point 7). Buildings that open Whallion, Poker, Whale 2048 and Whale Pool. Day and night by real time, and snow in December (this winter until 31 January). Pick your whale by number, no wallet. Smooth on phones. Works with the site's menu and dark mode.
2. **Whales:** use the official Pixel Whale pictures (IPFS, by number). They breathe like in the Whale Fetcher bot and walk like the owner's reference GIF of whale #5172. The bot itself is never changed. Right is the walk, left is the walk flipped, up and down use the side view for now.
3. **First, a test:** 12 very different whales walking, and a count of how many of the 10,000 might look wrong.
4. **Whale drawing stays separate,** so sir Champ's sprite sheets can replace it later.
5. **Never commit** sir Champ's files, the reference GIF or a bulk copy of the collection. The repo is public.
6. **Phases 2 to 4:** plan only.
7. **A much bigger world (2026-12-25), only as a plan for now:** at least 4 times as big as first planned, in areas that each feel different: town square, apartment street, harbour with boats, beach, a park or forest, a lighthouse on a cliff, and a hidden cave. Things to find: secret paths, a hidden chest that moves every day, small islands reached by bridge or boat, signs, and little surprises. No big empty spaces: something to look at or to do every few seconds of walking. A small map in the corner, and fast travel between areas you have already visited. Only the areas near the player are loaded, so it stays smooth on a phone.
8. **Two steps before that (2026-12-25):** first the Cigar Lounge in 3/4 top-down view, then more traits that move.

## Two steps before the map

The owner's order: finish one step, show it, and wait for the OK before the next. Commit each approved step to `whale-world`. No merge, no publishing.

### Step 1: the Cigar Lounge in 3/4 top-down view

**State: done and approved (2026-12-25), in every look and in the game.**

What the owner wants:

- **Keep** the style, colours and details of the approved lounge. Only the view changes, from flat to 3/4 top-down, like the buildings in the game Pixels. The owner's screenshot of Pixels is only for the camera angle and the depth. Nothing of their buildings or art is copied. (The screenshot did not arrive in the chat, so the picture follows the owner's words.)
- **Front wall:** faces us, almost the same as before.
- **Roof:** more of it seen from above, the ridge further back, part of the far side visible.
- **Chimney, dormer, window ledges and sign:** their tops show. We look down into the chimney pots.
- **Awnings:** stick out towards us, the striped top shows, their shadow falls on the windows below.
- **Door:** 2 or 3 steps down to the ground, with a doormat.
- **One soft shadow** on the ground, falling to the right. Everything uses the same light.
- **Ground:** cobbled street and pavement seen from above. In front: flower pots, a bench, a lamp post, crates, a small sign board.
- **Whales** walk in front of it, and behind the roof when they are further back.
- **Order:** first one picture at real game size with 2 whales in front. After its OK the looks for day, sunset, night and snow.

How the new view is drawn, for this house and every later one:

- **Heights in full, depth shorter.** What stands up is drawn at its full height, what lies on the ground at about 0.6 of its depth. The lounge takes 116 rows of ground.
- **One sun,** to the left and a bit in front of the houses. Left sides are light, right sides dark, tops the lightest. Shadows fall to the right and a little to the back, at sunset half as far again. `sun` in the `LOOKS` of `world/draw.js` is the only place that says so.
- **`solids`:** every thing says how much room it takes, as simple boxes and ovals. Its shadow comes from that, and also where a whale can't walk. All shadows are put together first, so two of them are never darker than one, and then they get a soft edge.
- **Snow** lies only on what is flat and has nothing standing on it (`blanket` in `tools/world-paint.js`), and never on something that shines.
- **Whatever lies flat is visible:** the far side of the roof, ledges, the top of the sign, the earth in a pot, the seat of a bench, the inside of an open crate.

What the second half brought:

1. **The looks:** sunset, night and snow for the house and everything in the street. Snow lies on both sides of the roof, on ledges, the sign, awnings, the bench, crates and pots; the way to the door is swept. Lamps and windows throw their light on the ground.
2. **In the game:** the house is a wall only where it stands (116 rows), so a whale can walk behind the roof. When something big covers your whale, all of it turns half see-through, with its windows, lights and birds. On the two steps a whale really stands higher.
3. **The rest of the corner** in the same view: the neighbour's house, the walls, the gate, the barrels, the boxes and the fishing boat. The flat versions are gone.

Not asked for, but the owner likes it: the boat drawn again in the new view, and two more lamps (in the lane and in the garden). Also, on a wide, low screen the camera looks a bit further up, so the roof is in view.

### Step 2: more traits that move

**State: done and approved (2026-12-25). Batches B and C were built together, before the town square.** 26 traits from the list the owner got on 2026-12-24, in three batches. The number is how many whales have it.

| Batch | Traits |
|---|---|
| **A. Shines and sparkles** (12). One shared shine effect, in each trait's own colours | Jewels 162, Diamond Hands 103, Trident 90, Staff 67, Gold skin 49, Ice skin 86, Rainbow Grill 94, Gold Grill 63, Ice Grill 74, Ego Death 60, Crown of Neptune 61, Gold Laurel Wreath 72 |
| **B. The eight to start with** | Spinner 151 (the propeller spins), Fish Bowl 31 (the goldfish swims), Lightning skin 169 (lightning runs over the body), Trippy skin 108 (the colours flow), Mega Bot skin 92 (the lights blink), Cyborg eyes 95 (the red eye pulses), Third Eye 406 (blinks and glows), Sad eyes 383 (a slow tear) |
| **C. The six small ones** | Bunny Ears 229, Winged Helmet 277, Jesters Hat 342, King of the Sea 35 (the long cape waves), Astronaut 141 (the small lights blink), Fish in the mouth 86 |

**Left out on the owner's wish (2026-12-25):** Headphones (210) and Sleepy eyes (519). They stay exactly as they are, without any animation, and a test makes sure of it.

The owner's rules:

- The same rules as for the first eight: standing and walking, both directions, own timing, the whale's own colours, sharp pixels, clean loops.
- At most 2 strong effects on one whale at the same time. The others stay small or take turns.
- A shine about every 3 to 4 seconds. Ears, wings and blinks only now and then.
- Trippy and Lightning skins slow and soft, no fast flashing. Sad eyes: a slow tear now and then.
- The face and the outfit must stay easy to see.
- Test the whales with the most moving traits first, then 40 mixed whales.

Good to know: the first eight are in `world/whale-effects.js`, the shines in `world/whale-shines.js`, the fourteen in `world/whale-moves.js`. Each fits in one loop of 3.6 seconds, so one shine per loop is right. Ears, wings, blinks and tears have a loop of 7.2 seconds, because the owner wants them half as often. With all of them, 3,907 whales have something that moves.

## Map 1: the town square

**State: the picture is approved (2026-12-25) and the square is built. It waits for the owner's OK. Not pushed.**

What the owner wants (2026-12-25):

- **The same view and style** as the Cigar Lounge.
- **Buildings:** Pool Hall and Whale Arcade, each with its own colours and character, so they are easy to tell apart. Whallion's Dive Shop waits for the harbour.
- **A centrepiece everyone remembers,** like a big whale fountain, with benches and lamps around it.
- **Small life:** birds that fly away, moving trees, chimney smoke, ripples on the water.
- **Open space** for events later, and clear paths to the harbour and to the apartment street, with a "coming soon" sign where they end.
- **All four looks work:** day, sunset, night and snow.
- **Doors** show "Enter ..." for now.

What the owner added with the OK for the picture:

- **A big clock** in the gable of the timber house, with the real time where the player is.
- **Calmer cobblestones,** so whales and paths stand out more.
- **The Whale Arcade door will open the Minigames page later,** not only 2048.
- **The round floor with the whale tail stays empty,** for events and the New Year "2027".

How it is built (1900 x 1330 art pixels):

- **One line from north to south:** the closed gate to the apartment street, the fountain, the bridge to the harbour with a barrier. Both ends have a "coming soon" sign. The lounge and the arcade stand in the north, the Pool Hall in the east, the open floor in the west.
- **In front and behind:** everything is drawn from the back to the front by the row where it stands. The fountain and the flower beds are round, so they are cut into columns of 8 pixels, each with its own row. The bridge is a part of the ground, never in front of a whale.
- **Birds** (`birds()` in `game.js`): eleven pigeons and a seagull fly off when a whale comes closer than 62 pixels, and come back when nobody is near. The gull on the roof of the lounge stays.
- **Wind:** trees and bushes bend by at most 2 pixels, the trunk stands still. With "less motion" on they stand still.
- **Snow:** somebody shovelled the ways to all three doors, round the fountain and the open floor. Snow and its edges are worked out when a piece of the ground is first seen, from `swept` in `map.js`.
- **Not in this step:** the small map, the big map and the bells. They only make sense with a second area, so they move to Map 2. The wishing well and the hint for the daily chest come with the chest (Map 4).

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
- **For the Discord bot later:** `tools/world-moment.js` gives a whale at any moment as pixels, without a browser. One GIF is the 72 moments of 50 ms (144 for whales with ears, a wing, a blink or a tear), and moments that look the same become one longer frame.
- **Same pixel size, own colours, no blur.** Only smoke, glow and the hologram are see-through.
- **No fast flashing:** nothing gets bright and dark more than three times a second.
- **What a beam or a hat hides** is not on the official picture. Other whales show it: `whale-behind.js` says where the same whale has that colour. Between two shots a laser whale has the most common eyes of the collection (Unamused).
- **Small pictures on top of the walk.** Whole whales for every moment would be 720 pictures each. Now it is 10 whole ones and a few small ones.

Checked by program on all 1,160 whales: everything stays inside the frame, left is the mirror image, no fast flashing, few enough colours for a GIF, and the official picture comes by on every step. The 115,649 spots that a beam or a hat uncovers were compared with the rest of the collection. After that all 10,000 walks were checked again.

- **Found and fixed:** a thin dotted line in the colour of the old background beside the green beams, on all 34 whales with green lasers. The approved walk had it too.
- **Speed:** 40 whales with effects on a phone-sized screen, with the computer slowed down 4 times: 2.3 ms for one picture, so far more than 60 a second. Slowed down 6 times: 94 a second. Without a graphics chip: about 31. A real phone comes before the release.
- **Preparing a whale** takes 16 ms, and 47 ms when slowed down 4 times. Only once per whale.

Left as they are, because nobody would notice them at normal size:

| What | Whales |
|---|---|
| Less motion only: where the green beam fades out, the hat or flame behind it shows a little more than in the approved still version | #5121, #7727, #8766 |
| Less motion only: 2 to 5 spots on the edge of the head are a little less green | #5121, #6773, #7727, #8766 |
| Behind the beam, one row at the foot of the flame has the flame's colour | #5121 |
| A few spots in the fish bowl are one shade off (1 of 255) | #6759 |

### Traits that shine (step 2, batch A)

Built on 2026-12-25. The local page `originals/whale-test/shines-check.html` shows each of the twelve on two real whales, the most animated whales, and 40 mixed ones.

- **One shared shine.** Every 3.6 seconds a slanted band of light runs over the trait in about 0.65 seconds, then a small star glints on one spot. With the star it takes 0.85 seconds. Ego Death is only seven spots big: its four colours turn round once instead.
- **Only the trait's own colours.** Each trait has a list of what its colours turn into, and those are colours it already has. Outlines stay as they are. Nothing is see-through or blurred.
- **It follows every step.** Before the whale learns to walk, each shiny spot gets a colour one shade off, so it can be found again on every finished frame. Then it gets its real colour back. The frames are exactly the same as without a shine.
- **Taking turns.** A whale shows one shine at a time, and never during a laser shot. So there are never more than two strong effects at once. #4901 has three shines.
- **At night** the band is as dark as the whale and only the star shows. Neither lights the ground. **Less motion:** no band, only a small star that stays 0.85 seconds.
- **Checked by program on all 946 shiny whales:** own spots, own colours, every step, left is the mirror image, few enough colours for a GIF.
- **Speed:** 40 whales that nearly all shine, on a phone-sized screen with the computer slowed down 4 times: 133 to 138 pictures a second, 96 to 123 at night with snow. Preparing a gold whale takes 28 ms, others 12 to 22 ms.

### Fourteen more traits that move (step 2, batches B and C)

Built on 2026-12-25. The rules are in step 2 above. The local page `originals/whale-test/moves-check.html` shows each of them on two real whales, the 13 whales with the most moving traits, and 40 mixed ones.

| Trait | Whales | What moves |
|---|---|---|
| Spinner | 151 | The propeller turns twice, then it rests |
| Fish Bowl | 31 | The goldfish swims a round inside the glass, and small bubbles rise |
| Lightning skin | 169 | A soft light runs slowly from the head to the feet |
| Trippy skin | 108 | The colours flow slowly, like water |
| Mega Bot skin | 92 | The lights on the head, the neck and the chest take turns |
| Cyborg eyes | 95 | The red eye slowly gets brighter and dimmer |
| Third Eye | 406 | Blinks once in 7.2 seconds, and its lashes light up |
| Sad eyes | 383 | A slow tear once in 7.2 seconds |
| Bunny Ears | 229 | Once in 7.2 seconds one ear twitches, then the other one |
| Winged Helmet | 277 | Once in 7.2 seconds the wing flaps twice |
| Jesters Hat | 342 | The bells swing now and then |
| King of the Sea | 35 | Now and then waves run down the long cape |
| Astronaut | 141 | The small lights on the chest go off and on, and the green bar fills up |
| Fish in the mouth | 86 | Now and then it wriggles its tail |

Together 2,302 whales. With the eight and the shines, 3,907 whales have something that moves: two of them four traits (#5121 and #6213), eleven three.

- **Two ways to move.** What sticks out of the head (propeller, ears, wing, bells, fish) is taken off the picture and comes back as a small picture that can move. Light and colours on the body change in place, and are found again on every step like the shines.
- **Only the trait's own colours,** and the official picture comes by in every loop, on every step.
- **Half as often:** ears, wings, blinks and tears first came every 3.6 seconds. The owner found them good but too often, so they now rest for a whole loop in between. A whale with one of them repeats after 7.2 seconds, all others after 3.6 (`moment.loop()` in `tools/world-moment.js` says it, for GIFs). A whale's number also decides in which half it starts, so not everybody twitches at the same time.
- **Taking turns.** Strong are: fire, a laser shot, a hologram glitch, a shine, the spinning propeller, Lightning and Trippy. The two skins come last. They use the longest time in which at most one other strong effect runs, so there are never more than two at once.
- **Lightning and Trippy** move as one slow wave. No spot goes back and forth quickly, and only a small part of the whale changes at a time.
- **At night** only the cyborg eye gives light. The lights of Mega Bot, Astronaut, Lightning and Third Eye can be seen but light nothing. The rest is as dark as the whale, and the pale edge goes around the moving parts too.
- **Less motion:** nothing moves any more, at most a light changes slowly.
- **Checked by program on all 2,302 whales:** own colours, own place, own time, never more than two strong effects, left is the mirror image, few enough colours for a GIF. The goldfish never leaves the glass and never covers the eye. And all the other whales look exactly as in the approved version, pixel by pixel.
- **Speed:** 40 whales that all have one of them, on a phone-sized screen with the computer slowed down 4 times: 141 to 144 pictures a second, 121 at night with snow. Slowed down 6 times: 70 to 135, and 45. Without a graphics chip: 56 by day, 25 to 33 in the evening and at night, the same as without these traits. Preparing a whale takes 6 to 15 ms, a gold one 23, a Trippy one 26.

When the nose of Groucho glasses hides the third eye completely (#78 and #4984), nothing of it moves.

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

**Approved on 2026-12-25: much bigger than the first plan, with more to discover. Nothing of it is built yet, except the corner of the look test.**

7168 x 4608 art pixels, 5.25 times the old plan (3072 x 2048). That is seven to eight laptop screens wide and ten high, and about 70 seconds of walking from left to right. Whales are shown at their real pixel size, about 85 pixels tall. Everything else is drawn to match, in the same 3/4 top-down view as the new Cigar Lounge (step 1 above).

```
 ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ HILLS ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
 ^^^^^^^^^^^^^ waterfall . . . ( 6 HIDDEN CAVE ) . . . . . . . . ^^^^^^^ .
               |                                        6 LIGHTHOUSE     .
 5 WOODS       |     . . . back gardens                   CLIFF          .
   tree house  |   .                                      telescope      .
   mushrooms . | .     3 APARTMENT STREET ---------\      sheep          .
   campfire    |                 |                  \---------------- cove
     |         |                 |                 /                     .
 5 PARK        |          1 TOWN SQUARE ----------/                     .
   duck pond --|----------- Cigar Lounge, Whale Arcade,                 .
   hedge maze  |            Pool Hall, fountain ------\                 .
   old mill  . |                 |                     \               .
 ~~~~~~~~~\   .|. .        2 HARBOUR --------------- 4 BEACH . . . . .
 ~~~~~~~~~~\___|_____ .      Dive Shop, piers          palms, crabs
 ~~~~~~~~~~~~~~~~~~~~~~~~~~~~|~~~~~~~~~|~~~~~~~~~~~~~~~~~| bridge |~~~~~~~
 ~~ 7 SLEEPING WHALE - - - - -~~~~~~~~~ - WRECK ~~~~~~~~ PALM ISLAND ~~~~~
 ~~     ISLAND ~~~~~~~~~~~~~~~~~~~~~~~~  ISLAND ~~~~~~~~~~~~~~~~~~~~~~~~~~

 1 to 7: the order of building     . . .  secret way     - - -  by boat
```

The same sketch in colour, with all 139 places on it: `originals/world-look/next.html` on the owner's computer, made from `map-sketch.js` in that folder.

| Order | Area | How it feels | To do and to find |
|---|---|---|---|
| 1 | **Town square** | Busy and cosy, red bricks and cobblestones | Doors: Cigar Lounge (Poker), Whale Arcade (the Minigames page), Pool Hall (Whale Pool). Whale fountain, teacup statue, a big clock with the real time, flower stall, an open floor for events, wishing well, notice board with a hint for today's chest |
| 2 | **Harbour**, with Wreck Island | Salt, ropes and gulls | Door: Dive Shop (Whallion). Two long piers, fishing boats that rock, a crane, a fish market, a fishing rod. A rowing boat to the island with the old wreck. A way behind the crates to the old mill |
| 3 | **Apartment street** | Quiet, with lit windows at night | Six houses with front gardens and mailboxes, a cat on a wall, a playground, back gardens with washing lines. A gap in the hedge leads to the woods |
| 4 | **Beach**, with Palm Island | Bright and sunny | Palms, towels, sandcastles, a beach ball you can kick, ice cream, crabs that run away, a campfire. A wooden bridge to the island. A way between the rocks to the cove |
| 5 | **Park and woods** | Green and calm, then darker and more secret | Duck pond, hedge maze, bandstand, kite, picnic, old mill. Tree house, mushroom ring, hollow logs, campfire, waterfall |
| 6 | **Lighthouse cliff and hidden cave** | Wind and a wide view, then dark with glowing crystals | Lighthouse with a turning lamp, telescope, sheep, windmill, stairs down to the cove. The cave has a lake, a mine cart and a treasure chest. One way in is behind the waterfall, the other one is in the cove |
| 7 | **Sleeping Whale Island** and the last surprises | Magic | The island is a sleeping giant whale: it breathes, and sometimes it spouts or opens an eye |

### Never empty

- **The rule:** on every path the next thing to look at is at most 4 seconds of walking away, and something to do at most 8 seconds. The sketch keeps to it: 139 places, 50 of them to do or to find. Measured in a straight line along every path, also the secret ones: at most 4.0 and 7.1 seconds.
- **Checked by program.** `tools/test-world-town.js` will walk every area and fail when a spot is too empty. An area is finished only when it passes.
- **To do:** one simple system for all of it. A small sign shows what you can do, and Enter or a tap does it: read a sign, ring a bell, throw a coin, look through the telescope, sit down, light a fire, kick the ball.

### Finding things

- **The daily chest:** one chest for everybody, on a different spot every day. About 60 hiding places, at least 6 per area. The date picks the spot (UTC), so no server and no database are needed, and a spot only comes back after all others had their turn. The notice board on the square gives a hint. Inside is a shell for your collection (30 kinds).
- **No real prizes in it yet:** your shells are saved in your own browser, so they are easy to fake. Prizes need the server of phase 2.
- **Five secret ways:** behind the waterfall, a gap in the hedge, the smugglers' tunnel, behind the crates, between the rocks. They are short cuts too.
- **Three islands:** one over a bridge, two by boat.
- **Signs** at every crossing, some of them funny.
- **Little surprises:** ducks that follow you, a gull that steals a fish, fireflies in the woods at night, a rainbow at the waterfall, a message in a bottle, a snowman in December, a ghost ship far away on some nights.

### Small map and fast travel

- **Small map in the corner:** where you are, and the areas around you. Tap it (or press M) for the big map. Areas you have not visited yet are under clouds.
- **Bells:** every area has a ship's bell. Ring it once, and the area is on your big map for good. Tap a visited area to travel there.
- **On a phone** the small map sits in the upper left corner, away from the joystick.
- **A suggestion, not decided:** run by holding Shift, or by pushing the joystick all the way.

### Only what is near

- Each area has its own map file and its own sheet of pictures. What all areas share (stones, lamps, trees, water) loads first.
- The town loads the area you are in, and the next one as soon as you are about one and a half screens away from it. Areas far behind you are dropped again.
- **Targets:** under 1 MB for the first load, under 250 KB for each further area, at most three areas in memory, 60 pictures a second on a mid-range phone.
- Paths into a new area start with something narrow, like a gate, a bridge or trees. If a slow phone is still loading, you see mist there instead of a hole.

### Buildings and other things that stay as planned

- **Game buildings:** walk into a door and a small card asks, for example, "Cigar Lounge: play poker?" with **Go in** and **Stay**. Go in opens the normal game page. When you come back, you stand outside that same door. The game pages are not changed.
- **Apartments:** good-looking from outside, with lit windows at night. The doors say "Opening later" (Phase 3).
- **Little life:** waves, smoke, gulls, a turning lighthouse lamp, footprints in sand and snow.
- **Props:** only decorations the owner drew, and only from the owner's own files. Nothing that came from Pixels or Reforge. The owner confirmed numbers 1 to 8 of the list below.
- **The rest** (ground, houses, trees, water) is original pixel art made for this map.

### The look test: one corner of the square

Built in session 2, on 2026-12-25, and approved the same day: the style, the looks and the night edge on dark whales stay. Step 1 drew the same corner again in the new view, and a little bigger: 1216 x 1046 art pixels, with the Cigar Lounge, a neighbour's house, a lane and a yard behind the lounge, a gate to the rest of the town, a garden, the square with a statue, and the quay with a fishing boat.

- **Four looks:** day, sunset and night with three buttons, and a snow button that goes with each of them. Later the clock decides, as described below.
- **Same pixels as the whales.** Everything is drawn at the whales' size, with the same dark outline, and made bigger by a whole number only. So no pixel is ever blurred or bigger than another. On every screen at least 360 x 330 art pixels of the town fit.
- **The door** is 64 wide and 104 high. The tallest hat (Bunny Ears, for example #3) ends 102 above the ground.
- **In front and behind:** whoever stands lower on the screen is in front. Something big in front of your whale turns half see-through. Whales stop at walls, slide along them, and walk round a post by themselves.
- **At the door** a sign says "Enter Cigar Lounge". Nothing opens yet.
- **Night:** the picture gets darker and bluer, except where lamps, windows, fire, halos and lasers light it up. Every whale has a thin pale edge, a little moonlight around it and keeps a quarter of its own colours, so all-black whales are easy to see too.
- **Snow:** flakes in three sizes, snow on roofs, benches and trees, a swept path to the door, and footprints that are gone after 9 seconds.
- **Which whale:** type a number, or take one of nine quick picks. So the whale picker is already there in a simple form.
- **All art is our own,** drawn by code in `tools/world-*.js`, plus three of the owner's decorations (table below).

**Speed**, on a phone-sized screen, walking, with the computer slowed down 4 times: more than 130 pictures a second in every look, also with 40 whales. Without a graphics chip: about 60, and about 50 at night in snow. A real phone has not been tested yet. The first load of the town is about 170 KB, not counting your whale and the fonts.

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
| **A. Our own small canvas engine (chosen)** | Tiny download, same style as the other games on the site, full control of pixel sharpness | We write the camera, the walls and the loading of areas ourselves |
| B. Phaser, a ready-made game engine | Camera, map loading and collisions included | A large download, and a new library to maintain |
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
| `whale-shines.js` | The light that runs over gold, ice and jewels |
| `whale-moves.js` | Fourteen more traits that move, from propeller to goldfish |
| `whale-marks.js` | Finds the spots of a trait again on every finished frame |
| `whale-whole.js` | Puts everything that moves on a whale together, and lets strong effects take turns |
| `whale-behind.js` | What a beam or a moving hat hides, made by `tools/world-behind.js`. Positions only, no pictures |
| `map.js` | The map: ground, buildings, walls, doors, lamps |
| `draw.js` | Drawing: camera, draw order, light, snow |
| `input.js` | Keyboard and joystick |
| `game.js` | Walking, walls, footprints, birds. Later: saving your place |
| `art/town.png`, `art/square.png`, `art/town.js` | Two sheets with all our own art (what every area can use, and what only stands on the square), and where each picture is on them. Made by `tools/world-art.js`, never by hand |

The art is drawn by `tools/world-paint.js` (the paint box), `tools/world-houses.js` (parts of houses: windows, walls, the letters of a sign), `tools/world-lounge.js` (the lounge and its steps), `tools/world-neighbour.js`, `tools/world-boat.js`, `tools/world-street.js` (what stands in the street), `tools/world-things.js` (trees, plants, gulls, what lies on the quay) and `tools/world-ground.js`. For the square: `tools/world-fountain.js`, `tools/world-arcade.js`, `tools/world-poolhall.js`, `tools/world-square.js` (floors, benches, signs, the stall, the bridge, pigeons) and `tools/world-signs.js` (letters and bulbs). After a change, `node tools/world-art.js` makes the sheets again.

The tests are `tools/test-world-whales.js`, `tools/test-world-effects.js`, `tools/test-world-shines.js`, `tools/test-world-moves.js` and `tools/test-world-art.js` for the whales, `tools/test-world-paint.js` and `tools/test-world-town.js` for the art, the map, the walking and the camera, and `tools/test-world-page.js` for the page itself, in an invisible browser with keys and a finger on the joystick. `tools/test-world-phone.js` checks that the phone server gives out nothing but the game. The official pictures they need are fetched by `tools/world-pictures.js` and stay in `originals/whale-test/`, which git ignores. The local pages are in that folder too and never leave this computer: `effects-check.html` (the first eight traits that move), `shines-check.html`, `moves-check.html` (the fourteen), `final-check.html` (the finished walk) and `walk-test.html` (steer any whale). So are the checks of all 10,000 walks and of all whales with moving or shining traits, in `check-all/`; `same.js` there compares every whale with an older version of the code. The pictures of the look test, and the tools that take them and measure the speed, are in `originals/world-look/`. `make-look.js` makes them again from the game. There too: `next.html` with the first picture of the new lounge and the big map, and `map-sketch.js`, which draws the big map and, with `node map-sketch.js`, checks it for empty spots.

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

## Phase 1: the sessions

| Session | What gets done | You check |
|---|---|---|
| 1 (done) | The whales: idle, right and left, redrawn after the reference GIF, and all 10,000 checked | Approved |
| Extra (done) | Eight traits move: smoke, fire, halo, hologram and lasers | Approved |
| 2 (done) | Look test: one corner of the square with the Cigar Lounge, by day, at sunset, at night and in snow | Approved |
| Step 1 (done) | The lounge in 3/4 top-down view: one picture, then the four looks and the corner to walk around in | Approved |
| Step 2, batch A (done) | 12 traits that shine | Approved |
| Step 2, batches B and C (done) | 14 more traits that move, and 2 more GIFs for Discord | Approved |
| **Map 1 (built, waits for the OK)** | First one picture of the whole **town square** (approved). Then the square itself | Walk around it |
| Map 2 | **Harbour** with Wreck Island, and the base for a big world: loading what is near, small map, big map, bells | Walk around it |
| Map 3 | **Apartment street**. The buildings open the four games. Site menu, dark mode, the real clock, snow | Try it all |
| Map 4 | The daily chest in these three areas, sounds, phone speed, full tests, release rehearsal | **Test on your phone, then "publish it": the first release** |
| Map 5 | **Beach** with Palm Island | Walk around it |
| Map 6 | **Park and woods** | Walk around it |
| Map 7 | **Lighthouse cliff and hidden cave** | Walk around it |
| Map 8 | **Sleeping Whale Island**, the last surprises, full tests | Test it all |

**The map takes 8 sessions, maybe 10.** The small map of the first plan would have taken 3, maybe 4. The two extra ones are for your changes to the look, and for an area that needs more time than planned.

**Decided by the owner on 2026-12-25: go live after Map 4,** with town square, harbour and apartment street. All four games are in them. After that, one new area opens at a time, so there is something new to explore every time. Ways to areas that are not ready end at a closed gate with a sign.

Your phone can open the test version over your home Wi-Fi, so nothing has to be published to test it.

## Later phases (plan only)

### Phase 2: together

See who is online, chat bubbles, emotes.

- **Server:** a small always-on program (Node with WebSockets). The free Supabase plan is not suited to many whales moving at once. It can still keep names, blocks and reports.
- **The owner's own small server can do it.** Checked 2026-12-24, reading only: almost idle, with enough free memory. Other programs run there too, so the world gets a memory limit and cannot push them out.
- **What that server still needs:** a web address with a security certificate (browsers require this from an https site), one open port, automatic restart, and an alert if it stops.
- **Size:** start with 40 whales per copy of the town. When one is full, a second opens. A full town for one hour sends roughly 0.5 GB, so check the server's data allowance before big events.
- **A big world with few people feels empty.** So everybody starts on the town square, and the small map shows where the others are.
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

## Decisions (owner)

From 2026-12-24, and from number 12 on 2026-12-25.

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
12. **Session 2 is approved:** the style, the looks and the night edge on dark whales all stay. Pushed as a backup, not merged, not published.
13. **The world gets much bigger** (point 7 of "What was asked"). First the plan with a sketch, the order of the areas and the number of sessions. Nothing of it is built yet.
14. **Step 1, then step 2,** each with its own OK. The picture from Pixels is only for the camera angle and the depth.
15. **The picture of the lounge** in the new view is approved. Next the looks for sunset, night and snow, then into the game, then stop and show.
16. **The map plan is approved:** town square, harbour, then apartment street. Live after those three, then one new area at a time.
17. **Step 2:** batch A (shines) after the lounge is in the game.
18. **The new lounge in the game** is approved, with the extra lamps and the new boat. Pushed as a backup, not merged, not published.
19. **New order:** after batch A the rest of the town square, to have a bigger place to walk around in. Batches B and C come later. (Changed by 20.)
20. **Shines approved. Order changed:** finish the moving traits first, batches B and C together, then the town square.
21. **Headphones and Sleepy eyes stay exactly as they are,** with no animation. So batches B and C are 14 traits.
22. **All 14 traits are approved.** Ears, wings, blinks and tears half as often. Pushed as a backup, not merged, not published.
23. **The town square,** in the same view and style as the Cigar Lounge: see "Map 1: the town square". First one picture of the whole square, then wait for the OK.
24. **Phone:** the owner tries it first. Only if the game doesn't load there, a firewall rule for the home network may be added.
25. **The picture of the square is approved,** with four changes: the big clock with the player's real time, calmer cobblestones, the arcade door opens the Minigames page later, and the floor with the whale tail stays empty. Commits on `whale-world` are allowed while working. No push or publishing until the owner has seen it.

## Log

- **2026-12-24, session 1:** the walk in JavaScript (`whale-walk.js`, `whale-parts.js`), the loader with the guest whale (`whale-art.js`), 163 tests, the test page with the 12 whales and a field where you steer any whale, the count for all 10,000, and the numbered decorations. Nothing pushed, nothing published, the database and the bot not touched.
- **2026-12-24, the walk redrawn:** the owner did not approve the first walk (the legs looked cut) and sent a reference GIF. Six new drawings of the legs and arms, first for bare legs and trousers (approved), then for the four hard whales: dress, cape, trident, writing (approved). After that the last details: the second money bag's hand, golden and icy arms, trouser bands, the pipe. The old tests now describe the new walk: 306 for the walk, 23 for the loader. Checked all 10,000 whales, fixed the four groups listed above. The pictures for that check were only in a temporary folder of this computer. Nothing pushed, nothing published, the database and the bot not touched.
- **2026-12-24, the backup:** checked that no official pictures, GIFs or private files are included, then pushed the branch. One line in `vercel.json` stops the preview site. Not merged, not published.
- **2026-12-24, traits that move:** the eight traits from the owner's list, 189 tests for them, and a check of all 1,160 whales. The dotted line beside the green beams is gone. Approved, then pushed as a backup. Not merged, not published, the database and the bot not touched.
- **2026-12-24, GIFs for Discord:** nine GIFs, one for each moving trait and one with all eight whales, in the owner's folder `whale-gifs` on the Desktop. They are not in the repo. `originals/whale-test/make-gifs.js` makes them.
- **2026-12-25, session 2, the look test:** the corner with the Cigar Lounge in every look, walking with keys and joystick, walls, doors, night light, snow and footprints. 140 tests for it (22 paint box, 46 town, 41 whales, 31 page), and all older tests and the checks of all 10,000 whales ran again. The evening and night light was made cheaper for devices without a graphics chip: it was 40 to 47 pictures a second. Approved the same day, then pushed as a backup. Not merged, not published, the database and the bot not touched.
- **2026-12-25, the bigger map and step 1:** the new plan for the map with a sketch and a check for empty spots, the two steps written down, and the first picture of the lounge in the new view. Both approved the same day, then committed and pushed as a backup. Not merged, not published, the database and the bot not touched.
- **2026-12-25, step 1, the second half:** the lounge and the whole corner in the new view, by day, at sunset, at night and in snow, in the game. The map is a little bigger, with a lane and a yard behind the lounge. 26 new tests; all older ones ran again. Approved the same day, then committed and pushed as a backup. Not merged, not published, the database and the bot not touched.
- **2026-12-25, step 2, batch A:** the 12 shines, 50 new tests (38 for the shines, 6 for drawing them, 6 for the phone server); all older ones ran again. A small server to play on a phone over the same Wi-Fi. Not tried on a real phone yet. Approved the same day, then committed and pushed as a backup. Not merged, not published, the database and the bot not touched.
- **2026-12-25, step 2, batches B and C:** 14 more traits that move, with 97 tests of their own; all older ones ran again, and the checks of all 2,302 whales with one of them and of all 946 shiny whales. Headphones and Sleepy eyes stay still, as the owner asked. Two more GIFs in the folder `whale-gifs` on the Desktop: `12-shines.gif` and `14-more-traits.gif`. Approved the same day. Then ears, wings, blinks and tears were made half as often, with 7 more tests, and the second GIF made again (7.2 seconds). All 2,302 whales compared with the approved version: apart from that rest nothing changed. Committed and pushed as a backup. Not merged, not published, the database and the bot not touched.
- **2026-12-25, Map 1, the town square:** the picture, approved with four changes, and then the whole square in the game: fountain, Whale Arcade, Pool Hall, clock, open floor, bridge, gate, birds, wind, ripples, snow on everything. 20 new tests, 857 in all, every one passes. Among them: 40 whales walk against everything in all directions and still find the way back to the start, no free spot is closed in, and on every spot a whale is in front of what is behind it and behind what is in front of it. On a phone screen with the computer slowed down 4 times: 128 to 144 pictures a second, without a graphics chip 40 to 60. The first visit loads about 535 KB in all. Committed, not pushed, not published, the database and the bot not touched.
