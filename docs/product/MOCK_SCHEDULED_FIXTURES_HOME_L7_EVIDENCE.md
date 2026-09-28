Status: submitted

# Mock scheduled fixtures on organiser Home — L7 evidence

Author: Codex OG, Medium
Branch: `codex-og/mock-scheduled-fixtures-home-l7`
Base: `origin/feature/matchday` at `f3d2e890`
Reviewer: Codex New

## Implemented boundary

The demo mock now projects every fixture created by `scheduleCompetitionRound` into the same
`state.matches` collection read by organiser Fixtures Home. The projected match shares the
competition fixture's ID, slug, squads, kickoff and venue, and mirrors the real competition
fixture defaults: neutral organiser ownership, accepted home and away responses, 2-player side
thresholds, 90-minute duration, required ball role, and filling status.

No server, database, route, runner, collection, production behavior, or screen was changed. No
screenshots are required because this is mock-state parity and touches no UI source.

## Witness and mutation

The focused competition workflow schedules a league round, switches the seeded account to
organising mode, and proves the new fixture is both listed by `listMatches` and reachable through
`getMatch` with both squad responses accepted.

Removing only the `state.matches.push(match)` write made that witness fail: the competition still
contained its fixture, but organiser Home could not find the shared match ID. Restoring the write
returned all five focused competition tests to green.

## Validation

- Focused witness on the final rebased branch: `packages/shared/src/mock/competition.test.ts` — 6 tests passed.
- Diff hygiene: `git diff --check` passed.
- Workspace typecheck: all four projects passed with 0 errors.
- Full release gate on the authored L7 delta: collection parity passed at 313 files; 313 files /
  3,259 tests passed in 166.83s. The subsequent rebase added only the independently accepted and
  gated organiser-deletion commit; the focused suite and all four typechecks were rerun afterward.
