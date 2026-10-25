Status: accepted with fixes

# Board card #368 — "New player to rate" push when a player is added after people rated

Independent review: `codex-og/review-368`, evidence in `REVIEW_NEW_PLAYER_TO_RATE_372.md`.

Branch `claude-new/new-player-to-rate`, base `main` @ `296a20ea`. Owner, Sat 2026-10-24, after
Carmel was added to the 10-24 Mandem FC game after full time. Reviewer: not Claude New.
Server only: no migration, no contract change, no app update (the push opens the existing
`/rate/<match>` screen).

## The gap

Adding a player sent no rating push. Both rating prompts go only to players who have **not rated
anyone**: "Rate players" (`rate_now`, at attendance close) and "Your teammates are waiting"
(`rate_reminder`, four hours before reveal), each once per player per match. So everyone who had
already rated never heard there was someone new, and a player added late could reach the reveal
with few or no ratings.

## What it does

`notifyNewPlayerToRate` (`apps/web/src/server/push/new-player-to-rate.ts`), called by `addPlayer`
after the add commits whenever an account is added. Best effort: a failure is logged and never
fails the add.

Recipients are players who:
- have **submitted at least one rating** in this match (those who have not are left to the existing
  prompts, which still reach them);
- **would be offered the new player** on the rating screen — `showAsRatingCandidateToViewer`, the
  shared rule, which checks participant eligibility and the candidate's attendance, refuses rating yourself, and applies the
  cross-squad opt-in for squad-vs-squad;
- **have not rated the new player yet** (checked again just before sending);
- have **no block either way** with the new player — a push naming a blocked person would undo
  the block, the same reason the squad-join notice drops blocked pairs;
- have **results pushes on**.

Copy: **"New player to rate"** — "Carmel Endalkachew was added to Manchester UTD - a cry for help.
Add your rating before ratings reveal at 11:32 AM." Once per recipient per new player (a
deterministic event id claimed in the same transaction, like the rating prompts). Nothing is sent
once the window has closed or ratings are revealed, re-checked after commit.

Review #372 additionally refreshes the production clock for each delivery and rechecks current
participants, blocks in both directions, squad suspension, and the receiving player's opponent
opt-in before sending. A claim is not permission to send after the audience changes. Results
preferences are still rechecked by the common transport gate. This adds reads on this exceptional
post-add delivery path only; no polling, dependency, schema or ordinary profile/match read changes.

## Tests

`new-player-to-rate.database.test.ts` (7), real PostgreSQL, through the real `addPlayer`:
exactly the players who rated and can rate him are told (not the host or a player who has not
rated, not one with results pushes off, not one with a block, not the new player); the copy, the
rate URL and once-only delivery; anyone who already rated him is skipped; nothing after the window
closes or after reveal; nothing for a roster member who did not play; the new player never gets
their own push even after rating others; nothing for an add before kickoff.

**Mutations 8/8 caught**: `addPlayer` never sends it; players who have not rated included; blocked
pairs included; those who already rated included; results preference ignored; no once-only claim;
closed window ignored; reveal ignored. Three checks I first wrote were **redundant with the shared
rule** (new player played, rater played, not yourself); their mutations survived, so they were
removed rather than kept as untested code, and the tests above pin the behaviour through the rule.

`pnpm -s typecheck` exit 0; `pnpm test:fast` 468 files / 4,167 tests; affected database files
(all of `server/push`, add player, parity probe, full time) 7 files / 190 tests.

## Lifecycles (protocol rule 7)

Audience comes from `ratingMembers` at send time: **account deletion** (no account row) and
**suspension** of a profile or squad drop the person; **leaving a squad** drops them (current
membership only); **blocks** are excluded explicitly; **cancellation** and **reveal** stop it. No new
stored state beyond the delivery events.

## Not covered

- Other ways a player becomes rateable after people have rated — **vouching someone present** or
  **attendance repair** after close — still send nothing. Same shape; worth a follow-up card.
- Today's game: Carmel was added before this is deployed, so today's raters will not get this push.
- **#369** (early reveal can fire before anyone rates a late-added player) is a separate decision.
