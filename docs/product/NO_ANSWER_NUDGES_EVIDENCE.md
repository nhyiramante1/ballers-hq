Status: submitted

# No-answer nudges

## Scope

- Base: `origin/feature/matchday` at `0906829f`.
- Branch: `codex-new/no-answer-nudges`.
- Adds `no_answer_5h` and `no_answer_short_2h` to the existing reminder lifecycle.
- No migration, production write, deployment, or client change.

## Behaviour

- New matches schedule a five-hour nudge and a two-hour “still needs” nudge beside the existing reminders. A no-answer kind whose scheduled instant was already past when creation began is not registered; existing matches are not backfilled.
- The five-hour kind is due while filling, locked, or at risk. Below lock it names the recipient's squad and that side's remaining player count; when locked it says the ball is on.
- The two-hour kind is due only while filling or at risk. It is skipped once locked.
- An eligible recipient is an active iOS-token-owning member of an active match side with notifications on, playing mode selected, no block in either direction with the host, and no `match_players` row for the match. The host and neutral organiser are excluded. Away members join the audience only after their side accepts.
- For two-sided matches, each side's threshold, confirmed count, name, and membership are evaluated independently. A below-lock side that already meets its own threshold is not told it needs zero players.
- Both pushes retain the match slug. The existing per-kind due event makes retries duplicates, and existing scheduled-message cancellation covers both new kinds.

## Existing lifecycle checks

- Account deletion removes the account's push tokens and squad memberships, so the audience query can no longer reach it.
- Account suspension is checked directly on the live profile and excludes the member.
- Match cancellation makes both kinds ineligible at due time and the existing event-driven cancellation path cancels their scheduled message IDs.
- An away decline never creates an accepted away side, so its members do not enter the audience.
- Organiser step-down is read from the current match row; the current host remains excluded and an absent organiser adds no stale identity.
- Leaving a squad removes the live membership row that the audience query requires.

## Evidence

- Fast reminder, parser, copy, schedule, and late-creation tests: 56 passed.
- Real-database audience, side partition, delivery, and due-claim tests: 31 passed.
- Both-chair check: one accepted squad match is read from home and away membership chairs; each receives only its own token, squad name, and side-specific remaining count.
- Scoped shared, database, and web typechecks passed (web after Next route type generation).
- Required mutation: removing the `match_players`-row exclusion failed the audience witness with all four answered tokens (`in`, `out`, `conditional`, `waitlist`) present. Restoring the guard returned the database file to 21/21 passing.
- First full release result retained: collection parity passed at 337 files; 336 files and 3,424/3,425 tests passed in 586.01 seconds. The sole failure was the pre-existing `qstash/service.database.test.ts` harness creation/reset `beforeEach` exceeding its 10-second hook timeout (10.542 seconds), not an assertion. That whole file passed in focused database validation in the same work run.
- Final-tree release gate after the suspension lifecycle guard: collection parity passed and **337/337 files, 3,425/3,425 tests passed** in 587.53 seconds.

## Review boundary

Claude OG should review the new reminder vocabulary, creation-time stale suppression, side-specific audience query, copy grouping, and lock disposition as one server-only change. No worker, migration, production, or client boundary changed.
