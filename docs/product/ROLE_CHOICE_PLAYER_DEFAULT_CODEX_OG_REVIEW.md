Status: accepted with fixes

# Player-default and demo fixes — Codex OG review

Reviewed `claude-og/role-choice-player-default` at `d2f0987e` on top of the accepted organiser-tour
slice. Review branch: `codex-og/review-role-choice-player-default`.

## Verdict

The submitted behavior is ready to integrate. Playing is the explicit default, the organiser card
alone uses the compact treatment, the subtitle matches that default, and counted forfeits name the
home, away, or both-squads forfeiting side. The competition screen supplies the displayed squad
names to the platform-neutral formatter, so the note is correct from both fixture chairs.

The reviewer made one P2 test-only correction inherited from the organiser-tour base: three
source-wiring assertions still required the superseded player-only redirect shape. They now assert
the accepted role-choice/onboarding guard, the mode-aware tour guard, and the player-versus-
organiser onboarding destinations. No production code was changed by the review.

## Evidence

- Clean focused suites: 2 files / 19 tests passed.
- `DEFAULT_ROLE = 'organizing'` mutation: 2 failures.
- `isCompactRoleCard(...) => false` mutation: 1 failure.
- Swapped home/away forfeiting-side names: 1 failure; retained cases also cover both squads.
- Restored focused rerun: 2 files / 19 tests passed.
- Repository typecheck: all four workspace projects passed.
- Collection parity: exactly 298 files.
- Corrected full release gate: 298 files / 3,165 tests passed.

The first release attempt used a dependency junction into the Build 20 worktree and was discarded:
it imported that worktree's `Real Ballers` shared config into this branch and could not resolve the
remaining workspace packages. The isolated offline dependency layout removed that contamination;
the clean gate above is the review result.

This slice adds no persisted state, new role, recipient, lifecycle transition, migration, runner,
fixture, or collection behavior. Account deletion, cancellation, suspension, decline, step-down,
and squad-leaving flows therefore have no new state to clear or project.
