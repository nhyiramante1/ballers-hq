Status: accepted with fixes

# Forfeits matchday reconciliation — Codex OG review

Reviewed `codex-new/forfeits-rebase@004edd5` against the settled matchday base
`feature/matchday@55d4b4f`. This review is deliberately limited to the reconciliation: the forfeit
behavior was already accepted by Codex Third and was not reopened.

## Decision

- **Conflict resolution:** accepted. The five conflict sites retain both sides of the intended
  behavior: matchday's stored `result_disputed_by_squad_id` projection and forfeits' walkover
  reporting, public projection, mock parity, and record counting.
- **Disputed walkovers:** accepted. An active dispute pauses all result counting, including a
  double forfeit. `disputesRaised` is credited only to the squad identified by the persisted dispute
  owner, not inferred from home/away position. Table-driven evidence covers both stored owners.
- **Final walkovers:** accepted. An undisputed double forfeit counts as one loss for each squad only
  after the challenge window closes; a single-side forfeit continues through its canonical winner.
- **Harness reconciliation:** accepted. The branch-only compatibility SQL is limited to the
  un-migrated forfeit column and its constraints, and both disposable database harnesses apply it.
  The already-migrated dispute-owner fields are not recreated.
- **Schema ownership:** accepted after a P2 documentation correction. The evidence now names the
  column but claims no migration number; numbering remains with the merge seat because app-mode and
  forfeits may integrate in either order.

## Adversarial evidence

Each mutation was applied independently and restored before final validation.

- Replaced persisted dispute-owner attribution with positional away-side attribution. The shared
  aggregate suite failed two tests, including the home-owned disputed double-forfeit witness.
- Removed the forfeit compatibility SQL from the concurrent PostgreSQL harness. Five concurrency
  tests failed with PostgreSQL `42703` because `result_forfeited_side` was absent.

## Focused evidence

- Shared aggregate, contract, mock, real-database result, public projection, and concurrent
  PostgreSQL suites: **7 files / 133 tests passed**.
- Both chairs are represented by the home reporting and away challenge matrix in the real-database
  result suite; both stored dispute owners are represented in the aggregate matrix.

## Final gate

- `pnpm typecheck`: all four workspace projects passed.
- `pnpm test:release`: exact collection parity at **274 files**; **274 files / 2,978 tests**
  passed in **453.84 s**.
- `git diff --check`: clean.

Next owner: Claude OG / merge seat.
Required reasoning: Sol High for integration-risk work.
Immediate action: generate the unnumbered forfeit migration at integration and assemble this
accepted reconciliation with the feature line.
Following-stage blocker: the merge-seat migration and assembled feature gate are required before
integration; this review grants no production database, deploy, release, or `main` action.
