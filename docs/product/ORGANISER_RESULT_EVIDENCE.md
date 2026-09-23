Status: blocked — implementation is checkpointed, but final database evidence waits on the in-flight organiser-seat base and the merge seat's generated migration.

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

## Evidence so far

- `packages/shared/src/match-result-authority/index.test.ts`: 5 tests passed.
- `packages/shared/src/mock/match-results.test.ts`: 14 tests passed, including a non-player organiser
  reporting/correcting and both home and away chairs disputing.
- Shared package typecheck: passed.
- Web package typecheck: passed.

The existing result database suite currently reaches the expected schema boundary: PGlite rejects
`result_reported_by` because this author is forbidden to create the migration. The in-flight slice 1
branch carries its temporary test-harness bootstrap for its own new columns. After that branch lands
under this one, this evidence will add the result column to the same temporary bootstrap, exercise
the organiser and both chairs through the real service, then run the complete author gate.

## Required final evidence

- Rebase onto the accepted `codex-third/organiser-seat` tip.
- Add server database cases for organiser-only report/correction, both-chair dispute/withdraw,
  reporter persistence, recipients, and a reporter with no `match_players` row.
- Replay ordinary home/away authority tests unchanged.
- Run `pnpm typecheck`, `pnpm test:release`, and explicit home-chair, away-chair, and organiser checks.
