# Whale World: the plan

A cosy 2D pixel harbour town at `/world/`, where SSoW holders walk around as their own Pixel Whale.

**Status (2026-12-27): the square goes live first, alone, and only for holders of an original whale (OG). Everything for that is built: the town square (approved), [Part 1](#part-1-the-square-gets-ready-for-its-launch) (real doors, the sky by the player's own time, New Year, zoom) and [Part 2](#part-2-the-gate-only-for-og-whale-holders) (the gate, [usernames](#usernames), the admin page, and [a real check whose whale it is](#whose-whale-is-it-a-code-in-the-opensea-bio), with a switch for the owner). People come in by logging in with Discord, with the verified holder role of the SSoW server; the sign-in with a wallet is gone. Since 26 December it is live as a quiet release: not in the menu, not announced. The official launch is on 30 December. Whales that [see each other](#part-3-seeing-each-other) are being built, and are not live. The harbour is paused.**

- **Branch:** `whale-world`, started from the live version of `main` (e4ec76a), in its own folder `Vibe-Athon-world`.
- **Quietly live** since 2026-12-26, about 23:00 Philippine time (merge 3f3ca54). The branch is on GitHub as a backup, only when the owner asks for it: last on 2026-12-26, with Part 1 and the gate. Vercel makes a preview site of every pushed branch, so `vercel.json` switches that off for this one. It goes live only after "publish it".
- **Off limits:** the live database, the game pages, and the owner's other folders. A Whale 2048 contest runs until about 1 January 2027. The gate may bring new tables of its own, but only after the OK, and only when it is released.
- **Next step:** a few testers with the verified holder role, then the official launch on 30 December, on the owner's word: the link in the menu, the card on the Minigames page, the announcement. Until then no new features, only fixes for mistakes that are reported. The one exception: [seeing each other](#part-3-seeing-each-other), which is switched OFF at the launch.
- **To walk around:** `world/index.html`. "Test" at the top right turns the clock of the game, also to New Year. With the gate: `tools/play-whale-world.cmd`, and with the real Discord: `tools/play-with-real-discord.cmd`. Pictures: `originals/world-look/index.html`, and of the entrance: `originals/world-look/gate.html`. The sketch of the big map: `originals/world-look/next.html`. The shines: `originals/whale-test/shines-check.html`. The 14 traits: `originals/whale-test/moves-check.html`. All on the owner's computer.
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
9. **The square goes live first, only for OG whale holders (2026-12-25).** The harbour waits. Part 1: the doors open the real games, the sky follows the player's own time, New Year on the square, and zoom. Part 2: a gate that only lets OG holders in, first as a plan. Nothing is published before the owner says "publish it".
10. **Discord login instead of a wallet (2026-12-26).** The sign-in with a wallet is removed completely, and logging in with Discord is the only way in, for people with the verified holder role. The rules are at the top of Part 2.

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

**State: done and approved (2026-12-25), pushed as a backup, not published.**

What the owner wants (2026-12-25):

- **The same view and style** as the Cigar Lounge.
- **Buildings:** Pool Hall and Whale Arcade, each with its own colours and character, so they are easy to tell apart. Whallion's Dive Shop waits for the harbour.
- **A centrepiece everyone remembers,** like a big whale fountain, with benches and lamps around it.
- **Small life:** birds that fly away, moving trees, chimney smoke, ripples on the water.
- **Open space** for events later, and clear paths to the harbour and to the apartment street, with a "coming soon" sign where they end.
- **All four looks work:** day, sunset, night and snow.
- **Doors** show "Enter ..." for now. (They open since Part 1.)

What the owner added with the OK for the picture:

- **A big clock** in the gable of the timber house, with the real time where the player is.
- **Calmer cobblestones,** so whales and paths stand out more.
- **The Whale Arcade door will open the Minigames page later,** not only 2048.
- **The round floor with the whale tail stays empty,** for events and the New Year "2027".

How it is built (1920 x 1480 art pixels, since the zoom of Part 1):

- **One line from north to south:** the closed gate to the apartment street, the fountain, the bridge to the harbour with a barrier. Both ends have a "coming soon" sign. The lounge and the arcade stand in the north, the Pool Hall in the east, the open floor in the west.
- **In front and behind:** everything is drawn from the back to the front by the row where it stands. The fountain and the flower beds are round, so they are cut into columns of 8 pixels, each with its own row. The bridge is a part of the ground, never in front of a whale.
- **Birds** (`birds()` in `game.js`): eleven pigeons and a seagull fly off when a whale comes closer than 62 pixels, and come back when nobody is near. The gull on the roof of the lounge stays.
- **Wind:** trees and bushes bend by at most 2 pixels, the trunk stands still. With "less motion" on they stand still.
- **Snow:** somebody shovelled the ways to all three doors, round the fountain and the open floor. Snow and its edges are worked out when a piece of the ground is first seen, from `swept` in `map.js`.
- **Not in this step:** the small map, the big map and the bells. They only make sense with a second area, so they move to Map 2. The wishing well and the hint for the daily chest come with the chest (Map 4).

## Part 1: the square gets ready for its launch

**State: built and tested on 2026-12-25, pushed as a backup on 2026-12-26.**

### Doors

- **Cigar Lounge** opens Poker, **Pool Hall** opens Whale Pool, **Whale Arcade** opens the Minigames page. In front of a door its sign says "Enter ...": click it, tap it, or press Enter.
- **Coming back** from a game, your whale stands at the same door. The browser remembers it, so the game pages did not have to change. It is the door you went in by, also when you kept walking while the game was loading.

### The sky

The clock where the player is decides. The light never jumps: every change takes 20 minutes or more.

| Time | Light |
|---|---|
| 5:00 to 6:00 | Dawn, violet. Towards six the sun comes up |
| 6:00 | Sunrise, soft pink (new). It stays until 6:15, then it slowly gets day |
| 7:00 to 17:00 | Day |
| 18:00 | Sunset, orange. It comes slowly from 17:00 on, stays until 18:15, then it slowly gets night |
| 19:00 to 5:00 | Night |

Snow as before: in December, and this winter until 31 January 2027. The buttons for the looks are gone from the page, they are only in the test panel.

### New Year

From 31 December 18:00 to 1 January 23:59, where the player is.

- **Lights** on the trees, the houses and the boat, and a big "2027" on the round floor with the whale tail. Whales walk around the numbers, and the tail stays free.
- **Countdown:** the last ten seconds before midnight, one big number a second. Then "Happy New Year".
- **Fireworks:** at midnight a burst over every part of the square in the same moment. Big for five minutes, then less and less until one o'clock.
- **Two small extras,** not asked for: the first burst right above the 2027 is a golden whale tail, and on the evening of 1 January there are two minutes of fireworks every half hour, for everybody who missed midnight.
- **Nothing has to be sent:** the fireworks follow from the time alone. Everybody in the same time zone sees the same ones.
- **No fast flashing.** With "less motion" there are fewer and calmer ones.
- Its pictures (17 KB) are only loaded when it is time. For the next year: the year in `world/party.js`, the numbers in `tools/world-party.js`.

### Zoom

- **Three views:** close, normal and far. On a usual phone a pixel of the whale is 5, 3 or 2 pixels of the screen wide, on a small laptop 4, 2 or 1. It is always a whole number, so nothing gets blurred.
- **Computer:** Z goes to the next view and back to the start. Mouse wheel, and + and - buttons with a small "Z". **Phone:** + and - buttons, or two fingers. That zooms the game, not the web page.
- **It stays on your whale,** glides there in a quarter of a second, and never shows anything outside the map. The map got a little bigger for that: 1920 x 1480.
- The last view is remembered. Names, signs and buttons keep their size. Z does nothing while you type.

### The test panel

"Test" at the top right turns the clock of the game to any time of day and to New Year (the evening, 15 seconds to midnight, just after midnight, the evening of 1 January), lets it snow, and fills the square with whales. It only appears on the owner's own computer and in the home Wi-Fi, and `world/try.js` never goes online.

### How fast it is

Pictures a second with 40 whales in snow, the computer slowed down 4 times (the laptop 2 times). Not tested on a real phone yet.

| | Normal view | Far view |
|---|---|---|
| Phone, with the party lights | 93 | 49 to 50 |
| Phone, in the big fireworks | 70 | 40 to 44 |
| Small phone, a usual night | | 47 |
| Small phone, with the party lights | | 38 to 41 |
| Small phone, in the big fireworks | | 32 to 35 |
| Laptop, with the party lights | | 56 to 58 |
| Laptop, in the big fireworks | | 44 |

### Sound

**State: approved on 26 December and in the game.** Everything is made in code, nothing comes from the internet.

- **To listen:** `tools/listen-to-whale-world.cmd` opens one page with everything, also on a phone at home.
- **New Year:** a soft crowd from the evening on, a tick for each of the last ten seconds, midnight with bell, ships' horns and cheering, and fireworks: every whistle, boom and crackle belongs to a rocket on the screen. Then "Auld Lang Syne" (72 seconds, the old melody is public domain).
- **Music:** one harbour tune for the day and a softer one for the night, on the same chords, so they can blend at any moment. One round takes over four minutes, and the instruments change from round to round.
- **Small sounds:** steps on stone and in snow, fountain, water, birds, doors. Louder when close.
- **Rules:** a slider for music, one for sounds, and one mute button, remembered. It is only there in town: the entrance is quiet and has no sound buttons. It fades in after the first tap, stops when the tab is hidden, and a limiter keeps the fireworks from being suddenly loud.
- **Files:** `sound-make.js` (the sounds), `music.js` (the notes), `sound.js` (when and how loud), `sound-panel.js` (the sound button and the settings, with the list of all keys on a computer). About 24 KB to load.
- **Tests:** `tools/test-world-sound.js`. Loudness and timing are measured; the owner listened to everything.

## Part 2: the gate, only for OG whale holders

**State: built on 2026-12-26, only on the owner's computer. The login has been reviewed once; the check of the whales is new and comes in the second review. On the live server are only the seven secrets, set by the owner; nothing else has been touched.** At first people were going to sign in with their wallet. On 2026-12-26 the owner took that out completely: Discord is the only way in. The version with the wallet stays in the git history (up to 0d3561b).

### The owner's rules

- **Discord login is the only way in.** No wallet, nothing to sign, and the entrance says so: "No wallet connection needed".
- **Only with the verified holder role** in the SSoW server. That role is for holders of an original whale (OG).
- **We ask Discord for two things only:** the basic profile, and the roles in the SSoW server. Never the e-mail, messages or friends.
- **One Discord account is one player.** The role is checked again regularly: who loses it loses the access.
- **Without the role** people see how to get verified in our server.
- **Only checked whales, if possible already at the launch.** The player proves a wallet with a code in the bio at OpenSea, and picks one of the OG whales in it, staked ones too, with pictures. It is done once per wallet, and the code can go away after that. More than one wallet is fine. One wallet belongs to one Discord account only.
- **A switch for the owner:** ON = only checked whales. OFF = the number is typed in and marked as not verified; then two players may use the same one.
- **The number of checks is limited,** so that the owner's key at OpenSea isn't used up.
- **No player sees** the whale number, the Discord name, the Discord ID or a wallet address of another one.
- **Secrets only in Supabase.**
- A nice entrance with a preview for everybody else, and a link to the OG collection.
- New database tables only, and no change to the other games, because a Whale 2048 contest is running.
- When it is built: a reviewer agent attacks it, then a second, fresh one.

### What a holder sees

**1. The entrance.** The real square, alive, at your own time of day, and the camera glides slowly past the fountain and the houses. Below it a card:

```
 Whale World

 +-------------------------------------------------------+
 |  The town square is open to all verified OG whale     |
 |  holders of the SSoW Discord.                         |
 |                                                       |
 |               [ Log in with Discord ]                 |
 |                                                       |
 |  No wallet connection needed.                         |
 |  We only ask for your Discord name and your roles in  |
 |  the SSoW server. Never your email, messages or       |
 |  friends.                                             |
 |                                                       |
 |  How do I get verified?                               |
 |  No whale yet? See the OG collection                  |
 +-------------------------------------------------------+
```

**2. Discord's own page.** There you log in and say yes. We never see a password. Discord words the second permission wider than we use it, because it has none for a single server. Our code only ever asks about the SSoW server, and who presses Cancel reads exactly that.

**3. Your whale.** With the switch ON: you paste the address of your wallet, put a code into your bio at OpenSea, press "Check", and [choose one of your whales](#choose-your-whale). More about the code [below](#whose-whale-is-it-a-code-in-the-opensea-bio). With the switch OFF: you type the number of your OG and see the same card and the same walking whale, and the text says that nobody checks the number.

**4. Your name.** Without a name nobody goes in, see below.

**5. In.** The card goes away, and the camera glides to your whale.

**Coming back:** for 7 days the same device does not have to log in again, also not after a game behind one of the doors. The server still checks the role. "Sign out" forgets the device at once, and "Sign out on all my devices" is for a lost phone.

### Choose your whale

After the check, and later in your profile under "Choose my whale":

- **Cards with the official OG picture,** head and shoulders, with "OG Whale #1212" on a soft dark fade. Four in a row on a computer, two on a phone. The idea is from the avatar picker of Pixels, the design is our own.
- **A tap** gives a card a gold border, and next to the cards the Pixel Whale of the same number walks: "You'll walk as this one". Only the big button "Walk with this whale" tells the server anything.
- **"Current"** marks the whale you walk with now, **"Staked"** the staked ones. The indexer says which are staked in the same answer as the list of whales, so this costs no extra question. At the top: how many whales you have, and the search by number.
- **The pictures** are not in this repo. The originals are 2400 x 2400 and 1.5 to 2 MB each, so the page asks OpenSea's picture server for small ones (400 x 400, 5 to 22 KB). They only load when their card comes on the screen. The browser keeps them, and remembers where they are, so next time nobody is asked again; signing out forgets that. A whale shadow shows while one loads. If one doesn't come, the card shows the pixel whale.
- **Nobody else sees any of it.** The pictures load in your own browser only, and which of your whales are staked is only told to you.

### Without the role

The same living square is the preview, on New Year's Eve with the fireworks, and nobody has to log in to look at it. Who logs in without the role gets a card with the three steps: join the SSoW Discord, verify the OG whale there, come back with the same account. It names the account, because many people have two. We keep nothing about somebody without the role.

### Usernames

The owner's rules (2026-12-25; "wallet" became "Discord account" on 2026-12-26):

- After logging in the first time, the player picks a username, **before** going in: nobody walks around without a name.
- **Above a whale is only the name,** like "Tita Tide". No other player sees a whale number anywhere. The button at the top left shows your own name too and opens your profile: change your name, choose your whale. Only there you see your own numbers, whether they are verified, and your wallets.
- When names would lie on each other they make room, and your own is always right above your whale.
- One change every 7 days, for free. The page says when the next one is possible: "You can change this in 3 days". For the first hour after the very first name, typos can be fixed.
- The name belongs to the Discord account: the same on the phone, on the computer and with every whale. Who loses the role keeps the name for when they are back.
- 2 to 16 characters. Every name only once, and capital letters don't make it different ("deez" = "Deez").
- The same English and Filipino word filter as Whallion.
- Names that pretend to be staff or the team are blocked (admin, mod, official, SSoW, Champ, Doc), also lookalikes such as "Ch4mp". It is only a short list, and the owner can edit it. Everyone else can pick any free name.
- When a name can't be used, the page says why in a friendly way and suggests 3 free ones that are close.
- After a change nobody else can take the old name for 30 days.
- The 7 days are checked on our server, not on the player's device.
- An admin page with its own password: find a player by whale number or by name, also by the name at Discord; hide or reset a bad name; give a reserved name to the right player, with a small gold badge for team members.

### How the server makes sure

| Question | How |
|---|---|
| **Who are you?** | Discord sends you back with a code that works once. Only our server can turn it into an answer: with the secret of our app, and together with a second secret that it gave to your browser when the login began. So a code that somebody steals or sends you is worth nothing |
| **Are you a holder?** | Our server asks Discord which roles you have in the SSoW server. The page can't say anything about it itself |
| **Still?** | At the door, when the last answer is older than two minutes. In town every ten minutes: the page says "still here" every five, so who loses the role is out within a quarter of an hour, on all devices |
| **Is it still you?** | The browser gets a random key for 7 days. In our database is only its fingerprint |
| **Is it your whale?** | Only who can log in at OpenSea with the wallet can write into its bio there. Our server reads the bio and then asks the SSoW indexer which OGs are in the wallet. The page can only choose from that list |
| **Still your whale?** | At the door and in town, when the last look into the wallet is older than an hour. Who sold the whale has to pick another one, within an hour and a few minutes |

- **No answer is not a "no".** When Discord is down, nobody new gets in. For who is inside, its last answer counts for an hour.
- **One player has one place in town.** Who comes in on a second device is in there, and the first one says "You're playing somewhere else", with a button to play here instead. Ten devices at the most.
- **Discord's permission is locked in our database** with the key that only the player's own device has. With what is in the database alone nobody can do anything, not even we.

### Whose whale is it? A code in the OpenSea bio

**State: built, tested and reviewed on 2026-12-26,** with a pretend OpenSea and a pretend indexer, and then with the real ones: three real owners of whales got a code, and the check refused them all, because the code wasn't in their bio. The first to go the whole way with a real wallet is the owner, at home. How long it takes until OpenSea's API shows a changed bio, the owner measured the same day with their own wallet (`tools/try-opensea-bio.cmd`). OpenSea can answer in two ways, and only one of them proves something:

| Way | Shows a new bio after | What it is |
|---|---|---|
| **Fast** (with `include=wallets`), the only one we use | 0, 0 and 0 seconds | Always a fresh answer, and with a list of the wallets that belong to the profile. OpenSea only puts wallets in there that are really linked to it and public |
| **Normal** | 0, 34 and 39 seconds | A copy that OpenSea keeps for 60 to 90 seconds, without that list |

**Only the list counts.** At OpenSea anybody can also *watch* a wallet of somebody else. If its answer for a watched wallet came with the bio of whoever watches it, a stranger could take the wallet. Nobody outside of OpenSea knows whether that happens; with the list it doesn't matter. The normal way has no list, so it can't be a backup, although that was the first idea. When the fast way doesn't answer, the player hears that we keep trying, and the code stays good.

**For the player,** once per wallet:

1. Paste the address of the wallet with the whale. Only a real address ever leaves the page. If somebody pastes something else by mistake, like the secret words of a wallet, the page empties the field at once and says that this is no address.
2. The page shows a code like `WhaleWorld-7K2M-9QXP`. It works for 15 minutes, only for this Discord account and only for this wallet.
3. Put it anywhere into the bio at OpenSea, save, come back, press "Check". If it isn't there yet, the card says "OpenSea can take up to a minute. We keep checking for you." and looks again by itself after 10, 20 and 30 seconds more. Nobody has to press anything. While the player is on another page it waits, and looks at once when they are back. After the minute it says that the code still isn't there, and "Check" can be pressed again.
4. Pick a whale from the pictures. After that the code can go out of the bio.

A wallet that is private at OpenSea can't be checked: then the card says where to change that (Settings, Linked Wallets).

**How many holders can do this right away?** Measured on 2026-12-26 with the wallets of 119 real holders, picked at random: 108 of them. 8 have no profile at OpenSea yet and have to log in there once, and 3 don't show their wallet there. It also works for a second wallet that is linked to the same profile.

**The rules:**

- **One wallet belongs to one Discord account. The newest proof wins:** whoever can write into the bio today is the owner today. Otherwise a wallet could be blocked forever by somebody who had it once.
- **Up to ten wallets per player.** The profile has "My wallets", where one can be looked into again or removed. Nobody else sees an address, also not on the admin page: that only says how many there are.
- **Which whales are in a wallet** says the SSoW indexer, staked ones too. We ask it together with the code, again at the door and in town when the last answer is older than an hour, and when the player wants to see the newest. With several wallets one after the other, the one that has waited longest first. When its news are older than an hour, or it doesn't answer, **Ethereum decides** (`ethereum.ts`, see [the backup](#the-backup-for-the-indexer)). When that doesn't answer either, the last list keeps counting, but only for two days: or somebody could walk around with a whale that is long sold.
- **The checks are limited,** because the other games use the same key at OpenSea: 40 a minute and 5,000 a day for everybody together, 8 a minute, 60 an hour and 120 a day for one player. OpenSea allows the key 120 a minute, so at least two thirds are always left for the other games. One "Check" costs one question when the code is there, and four at the most when it isn't. When OpenSea says "too many", we are quiet for as long as it wants. The indexer allows 60 questions a minute, we stop at 40, and what one player asks for is over after 120 an hour. A new player with up to 20 whales costs it one question. What we look up ourselves, at the door and in town, is free for the player, and happens once a minute at the most.
- **The switch** is on the admin page, under "Town", and is OFF at first. Before it goes ON, our server asks OpenSea and the indexer once. If one of them doesn't answer, it stays OFF, and the page says what is missing. When it goes ON, whoever walks with a typed-in number is back at the entrance within 5 minutes. When it goes OFF, everything is as before, and the checked wallets are kept.

**With the switch OFF** a number is only a claim: it decides how you look, and nothing else. The profile and the admin page say "not verified". Two players may have the same number, otherwise somebody could block the real owner by typing it in first.

`proof.ts` on the server is the one place that knows how a wallet is proven. **One day the SSoW indexer may know which wallets belong to a Discord account.** Sir Champ may add that; we don't wait for it. Then `proof.ts` gets one more question, and nobody needs a code any more. The Echo bot in our server can't be asked for the numbers, it has no way in for other programs. That idea is off the table.

### The backup for the indexer

Built on 2026-12-29 because the indexer stood still for more than a day. It takes the place of the rule of that night, that old lists count for three days.

- **Up to date (news of the last hour):** the indexer alone, as before.
- **Behind or away:** Ethereum lists what is in the wallet. What the indexer said, and what the wallet had before, are only hints. Every single whale has to be confirmed: by whoever holds it, or by the staking contract. Two servers have to say the same, otherwise a third one decides.
- **The indexer is away completely:** then the staking contract is read as a whole, once in ten minutes.
- **Nobody answers:** new players wait, and who is in keeps the last list for two days at most.
- **Not covered:** a whale that was bought *and* staked while the indexer is behind. It comes with the indexer.
- **Servers:** public and free, no key. The first three of `SERVERS` answered ten big questions at once, the others are spares. They see the address of the wallet, nothing else; the privacy note says so.
- **OpenSea was not taken:** it names the staking contract as the owner of staked whales, leaves out hidden ones, and all games share its key.
- **Tried with the real ones on 2026-12-29:** the owner's wallet has 18 whales, the indexer knew 15. Thirty holders at the same moment all got their whales, the slowest after 2.3 seconds.
- **Whales on Optimism:** 115 are in the official bridge, so on Ethereum the bridge has them. Neither the indexer nor the backup counts them, so their owners can't come in with them, and never could. They read "There is no OG whale in this wallet right now. Is it in another one?".

### When something goes wrong

| What happens | What the player sees |
|---|---|
| Not in the server, or no role | The steps to get verified, and the name of the account |
| Cancel on Discord's page | "Nothing happened", and that we only ever ask about the SSoW server |
| The login took too long, or began in another browser | "Please log in once more". That can happen when a link opens inside an app |
| The browser remembers nothing | That the login can't work there, and what to do |
| Discord does not answer | "Please try again in a few minutes." Who is inside notices nothing for an hour |
| The role is gone | "Your holder role is gone", the steps, and that the name stays theirs |
| The code isn't in the bio yet | "OpenSea can take up to a minute. We keep checking for you." After the minute: that it still isn't there, and in the bio of which wallet it has to be |
| No profile at OpenSea, or the wallet is private there | What to do, and a button for another wallet |
| No OG whale in the wallet | "There is no OG whale in this wallet right now", and a button for another wallet |
| OpenSea or the indexer doesn't answer | That we keep trying, for a minute, and that the code stays good. Who has a checked whale already notices nothing for two days |
| The whale was sold | Back at the entrance, with the reason, and with the whales that are left |
| The check of the whales makes trouble | The owner turns its switch OFF, and people type in their number |
| Something serious | An emergency switch on the admin page closes the entrance at once and sends everybody inside out within 5 minutes, with a friendly note. The rest of the site keeps running |

### What the gate can't do

1. **Know whose whale it is while the switch is OFF.** Then anybody with the role can walk as any whale. That is why it says "not verified", and why nothing depends on the number. With the switch ON it knows, with two limits. Who gets talked into putting a stranger's code into their bio lends that stranger their whales, only as a look in this town: nothing can be moved or sold with it. The card warns "Never use a code from somebody else", and the real owner gets the wallet back by checking it again. And a wallet that can't log in at OpenSea, or that is private there, can't be checked.
2. **Be better than the role.** Who gets the role in Discord gets in here, and who sells the whale keeps the access until Discord takes the role away. To keep one person out, take the role away there.
3. **Stop lending.** A holder can log in on a friend's device. But one account is only in one place at a time.
4. **Hide the files.** The files of a website are public, and so is our repo. Somebody who can program could open an empty town on their own computer. They would be alone there. Everything that matters later (seeing each other, chat, events, prizes) will come from the server, only with a valid ticket.
5. **Stop every imitation of a name.** Many look-alikes are caught, not all of them. For the rest there is the admin page, and only the team has the gold badge.

### Approaches considered

| Approach | For | Against |
|---|---|---|
| **A. Discord login with the holder role (chosen by the owner)** | Nobody has to connect a wallet, everybody knows it, and it works in every browser on the phone | Doesn't say which whale somebody has. Depends on the role being right |
| B. One signed message from the wallet | Proves the whale | Holders are careful with their wallets, and on a phone it only works inside a wallet app. Built, checked, and taken out again |
| C. A ready-made gate service | Less to write | Foreign programs on the page, and another company sees our holders |

### How it is built

- **On the page:** `world/gate.js`, the entrance and all its cards. It decides nothing, it only asks our server and shows the answer. The page loads no program from other sites, and a rule inside the page forbids it (CSP). A test makes sure that no code for wallets comes back.
- **On the server:** one new function, `whale-world`. Only this one is put online, the functions of the other games stay as they are. `discord.ts` is the only file that talks to Discord, `opensea.ts` the only one that talks to OpenSea, and `indexer.ts` the only one that talks to the SSoW indexer. `proof.ts` puts the last two together.
- **New tables only,** all of them start with `ww_`. No browser can read or write them, and none of them is linked to a table of another game:

| Table | What is in it | For how long |
|---|---|---|
| `ww_players` | Who has come in with the role: the Discord ID, the names there, the username and the badge, the number of the whale, when they were here last, when the role was checked | Stays. Without a username it goes after 30 days |
| `ww_wallets` | Checked wallets: the address, whose it is, the numbers of the OG whales in it, and when we looked last | Until the player removes it, or somebody else proves that it is theirs |
| `ww_codes` | The code somebody is putting into a bio right now, and for which wallet. One per player | 15 minutes |
| `ww_visits` | Who is logged in: the fingerprint of the key on the device, and Discord's permission, locked with that key | 7 days, or until "Sign out" |
| `ww_seats` | One place per player: which device, the newest ticket, the last sign of life | A day after the last sign of life. After 12 minutes without one nobody counts as in town |
| `ww_counts` | How often something was asked, for the limits. Visitors only as a fingerprint of their internet address, players by their Discord ID | 2 hours. The ones for a whole day: until the day is over |
| `ww_state` | The two switches, and when the table was tidied up last | Stays |
| `ww_old_names` | Old names, so that nobody else takes them | 30 days; names the owner took away stay |
| `ww_reserved` | The owner's list of reserved names | Stays |

  What is over is thrown away when somebody logs in, at most once an hour. On days without any login it stays a little longer.

- **Private things:** no e-mail, no real name, no history of visits. Of a checked wallet only the address and its OG numbers, and only the player sees them. The admin page says whether a whale is checked and how many wallets there are, never an address. Only the owner sees Discord names, there.
- **Whale numbers of others:** at the launch everybody walks alone, so nothing about other players is sent at all. When players see each other later (phase 2), a browser needs the picture of a whale to draw it. The plan: our server sends the finished whale under a random code, without the number. What can't be prevented: every whale looks different and the collection is public, so somebody who really wants to can look a whale up by its looks.
- **The admin page:** `world/admin.html`, linked from nowhere. Find a player by whale number, name in town, Discord name or Discord ID; hide, reset or give a name; the gold badge; the list of reserved names; the emergency switch, and the switch for checked whales. After signing in it works for 2 hours. Who should get a reserved name has to have logged in once before.
- **For testing:** `tools/play-whale-world.cmd` starts everything on the owner's own computer, with a pretend Discord. "Log in with Discord" opens a page with four accounts: two holders, one without the role, and one who isn't in the server. OpenSea and the indexer are pretend ones too, with a few made-up wallets. In the test panel: an hour or some days later, take the role away, Discord doesn't answer, only checked whales, OpenSea doesn't answer. Nothing of it goes online.
- **With the real Discord at home:** `tools/play-with-real-discord.cmd`, only for the owner's tests, only on that computer. The secret of the app is not needed there: Discord also takes a login without it when the second secret of the login is right (PKCE). Tried with the real Discord on 2026-12-26: without that second secret, or with a wrong secret of the app, it refuses. **The live site always logs in the full way,** with the secret on our server only. The short way is only in `tools/`, which never goes online, and a test watches that. OpenSea and the indexer are the real ones there too, when the key (`tools/try-opensea-bio.cmd` asks for it) and the login (`tools/world-login.cmd`) are saved on that computer. Then the switch is ON from the start.

### Setting it up: Discord and the secrets

**Done by the owner on 2026-12-26,** first the five for the login, then the two for the check of the whales. The names of all of them are right (only the names were looked at). None of them ever goes into the chat or the repo.

1. **On discord.com/developers/applications:** a new application "Whale World", without a bot. Under OAuth2 three redirect addresses, letter by letter:
   - `https://ssow-fan-site.vercel.app/world/`
   - `https://phillipppppp.github.io/ssow-fan-site/world/`
   - `http://localhost:8080/world/`, only for the tests at home. **It goes away again when the owner has finished testing. Claude reminds the owner.**

   "Public Client" stays off.
2. **In Supabase,** project Whale-road, Edge Functions, Secrets:

| Secret | What goes in |
|---|---|
| `WORLD_DISCORD_CLIENT_ID` | "Client ID" on the OAuth2 page |
| `WORLD_DISCORD_CLIENT_SECRET` | "Client Secret" there, after "Reset Secret". Discord shows it only once |
| `WORLD_DISCORD_SERVER_ID` | Right-click the SSoW server, "Copy Server ID" (with Developer Mode on) |
| `WORLD_DISCORD_ROLE_ID` | The verified holder role, "Copy Role ID" |
| `WORLD_ADMIN_PASSWORD` | A new password for the admin page: a random one from a password manager, 20 characters or more |
| `WORLD_INDEXER_USER` | The name for the SSoW indexer, the same as in the box of `tools/world-login.cmd` |
| `WORLD_INDEXER_PASSWORD` | The password for it |

The key for OpenSea is there already: `OPENSEA_API_KEY`, which the other games use too. Without the last two the login works, but the switch for checked whales doesn't go ON.

When one of the first four is missing or can't be right, nobody gets in, and the server's log names which one, never what is in it.

**When the owner can't get into the admin page.** After 600 wrong passwords in one hour it is shut for everybody until the hour is over, for the owner too; after five from one network only for that network. Until then two lines help, in Supabase under SQL Editor: `delete from ww_counts where what = 'admin';` opens it again, and `select ww_mark('closed', now());` closes the entrance of the town.

**When a player wants to be deleted,** also there, with their Discord ID: `update ww_old_names set player = null where player = '...';` and then `delete from ww_players where discord = '...';`. Their logins, their place and their checked wallets go with it.

### The reviewer agent

A fresh agent that had no part in the building. It gets the rules, the code and the test server on this computer, but no login and no way to the live server. Its job is to get in without the role and to do harm. Among other things it tries:

- old, used, stolen and made-up codes of a login, and a login that begins in one browser and ends in another
- getting somebody else logged in with the attacker's account, or the other way round
- keeping the access after the role is gone
- a Discord that is slow, down or says strange things
- stealing or guessing keys and tickets, and reading the tables from the browser
- being in two places at once, and changing the name more often than allowed
- finding out the Discord name, the ID, the whale number or the wallet of somebody else
- taking a wallet or a whale that belongs to somebody else: with old, guessed or other people's codes, with another profile, or while OpenSea is down
- staying in with a typed-in number after the switch goes ON, or with a whale that was sold
- using up the owner's key at OpenSea
- names from Discord with tricks in them, on our page and on the admin page
- getting into the admin page, or getting one of the secrets out
- flooding the gate until other games suffer

Every hole first becomes a test that fails, then it gets fixed. After that a second agent, which knows nothing of the first, starts again from zero.

**Before the change to Discord** three rounds attacked the version with the wallet (2026-12-26). Nobody got in without a whale. What they found about names, limits, the admin page and the database is fixed and is still in today's version. What was about wallets and Ethereum went away with that code; the list is in the git history of this file.

**With the Discord login, the first review (2026-12-26).** Nobody got in without the role, not with old, stolen or made-up logins, and not with 88,800 actions at once on a real database. Nothing about another player came out. There was nothing critical and nothing serious. What it found is fixed, each with a test that failed first:

- **The three most important ones.** Ten made-up logins a second from about 30 networks could keep every holder from logging in: now one network has 60 failed tries an hour, and a login that gets in costs none. Thirty wrong passwords an hour shut the admin page for the owner too: now it takes 600. And "Sign out on all my devices" said it was done even when our server had not answered: now it waits for the answer and offers "Try again".
- **Small ones:** old rows in the tables were only thrown away after a good login. A strange answer from Discord could count as "not in the server". When Discord wanted a break, we kept asking. An old tab could forget the login of a newer one, and a tab in the background kept asking. Some rare letters that look like an f were allowed in names. On the admin page somebody could look like another player: now an exact Discord username comes first, and the page says which names anybody can choose freely.
- **Waits for the live server:** can one person pretend to be many networks? That is point 7 of the list below.
- **Left as it is:** somebody who lost the role, and gets Discord to refuse only the questions about them, stays in for an hour instead of a quarter of an hour. And somebody with 13 networks or more, asking all the time, can make the entrance say "very busy". That limit protects the database that all games share.

After the fixes seven rules were broken on purpose, one at a time. The tests noticed every one.

**The second, fresh review (2026-12-26)** was of everything, also of the check of the whales. Again nobody got in without the role, and with the switch ON nobody walked as somebody else's whale. With the switch OFF nothing stood in the way of a launch. It also broke 75 rules on purpose, 63 on the server and 12 on the page, and the tests noticed 70. What it found is fixed, each with a test that failed first:

- **Whose wallet is it?** We took OpenSea's word for a wallet even when its answer didn't say that the wallet is really linked to the profile. Now only OpenSea's own list of linked wallets counts.
- **The indexer could be used up.** One or two accounts, or a rush of 150 new players, could take all of our 40 questions a minute. Now a new player costs one question, the list of whales is kept together with the code, and one player has a limit of their own.
- **A sold whale could stay forever** while the indexer didn't answer. Now its last list counts for two days at most.
- **Small ones:** the card said "There is no OG whale" when in truth nobody could look. The button for a code that was over did nothing. "Look again" sometimes said nothing at all. One player could take all checks of a minute, and others read the wrong hint, to use another network. One question without an answer made us stop asking the indexer for everybody. And when the tables were set up a second time, reserved names came back that the owner had taken off the list.
- **Left to the owner:** names like Owner, Founder, Dev and Support are free. They can go on the list of reserved names on the admin page.
- **Left as it is:** what a flood of questions costs at Supabase. The gate refuses them early, but a refused question counts too. That is the same for all our games, and the owner knows about it.

**Then the same agent attacked the fixes.** Its old attacks don't work any more. In 21,000 questions at the same moment on a real database there was no wrong list and nothing about somebody else's wallet. It found three more small things in the new code, and they are fixed too:

- Who has very many whales in several wallets (together about 800 or more) would never have got a new list, and would have been out after two days. Now we look into one wallet after the other, and the one that has waited longest comes first.
- Many signs of life at the same moment, just when a wallet was due, cost the indexer 40 questions instead of one. Now what we look up ourselves happens once a minute per player at the most.
- "Go on with 0x…" could say "This code is over" although the check had just worked. Now it shows the whales.

After all fixes 34 rules were broken on purpose, one at a time. The tests noticed every one.

### What else the release needs

Ready since 26 December, tested by `tools/test-world-release.js`:

- **The picture for links** on Discord and X: `images/world-link.jpg`, our own square at sunset with four whales the owner picked. `node tools/world-link.js` makes it again.
- **The privacy note:** `world/privacy.html`, linked at the entrance. Its address also goes into the app at Discord ("Privacy Policy URL"). A test fails when a table gets a new column, so that nobody forgets the note.
- **The build:** `world/` ships, the test panel doesn't. The page works at `/world`, at `/world/` and on GitHub Pages.
- **Reserved names:** Owner, Founder and Dev are new; Team, Support, Champ and the others were there before.

Waits for the announcement, not for the quiet release: the site's menu above the town, a plain list of links to the games for keyboards and screen readers, and the card on the Minigames page.

**Somebody wants everything deleted:** the admin page can't do that. The owner checks that the request comes from that Discord account, and Claude runs, with the Discord ID: `delete from ww_players where discord = '...'; delete from ww_old_names where player = '...'; delete from ww_counts where who = '...';`. Wallets, codes, logins and the seat go with the first line.

### The quiet release, step by step

On "publish it", between 12:00 and 22:00 Philippine time, never near 08:00. The tools are in `originals/release` on the owner's computer.

1. **Before:** `http://localhost:8080/world/` is out of the app at Discord (the owner).
2. **Rehearse again:** `rehearse-site.js` and `rehearse-tables.ts`. On 26 December: no conflict, all 172 files that are live stay exactly the same, nothing of another game changes in the database, and `undo.sql` takes only our tables away.
3. **A fingerprint** of every live database object that isn't ours: `fingerprint.js save before.json`. It only reads. There is nothing of ours to back up yet.
4. **The tables:** `npx supabase@2.119.0 db query --linked --project-ref brinxceqiczxanmxvoph -f supabase/migrations/20261226000000_whale_world.sql`. Then the fingerprint again, and `diff`: no differences.
5. **The function,** only this one: `npx supabase@2.119.0 functions deploy whale-world --project-ref brinxceqiczxanmxvoph --use-api --no-verify-jwt`. The switch for checked whales starts OFF.
6. **The site:** merge `whale-world` into `main` in a temporary folder and push. Vercel and GitHub Pages build by themselves.
7. **Look:** the old pages are unchanged on both sites, `/world` and `/world/` open, and a stranger's browser gets nothing from the `ww_` tables.
8. **The eight points below,** with the owner. Then the testers get the address.

**To go back:** take the merge back with a new commit; the town is gone after a minute or two. The tables can stay, nobody else uses them.

**Testers need the verified holder role.** And "quiet" only means that nothing leads there: any holder who knows the address can come in.

**First quietly, without any link.** The first three points can already be tried at home with the real Discord. The rest only shows on the live server. The owner tries it, on the computer and on an iPhone, before anybody hears of it. These are the points where the documentation of Discord says nothing, and the code does what is most likely:

1. A holder gets in.
2. An account that is in the server without the role, and one that isn't in the server, see the right card. (If the second one reads "Discord doesn't answer", the log has the number that Discord gave: `which roles: HTTP ..., number ...`. It belongs into `UNKNOWN` in `discord.ts`.)
3. Cancel on Discord's page leads back with the friendly note.
4. On an iPhone: from Safari, and from a link inside the Discord app.
5. **Does Discord answer our live server at all?** Many programs share the internet address it asks from, and Discord sometimes refuses such an address for what others did. Then the log says HTTP 429 at the very first login. The way out: another region, one word in `world/world.js` and `world/admin.js` (`forceFunctionRegion`), because other regions have other addresses.
6. The same account on two devices for 15 minutes: both stay logged in, and only one of them is in town.
7. **Which visitor is it?** Claude sends 21 made-up logins within a minute, each with another made-up address in `x-forwarded-for`. The 21st has to be refused. Then `cf-connecting-ip` names the real visitor, and the exception for `2a06:98c0:` in `networkOf` (`handler.ts`) goes away the same day: it was only a precaution, and with it a stranger's program at Cloudflare could pretend to be many networks. After that, two real networks have to count as two.
8. **Only for the check of the whales:** the owner turns the switch ON on the admin page. Then our live server has to reach the real OpenSea and the real indexer. The owner checks their own wallet and picks a whale. If that doesn't work, the switch goes OFF again, and the town opens without it.

**"Publish it" then means exactly this:** the `world/` folder and the link picture go live, the new tables and the new function are created, with the switch for checked whales OFF. The card on the Minigames page follows as soon as the first seven points are fine.

### What it costs

Nothing, it all fits into the free plans. One player for one hour is about 18 questions to our server. With 50 players a day that is about 27,000 a month, or 5% of what is free. New Year's Eve with 500 players for three hours: about 21,000 more. Discord hears about six short questions per player and hour. A check of a wallet is one question to OpenSea, or a few when the code isn't there yet, and one to the indexer. With more than 20 whales in it, one more for every 20.

### Until New Year

All in Philippine time.

| When | What |
|---|---|
| 26 December | Done: the wallet sign-in is out, the Discord login and the check of the whales are built, tested and reviewed. The owner has set up the app at Discord and all secrets, and got in at home with the real Discord |
| 26 December, evening | The check worked for the owner at home. The sound is made, and the quiet release is prepared and rehearsed |
| 27 December | The sound and the "Choose your whale" screen are in. The owner tries the screen at home; the quiet release doesn't wait for it |
| 26 December, 23:00 | Done: the quiet release, two days early |
| 27 to 29 December | [Seeing each other](#part-3-seeing-each-other), sessions 1 to 3. Fixes for what the testers report |
| **30 December, 12:00 to 22:00** | **The official launch: the link in the menu, the card on the Minigames page and the announcement.** Seeing each other is OFF |
| 31 December, 12:00 | The party begins for the first holders, on Kiribati. In the Philippines at 18:00 |

- **Fits before 31 December:** the square with everything of Part 1, and this gate.
- **Does not fit:** chat. It needs moderators. Seeing each other only comes on when it passes everything in [Part 3](#part-3-seeing-each-other) by 31 December, 15:00. Without it everybody walks alone at New Year, but everybody in the same time zone sees the same fireworks at the same moment.
- **If a reviewer finds something serious** that can't be fixed in time, it does not go live. A safe gate is more important than the date.

### What the owner does

1. [Discord and the secrets](#setting-it-up-discord-and-the-secrets). Done, all seven.
2. Name the channel where people verify. Done: #whale-wallet-verification.
3. Try the real login on the computer. Done on 26 December, it worked.
4. Measure how fast OpenSea shows a changed bio. Done. Then try the check of the whales with `tools/play-with-real-discord.cmd`, and everything with the pretend Discord [on an iPhone](#the-test-on-an-iphone). After that, take the localhost address out of the app at Discord.
5. Say "publish it", best on 28 or 29 December, by 30 December at the latest.

### The test on an iPhone

1. **At home, with the pretend Discord:** start `tools/play-whale-world.cmd` on the computer and type the address for the phone into Safari, with `http://` in front. "Log in with Discord", take a holder, type a number, pick a name, walk, open a door, come back. Then the same with the account without the role. For the check of the whales: "Only checked whales" in the test panel, and the pretend OpenSea.
2. **At the release, with the real Discord:** the points above, before anybody gets a link.

If Safari can't open the address at home, Windows is blocking it. On the owner's word it gets one new rule: only port 8080, only in private networks.

## Part 3: seeing each other

Built since 27 December 2026. **Live since the same day, with the switch OFF.** The town works without it, as before.

### The owner's rules

- Only see other whales walk, with their username. No chat (since then: [Part 4](#part-4-chat)), no emotes. At most 20 players; the rest walk alone.
- Only checked holders, with a short pass from our login server. Whale numbers, wallets and Discord names never go to anybody else.
- The server checks everything: speed, position, the size of messages and how often they come.
- A switch on the admin page: Off, Testers only, Everybody. It begins with Off, and then the server refuses every connection. Everybody was locked until the security review had passed; the owner unlocked it on 28 December 2026.
- If Cloudflare fails or the free limit is used up, everybody walks alone.
- Players are visible from the start and can hide in the profile. One line the first time: "Other holders can see your whale and name. You can hide in your profile." The same goes into the privacy note.

### How it works

- **The room** is a small program at Cloudflare (Workers and one Durable Object, free plan), in `cloudflare/whale-town`. The owner's own server is not used.
- **The pass:** our login server (`whale-world` at Supabase) makes it after the check of the role, locked with a secret that only the two servers know. It is good for 7 minutes, and a new one comes with every sign of life, every 5 minutes. So whoever loses the role is out a few minutes later. The player can't read it or change it.
- **What others get:** a made-up word for this visit, the username, the gold badge, where the whale is, which way it looks and whether it walks. To draw it, a browser needs its picture and its traits, so the room sends those. **It doesn't send the number, but the official picture shows which whale it is:** who really wants to can look it up in the collection. That can't be avoided when others see a whale.
- **Steps the room doesn't believe** (too fast, through a wall, off the map) are not passed on. After too many of them the line is cut. A slow line gets some slack.
- **Limits:** five messages a second per player are normal; who sends many more, or nonsense, is out. One line per player: a second device closes the first.
- **How the others walk:** a whale follows the way it is told about 0.3 seconds later than it really was, and a bit faster or slower to stay that far behind. So it stays smooth when messages come unevenly. Who stands lower in the picture is in front. Everybody leaves footprints in the snow.
- **Names in a crowd:** a name looks for the nearest free place above its whale, up or a little to the side, and stays there for a while. Names never lie on each other; yours comes first. When 22 whales stand on one spot, all names fit on a computer and 17 on a phone; the rest come back when the whales spread out.
- **Arriving:** with others in town, people arrive spread around the fountain, not all on one spot.
- **When the line breaks,** the others stay 5 seconds, then you walk alone, and the page tries again by itself, less and less often.
- **Hiding:** a button in the profile, always there. Who hides still sees the others.
- **It costs nothing.** The free plan has 100,000 requests a day (20 messages from players count as one) and 13,000 GB-s, about 28 hours of a room that is awake. When it is used up, Cloudflare refuses until 08:00 Philippine time; there is no card, so there is no bill.

### The sessions

| When | What |
|---|---|
| 27 December, session 1 | **Done:** the room and the pass, with all checks. Only on the owner's computer |
| 27 December, session 2 | **Done, waiting for the owner's look:** the other whales in the town, hiding in the profile, the line at the first time, the switch and the testers on the admin page, the privacy note, and a town with 20 pretend whales to try at home |
| 27 December, session 3 | **Live since 27 December, with the switch OFF.** Two days early, as the owner asked. Bigger text and buttons on phones, a big "Choose your whale" for holders with many whales, then going live with the switch OFF, after the owner's yes. After that Testers only, for the owner and a friend |
| 30 December | The launch, with it OFF |
| 28 December, night | **Done, three days early, as the owner asked:** the big security review, see [below](#the-security-review-of-seeing-each-other-and-the-chat). Passed on the owner's computer, with the repairs in it |
| After that, by 31 December, 15:00 | A test with at least three testers for 20 minutes, on iPhone and Android. Then the owner decides about "Everybody". Until then only Off or Testers |

### What the owner does

1. Two-step login at Cloudflare. Done, it is on.
2. When it is time: double-click `tools/cloudflare-login.cmd` and press Allow. The window says what Cloudflare's page may ask for. `tools\cloudflare-login.cmd out` takes it back.
3. The secret for the two servers: double-click `tools/world-town-secret.cmd`, after the login. It makes a new one and puts it into both; nobody sees it.
4. Say yes before anything goes live, find the testers, and turn the switch.

The address will be `whale-town.ssow-town.workers.dev`, if `ssow-town` is free. If it isn't, the address in the first lines of `world/index.html` has to change with it, or the browser refuses the line.

**To see it at home:** double-click `tools/play-with-20-whales.cmd`. The town opens with 20 pretend whales, without a login; the window shows the address for a phone in the same Wi-Fi. The computer and the phone see each other there too. It needs nothing that is live.

### The tests

- `node tools/test-world-room.mjs`: the rules of the room, 19 tests, one of them a minute with 20 whales that all walk.
- `node tools/test-world-cloud.mjs`: the real program in Cloudflare's own test server on this computer, 12 tests, with pretend pictures.
- `tools/test-world-gate.ts`: the pass, the switch, the testers and hiding, in the tests of the gate.
- `node tools/test-world-others.mjs`: how the others come, walk and go, and what happens when the line breaks, 24 tests with the real rules of the room.
- `node tools/test-world-together.js`: invisible browsers that see each other, hiding, the admin switch, and the 20 whales, also 4 times slower. `:two`, `:admin` or `:crowd` for one part.
- `tools/world-room.ts` is the room at home, with the same `room.js` as at Cloudflare.

### The security review of seeing each other and the chat

In the night of 28 December, only on the owner's computer, with a copy of the code for each attacker. It covered the room, the chat, the passes, the login server, the admin page and what the page does with all of it.

- **First attack:** "not yet". Nothing critical: nobody got in without the role, nobody saw a whale number, a wallet or a Discord name of somebody else. Three serious things: links with unusual endings or invisible signs in the chat, usernames that look like links, and hiding gave a pass without a look into the wallet, so a sold whale could stay. All repaired, with the small ones.
- **Second attack, by a fresh agent, on the repaired version:** "yes". Nothing critical and nothing serious. Repaired after it: more tricks for links, addresses and words; links with blanks in usernames; a page that finds the town full asks again after 5 minutes instead of 1, because every knock counts for the free plan; the room says only once on every line what somebody missed; the admin page says how long a change really takes with a changed page (up to 7 minutes, without the role up to 17). It also broke 158 rules one at a time to see whether our tests notice: the important ones that had no test have one now.
- **Left as it is, on purpose:** no filter catches everything, and requests for a seed phrase are only covered by the line at the top. Usernames go through their own word filter, not through the private lists of the chat. After a restart of the room a mute can be forgotten until the next pass, 7 minutes at most. Steps that nobody can walk are counted for each line, not for each player: nobody else sees such a step, and a player with a bad line shouldn't be shut out by mistake. Every knock counts for Cloudflare's free plan; when it is used up, everybody walks alone until 08:00 in the Philippines.
- **Could not be tried here:** the real limits of Cloudflare, real phones, Safari and Firefox, 20 real people at once. That is what the test with the testers is for.
- **For the owner on the admin page:** reserve deeznutsron, Champ, Sir Champ, SSoW and Whale World with "also inside longer names", and System and Notice as whole names.

## Part 4: chat

Wished for by all testers on 27 December, planned and approved the same day. **Live since 27 December, on "Only testers".** The security review of 28 December passed; "Everybody" is the owner's decision after the test with the testers.

### The owner's rules

- A bubble above the whale for a few seconds and a small box with the last messages. Easy on phones; typing never moves the whale. Everybody in town sees it, through the room at Cloudflare that is there already.
- Only checked holders. Hidden players read but can't write.
- No links, wallet addresses or invites, also with tricks. Short messages, a limit on how often, a word filter in English and Filipino. Always as plain text.
- Players can mute and report. The owner can mute or ban somebody from the chat, and sees reports with the message.
- Nothing is saved but reported messages, deleted after 30 days; in the privacy note too.
- At the top: "Never share your seed phrase. The team will never ask for it."
- A switch of its own (Off, Only testers, Everybody), beginning with Off. When the chat breaks, walking together goes on.

### How it works

- `cloudflare/whale-town/chat-rules.js`: what may be said. 100 characters; links, addresses and words are looked for after look-alike letters, blanks and signs are taken away. No filter catches everything, for example not an address cut into several messages.
- **The lists of bad words are private:** `whale-chat/` beside this project, never in the repo and never on the page (`tools/world-words.js` finds them). At Cloudflare they become a secret. Without them the chat can't be turned on.
- `room.js`: `say` → `said` or `no`. One message every 3 seconds, 10 a minute, 20 tries a minute, counted by player and not by line. It keeps nothing, except the last 400 messages for 30 minutes at most, only in its memory: so that players can report one and nobody can invent one.
- **Keys on a computer:** Enter or C opens the box and goes into the field, Enter sends and stays, Enter without a word or Escape closes it. At a door Enter still goes in, so there it is C. In windows, menus and on buttons the keys do what they always did. P opens and closes the profile (Escape closes it too) and M turns the sound off and on, but not while you type, not at the entrance, and P not behind a window. The list of all keys is in the settings, the button beside the loudspeaker; it names the chat only to those who have it, and phones don’t show the list.
- **Mute:** click or tap a name. It goes by the name and stays in that browser. The muted player doesn't notice. After a new name (once every 7 days) you have to mute again.
- **Report:** the room seals the message for our login server, and the player's page only carries it there. So the page can't change it or make one up. 10 an hour and 30 a day per player. `ww_reports` keeps it with both names and the time, for 30 days or until the owner presses "Done, delete it".
- **The owner** mutes for 1 hour, 1 day or 7 days, or bans from the chat, under Reports or Players. It counts at once: our login server tells the room, and every pass says it too.
- **The switch** is an order to the room of its own. When Cloudflare doesn't hear it, the chat still ends within 7 minutes, because the passes say it too. Walking goes on.
- Two secrets at Cloudflare hold the lists of words: `WORDS_FILIPINO` and `WORDS_ENGLISH`, filled from `whale-chat/` when it goes live.
- `world/chat.js`: the box, on a phone a sheet above the keyboard. `world/tags.js`: the bubbles, and names that now move slowly when whales pass each other.
- Try it: `tools/try-the-chat.cmd`, with 20 pretend whales that talk and answer.

### The sessions

1. **27 December, at home: done.** Checks, filter, box, bubbles, typing on a phone, calm names.
2. **27 December, at home: done, a day early.** Not live, waits for the owner's try. The plan was: mute and report for players (the room remembers messages for some minutes, so that nobody can invent a report); table `ww_reports` in a new migration, gone after 30 days; `quiet` in the pass (the room knows it already); reports, mute, ban and the switch on the admin page, with its own lock until the review; the order for the switch and the secret with the words in `worker.js`; privacy note; all tests. The owner tries it at home, says yes, live with Off, then "Only testers". Not ready by 20:00: it waits until after the launch.
3. **28 December: done.** [The security review](#the-security-review-of-seeing-each-other-and-the-chat) covered the chat too.

## Part 5: the Harbour and fishing

**Plan only, written on 2026-12-29. Building starts on 2 January 2027.** Part 1, around 16 January: the Harbour opens. Part 2, around 30 January: fishing. The dates are goals: nothing opens before its tests pass and the owner says yes.

### What the owner asked for

- **Part 1:** two piers, rocking boats, a crane, a fish market, Whallion's Dive Shop, sea sounds, a small map. The style, the pixel size and the light of the square. Meeting and chat work there too. Only what is near gets loaded, and phones stay smooth.
- **Part 2:** relaxing fishing: tap to throw, wait for the bite, tap again. Too late: the fish swims away. Timing never changes the rarity. The server decides the catch. A fish book, a daily chest, Pearls in the account that buy only looks. No trading, no drip points, no betting. Everyone in town sees a legendary catch.
- **Ready to grow:** many copies with a maximum on the admin page, holders of other communities later (prepared, not built), and room for decorations of the community. For now 1 room of 20 and the free plans.

### Part 1: how the Harbour works

- **Where:** south of the fountain, over the bridge that has the barrier today. About as big as the square (1920 x 1200 art pixels, half of it water). Square and Harbour are one world without a loading screen: you just walk over the bridge.
- **What is there:** the Dive Shop with a real door to Whallion, the fish market, the crane with crates and nets, two long piers, five or six boats that rock, gulls, lamps, a bell. The rule of [Never empty](#never-empty) counts, and `tools/test-world-town.js` checks it.
- **Not in Part 1:** the rowing boat, Wreck Island and the way behind the crates. They get a sign, "Coming soon".
- **Light:** day, sunset, night, sunrise and snow as on the square, with the same code. New is only light on moving water. Dark whales keep their night edge.
- **Loading:** the Harbour has its own map file and its own sheet of pictures, under 250 KB together. It loads when you are about one and a half screens away. When it isn't there yet you see mist on the bridge, never a hole. If it can't be loaded, the barrier stays and the square works as before.
- **Phones:** the targets of [Smooth on phones](#smooth-on-phones-the-targets) stay. The boats and the water move in a few ready pictures, not drawn anew. On a slow phone the water stands still first, never the whales.
- **Sea sounds:** waves, gulls, ropes, wood and a far horn, made in code like the rest, louder near the water. The music goes on.
- **Small map:** in the corner, with you, the areas and the doors. Click it or press N for the big one (M is the sound). No names of others on it. On a phone it can be folded away.

**One copy of the town = square and Harbour together, one room of 20.** The other way, a room for each area, was looked at and isn't good now: two rooms that are awake all day don't fit into the free plan (one takes 85% of it), walking over the bridge would break the line, and few players would be spread even thinner. If the town gets really full, an area can still get rooms of its own later.

### Part 2: how fishing works

1. Stand at a free place on a pier or the quay. The sign says "Fish". Tap, or press Enter: your whale throws, everybody near sees the rod and the float.
2. After 5 to 20 seconds the float goes under, with a sound. You have 2 seconds; the server adds some slack for slow lines.
3. Tap in time and you get a card with the fish and its size. Too late or too early: "It swam away", and you just throw again.

- **The room at Cloudflare decides,** with real random numbers, and only after a tap in time. So nobody can read before what is on the hook, and a missed fish counts for nothing, good or bad. The page only shows.
- **The odds are public,** on a page of the fish book: common 65%, uncommon 24%, rare 9%, epic 1.8%, legendary 0.2%.
- **Guaranteed rare:** after 29 catches in a row without a rare or better one, the 30th is at least rare. This happens to about 3 in 100. It lifts "rare or better" from 11.0% to about 11.3%.
- **Time and snow:** at its time a special fish takes half of the share of its rarity, the others share the rest. The odds of the rarities never change. The town follows the player's own clock, so somebody could turn the clock to get night fish. So the server uses its own clock with the player's time zone, and the zone can change only once in 7 days.
- **Saving:** the room writes a catch down first, then shows it, and sends all new catches once a minute to our server at Supabase, epic and legendary ones at once. Every catch has a number, so it never counts twice. When Supabase is away for a while, the room keeps them.
- **When the 20 places are full,** those who walk alone can still fish: they get a quiet line, only for fishing, for up to 40 more players. Without any line there is no fishing, and the sign says why.
- **A legendary catch:** everybody in town sees a line like "Coco caught the Golden Bangus!" with a little firework. For a hidden player it says "Somebody".

### The fish: 25, with odds and Pearls

"Odds" is the chance for each catch at a normal time by day. "First" is paid once, for a new page in the book.

| Fish | What it is | Rarity | When | Odds by day | Pearls | First |
|---|---|---|---|---|---|---|
| Galunggong | Round scad | Common | Always | 7.2% | 1 | 5 |
| Tamban | Sardine | Common | Always | 7.2% | 1 | 5 |
| Dilis | Anchovy | Common | Always | 7.2% | 1 | 5 |
| Bangus | Milkfish | Common | Always | 7.2% | 1 | 5 |
| Hasa-hasa | Short mackerel | Common | Always | 7.2% | 1 | 5 |
| Dalagang Bukid | Yellowtail fusilier | Common | Always | 7.2% | 1 | 5 |
| Sapsap | Ponyfish | Common | Always | 7.2% | 1 | 5 |
| Lost Tsinelas | A slipper. Somebody misses it | Common, SSoW | Always | 7.2% | 1 | 5 |
| Teacup Shrimp | Lives in a cup, like the statue | Common, SSoW | Always | 7.2% | 1 | 5 |
| Lapu-lapu | Grouper | Uncommon | Always | 4.8% | 3 | 10 |
| Maya-maya | Red snapper | Uncommon | Always | 4.8% | 3 | 10 |
| Talakitok | Trevally | Uncommon | Always | 4.8% | 3 | 10 |
| Pusit | Squid | Uncommon | Night | 12% at night | 3 | 10 |
| Gas Fee Puffer | Gets bigger at the worst moment | Uncommon, SSoW | Always | 4.8% | 3 | 10 |
| Paper Hands Crab | Lets go of everything | Uncommon, SSoW | Always | 4.8% | 3 | 10 |
| Yellowfin Tuna | The big one from General Santos | Rare | Always | 3% | 10 | 25 |
| Dorado | Mahi-mahi | Rare | Always | 3% | 10 | 25 |
| Cigar Barracuda | Smokes, also under water | Rare, SSoW | Always | 3% | 10 | 25 |
| Laser Eel | Don't look into its eyes | Rare, SSoW | Night | 4.5% at night | 10 | 25 |
| Halo-halo Fish | Ice, beans and a cherry | Rare, SSoW | Snow | 4.5% in snow | 10 | 25 |
| Malasugi | Swordfish | Epic | Always | 0.9% | 50 | 100 |
| Top Hat Octopus | Eight arms, one hat | Epic, SSoW | Always | 0.9% | 50 | 100 |
| Morning Sunfish | Mola, comes up with the sun | Epic | 5:00 to 7:00 | 0.9% then | 50 | 100 |
| Golden Bangus | Nobody has counted its bones | Legendary, SSoW | Always | 0.2% | 250 | 500 |
| Moon Oarfish | As long as the pier | Legendary | Night | 0.1% at night | 250 | 500 |

- **Protected animals are not in it:** no whale shark (butanding), no dolphin, no turtle, no humphead wrasse, and of course no whale. They may swim by as a surprise.
- **On average** a catch pays 3.7 Pearls. A legendary comes once in 500 catches. With 20 players and 40 catches each, that is one or two a day for the whole town.
- **A full book** gives a golden rod that can't be bought. All first catches together pay 1,530 Pearls.
- **The snow fish needs a decision.** The snow ends on 31 January 2027, one day after fishing opens, and comes back in December. The suggestion: one snowy weekend a month at the Harbour and the square, announced on the notice board.

### Pearls in the account

- **The daily limit:** 150 Pearls a day from fish, about 40 catches or 15 to 20 minutes. After that you still catch and fill your book. A legendary pays on top, once a day. First catches and the chest don't count for the limit. The day changes at 08:00 in the Philippines, as in Whallion.
- **The daily chest:** 50 Pearls, once a day per account. It is on another spot every day, on the square or at the Harbour, with a hint on the notice board. Our server picks the spot, and the room checks that your whale really stands there. (The shells of the older plan can come later.)
- **What they buy:** only looks. To begin with six rods, from 0 to 5,000 Pearls, that everybody sees when you fish. A rod never changes odds, time or Pearls. Prices like the cues in Whale Pool: 300, 600, 900, 2,000 and 5,000.
- **Never:** no trading, no gifts, no drip points, no betting, no buying Pearls with money or coins. The server has no way to move Pearls from one player to another, so nobody can get one by a trick.
- **Bookkeeping:** every plus and minus is a line at the server with its reason, and the balance can never go below 0.

**Old Pearls from the browser.** They lie in the browser, where everybody can type in any number. So a true balance can't be proven, and the plan makes cheating small instead of impossible:

- One time per account, with a button: "Bring my old Pearls".
- What Whallion has paid is written at our server already, so that part can be proven. Each Whallion player can be used only once. Everything else, like Whale Pool, counts up to 500 Pearls. Together never more than 2,000, and never more than the browser shows.
- So the most a cheater can win is 500 Pearls, less than one good rod.
- The browser's balance goes down by the same number. Your cues stay yours.
- Whale Pool and Whallion go on with the Pearls in the browser, because the other games are not touched. So there are two balances for a while, and the town says "Pearls in your account". Joining them is a job of its own, later, with its own yes.

### Against bots and tricks

- Only checked holders fish, one line per account, at a real fishing place, and the room knows where every whale stands.
- The server alone knows when the fish bites, what it is, and how many Pearls there are today. Two browsers, two copies or an old page can't get more: the daily limit is counted at Supabase, in one place.
- At most 300 catches a day. Then "The fish are asleep, come back tomorrow".
- After 60 throws on the same spot you have to take a few steps.
- The admin page shows who fishes strangely (always the same reaction, all day long), and you can stop somebody's fishing. Nothing is punished by itself.
- A patient bot can still earn 150 Pearls a day. That is all right: they buy only looks and can't be given away.

### Ready to grow

- **Copies:** the admin page gets "Most copies of the town". It starts at 1. A new player goes into the first copy with a free place; when all are full, they walk alone (and can fish on a quiet line). Chat stays inside a copy. With 1 it works exactly like today. Tested at home with 3 copies and 60 pretend whales. Above 1 the page warns that the free plan isn't enough.
- **Holders of other communities:** only prepared. New tables get a column `community` with "ssow" in it, and the check "is this a holder?" stays in one place. Not built: other collections, their pictures, their login.
- **Decorations by the community:** a list with picture, place, size and the maker's name. A small sign beside it shows "Made by ...". Rules: the picture is drawn by the maker, who says in writing that we may show it; our pixel size; only after the owner's yes; at most 60 KB for each area; easy to take away.
- **Weekly contest, only an idea:** the biggest fish of the week (the size is luck, too). It needs an OK from Champ and Doc first, also about prizes. Sizes are saved from the first day, so it could start without a change. Nothing else of it gets built.

### The sessions

One session is one evening of work with the owner's look at the end. **H** is the Harbour, **F** is fishing.

| When | Session | What gets done | Helpers? |
|---|---|---|---|
| 2 to 3 January | H1 | One picture of the whole Harbour, by day and at night. **The owner says yes or what to change** | No, this sets the style |
| 4 to 5 January | H2 | Loading what is near, the way over the bridge, mist, walking on piers, and the switch for the Harbour: closed, testers, everybody | No |
| 6 to 7 January | H3 | Water, piers, boats, crane | **Yes** |
| 8 to 9 January | H4 | Dive Shop with its door, fish market, small things, gulls, all lights and snow | **Yes** |
| 10 to 11 January | H5 | Sea sounds, small map, bell, "never empty" | Only the small pictures |
| 12 to 13 January | H6 | Meeting and chat in both areas, copies with a maximum, 20 and 60 pretend whales, slow phones | No |
| 14 to 15 January | H7 | A fresh reviewer for the changed room, rehearsal, "testers only", iPhone and Android | One reviewer |
| **about 16 January** | | **Open for everybody, after the owner's yes** | |
| 17 to 18 January | F1 | Tables, the rules of fishing as one file, odds tested with a million pretend catches | No |
| 19 to 20 January | F2 | Throwing, biting and saving in the room, limits, quiet lines | No |
| 21 to 22 January | F3 | How it looks and sounds: rod, float, card, the line for a legendary catch | No |
| 23 to 24 January | F4 | 25 fish pictures and the fish book | **Yes, the best place for it** |
| 25 to 26 January | F5 | Pearls in the account, rods, chest, old Pearls, admin page, privacy note | Only the rods |
| 27 to 28 January | F6 | Security review: a fresh agent tries to cheat, then the repairs | One reviewer |
| 29 January | F7 | Rehearsal, the owner and the testers fish for an evening | No |
| **about 30 January** | | **Fishing opens, after the owner's yes** | |

**When time or the weekly limit runs short,** this goes first, in this order: the big map (the small one stays), the bell, gulls that steal, snow on the boats' details, four of the six rods. This never goes: the tests, the review, the smooth phones, the owner's look at H1.

### Helper agents and the judge

- **Good for helpers:** pictures that can be judged alone: boats, crane, market stalls, crates, nets, rods, fish. They change nothing else, and a bad one is simply thrown away.
- **Not for helpers:** the room, Pearls, odds, login, loading, anything that goes live. A mistake there is expensive and hard to see.
- **How:** a cheaper model gets a short order: size, colours, two pictures of the square, one finished example. It writes only its own drawing file.
- **The judge** is first a program: same pixel size, only colours from the square's list, dark outline, no half pixels, all lights there, not too big in KB. Then the main model looks at the new thing beside the Cigar Lounge and a whale, by day and at night, with five questions: same view, same light, same detail, same outline, does it look like ours? One no is a no.
- **Two tries,** then the main model draws it. At most two helpers at a time.
- **First a trial in H3 with the crane alone.** Only if it really uses less of the weekly limit, and the owner can't tell the difference, do helpers get the rest. No promise before that.

### What it needs from the free plans

Prices looked up on 29 December 2026 ([Cloudflare](https://developers.cloudflare.com/durable-objects/platform/pricing/), [Supabase](https://supabase.com/pricing)). The use is worked out, not measured: a player walks 30% of the time, which is about 280 requests an hour at Cloudflare and 18 questions an hour at Supabase.

| Free limit | One room of 20 needs | Verdict |
|---|---|---|
| Cloudflare, room awake: 13,000 GB-s a day | 11,060 when it is awake for 24 hours | Fits, 85%. A second room all day doesn't |
| Cloudflare, requests: 100,000 a day | 20 players all day: about 134,000 | Enough for about 350 player-hours a day, a full room for 18 hours. Fishing itself is cheap, because you stand still |
| Cloudflare, lines written: 100,000 a day | At most 18,000 (60 players with 300 catches) | Fits |
| Supabase, function calls: 500,000 a month | 20 players all day, every day: about 300,000 | Fits, but the poker, pool and Whallion share it. Usual days need far less |
| Supabase, database: 500 MB | About 5 MB for 1,000 players | Fits |
| Supabase, data sent: 5 GB a month | Under 1 GB | Fits. A big poker tournament needs up to 0.8 GB |

When Cloudflare's limit is reached, everybody walks alone and fishing stops until 08:00 in the Philippines. There is no card, so there is no bill.

**What it would cost a month** with more copies, in US dollars. "Evenings" is that many players at once for 4 hours a day, "all day" is around the clock, which is the worst case.

| Players at once | Rooms | Evenings: Cloudflare + Supabase | All day: Cloudflare + Supabase |
|---|---|---|---|
| 100 | 5 | 5 + 0 = **about 5** | 24 + 25 = **about 49** |
| 500 | 25 | 20 + 25 = **about 45** | 119 + 36 = **about 155** |
| 1,000 | 50 | 40 + 26 = **about 65** | 238 + 51 = **about 289** |

- Rooms of 40 would nearly halve Cloudflare's part. To be tried when it matters.
- Not in it: the traffic of the site itself and the whale pictures from public servers. Both have to be measured before 500 players.
- Paying is always the owner's own decision. Nothing switches to a paid plan by itself.

### What could go wrong

| What | What we do |
|---|---|
| The Harbour looks different from the square | One picture first (H1), then the judge. Nothing gets built on a picture without a yes |
| Phones get slow or run out of memory | Measured in every session, at most two areas in memory, the water stands still first |
| The free limit runs out on opening day | The admin page shows the use of today. Then walking alone until 08:00. If needed, places are sent less often |
| The room breaks because of the new parts | Fishing is its own file with its own switch. A mistake in it never stops walking and chat |
| Catches get lost or counted twice | Written down first, numbered, tried again. Tests cut the line at every step |
| Somebody finds a way to get Pearls | Limits at one place, a review by a fresh agent, only looks to buy, every line can be taken back |
| Somebody turns the clock for night fish | Time zone only once in 7 days |
| The odds feel unfair | They are public, the 30th catch helps, and the admin page counts what was really caught |
| It gets boring | A new fish now and then, the book, the chest. The contest, if Champ and Doc like it |
| It looks like gambling | You can't pay to fish, can't win anything of value, can't trade |
| Other games get hurt | Only `ww_` tables and `world/` files change, as before. The rehearsal checks it |
| It isn't ready in time | It opens later. The square stays as it is |

### What the owner needs to do

Before 2 January, five decisions. Without an answer the suggestion counts, except for number 5:

1. **Snow fish:** one snowy weekend a month? (suggested: yes)
2. **Old Pearls:** at most 500 without proof and 2,000 in all? (suggested: yes)
3. **Pearls a day:** 150 from fish and 50 from the chest? (suggested: yes)
4. **The fish:** other names, other jokes, a favourite fish of the community?
5. **Champ and Doc:** are they fine with a weekly contest, and with their names or Whallion's shop in the Harbour?

Later: look at the picture in H1 the same day if possible, find two or three testers with an iPhone and an Android for 14 January and 29 January, collect decorations with a written OK of the maker, press the switches, and say yes before each of the two openings.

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
- Numbers run from 0 to 9999. Until the gate of Part 2 is there, anyone can type any number. The name tag shows only the number.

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

- The clock of the visitor's own device decides. Built since 2026-12-25, with the owner's times: see "The sky" in Part 1.
- Snow in December, and this winter until 31 January 2027: falling snow, white roofs and white ground. The sea stays open.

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
| `world.js` | Puts it all together: the clock, the buttons, the sign at the door, and what the browser remembers |
| `sky.js` | Which light belongs to which time, and when there is snow |
| `zoom.js` | The three views, and the keys, wheel, buttons and fingers for them |
| `party.js` | New Year: when, what is added to the square, the countdown and the fireworks |
| `gate.js` | The entrance: log in with Discord, your whale, your wallets, your name, your profile. Asks our server and shows the answer |
| `choose.js` | The cards of "Choose your whale", and the pixel whale that walks next to them |
| `og-art.js` | The small official pictures of the OG whales, for these cards only |
| `tags.js` | The names above the whales, and how they make room for each other |
| `others.js` | The other whales: the line to the room, and how they walk |
| `admin.html`, `admin.js`, `admin.css` | The admin page. Linked from nowhere |
| `try.js` | The test panel, only on the owner's computer and in the home Wi-Fi. Never goes online |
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
| `art/party.png`, `art/party.js` | The same for New Year, only loaded when it is time |

The art is drawn by `tools/world-paint.js` (the paint box), `tools/world-houses.js` (parts of houses: windows, walls, the letters of a sign), `tools/world-lounge.js` (the lounge and its steps), `tools/world-neighbour.js`, `tools/world-boat.js`, `tools/world-street.js` (what stands in the street), `tools/world-things.js` (trees, plants, gulls, what lies on the quay) and `tools/world-ground.js`. For the square: `tools/world-fountain.js`, `tools/world-arcade.js`, `tools/world-poolhall.js`, `tools/world-square.js` (floors, benches, signs, the stall, the bridge, pigeons) and `tools/world-signs.js` (letters and bulbs). For New Year: `tools/world-party.js`. After a change, `node tools/world-art.js` makes the sheets again.

The tests are `tools/test-world-whales.js`, `tools/test-world-effects.js`, `tools/test-world-shines.js`, `tools/test-world-moves.js` and `tools/test-world-art.js` for the whales, `tools/test-world-paint.js` and `tools/test-world-town.js` for the art, the map, the walking and the camera, `tools/test-world-sky.js`, `tools/test-world-zoom.js` and `tools/test-world-party.js` for Part 1, and `tools/test-world-page.js` for the page itself, in an invisible browser with keys and a finger on the joystick. `tools/test-world-phone.js` checks that the phone server gives out nothing but the game. For the gate: `tools/test-world-gate.ts` for the server with a real database in memory, `tools/test-world-entrance.js` and `tools/test-world-admin.js` for the two pages in an invisible browser, all with the pretend Discord (`tools/world-discord.ts`) and the pretend OpenSea and indexer (`tools/world-opensea.ts`). The official pictures they need are fetched by `tools/world-pictures.js` and stay in `originals/whale-test/`, which git ignores. The local pages are in that folder too and never leave this computer: `effects-check.html` (the first eight traits that move), `shines-check.html`, `moves-check.html` (the fourteen), `final-check.html` (the finished walk) and `walk-test.html` (steer any whale). So are the checks of all 10,000 walks and of all whales with moving or shining traits, in `check-all/`; `same.js` there compares every whale with an older version of the code. The pictures of the look test, and the tools that take them and measure the speed, are in `originals/world-look/`. `make-look.js` makes them again from the game. There too: `next.html` with the first picture of the new lounge and the big map, and `map-sketch.js`, which draws the big map and, with `node map-sketch.js`, checks it for empty spots.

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
| Map 1 (done) | First one picture of the whole **town square**, then the square itself | Approved |
| **Part 1 (built)** | Real doors, the sky by the player's own time, New Year, zoom | Walk around, and turn the clock with "Test" |
| **Part 2 (built)** | The gate for OG holders: log in with Discord, check of the holder role, usernames, an admin page, a check of the whales with a code in the OpenSea bio | Try it with the pretend Discord, then with the real one |
| **First release** | Two reviews, the site menu, the link, a rehearsal | **"Publish it", by 30 December** |
| Map 2 (from 2 January 2027) | **Harbour**, and fishing two weeks later: see [Part 5](#part-5-the-harbour-and-fishing). Wreck Island comes later | See the sessions there |
| Map 3 | **Apartment street** | Walk around it |
| Map 4 | The daily chest in these three areas, sounds | Try it all |
| Map 5 | **Beach** with Palm Island | Walk around it |
| Map 6 | **Park and woods** | Walk around it |
| Map 7 | **Lighthouse cliff and hidden cave** | Walk around it |
| Map 8 | **Sleeping Whale Island**, the last surprises, full tests | Test it all |

**The map takes 8 sessions, maybe 10.** The small map of the first plan would have taken 3, maybe 4. The two extra ones are for your changes to the look, and for an area that needs more time than planned.

**Decided by the owner on 2026-12-25: the square goes live first, alone, for OG holders only.** (Before that the plan was to go live after Map 4.) After that, one new area opens at a time, so there is something new to explore every time. Ways to areas that are not ready end at a closed gate with a sign.

Your phone can open the test version over your home Wi-Fi, so nothing has to be published to test it.

## Later phases (plan only)

### The page of its own (LIVE since 2026-12-28, 14:36)

Decided by the owner: Whale World is a main game, so it gets a page of its own and **no card on the Minigames page**. No link in the menu of the other pages and no button on the home page. This replaces every older line about a menu link or a Minigames card.

- `whale-world.html`, in the style of the site, light and dark, computer and phone: a big picture of the square with the title and “Enter Whale World” (opens `world/`), what you can do there, how to get in, how to get verified. Our own pictures only.
- It names meeting and chat only if “Everybody” is on by then.
- No other page changes, and none leads to it: the owner shares the link. `tools/test-world-release.js` checks that.
- The pictures come from the real game: `node tools/world-page-art.js`.

### After the launch, decided by the owner

- **The private lists of bad words for usernames too** (decided 2026-12-28, not before the launch). Today a username only goes through Whallion's word filter and our own rules for links. Then `check()` in `names.ts` also asks the rules of the chat (`chat-rules.js`) with the two private lists, which come from new secrets at Supabase, filled from `whale-chat/`, never from the repo. Tried out in the security review: it stopped every listed word and none of 278 ordinary names more. Existing names stay; the owner looks through them once.

### To do later, from the testers

- **The way back to the town (Doc, 27 December 2026):** built on the owner's word, see `way-back.js`. A button at the top of Minigames, poker, Whale Pool, Whale Road, Orca Race, Whale Race and Whallion, only for those who came through a door. **Whale 2048 comes after its contest (the owner’s decision, 27 December 2026):** the same one line in its page, not before the contest is over, about 1 January 2027, and only after asking the owner. Until then its page and everything it loads stay untouched.

### Phase 2: together

**Seeing each other is now [Part 3](#part-3-seeing-each-other), at Cloudflare and not on the owner's own server.** What stands here is the older plan, and no longer counts for chat either: see [Part 4](#part-4-chat).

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

Your own apartment to decorate, and events. The entry for holders only was planned here too, but it comes first now: Part 2.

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
26. **The town square is approved.** Pushed as a backup, not merged, not published.
27. **New direction: the square goes live first,** alone, only for OG whale holders. The harbour does not start yet. This replaces the "live after three areas" of number 16.
28. **The doors open the real games:** Cigar Lounge = poker, Pool Hall = Whale Pool, Whale Arcade = the Minigames page. Who comes back stands at the same door.
29. **The sky follows the player's real local time:** 5 to 6 dawn, 6:00 sunrise in a new soft pink look, 7 to 17 day, 18:00 sunset, 19 to 5 night, with slow fades. Buttons for the looks only for the owner's testing.
30. **New Year** from 31 December 18:00 to 1 January 23:59 local time: party lights, a big "2027" on the whale tail floor, a countdown of 10 seconds, then fireworks. The owner can test it early.
31. **Zoom:** three views with Z, the mouse wheel, + and - buttons, and two fingers on a phone. Centred on the whale, sharp, nothing outside the map, remembered, smooth on a phone with 40 whales, otherwise less far.
32. **The gate:** the rules at the top of Part 2. First the plan, then wait for the OK. "Don't publish until I say publish it."
33. **Usernames, together with the gate:** the rules under "Usernames" in Part 2. If they had put 30 December at risk, the simple version would have come first.

34. **Only the username above each whale,** no number for other players. A name comes first, before going in. The button at the top left is your name and opens your profile. The admin page still finds players by whale number. Names that overlap stay readable, your own on top (2026-12-26).

35. **Discord is the only way in** (2026-12-26). The sign-in with a wallet is removed completely, not just switched off: all its code, buttons, texts and test wallets, and what only it needed on the server and in the planned tables. The old version in the git history is enough. What stays: usernames, profile, admin page, entrance and preview, and the part of the server that looks up whales in the indexer, for later. The verified holder role is for OG holders only. The entrance says "No wallet connection needed".
36. **The rules of the login:** only the basic profile and the roles in the SSoW server, never e-mail, messages or friends. One Discord account is one player. The role is checked again regularly. The admin page also finds a player by Discord name. Without the role people see how to get verified. The whale number is typed in and marked as not verified, and two players may use the same one at the launch. Secrets only in Supabase. A review, fixes, then a second fresh review.
37. **After the launch, before online players:** our own check of the whales with a code in the OpenSea bio. (Changed the same day: it comes before the launch if possible, see 39.) The Echo bot can't help with that. Sir Champ may add Discord users to the SSoW indexer one day, nobody waits for it; the code keeps one clean place for it.

38. **Discord is set up** (2026-12-26): the app with its three addresses, the five secrets, and the channel #whale-wallet-verification. The login without the Client Secret is only for tests on the owner's computer; the live site must use the full login, with the secret on our server only. After the tests the localhost address goes out of the app, and Claude reminds the owner.

39. **Real whale checking at the launch if possible** (2026-12-26), so the check with the OpenSea bio was built before the second review. First a quick test with the owner's own wallet: how long until the API shows a changed bio. The player pastes a wallet, gets a one-time code (15 minutes), puts it into the bio and presses "Check". Then the indexer lists the OG whales, staked ones too, with pictures, and the player picks one. More than one wallet is fine, but one wallet belongs to one Discord account only, and others never see an address. It is done once per wallet, and the code can go away after. The checks are limited because of the owner's key. A switch for the owner: ON = only checked whales, OFF = typed-in numbers. **If it isn't finished and reviewed by 28 December, the launch is with the switch OFF.**

40. **The bio test, and waiting without pressing** (2026-12-26): the fast way showed a new bio after 0 seconds each time, the normal way after up to 39. The owner wanted the fast way first and the normal way as a backup, if both can be trusted the same. They can't (see [the code in the OpenSea bio](#whose-whale-is-it-a-code-in-the-opensea-bio)), so there is only the fast way. While waiting, the card says "OpenSea can take up to a minute" and checks again by itself.

41. **The sound** (2026-12-26): New Year first, then calm music for day and night, then small sounds. All made by ourselves in code. The owner listened to everything on one page and approved it the same day.

42. **A quiet release on 28 December** (2026-12-26): live, but not in the menu, for a few testers, with the reserved names, the link picture and the privacy note. Only on "publish it", and Whale 2048 is not touched.

43. **"Choose your whale"** (2026-12-26): cards with the official OG art and the pixel whale walking next to them, see [there](#choose-your-whale). If it isn't finished and tested by 28 December, the quiet release goes without it. The privacy note says now that we also keep which whales are staked, and that pictures also come from OpenSea.

44. **Seeing each other before New Year, at Cloudflare** (2026-12-27): the free plan instead of the owner's own server, see [Part 3](#part-3-seeing-each-other). The launch is on 30 December with it OFF. "Everybody" only after the security review on 31 December. Nobody is asked whether others may see them: checked players are visible from the start, and can hide.

**Decided by Claude while building, the owner can change all of it:** at the entrance it is quiet, the sound begins in town; names that look alike count as the same (D33z = Deez, De_ez = Deez); a name needs at least one letter; five typo fixes in the first hour; Admin, Administrator, Mod, Moderator, Official and Staff are also blocked as a word in longer names; a hidden name shows as "Whale"; a name that was reset is blocked until the owner allows it again; whose name is reset is out of the square until there is a new one; the badge belongs to the Discord account; a given name starts the 7 days; in a very big crowd at most five names stand above each other, and the others wait until there is room. For the login: it lasts 7 days on a device, ten devices at the most; the role is looked up at the door (when the last answer is older than two minutes) and every ten minutes in town; when Discord is down, its last answer counts for an hour; who loses the role keeps the name; who never picked a name is forgotten after 30 days. For the check of the whales: ten wallets at the most; the newest proof of a wallet wins; a wallet is looked into again when the last look is older than an hour; when the indexer is down, its last list counts for two days; of more than 600 whales in one wallet the first 600 show; the switch only goes ON when OpenSea and the indexer answer; after "Check" the page looks at once and after 10, 30 and 60 seconds. The owner said yes to the newest proof and to the test before the switch.

45. **The Harbour and fishing** (2026-12-29): plan only, see [Part 5](#part-5-the-harbour-and-fishing). Building starts on 2 January 2027; the Harbour opens around 16 January, fishing around 30 January, each only after a yes. One room of 20 and the free plans stay. Pearls buy only looks. The weekly contest is only an idea until Champ and Doc agree.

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
- **2026-12-25, Part 1:** zoom with three views, the sky by the player's own time with two new looks (dawn and a soft pink sunrise), doors that open the real games and remember where you were, New Year with party lights, the 2027, a countdown and fireworks, and the test panel for the owner. 101 new tests, 958 in all, every one passes. Committed in three steps (eb0ccee, 40741d6, 783309d), not pushed, not published, the database and the bot not touched.
- **2026-12-25, the plan for the gate (Part 2):** the ways to check who owns a whale were tried out with public data, reading only. The staking contract names the owner of every one of the 1,457 staked whales, 115 whales are on Optimism, and nearly all holders use a normal wallet. The login of the indexer is not on the server yet. Nothing built, waiting for the owner's OK.
- **2026-12-26, the gate, the usernames and the admin page:** built and tested only on the owner's computer, with pretend wallets and a pretend Ethereum, and tried once with the real Ethereum behind it. `tools/play-whale-world.cmd` starts everything. Later the same day: only names above the whales, a name before going in, the profile. Committed locally, not pushed, not published, the live server not touched.
- **2026-12-26, the login box:** `tools/world-login.cmd` opened Windows' own password box, but Windows hung it on a hidden window and so never drew it. It is now our own small window: in the middle of the main screen, on top, with the cursor in it. `tools/test-world-login.ps1` opens the real box for a few seconds and checks that it can be seen.
- **2026-12-26, the gate gets checked:** the owner saved the login of the indexer and got in with their own wallet and whale, on the computer. The real indexer writes its answers a little differently than its handbook says; the gate understands it now and agrees with Ethereum for all four kinds of wallet. The reviewer attacked in rounds, see [the reviewer agent](#the-reviewer-agent). Nobody got in without a whale in any of them, and what they found is fixed. Pushed as a backup on the owner's word. Not merged, not published, the live server not touched.
- **2026-12-26, Discord instead of the wallet:** first the 19 commits were pushed as a backup, on the owner's word. Then a mistake at the doors was fixed: who kept walking while a game was loading came back at the fountain. Then the sign-in with a wallet went out completely, and the login with Discord came in, with a pretend Discord for trying it at home. Checked in the documentation of Discord: no bot is needed for the roles. All tests ran again. Committed locally, not pushed, not published, the live server not touched.
- **2026-12-26, the first review of the Discord login:** a fresh agent attacked it for about an hour, on a copy on this computer. Nobody got in without the role. Its findings are fixed, see [the reviewer agent](#the-reviewer-agent). The title and the login button looked as if they had a plain font: only the test pictures were wrong, because the test browser didn't have our fonts; now it has. The camera no longer puts the title over the face of the fountain whale. The owner set up Discord and the secrets, and `tools/play-with-real-discord.cmd` starts the town with the real Discord at home. All tests of the gate, the entrance, the admin page and the starter ran again. Committed locally, not pushed, not published. On the live server only the names of the secrets were looked at.
- **2026-12-26, real whale checking:** the owner got in at home with the real Discord and the holder role. Then the check with a code in the OpenSea bio was built: on the server, at the entrance, in the profile, as a switch on the admin page, and with a pretend OpenSea for trying it at home. 58 new tests; all older ones of the gate and the page ran again. 18 rules were broken on purpose, one at a time: the tests notice every one now, three of them only after new tests. Found on the way: a page didn't say why a whale was gone, and a window that moves to a second screen with another sharpness showed the town at the wrong size. Both fixed. Committed locally, not pushed, not published, the live server not touched. The same evening the owner measured the real OpenSea (fast way 0 seconds, normal way up to 39) and added the two secrets of the indexer. On their wish the page keeps checking by itself now, for a minute. (First the normal way was the backup of the fast one. The next entry says why that went out again.)
- **2026-12-26, the second, fresh review:** an agent that knew nothing of the first attacked everything on a copy on this computer, and then once more the fixes, see [the reviewer agent](#the-reviewer-agent). Nobody got in without the role, and nobody walked as somebody else's whale. What it found is fixed, each with a test that failed first. The biggest change: only OpenSea's own list of linked wallets proves whose wallet it is, so there is no backup way any more. The gate has 154 tests now, and all tests of the entrance, the admin page, the page and the starter ran again. The start at home was tried with the saved key and login: the switch is ON there, and OpenSea and the indexer both answer. Pushed as a backup on the owner's word. Not merged, not published, the live server not touched.
- **2026-12-26, sound and the quiet release:** the owner's check of the whales worked at home. All the sound was made in code, with a page to listen to it; the game stays silent until they say yes. Then the link picture, the privacy note, three more reserved names and the build, and a rehearsal on this computer: all 172 live files stay the same. Committed locally, not pushed, not published, the live server not touched.
- **2026-12-26, the sound goes in:** approved by the owner and put into the game, with volume settings and a mute button. The link picture shows four whales the owner picked, and the privacy note is approved. All tests ran again. Pushed as a backup on the owner's word. Not merged, not published, the live server not touched.
- **2026-12-26, "Choose your whale":** the cards with the official OG art, the pixel whale walking next to them, "Current" and "Staked". Tried on five sizes of screen, and once with the real pictures from the internet. All tests ran again, and the rehearsal of the release. Pushed as a backup on the owner's word. Not merged, not published, the live server not touched.
- **2026-12-26, the quiet release:** on the owner's "publish it", two days earlier than planned. All 172 files that were live stayed the same on both sites, and 626 other things in the database too. A stranger can't read or write our tables. The owner tried it live: login on the computer, on an iPhone from Safari and from a link inside Discord, Cancel, an account outside the server, two devices, the admin page, and the check of their own wallet. Everything worked, and the switch for checked whales is ON. The 21st made-up login within a minute is refused, and home and mobile data count as two networks. Not tried: an account that is in the server without the role. The exception for `2a06:98c0:` is out of the code and tested, but this change is **not on the live server yet**. After it goes there: 21 made-up logins again, and the home network has to keep its fingerprint in `ww_counts`.
- **2026-12-27, seeing each other, session 1:** the room at Cloudflare and the pass from our login server, see [Part 3](#part-3-seeing-each-other). 41 new tests, and all older ones of the gate, the entrance, the admin page and the release ran again. Also ready: the file for the login at Cloudflare, not used yet. Pushed as a backup, which the owner allows after every session. Not merged, not live, nothing at Cloudflare or Supabase touched.
- **2026-12-27, seeing each other, session 2:** the other whales walk in the town, on the owner's computer only, see [Part 3](#part-3-seeing-each-other). Slowed down 4 times it still shows about 70 to 140 pictures a second with 20 whales; while they arrive, single pictures take up to 0.2 seconds, once 0.6. Not tried on a real phone yet. All tests of the gate, the entrance, the admin page, the art, the town and the release ran again. Pushed as a backup. Not merged, not live, nothing at Cloudflare or Supabase touched.
- **2026-12-27, session 3, what the testers said:** on phones and tablets the text of the entrance, the profile and the sliders is at least 17 pixels high, small links are real buttons, and what a finger has to hit is at least 48 pixels, the zoom buttons 60. For holders with more than 12 whales "Choose your whale" fills the window on a computer; on a phone it always takes the whole screen. The whale you walk with comes first. The pictures: those in sight first, then the next rows (three times what is in sight), 28 at a time instead of 3, from OpenSea's server, because the others refuse whoever asks a lot, and only as big as the card needs (200, 300 or 400 pixels). With 200 whales nobody had asked for before, the first screen was complete after 2 to 4 seconds. Measured on the owner's computer, also at phone size.
- **2026-12-27, about 11:21 to 11:30, going live with the switch OFF** (merge 5d051a5), after the owner's yes. In this order: fingerprint, the second migration, the name `ssow-town`, the room (`npx wrangler@4.177.0 deploy` in `cloudflare/whale-town`), `WORLD_TOWN_URL` at Supabase, the function `whale-world`, the merge. A new workers.dev name needs about five minutes until its certificate is there. Checked: the 626 database objects of the other games are the same, all 213 files are live as rehearsed on both sites, all game pages open without errors, and the room refuses everybody.
- **2026-12-27, the first real meeting:** with "Testers only", the owner on a laptop and a tester on Android Chrome saw each other in the live square. Walking, hiding, leaving and coming back, a door, the phone, and 15 minutes in a row: all OK. Open: on that phone the page is about 980 pixels wide instead of about 400, so all buttons and letters are tiny. That is the width of Chrome's "Desktop site", to be confirmed.
- 27 December, about 12:20: chat, session 1 (at home, nothing live). Seen on the way: when you sign out while pictures of "Choose your whale" are still being looked for, the places of those pictures can stay in the browser. Harmless, to be fixed with session 2 if the owner wants.
- **2026-12-27, chat, session 2 (at home, not live):** keys for the chat on a computer (Enter, C, Escape); mute and report for players; reports, mute, ban and the switch on the admin page; `20261228000000_whale_world_chat.sql`; the orders and the word lists in `worker.js`; the privacy note. Signing out no longer leaves places of pictures behind that were still on their way. On the admin page, something that ends after you went on to another part no longer paints over it. To go live, in this order: the new file for the database, the two word secrets and the room at Cloudflare, the login server, the site. Everything begins with the chat off.
- **2026-12-27, 15:48 to about 16:05, the chat went live with its switch OFF** (merge 50766a9), after the owner's yes. In this order: rehearsal, fingerprint and a private backup of the town's tables, the third migration, the two word secrets and the room, the function `whale-world` (version 5), the merge. Checked: the 626 database objects of the other games are the same, all 214 files are live as rehearsed on both sites, all game pages open without errors, and Whale 2048 plays with its contest running. Several `supabase db query` at the same moment lock each other out: one after the other. From here until the launch only bug fixes.
- **2026-12-27, the way back (tested by the owner; LIVE since that evening, 20:16 Manila, merge 49a92bc):** `way-back.js`, one line in the page of seven games, and a mark in the tab that `world.js` sets at a door and takes away in town. In the middle of poker or pool it asks “Leave the game?”. Whale 2048 is left out on purpose: its page and everything it loads stay the same. Its “Minigames” link leads to the button.
- **2026-12-27, messages while you are away (at home; approved for 28 December after 12:00, once the owner writes “yes, go live”):** JAYPEE wrote while the owner was away from the laptop, and it never came. Why: a quiet line gets closed, and a page nobody looks at didn’t open a new one; a line lost without a word wasn’t noticed at all; and nobody handed over what was said meanwhile. Now the page asks the room every 20 seconds whether it is there (`ping`), also in the background, opens a new line by itself, right away when you come back or the laptop wakes up, and asks what it missed (`missed`). The room gives the last 10 minutes, 30 messages at most, only to those who were in town in the last 30 minutes, nothing from before they came, nothing from muted players. The chat says “You missed these messages:” or “You were away, you may have missed some messages.”, and “No connection. Trying again…” while there is none. One more sentence in the privacy note. Tested with a silently lost line, a hidden tab, a locked phone and a sleeping laptop. **Going live: first the room at Cloudflare, then the site**, because an old room closes the line of a new page.
- **2026-12-27, late evening, the last small keys before the launch (at home):** P for the profile, M for the sound, and the list of all keys in the settings (that button was called “Music and sounds”). After Escape, Enter now goes to the chat or the door and doesn’t open the profile or the settings again. Seen while testing, and repaired: a number typed just before signing out could leave the place of that whale’s picture in the browser. They go live together with the messages while you are away. **From here until the launch only bug fixes.**
- **2026-12-28, night, the security review (at home, nothing live):** two attacks, the second by a fresh agent, and the repairs of both with their tests, see [the security review](#the-security-review-of-seeing-each-other-and-the-chat). Passed. To go live after 09:00, once the owner writes “go”, together with the messages while you are away, the new privacy sentence, the keys and the sign-out repair, in this order: the room at Cloudflare, the login server (no new file for the database), the site. Both switches stay on “Only testers”.
- **2026-12-28, 09:08 to about 09:20, LIVE** (merge 231b09a), after the owner's “go”: the messages while you are away, the new privacy sentence, the keys, the sign-out repair and everything from the security review. In this order: the room at Cloudflare, the function `whale-world` (version 6), the site. Checked: no other function changed, all 215 files are live as rehearsed on both sites, all game pages open without errors, Whale 2048 plays with its contest running, and both switches are on “Only testers”. No existing name looks like a link. Reserving a name never touches players who have it already: they log in and keep it (new test). Next: the 20-minute test with the testers.
- **2026-12-28, the test with the testers: everything between players passed.** Four players on a computer, an iPhone, two Androids and a Mac: walking, chat, a link that was stopped, hiding, coming back after two minutes away, a door and the way back, mute and report. Still to do on the live admin page: the database shows no chat switched off, no report deleted and no new reserved names today. After that “Everybody” is the owner’s decision.
- **2026-12-28, 14:35 to 14:45, THE LAUNCH** (merge 5044712), after the owner's “launch it”: the page `whale-world.html` and the function `whale-world` (version 7), in which “Everybody” can be switched on. The room at Cloudflare and the database didn't change. All 222 files on both sites are as rehearsed, all pages open without errors, Whale 2048 plays. Both switches still stood on “testers” then: the owner presses them on the admin page. The owner makes the post.
- **2026-12-29, night: the indexer stood still** (owners since 27 December 15:11 UTC, staked whales since 26 December 23:19 UTC), so new players passed the check of the code and then had no whales. On the owner's word its lists now count for up to three days. To do when it runs again: ask the owner whether one hour should come back for good.
- **2026-12-29, later that night: the backup for the indexer (at home, NOT live),** see [above](#the-backup-for-the-indexer). The three days and the line "New trades can take longer to show right now." are gone again, because new trades now show at once. Changed: the function `whale-world`, `world/gate.js`, `world/privacy.html`. To go live after 09:00, once the owner writes “go”: first the function, then the site.
- **2026-12-29, 02:13 to 02:19, the backup for the indexer is LIVE** (merge ee6b774, function version 9), on the owner's word. The live server then fetched three lists from Ethereum, the owner's with 18 whales; the five players in town stayed in. To go back: the function and the site of 1194def.
- **2026-12-29, afternoon: emojis and our own mouse pointer (LIVE since 14:20, merge 278314c),** asked for by the owner. Computers only. A button beside Send opens a box with 21 emojis; they are plain text and the room checks them like everything else. The pointer is a whale flipper (design C of three), drawn in `cursor.js`; gold on buttons, links and the three doors; “Use normal cursor” in the settings. Only pages of Whale World change: no database, no function, no room.
- **2026-12-29, afternoon: the plan for the Harbour and fishing** ([Part 5](#part-5-the-harbour-and-fishing)), on the owner’s word. Nothing built.
- **2026-12-31: "Happy New Year 2027!" and the countdown in pixel letters** (`world/letters.js`), asked for by the owner. Drawn like the letters on the houses; one line on a computer, three on a phone. Timing, fireworks and music are unchanged. The size limit in `test-world-town.js` went from 850,000 to 860,000 bytes for it. LIVE since 01:28 on 31 December (a44f371 on main, only the game files and their tests). To go back: revert a44f371.
- **2026-12-31: a soft glow instead of the white line around whales at night** (LIVE since 31 Dec 2026, 11:13, commit 4c602ff), asked for by the owner after a vote in the community. `glow` and `needs` in `whale-art.js`, `paintGlow` in `draw.js`: the darker the whale, the stronger; weaker near a lamp; it comes at sunset and goes at sunrise; never on a whale itself. Speed with 21 whales on a slowed phone is the same as with the line, also during the fireworks.
- **2026-12-31: lines in their own colour, first part** (LIVE since 31 Dec 2026, 11:13, commit 4c602ff), asked for by the owner: nothing we draw for the town has black or near-black lines any more, and no white line round it. `ownLines` in `tools/world-paint.js` turns every line into a darker shade of what it belongs to; `OWN_LINES` in `tools/world-art.js` says which pictures have it: so far the lounge with its steps, the tree and the lamp. The snow on the tree lies in heaps now, it was a white line round the leaves. `tools/test-world-lines.js` fails when a new picture has near-black in it, with a short list of what may stay dark. The rest of the town follows on the owner's word.
- **2026-12-31: lines in their own colour, the whole town** (LIVE since 31 Dec 2026, 11:13, commit 4c602ff), asked for by the owner: every house, thing, bird, boat, wall, the ground and the New Year decorations, by day, lit, in snow and at the party. `families` in `tools/world-paint.js` say which colours belong together. The list of pictures that still had to be done is gone; `MAY_BE_DARK` in `tools/test-world-lines.js` is the short list of what may stay dark, with the reason: iron, the black 8-ball and two shapes in the lit window of the lounge. Snow on trees and bushes lies in heaps, on a net and a trap only on top. Shapes, places, shadows, walls and doors are the same. The glow and the town are separate commits, so either can go live alone. Speed with 21 whales on a slowed phone at the fireworks: the same as what is live.
- **2026-12-31: the numbers of the countdown and the wish have a thin edge** (LIVE since 31 Dec 2026, 11:13, commit 4c602ff), asked for by the owner: one letter pixel of dark brown and one of shadow below it (`cells` in `world/letters.js`), and always as fine as the town, also on phones where it was twice as coarse. A, 3, 4, 5, 6 and 9 are a bit more open. A test looks at every number and at the wish: nothing but a thin edge, and no small squares left over.
