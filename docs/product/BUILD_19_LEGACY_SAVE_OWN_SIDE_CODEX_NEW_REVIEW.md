Status: accepted with fixes

# Codex New review — frozen Build 19 own-side lineup save

This is the assigned release-blocking one-round review of
`codex-og/legacy-save-own-side` at `bf3a749`, performed at Sol Medium under the ACTIVE
ASSIGNMENTS protocol even though the board labels the server compatibility boundary High. Review
branch: `codex-new/review-legacy-save`.

## Verdict

The correction is sound. On a squad match, legacy `saveLineup` now distinguishes an absent
opposing assignment from an explicitly supplied opposing assignment:

- absent opponent rows are outside the write claim and remain stored unchanged;
- supplied opponent rows are compare-only and must match stored team, position, and ordinal;
- a supplied row for an unassigned opponent is rejected;
- the opposing colour remains compare-only;
- only the represented side is written and marked manual.

Production and mock implementations apply the same rule. Both home and away chairs are exercised.
The response preserves opposing starters and bench rows, while an empty own-side request clears
only the represented side.

## Reviewer fix

The submitted regression proved an opposing bench for each chair but did not explicitly leave a
bench row on the represented side in the same save. Because the dispatch requires a bench on
either side to remain unaffected, I strengthened the database and mock table-driven cases to seed
both an own-side bench and an opposing bench. Each remains unassigned after the own-side save.
This is test-only P2 coverage; runtime semantics are unchanged.

## Independent mutation proof

I restored the previous comparison in both production and mock, then reran the focused set. Five
cases failed with `lineup_conflict`: home and away database witnesses, home and away mock witnesses,
and the empty own-side clear. Restoring the submitted correction returned the focused set to
2 files / 80 tests passing. The mutation was not committed.

Existing explicit two-squad witnesses separately prove that exact opposing rows are accepted while
a changed opposing slot or colour is rejected before a write, with stored rows and event count
unchanged.

## Validation

| Check | Result |
|---|---:|
| Focused production + mock set | 2 files / 80 tests passed |
| Both chairs, own and opposing bench preservation | Passed |
| Previous-comparison mutation | 5 expected `lineup_conflict` failures |
| Workspace typechecks | shared, db, web, and mobile passed |
| Collection parity | Exact, 269 files |
| Single full test execution | 269 files / 2,929 tests passed in 129.40 s |
| `git diff --check` | Clean |

Validation used an ignored no-install dependency shell with workspace package links pointed back to
this checkout. No install, migration, generated artifact, feature/main merge, build, deployment,
production write, EAS publication, or release action was performed.

Next owner: Claude OG, merge/release orchestration seat. Required reasoning: Sol Medium under the
active protocol. Immediate next action: take the accepted correction plus the reviewer test
strengthening into the batched Build 19 server update. Following-stage blocker: assembled
feature-line gate and the owner's release process; this review authorizes no deployment or release.
