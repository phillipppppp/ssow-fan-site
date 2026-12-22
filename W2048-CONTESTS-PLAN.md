# Whale 2048 weekly contests — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (or superpowers:subagent-driven-development) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status: RELEASED 2026-12-22, 02:52–03:01 UTC.** The contest admin page stays locked until the `W2048_CONTEST_PASSWORD` secret is on the Whale-road project. One change to the plan: a separate contests-only password (see "The owner's decisions").
Branch `w2048-contests` (from main a166728), worktree `C:\Users\pjhin\OneDrive\Desktop\Vibe-Athon-2048`.
It goes live only after the owner says **"publish it"**. This file is never published (the build ships only top-level html/js/css, data/ and images/).

**Goal:** weekly Whale 2048 contests that Doc can run without code, on a game that no longer hands out its future tiles.

**Architecture:** the whale-2048 function stops sending the seed. It keeps a secret for each game and hands out tiles 32 at a time. Each refill sends the moves so far, which the server replays and saves with a timestamp. New tables hold the contests and each game's contest entry. A new admin page creates contests and reviews held scores. It has its own password, sign-in limit and pass, all inside the whale-2048 function, so it gives no access to the Whallion admin page.

**Tech stack:** static pages (no build step besides `tools/build.js`), Supabase project Whale-road (Postgres + Deno edge function `whale-2048`), the shared engine `whale-2048-sim.js`. Tests: Deno + PGlite (`tools/dev-backend.ts`), Node + puppeteer-core.

**Spec:** the owner's request of 2026-12-22, quoted in "What was asked" below.

---

## What was asked (2026-12-22)

1. **Contest boards.** Keep the all-time leaderboard exactly as it is (delete nothing). Every score has or gets a timestamp. Contests have a name and a start and end time, stored in UTC and shown in local time. A contest board counts only scores made between the start and the end. It shows a countdown, then "Contest ended".
2. **Easy to run.** The owner or Doc creates a contest without code, behind the same password protection as the Whallion admin page.
3. **Anti-cheat first (security review M1).** Stop giving out the seed in a way that predicts tiles. Require the timing data. Expire game tickets. Hide flagged or extreme scores from the contest board until the owner reviews them.
4. **Rules.** One player = one entry name. Show the top 10 with their whale.
5. Same release rules as usual. Don't publish until "publish it".

I couldn't find the written security review anywhere in the repo or in past sessions. "M1" in this plan means exactly the four points above.

## What players will see

- The leaderboard panel gets two tabs: **Contest** and **All-time**. All-time is today's board, unchanged: same rows, same rules, same order.
- **Contest tab:**
  - the contest's name;
  - "Starts in 1d 03:12:09", or "Ends in …", or "Contest ended";
  - the times in your own time, with UTC beside them ("Mon 22 Dec, 8:00 PM your time · 12:00 UTC");
  - the **top 10** with their whale, name, best creature and score;
  - your own line ("You: #14 with 2,340", or "Your 21,400 is waiting for a quick check").
- **What counts:** only games started after the contest starts, and only what was saved before it ends. If a game is still going at the end, it keeps the score it had then. The page saves 15 seconds before the end.
- **One row per player:** your best contest game. While you're in a running contest your name is locked ("You can change your name after the contest ends"). Your whale picture can still change.
- **After the end:** "Contest ended" stays up with the final top 10 until the next contest starts, for up to 7 days. If scores are still waiting for review, it says "2 scores are still being checked".
- **No contest scheduled:** the Contest tab is hidden.

## What you and Doc will see: `whale-2048-admin.html`

- **Where:** a page of its own, not linked from the site, and set to `noindex`.
- **Sign-in:** its own password, the secret **`W2048_CONTEST_PASSWORD`** (16 or more characters, set by the owner in Supabase). It works like Whallion's: 5 tries an hour per network, 30 an hour in all, and a pass lasts 2 hours. It opens only this page: a contest pass is refused by the Whallion admin page, and a Whallion pass is refused here. Until the secret is set, the page says it isn't set up.
- **Contests tab:**
  - **Create:** a name; a start and an end, typed in your own time, with the UTC time shown live underneath; and a review line (default 20,000).
  - **Same time next week:** copies a contest 7 days later.
  - **Edit:** the name, the end and the review line. The start can only change before the contest begins.
  - **End now**, and **Cancel**. A cancelled contest disappears from the game page, and nothing is deleted.
  - **Limits:** contests can't overlap, and each lasts from 1 hour to 31 days.
