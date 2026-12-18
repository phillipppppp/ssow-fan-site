# Whallion: plan and status

Whallion is a small daily word game for the minigames page. Each prompt is an open category ("Name a fruit"). You type any valid answer within 25 seconds. Rare answers sink your whale deeper; obvious ones barely count.

This file is the plan, the status and the notes for whoever builds the next step. It lives in the repo but is never published: the site build only ships top-level `.html`, `.js` and `.css` files plus `data/` and `images/`. **The answer bank is not in this repo.** It sits in the git-ignored `originals/whallion/` folder (see [The answer bank](#the-answer-bank)).

## Status

| # | Milestone | State |
|---|---|---|
| **Version 1** | released first, before Whale Royale | |
| 1 | This plan, the database setup steps, and 20 sample prompts for review | **Done** (the 20 prompts are on a private review page, not in git) |
| 2 | Daily Dive playable, with the results screen, share text and the minigames card | **Done** (plays a browser demo with 11 throwaway prompts until milestone 3) |
| 3 | The server: answer checking, real rarity, the server timer, the daily leaderboard and 14 days of Daily prompts | **Done** (live on Whale-road; board names have a word filter and a hide flag; a wrong answer keeps the prompt open; 300 Dives a day per network; on release day run `tools/whallion-release-reset.sql`) |
| | **STOP: the owner tests Version 1 before it goes to the live site** | **Released 2026-12-11.** The owner tested it and said to publish. The release reset ran first, so 2026-12-11 is Dive #1. |
| **Version 2** | started 2026-12-11; each milestone is released on its own | |
| A | The bigger bank: 1,079 prompts and 36,904 answers; the Daily pool lasts about 28 days (Daily letter prompts need 30+ answers; growing it to 60+ days is the next bank update); fast or flagged dives no longer count toward rarity; approving can't overwrite a bank answer, and rejected words survive a re-upload. See [The bigger bank](#the-bigger-bank-milestone-a). | **Released 2026-12-11** (11:00 UTC, merge 84b430a). A full backup came first (`originals/whallion/backups/2026-12-11-before-milestone-a/`), the other games' 233 database objects are unchanged, and the live tests passed (49/49, test players deleted). The Daily pool runs to about 2027-01-08; next, grow it back to 60+ days. |
| A2 | Bank update: the Daily pool back to about 66 days with new checked master lists, Ocean first, and the same 30+ answer rule for Daily letter prompts. 1,685 prompts and 75,759 answers. See [Back to 60+ days](#back-to-60-days-bank-update-a2). Data only: no database or page change. | **Released 2026-12-12** with milestone B. The upload used the new letter rules (see [Fewer letter prompts](#fewer-letter-prompts-2026-12-12)): 766 prompts and 66,662 answers live, and the Daily pool lasts about 23 days. |
| B | Unlimited Dive (endless, no repeats; see [Unlimited Dive](#unlimited-dive-version-2-the-endless-plan)), themed packs, Pearls (`pearls.js`) and "Use my whale". See [Build plan for milestone B](#build-plan-for-milestone-b). | **Released 2026-12-12** (14:47–14:53 UTC, merge 41977a4), with the owner's pre-release changes ([Fewer letter prompts](#fewer-letter-prompts-2026-12-12)). A full backup came first (`originals/whallion/backups/2026-12-12-before-milestone-b/`) and a rehearsal on a copy of the live data passed (51/51). The other games' 233 database objects are unchanged, and the public key reaches no Whallion table or function (11 and 26). The live tests passed (Unlimited 17/17, page 49/49) and the test players were deleted. Next: more master lists, so the Daily pool lasts 60+ days again. |
| A3 | Bank update: 253 new checked master lists with no letter (Ocean first; the Crypto pack unchanged), so the Daily pool lasts about 62 days again (788 Daily prompts: 676 General, 112 Ocean), with the letter rules from milestone B. The upload holds 1,268 prompts and 103,523 answers (live now: 766 and 66,662). Data only: no database or page change. | **Released 2026-12-16** (17:10–17:11 UTC, 15 parts). A full backup came first (`originals/whallion/backups/2026-12-16-before-bank-a3/`) and a rehearsal on a copy of the live data passed (44/44). Live after the upload: 1,268 prompts (788 Daily), 103,523 answers, none on a hard letter, none without answers; every answer count and every past Daily date unchanged; today's Daily untouched. The other games' 233 database objects are unchanged, and the public key reaches no Whallion table or function (13 and 34). Counting from Dive #1 (2026-12-11), the Daily runs to about 2027-02-10 before any prompt repeats. |
| C | 1v1 best of 3, the winner screen and the Discord post (removed in milestone D at the owner's request; Recent 1v1s on the page instead). See [Build plan for milestone C](#build-plan-for-milestone-c). | **Released 2026-12-14** (13:43–13:48 UTC, merge 6d3d091), after a review by a separate agent and its fixes. A full backup came first (`originals/whallion/backups/2026-12-14-before-milestone-c/`) and a rehearsal on a copy of the live data passed (11/11). The other games' 233 database objects are unchanged, and the public key reaches no Whallion table or function (13 and 34). A live 1v1 between two test players passed (2–0, 50 Pearls to the winner, nothing posted to Discord) and the test players were deleted. (Milestone D removed the Discord post at the owner's request.) |
| D | The admin page (review logged answers, same-day re-scoring, hide names), sounds with a mute button, and the old small issues. See [Build plan for milestone D](#build-plan-for-milestone-d). | **Released 2026-12-17** (15:57–16:04 UTC, merge dabe32a), after a review by a separate agent and its fixes, and the owner's local test. A full backup came first (`originals/whallion/backups/2026-12-17-before-milestone-d/`) and a rehearsal on a copy of the live data passed (27/27). The Discord post is gone; the 1v1 box shows Recent 1v1s instead. The bank upload widened the Philippines prompts ("Name a famous Filipino" 117 → 519 answers). The other games' 246 database objects are unchanged, and the public key reaches no Whallion table or function (15 and 45). A live test with test players passed and they were deleted; both sites show the new page (21/21). **The admin page stays off until `WHALLION_ADMIN_PASSWORD` is at least 16 characters:** the live function found the secret shorter, so the owner sets it again. |
| E | Speed (the result in about 0.3 s instead of 0.7 s, the next prompt right when the pause ends), a "checking…" line while an answer is checked, "Use my whale" on the home screen, and theme days (Monday Ocean, Wednesday Crypto & Web3, Friday SSoW, Sunday Philippines). See [Build plan for milestone E](#build-plan-for-milestone-e). | **Released 2026-12-18** (13:43–14:05 UTC, merge c33148a), after a review by a separate agent and its fixes, and the owner's local test. A full backup came first (`originals/whallion/backups/2026-12-18-before-milestone-e/`) and a rehearsal on a copy of the live data passed (56/56: the migration, the bank upload in 18 parts, three weeks of theme days, the rollback and the restore). The other games' 246 database objects are unchanged, and the public key reaches no Whallion table or function (15 and 46). A live test with test players passed (31/31: each right answer's reply brings the next prompt, from Tokyo) and they were deleted. Merged with the site's dark mode: E's new lines use its text colours. Today's Daily was made before the release, so the first theme day is Sunday 2026-12-20 (Philippines Day). |

**Where to work (since 2026-12-17):** the main folder is used for Whale Royale, so the `whallion` branch is checked out in its own folder next to it, `../Vibe-Athon-whallion` (a git worktree). Work on Whallion there. The private bank, backups and test copies stay where they were, in the main folder's `originals/whallion/`.

After each milestone: commit, push to the `whallion` branch, and give steps for testing it. Nothing goes to `main` until the owner says "publish it". Deploying the server to Supabase needs the owner's OK first. Since Version 1 is live, a milestone only **adds** to the database (new columns, tables and functions, or a function replaced by one that does everything the old one did) and never breaks the live game. The security parts (the admin page, 1v1) get a separate reviewer before release.

## Decisions already made by the owner

- **Not the main game.** Whale Royale is the site's main game. Whallion gets **only a card on the minigames page**: no homepage banner, no main-menu link.
- **Its own game.** It's inspired only by the idea that rare answers score more. It has its own name, look, wording, prompts and tier names. Never copy another game's design, text or prompts.
- **Server:** the site's existing free Supabase project (Whale-road), like the other games. There's no Vercel database.
- **Answer bank:** private and git-ignored, loaded into the database by a script. The repo is public, so answers in the code could be read on GitHub.
- **Tiers:** Minnow 10, Clownfish 20, Dolphin 35, Orca 50, Blue Whale 75, Whallion 100. Points are meters of depth.
- **A good mix every day** (2026-12-10): a day's 7 prompts are 7 different kinds, never two of the same kind (no two country prompts, no two food prompts).
- **Spelling:** careful typo rules. A near miss shows "Check your spelling?" and the player can try again while the timer runs; it doesn't score 0 straight away.
- **Stay on the prompt** (2026-12-11): a wrong, unlisted or near-miss answer, or a server or connection error, never moves on. The player stays on the same prompt and can try another answer until the 25 seconds run out, with a short message ("Not on our list, try another!", "Connection problem, try again"). Only a right answer or the timer running out moves to the next prompt. Unlisted answers are still logged for review, and only the first right answer scores.
- **Unlisted answers:** they're logged for review. If the owner approves one, it joins the bank, and today's table if the prompt is in today's Daily, so it counts for everyone who gives it after that.
- **Network cap** (2026-12-11): very high, only to protect the free Supabase plan from scripts. A network can start **300** Daily Dives a day; after that, a new start gets "Too many Dives from this network today. Please try again tomorrow." A player who already started can carry on. Normal shared Wi-Fi or mobile data never gets near it. A network with more than 30 is flagged.
- **Pearls:** balanced against Whale Pool's Cue Shop so they don't flood the economy. 1v1 Pearl rewards are limited to a few matches a day. When Whale Pool switches to `pearls.js`, existing balances must carry over exactly.
- **No accounts:** players type a display name. "Use my whale" (version 2) works like the other games: paste a wallet, and the wallet is never stored or shown.
- **SSoW prompts** come only from the real trait data, never invented lore.
- **Daily letter prompts need 30+ answers** (2026-12-11), so they're never too hard or random; smaller letter lists go only to Unlimited and the packs. That leaves about 28 days of Daily instead of 60, and the owner chose to release milestone A with that and grow the bank to 60+ days afterwards with new master lists. The bank update (A2) brings it back to about 66 days with the same rule.
- **Fewer letter prompts** (2026-12-12): at most one "starting with" prompt a Daily (and some days none) and one a dive in Unlimited and the packs; only easy letters with lots of answers, never hard ones like Q, X or Z; on lists of people a first or a last name may start with the letter. A dive with no right answer pays no Pearls. The SSoW pack mixes in Ocean prompts, and the size line shows the whole bank. See [Fewer letter prompts](#fewer-letter-prompts-2026-12-12).
- **Unlimited shares the Daily's lists** (2026-12-12): every master list is a Daily prompt, so with one letter prompt a dive Unlimited had almost nothing to play. The owner chose that Unlimited plays every prompt except the day's own Daily prompts, accepting that someone who plays a lot of Unlimited will often have seen a Daily prompt before.
- **Releasing** (2026-12-11): back up every Whallion table and function first, prove no other game's tables or functions change, and never release within an hour of the 00:00 UTC day change.
- **Family-friendly** prompts and examples; check every fact.

## How it plays (version 1)

**The Daily Dive**
- It has 7 prompts, the same for everyone.
- There's one try per day. The day changes at 00:00 UTC, and the countdown shows the reset in the player's local time ("Next dive in 5:12:09, at 8:00 AM your time").
- Each prompt has 25 seconds, timed by the server. The server sends one prompt at a time, so nobody can see the next one early.
- Each answer becomes depth. The whale dives further with every answer, with bubbles and a splash. The final depth is the sum, from 0 m to 700 m.

**What can happen to an answer**

| The player types | What they see | Points |
|---|---|---|
| A listed answer, or a small typo of exactly one | The answer's tier and depth, then the next prompt | 10 to 100 |
| Something close to an answer, or between two answers ("Nigera": Niger or Nigeria?) | "Check your spelling?" | — |
| A vague word the prompt lists ("Korea", "Dolphin", "Berry") | "Which one?" | — |
| The same text again after a "Check your spelling?" | "Not on our list, try another!" It's logged. | — |
| A known wrong answer on the prompt's `not:` list ("Big Dipper" for a constellation) | "That one doesn't count here, try another!" | — |
| On a letter prompt ("Name an animal starting with K"), an answer that isn't on the list and doesn't start with the letter | "That doesn't start with K, try another!" It's not logged. | — |
| Anything else | "Not on our list, try another!" It's logged for review (once per dive). | — |
| A server or connection error | "Connection problem, try again". Nothing is counted, and the text stays in the box. | — |
| Time runs out without a right answer | "Time's up", then the next prompt | 0 |

Every row marked — keeps the same prompt open and the timer running: the player can try again until the 25 seconds run out. Only the first right answer scores. On the results screen a prompt without a right answer shows "Time's up".

**The results screen**
- For each prompt: your answer, its tier and its depth, plus one rarer answer you could have given (never a hidden one; my call, because it's the fun "oh!" moment). It's one tier up and never above Orca, so Blue Whale and Whallion answers stay secret all day. Otherwise a few throwaway dives could climb to them tier by tier.
- The total depth.
- Your place on today's board.
- Share, which copies a spoiler-free result:

```
Whallion Dive #12 · 412 m
🐠🐬🫧🐳🐟🔱🐬
#TogetherWeWhale
https://ssow-fan-site.vercel.app/whallion.html
```

Each prompt gets one mark: 🐟 Minnow, 🐠 Clownfish, 🐬 Dolphin, 🐳 Orca, 🐋 Blue Whale, 🔱 Whallion (the Trident, a real SSoW Fin trait), and 🫧 for a miss.

**The daily leaderboard**
- It shows today's top 20 and your own place.
- Ties are broken by the rarest single answer, then by the faster total time.
- You name yourself after your first dive, like Whale 2048. Names are 2 to 16 characters, unique regardless of capitals, and the characters `< > & "` aren't allowed. They're always shown as text.
- Dive #1 is release day. Test days are cleared at release.

## Answers and rarity

### Matching an answer

These rules are the same in the browser demo and on the server (`whallion-match.js`, synced into the function by `tools/sync-backend.js`).

1. **Key.** Remove accents, lowercase, turn `&` into "and", drop apostrophes, turn every other non-letter or non-digit into a space, and drop a leading "the", "a" or "an". The last word is made singular (`-ies` → `-y`, `-oes` → `-o`, `-ches/-shes/-xes/-zes/-sses` → drop `-es`, otherwise drop one `-s`, except after `ss`, `us` or `is`). Then remove the spaces. So "the  STRAWBERRIES" and "Strawberry" are the same key.
2. **Exact.** If the key belongs to an answer, alias, `which` word or `not` entry, that's the result.
3. **Typo.** Distance is Damerau-Levenshtein (a swap of two letters counts as one edit). The allowance depends on the length of the listed key: 4 letters or fewer allow none, 5–8 allow 1, 9 or more allow 2.
   - Accept when the closest keys are within their allowance and all belong to **one** entry.
   - Ask **"Check your spelling?"** when the closest keys are within the allowance plus one but don't qualify: too far, or tied between different entries.
4. Otherwise the answer is **unlisted**: logged and scored 0.
5. **Letter prompts** (milestone A). A prompt can have a `letter` ("Name an animal starting with K"). If the result would be unlisted or "Check your spelling?" and the answer doesn't start with that letter, the result is `letter` instead ("That doesn't start with K, try another!"), and nothing is logged. "Starts with" means the first letter, or the first letter after a leading "the", "a" or "an", so "The Gambia" counts for T and for G. A listed answer always counts, because the bank tool checks that every name on a letter prompt starts with its letter.

Tested on the samples:
- Accepted: "Phillipines" → Philippines, "Masachusets" → Massachusetts.
- "Check your spelling?": "Nigera" (Niger or Nigeria), "Iram" (Iran or Iraq), "Lapus" (Lupus, Lepus or Apus).
- "Which one?": "Korea", "Dakota".

### Rarity

Each answer starts with the tier set in the bank. Real answers then take over.

- **Starting shares.** Each tier has an expected share of players: Minnow 20%, Clownfish 8%, Dolphin 3.5%, Orca 1.5%, Blue Whale 0.6%, Whallion 0.2%.
- **The blend.** For an answer given `n` times out of `N` valid answers to its prompt, its share is `(n + K·s₀) / (N + K)`, with `K = 40` and `s₀` its starting tier's share. With few players the starting tier decides; with hundreds, the players do.
- **From share to tier.** Minnow at 12.6% and up, Clownfish 5.3%, Dolphin 2.3%, Orca 0.95%, Blue Whale 0.35%, and Whallion below that. These are the midpoints between the starting shares.
- **Fair Daily scoring.** Everyone in a day's dive is scored with the same table, fixed when the day is created. That day's answers then update the counts for when the prompt comes back in Unlimited, packs or 1v1.
- **Only finished, fair dives count** (milestone A). An answer's `n` grows only when its Daily Dive finishes and isn't flagged (too fast, or a busy network). A database trigger (`wh_count_finished`) adds them at the finish. Version 1 added each answer as it was given, so an abandoned dive, or one flagged as too fast when it finished, had already counted. `tools/whallion-recount.sql` rebuilds every count from the dives once, at release, and is safe to run again.
- **Daily prompts are fresh.** A prompt marked `daily` is never seen in Unlimited before its day. After its day it joins the Unlimited bank, so Unlimited keeps growing.

### Picking each day's prompts

- The first request after 00:00 UTC creates the day. It picks 6 General Knowledge prompts and 1 Ocean & Sea Life prompt from the unused Daily prompts, and stores them.
- **Seven different kinds.** Every prompt has a `kind`, and a day never has two prompts of the same kind. The kinds are:

  | Kind | Covers |
  |---|---|
  | `geography` | Countries, capitals, states, seas, rivers, cities |
  | `food` | Fruit, vegetables, toppings, dishes, drinks |
  | `animals` | Any animal, breeds included, sea life included |
  | `nature` | Plants, trees, flowers, weather |
  | `science` | Elements, the body, inventions |
  | `space` | Constellations, planets and moons |
  | `music` | Instruments, genres |
  | `sports` | Sports and games |
  | `home` | Things in a house, tools, clothes |
  | `people` | Jobs and roles |
  | `words` | Letter and word prompts that aren't about a topic |
  | `culture` | Languages, holidays, currencies |
  | `transport` | Vehicles and ways to travel |

  The packs add `crypto` and `ssow`. The Ocean prompt's kind is usually `animals` or `geography`, so on that day the six others avoid it.
- **How the picker keeps the mix.** It first picks the Ocean prompt, then 6 more kinds, favouring the kinds with the most unused prompts left (weighted at random), then one random unused prompt of each kind. Favouring the fullest kinds stops the pool from ending up as all one kind. If no 7 different kinds are left, it reuses the oldest-used prompts of the missing kinds, and logs a warning.
- Because the day is stored, everyone gets the same dive. Because the pick is random, nobody can work out tomorrow's dive from the code.
- **No letter twice** (milestone A). A day avoids two letter prompts with the same letter, so a dive never has two "…starting with B" prompts. If nothing else is left, it allows it.
- **At most one letter prompt a day** (2026-12-12). About half the days may have one and the rest have none, and the General kinds with the most unused master lists go first. When the pool runs short, the oldest-used prompts come back, still with at most one letter prompt (more only if nothing else is left, which the real bank never reaches).
- **Running out:** if fewer than 7 unused Daily prompts are left, the oldest-used ones are reused and the server logs a warning. Version 1 shipped with 14 days (98 prompts). Milestone A brings the Daily pool to 223 prompts (180 General, 43 Ocean): about 28 days when the picker is played out with all its rules. The target is 60 days: the bank tool refuses a pool under 14 days and warns under 60. Ocean is the tightest part (43), so the next lists should be Ocean ones first. The bank update (A2) makes it 467 prompts (401 General, 66 Ocean), about 66 days; Ocean is still what runs out first. With the one-letter-prompt rule it went live at about 23 days, and bank update A3 brings it to 788 prompts (676 General, 112 Ocean), about 62 days.
- Crypto and SSoW prompts are for their packs only (version 2), because newcomers would score 0 on them. This is my call and is listed on the review page.

### Unlisted answers and same-day approval

- An unlisted answer is stored with its prompt, its key and the raw text. A count per key adds up repeats.
- **Approving one** goes through the server's `accept` step (the admin page in version 2; before that, I run it on request). It adds the answer with a tier.
  - If the prompt is in **today's** Daily, the new answer joins today's fixed table, so it counts for everyone who gives it after that.
  - Since a wrong answer keeps the prompt open (2026-12-11), a dive never stores an unlisted answer, so approving doesn't re-score dives already played. (`wh_accept` still has the re-scoring step; it simply finds nothing to change.)
- **Rejecting one** adds it to the prompt's `not` list, so it's never logged again. Since milestone A that `not` word is marked as coming from review, and re-uploading the bank only replaces the bank's own `not` words, so a rejection is never lost.
- **Approving can't change the bank** (milestone A). `wh_accept` refuses a name that's already a bank answer ("change it in the bank files") and refuses keys that already belong to another answer. Before, approving a name that was in the bank could overwrite its tier and aliases.

## Fair play

- **The timer.** The server starts a prompt's clock when it sends the prompt (`next`) and rejects answers that arrive more than 25 s + 2 s grace later. The 2 s is for slow phone connections (my call).
- **Reloading.** Reloading mid-dive resumes the current prompt with its real time left, never a fresh 25 s.
- **One try per day per browser.** A random key in localStorage identifies the browser, and only its SHA-256 is stored. Clearing the browser gives another try; that's the honest limit of having no accounts.
- **Networks: flagged at 30, capped at 300** (the owner's call, 2026-12-11).
  - Each dive stores a hash of the IP address with a salt that changes every day (the salt is deleted the next day, so the hash can't be traced back later).
  - A network that starts more than **30** Daily Dives in one day gets flagged.
  - At **300** in one day, that network can't start new Daily Dives until 00:00 UTC ("Too many Dives from this network today. Please try again tomorrow."). It's checked before anything is written, and a player who already started carries on. It's only there to stop scripts filling the free plan; it trusts the same forwarded address as the flag, so a script that forges it isn't stopped (the daily cleanup still trims what it leaves).
  - So does a dive where every answer arrives under 0.6 s after its prompt.
  - Flagged dives stay on the board until the owner reviews them (admin page, version 2).
- **Daily cleanup** (the owner asked for it before release, to protect the shared free plan): when a day's row is made, a trigger clears unfinished dives from before yesterday and unnamed players from before yesterday who have no dive left. Finished dives, named players and the rarity counts never change (`supabase/migrations/20261212000000_whallion_cleanup.sql`). It keeps the database small; it doesn't limit how many calls a script makes.
- **Names** are checked and always rendered as text. A name can't be taken twice.
  - **Word filter** (`supabase/functions/whallion/names.ts`): Whale 2048's rule plus a longer list of rude words, in English and Filipino. Some are refused anywhere in a name ("sh1thead", "bigdick"); others only as a word of the name, so "Big Dick" is refused but "Dickens", "Hancock", "Moby Dick" and "Sperm Whale" are fine. Accents, fancy and full-width letters, Cyrillic and Greek look-alikes, look-alike digits and stretched letters ("fuuuck") don't get round it. A name uses one alphabet and no stacked accent marks, and a plain number stays a number ("Whale 455"). It's a simple filter: anything that slips through gets hidden.
  - **Hiding a name** (until the admin page in version 2): in the Supabase dashboard for Whale-road, open **Table Editor → wh_players**, find the name and tick **hidden**. Or in the **SQL Editor**: `update wh_players set hidden = true where name = 'The Name' returning name, hidden;` (capitals don't matter). It should list the name with hidden true; an empty result means no name matched, so copy the name from the board and try again. Set it back to false to show the name again. A hidden player still plays and sees their own place, but nobody else sees the name, it doesn't count in anyone else's place, and it stays hidden if they rename.

## Unlimited Dive (version 2): the endless plan

The owner's plan (2026-12-11). The bigger bank is built ([milestone A](#the-bigger-bank-milestone-a)); the rest is milestone B.

Unlimited Dive should feel endless.

- **A much bigger bank: 1,000+ prompts.**
  - Built from the master lists (countries, capitals, elements, animals, foods and the rest) by making many variations of each one, for example by letter ("Name a country starting with B") or by region ("Name a country in Africa").
  - Every variation gets its own checked answer list, cut from its master list, so no prompt is missing answers or has wrong ones. A variation with too few answers to be fun is dropped.
  - The same rules as today: family-friendly, every fact checked, and the bank stays private in `originals/whallion/`.
- **No repeats.** A player never gets the same prompt again until they've seen most of the bank. Then their list starts over.
- **Unlimited plays every prompt except the day's own Daily prompts** (the owner's choice, 2026-12-12; it was "a Daily prompt joins Unlimited the day after its Daily" until the one-letter-prompt rule left Unlimited almost nothing else). Today's Daily prompts never show, so nobody can look up today's answers.
- **The home screen shows the size of the whole bank**, like "700+ prompts · 66,000+ answers" (rounded down), and counts the prompts the player has answered in Unlimited.

## Pearls (version 2): the economy check

What Pearls are worth today, from `whale-pool-cues.js`:

- **Cue Shop prices:**
  - Rare cues cost 600 (900 for Neon Arcade).
  - Epic cues cost 2,000–2,200.
  - Legendary cues cost 5,000.
  - Buying every cue costs 21,100.
  - A new locker starts with 200.
- **Whale Pool is the only game that pays Pearls so far.** A bot game pays:
  - Easy 40, Normal 90, Hard 180;
  - a loss 10;
  - +50% with no aim lines;
  - +100 for the first win of the day;
  - +150 for a break and run.
- **A regular Whale Pool player** (about four games against Normal a day) earns about **250–400 Pearls a day**.
- **Whale Royale** also plans to pay Pearls, in its milestone 4.

Whallion pays less than Whale Pool, so it adds to the economy without flooding it:

| Source | Pearls | Limit |
|---|---|---|
| Daily Dive | 15 + 1 per 10 m (15–85, about 40 typical) | Once a day |
| Unlimited Dive | 5 + 1 per 25 m (5–33) | Only the first 3 dives each UTC day |
| 1v1 match, finished | Winner 50, loser 10 | The first 3 finished matches per player per UTC day |

- **The most a day can pay** is about 330 Pearls. A typical day pays about 100–130, so a rare cue takes about five days of regular Whallion.
- **Anti-farming:** a 1v1 match pays only when both players played every round, and the daily cap counts every match a player finishes (playing yourself in two browsers still hits the cap).
- **Paying out.** Pearls live in the player's browser (`ssow-pool-locker`). The server says what a dive or match earned and gives it a claim id. The page adds the Pearls once and remembers the claim id, so a reload never pays twice.
- **The shared file.** `pearls.js` (`window.SSoWPearls`) takes over the locker functions from `whale-pool-cues.js`:
  - It uses the same storage key and the same `{ v: 1, pearls, owned, equipped, daily, legend, wallet }` format.
  - Whale Pool keeps its own API and calls `pearls.js` underneath.
  - Whale Royale's milestone 4 uses the same file, so the two branches don't clash.
  - The test copies real lockers (several balances, owned cues, the legend flags, a broken one) and checks that the balance and cues are exactly the same after the switch.

## Server and database

**Where:** the existing Supabase project "Whale-road" (ref `brinxceqiczxanmxvoph`, the one in the public `game-config.js`), next to the other games. It adds one function, `whallion`, and one migration with `wh_*` tables. Nothing else changes.

**Tables.** Row-level security is on and every grant is revoked, as in Whale 2048: only the function, using the service role, can read or write.

| Table | Holds |
|---|---|
| `wh_prompts` | id, pack, kind, use (`daily`, `bank`), the prompt text, its letter on a letter prompt (milestone A), when it was last a Daily |
| `wh_answers` | prompt, the canonical name, aliases, the keys to match, starting tier, hidden, the real count `n`, where it came from (bank or review) |
| `wh_marks` | each prompt's `which` and `not` words, and where each came from (`bank`, or `review` for a rejection; milestone A) |
| `wh_days` | UTC date, dive number, the 7 prompt ids, the day's fixed rarity table |
| `wh_players` | key hash, name, avatar (version 2), created |
| `wh_dives` | player, mode, day, prompts, the current step and when its clock started, the answers (raw, key, result, tier, points, ms, tries), depth, finished, network hash, flagged |
| `wh_unlisted` | prompt, key, an example of the raw text, count, first and last seen, status (new, accepted, rejected) |
| `wh_salt` | today's network salt (one row, replaced daily) |

**Function actions.** Each is a POST with `{ action, key, … }`, where `key` is the browser key.

| Action | What it does |
|---|---|
| `today` | Today's dive number, the reset time, and your finished dive if you've played |
| `start` | Starts (or resumes) your Daily Dive and returns prompt 1 with its deadline |
| `answer` | Takes `{ dive, text }` and returns the outcome. A near miss keeps the prompt open. |
| `next` | Sends the next prompt and starts its clock, or says the dive is done |
| `result` | Your finished dive, with the rarer-answer examples |
| `name` | Sets your board name (once you've finished a dive) |
| `board` | Today's top 20 and your place |
| `accept` / `reject` | Review a logged answer. Only with the admin password in version 2; before that, called by `tools/whallion-bank.js` through the database. |

**Secrets:**
- Version 1 needs none beyond the ones Supabase gives every function.
- Version 2 adds `WHALLION_ADMIN_PASSWORD`. (Nothing is posted to Discord: the owner dropped that on 2026-12-17.)

## Database setup steps

**Version 1: nothing for you to click.** After you OK the deploy in milestone 3, I run these from this PC (the Supabase CLI is already logged in):

1. `node tools/sync-backend.js` copies `whallion-match.js` into the function.
2. Apply `supabase/migrations/<date>_whallion.sql` with `npx supabase@2.119.0 db query --linked --project-ref brinxceqiczxanmxvoph -f <file>`.
3. Load the bank: `node tools/whallion-bank.js sql` writes `originals/whallion/out/bank.sql` (private), applied the same way.
4. `npx supabase@2.119.0 functions deploy whallion --project-ref brinxceqiczxanmxvoph --use-api --no-verify-jwt`.
5. Check with the public key that every `wh_*` table is refused, then run the live tests with Zz test names and delete them afterwards.

### Milestone A release

When the owner says "publish it", in this order (the live game keeps working between every step). Never within an hour of 00:00 UTC (so not from 23:00 to 01:00 UTC): check the time before each step.

0. **Safety first.** Back up every `wh_*` table (every row except the daily salt) and every `wh_*` function, trigger and grant into `originals/whallion/backups/<date>-before-milestone-a/` (private). It holds `rollback-functions.sql` (puts every function back exactly and removes what A adds) and `restore-data.sql` (puts every row back; only for undoing damage). Before using them, a rehearsal on a local copy of the live data checks that both work. Also take a fingerprint of every database object that isn't Whallion's (the other games' tables, columns, constraints, indexes, triggers, policies, grants and functions).
1. Apply `supabase/migrations/20261214000000_whallion_bank_v2.sql` (adds the `letter` and `source` columns, the finish trigger, and the new `wh_bundle`, `wh_new_day`, `wh_accept` and `wh_reject`).
2. Deploy the function. From then on, answers count at the finish, and letter prompts get their message.
3. Upload the bank: `node tools/whallion-bank.js sql`, then apply `originals/whallion/out/bank.sql` (about 5 MB). The upload API refuses a request that big ("413 request entity too large"), so it goes in parts under 1 MB, cut at prompt boundaries, each its own transaction (every statement is safe to run again). Nothing picks a new day before 00:00 UTC, so the minute between parts doesn't matter.
4. Run `tools/whallion-recount.sql` once.
5. Take the fingerprint again: it must match the one from step 0 exactly. Check that every `wh_*` table and function is still closed to the public key, run the live tests with Zz names, and delete them.
6. Merge `whallion` into `main`.

**Version 2: one secret, which you add yourself so I never see it.**

1. Go to supabase.com, sign in and open the project **Whale-road**.
2. In the left menu, open **Edge Functions**, then **Secrets**.
3. **Add new secret:** name `WHALLION_ADMIN_PASSWORD`. For the value, choose a long password you don't use anywhere else, **at least 16 characters** (the admin page stays switched off with a shorter one). Save.
4. Tell me it's there (I check the name only). Functions read new secrets without a redeploy.

**Free plan headroom:**
- The limits are 500 MB of database and 500,000 function calls a month.
- A Daily Dive takes about 17 calls, so the cap allows roughly 29,000 dives a month.
- A dive's stored answers take well under 2 KB.
- The daily keep-alive job (`.github/workflows/keep-alive.yml`) already stops the project from pausing.

## The answer bank

- **Where:** `originals/whallion/bank/*.txt`. The folder is git-ignored, and OneDrive backs it up.
  - `tools/whallion-bank.js check` validates the files.
  - `tools/whallion-bank.js sql` writes the private upload file.
  - The tool itself is public code with no answers in it.
- **Format:** one block per prompt.
  - `== id`, then `pack:`, `kind:`, `use:`, `prompt:` and any number of `note:` lines.
  - Tier lines (`minnow:` … `whallion:`) with answers separated by `;`. Aliases are separated by ` / `, and a leading `!` marks an answer that's accepted but never shown as an example.
  - `which:` for vague words, and `not:` for known wrong answers.
  - `letters:` (milestone A) turns on letter variations and sets their wording, with `{L}` for the letter: `letters: Name an animal starting with {L}`. Without it the wording is the prompt plus " starting with B". `letters: no` turns variations off for a list.
  - `letter:` marks a hand-written letter prompt (`letter: K`). Every name, alias, `which` and `not` word on it must start with K.
  - `people: yes` (2026-12-12) marks a list of people: for its letter, a first or a last name may start with the letter.
  - `combine:` (bank update A2) builds a big list from other lists: `combine: gk-fruit +1; gk-vegetable +2`. It gets every answer of those lists, each that many tiers rarer (a fruit is rarer among all foods than among fruits), capped at Whallion. Its own tier lines win and can add answers. An answer in two lists counts once, at its commoner tier. Only its own `which` and `not` words count, and a combined list can't combine another combined list.
  - `use: source` (bank update A2) marks a list that only feeds `combine:`. It's never played, makes no letter variations, and is left out of the upload, so a live copy is retired.
- **Uploading never deletes counts.** It adds new prompts and answers and updates tiers, aliases and text. A removed answer is marked retired, not deleted, so old dives still read.
- **The checker refuses:**
  - a missing or unknown `kind`;
  - two entries sharing a key;
  - a `which` target that isn't an answer;
  - a `not` word that matches an answer;
  - on a letter prompt, any name or word that doesn't start with its letter;
  - a Daily pool that lasts fewer than 14 days (it plays the day picker out to count; under 60 days is a warning).

  It also lists close pairs (like Zambia and Gambia) for a human to look at.
- **The 20 samples:** 1,894 answers, 16 Daily and 4 for packs. They're in `originals/whallion/bank/samples.txt`. The private review page is built from that file by a scratchpad script.
- **Backups:** zip the `bank` folder into Downloads after every big change (the newest is `whallion-answer-bank-backup-2026-12-11c.zip`, made for the bank update A2).

### The bigger bank (milestone A)

The owner asked for at least 60 days of Daily and 1,000+ prompts in all, made as variations of the master lists, each with a checked answer list, keeping the daily mix.

- **Letter variations.** `tools/whallion-bank.js` cuts each master list by first letter when it uploads: "Name a country in Africa starting with C" gets every country on the Africa list whose name or alias starts with C (after a leading "the", "a" or "an", too). Nothing is typed twice, so every variation's answers are as checked as its master's.
  - The first name that starts with the letter is shown; the master's other names that do become aliases. `which` and `not` words are kept only if they start with the letter.
  - Tiers are worked out again inside the smaller list: each answer's starting share, out of the letter's total. Keeping one letter takes the other answers away, so an answer can get more common but never rarer than on its master list (a long letter list whose shares add up to over 100% keeps the master tiers). Usually a letter's best-known answers become its Minnows.
  - A letter makes a prompt only with 8+ answers, at least 2 of them easy (Minnow to Dolphin on the master, not hidden), and when no more than 30% of its answers start with the letter only through "The", "A" or "An". It's **Daily** when its master is Daily and it has 30+ answers (the owner's rule, so a Daily letter prompt is never too hard or random); otherwise it's **Unlimited only** (and the packs).
  - The id is the master's id plus the letter (`gk-africa-country-c`), so re-uploading updates it in place.
- **The result:** 102 master lists (98 Daily) and 977 letter variations (125 Daily, 852 Unlimited only), so 1,079 prompts and 36,904 answers: 876 General, 186 Ocean, 14 Crypto, 3 SSoW. 99 of the 102 masters have variations; `gk-asia-country` and `ss-hat` have no letter with 8 answers, and `gk-k-animal` is already a letter prompt.
- **The mix stays good.** The picker still takes 7 different kinds a day and favours the fullest kinds, and now also avoids a repeated letter. Played out, the pool lasts about 28 days, mixing broad prompts and letter prompts. (With a 15-answer minimum it was 77 days; the owner chose 30.)
- **Regions.** The bank already has region lists of its own (countries in Africa, the Americas, Asia and Europe), and they get letter variations too. More region cuts of other lists would need a region for every answer, which those lists don't have, so they're left for later.
- **Next: back to 60+ days.** New checked master lists, Ocean first (each new master is a Daily prompt itself, and big ones add 30+ answer letters). Done in the bank update A2, below.

### Back to 60+ days (bank update A2)

The owner's request (2026-12-11): "add new master lists to get the Daily pool back to 60+ days, starting with Ocean, with the same 30+ answers rule for Daily prompts."

- **New master lists**, all checked and family-friendly, in seven new private files (`daily-ocean2.txt`, `daily-geography2.txt`, `daily-science2.txt`, `daily-music2.txt`, `daily-culture2.txt`, `daily-nature2.txt`, `daily-words2.txt`) and `daily-combined.txt`:
  - **Ocean first:** 8 new Ocean lists (one of them combined), with their big letters, took Ocean from 43 to 66 Daily prompts.
  - **General:** 49 new lists, most of them in geography, science, music, culture, nature, food and words. The prompts themselves stay in the private files, so nobody can read the coming Dailies on GitHub.
  - **Combined lists** (`combine:`) join related lists into one broad prompt, such as any animal or any science word. Their letters are big enough to be Daily: every Daily letter of the science word list has 31 to 146 answers.
- **The result:** 158 master lists (154 Daily, 15 of them combined) and 1,527 letter variations (313 Daily, 1,214 Unlimited only), so 1,685 prompts and 75,759 answers: 1,424 General, 244 Ocean, 14 Crypto, 3 SSoW. The Daily pool is 467 prompts (401 General, 66 Ocean). Played out with all the picker's rules, it lasts about 66 days; Ocean runs out first.
- **Daily kinds:** animals 51, culture 63, food 33, geography 39, home 46, music 36, nature 21, people 37, science 34, space 15, sports 22, transport 39, words 31.
- **Calls made while building it:**
  - `gk-k-animal` ("Name an animal that starts with K", 66 answers) became a source list: the new "Name an animal starting with K" letter of the combined animal list has 92 answers and replaces it. It still feeds the combined animal list.
  - The combined space list keeps spacecraft out, because its prompt's note says spacecraft don't count.
  - Myth lists leave out the gods of religions people practise today.
  - Video games rated for adults are accepted but hidden, so they're never shown as examples. A capital that isn't official yet is hidden too.
  - Drink lists have no alcohol.
- **Variety:** a big combined list makes many Daily letters (up to 18 from one list). The picker never takes two of one kind or two of one letter in a day, so a dive still mixes.
- **Release:** data only (the upload file, in parts under 0.9 MB), with the same rules: back up, prove the other games' objects don't change, and keep clear of 00:00 UTC.

### Fewer letter prompts (2026-12-12)

The owner's request (2026-12-12), in short: a dive with no right answer pays no Pearls; far fewer "starting with" prompts, because they came up almost every dive; people lists accept a first or a last name on the letter; the SSoW pack mixes in Ocean prompts so it doesn't repeat after two dives; the size line shows the whole bank.

- **The Daily:** at most one letter prompt a day, and on about half the days none (`wh_new_day` in `supabase/migrations/20261216000000_whallion_letters.sql`).
- **Unlimited and the packs:** at most one letter prompt a dive (`wh_run_start`).
- **Easy letters only.** Letter variations are made only for A B C D E F G H K L M N P R S T W, never I J O Q U V X Y Z, and the bank tool refuses a hand-written letter prompt on a hard letter. A letter prompt needs 20+ answers to be in Unlimited (it was 8+) and 30+ to be a Daily prompt.
- **People lists** (`people: yes` in the bank files, `names` in the database, 156 prompts): a name counts for the letter if its first or its last name starts with it ("Jr" and numerals like "III" don't count as a last name). A person on the list never gets "That doesn't start with…" for the letter, and the letter variations keep everyone whose first or last name fits.
- **Shared lists.** See the owner's decision above: Unlimited plays every prompt but the day's own Daily prompts.
- **Crypto and SSoW runs** are 3 prompts of the pack filled up with 4 Ocean prompts (SSoW) or 4 General prompts (Crypto, my call: the same fix for the same problem). If the fill-up pack runs short, the pack fills the rest. The SSoW pack's 9 prompts now last 3 dives before one comes back.
- **The size line** counts the whole bank: every prompt not retired, and its answers.
- **No right answer, no Pearls.** A Daily or Unlimited dive without one right answer pays nothing, and doesn't use up one of the day's 3 paying Unlimited dives.
- **A speed fix found on the way.** The run bundle worked out each prompt's live rarity table again for every answer, which took over a minute on the biggest lists (letter prompts were small, so it never showed before). It now works each table out once: about 0.2 s locally for the 7 biggest lists together.
- **The result:** 766 prompts and 66,728 answers: 172 master lists and 594 letter variations; 491 Daily prompts (424 General, 67 Ocean). About 960 letter prompts on hard letters or with fewer than 20 answers are retired by the upload. The size line shows "700+ prompts · 66,000+ answers".
- **The Daily pool lasts about 23 days** (into early January 2027): with one letter prompt a day at most, the master lists are what run out. Then the oldest prompts come back. The next bank update adds master lists.

## Files

**Version 1**
- `whallion.html`, `whallion.css`: the page. It reuses `base.css` (comic look, fonts, nav, footer) and `arcade.css` (name field).
- `whallion.js`: the screens and flow (home, dive, results, name, board), using a *source* object (below).
- `whallion-dive.js`: the dive scene (sea column, whale, bubbles, splash, depth marks), drawn on one canvas.
- `whallion-match.js`: the matcher (`window.WhallionMatch` / `globalThis.WhallionMatch`).
- `whallion-demo.js`: milestone 2 only. A small throwaway demo bank of prompts that will never be in the real game, plus a local source. It's deleted in milestone 3.
- `images/games/whallion.webp` and a card in `minigames.html`. The card's line shows today's deepest dive through `minigames.js` (`data-game-top="whallion"`).
- `supabase/migrations/<date>_whallion.sql`, `supabase/functions/whallion/handler.ts` and `index.ts`, `[functions.whallion]` in `supabase/config.toml`, `whallion-match.js` added to `tools/sync-backend.js`.
- `tools/dev-whallion.ts`: a local stand-in using Deno and PGlite on port 8790. The page uses it with `?backend=local`.
- `tools/whallion-bank.js`: checks the bank and writes the SQL.

**Version 2 adds** `pearls.js`, the shared "your whale" panel on the page, `whallion-admin.html` (unlisted and password-protected) and the 1v1 screens.

---

## Build plan for version 1

> **For agentic workers:** use superpowers:executing-plans to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking. The owner's workflow: one milestone at a time, commit and push to `whallion`, then preview test steps.

**Goal:** a playable Daily Dive with server-checked answers, real rarity, a server timer and a daily leaderboard, ready for the owner to test.

**Architecture:**
- A static page drives the dive through a *source* object.
  - In milestone 2 the source is a local demo.
  - In milestone 3 it's the `whallion` Supabase function, which keeps the bank, the clock and the scores.
- The matcher is one file shared by both, kept identical by `tools/sync-backend.js`.

**Tech stack:**
- Plain JS IIFEs on `window.*` (like the other games), the comic CSS in `base.css`, and canvas for the scene.
- Deno edge function with supabase-js 2.117.2 and Postgres.
- Tests in Node and Deno with PGlite, plus puppeteer with installed Edge.

**Spec:** this file, sections above.

### Global constraints

- 25 s per prompt, plus 2 s server grace. 7 prompts per Daily Dive. The day changes at 00:00 UTC.
- Tier names and points are exactly: Minnow 10, Clownfish 20, Dolphin 35, Orca 50, Blue Whale 75, Whallion 100.
- The page must work on a 360 px wide phone, with the on-screen keyboard open, without sideways scrolling.
- Player names and any text from the server are set with `textContent`, never `innerHTML`.
- No answer list ever ships to the browser. The demo bank in milestone 2 has throwaway prompts only.
- Never commit anything in `originals/`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

### Review focus

1. **A slow phone connection mid-answer.** An answer sent at 24.5 s that arrives at 26.3 s still counts. A reload mid-dive resumes with the real time left.
2. **The on-screen keyboard.** On a phone, the prompt, timer and input stay visible above the keyboard, and the page doesn't jump when it opens.
3. **Two tabs, one day.** A second tab resumes the same dive. It never starts a second try.
4. **Midnight UTC during a dive.** The dive stays on the day it started, and its results go on that day's board.
5. **Odd names.** Upper and lower case duplicates, emoji, `<b>` and very long text are refused or shown safely, and the board renders them as text.

### Task 1 (M2): the matcher

**Files:** create `whallion-match.js`. Tests go in the scratchpad (`whallion/match-test.js`), like the other games.

**Interfaces, produced:**
- `WhallionMatch.TIERS`: `[{ name, points, mark }] × 6`, in tier order.
- `WhallionMatch.key(text: string) → string`
- `WhallionMatch.index(prompt: { answers: { id, name, aliases: string[] }[], which: string[], not: string[] }) → Index`
- `WhallionMatch.match(index, text) → { kind: 'answer'|'spell'|'which'|'not'|'unlisted'|'blank', id?: number, typo?: number }`

The algorithm is in [Matching an answer](#matching-an-answer). The scratchpad prototype `whallion/match.js` is the reference.

- [ ] **Write the failing tests.** Each line is an input → the expected outcome:

| Test | Input → expected |
|---|---|
| `key` | `key('the  STRAWBERRIES') === key('Strawberry')`; `key('Côte d’Ivoire') === 'cotedivoire'` |
| plurals | `Mangoes` → Mango; `Glasses` → `glass` |
| typo accepted | `Phillipines` → Philippines (typo 2); `Veitnam` → Vietnam (typo 1) |
| spelling | `Nigera` → `spell`; `Iram` → `spell` |
| which | `Korea` → `which` |
| not | `Big Dipper` → `not` |
| blank | `'   '` → `blank` |
| unlisted | `Fe` (elements) → `unlisted` |
| short keys | `Pech` → Peach (allowed by the 5-letter key); `Pea` never matches `Peach` |

- [ ] **Run them and see them fail:** `node whallion/match-test.js` reports `whallion-match.js` missing.
- [ ] **Implement** `whallion-match.js`, working in both the browser and Deno (`(typeof window !== 'undefined' ? window : globalThis).WhallionMatch = …`).
- [ ] **Run the tests and the sample bank checker:** all pass, and `check.js` still reports 0 problems.
- [ ] **Commit:** "Whallion: the answer matcher".

### Task 2 (M2): the dive source and the demo

**Files:** create `whallion-demo.js`.

**Interfaces, produced:** the source is used by `whallion.js`. All calls return promises, and times are server epoch ms plus `now` for clock offset.
- `source.today() → { number, day, resetsAt, now, played: Result|null }`
- `source.start() → { dive, step: 0, total: 7, prompt: { text }, endsAt, depth, now }`. A second call the same day resumes.
- `source.answer(dive, text) → { kind, final: boolean, tier?, points?, name?, depth }`. `final` is true only for a right answer or a late one; every other kind keeps the prompt open (2026-12-11).
- `source.next(dive, step) → { step, prompt: { text }, endsAt, depth, now } | { done: true }`. It moves on only from `step`, the prompt the page is showing, so a repeated or retried call never skips a prompt.
- `source.result(dive) → Result`, where `Result = { number, depth, answers: [{ prompt, said, kind, tier, points, name, ms, rarer }], place?: number }`

- [ ] **Failing test:** `demo-test.js` checks that the demo day's 7 prompts are 7 different kinds, then plays a full demo dive with fake time. The total equals the sum of points, a second `start()` resumes (review focus 3), and an answer after `endsAt + 2000` is `late` with 0 points.
- [ ] **Implement:**
  - About 10 throwaway prompts (e.g. "Name something in a lunchbox"), never used in the real bank.
  - The day number counts from the first visit in this browser.
  - The clock uses `Date.now()`.
- [ ] **Run the test and see it pass. Commit.**

### Task 3 (M2): the page

**Files:** create `whallion.html`, `whallion.css`, `whallion.js` and `whallion-dive.js`.

**Interfaces, consumed:** source (Task 2) and `WhallionMatch.TIERS`.

**Screens:**
- **Home:** dive number, countdown in local time, Play. If you've already played, your result and the countdown instead.
- **Dive:** prompt, timer ring, big input, submit, the outcome splash. "Check your spelling?" and "Which one?" keep the input and focus.
- **Results:** as in [How it plays](#how-it-plays-version-1), with the share text from `shareText(result) → string`.

The scene shows a sea column that darkens with depth, our pfp whale sinking by each answer's meters, bubbles, and a splash on each answer. Motion stops under `prefers-reduced-motion`. On phones the scene shrinks to a strip above the prompt while the keyboard is open (`visualViewport`).

- [ ] **Failing browser test** (`whallion/ui.js`, puppeteer with Edge, desktop and a 390×844 phone):
  - a full dive by keyboard and by tapping;
  - `spell` then a fixed answer within the timer;
  - the timer running out shows "Time's up";
  - the results show 7 rows, and the share text matches `/^Whallion Dive #\d+ · \d+ m\n\S+\n#TogetherWeWhale\n/u` with exactly 7 marks;
  - no sideways scroll;
  - the input stays inside `visualViewport` when it shrinks to 60% (review focus 2).
- [ ] **Implement** the page with the site's comic look: ink outlines, cream panels, turquoise sea, gold buttons.
- [ ] **Run the UI test on the dev files and on the minified `_site` build** (`NODE_PATH=scratchpad/esb/node_modules node tools/build.js`).
- [ ] **Commit.**

### Task 4 (M2): the minigames card

**Files:** modify `minigames.html` (a new card before "More soon") and create `images/games/whallion.webp` (rendered from the page, like the other covers).

- [ ] Add the card: title "Whallion", "by @deeznuts.ron", and the line "Daily dive · rare answers sink deeper".
- [ ] Check that the hub loads with no errors on desktop and phone and that the card links to `whallion.html`.
- [ ] **Commit and push** `whallion`. Give the preview test steps. **End of milestone 2.**

### Task 5 (M3): the database

**Files:** create `supabase/migrations/<date>_whallion.sql`.

**Interfaces, produced:**
- The tables in [Server and database](#server-and-database).
- `wh_answer_tier(share numeric) → smallint`
- `wh_new_day(day date) → wh_days row`: idempotent, picks the prompts and fixes the table.
- `wh_accept(prompt text, name text, aliases text[], tier smallint) → integer`: the number of dives re-scored today.

All of these are callable by the service role only.

- [ ] **Failing tests in `server-test.ts`** (Deno and PGlite):
  - the anonymous role is refused on every `wh_*` table and function;
  - `wh_new_day` returns the same prompts twice and never reuses an unused-pool prompt;
  - every day has 7 different kinds, over 14 simulated days of a 98-prompt pool;
  - `wh_accept` re-scores today's matching dives and leaves yesterday's alone.
- [ ] **Implement the migration** and run it with PGlite.
- [ ] **Commit.**

### Task 6 (M3): the function

**Files:**
- Create `supabase/functions/whallion/handler.ts` (`createHandler(db, deps: { now?, random? })`) and `index.ts`.
- Modify `supabase/config.toml` (`[functions.whallion] verify_jwt = false`) and `tools/sync-backend.js` (add `whallion-match.js`).
- Create `tools/dev-whallion.ts` (port 8790).

**Interfaces, produced:** the actions table above, with the same shapes as the Task 2 source.

- [ ] **Failing tests in `server-test.ts`:**
  - **timer:** an answer at 26.9 s counts, one at 27.1 s is late;
  - **resume:** a reload resumes with the real time left;
  - a second tab resumes the same dive (review focus 3);
  - a dive started at 23:59:50 UTC stays on its day (review focus 4);
  - `spell` keeps the prompt open, and repeating the same text makes it final;
  - an unlisted answer is logged, and repeats add to its count;
  - the board orders by depth, then the rarest single answer, then the faster total time;
  - names: duplicates in any case, `<b>`, 17 characters and emoji-only are all refused, and `Zz Test` is allowed (review focus 5);
  - the network flag appears on the 31st dive, and nothing is blocked.
- [ ] **Implement the handler**, with the matcher imported from `_shared`.
- [ ] **Run the tests and see them pass. Commit.**

### Task 7 (M3): the bank tool and 14 days of prompts

**Files:**
- Create `tools/whallion-bank.js` (`check`, `sql`), moving the scratchpad parser and checker there.
- Add at least 98 Daily prompts to `originals/whallion/bank/*.txt` (private, never committed). These are the reviewed samples plus new ones, split about 84 General Knowledge and 14 Ocean & Sea Life, spread over at least 10 kinds with no kind more than 15% of the pool, so 14 days of 7 different kinds always fit.

- [ ] **Failing test:** `node tools/whallion-bank.js check` reports 0 problems on the samples, and exits 1 on a small broken file (duplicate key, missing tier).
- [ ] **Implement the tool.** `sql` writes `originals/whallion/out/bank.sql` as upserts that never delete counts.
- [ ] **Write the 14 days of prompts and fact-check them.** Every prompt needs many answers; family-friendly.
- [ ] **Commit the tool only.**

### Task 8 (M3): the page on the server, and going live for testing

**Files:**
- Modify `whallion.js` (a server source when `WHALE_ROAD_CONFIG.supabaseUrl` is set, `?backend=local` for the dev server) and `minigames.js` (the #1 line).
- Delete `whallion-demo.js`.

- [ ] **The UI test** from Task 3 passes against `tools/dev-whallion.ts`, plus the name and board flow.
- [ ] **Ask the owner** before deploying. Then follow [Database setup steps](#database-setup-steps), steps 1–5.
- [ ] **Run the live UI test** on the preview build, served locally against the live function. Delete the Zz test data afterwards.
- [ ] **Commit, push** `whallion`, and give the preview test steps. **STOP: version 1 is ready for the owner to test.**

## Build plan for milestone B

> **For agentic workers:** use superpowers:executing-plans to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking. The owner's workflow: commit and push to `whallion`, test each part on the preview, merge to main only when the owner says "publish it".

**Goal:** Unlimited Dive with themed packs, Pearls through a shared `pearls.js`, and "Use my whale" on the board.

**Architecture:** Unlimited dives live in their own new table (`wh_runs`), so the Daily's tables, functions and board stay exactly as they are. The `whallion` function gets new actions next to the Daily ones and shares the answer checking. Pearls stay in the browser (`ssow-pool-locker`); the server works out what a dive earned and gives it a claim id, so a reload never pays twice.

**Spec:** the owner's Version 2 request (2026-12-11), [Unlimited Dive](#unlimited-dive-version-2-the-endless-plan) and [Pearls](#pearls-version-2-the-economy-check) above.

### What it does (the owner's asks, then my calls)

- **Unlimited Dive.** Play as many dives as you like: 7 prompts, 25 s each, the same answer rules and depths as the Daily.
  - **The pool:** every Unlimited-only prompt, plus every Daily prompt the day after its Daily. A Daily prompt is never seen in Unlimited before or on its day.
  - **No repeats:** each prompt a player is shown is remembered. When fewer than 7 unseen prompts are left in what they chose, or they've seen 90% of it, their list for it starts over. (90% is my reading of "most of the bank".) As built: a dive takes every prompt still unseen first, and only then refills from the restarted list, so nothing repeats early.
  - **The mix:** a dive takes 7 different kinds where it can, then different master lists, like the Daily.
  - **Rarity:** an answer scores at the prompt's tier table as it stands now (its live counts, the same table the Daily uses), so a prompt that has had a Daily keeps the depths its players gave it. Unlimited answers never change the rarity counts and never go on the Daily board (my call: farming Unlimited mustn't move the Daily). There's no Unlimited board, because nobody asked for one.
  - **Unlisted answers** are logged for review like the Daily's.
  - **Limits:** a network can start 600 Unlimited dives a UTC day (my call, to protect the free plan, like the Daily's 300).
  - **Reloading** resumes the dive with its real time left. An Unlimited dive left untouched for 10 minutes is closed as left (no Pearls) when the player starts the next one, and starting a different pack closes the one that's going.
- **The home screen** shows the size of what Unlimited can play today, rounded down ("1,600+ prompts · 75,000+ answers": prompts to the hundred, answers to the thousand), and "You've answered N prompts in Unlimited" (prompts with a right answer).
- **Packs:** Mixed (General and Ocean, the default), General, Ocean & Sea Life, Crypto & Web3, SSoW. Crypto and SSoW are only in their packs, because newcomers would score 0 on them.
  - **SSoW:** only the collection's real traits (the trait list Whale Royale built from the metadata). One list per trait type, with tiers from how many of the 10,000 whales wear each, a combined "any trait" list, and their letters. Rude trait names are accepted but hidden.
  - **Crypto & Web3:** new checked lists of things, not people or prices, so they stay true.
  - A pack needs 35+ prompts to give 5 dives before a repeat. If the real traits can't reach that, SSoW repeats sooner (its list just starts over). As built, the real traits give the SSoW pack 16 prompts (5 trait types, a combined list and its letters), so it starts over after about 2 dives.
- **Pearls**, with the numbers above: the Daily pays 15 + 1 per 10 m once a day; Unlimited pays 5 + 1 per 25 m for the first 3 finished dives each UTC day. A flagged dive (too fast) pays nothing.
  - The server records each payout (`wh_claims`, one per dive) the moment the dive finishes, so the daily cap counts dives whose results were never opened, and sends `{ pearls, claim }` with the result. The page adds them once through `SSoWPearls.claim(id, amount)`, which remembers paid claim ids under their own key (`ssow-pearl-claims`), so the locker's format doesn't change.
  - The home and result screens show the balance, with a link to Whale Pool's Cue Shop (whose text now says Whallion dives earn Pearls too).
  - **`pearls.js`** (`window.SSoWPearls`): `load()`, `save(L)`, `balance()`, `add(n)`, `claim(id, n)`. It owns the locker (`ssow-pool-locker`, `{ v: 1, pearls, owned, equipped, daily, legend, wallet }`, 200 welcome Pearls). `whale-pool-cues.js` keeps its API and calls it underneath.
- **"Use my whale"**: the name screen gets the shared panel (`poker-avatar.js`, the same markup as Whale 2048). Saving the name also sends the chosen whale (`{ kind: 'og', id }` or `{ kind: 'alt', v }`). The server checks it and looks up the OG picture from OpenSea with the project's existing `OPENSEA_API_KEY` secret (no new secret; the key never reaches the browser). The board shows each player's picture. The wallet never reaches Whallion's server.

### Global constraints

- The database: only add. New `wh_*` tables, columns and functions; nothing another game uses changes, and the Daily's own functions stay as they are. RLS on and every grant revoked on each new table.
- Release rules: back up every `wh_*` table and function first, fingerprint the other games' objects before and after, never between 23:00 and 01:00 UTC, and only after the owner says "publish it".
- The bank stays private in `originals/whallion/`; the public code and this plan hold no answers.
- Family-friendly, every fact checked; SSoW prompts only from real trait data.
- Test data uses Zz names and is deleted afterwards.

### Review focus

1. Two tabs start an Unlimited dive at once: one dive, both tabs play it.
2. A reload, a second tab or a replayed request claims Pearls again: paid once.
3. Unlimited never shows a prompt on or before its Daily day.
4. Whale Pool lockers with missing fields, old values or broken JSON behave exactly as before the switch.
5. A pack with fewer than 7 unseen prompts left still gives a full dive; OpenSea being down still saves the name, with a pfp.

### Task B1: the packs' prompts (private bank)

- [ ] SSoW lists from the real trait list (per type, counts for tiers, rude names hidden), and a combined list; Crypto & Web3 lists, fact-checked.
- [ ] `node tools/whallion-bank.js check --pool`: 0 problems, the Daily pool still 60+ days; print each pack's size.
- [ ] Back up the bank zip; ledger the counts.

### Task B2: `pearls.js` and Whale Pool on it

- [ ] **Test first** (`whallion/pearls-test.js`): load real-shaped lockers (several balances, owned and equipped cues, legend flags, missing fields, a wrong `v`, broken JSON, none) through the old `whale-pool-cues.js` and the new one, then buy, equip and award. The stored locker and every return value are identical. `claim` pays once per id.
- [ ] Write `pearls.js`; switch `whale-pool-cues.js` to it; add the script to `whale-pool.html` before the cues.
- [ ] Commit.

### Task B3: the database (`supabase/migrations/20261215000000_whallion_unlimited.sql`)

- [ ] **Tests first** in `whallion/db-test.ts` (local database): the pool leaves out today's and future Daily prompts; picking never repeats until the 90% reset; one unfinished run per player; runs never touch `wh_answers.n` or `wh_dives`; claims are unique per dive and the Unlimited cap is 3 a day; the cleanup clears old unfinished runs.
- [ ] New: `wh_runs`, `wh_seen`, `wh_claims`; `wh_players.avatar`, `.image`, `.answered`; functions `wh_pool_size`, `wh_run_start`, `wh_run_bundle`, `wh_save_run`, `wh_claim`, `wh_set_avatar`, and a second cleanup trigger for runs.
- [ ] Commit.

### Task B4: the function

- [ ] **Tests first** in `whallion/server-test.ts`: `today` gains the size, your Unlimited count and your Pearls left today; new actions `run` (`{ pack }`), `run_answer`, `run_next`, `run_result`; Daily `result` gains `{ pearls, claim }`; `name` takes an avatar; `board` rows gain a picture; the network limit for runs; bad packs and avatars are refused.
- [ ] Implement in `handler.ts`, sharing the Daily's answer checking; `tools/dev-whallion.ts` serves it locally.
- [ ] Commit.

### Task B5: the page

- [ ] **UI test** (`whallion/ui.js`, desktop and phone): the home size line and pack picker; a full Unlimited dive and "Dive again"; Pearls added once (reload the result); the whale panel on the name screen; pictures on the board.
- [ ] Implement in `whallion.html`, `whallion.js`, `whallion-dive.js`, `whallion.css`.
- [ ] Commit, push, and give the owner preview test steps. **STOP: the owner tests milestone B before release.**

## Build plan for milestone C

> **For agentic workers:** use superpowers:executing-plans to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking. The owner's workflow: commit and push to `whallion`, test each part on the preview, merge to main only when the owner says "publish it". A separate reviewer checks the security parts before release.

**Goal:** a 1v1 best of 3 ("Challenge a friend"), with a winner screen, a share card, Pearls for a few matches a day and the result posted to Discord.

**Architecture:** a 1v1 lives in two new tables: `wh_duels` (the two players, the 21 prompts, the 48 hours, the result) and `wh_duel_rounds` (one row per player per round, the same columns as an Unlimited run). The function's new `duel_*` actions reuse the run machinery for each round (the clock, the answer checking, the live tier tables), so the Daily and Unlimited don't change. Nothing in the database changes for the other modes except two widenings: `wh_claims` and `wh_claim` also accept the source `duel`.

**Spec:** the owner's first Whallion request (2026-12-10, the 1v1 part), the Version 2 request (milestone C), and [Pearls](#pearls-version-2-the-economy-check) above.

### What it does (the owner's asks, then my calls)

- **Challenge a friend.** "Challenge a friend" on the home screen makes a challenge and its link (`whallion.html?duel=<id>`), with a Copy and a Share button. The first other player to open the link and press Accept becomes the opponent. The link's id is a random UUID, so nobody can guess one.
  - **Names:** a 1v1 shows both names, so you need a board name to make or accept a challenge. If you have none yet, the challenge and accept forms ask for one (the same rules and word filter as the board). My call: the board's "finish a dive first" rule doesn't apply here.
  - **Limits (my calls, to protect the free plan):** a player can have 5 open challenges that nobody has accepted, and a network can make 100 challenges a UTC day.
- **The same prompts for both.** A 1v1 picks its 21 prompts when it's made: 3 rounds of 7, from General and Ocean (the Mixed pack), never that day's Daily prompts, no prompt twice in a 1v1. Each round has 7 different kinds where it can and at most one letter prompt, like the Daily.
- **Anytime mode.** Each player plays their rounds when they're free: 7 prompts, 25 s each, the same answer rules and depths as Unlimited (each prompt's live tier table; 1v1 answers never change the rarity counts). A player can play rounds 1 and 2 back to back, even before the friend accepts. Round 3 opens only when both have played rounds 1 and 2 and it's 1–1 (my call: so nobody plays a round that turns out not to count). Leaving mid-round and coming back carries on (a prompt whose clock ran out counts as no answer).
- **Hidden answers.** Your opponent's answers and depth for a round show only once you've both finished that round. Before that you only see that they've played it. You see their right answers by the list's name and their misses as a miss, never the text they typed (my call: what someone types is never shown to anyone else).
- **Winning.** The deeper dive wins the round, and the first to win 2 rounds wins. Tie-breaks: the rarest single answer (the lower share of players), then the faster total time, then (my call, so there's never a draw) whoever finished the round first.
- **48 hours.** A 1v1 ends 48 hours after it's made. A round can't start after that; a round already going gets 5 more minutes. Then (my calls): nobody accepted → it just expires; a round only one player finished counts as won by that player; if that gives someone 2 wins they win "on time", otherwise it ends with no winner. A win on time pays no Pearls and isn't posted.
- **The winner screen** shows both whales (each player's board picture, from "Use my whale", or the pfp), both names, the score and every round's depths, and a share card: "Deez beat Doc 2–1 in Whallion 🐋" with the link, shared or copied like the Daily's.
- **Your 1v1s** on the home screen: your open and recent 1v1s, with "Your turn", "Waiting for Doc" or the result, so a lost link doesn't lose a match.
- **Pearls:** winner 50, loser 10, for the first 3 finished 1v1s per player per UTC day, only when both players played every round. A player with no right answer in the whole 1v1, or a round answered inhumanly fast, gets nothing (the Daily's and Unlimited's rules). Claims are made for both players the moment it ends (`wh_claims`, source `duel`), so the cap counts 1v1s whose result was never opened, and playing yourself in two browsers still hits it.
- **Discord** (removed in milestone D, 2026-12-17, at the owner's request: no secret is needed or read; see Task D7). When a 1v1 ends with both players having played every round, the function posts "🐋 **Deez** beat **Doc** 2–1 in Whallion (412–380 m, 210–455 m, 390–300 m)" and the game's link to the `WHALLION_DISCORD_WEBHOOK` secret, with mentions switched off (`allowed_mentions: { parse: [] }`) and names escaped so they can't format the message. Each 1v1 posts once, even if both players finish at the same moment. My calls: a hidden name shows as "A whale"; at most 20 posts an hour (so a script can't flood the channel); nothing is posted if the secret isn't set or isn't a Discord webhook address; the address is never logged or sent to a browser. How to add the secret: [Version 2: two secrets](#milestone-a-release) above, steps 4–6.
- **Ready for a live mode later:** `wh_duels.mode` is `anytime` for now, and the round logic doesn't assume the players play at different times.

### Global constraints

- The database: only add. New `wh_*` tables, columns and functions; nothing another game uses changes. `wh_claims`' source check and `wh_claim` only widen (they still take everything they took before). RLS on and every grant revoked on each new table; every `wh_*` function only for the service role.
- Release rules: back up every `wh_*` table and function first, fingerprint the other games' objects before and after, never between 23:00 and 01:00 UTC, and only after the owner says "publish it".
- The bank stays private; the public code and this plan hold no answers. Code comments use made-up names.
- Test data uses Zz names and is deleted afterwards.

### Review focus

1. Your opponent's answers or depth for a round reach you before you've finished that round (any action, any field, an expired or ended 1v1 included).
2. A third browser with the link joins a taken 1v1, plays a round, or sees answers; the host joins their own challenge.
3. Pearls paid twice for one 1v1 (a reload, the other player, two tabs), past the cap, or when someone didn't play every round; one player's claim id reaching the other.
4. A 1v1 posted twice when both finish at once; a name that mentions or formats; the webhook address in a reply or a log.
5. A round started after the 48 hours, a round played twice, round 3 played when it isn't needed, or two settlements giving different winners.

### Task C1: the database (`supabase/migrations/20261217000000_whallion_duels.sql`)

- [ ] **Tests first** in `whallion/db-c-test.ts` (PGlite, every real migration): the new tables are closed to anon and authenticated, and every new function too; `wh_duel_new` picks 21 different prompts from General and Ocean, never today's Daily, 7 kinds a round where it can, at most one letter prompt a round; the open-challenge and network limits; `wh_duel_join` takes the first other player only, never the host, never after 48 hours; `wh_round_open` makes one row per player and round (two tabs: one row) with that round's 7 prompts; `wh_save_round` saves only on the right version, logs unlisted answers and never touches `wh_answers.n`, `wh_dives` or `wh_runs`; `wh_duel_end` ends once; `wh_duel_post` says yes once per 1v1 and at most 20 times an hour; `wh_claim` takes `duel` with its cap, and still `daily` and `unlimited` exactly as before; the cleanup trigger clears 1v1s older than 30 days and expired ones nobody accepted.
- [ ] New: `wh_duels`, `wh_duel_rounds`; functions `wh_duel_new`, `wh_duel_join`, `wh_round_open`, `wh_save_round`, `wh_duel_end`, `wh_duel_post`, `wh_duel_list`, a widened `wh_claim`, and a new trigger function `wh_cleanup_duels` on `wh_days`.
- [ ] Commit.

### Task C2: the function

- [ ] **Tests first** in `whallion/server-c-test.ts`: `duel_new` (needs a name; sets one if you have none; the limits), `duel` (what a player, the other player and a stranger each see; nothing of a round shows to the other player before they finish it), `duel_join`, `duel_play` / `duel_answer` / `duel_next` (the rounds, round 3 only at 1–1, nothing after the end), the round and match winners with every tie-break, expiry with each outcome, Pearls (50/10, once, the cap of 3, none on time or when someone didn't play), the Discord post (once, mentions off, names escaped, 20 an hour, none without the secret), and `today` gaining your 1v1s.
- [ ] Implement in `handler.ts`, sharing the run machinery; the Discord post is a dependency, so the tests never reach Discord.
- [ ] Commit.

### Task C3: the page

- [ ] **UI test** (`whallion/ui-c.js`, two browsers, desktop and phone): make a challenge (with a name), copy the link, accept it in the other browser, play rounds, the hidden-answers message, round 3 at 1–1, the winner screen with both whales, the share text and Pearls added once (reload); your 1v1s on home; a stranger's view of a taken link; an expired link.
- [ ] Implement in `whallion.html`, `whallion.js`, `whallion.css`.
- [ ] Commit and push.

### Task C4: the security review, then STOP

- [ ] A separate reviewer agent reads the whole milestone against the review focus; fix what it finds, each with a test first.
- [ ] Give the owner the preview test steps and the Discord secret steps. **STOP: the owner tests milestone C before release.**

## Build plan for milestone D

> **For agentic workers:** use superpowers:executing-plans to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking. The owner's workflow: commit and push to `whallion` (in `../Vibe-Athon-whallion`, see [Status](#status)), test before release, merge to main only when the owner says "publish it". A separate reviewer checks the admin page and the password before release.

**Goal:** the last Whallion milestone: a private admin page (review logged answers with same-day re-scoring, hide names), small sounds with a mute button, and the old small issues fixed.

**Architecture:** the admin page is a static page that talks to the same `whallion` function through new `admin_*` actions. The function checks the password against the `WHALLION_ADMIN_PASSWORD` secret and hands back a short-lived signed pass, so the password is sent once per sign-in. A new table, `wh_tries`, remembers who gave each logged answer, which gives the "how many players" count and lets an approval find today's dives to fix. Sounds use the site's shared sound kit (`arcade-sound.js`), like Whale 2048, Whale Pool and the poker lounge.

**Spec:** the owner's milestone D request (2026-12-17): admin page, sounds, polish and old small issues, a security review by a separate agent; the same release rules.

### What it does (the owner's asks, then my calls)

**1. The admin page** (`whallion-admin.html`, `whallion-admin.js`)
- **Private.** It's linked from nowhere and tells search engines not to list it (`noindex`). The site build ships it like every top-level page, but without the password it shows only a sign-in box: the page's code holds no answers, names or data.
- **The password** is the `WHALLION_ADMIN_PASSWORD` secret on Whale-road, which the owner sets (steps in [Version 2: two secrets](#milestone-a-release)). It's never in the page, the code, the tests or a log, and I never see it.
  - Signing in sends it once. The function compares it in constant time and returns a pass that lasts 2 hours, signed with a key made from the password and a server-only key (the function's own service key), so changing the secret signs everyone out at once, and a pass that leaks can't be used to guess the password offline. The page keeps the pass for that tab only (`sessionStorage`), never the password.
  - My calls: the admin page stays off unless the secret is set and at least 16 characters long. Wrong passwords are limited to 5 an hour from one network and 30 an hour in total; after that, signing in waits for the next hour. Networks are counted by the same salted hash as the Daily (no addresses are stored). The trade-off: someone guessing 30 times can keep the owner out of the admin page for an hour, but never out of the game.
- **To review:** the logged answers that aren't in the bank, waiting for a decision, most players first. Each row shows the prompt, its pack, a "today's Daily" mark, what was typed, **how many players** gave it and how many times, and when it was last seen. A search box finds a prompt or a word. 50 at a time.
  - The players count starts at this release (answers logged before it show only how many times).
- **Approve** picks a rarity (Minnow to Whallion), with the name (the typed text, which can be tidied up), optional other spellings, and "never show as an example" (my call, for a right answer that's not family-friendly). It asks "Are you sure?" first.
  - It refuses a name that's already a bank answer, a spelling that belongs to another answer, and, on a "starting with" prompt, a name that doesn't start with the letter (the bank tool's own rules).
  - The approved answer joins the prompt for everyone straight away (and today's fixed table if the prompt is in today's Daily). Logged typos of it leave the list too.
  - It lives in the database like the bank answers and survives bank uploads (they only retire the bank's own answers). My call: if a later bank upload lists an answer with the same spelling, the bank's copy wins and the approved one is retired, so a prompt never has two answers that match the same text.
- **Reject** adds the word to the prompt's "not" list, as `wh_reject` does today, so it's never logged again and stays rejected after bank uploads. My call: "Recently decided" lists the last 50 decisions, with **Undo** for a reject (one-click buttons need an undo). An approval has no undo, because it may already have changed players' scores.
- **Same-day re-scoring.** When the owner approves an answer on a prompt in today's Daily, today's Daily dives that tried it on that prompt are fixed at once:
  - The tries are matched the way play is, typos included: the function runs every try logged on that prompt today through the matcher with the new answer added.
  - A prompt that ran out of time now scores the approved answer.
  - A prompt that scored less than the approved answer now scores the approved answer (it was typed first, so it would have been their answer).
  - **A prompt that scored more keeps its score** (the owner's decision, 2026-12-17: an approval never lowers anyone's dive).
  - The dive's depth, its rarest answer and the board change at once. A finished dive that counts toward rarity adds the approved answer to its count. The results show "Approved later: +35 m" on that prompt.
  - Pearls stay as paid (my call): they were paid when the dive finished, and topping them up would need a second claim per dive.
  - Only today's Daily (by UTC). Unlimited has no board, and a 1v1 is settled (and posted) when it ends, so neither changes afterwards. A prompt still being played when the approval lands isn't re-scored; the player can just type the answer again.
- **Names:** today's board with hidden players included, flagged dives marked ("too fast", "busy network"), and a search for any name. **Hide** and **Show** take one click. It replaces the SQL step in the Names bullet of [Fair play](#fair-play).
- **The Daily pool** (my call): one line at the top, "Unused Daily prompts: N General, M Ocean (about X days)", so the next bank update is never a surprise.

**2. Sounds** (`whallion-sound.js`, on top of `arcade-sound.js`)
- Made in code with Web Audio, like the other games: nothing to download and no third-party sounds.
- A right answer: a bubbly blip, richer for rarer tiers. A near miss ("Check your spelling?", "Which one?"): a soft up-and-down blip. A wrong answer ("Not on our list", "doesn't count here", the wrong letter) and "Time's up": a soft low thud. The last 5 seconds: a quiet tick each second while the prompt is open. The dive finished: a short whale-song swoop with a splash. A 1v1 won or lost: a three-note rise or a two-note fall on the winner screen.
- **A mute button** (🔊 / 🔇) in the corner of the game, remembered in this browser (`ssow-whallion-muted`), with the same labels as Whale 2048's for screen readers.
- **On by default** (the owner's decision, 2026-12-17, on my recommendation): the site's other games start with sound on; the kit is quiet; nothing plays until the player taps something; and an iPhone on silent stays silent. The mute button is always in sight.
- No sounds on the admin page.

**3. Polish and the old small issues**
- **Double tap on Start.** The Daily's Start gets the same guard as Unlimited and 1v1, so a double tap starts the dive once and plays the surface splash once.
- **Yesterday's dive number after midnight.** Already fixed in Version 1: the home screen shows an unfinished dive's own number, and the results carry their own day. D adds a test across midnight for home, the dive and the results, and fixes anything it finds.
- **The timer for screen readers.** The timer is marked as a timer. A hidden line, read out by screen readers, says each prompt as it comes ("Prompt 2 of 7: Name a fruit. 25 seconds.") and then "10 seconds left" and "5 seconds left". The digits don't announce every second, which would drown out typing.
- **Long answers.** The function cuts what was typed to 80 characters before cleaning it, and refuses a request over 8 KB before reading it.
- **Reused Ocean prompts.** The day picker logs a warning when it has to reuse an Ocean prompt, as it already does for General, and the admin page shows the pool line above.
- **The 2 Daily tests with a fixed date.** `ui.js` stops relying on 1 January 2027 being a letter day: it moves the local clock day by day until that day's Daily has a "starting with" prompt.
- **The rest of the deferred list:**
  - A lost reply after "Check your spelling?": the page's automatic resend now says it's a resend, so the function answers "Check your spelling?" again instead of "Not on our list" (and doesn't log it).
  - An impossible board date (like 2026-02-31) gets "bad day" instead of a server error.
  - The minigames-page test that failed once in 6 runs: it now names the check that failed and ignores other sites' requests.
  - Left as they are: which address in `x-forwarded-for` the network flag trusts (the admin sign-in limit also has a total cap, so a forged address can't get round it), and the free plan's monthly call limit (the same for every game on Whale-road). The milestone C reviewer's "declined to judge" items stay the owner's calls.
  - Already done in earlier milestones: the sea pausing when it's off screen, text typed during the result pause, a failed answer skipping a prompt, fast dives counting toward rarity, the daily cleanup, approving over a bank answer, and rejected words surviving uploads.

**4. Security.** A separate reviewer agent reads the admin page, the password and pass handling, every `admin_*` action and the re-scoring against the review focus below, before the owner tests. Each finding is fixed with a test first.

### Global constraints

- The database: only add. New `wh_*` tables, columns and functions; a replaced function keeps its signature and does everything the old one did. RLS on and every grant revoked on each new table; every `wh_*` function only for the service role. Nothing another game uses changes.
- The password only ever comes from the secret. Tests pass a made-up test password to the handler directly; the local server reads `WHALLION_ADMIN_PASSWORD` from its own terminal. No default password anywhere.
- Text from players (what they typed, names) is shown with `textContent` on the admin page too.
- Release rules: back up every `wh_*` table and function first, fingerprint the other games' objects before and after, rehearse on a copy of the live data, never between 23:00 and 01:00 UTC, and only after the owner says "publish it".
- The bank stays private; the public code and this plan hold no answers. Test data uses Zz names and is deleted afterwards.

### Review focus

1. Any `admin_*` action without a valid pass (none, forged, expired, made with an old password, the wrong type) does nothing and reveals nothing.
2. The password or a pass in a reply, a log line, an error, a URL or a stored row; replies that take measurably longer for a nearly right password.
3. Guessing: the per-network and total limits hold, also when the request forges `x-forwarded-for`.
4. Script in what players typed or in a name running on the admin page.
5. Re-scoring: only today's Daily; once per dive and prompt (approving twice, two tabs at once); never lowering a score; the rarity count added once; the board order following.
6. An approval changing a bank answer, taking another answer's spelling, or breaking a "starting with" prompt.

### Task D1: the database (`supabase/migrations/20261218000000_whallion_admin.sql`)

**Done** (commits 081a4d1..fee7797; `wh_approve` takes JSON lists since 275a71d). As built, the sign-in limit is `wh_admin_attempt` (counted before the password check) and `wh_admin_refund` (a right password gives its try back), and "Recently decided" is `wh_admin_list` with status `done`.

- [ ] **Tests first** in `whallion/db-d-test.ts` (PGlite, every real migration): the new table and functions are closed to anon and authenticated; a logged answer records its player (and Daily dive and prompt) from all three save functions, which otherwise behave exactly as before; the players count is distinct players; `wh_approve` refuses bank names, taken spellings and wrong letters, adds to today's table, re-scores today's matching dives once (timed out → scores; lower → approved; higher → kept), adds the rarity count once, and leaves yesterday's dives, runs and rounds alone; `wh_unreject` undoes a reject; the sign-in limits per network and in total; the Ocean reuse warning; the cleanup trims old tries and sign-in counts and nothing else new.
- [ ] New: `wh_tries` (one row per logged answer per dive, run or round: the logged answer, the player, the Daily dive and prompt number if it was a Daily, when; kept while the answer waits for review and cleared 2 days after it's decided), `wh_admin_fails` (the hour, the network hash, the count; cleared after a day); functions `wh_approve`, `wh_unreject`, `wh_admin_list`, `wh_admin_done`, `wh_admin_players`, `wh_hide`, `wh_admin_fail`, `wh_pool_left`. Replaced (same signatures): `wh_save_dive`, `wh_save_run`, `wh_save_round` (plus one insert each), `wh_new_day` (plus the Ocean warning), `wh_cleanup` (plus the two trims). `wh_accept` and `wh_reject` stay as they are.
- [ ] Commit.

### Task D2: the function

**Done** (commit 275a71d; `server-d-test.ts` 81 checks). The local server reads `WHALLION_ADMIN_PASSWORD` from its own terminal (no code change needed: the function reads the secret when a request comes in).

- [ ] **Tests first** in `whallion/server-d-test.ts`: `admin_login` (right, wrong, too short or missing secret, the limits, a forged address), the pass (expiry, tampering, a changed password), each `admin_*` action refused without a pass, `admin_list` / `admin_done` / `admin_approve` (keys and typo matches worked out with the matcher) / `admin_reject` / `admin_unreject` / `admin_players` / `admin_hide` / `admin_pool`; no password or pass in any reply or log line; the 8 KB limit and the 80-character cut; the resend after "Check your spelling?"; the impossible board date; the results' "Approved later" line.
- [ ] Implement in `handler.ts` (the password comes in through `deps`, like the clock, so tests never read the environment); `tools/dev-whallion.ts` passes its own terminal's `WHALLION_ADMIN_PASSWORD`.
- [ ] Commit.

### Task D3: the admin page

**Done** (commit 9a41073; `ui-d.js` desktop and phone). My calls while building: the review list is a tab next to "Recently decided" and "Names"; Approve opens a small form in the row (name, other spellings with commas, rarity, never show as an example), then "Approve ... as Dolphin (35 m)? It can't be undone." with Yes / Back. A dive that had no right answer when it finished, and gets one approved, pays its Pearls the next time its results open (its first claim); a dive that already paid keeps what it was paid.

- [ ] **UI test** (`whallion/ui-d.js`, desktop and phone, against the local server): sign in (wrong, then right), the review list and search, approve with a rarity (and a player's dive re-scored in a second browser, with the "Approved later" line and the board), reject and undo, hide and show a name (gone from the board in the other browser), the pool line, sign out, an expired pass back to the sign-in box, text with `<b>` shown as text.
- [ ] Implement `whallion-admin.html`, `whallion-admin.js` (and its styles), with the site's comic look.
- [ ] Commit.

### Task D4: sounds, the mute button and the page polish

**Done** (`ui-d.js` 162 checks, desktop and phone). As built: `whallion-sound.js` uses the shared sound kit (`arcade-sound.js`), sound on unless the mute button was pressed (remembered in `ssow-whallion-muted`), the button at the top right of the sea, on every screen. Sounds: a right answer (higher for rarer tiers), a near miss ("Check your spelling?" / "Which one?"), a wrong answer or time's up, a tick each of the last 5 seconds, the dive finished, and a 1v1 won or lost (once per 1v1 on the page). The timer is `role="timer"` and a hidden line reads out "Prompt N of 7: ... 25 seconds." and then "10 seconds left" and "5 seconds left". An answer whose reply is lost is sent again by itself up to twice (while the prompt has more than 1.5 s left), marked as a resend so the server says "Check your spelling?" again instead of taking it as final. The midnight test passed on the old page too (Version 1 had already fixed it), so it stays as a test only.

- [ ] **UI tests** (in `ui-d.js` and `ui.js`): each event plays its sound once (a stub of the sound kit records what played), nothing plays when muted, and the choice survives a reload; the ticks only in the last 5 seconds of an open prompt; a double tap on Start starts once; the screen-reader line announces the prompt and the 10 and 5 seconds; across midnight, home, the dive and the results show the dive's own number.
- [ ] Implement `whallion-sound.js` and the changes in `whallion.html`, `whallion.js`, `whallion.css`.
- [ ] Commit.

### Task D5: the old tests

**Done** (2026-12-17). `ui.js` finds its own letter day: a throwaway player dives each Daily from 1 January 2027 (at noon, day by day) until one has a "starting with" prompt among prompts 4 to 7, and the runs use that day (`SKIP_DAYS=n` starts later, to test a day other than #1). The 2 old failures came from the fresh database's picks, not the date itself. Its midnight test and `ui-d.js` now wait for the server's reply before reading home (the page's default "#1" showed for a moment). Its dropped-connection test follows the automatic resend: three drops in a row give "Connection problem" with the prompt and text kept, one drop is resent and scores. The hub test counts only this site's errors and names the step it stopped at. The whole suite (`whallion/suite-d.sh` in the test copies) passed on the dev files and on the minified `_site` build: match 48, bank 58, db 203, db-b 82, db-c 94, db-d 135, db-letters 8, bank-sql 20, server 174–177 (some checks depend on the day's random prompts), server-b 68, server-c 95, server-c-race 10, server-d 81, pearls 283, ui 126, ui-b 116, ui-c 109, ui-d 162, hub 18, pool-page 6, all with 0 failed.

- [ ] `ui.js` finds its own letter day; the hub test names its failing check and ignores other sites' requests. Run the whole suite (match, bank, db, db-b, db-c, db-d, server, server-b, server-c, server-c-race, server-d, ui, ui-b, ui-c, ui-d, hub, pearls, pool-page) on the dev files, and the UI tests on the minified `_site` build.
- [ ] Commit and push.

### Task D6: the security review, then STOP

**Done** (2026-12-17). The separate reviewer read 9ccecb7..b9803de and found no Critical issue: the password, the pass, the sign-in limits, script on the admin page and the bank rules all held. Fixed, each with a test that failed first:
- **Two approvals on one prompt of one dive** (Important): the second approval re-scored the prompt again even when its word was typed after the first approved word. Now a prompt an approval already re-scored changes again only if the new word was typed first (it would have closed the prompt), still never lowering, and "Approved later" keeps what it scored in play (`db-d-test.ts` 140).
- **A save that loses a race** (re-graded Important): when another save of the same dive lands first (the original request as the page's resend arrives, or an approval), the function reads the dive again and answers, once, instead of a 409 that made the page skip a prompt still open (`server-d-test.ts`).
- **The pass key** (re-graded Important): it now mixes in the function's service key (`SUPABASE_SERVICE_ROLE_KEY`), so a leaked pass can't be used to test password guesses offline; without that key the admin page stays off. The local server uses a random key of its own (passes end when it stops) (`server-d-test.ts` 87).
- Deferred minors (the owner's call): approve and reject at the same moment in two tabs can leave a row marked rejected for an approved answer (players unaffected); `?backend=local` also works on the live admin page; approved names keep invisible direction characters; a deliberate second send after a lost reply can get "Check your spelling?" once more; no CSP or no-store on the admin page; the local server listens on every network, not just this computer.
- **If someone keeps the admin sign-in busy** (30 wrong tries an hour lock it for everyone, and the repo is public, so it can be repeated each hour), clear the count in the Supabase SQL editor: `delete from public.wh_admin_fails where hour >= now() - interval '1 hour';` and sign in again.

- [ ] A separate reviewer agent reads the milestone against the review focus; fix what it finds, each with a test first.
- [ ] Give the owner the test steps: the local server with a test password in its own terminal, the admin page on `?backend=local`, and the sounds. **STOP: the owner tests milestone D before release.**

### Task D7: the owner's changes before release (2026-12-17)

**Done.** After testing milestone D locally the owner asked for three things before publishing:
- **The Philippines prompts** (private bank). "Name a famous Filipino" went from 117 answers (130 spellings, 11 found by one name) to 519 (1,239 spellings, 461 found by one name): presidents, politicians and hosts, beauty queens, singers, actors, athletes, scientists, artists, business people, church figures and Filipino-heritage stars abroad, and it now also takes in the hero, actor and athlete lists one tier rarer (`combine:`). Every person in the four people lists takes a surname or first name on its own ("Rizal", "Pacquiao", "Hidilyn", "Catriona"); a name several share asks "Which one?" ("Aquino", "Marcos", "Duterte", "Santos"). Hand-written spellings always win ("Aguinaldo" stays Emilio). The other Philippines prompts got a quick check and their genuine misses (Bangus, Galunggong, Tahong and the other fish in the seafood prompt, Bubble Gang, Pare Ko, Litson, Agila and so on). The bank tool now leaves a list's spelling out of a combined prompt when it's one of that prompt's own which or not words (`bank-test.js` 60). Backup: `Downloads/whallion-answer-bank-backup-2026-12-17.zip`.
- **No Discord.** The Discord post and its secret are gone from the function (a finished 1v1 calls nothing outside, even if the old secret is still set: `server-c-test.ts`). The database keeps its columns (only add).
- **Recent 1v1s** on the home screen, in the 1v1 box: the last 10 1v1s played to the end ("Deez beat Doc 2–1", "5 min ago"), never an answer. It lists what the Discord post would have posted (a right answer from each player, no inhumanly fast round, at most 20 an hour, decided once per 1v1), and leaves out a 1v1 with a hidden or nameless player, as the board does. New database function `wh_duel_recent` (in the D migration); `today` carries the list (`duels.recent`), which a function keeps for a minute (`db-d-test.ts`, `server-c-test.ts`, `server-c-race-test.ts`, `ui-c.js`).

### Release (only on "publish it")

1. Check the time (never 23:00–01:00 UTC). Back up every `wh_*` table and function into `originals/whallion/backups/<date>-before-milestone-d/`, and take the fingerprint of the other games' 233 objects.
2. Rehearse on a copy of the live data (`rehearse-d.ts`): the migration, the rollback and the restore, and the bank upload.
3. Apply the migration, deploy the function, upload the bank (`node tools/whallion-bank.js sql`, in parts under 1 MB), and check the fingerprint is unchanged and the public key reaches no Whallion table or function.
4. Live tests with Zz names (sounds, the resend, a re-score through the database). On the live admin page I try only one wrong password, because more would lock the owner's own network out for an hour; **the owner signs in and checks the admin page.** Delete the test data.
5. Merge `whallion` into `main`, push, and check both sites.

## Build plan for milestone E

> **For agentic workers:** use superpowers:executing-plans to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking. The owner's workflow: commit and push to `whallion` (in `../Vibe-Athon-whallion`, see [Status](#status)), test before release, merge to main only when the owner says "publish it". A separate reviewer checks the clock change and the theme picker before the owner tests.

**Goal:** answers feel instant (the result in about 0.3 s instead of 0.7 s, the next prompt right when the result pause ends, a "checking…" line while waiting), "Use my whale" on the home screen, and theme days.

**Architecture:** almost all the waiting is the network and the database, not the page or the matcher. The page calls the function in Tokyo, next to the database, and sends requests in a form browsers send without a pre-check. The function makes fewer database trips one after another: it reads the player and the dive together, keeps prompt texts, makes the home screen's reads at the same time, reads the day without its rarity table, and stores the bank size per day. A right answer's reply carries the next prompt, whose clock starts when the result pause ends. The day picker (`wh_new_day`) picks a theme from the weekday and stores it with the day.

**Spec:** the owner's speed request (2026-12-18), the plan the owner approved with fix 3 ("Approved with fix 3", 2026-12-18), and theme days (Doc's idea, added at approval). No hint button and no multiple choice: the game stays as it is.

### What we measured (2026-12-18, live, with test players, all deleted)

| Step | Desktop | Emulated phone |
|---|---|---|
| **Tap Dive → result on screen** | **about 0.7 s** (0.5–0.9 s, peaks of 1.3 s) | about the same |
| Page work before sending / after the reply / drawing | 0 ms / 1 ms / 10 ms | 0 ms / 12–45 ms / 10 ms |
| The browser's pre-check (on about 60% of calls) | 140–180 ms | |
| Network to the function and back | about 100 ms | |
| Function + database | about 230 ms (4 database calls in a row, from Seoul or Singapore to the database in Tokyo) | |
| … the database's own work | about 45 ms | |
| The matcher | about 2 ms, even on the biggest list | |
| **Result → next prompt** | **about 2.0 s** (the 1.5 s pause, then 0.3–0.8 s fetching the prompt) | the same |
| Home screen | 0.8–4 s (fresh function copies recount the bank size: 0.5–2 s) | |

Daily and Unlimited are the same. The phone's slower processor was emulated reliably but its mobile network wasn't, so on real mobile data every round trip is longer and the network fixes help phones more. The timing scripts are kept in `originals/whallion/tests/whallion/perf/` (`api.js` times the function, `page.js` the page; both use test players and send only right answers).

### What it does (the owner's asks, then my calls)

**1. Calls in Tokyo.** The page adds `?forceFunctionRegion=ap-northeast-1` to the function's address (only the Supabase one, not `?backend=local`), so the function runs next to the database. Measured live: an answer 334 → 209 ms, a fresh home screen 2.9 → 0.8 s. The admin page too.

**2. No pre-check.** The page sends its JSON as plain text (`content-type: text/plain`), which browsers send straight away; the function already reads the body whatever its type. The function's pre-check reply gets `Access-Control-Max-Age: 7200`, so any pre-check that's still made is remembered for 2 hours. The admin page too.

**3. The next prompt during the pause** (the owner's decision, 2026-12-18: yes). The new page sends `hold: true` with every answer and every "next".
- A final answer (right, or too late) with `hold` moves the dive on in the same save: the next prompt is issued with its clock starting 1.5 s later (`HOLD = 1500`, the page's result pause), and the reply carries it (`next`: the prompt, `opensAt`, `endsAt` = `opensAt` + 25 s), or `next: { done: true }` after the last prompt. The page shows the result, then the next prompt exactly at `opensAt`, without another request.
- "Time's up": the page asks for the next prompt at once with `hold`, and shows it when the pause ends.
- **An answer sent before its prompt opens is refused** (status 425, "This prompt isn't open yet.", with `opensIn`), and a "next" before the prompt opens never skips it. The page never sends early; if the server's clock says it did, the page waits `opensIn` and sends again.
- The trade-off the owner accepted: the next prompt's text reaches the browser up to 1.5 s before it's shown, so someone reading developer tools gets 1.5 s more thinking time.
- A page from before the release sends no `hold` and gets exactly the old behaviour; the new page against the old function (for the few minutes of a release) sees no `next` in the reply and asks for it after the pause, as before.

**4. Fewer database trips, one after another** (function only).
- An answer or a "next" reads the player and the dive (run, round) **at the same time** and checks they belong together, instead of one after the other.
- Prompt texts are kept by each copy of the function for 10 minutes (they change only when the bank is uploaded).
- The day is read without its rarity table (25–75 KB on every home screen and start today): `day, number, theme`, and `wh_new_day` only when the day doesn't exist yet.
- The home screen's reads for a known player go out together: today's and yesterday's dives (one read, used for both "played" and "carry on"), the Pearl claims (one read for Unlimited and 1v1), the open run, your 1v1s, Recent 1v1s and the bank size.
- My call: answer lists are not cached, so an answer approved on the admin page counts straight away, as now.

**5. The bank size stored per day.** New `wh_day_size(p_day)` returns the day's stored size, working it out once (`wh_pool_size`, unchanged) the first time it's asked for that day; it lives in a new `size` column of `wh_days`. A bank upload clears it, so the size line follows the upload.

**6. "Checking…" while waiting** (page only).
```
 Prompt 3 of 7                           ⏱ 18
 Name a famous Filipino
 [ Rizal                    ]  [ Dive ]   ← box locked, button dimmed
 "Rizal" · checking…
```
- The moment Dive is tapped, the line under the box shows the typed answer in quotes; "checking…" fades in only if the reply takes longer than 150 ms, so fast replies don't flicker.
- No colour, tier, mark or sound until the reply; then the result replaces the line, exactly as now.
- The answer box is read-only (not disabled, so a phone keeps its keyboard open) and the Dive button is dimmed and marked busy; a second tap or Enter sends nothing (the existing `busy` guard).
- The timer keeps running; the server's clock still decides. "Lost the connection. Trying again…" and "Connection problem" work as now and unlock the box.

**7. "Use my whale" on the home screen** (page only).
```
 Daily Dive #8
 Today: Ocean Day 🌊
 How deep can you go?
 [ Start today's dive ]
 (🐋) Your whale on the board: Blue whale · Use my whale ›   ← new
 Next Daily Dive in 5:12:09 …
```
- The existing panel (`#whaleBox`, the shared `poker-avatar.js`) moves between the home screen (closed, under the Daily) and the board on the results (where it opens by itself for a player without a name, as now). It's one panel, so its ids stay unique.
- A pick is kept in this browser and goes onto the board when the player has a name: straight away if they already have one (the existing `lounge:avatar` handler), or with the name after their first dive.

**8. Theme days** (Doc's idea).
- **The week, by the UTC day** (the Daily changes at 00:00 UTC): Monday **Ocean Day 🌊**, Wednesday **Crypto & Web3 Day 🪙**, Friday **SSoW Day 🐋**, Sunday **Philippines Day 🇵🇭**; Tuesday, Thursday and Saturday stay mixed (6 General + 1 Ocean, as now).
- **The home screen** says "Today: Ocean Day 🌊" under the dive number on a theme day, and nothing on a mixed day. My call: no change to the share text.
- **What a theme day holds** (my calls, so newcomers still score and the small themes last):
  - Ocean Day: all 7 prompts from Ocean & Sea Life (the pack is big enough).
  - Crypto & Web3 and Philippines Days: 4 prompts from the theme and 3 General.
  - SSoW Day (the owner's change, 2026-12-18): the SSoW pack's mix, 3 SSoW prompts and 4 Ocean prompts, and only SSoW lists with 30+ answers. Today 2 lists have that ("any SSoW trait" 149 answers, "outfit" 46; "hat" has 29), so a Friday is 2 SSoW + 5 Ocean, the same 2 lists every week, until a third list reaches 30 (approved answers count). With no SSoW list of 30+ answers, Friday is a mixed day.
  - The theme's prompts prefer different kinds (Crypto and SSoW prompts are all one kind each, so those repeat); the General ones are 3 more different kinds, as now. Still at most one "starting with" prompt a day, and only Daily-sized letter prompts (30+ answers), so Crypto's and SSoW's small letter prompts never come.
  - Unused theme prompts first. When a theme has none left, the ones used longest ago come back (as the Daily does when its pool runs out), the server logs a warning, and the admin page's pool line shows what each theme has left.
  - A theme with no prompts at all (a fresh test database) makes a normal mixed day, with no theme line.
- **Philippines** isn't a pack: the private bank marks its lists with a new `theme: philippines` line (letter variations inherit it), and the database keeps it in a new `theme` column of `wh_prompts`. The ids stay out of the public repo. Philippines prompts are kept for Sundays: mixed days and Ocean Day leave them out.
- **What each theme has** (live, 2026-12-18). The dates come from the real picker played out (`whallion/sim-themes.ts`: every migration in PGlite, the bank with its theme lines, the live "last used" dates, day by day from Saturday 2026-12-19, 6 runs, all the same):

  | Theme | Unused lists now | Fresh theme days | First repeat |
  |---|---|---|---|
  | Ocean (Mondays) | 53 Ocean lists (+49 letter prompts, at most one a day) | 4 Mondays (12-21 to 01-11) | Monday 2027-01-18 (mixed days' Ocean prompt from 01-12 to 01-23; Fridays use 5 Ocean prompts too) |
  | Crypto & Web3 (Wednesdays) | 10 | 2 Wednesdays (12-23, 12-30) | Wednesday 2027-01-06 |
  | SSoW (Fridays) | 2 with 30+ answers (of 8) | 1 Friday (12-25) | Friday 2027-01-01: the same 2 lists every Friday |
  | Philippines (Sundays) | 14 lists (+17 letter prompts, at most one a day) | 3 Sundays (12-20, 12-27, 01-03) | Sunday 2027-01-10 |
  | General (the rest) | 297 lists | used more slowly than now (24 a week instead of about 40) | about 2027-03-18 (now about 2027-02-10) |

  A repeat takes the theme's lists used longest ago, so a repeated theme day is still that theme, with lists last seen 2–5 weeks earlier. The bank tool's pool check plays theme weeks out too (`check --pool`: 30 days from a Saturday, with every list counted as unused; Ocean runs out first). The admin page's estimate after the first day: 24 days. Before the SSoW change these were 5 fresh Mondays (repeat 01-25), 2 SSoW Fridays (repeat 01-08), General to about 03-11, and 44 days.

  To keep themes fresh for longer, the bank needs more Crypto, SSoW and Philippines lists (SSoW only from the real trait data).

### Global constraints

- The database: only add. New columns (`wh_days.theme`, `wh_days.size`, `wh_prompts.theme`) and functions (`wh_day_size`); replaced functions keep their signatures and everything they did (`wh_new_day`, `wh_pool_left`). RLS stays on; every `wh_*` function only for the service role. Nothing another game uses changes.
- The page and the function stay compatible both ways during a release (an old page with the new function, the new page with the old function).
- No hint button, no multiple choice, no change to scoring, rarity, the timer's 25 s or the stay-on-the-prompt rules.
- Text from players and the server is shown with `textContent`.
- Release rules: back up every `wh_*` table and function first, fingerprint the other games' objects before and after, rehearse on a copy of the live data, never between 23:00 and 01:00 UTC, and only after the owner says "publish it".
- The bank stays private; the public code and this plan hold no answers and no Philippines ids. Test data uses Zz names or test keys and is deleted afterwards; the live tests send only right answers (`answers.json`), never made-up words.

### Review focus

1. An answer sent before its prompt opens (a script reading the reply early, two tabs, a server clock a little ahead) is never scored early, and neither it nor a "next" ever skips the prompt.
2. A lost reply after a right answer: the resend gets the same result and the same next prompt, and the dive moves on once; a double tap while checking sends one answer.
3. A dive across 00:00 UTC: it keeps its own day's prompts and theme, and a held prompt that opens after midnight still plays.
4. The theme picker: always 7 prompts, never two letter prompts, never a Philippines prompt on a mixed day, and a theme running out never breaks a day.
5. The cache and the stored size: an approved answer counts at once (answer lists aren't cached); a bank upload's new prompt texts and size show within 10 minutes and on the next home screen.

### Task E1: calls in Tokyo with no pre-check

- [ ] **Tests first.** `whallion/server-e-test.ts` (Deno): an OPTIONS reply has `Access-Control-Max-Age: 7200`; a POST with `content-type: text/plain;charset=UTF-8` and a JSON body is answered as before. `whallion/ui-e.js` (the page pointed at the local server through `WHALE_ROAD_CONFIG.supabaseUrl`, desktop and phone): every request goes to `…/functions/v1/whallion?forceFunctionRegion=ap-northeast-1` as `text/plain`, and no OPTIONS request is made through a whole Daily; `?backend=local` has no region; the admin page the same.
- [ ] Implement in `whallion.js` (`serverSource`), `whallion-admin.js` and `handler.ts` (`CORS`).
- [ ] Commit.

### Task E2: fewer database trips and the stored bank size

- [ ] **Tests first.** `server-e-test.ts` with a database wrapper that logs when each call starts and ends: an answer and a "next" (Daily, run, 1v1 round) start the player and the dive reads before either ends, and still refuse someone else's dive (404 "no such dive", as now); a second "next" to the same prompt reads no prompt text, and 10 minutes later (on the test clock) it reads it again; an answer approved after a first answer to the prompt counts for the next player at once (answer lists aren't kept); today reads the day as `day, number, theme` only and calls `wh_new_day` only when the day is missing; today's reads for a known player go out together (no more than 3 waits in a row), with the same reply as before; the bank size comes from `wh_day_size`. `whallion/db-e-test.ts` (PGlite, every real migration): `wh_day_size` works the size out once and returns the stored one after; the bank upload's SQL clears it; both closed to anon and authenticated.
- [ ] Implement in `handler.ts`, the migration `supabase/migrations/20261219000000_whallion_speed_themes.sql` (`wh_days.size`, `wh_day_size`), and `tools/whallion-bank.js` (the upload clears the stored size, guarded so it also runs before the migration).
- [ ] Commit.

### Task E3: the next prompt during the pause

- [ ] **Tests first.** `server-e-test.ts`: a right answer with `hold` saves the next step with its clock 1500 ms later and replies with `next` (`step`, `prompt.text`, `opensAt` = now + 1500, `endsAt` = `opensAt` + 25000); after the last prompt `next: { done: true }`, the dive finished and its Pearls claimed once; without `hold`, the old behaviour; an answer to the held prompt before `opensAt` gets 425 with `opensIn` and changes nothing, and at `opensAt` it counts with its time measured from `opensAt`; a "next" before `opensAt` returns the held prompt without skipping it; the resend of the right answer gets the same outcome and the same `next`; "next" with `hold` after time's up issues the prompt 1500 ms later; a prompt held across 00:00 UTC opens and counts on the dive's own day; runs and 1v1 rounds the same. `ui-e.js`: after a right answer no "next" request is sent and the next prompt shows 1.4–1.9 s after the result; after "Time's up" the next prompt shows when the pause ends; a reload during the pause shows the prompt only when it opens; a 425 (made by the test) is waited out and sent again by itself; text typed during the pause is kept.
- [ ] Implement in `handler.ts` (`answerIn`, `nextIn`, `advance`, `view`) and `whallion.js` (`submit`, `timeUp`, `advance`, `prompt`).
- [ ] Commit.

### Task E4: "checking…"

- [ ] **Tests first** (`ui-e.js`, desktop and phone, with the answer request held back 800 ms by the test): straight after Dive the line shows `"Rizal"` and "checking…" with no tier class and no sound (the sound stub records nothing), the box is read-only and the Dive button `aria-busy="true"`; a second Enter and a second tap send nothing (one answer request); after the reply the result shows, the box is unlocked and empty; after a wrong answer the box is unlocked with the message, and after a lost connection with "Connection problem"; a reply under 150 ms never shows "checking…".
- [ ] Implement in `whallion.js` (`submit`, `say`), `whallion.css` (the line, the fade-in, the dimmed button).
- [ ] Commit.

### Task E5: "Use my whale" on the home screen

- [ ] **Tests first** (`ui-e.js`, desktop and phone): on home the whale row shows under the Daily block, with the whale's picture and label, closed; opening it shows the wallet box and the pfps; a pfp picked on home changes the row; with a name the pick is sent (`name` with the avatar) and shows on the board; without a name it's kept and goes with the name after the first dive; after a Daily the panel sits on the results board again, open for a player without a name; the page has one `#whaleBox` at all times.
- [ ] Implement in `whallion.html` (a home slot), `whallion.js` (`home`, `results`), `whallion.css`.
- [ ] Commit.

### Task E6: theme days

- [ ] **Tests first.** `db-e-test.ts`: a Monday is 7 Ocean prompts of different kinds while it can, theme `ocean`; a Wednesday 4 Crypto + 3 General of 3 different kinds, theme `crypto`; a Friday 3 SSoW lists with 30+ answers + 4 Ocean (2 SSoW + 5 Ocean when only 2 have 30+, a mixed day when none has); a Sunday 4 Philippines + 3 General of kinds the 4 don't have; Tuesday, Thursday and Saturday as before (6 General + 1 Ocean, 7 kinds, no theme) and never a Philippines prompt; at most one letter prompt every day, and never a letter prompt under 30 answers; unused theme prompts first, then the longest-ago used with a warning; a theme with no prompts makes a mixed day with no theme; the old picker tests still pass (`db-letters`, `db-d`). `bank-test.js`: `theme: philippines` is accepted and inherited by letter variations, an unknown theme is refused, the upload sets `wh_prompts.theme` and clears it when the line is removed. `server-e-test.ts`: today carries `theme` (null on a mixed day); `admin_pool` adds what each theme has left. `ui-e.js`: the home line for each theme, none on a mixed day, as text. `ui-d.js`: the admin pool line with the themes.
- [ ] Implement: the migration (`wh_prompts.theme`, `wh_days.theme`, `wh_new_day` and `wh_pool_left` replaced), `tools/whallion-bank.js`, `handler.ts` (`today`, `admin_pool`), `whallion.html` / `whallion.js` / `whallion.css` (the home line), `whallion-admin.js` (the pool line). Add `theme: philippines` to the 15 Philippines lists in the private bank and zip the bank into Downloads.
- [ ] Play the real picker out on the bank with the live used dates (`whallion/sim-themes.ts`), and replace the estimate in the table above with the dates it gives.
- [ ] Commit.

### Task E7: the whole suite, the timings and the review, then STOP

- [x] Run the whole suite (`whallion/suite-e.sh`: everything in `suite-d.sh` plus server-e, db-e, ui-e) on the dev files and the UI tests on the minified `_site` build. Done 2026-12-18: every test passes on both builds. The older tests' waits and dates were updated for the "checking…" line and theme days (they expected a mixed Friday and no "checking…"); the rulings are in the ledger.
- [x] Time the local server before and after with `page.js` (the network part only shows live). Locally, desktop and phone: the typed answer shows in 10–30 ms; the result comes as fast as before (the network gains only show live); the next prompt shows 1.5 s after the result (before: 1.5 s plus the next request, about 0.2 s on a phone); a Daily makes 7 requests instead of 13 plus 5 pre-checks. The first visit of a day builds it: an Ocean Day took about 0.3 s locally instead of 0.18 s (once a day); every other home call was as fast or faster.
- [x] A separate reviewer agent reads the milestone against the review focus; fix what it finds, each with a test first. No critical issue; one important one (a whale picked on the home screen was lost for a player named by a 1v1), fixed test-first together with a "checking…" line left behind after "?". The minor ones are in the ledger.
- [x] Commit, push, and give the owner the test steps. **STOP: the owner tests milestone E before release.**

### Release (only on "publish it")

1. Check the time (never 23:00–01:00 UTC). Back up every `wh_*` table and function into `originals/whallion/backups/<date>-before-milestone-e/`, and take the fingerprint of the other games' objects.
2. Rehearse on a copy of the live data (`rehearse-e.ts`): the migration, the rollback and the restore, the bank upload, and a week of days played out.
3. Apply the migration, upload the bank (with the theme lines), deploy the function, and check the fingerprint is unchanged and the public key reaches no Whallion table or function.
4. Live tests with test players (right answers only); delete the test data.
5. Merge `whallion` into `main`, push, and check both sites.
6. Time the live site again with `api.js` and `page.js`, and give the owner the before/after table.
