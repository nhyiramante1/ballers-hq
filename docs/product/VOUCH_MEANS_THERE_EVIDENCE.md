Status: submitted

# Vouch means there and check-in nudge evidence

Branch: `codex-third/vouch-means-there`
Base: `origin/feature/matchday` at `c2198f4f`

## Delivered

- Played, non-cancelled matches now run attendance review even when they never locked. Their confirmed-at-close roster is recorded with `snapshotSource: "confirmed_at_close"`; locked matches retain their historical lock snapshot and cancelled matches still skip.
- Rating eligibility now uses one shared rule: a participant attended when they checked in or their accepted attendance is `present`. Server writes, match projections, mobile presentation, and the mock all use that rule for raters and ratees.
- The 20-minute reminder always tells confirmed players to check in on arrival while preserving the at-risk warning. A deduplicated `checkin_nudge` is scheduled for kickoff plus ten minutes and targets only confirmed players without a check-in.
- Competition fixtures no longer create a required ball role.
- Match detail and summaries expose optional `viewer.hasRatingCandidates`. Current clients suppress impossible rating prompts and `unrated` marks when it is explicitly false; absence remains compatible with older servers.

There is no kickoff-edit API in this base: the existing match-details edit accepts only title and notes. The nudge is included by the common scheduler at every current match-creation entry point, so any future kickoff-edit path must use the same cancel-and-reschedule service before it ships. Existing matches are intentionally not backfilled.

No database migration is required.

## Product witnesses

- Real PGlite sequence: a never-locked played match marks the confirmed no-show, records the confirmed-at-close source, accepts the host's vouch, and then accepts a rating involving the vouched player.
- A cancelled never-locked match records `attendance.close.skipped` and does not mark players.
- Both a vouched rater and a vouched ratee work without check-in timestamps.
- The nudge recipient query includes exactly confirmed, not-checked-in devices; checked-in, waitlisted, and out players are excluded.
- A duplicate nudge delivery does not call the push sender.
- A lone attendee has no rating prompt or `unrated` mark; adding an attended candidate restores it.
- Competition fixture creation leaves `match_roles` empty.

## Validation

- Focused restored suites: 3 files, 126 tests passed.
- Broader focused implementation set: 9 files, 195 tests passed.
- Fast gate: 293 files, 2,769 tests passed in 46.37 seconds.
- Database gate: 43 files, 639 tests passed in 446.30 seconds.
- Typecheck: web, mobile, shared, and database packages passed.
- Diff hygiene: `git diff --check` passed.

### Mutation proof

Temporarily removing the `attendance === "present"` arm from the shared `attended` rule failed both the shared rating witness and the mobile vouched-player witness (2 intended failures across 2 files). Restoring the rule returned the scoped set to 3 files and 126 passing tests.

## Release coordination

This changes server rating authority and mobile rating presentation. Per the owner decision, the server merge to `main` and the mobile live update must be coordinated together. Reviewer: Codex New. Merge owner: Claude OG.
