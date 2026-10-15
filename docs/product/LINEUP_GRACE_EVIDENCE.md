Status: ready for review

# Twenty-minute lineup and check-in grace window (#228 / #229)

Branch: `codex-new/lineup-grace`. Base: `origin/feature/matchday` at `0c3e340e`.
Claim: `6d72ff92` (`start: lineup grace window`). Reviewer: Codex Third, Sol medium.

## Decision and scope

Use a lineup-specific window rather than extending match status. `LINEUP_GRACE_MS` is twenty
minutes; `lineupClosesAt` derives its deadline from the existing scheduled end. Server and mock
lineup save/generate guards use this deadline. Existing ownership, side selection, revision,
roster eligibility, and opposing-lineup visibility rules remain in force.

Status still becomes completed at scheduled end. The owner approved #229 after the initial #228
submission: check-in now closes with the lineup, twenty minutes after scheduled end, and newly
scheduled attendance jobs close then too. The rating window and reveal remain anchored to scheduled
end, not attendance close. Opponent sharing settings and automatic roster refresh retain their
existing scheduled-end cutoff.

The match screen keeps its existing formation, exposes its lineup actions during grace even
when status is completed, and shows `Running over? Lineup stays open until 5:20 PM` using the
squad's timezone. Live detail refresh continues every twenty seconds until grace expires.
The editor refuses a stale Save tap after the deadline and shows its closed state when reloaded.
Home's existing Next match card retains its formation and also displays the grace notice when
the match is still the hero; Home selection itself is unchanged.
The Home card schedules local clock updates at scheduled end and grace close, so an already-open
card's notice appears and expires without waiting for a network refresh.
Home also offers check-in for a completed match during grace even when it has left Next match.
The manual card, automatic check-in preflight, and notification's I'm here path all reach the
extended server gate. A successful check-in after kickoff is late, including during grace.

## Existing attendance jobs (#229)

No deployed job is cancelled, rewritten or rescheduled by this branch. The latest recorded
`qstash.scheduled` attendance-close entry selects the old boundary only when its `notBefore`
equals this match's current scheduled end. Its existing roster snapshot, source exclusions,
checked-in exclusion, dropout rules, event deduplication and host succession remain unchanged.
Thus an existing old job can still mark its qualifying absent players at scheduled end. This is
the owner-requested legacy exception; the new no-premature-marking guarantee applies to new jobs.

New or unrecorded schedules use end + 20 minutes. A recorded job from a different kickoff does
not relax this boundary. The reminder gate accepts the recorded legacy time, rejects stale times,
and refuses an early current attendance delivery before recording a durable due marker, allowing
a later retry to claim it. The adjudicator independently enforces the same persisted boundary.
An old job's repeat remains idempotent. Legacy jobs without a recoverable schedule entry do not
receive an early-close exemption.

Check-in remains open during grace even on legacy matches: it can change an unchecked no-show row
to late after the old job ran. Existing event history and any old host succession are retained;
this change does not rewrite earlier adjudication or reassign the host back. The reviewer should
consider this explicit legacy limit alongside the owner's request to retain existing job times.

Rating reveal is still scheduled for scheduled end + 24 hours. The attendance callback registers
that same stored reveal timestamp twenty minutes later for new matches; it does not move reveal.
The seven-day QStash admission check reserves the extra twenty minutes for the later close job.

## Boundary evidence

- Ordinary lineup generation and save succeed at end + 19 minutes. Both fail at exactly + 20.
- Home and away side saves succeed at + 19 and fail at + 20 in the database and mock.
- Both server chairs retain their placed players and completed status during grace; check-in is
  open before +20, then closed. Rating reveal remains end + 24 hours.
- Real match-screen tests for both chairs expose Edit lineup and the notice at + 19, then hide
  Edit at + 20.
- The real editor renders its pitch and submits a save at + 19. An already captured Save handler
  submits nothing at + 20, and a render at that deadline shows `The lineup is closed.`
- Deadline copy uses pitch-local time and is absent before scheduled end and after grace.
- Real database check-ins at +19 return late and persist the timestamp; +20 is refused without a
  row write. Mock and automatic-client boundaries agree, and completed status permits the prompt.
- New attendance close is refused at +19 without a no-show or close event and succeeds at +20.
  A recorded legacy job closes at the original end and repeats idempotently. A stale old schedule
  cannot grant early adjudication. Early current deliveries create no durable due claim.

## Validation

- Focused server/mock/client run: 7 files / 147 tests passed, followed by the expanded real-screen
  witnesses: 2 files / 18 tests passed.
- #228 gate: full workspace typecheck; 378 files / 3,775 tests passed in 99.80 seconds.
  An earlier #228 gate also passed (123.03 seconds), before the Home card's boundary-clock correction.
- #229 focused run: 11 files / 193 tests passed before the final stale-schedule witness was added.
- Combined #228/#229 full workspace typecheck: passed.
- Combined final release gate: collection parity 378 files; 378 files / 3,783 tests passed in
  78.91 seconds. The first combined run had 4 scripted attendance-test failures because their
  positional query answers omitted the new schedule lookup. All real database cases passed.
  Those answer lists were corrected; the scripted file passed 25/25 before the clean final gate.
- `git diff --check`: passed.

Dependencies reuse the installed local store through worktree links. pnpm's dependency preflight
attempted to reinstall that linked tree and refused without changing it; validation disables that
preflight through a command-local environment setting. No package installation was performed.

Next owner: Codex Third. Required reasoning: Sol medium. Immediate action: review the lineup-only
deadline plus the owner-approved check-in/attendance extension as one batch, including legacy jobs.
The exported `attendanceClosesAt` and `lineupClosesAt` functions are preserved for Third's #230
actual-full-time follow-up. Blocker: independent acceptance before
integration; deployment and app publication remain with the owner.
