# Cigar Lounge: 60-player tournaments (plan)

Branch: `poker-60` (from `main` at 8f26e6d). **Released 2026-12-17** on the owner's "publish it": merged into `main` as 4f0c825; the live `poker` function is version 10.

## Status

| Step | What | Status |
|---|---|---|
| 0 | This plan | **Approved 2026-12-16** with all 3 recommendations (late join stays an off-by-default host option; 7–9 players on one 9-seat table; live preview test under a temporary function) |
| 1 | Engine and dealer: 9-seat tables, 60 players, per-table updates, tests | **Done 2026-12-16** (see Session 1 log). The page still draws 6 seats: don't release before step 2. |
| 2 | The page: 9-seat table (desktop and phone), lobby, watching, standings | **Done 2026-12-17** (see Session 2 log). Not released: Realtime is checked live in step 3. |
| 3 | 60-bot load tests (local, then the live preview test if the owner agrees) | **Done 2026-12-17** (see Session 3 log; commits b286a96, e5aacfa). A 60-player live run finished with 0 errors. Cleaned up: `poker-preview` and the test data are deleted. The migration stays live (adds only; `pk_public_tables` is empty) |
| 4 | Release, on "publish it" | **Done 2026-12-17** (see Session 4 log). Chip updates kept at 30 s (owner's choice). Merge 4f0c825 on `main`; `poker` v10; Vercel live at 08:37 UTC; live checks passed; test data cleaned up |
| 5 | Secure shuffle (security review H1) | **Released 2026-12-23** (see Secure shuffle log). Merge 116747d on `main`; `poker` v14; live checks passed; test data cleaned up |

## 1. How many players one tournament link holds now, and why

**20 players, at tables of up to 6.**

- **A fixed limit.** The dealer (`supabase/functions/poker/handler.ts`) has `T_MAX = 20`, with the comment "raise when the pod outgrows it". Join refuses the 21st player.
- **Table size.** The poker engine (`poker-engine.js`) has exactly 6 seats (`SEATS = 6`). The felt (`poker.css`) has 6 seat positions, and the dealer draws tournaments into tables of up to 6 (`T_SEATS = 6`). A normal (non-tournament) table seats 2–6.
- **The database is not the limit.** A whole tournament is one saved row (`pk_tables`), plus one public copy (`pk_public`) that every player's browser receives live. Measured locally on 2026-12-16 with 20 players at 4 tables, each saved row is about 10 KB and each public update about 8.4 KB.
- **What really stops a simple raise to 60** is how updates are sent. Every move sends the whole tournament (every table) to every player. At 60 players that is about 25–30 KB sent 60 times per move. Supabase's free plan allows Realtime only **100 messages a second for the whole project**, and going over disconnects people. So about 2 moves a second across all tables would hit the cap.

What already exists (built for 20 players):
- one invite link;
- tables drawn as evenly as possible;
- a player moved to a table that is 2 or more short;
- the shortest table broken up once everyone fits round fewer tables, ending in one final table;
- the host starting early with 2 or more;
- a lobby count ("12 of 20 signed up");
- knocked-out players watching any table;
- a standings list (chips for those still in, places for the rest).

Late registration also exists as an advanced setting, **off by default**.

## 2. What has to change, and how many sessions

1. **Tables of 9.** The engine takes its seat count from each table (6 or 9) instead of a fixed 6. The felt gets a 9-seat layout for desktop and phone. Normal tables and the practice game keep 6 seats, unchanged.
2. **The limit: 60.** `T_MAX = 60`, tables of up to 9. Examples of the draw:
   - 60 players → 7 tables (9, 9, 9, 9, 8, 8, 8);
   - 42 → 5 tables (9, 9, 8, 8, 8);
   - 10 → 2 tables (5, 5).

   The existing balancing and table-breaking rules work at 9 unchanged, and the final table forms when 9 or fewer remain.
3. **Send each table's updates only to the people at that table.** A new public table (`pk_public_tables`, one row per table) is the only database change, and it only adds. Each player receives:
   - their own table's updates (about 2–3 KB, sent to about 10 people instead of 60);
   - a slim tournament update (names, places, who sits where) only when someone busts, moves, or a table closes.
4. **Fewer "clock" calls.** Today any open browser in the tournament may ask the dealer to move the clock when any table's timer runs out. After the change, only the players at that table do, and the host does for tournament-wide events like breaks.
5. **Presence per table.** The "who has the page open" signal moves to each table's own channel. Today every arrival is announced to everyone in the tournament (60 messages each).
6. **The page.** It shows:
   - the lobby as "42 / 60";
   - your table, following you when you're moved;
   - a table picker for watching once you're out;
   - the final standings from 1st to last when it ends.
7. **Tests, rebuilt.** The poker tests from earlier sessions were lost when the temp folder was cleared. This rebuilds them:
   - engine checks, including random games that count every chip, at 6 and 9 seats;
   - dealer checks, with small tournaments compared before and after;
   - page checks, on desktop and phone;
   - **a 60-bot tournament from start to the last whale**.

**Sessions: about 4.** One each for steps 1–3 below, and a short one for the release. Add 1–2 if the load test shows the single saved row is too busy (see Risks).

## Decisions for the owner

1. **Late join after the start.** Recommended: keep it as it is: off by default, but the host can switch on "late registration until level N" in the advanced settings. The alternative is to remove it for tournaments over 20 players.
2. **Small tournaments with 7–9 players.** Today they play on 2 tables of 6 (for example 5 + 4). With tables of 9 they would play on one table of 7–9. Recommended: yes, one table, since that is the "final table at 9 or fewer" rule.
   - Tournaments of 2–6 players stay exactly as today: the same 6-seat table and the same updates.
   - Normal tables (2–6 seats) are not touched.
3. **A live preview test.** Realtime and its 100-a-second cap can't be tested on this computer. Recommended:
   - add the new table to the live database (it only adds; the live game doesn't use it);
   - deploy the new dealer under a **temporary second name** (`poker-preview`) that real players never reach;
   - run one fast 60-bot tournament with 60 bot browsers listening;
   - measure the messages, and delete the test data and the temporary function afterwards.

   This uses about 1–2 % of the month's free Realtime messages. The alternative is to test locally only and measure live on release day.

## Can Supabase's free plan handle it?

These are the free plan's limits, per Supabase's docs (checked 2026-12-16). **All of them are shared with every other game on the Whale-road project.**

| Limit | Free plan |
|---|---|
| Realtime messages per second | 100 (going over disconnects people) |
| Realtime messages per month | 2 million |
| Realtime connections at once | 200 |
| Egress (data sent out) per month | 5 GB |
| Edge Function calls per month | 500,000 |

- **Today's design at 60: no.** Busy moments would pass 100 messages a second. Each hour would also send several GB, against 5 GB for the whole month.
- **Measured 2026-12-17 (session 3, live 60-bot run): yes.** The real figures are lower than the estimate below. For one human-paced 2.5-hour, 60-player tournament where everyone keeps watching to the end:
  - about 85,000 Realtime messages (4 % of the month);
  - about 0.5 GB of egress (10 %; this is the tightest limit);
  - about 8,000 function calls (under 2 %);
  - 61–70 connections (out of 200);
  - about 10 messages a second on average, with one-second bursts of 60–260 when tables merge or the tournament ends.

  That fits about 10 such tournaments a month, shared with the other games; more in practice, since knocked-out players leave. The working is in the Session 3 log.
- **The new design, as estimated before the test:** yes, for occasional tournaments.
  - **Messages per second:** about 20 in normal play, and busy moments stay under 100.
  - **One 60-player tournament of 2–3 hours:** about 200,000 Realtime messages (10 % of the month), about 0.6–0.8 GB of egress (12–16 %), about 30,000 function calls (6 %), and 60–70 connections (out of 200).
  - **About 4–6 such tournaments a month fit**, one at a time, if the other games stay at their usual use.
  - Weekly or more frequent 60-player events, or two at once, would need the Pro plan.

## Design notes (for the builder)

- **One saved row per tournament stays.** Moves between tables remain one safe write. Moves at different tables can collide; the dealer already re-reads and retries (up to 14 times).
  - Pass bar for the 60-bot run: no "the table is busy" errors, and 95 % of moves saved within 1 second.
- **Database addition** (new migration, additive only):
  - `pk_public_tables (code, no, version, data)`, referencing `pk_tables(code)` with cascade delete, so the 24-hour cleanup still removes everything;
  - RLS on, read-only for anon, added to the Realtime publication;
  - a new save function `pk_save_t` that writes the state, the tournament row, and only the table rows that changed;
  - `pk_save` and `pk_create` unchanged.
- **Which tournaments use the split.** Only multi-table tournaments created by the new dealer, marked in their state. A single-table tournament keeps everything in `pk_public`, as today.
- **Seat layouts.** A 9-seat table uses seat positions 0–8, arrivals spread round the rail, and a 9-entry slots table.
- **Tests use a simulated clock.** The dealer's `deps.now` lets a whole 60-player tournament run in minutes.

## Rules for this work

- Work on `poker-60`, never on `main`. Don't merge or release until the owner says "publish it".
- Database: only add Cigar Lounge (`pk_*`) objects. Never touch the other games' tables. Keep RLS on and anon read-only.
- 2–6 player tournaments and normal tables must behave exactly as before. A test compares them with today's code.
- The OpenSea key stays on the server. Never print secrets.
- Test players are bots named `Bot…`, and test data is deleted afterwards.
- Release:
  - back up the poker tables;
  - fingerprint the other games' database objects before and after;
  - check no real tournament is running;
  - then the migration, the function deploy and a live check.

## Review focus (what the tests must also cover)

1. A browser still showing the old page when the release goes out, meeting a new 60-player tournament: it should be told to reload, not break.
2. A player moved to another table: their page must switch to the new table's updates.
3. Two tables finishing hands at the same moment, both wanting to move or break: no lost chips, and no player seated twice.
4. Odd numbers at the start (10, 19, 61st player refused) and as players bust: tables never differ by 2 or more for long.
5. A watcher who isn't in the tournament, whose table closes: they land on another table.

## Session 1 log (2026-12-16)

**Done:**
- **Engine** (`poker-engine.js`, copied to `supabase/functions/_shared/` by `tools/sync-backend.js`). Each table now uses its own seat count. `createTable` makes 6 seats, or as many as the list it's given (9 for big tournaments).
- **Dealer** (`supabase/functions/poker/handler.ts`):
  - `T_MAX = 60`. Six or fewer at the start play on one 6-seat table, exactly as before; seven or more play on tables of 9 (`T_BIG`, `st.tseats`).
  - A tournament on 2+ tables is "split" (`st.split`, set at the start or when late registration opens a second table). It saves through `pk_save_t`: the state, the slim tournament row (`tTour`) and only the table rows (`tRow`) whose fingerprint changed (`canon` + `sumOf`, kept in `st.pubh`).
  - Answers: a page that sends `split: 1` and `watch: <table no>` gets `{ table: <tournament row>, at: <that table's row> }`. Older pages (no flag) get the full view as before.
  - Each table row has its own `wake`. The tournament row's `wake` is only for rebuy windows.
- **Database:** `supabase/migrations/20261219000000_lounge_big_tournaments.sql` (adds only). It adds `pk_public_tables` (key `CODE-n`, RLS on, anon read-only, in the Realtime publication, removed with its tournament) and `pk_save_t`.

**Tests** (scratchpad `poker60/`; copies in `originals/poker-tests/`):
- `engine-test.js`: 6/6. 300 six-seat games play move for move the same as the engine on main; 400 nine-seat games of 2–9 players keep every chip and finish with places 1..n.
- `dealer-test.ts`: 49/49, run several times with random bots:
  - 2–6 players: the same seats and the same public row as before;
  - 7–9 players: one 9-seat table;
  - 60 players: tables of 9, 9, 9, 9, 8, 8, 8, and the 61st refused;
  - a move writes only its own table's row;
  - a whole 60-bot tournament to the last whale, every chip kept, places 1–60, a final table once 9 or fewer are left.
- `dealer-test-2.ts`: 13/13. Normal tables are unchanged, and late registration grows a 6-seat or 9-seat start onto a second table, which then splits.

**Figures from the 60-bot run** (local):
- a table row is about 1.7 KB;
- the tournament row is about 11 KB;
- each save writes about 1.07 table rows.

**Rulings:**
- **Tables even up between hands only** (players can't move mid-hand). Bots knocking out many players at once can leave tables up to 6 apart for part of a hand.
  - The rule tested: a table never deals a new hand while it's 2 or more above the shortest table.
  - The exception: while a table is due to close, the others don't top it up.
  - Cost if wrong: a short wait at a thin table.
- **The tournament row goes to every player, so chip counts alone reach it at most every 30 s** (`T_CHIPS_MS`). This keeps hand ends at several tables from stacking up past 100 Realtime messages a second. Busts, moves, tables and the clock go at once, and your own table's row always has live chips.
  - Cost if wrong: the "Nth in chips" line lags up to 30 s.
- **Only multi-table tournaments split.** One-table tournaments and normal tables keep using `pk_public` alone, unchanged.

**Next (session 2, the page):**
- draw 9 seats (desktop and phone);
- follow the tournament row plus your table's row (send `split: 1, watch`), switching rows when moved;
- tick only for your own table's `wake` (the host also for the tournament's);
- presence per table;
- the lobby as "N / 60";
- the standings from 1st to last;
- a watcher whose table closes moves to another table.

## Session 2 log (2026-12-17)

**Done (the page):**
- **Nine seats on the felt** (`poker.css`, "Tournament tables of nine"; `poker-table.js`). A table of 9 sizes its seats from the felt's own width, so they fit from a phone held sideways up to a wide screen. Phones get their own tall layout. Long names end in "…". Bets and the dealer button sit clear of the seats and the board. Tables of 6 are untouched.
- **Following a split tournament** (`poker-online.js`):
  - every request says `lounge: 2`; requests about your tournament add `split: 1` and `watch: <table>`;
  - the page listens to the tournament row plus the row of the table on screen (`lounge-CODE-n`), with presence per table, and switches when you're moved or pick another table;
  - it ticks for its own table's `wake` (the host also for the tournament's).
- **The lobby** reads "42 / 60 signed up" and "tables of up to 6" or "up to 9".
- **Watching:** a knocked-out player or a visitor picks any open table; if that table closes, the page moves to the busiest one.
- **Standings** run 1st to last. Places now read 21st, 22nd, 23rd (they read "21th" before).
- **Old pages:** a page loaded before the release can't draw 9 seats. Once a tournament on tables of 9 starts, the dealer tells it to reload (`handler.ts`, `oldPage`), and the player keeps their seat. Lobbies, 2–6 player tournaments and normal tables carry on as before for old pages.
- **Backup poll:** on a split tournament whose table feed is live, the page polls only after 30 s without news (8 s before). Everything else still polls every 8 s.

**Tests** (scratchpad `poker60/`; copies in `originals/poker-tests/`):
- `ui-poker.js` (headless Edge, local dealer with a fast clock, bots): 35–41 checks, all passing on several runs.
  - A 4-player tournament keeps the 6-seat felt.
  - A 60-player tournament: lobby "60 / 60"; 9-seat felt on desktop and phone with no overlaps; the player acts with the buttons; moved to another table, the page follows within about 1 s; a knocked-out player and a phone watcher switch tables with the picker; the end screen and standings 1st–60th.
  - Answers are 13–14 KB at most. No script or server errors.
- `lay-poker.js`: the 9-seat felt at 8 screen sizes (phone 360 px to laptop 1440 px, phone sideways in full screen), seated and watching, with every bet, every dealer spot, five board cards and a timer on every seat: no overlaps, nothing off screen.
- `old-page.js`: main's page meets a 60-player tournament that starts. It says to reload and keeps the seat key; after the reload the player is back at their seat. On a 4-player tournament the old page plays on as before.
- `poll-test.js` (a stand-in Realtime client, no network): with the table feed live, no backup polls in 62 s; with the feed down, a poll every 8 s; small tournaments as before.
- `dealer-test-3.ts`: 22/22, the old-page rules.
- Re-run: `engine-test.js` 6/6, `dealer-test.ts` 49/49, `dealer-test-2.ts` 13/13; 30 seeded 60-bot runs (`dealer-bal.ts`) all keep the balancing rule.

**Found and fixed during testing:**
- The page never opened its table's live feed when Realtime loaded after the first draw (the usual order on the live site). It now opens once Realtime is in.
- **A display bug that is also on main:** the button style overrode `hidden`, so every online game's end screen showed "Play again" and "Change settings" (which start a practice game). It now shows only "Back to the lobby", as the code meant. Practice games are unchanged.

**Rulings:**
- **The balancing check is now taken after every request.** One test step could end one table's hand (players knocked out) and start another table's hand, which made a level table look 3 above the shortest. The dealer was not changed.
- **Old pages get a 404 on `state`** (the only error an old page shows during play, and it stops polling) **but a 409 elsewhere**. On a 404 from its seat lookup, an old page forgets the seat key. Cost if wrong: an old page might show the message only after a button press.
- **The first answer when a page opens a link is the full view** (about 10 KB at 60 players). It happens once per page open, so it was kept.

**Next (session 3):**
- the 60-bot load test (parallel requests, locally);
- the live preview test under a temporary `poker-preview` function (approved). It measures Realtime messages per second, the table feeds and presence per table, the backup polls, egress and function calls against the free-plan figures above. Delete the test data and the function afterwards.

## Session 3 log (2026-12-17, done)

The owner kept the end-screen fix ("Play again" / "Change settings" gone from online games) in this update.

**Found before the live run (Supabase's limits page, read 2026-12-17):** the free plan also allows only **20 presence messages a second**, and 5 presence calls per page per 30 s. Going over 100 messages a second disconnects the whole project (`tenant_events`), every game included. Each presence change is sent to everyone on the channel.
- **The problem:** every page tracked presence on the tournament channel from the lobby on, and all of them untracked at the same instant when a split tournament started. At 60 players that is about 60 x 60 = 3,600 messages in a second or two.
- **Fixed** (`poker-online.js`):
  - A tournament lobby doesn't track (nothing in the lobby shows presence). A one-table tournament tracks once it plays, as before; normal tables are unchanged.
  - A split tournament never tracks or untracks on the tournament channel. At the start, each page tracks on its table's channel after 0.3 s + (entrant % 20) x 0.7 s, spread over 14 s, about 4 a second.
  - No seat shows "away" in a tournament's first 16 s.
- **Also fixed: lobby polling.** A tournament lobby whose feed is live now polls only after 30 s without news. Before, it polled every 8 s: with 60 pages waiting, that was 450 function calls a minute. One-table tournaments in play and normal tables still poll every 8 s.
- **Tests:**
  - `presence-test.js` 15/15 (failed 5 before the fix);
  - `poll-lobby.js` 4/4 (failed before the fix);
  - re-run: `ui-poker.js` 35/35, `poll-test.js` 9/9.

**Local load test** (`load60.js`, MODE=local): 60 bots, each behaving like one open page, all at once against the real dealer (PGlite). The tournament played to the end with places 1–60. There were 0 "table is busy" errors, 0 server errors, and 100 % of moves saved within 1 s (95 % within 14 ms locally).

**Live preview (Whale-road):**
- Backup: `originals/poker-backups/2026-12-17-before-preview/`. Before: `pk_tables` 2, `pk_public` 2, `pk_cache` 1370 rows; nothing played in the 2 hours before.
- Migration `20261219000000_lounge_big_tournaments.sql` applied with `db query`. `pk_public_tables` is empty, RLS on, anon read-only, in the Realtime publication; `pk_save_t` exists.
- Fingerprint of the 471 objects outside the Cigar Lounge: no differences.
- `poker-preview` deployed (`supabase/functions/poker-preview/`, NOT committed). The live `poker` function is untouched: version 9.
- Test codes are listed in `<scratchpad>/poker60/live-codes.txt`. `cleanup-preview.js` deletes them, and only if every person in them is a bot.
- **12-bot live check** (TWEMNC): Realtime delivered both feeds and presence, with 0 errors and 0 disconnects. 98 % of moves were saved within 1 s (95 % within 0.64 s), and the tournament finished with places 1–12.
- **First 60-player live run** (9X6ZKJ; stopped after 4.7 minutes to read its errors):
  - **Feeds failed at the start.** About 5 s after the start, Supabase answered the table feeds with `system` errors: "Too many database timeouts" (`extension: postgres_changes`), 81 in all. The channels still showed SUBSCRIBED, so pages trusted dead feeds.
  - **Presence was the largest cost:** about 3,100 of 8,300 messages, mostly watchers jumping together to "the busiest table".
  - **Over 100 messages a second, with no disconnect:** one second reached 232 messages (presence + tournament rows). There were 0 `tenant_events` disconnects.
  - **The dealer was fine:** 0 "table is busy" errors, 0 server errors, 98.4 % of moves saved within 1 s.
- **Fixed** (commit e5aacfa, `feed-test.js` 16/16, failed 9 before):
  - a feed counts as live only after Supabase's "Subscribed to PostgreSQL"; after an error the page polls every 8 s and joins again (4 s, 8 s, 16 s … up to 1 min);
  - table feeds are joined in turn at the start (entrant % 20 x 0.4 s);
  - watchers stay at their table until it closes;
  - only players still in track presence at a table.
  - Re-run: presence 15/15, poll 9/9, lobby poll 4/4, old page 11/11, `ui-poker.js` 36/36.
- **Second 60-player live run** (MDNS57; 60 bots acting every 1.5–4 s, plus 4 real browser pages: Bot01 desktop, Bot30 desktop, Bot45 phone, a visitor). It ran 13.9 minutes (lobby 2.1, play 11.4) and **finished with places 1–60**; Bot24 won.
  - **Feeds:** all 57 tournament and 161 table subscriptions were confirmed by Supabase. 0 errors, 0 retries, 0 disconnects.
  - **Realtime messages:** 17,367 in all.
    - Lobby: 2,777, peak 101 in one second (60 joins in 2 minutes).
    - Play: 20.9 a second on average. The busiest 10 s averaged 62.9 a second, the busiest minute 36.8.
    - One-second peaks of 259 (a table merge with moves) and 258 (the finish). As in run 1, there was no disconnect.
    - Presence: 2,710 in all (run 1: 3,100 in its first 4.7 minutes), peak 4 a second (limit 20).
    - Rows delivered: tournament row 4,300 (48.8 MB), table rows 10,357 (24.4 MB).
  - **Connections:** 61 at most (limit 200).
  - **Function calls:** 1,342, about 106 a minute in play.
    - act 320, state 612 (6 by the harness), me 259, tick 96, join 59, create 1, start 1.
  - **Egress:** 12.7 MB of function replies plus 74 MB of Realtime, about 87 MB in all.
    - Supabase's Realtime doesn't compress messages (checked: it refuses `permessage-deflate`), so these sizes are what is sent.
  - **Moves:**
    - 98.1 % were saved within 1 s (p50 284 ms, p95 754 ms, max 2.8 s).
    - 0 "table is busy", 0 server errors.
    - One bot shove was refused with "raising is not allowed here" (correct: a raise wasn't allowed there). The bot then called.
  - **Real pages:**
    - 0 script errors.
    - Bot01, Bot30 and Bot45 were knocked out (22nd, 23rd, 28th), watched to the end, and saw their place and the winner.
    - The "visitor" page shared browser storage with Bot45's (a harness mistake), so it acted as a second Bot45 rather than a pure watcher. `load60.js` now gives each page its own storage. A pure watcher is covered by `feed-test.js`, which gives each page its own browser profile.
  - **Row sizes:**
    - The tournament row is about 12.9 KB with 60 entrants (165 bytes each). Real avatar links make it somewhat bigger.
    - A table row is about 2 KB while playing and 0.4 KB once closed.
- **Usage for a real tournament** (worked from the measured sizes). Assumptions: human pace (about 7 s a decision, against about 3 s for the bots), 2.5 hours, and all 61 pages watching to the end. That is the worst case: many knocked-out players will leave.
  - **Tournament row:** at most one chip update per 30 s (300) plus about 70 knockouts and moves, so about 370 updates x 61 viewers = about 22,600 messages, x 11 KB = **about 255 MB**.
  - **Table rows:** each page watches one table, so about 6 deliveries a second in all, about 57,000 messages x 2.35 KB = **about 135 MB**.
  - **Presence:** 3,000–5,000 messages.
  - **Function calls:** about 3,700 moves, 2,900 "me" calls and 1,000 others = **about 8,000**, with about 75 MB of replies.
  - **Totals against the free plan:**

    | | One tournament | Free plan per month | Share |
    |---|---|---|---|
    | Realtime messages | about 85,000 | 2 million | 4 % |
    | Egress | about 0.47 GB | 5 GB | about 10 % |
    | Function calls | about 8,000 | 500,000 | under 2 % |
    | Connections | 61–70 | 200 at once | |

  - **Messages a second:** about 10 on average. A table merge or the finish sends one-second bursts of 60–260. Supabase states 100 a second; neither live run was disconnected by its bursts (232 and 259), so it seems to measure over a longer window. That is not confirmed, though.
  - **Egress is the tightest limit:** about 10 full-watch tournaments a month, shared with the other games. About half of it is the tournament row's 30 s chip updates (300 x 61 x 12 KB). Updating chips every 2 minutes instead would save about 0.17 GB a tournament. That is the owner's call.
  - Supabase's dashboard (Usage page) can confirm the totals for the test window, 07:20–08:15 UTC on 2026-12-17.
- **Cleanup (done 2026-12-17):**
  - **Test data:**
    - `cleanup-preview.js delete` removed TWEMNC, 9X6ZKJ and MDNS57, after checking that everyone in them was a bot.
    - That also removed their `pk_public` and `pk_public_tables` rows; `pk_public_tables` is now 0.
  - **Two real rows came back from the backup.** Creating a tournament runs the dealer's own `pk_cleanup`, which deletes tables nobody touched for 24 hours. The test's creates therefore removed 2 real rows from 2026-12-05: TXE7YU (a finished 4-player tournament) and 3DB33B (a lobby with 1 player).
    - They were restored exactly from the backup (checked against it). Counts are back to `pk_tables` 2, `pk_public` 2.
    - The next real "create" on the live site will expire them, as it would have anyway.
    - `pk_cache` is identical to the backup: 1370 rows, same content.
  - **`poker-preview`:** deleted on Supabase, and the folder removed locally. It was never committed.
  - **Live functions:** `poker` is still version 9 (ezbr_sha256 `ecc7ae39…`).
  - **Fingerprint** of the 471 objects outside the Cigar Lounge: no differences.
  - **Stays live:** the migration (`pk_public_tables`, empty, with RLS and anon read-only; and `pk_save_t`). It only adds, and the release needs it. Re-applying it is safe.
  - Copies of the tests and reports are in `originals/poker-tests/`, including `load-live60-run2.json`.

**Next (session 4, only when the owner says "publish it"):**
- Never release between 23:00 and 01:00 UTC (Whallion rollover).
- **Before:**
  - back up the `pk_*` tables;
  - fingerprint the other games;
  - check that no real tournament is running.
- **Release:**
  - the migration is already live; re-applying it is harmless;
  - deploy `poker` from this branch;
  - merge `poker-60` into `main` (Vercel deploys the page).
- **After:**
  - a live check with a short real tournament (2–3 test players, deleted afterwards);
  - the fingerprint diff again.
- **Optional, if the owner wants it first:** chip updates every 2 minutes instead of 30 s (see the egress point above).

## Session 4 log (2026-12-17, release)

The owner said "Keep chip updates at 30 seconds. Publish it." The release started at 08:27 UTC, well outside 23:00–01:00.

- **Before:**
  - Tests on the release commit (e1a790c):

    | Test | Result |
    |---|---|
    | `engine-test.js` | 6/6 |
    | `dealer-test.ts` | 49/49 |
    | `dealer-test-2.ts` | 13/13 |
    | `dealer-test-3.ts` | 22/22 |
    | `old-page.js` | 11/11 |
    | `ui-poker.js` (FAST=4) | 36/36 |

  - Nothing played in the last 2 hours.
  - Backup: `originals/poker-backups/2026-12-17-before-release/`, identical to the morning's.
  - The fingerprint of the 471 objects outside the Cigar Lounge was saved.
- **Release:**
  - **Migration:** this project has no migration history table, so migrations are applied with `db query`. It was re-applied; `pk_save_t` was unchanged and nothing else moved.
  - **Dealer:** `poker` deployed at 08:33 UTC. It is now version 10 (ezbr_sha256 `dd3e1f50…`), with `verify_jwt` still false.
  - **Page:** `main` merged (`--no-ff`, 4f0c825) and pushed at 08:37 UTC. Vercel's production deploy completed at 08:37.
    - The site's build minifies the scripts with esbuild (`tools/build.js`), so the live files don't hash-match the repo.
    - Checked by content instead: the live `poker-online.js` has the per-table feed (`pk_public_tables`), and `poker.css` has the 9-seat rules.
- **Live checks:**
  - **3 players on one table** (UF3D88), on the new dealer while the site still had the old page: the tournament finished. The old production page showed it correctly ("Bot01 won, out of 3 players"), with no script errors.
  - **12 players on 2 tables** (two runs, 428G9A and SX8KZ3; both were cut short when the owner's interrupt and then a session restart stopped the bots):
    - the dealer split them into 2 tables, merged into a final table, and played down to 3 left;
    - 0 errors, 0 disconnects, 0 busy replies.
  - **The production page as a spectator** (desktop and phone, opened during play) showed:
    - the standings with each player's table, and places for those out;
    - the clock, the 9-seat table and the hand log, with time-outs;
    - no script errors.
  - **Existing behaviour, unchanged by this release:** a page that opens a tournament link while it is still in the lobby, and doesn't join, keeps showing the settings and "press Take a seat" after the start. Pressing it then says the game has started and shows it to watch. A possible small follow-up: switch such pages to watching at the start.
- **Cleanup:**
  - Test tournaments UF3D88, SX8KZ3 and 428G9A were deleted (all bots).
  - The dealer's 24-hour `pk_cleanup` had again removed the 2 old real rows from 2026-12-05. They were restored exactly from the backup.
  - Counts: `pk_tables` 2, `pk_public` 2, `pk_public_tables` 0. `pk_cache` is identical (1370).
  - The fingerprint of the 471 objects shows no differences against both this morning and just before the release.
  - Functions: the other games' functions are unchanged.
  - No test processes are left.

## Secure shuffle log (2026-12-23, fix and release)

**The problem (security review H1):** the dealer shuffled every hand from one 32-bit seed. A player could try all 4.3 billion seeds against their own two cards and the board. On the old dealer, 9 to 20 seeds fitted after the flop, and usually only the right one after the turn, which gave every player's cards.

- **The fix** (dd5a3b1, branch `poker-secure-shuffle`):
  - `PokerEngine.secureDeck()` takes a fresh draw from the system's secure generator for each of the 51 steps, with no seed. Uneven leftovers are redrawn, so all orders are equally likely. Without a secure generator it stops instead of dealing.
  - `startHand(t)` uses it. A second argument (a seeded generator) is only for solo practice and tests: never pass one in the dealer.
  - The tournament seating draw uses the same fair draw.
  - **A second leak:** a tournament player moved to a new seat could be sent (`me`) the previous player's cards from the hand that had just ended. `satAfter` stops that.
  - No migration, and saved games keep the same shape.
- **Tests before release:**

  | Test | Result |
  |---|---|
  | The seed attack, old dealer / new dealer | cards found in 6 of 6 hands / 0 of 6 |
  | `fair.js` (fairness, a million decks) | 9/9 |
  | `leak.ts` (every answer and public row) | 12/12 |
  | `release.ts` (games running at the switch, old and new mixed, going back) | 17/17 |
  | `engine-test.js`, `dealer-test.ts`, `-2`, `-3` | 6/6, 49/49, 13/13, 22/22 |
  | `ui-poker.js` (4 and 60 players in the page) | 36/36 |
  | `normal-ui.js` (normal table and solo practice in the page) | 6/6 |
  | `load60.js` (60 bots, local) | places 1–60, no server errors |

- **Release:** no games were running.
  - **Dealer:** `poker` v14 (ezbr `831617f6…`) at 15:09 UTC, `verify_jwt` still false. The downloaded live code matches the commit.
  - **Page:** `main` merged (`--no-ff`, 116747d) and live at 15:10 UTC.
- **Live check:** one 3-player table (7MWNZP), one seat played with the real page's buttons, finished with places 1–3 and no errors. The seed attack on its first hand found nothing.
- **Cleanup:** 7MWNZP deleted. The 2 old real rows from 2026-12-05 were restored from `originals/poker-backups/2026-12-23-before-shuffle/`. All `pk_*` rows are identical to before.
- **Other games:** 588 database objects, all 28 data tables and the 5 other functions are unchanged.
- **Test tools:** `originals/poker-tests/secure-shuffle/`. `originals/poker-tests/fast.js` runs the read-only live checks in one query, with a time limit (one at a time they can hang).

## How a new chat continues

Read this file and the Status table. Then work through steps 1–4 in order, ticking the Status table after each step with its commits and test results.

Local backend: `npx -y deno@2 run -A tools/dev-poker.ts` (port 8788, no live data). Open `poker.html?backend=local`.

Tests go in the session's scratchpad, with copies under `originals/poker-tests/` (git-ignored), so they survive the temp folder being cleared. To run them, copy them back into `<scratchpad>/poker60/`. Browser tests also need `royale/browser.js` and `royale/serve.js` (Edge and puppeteer-core) beside that folder, and `mk-root.sh` first (a site copy talking to port 8793).
- Ports: 8788 and 8790 are the owner's dev servers, so the tests use 8793/5195 (`ui-poker.js`), 8794/5196–5198 (layout, old-page, poll, presence and feed tests), 8795 (local load test) and 5199 (the live run's page server).
- **Never commit a temporary `supabase/functions/poker-preview/`.** A live test that creates tournaments runs `pk_cleanup`, which removes real tables older than 24 h. Back up first, and restore them afterwards (`restore-real.js`).