- **To review tab:** every held score. Each shows the name, the whale, the score, the best creature, the number of moves, the time played (by the server's clock), the moves a second, and why it was held. Buttons:
  - **Show it** (approve);
  - **Keep it off** (reject);
  - **Watch replay** (plays the game on a small board at 1×, 4× or 16×, or one move at a time);
  - **Disqualify player** (keeps all of this player's games off this contest).
- **Decided tab:** what was approved or rejected, each with **Undo**.

## Anti-cheat (M1): applies to every new game, contest or not

1. **No more seed.** Today the page gets the seed, and the seed decides every future tile. A script can try moves out in private, "undo" as often as it likes, and send a perfect game.
   - **New way:** the server keeps a secret for each game and hands out the next **32** tiles at a time. The page asks for more when 16 are left, and sends the moves so far, which the server checks and saves.
   - **Result:** a script sees at most 32 tiles ahead, and every ~16 moves are checked and timestamped by the server's own clock.
   - **On a slow connection** the board pauses ("Getting the next tiles…") and the game is kept. Nothing is lost.
2. **Timing is required.** A save without a time for every move is refused. Two new checks join today's "too fast" and "too regular":
   - **clock:** the move times the page reports can't add up to more than the time the server actually saw (with 10 s of slack);
   - **pace:** no stretch of 16+ moves may run faster than 20 moves a second, by the server's own clock.

   Once a game is flagged, it stays flagged.
3. **Game tickets expire.** A game with no save for **30 minutes**, or one older than 24 hours, closes at its last saved score. The score is kept; the game just can't go on. Unplayed tickets expire the same way.
4. **Held for review (contest board only):**
   - any game the checks flag;
   - any score at or above the contest's **review line** (default **20,000**, about a King Whale game; today's all-time #1 is 5,044);
   - any approved score that grows afterwards.

   A held score is invisible on the contest board until you approve it. The all-time board keeps today's rule: flagged games stay off it, and nothing else is hidden.

**Honest limit:** someone running their own script can still see up to 32 tiles ahead. Two browsers also count as two players, because there's no wallet signing (your rule). Whales are cosmetic, since anyone can paste a wallet. That's what the review is for: big and flagged scores wait for a person to check them.

## What does not change

- **The all-time board:** its rows, its rules and its order. No row in w2_players, w2_runs or w2_board is deleted or rewritten. The migration only adds.
- **Players:** the name rules, picking a whale (paste a wallet, no signing), and the cap of 60 games an hour.
- **Everything else:** no other game's database objects change, which the before/after fingerprint proves. No Whallion file and no Whallion function changes.

## The owner's decisions (2026-12-22)

1. **Doc's access: a separate contests-only password**, `W2048_CONTEST_PASSWORD`. Doc gets no Whallion admin access. The owner sets the secret; I never see it.
2. **Idle timeout:** 30 minutes without a save closes a game at its saved score.
3. **Review line default:** 20,000 points, changeable for each contest.
4. **Tiles ahead:** 32.
5. **Releases:** one release for everything, after the owner's local test.
6. **How it's built:** I build it in this session; then a separate reviewer agent checks the whole branch before the owner's test.

## Usage on the free plan

- **Server calls:** about one per 16 moves, so a 600-move game makes about 40 calls instead of about 6 today.
- **What that means:** at 100 games a day, that's about 120K calls a month, out of the 500K included. Today there are 4 named players on the board.
- **The real numbers** (Task 0, read-only, the 30 days to 2026-12-22): 13 tickets, 3 games actually played, 391 moves, 12 players. Far below any limit.

## Release (your usual rules)

1. Not within an hour of 00:00 UTC.
2. **Back up first.** Every w2_* table and the whale-2048 function go to `originals/w2048/backups/<date>-before-contests/` (data.json, restore-data.sql, rollback-functions.sql).
3. **Fingerprint** every non-2048 database object before and after. They must be unchanged.
4. **Rehearse** the migration on a local copy loaded with the backup data. Every old row must still be there, and the all-time board must be identical.
5. **Order:**
   1. the migration;
   2. the function deploy (`node tools/sync-backend.js`, then `npx supabase@2.119.0 functions deploy whale-2048 --project-ref brinxceqiczxanmxvoph --use-api`);
   3. a `--no-ff` merge to main and a push (both sites).

   Tabs left open on the old page keep saving their game under the old rules until it times out. Those games never count in a contest.
6. **Live checks** with Zz test players and a Zz test contest, plus the anon probe: the public key must be refused on every w2_* table and function. Afterwards, delete only Zz test data.
   - **Before the release** the owner sets the secret `W2048_CONTEST_PASSWORD` (16+ characters).
   - I never type an admin password on live. The owner signs in and creates the first real contest.

---

## Global Constraints

- **Only add to the live database.** Never delete or rewrite rows of w2_players, w2_runs or w2_board. New SQL functions get new names (`_v2`), so the deployed function keeps working until it's replaced.
- **VERSION 1 replays stay bit-identical** (golden test, Task 1). New games are VERSION 2.
- **What leaves the server:** the deck key never does. Tiles leave only up to `used + 32`. The admin replay gets a finished or held run's used tiles, and only with a pass. No wallet address ever reaches whale-2048.
- **Times:** stored as `timestamptz` (UTC). Shown in the viewer's local time, with UTC beside it. Countdowns run on server time (`now` in every contest reply).
- **Copy:** plain words in the site's voice: "Ends in", "Contest ended", "waiting for a quick check", "Getting the next tiles…".
- **CSS:** page text uses `--text` / `--text-2` / `--text-3` and every colour comes from a theme.css role, so dark mode works. Check light and dark.
- **The contest password:** never logged, never sent back, never seen by me. The secret is `W2048_CONTEST_PASSWORD`; the pass is keyed from it and SUPABASE_SERVICE_ROLE_KEY. WHALLION_ADMIN_PASSWORD is never read by whale-2048.
- **Tests:**
  - test players are named `Zz…`;
  - local test ports are 8797 (backend) and 5201 (static). Both pages accept `?backend=local&port=8797`; without `port`, local means 8789;
  - never touch 8788, 8789 or 8790 while the owner may be using them;
  - copy every test script to `originals/w2048-tests/` (the scratchpad gets wiped).

## Review Focus

1. **The connection drops mid-game** (a phone in a tunnel). The board waits and retries, keeps every move, and carries on afterwards or after a reload. Test: Task 4 step 1, `slow-network`.
2. **A game runs across the contest's end.** Only the score saved before the end counts, and a later save never changes the entry. Tests: Task 2 `entry-after-end`, Task 4 `final-save`.
3. **The device clock or time zone is wrong.** The countdown and "Contest ended" follow server time, and local times are still shown right. Test: Task 4 `wrong-clock`, `time-zones`.
4. **Two tabs play the same game, or an older save arrives late.** A game never shrinks, nor does its entry. Test: Task 3 `stale-save`.
5. **The old page is open during the release** (a VERSION 1 ticket). It still saves under the old rules until it times out, and never enters a contest. The new page closes an old saved game cleanly. Tests: Task 3 `v1-still-saves`, Task 4 `v1-restore`.

---

### Task 0: Measure today's use (read-only)

- [ ] Link the CLI in the worktree (`npx supabase@2.119.0 link --project-ref brinxceqiczxanmxvoph`). Then count the last 30 days of w2_runs: games, played games, average moves and players.
- [ ] Write the numbers in this plan's Session log. If the expected calls go over 150K a month, set WINDOW to 64 and tell the owner.

### Task 1: Engine VERSION 2, tiles from a deck

**Files:** modify `whale-2048-sim.js`; tests `scratchpad/w2048c/sim-test.js` and `sim-golden.json`.

**Interfaces (produces):**
- `VERSION = 2`.
- `tileOf(hex: string) -> [number, number]`: 16 hex chars become two floats in [0,1) (each 8 hex chars / 2^32).
- `startDeck(draw: (i: number) => string | undefined) -> State`. It uses tiles 0 and 1. The state gains `k` (tiles used so far, a number) and has no `r`.
- `move(prev, dir, draw?)`. A state with a numeric `k` takes its spawn from `draw(prev.k)`: the cell is `empty[floor(a * empty.length)]`, and the tile is a 2 if `b < 0.9`, else a 4. If the move would need a tile that `draw` doesn't have, it returns `{ moved: false, wait: true, state: prev }` and uses up no tile.
- `replayDeck(draw, moves) -> { state, score, top, count, over, noops, k }`. It throws `'need tiles'` if a tile is missing.
- `start(seed)`, `move` without a draw, and `replay(seed, moves)` stay exactly as today, for VERSION 1.

- [ ] **Golden first:** from origin/main's file, record `replay(seed, moves)` (the whole state) for 200 random seeds and move strings into `sim-golden.json`.
- [ ] Write the failing tests:
  - `golden-v1`: every golden case is identical after the change;
  - `deck-low` / `deck-high`: `'0000000000000000'` puts a 2 in the first empty cell, and `'ffffffffffffffff'` puts a 4 in the last empty cell;
  - `wait`: with tile k missing, `move` returns `wait: true`, the same state object, and an unchanged `k`;
  - `replay-matches-steps`: 500 random games give the same results through `replayDeck` as move by move;
  - `k-counts`: after `startDeck`, `k === 2`, and each real move adds 1;
  - `noops-and-bad-moves`: behave as today.
- [ ] Run `node scratchpad/w2048c/sim-test.js`. It should FAIL on the new checks.
- [ ] Implement it, run it again: all PASS. Commit: "Whale 2048: engine version 2, tiles from a server deck".

### Task 2: Database, contests and entries (one additive migration)

**Files:** create `supabase/migrations/20261222000000_whale_2048_contests.sql`; tests in `scratchpad/w2048c/db-test.ts` (Deno + PGlite).

**Interfaces (produces), all `security definer`, `service_role` only, RLS on, anon and authenticated revoked:**
- **`w2_runs` gains three columns:**
  - `deck_key text` (null for VERSION 1; check `^[0-9a-f]{64}$`);
  - `touched_at timestamptz`;
  - `shown integer not null default 0`.
- **`w2_contests` columns:**
  - `id uuid pk`;
  - `name text`: 3–60 characters, none of `< > & "`;
  - `starts_at` and `ends_at` (timestamptz);
  - `review_at integer not null default 20000 check > 0`;
  - `created_at`;
  - `cancelled_at`.

  Checks: the end is after the start, and the length is 1 hour to 31 days.
- **`w2_entries` columns:**
  - `contest_id` and `run_id` (together the primary key);
  - `player_id`;
  - `name text`: a snapshot, null while the player has no name;
  - `score` and `top`;
  - `saved_at`;
  - `status`: one of 'ok', 'held', 'approved' or 'rejected';
  - `why jsonb`;
  - `decided_at`.

  Index: `(contest_id, status, score desc)`.
- **`w2_start_v2(p_key_hash text, p_deck_key text, p_version int, p_hourly_cap int) -> (run_id uuid)`:** the same cap and tidy-up as `w2_start`. It stores `seed = 0` and `touched_at = now()`.
- **`w2_save_v2(p_run, p_player, p_moves, p_score, p_top, p_final, p_suspect, p_tells, p_shown) -> (best int, top int, rank bigint, named bool, contest jsonb)`.** The run and the all-time board follow `w2_save`'s exact rules. It also sets `touched_at = now()` and `shown`. Then the entry:
  - **Which contest:** the run gets an entry only in the non-cancelled contest that is running now, and only if the run started at or after its start and has `version >= 2`.
  - **Status:**
    - 'rejected' stays rejected;
    - otherwise it is 'held' if `p_suspect`, or if `p_score >= review_at`, or if it was 'approved' and the score grew;
    - 'approved' with an unchanged score stays approved;
    - anything else is 'ok'.
  - **Returns** `contest = { id, status, rank }`. The rank is the player's visible rank, or null.
- **`w2_close(p_run uuid, p_player uuid)`:** `finished_at = coalesce(touched_at, started_at)`. The score is untouched.
- **`w2_claim_v2(p_key_hash, p_name, p_avatar, p_image) -> (best, top, rank)`:** like `w2_claim`. If the player has a non-rejected entry in the running contest and the name changes, it raises `name locked until <ends_at ISO>`. Otherwise it also refreshes the name snapshot on their entries in the running contest.
- **`w2_contest_view(p_key_hash text, p_size int) -> jsonb`:** returns `{ now, contest: {id, name, startsAt, endsAt, state: 'upcoming'|'running'|'ended'} | null, next | null, rows: [{name, avatar, image, score, top, you}], held: int, you: {rank, score, held: bool} | null }`.
  - **Which contest:** the running one; otherwise the latest that ended in the last 7 days, unless a newer one has started; otherwise the next upcoming one.
  - **Rows:** each player's best 'ok' or 'approved' entry with a name, ordered by score (highest first), then by `saved_at` (earliest first).
- **Admin functions:**
  - `w2_admin_contests() -> jsonb` (with entry and held counts);
  - `w2_admin_contest_put(p_id uuid, p_name, p_starts, p_ends, p_review) -> uuid`. It refuses overlaps, a start that moves after the contest began, and any edit to an ended or cancelled contest, with readable messages;
  - `w2_admin_contest_end(p_id)`;
  - `w2_admin_contest_cancel(p_id)`;
  - `w2_admin_entries(p_status text, p_contest uuid, p_limit int, p_offset int) -> jsonb`;
  - `w2_admin_decide(p_contest, p_run, p_status)`;
  - `w2_admin_disqualify(p_contest, p_player)`;
  - `w2_admin_run(p_run) -> jsonb`. Its output goes to the function only.
- **`w2_admin_fails`** (`hour`, `net`, `count`; rows older than a day are cleared), with `w2_admin_attempt(p_net text, p_hour timestamptz, p_per_net int, p_total int) -> boolean` and `w2_admin_refund(p_net text, p_hour timestamptz)`: the same counting as Whallion's sign-in limit, in its own table.

- [ ] Write the failing tests:
  - `anon-refused`: every new table and function;
  - `old-rows-untouched`: apply the old migrations, add rows, apply the new one, compare;
  - `overlap-refused`, `start-locked-after-start`, `length-bounds`, `cancel-hides`;
  - one test per entry status rule, named after it: `entry-ok`, `entry-held-suspect`, `entry-held-line`, `entry-approved-grew`, `entry-rejected-sticky`, `entry-before-start`, `entry-after-end`, `entry-v1-ignored`;
  - `name-lock`, `admin-attempts-counted`;
  - `view-states` (none, upcoming, running, ended, ended plus next);
  - `view-one-row-per-player`, `view-ties-earlier-first`, `view-hides-unnamed-and-held`, `view-you-held`.
- [ ] Run `npx deno@2 test -A scratchpad/w2048c/db-test.ts`. It should FAIL.
- [ ] Write the migration, then run it again: all PASS. Commit: "Whale 2048 contests: database (contests, entries, tickets that expire)".

### Task 3: Function, tiles, timing and expiry

**Files:** create `supabase/functions/whale-2048/deck.ts`; modify `supabase/functions/whale-2048/handler.ts`; modify `tools/dev-2048.ts` (a `PORT` env var, already there); run `node tools/sync-backend.js`. Tests in `scratchpad/w2048c/server-test.ts`.

**Interfaces:**
- **deck.ts:**
  - `newDeckKey(): string` (64 hex characters);
  - `deckTiles(key: string, from: number, to: number): string[]`. Each tile is the first 8 bytes, as hex, of HMAC-SHA256(key bytes, `'tile|' + i`), using `node:crypto` `createHmac`.
- **Constants:** `WINDOW = 32`, `IDLE_MS = 30 * 60000`, `MAX_GAME_MS = 24 * 3600000`, `PACE_MAX = 20` moves a second over 16+ moves, `CLOCK_SLACK_MS = 10000`.
- **`start`** returns `{ runId, version: 2, from: 0, tiles: string[32] }`, with no `seed`.
- **`save { key, runId, moves, gaps, final }`** returns today's reply plus `{ from, tiles, contest }`. The tiles run from `used = 2 + moves.length` to `used + WINDOW`.
  - A save with no new moves is allowed. It just returns the window.
  - `gaps` must be an array of finite numbers, one per move, or the reply is 400 `"This game's timing is missing — reload the page."`
  - **Expired** (`touched_at` more than 30 minutes ago, or `started_at` more than 24 hours ago): it calls `w2_close` and replies 410 `{ error, expired: true, score }`.
  - **New reasons:** `clock` and `pace`. `suspect` is now sticky (`run.suspect OR new reasons`), and reasons build up in `tells`.
- **VERSION 1 runs:** the seed replay as today, but gaps are required and the expiry applies. They never get a contest entry.
- **`claim`** uses `w2_claim_v2`. A locked name replies 409 `{ error: 'You can change your name after the contest ends.', until: <ISO> }`.
- **New `contest { key? }`** returns `w2_contest_view` with `p_size = 10`.

- [ ] Write the failing tests:
  - `start-no-seed` (no `seed` key; 32 tiles, equal to `deckTiles`);
  - `never-ahead`: 300 random games with saves at random points; no reply ever holds a tile index of `used + 32` or more;
  - `timing-required` (missing, short or non-numeric);
  - `idle-expiry` and `max-age-expiry` (410, the score kept, `finished_at` set);
  - `clock-reason`, `pace-reason-sticky`;
  - `stale-save` (an older, shorter save changes nothing);
  - `v1-still-saves` (a run made with `w2_start` and a seed replays, needs gaps, and makes no entry);
  - `name-lock-409`, `contest-action`.
- [ ] Run `npx deno@2 test -A scratchpad/w2048c/server-test.ts`. It should FAIL.
- [ ] Implement it, then run the server tests and Task 2's tests: all PASS. Commit: "Whale 2048: tiles 32 at a time instead of the seed, timing required, tickets expire".

### Task 4: Game page, tiles, waiting and the Contest tab

**Files:** modify `whale-2048.js`, `whale-2048.html` and `whale-2048.css`. Tests in `scratchpad/w2048c/ui.js` and `contest-ui.js` (puppeteer-core, `NODE_PATH` = scratchpad tools/node_modules, backend `tools/dev-2048.ts` with `PORT=8797`).

**Behaviour to build:**
- **The game** keeps `tiles: { from, list }` and draws from it. Offline games make tiles locally, with the same feel.
- **Refills:**
  - When 16 or fewer tiles are left, `save(game, false, true)` asks for more.
  - A `wait: true` move shows "Getting the next tiles…" (a polite status) and ignores input until the tiles arrive.
  - Retries come after 1, 2, 4, 8 and 15 s. After that: "Can't reach the server — your game is kept and carries on when you're back."
- **Kept in the browser:** the tiles are persisted. A reload replays the game with `replayDeck`.
- **A saved VERSION 1 game:** one final save (today's way), then a new game. The note says "Your game from before the update was saved."
- **410 expired:** an overlay says "This game timed out after 30 minutes away. Its score (X) was kept." with a New game button.
- **Tabs:** `role="tablist"` with Contest and All-time. Contest is chosen first whenever a contest is shown.
- **The contest header:**
  - the name, and the state line, with the countdown ticking every second from the server-time offset (it pauses while the tab is hidden);
  - the times line, built with `Intl.DateTimeFormat`: the local time, then " · ", then the UTC time;
  - the top 10, drawn with today's row code (`drawBoard`);
  - the "you" line and the held line;
  - after the end, "Contest ended" and "N scores are still being checked".
- **Refreshing:** the board reloads when the page loads, after each saved game, and every 60 s while the Contest tab is visible. An online game saves 15 s before the end.
- **Other messages:** the game-over text adds "Contest: #3" or "Contest: waiting for a quick check". A locked name shows its message in the name status, with the time in your own zone.

- [ ] Write the failing tests:
  - `keys-and-swipes-still-work`, `no-page-scroll`;
  - `refills` (150 moves cause at least 8 refill calls, with no waiting note shown on the local backend);
  - `slow-network` (CDP adds 2 s of latency: the waiting note appears and then clears, and the final board equals the replay of every key pressed);
  - `reload-resumes`, `expired-overlay`, `v1-restore`;
  - `contest-upcoming`, `contest-running-top10-with-whales`, `contest-ended`, `final-save`;
  - `time-zones` (Asia/Manila and America/New_York show different local times and the same UTC);
  - `wrong-clock` (`Date.now` +3 h, and the countdown is still right);
  - `dark-mode`, `phone-375-no-sideways-scroll`.
- [ ] Run `node scratchpad/w2048c/ui.js` and `contest-ui.js`. They should FAIL.
- [ ] Implement it, run them again: all PASS. Commit: "Whale 2048: Contest tab with countdown and local times; the board waits for tiles".

### Task 5: Admin page and admin actions

**Files:**
- create `supabase/functions/whale-2048/admin.ts`, `whale-2048-admin.html`, `whale-2048-admin.js` and `whale-2048-admin.css`;
- modify `handler.ts` (route the `admin_*` actions);
- modify `tools/dev-2048.ts`: it takes `W2048_CONTEST_PASSWORD` from the terminal, or prints a random test password when there is none.

Tests in `scratchpad/w2048c/admin-test.ts` and `admin-ui.js`.

**Interfaces:**
- **The pass** is built as in `supabase/functions/whallion/handler.ts` (`passSig`), with its own label: `'whale-2048 contest pass|' + password`, then `'pass|' + exp`. The bounds: `exp > now` and `exp <= now + 2 h + 60 s`.
- **`admin_login {password}`** counts the try first (`w2_admin_attempt`; the network is an HMAC of the address, never the address itself), compares in constant time, gives a right try back, and replies `{ pass, expires }`. 401 `'Wrong password.'`, 429 `'Too many tries. Wait for the next hour.'`
- **Admin actions:** every other one needs `pass`. Replies: 503 when the secret is under 16 characters; 401 `'Please sign in again.'`; and a body over 8 KB is refused.
  - `admin_contests`;
  - `admin_contest_put {id?, name, startsAt, endsAt, reviewAt}`;
  - `admin_contest_end {id}`;
  - `admin_contest_cancel {id}`;
  - `admin_review {status: 'held'|'decided', contest?, offset?}`;
  - `admin_decide {contest, run, status: 'approved'|'rejected'|'held'}`;
  - `admin_disqualify {contest, player}`;
  - `admin_replay {run}` returns `{ version, moves, gaps, tiles }` (the used tiles, for VERSION 2) or `{ seed }` (for VERSION 1).
- **The page:**
  - **Sign-in:** `admin_login` on the whale-2048 function itself.
  - **The pass** is kept in sessionStorage `'ssow-2048-contest-admin'`, as `{pass, expires}`. The password is never kept.
  - **Tabs:** Contests, To review and Decided.
  - **Dates:** `datetime-local` inputs, with a live "= Mon 22 Dec 12:00 UTC" line under each.
  - **Replay viewer:** uses `Sim.replayDeck` or `Sim.replay` with the icons from `whale-2048-art.js`, at 1×, 4× and 16×, or step by step.
  - **Also:** `noindex, nofollow`; it styles with whallion-admin.css plus a small whale-2048-admin.css.

- [ ] Write the failing tests:
  - `login-right-and-wrong`, `login-limit` (5 per network, 30 in all, a right try given back);
  - `whallion-pass-refused` (a pass from the whallion handler with the same password and server key), and the other way round;
  - `tampered-or-expired-pass-refused`;
  - `every-admin-action-needs-pass`, `503-when-unset`;
  - `overlap-message`, `decide-and-undo`, `disqualify`;
  - `replay-only-that-run`;
  - in the page: `sign-in`;
  - `create-in-manila-shows-utc`, `same-time-next-week`, `edit-end-cancel`;
  - `approve-shows-on-game-page`, `reject-stays-off`;
  - `replay-reaches-same-score`;
  - `keyboard-only`, `dark-mode`.
- [ ] Run them. They should FAIL.
- [ ] Implement it, run them again: all PASS. Commit: "Whale 2048 contests: admin page (contests, review, replay)".

### Task 6: Whole check, review, then STOP for the owner's test

- [ ] Run every suite on the dev files and on the built `_site` (`node tools/build.js`). All PASS. Copy every test script to `originals/w2048-tests/`.
- [ ] A separate reviewer agent (a fresh context, on the most capable model) reviews `origin/main..w2048-contests`. Fix what it finds, test first. Log its findings and rulings in the Session log.
- [ ] **STOP.** The owner tests locally:
  1. run `npx deno@2 run -A tools/dev-2048.ts` (port 8789, the owner's);
  2. open `whale-2048.html?backend=local` and `whale-2048-admin.html?backend=local`, with the dev password printed by the server.

### Task 7: Release, only on "publish it"

- [ ] Follow "Release" above, with tools adapted from `originals/whallion/tests/whallion/` (backup.js, fingerprint.js, rehearse.ts) into `originals/w2048/tests/`.
- [ ] Update this plan's Status and the memory note.

## Status

| Step | State |
|---|---|
| Plan | approved 2026-12-22 |
| 0 Measure | done 2026-12-22: 13 tickets, 3 played games, 391 moves in 30 days; 32 tiles stays |
| 1 Engine v2 | done (6d875cd) |
| 2 Database | done (44d4db0) |
| 3 Function | done (8a75471) |
| 4 Game page | done (0518ece, 0167c95) |
| 5 Admin page | done (f7605e2) |
| 6 Review + owner test | reviewed and fixed (152dc80); the owner tested it locally |
| 7 Release | done 2026-12-22 (merge c582ad5, function v6) |

## Session log

- 2026-12-22: plan written. Live board: 4 named players, #1 = 5,044 (512 tile). The old Whale 2048 test scripts are gone (the scratchpad was cleaned), so new suites are written in Tasks 1–5.
- 2026-12-22: approved, with one change: a separate contests-only password, `W2048_CONTEST_PASSWORD`, so Doc gets no Whallion admin access. Everything else as picked.
- 2026-12-22: built, Tasks 1–5. A separate reviewer agent read the whole branch: 0 critical, 7 important, 8 minor. The 7 and one minor were fixed test-first (152dc80). Suites (in `originals/w2048-tests/`, run `all.sh`): sim 13, db 233, server 71, admin 138, ui 34, contest-ui 27, admin-ui 27, stuck-ui 14, all passing; the four browser suites pass on the built `_site` too.
- Before the release: check read-only which schema citext lives in on live (either works now), and that the owner has set `W2048_CONTEST_PASSWORD`.
- 2026-12-22, released on the owner's "publish it". Backup and rehearsal first (18 of 18 on a copy of the live data). The migration changed none of the 41 old rows, none of the 5 old functions and none of the 504 objects outside Whale 2048; the public key opens none of the 7 tables and 22 functions. Live checks in a real browser: 9 of 9, then the Zz contest and players were deleted. One game nobody had played (0 moves, 21 November) was cleared by the game's own 30-day rule, as before the release.
- The secret `W2048_CONTEST_PASSWORD` was not on Whale-road at the release, so the admin page answers "isn't set up yet" to everyone. It works as soon as the secret is saved there; no redeploy. The admin page's signed-in part is therefore tested locally only.
- Way back: `originals/w2048/backups/2026-12-22-before-contests/` (rollback-functions.sql), the function from a166728, and a revert of c582ad5.

### Decisions made while building

- T2 w2_*_v2 -> T3: every new SQL function takes p_now from the edge function instead of using now() — one clock for tickets, contests and tests — cost if wrong: the function's clock (NTP) decides a contest's end, not the database's.
- T2 w2_runs.shown / p_shown: dropped — tiles handed out are always used+32, so it can be worked out — cost: none.
- T2 -> T5 admin_replay returns gaps but nothing stores them: the entry keeps the move times (w2_entries.gaps), only for games in a contest — cost: ~2 KB a contest game.
- T3 pace check: a budget of 32 moves that refills at 20 a second (instead of moves/time between two saves) — a slow request followed by a fast one would have flagged honest phones — cost: a script can burst 32 moves once.
- T2 disqualify: a w2_outs row keeps the player out of the rest of that contest too, and can be undone — otherwise their next game would show up again.
- T5 tabs: a 4th tab "On the board" (shown scores) so a second account under the review line can be taken off — the plan's honest limit relies on it.
- T2 view.you: held is the held score (or null) and named is added — the page's copy needs both.
- tests are written straight into originals/w2048-tests/ (main folder, git-ignored, durable) instead of the scratchpad + a copy — nothing to lose when Windows cleans the temp folder.
- Task 2: an entry keeps moves_n (its move count) and last_at (its last save), so a game that went on after the contest is reviewed and replayed as it stood at the end — cost: two small columns.
- Task 2: approving sends the score the reviewer saw; if the game grew since, it's refused ("reload the list") — otherwise an unseen score could be approved.
- Task 2: changing the review line re-sorts what's already there (lower: shown scores at/over it are held; higher: scores held only for the line are shown) — the line would otherwise mean two things in one contest.
- Task 2: the 1 hour–31 days limit is checked when creating/editing, not as a table rule, so "End now" works in the first hour. A new contest can't start in the past (5 minutes' grace, for "now").
- Task 3: the clock and pace checks apply to VERSION 2 games only; a VERSION 1 game still open at the release keeps the old checks (plus required timing and expiry) — the old page times moves with a clock that can jump.
- Task 3: re-sending the last save of a finished game answers like the first time instead of "already over" — a lost reply would otherwise look like a failed save, and there are more saves now.
- Task 4: the page also saves a minute after your last move, and at 15 s and 3 s before a contest ends — otherwise up to 15 moves could miss the end or a time-out; cost: a few more calls.
- Task 4: a new game's answer carries the server's time (now), so "this game started before the contest" doesn't depend on the device's clock.
- Task 4: the boards reload at once when a game ends, you join a contest or a check is needed; during a game at most every 30 s (the plan said after every save; saves are now every ~16 moves) — cost: a rank can be 30 s old.
- Task 4: the live address asks for the Tokyo region (forceFunctionRegion), next to the database — cost: if that region is down the game goes offline until it's back.
- Task 4: a game opened in two tabs: the tab that falls behind stops with a message, since the server only hands tiles to one line of play.
- Task 5: no replay of VERSION 1 games (they never enter a contest), so admin_replay takes the contest too and always uses tiles.
- Task 5: a disqualify button also has "Let them back in"; both ask or can be undone.
- Task 5: "Cancel contest" is offered only before the end; an ended contest leaves the page by itself after 7 days.
- Final: 32 tiles of lookahead, two browsers = two players, believable forged timing, starting many games for a good opening — the plan's honest limits; review and "On the board" are for these — cost: a careful cheat under the review line needs a human eye.
- Final: anyone can use up the 30 sign-in tries an hour — same design as Whallion's; sign-ins already made keep working — cost: Doc may have to wait for the next hour.
- Final: a player with no name at the end stays off that contest's final board — the page asks for a name after every save — cost: someone who ignores it misses out.
- Final: browsers may keep the old page for ~10 minutes after release — it plays on, saves, and says to reload — cost: none lasting.
- Final: the next contest is also announced while one runs, and the admin page says where a new contest shows — the smallest fix for Important 6.
- Final: the last save also keeps being retried after you press New game — otherwise pressing it in a tunnel would lose those points — cost: closing the page before it lands still loses the unsent moves.
- Final: over half the moves under 45 ms (zeros included) flags a game of 150+ moves — shorter games aren't judged on rhythm, as before — cost: a short scripted game can still get by, with a small score.

### Small things left for later

- scores of a cancelled contest still show in To review, though its count leaves them out
- with over 50 waiting scores, "Show more" after deciding some skips a few until the list is reloaded
- "Start now" within a minute of "End now" can be refused as an overlap
- two rare same-moment cases in the database: a whale change during a save can fail and be retried; a disqualification at the very moment of a new game's first save can miss that game
- rejected, disqualified, then let back in: the row says "Waiting for you" until reloaded, but it stays rejected
- the "your game is kept" message doesn't mention the 30-minute limit
- an unused variable in whale-2048-admin.js
