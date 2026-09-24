Status: accepted with fixes

# Forfeits — Codex Third review

Reviewed `codex-og/forfeits` at `b3e4915` against `codex-og/organiser-result` under the
active Sol Medium one-round protocol. The product implementation is accepted. The review branch
adds two P3 coverage witnesses for requirements that were implemented but not asserted directly;
it makes no product-code, migration, generated-schema, feature-line, or deployment change.

## Decision

- **Walkover shape:** accepted. `home` forfeiting produces an away win, `away` forfeiting produces
  a home win, and every walkover has null scores. `both` produces a reported result with a null
  winner and is never converted to a draw.
- **Database invariants:** accepted. The existing outcome-value and score-agreement constraints are
  unchanged. The additive forfeit constraint binds each side to its canonical winner/no-winner
  shape and rejects invalid or contradictory rows. The merge seat still owns migration generation.
- **Authority and challenge window:** accepted. Reporting and correction reuse the organiser-first
  result authority; matches without an organiser retain home reporting. Both squad chairs retain
  the existing challenge path and 72-hour finality behavior.
- **Attendance:** accepted. Result reporting does not write player RSVP, check-in, or attendance
  state. The real-database witness compares every player row before and after all three walkovers.
- **Records and head-to-head:** accepted. Single-side results count through their canonical outcome.
  A final double forfeit contributes one loss to each squad, no draw, and no unreported-home result;
  head-to-head derives the same loss from the shared aggregate.
- **Kickoff suggestion and parity:** accepted. Suggestions compare each side's actual checked-in
  count with its own minimum. Server, mock, mobile, public page, event payload, and push copy carry
  the additive forfeit shape consistently.

## Reviewer-owned P3 coverage fixes

1. Extended the double-forfeit aggregate witness through `squadHeadToHead`, directly pinning the
   queued requirement instead of relying only on its call into `squadResultRecord`.
2. Extended public-result copy coverage for home-side and away-side forfeits, complementing the
   existing double-forfeit witness.

## Adversarial evidence

- Temporarily mapped double forfeits to draws in the aggregate. The focused suite failed with one
  draw and zero losses where one loss and zero draws were required, including the direct record
  assertion restored on the final tree.
- Temporarily mapped the server's double-forfeit report to `draw`. The real database suite failed
  on `matches_result_forfeit_valid` (`23514`) before the contradictory result could persist.
- Static and database review confirmed reporting each of `home`, `away`, and `both` leaves the full
  `match_players` relation unchanged.

## Final evidence

| Check | Result |
|---|---:|
| Initial focused contract/mock/database/public review | 6 files / 122 tests passed |
| Restored result/aggregate/public suites | 3 files / 62 tests passed |
| `pnpm typecheck` | 4 projects passed |
| Home reporting chair / away challenge chair matrix | Passed in result database suite |
| Collection parity | Exact, 257 files |
| `pnpm test:release` | 257 files / 2,857 tests passed in 272.45 s |
| `git diff --check` | Clean |

Next owner: Claude OG / merge seat. Required reasoning: Sol Medium. Immediate next action: assemble
the accepted forfeit slice and generate the named additive migration at the merge seat. Following-
stage blocker: merge-seat migration generation and the assembled feature gate are required before
integration; this review grants no permission to merge, deploy, or write a production database.
