Status: submitted

# Board card #328 — a single grudge can only pull a day rating one star from the median

Branch `claude-new/robust-day-rating`, base `main` @ `dc58e7b0` (rebased over #324–#326; one import conflict in `match/service.ts`, resolved by keeping both). Owner decisions Tue 2026-10-20, card
written by Claude OG. Reasoning: high. Reviewer: not Claude New — the merge seat's choice.

**No migration, no contract change, no app update.** The rule each reveal used is recorded in the
lateness audit every reveal already writes (an immutable `events` row), so 0044 is not needed.

## The rule

For one match's ratings of one player: clamp every rating to `[median − 1 star, median + 1 star]`
(12.25 engine points per star), then take the mean. Even counts use the middle two's average.

| Ratings (stars) | Before (plain mean) | After |
|---|---|---|
| 4.5, 4.5, 1 — one grudge | 67 | **83** |
| 4.5, 1.5, 1 — most of the room rated low | 47 | **33** |
| 2, 2, 5 — one friend boost | 60 | **47** |
| any honest consensus (all within a star) | unchanged | unchanged |

The overall-rating formula is not touched: prior weight 1, 10-match window, n/(n+2), 50–99 clamp. It
receives the robust match score as its input.

## One function

`packages/shared/src/rating/match-mean.ts`: `robustMatchMean(values, capPerSide)` and
`matchRatingMean(values, averaging, unit)`. **The plain mean is the same function with an infinite
cap**, so every average of one player's ratings for one match goes through one piece of code and
the only choice a caller makes is the rule. After the change, a grep for sum-then-divide over ratings
finds only that function (and the stored spread, below).

| Where | Before | Now |
|---|---|---|
| Server reveal, `ratingAggregates` → overall input, lateness raw score, history | plain mean | `matchRatingMean(…, DAY_RATING_AVERAGING, 'engine')` |
| `receivedRatingResult` → the player's own stars | plain mean, recomputed on every read | `receivedAverageStars(stars, recordedAveraging(audit))` |
| `dayRankingForMatch`, `recapRatingsForMatch`, podium, result card | own inline means | the recorded audit first (as before); fallback via `matchRatingMean(…, LEGACY…)` |
| Mock reveal and reads | plain mean | same rule, same recording; stars re-read by the recorded rule |

The stored `ratingsStdDev` stays the raw ratings' spread about their plain mean — the same value as
before; it is stored, never read.

## Future reveals only

**Every reveal already writes a per-player lateness audit** (`rating.lateness.applied`) whose
`rawEngineScore` is the match average, and every surface that shows a revealed number already prefers
that audit — the ranking, podium, result card and recap use its `adjustedDayScore`, and the player's
own card uses it through `revealedDayScore`. So the audit is where the rule belongs:

- A reveal now writes `averaging: 'median_clamp_1_star'` into each audit, computed with the new rule.
- **An audit without `averaging` is a reveal from before #328** and is read as the plain mean
  (`recordedAveraging`). A reveal from before lateness audits existed (#272) has no audit at all and
  takes the fallbacks, which are pinned to the plain mean.
- The only number that was recomputed live from stored ratings, `receivedRatingResult.averageStars`,
  now follows the recorded rule, so an old game's stars stay 3.3 where they were 3.3.
- An attendance correction (`recomputeLatenessInTransaction`) rebuilds the audit from the prior raw
  score and **carries `averaging` forward**, so a correction never changes the rule a game used.

**Schema:** `latenessAuditSchema` gains an optional `averaging` enum. `ratingAdjustmentSchema` — the
part that goes on the wire — is unchanged, so no client sees a new field. Older audit rows parse as
before.

**Deploy order:** server only. The rule applies to reveals that run on the new deployment; a reveal
that fires before the deploy keeps the old rule permanently, by design. Tonight's game reveals about
16 h after full time, so the deploy needs to be live before then. The demo's mock picks the rule up
with the next app live update; production numbers do not wait for it.

## Verification

- `pnpm typecheck`: all four workspaces, exit 0.
- New tests: `rating/match-mean.test.ts` (15: the owner's examples, 3/5/15 raters, one and several
  grudges, honest low, split room, friend boost, ties, even counts, engine/star agreement, plain-mean
  identity, refusals, received stars by rule); `mock/robust-day-rating.test.ts` (2);
  `server/rating/robust-day-rating.database.test.ts` (4, real PostgreSQL); one parity-probe case.
- **The real-database test that matters:** a game revealed the old way — written exactly as the
  pre-#328 `revealRatings` wrote it, with and without a lateness audit — keeps its stars (3.3), day
  score, ranking, podium, result card and recap through a later reveal of tonight's game under the
  new rule; the old history row keeps the plain score and the overall equals
  `computePlayerRating([plain, robust])`. A game revealed now reads 4.2 stars and ~84 on every surface,
  and the ranking, podium and result card show the same number as the player's own card.
- Affected database files: 12 files / 318 tests passed (every `server/rating` and parity file, match service,
  day ranking, podium card, result card version, result, not-played, the new summary list,
  squad settings).
- `pnpm test:fast`: 451 files / 4,029 tests passed. Full gate left to Claude OG, per the card.

**Mutation matrix — 14/14 caught, rerun after the rebase.** Each mutation applied alone, the named tests run, the file
restored and checked byte-for-byte:

| # | Mutation | Caught by |
|---|---|---|
| M1 | shared function ignores the clamp | unit (5 red) |
| M2 | server reveal averages with the plain mean | database (4 red) |
| M3 | server reveal does not record the rule | database (2 red) |
| M4 | `receivedRatingResult` ignores the recorded rule | unit (1 red) |
| M5 | match read does not pass the recorded rule | database (2 red) |
| M6 | attendance correction drops the rule | database (1 red) |
| M7 | an unrecorded (old) reveal read as the new rule | database (2 red) |
| M8 | ranking fallback on the new rule | database (1 red) |
| M9 | recap fallback on the new rule | database (1 red) |
| M10 | podium fallback on the new rule | database (1 red) |
| M11 | result-card fallback on the new rule | database (1 red) |
| M12 | mock reveal on the plain mean | mock + parity (1 red) |
| M13 | mock does not re-read stars by the rule | mock + parity (1 red) |
| M14 | audit builder drops the rule | database (2 red) |

## Lifecycles (protocol rule 7)

The rule is applied once, at reveal, to the ratings rows that exist then, and recorded in an immutable
event — no new state that any lifecycle has to clear. Checked: **cancellation** and **not-played**
skip the reveal before averaging; **account deletion** leaves anonymised rating rows, averaged as
before; **suspension, decline, step-down, leaving a squad** change visibility or roles, not ratings
or audits; **attendance correction** after reveal carries the recorded rule (M6). No new role.

## Not covered, stated rather than left to be found

- The mock's `refreshNotPlayedRatings` fallback (a pre-#328 demo fixture's overall after a not-played
  toggle) is routed through the shared function on the plain mean, but no test pins it.
- Engine and star averages of the same ratings can differ in the last decimal, because stored engine
  scores are rounded to whole points before conversion. Every surface reads the audit's engine-based
  score except the own card's `averageStars`, which is shown to one decimal; the parity probe and the
  database test both pin 4.2 for the owner's example.
- No production check: it waits for the deploy and the next reveal.
