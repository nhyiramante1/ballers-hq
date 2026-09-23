Status: ready for review — organiser-only reporting and both-squad challenges pass the complete author gate.

# Organiser-owned result evidence

## Boundary implemented

- The required additive column is named `matches.result_reported_by` (`uuid`, referencing `users.id`).
  This slice deliberately contains no migration; the merge seat owns generation.
- An organiser fixture gives reporting and correction exclusively to `organizer_user_id`.
- A result filed by that organiser may be disputed (and a dispute withdrawn) by an owner or manager
  of either squad during the existing 72-hour challenge window.
- An ordinary fixture keeps the existing home-reports and away-disputes behavior. A legacy result
  whose reporter predates the new column also stays on the away-only rule.
- The organiser is exercised without a roster row. Result authority uses the organiser seat and
  squad memberships directly; it never attempts to infer a player from the reporter.
- Production and mock call the same platform-neutral result-authority predicates. The mock keeps a
  private `resultReportedBy` map so the database-only field does not leak into the wire contract.
- Result audit events identify `organizer` as the reporting seat and preserve which squad side
  raised or withdrew an organiser-result dispute.

## Evidence

- `packages/shared/src/match-result-authority/index.test.ts`: 5 tests passed.
- `packages/shared/src/mock/match-results.test.ts`: 14 tests passed, including a non-player organiser
  reporting/correcting and both home and away chairs disputing.
- `apps/web/src/server/match/result.database.test.ts`: 40 tests passed. The new cases prove the
  organiser has no `match_players` row, both chairs are refused reporting, the organiser reports and
  corrects, `result_reported_by` persists, and each chair independently reaches and writes a dispute.
- Existing ordinary home-report/away-dispute cases pass unchanged in that same database suite.
- `pnpm typecheck`: passed across shared, database, web and mobile.
- `pnpm test:release`: collection parity passed at 257 files; 257 files / 2,849 tests passed.

The published result branch was already in use when slice 1 advanced to `d9d18fd`. Because
force-pushes are prohibited, that base was incorporated with merge commit `762301e` rather than by
rewriting the branch. The final diff still stacks only the result slice on the organiser-seat base.

## Mutation replay

Each material mutation was applied and tested separately, then reverted:

- Replacing organiser-aware reporting with `controlsHome` made the organiser-only authority test fail.
- Replacing reporter-aware challenges with `controlsAway` made the home-chair challenge test fail.
- Omitting the `resultReportedBy` write made the database persistence test fail with a null reporter.

## Integration note

This branch adds `result_reported_by` to the temporary branch-only PGlite schema compatibility SQL.
It does not add a production migration. The merge seat must include that column in the generated
organiser migration and remove the temporary compatibility bootstrap when the migration lands.
