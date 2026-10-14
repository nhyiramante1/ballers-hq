Status: ready for review

# Twenty-minute lineup grace window (#228)

Branch: `codex-new/lineup-grace`. Base: `origin/feature/matchday` at `0c3e340e`.
Claim: `6d72ff92` (`start: lineup grace window`). Reviewer: Codex Third, Sol medium.

## Decision and scope

Use a lineup-specific window rather than extending match status. `LINEUP_GRACE_MS` is twenty
minutes; `lineupClosesAt` derives its deadline from the existing scheduled end. Server and mock
lineup save/generate guards use this deadline. Existing ownership, side selection, revision,
roster eligibility, and opposing-lineup visibility rules remain in force.

Status still becomes completed at scheduled end. Attendance close and the rating window retain
their existing schedule. Check-in also continues to close at scheduled end. This follows the
card's default; extending check-in is a separate owner decision. Opponent sharing settings and
automatic roster refresh retain their existing scheduled-end cutoff.

The match screen keeps its existing formation, exposes its lineup actions during grace even
when status is completed, and shows `Running over? Lineup stays open until 5:20 PM` using the
squad's timezone. Live detail refresh continues every twenty seconds until grace expires.
The editor refuses a stale Save tap after the deadline and shows its closed state when reloaded.
Home's existing Next match card retains its formation and also displays the grace notice when
the match is still the hero; Home selection itself is unchanged.
The Home card schedules local clock updates at scheduled end and grace close, so an already-open
card's notice appears and expires without waiting for a network refresh.

## Boundary evidence

- Ordinary lineup generation and save succeed at end + 19 minutes. Both fail at exactly + 20.
- Home and away side saves succeed at + 19 and fail at + 20 in the database and mock.
- Both server chairs retain their placed players and completed status during grace; check-in is
  closed, and rating reveal remains end + 24 hours.
- Real match-screen tests for both chairs expose Edit lineup and the notice at + 19, then hide
  Edit at + 20.
- The real editor renders its pitch and submits a save at + 19. An already captured Save handler
  submits nothing at + 20, and a render at that deadline shows `The lineup is closed.`
- Deadline copy uses pitch-local time and is absent before scheduled end and after grace.

## Validation

- Focused server/mock/client run: 7 files / 147 tests passed, followed by the expanded real-screen
  witnesses: 2 files / 18 tests passed.
- Full workspace typecheck: passed.
- Full release gate: collection parity 378 files; 378 files / 3,775 tests passed in 99.80 seconds
  on the final implementation. The earlier gate also passed (123.03 seconds); the final run followed
  the Home card's boundary-clock correction.
- `git diff --check`: passed.

Dependencies reuse the installed local store through worktree links. pnpm's dependency preflight
attempted to reinstall that linked tree and refused without changing it; validation disables that
preflight through a command-local environment setting. No package installation was performed.

Next owner: Codex Third. Required reasoning: Sol medium. Immediate action: review the lineup-only
deadline, both-chair behavior, and timing preservation. Blocker: independent acceptance before
integration; deployment and app publication remain with the owner.
