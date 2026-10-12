Status: accepted with fixes

# CV-183 off-app opponent suggestion — Codex Third review

Reviewed author tip `1fbf6253` (`codex-og/offapp-opponent-suggest`) in one round.

## Decision

The slice is accepted. The shared matcher is bounded and deterministic, the live and mock services
use the same public/active/non-home eligibility rules, and selecting a result carries the exact squad
into the existing squad-challenge path without removing the off-app fallback.

One P2 API-contract defect was corrected during review: an empty or overlong `name` query threw a raw
Zod error inside `apiResponse`, which classified invalid client input as HTTP 500. The route now maps
that request validation failure to `validation_failed` / HTTP 422. A route regression suite pins the
legacy no-query behavior, typed-name dispatch, invalid input, and authentication boundary.

The prompt test previously proved only that the expected copy rendered. The review adds executable
press coverage for both outcomes—returning the exact suggested squad and preserving the different-team
fallback—and gives the fallback control an explicit accessibility label.

## Verification

- Shared/mobile/web focused fast run: 5 files, 81 tests passed.
- Complete fast gate: 311 files, 2,915 tests passed in 19.77 seconds.
- Real-database opponent-suggestion run: 1 file, 8 tests passed.
- `@campus-ball/shared`, `@campus-ball/mobile`, and `@campus-ball/web` typechecks passed.
- `git diff --check` passed.
- No schema, migration, production write, or full release run was needed for this bounded review.

## Failure-sensitivity evidence

- Raising the fuzzy-match minimum so close names could not match failed 3 matcher assertions.
- Removing the public-squad eligibility predicate failed 3 database assertions, including the new
  off-app lookup case.
- Disconnecting the suggestion press handler failed the interaction assertion.
- Before the route correction, the new invalid-query cases failed with HTTP 500 instead of 422; the
  restored implementation passes both cases.

Next owner: merge seat. Required reasoning: Sol medium. Immediate next action: merge this accepted
review branch into `feature/matchday`. Blocker before the following stage: only the merge seat may
perform that merge.
