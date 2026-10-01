Status: submitted

# Faster database tests — measured four-worker policy

Branch `codex-new/faster-database-tests`, based on `feature/matchday` at `e7a2596a`.
The benchmark collection correction is `e6d6bc90`; bounded-timeout measurements use
`093fa0d2`. Raw reports are retained outside the repository at
`C:\Users\nhyir\Experiments\campus-ball-faster-db-evidence-20261001`.

This change adjusts only the Vitest database project: four isolated fork workers, a
30-second hook watchdog, and a 20-second test watchdog. It does not change application
code, database transactions, migrations, fixtures, reset behavior, harness ownership,
PGlite lifecycle, test membership, or the separate real-Postgres concurrency lane.

## Inventory and historical reason

The clean source inventory contains 342 configured files: 43 database files, all 43 of
which consume PGlite, and one real-Postgres concurrency file. Classification drift is
zero. Collection parity remains 342/342.

`maxWorkers: 1` entered in `c20dfff2` after the original 31-worker release run caused
all 25 then-current PGlite files to fail their startup hooks. It was explicitly a
conservative provisional limit, not a measured optimum. The concurrency project gained
its own independent one-worker rule later in `5bc75dcb`; that rule is unchanged.

## Instrument correction

The first retained benchmark attempt failed before test execution because the
benchmark-only config omitted three newer `packages/db/src/**/*.database.test.ts`
files while the inventory correctly expected them. The benchmark config now uses the
same package-database glob as the release config. Its exact-execution guard then
resolved and executed all 43 expected files. The failed pre-correction report remains
in the raw evidence directory.

## Initial 1/2/4-worker series

Fresh processes ran sequentially in the order `1, 2, 4, 2, 4, 1, 4, 1, 2` from a
clean worktree. Every run resolved the requested worker count with `pool: forks` and
`isolate: true`. No competing test process was started by this task; persistent desktop
app/agent Node processes and uncontrolled OS/dependency caches were disclosed.

| Sequence | Workers | Wall (s) | Result |
| ---: | ---: | ---: | --- |
| 1 | 1 | 520.38 | 43/43 files, 647/647 tests passed |
| 2 | 2 | 251.95 | 43/43 files, 647/647 tests passed |
| 3 | 4 | 133.44 | 43/43 files, 647/647 tests passed |
| 4 | 2 | 262.42 | one 5s test timeout; 42/43 files otherwise passed |
| 5 | 4 | 134.00 | 43/43 files, 647/647 tests passed |
| 6 | 1 | 491.08 | 43/43 files, 647/647 tests passed |
| 7 | 4 | 144.26 | one 10s hook timeout; 42/43 files otherwise passed |
| 8 | 1 | 479.48 | 43/43 files, 647/647 tests passed |
| 9 | 2 | 253.34 | 43/43 files, 647/647 tests passed |

The one-worker median is **491.08s** (range **40.91s**). Two workers roughly halve wall
time, and four workers roughly halve it again, but neither higher count was clean under
Vitest's default 5-second test and 10-second hook watchdogs. The two failures exceeded
those defaults narrowly: the item-10 upgrade test took about 6.4s, and an account-delete
`beforeEach` took about 10.3s. They were timeout failures, not assertion, collection,
cleanup, or isolation failures.

## Bounded four-worker validation

The benchmark project then received database-only watchdogs of 20 seconds per test and
30 seconds per hook. Both prior timeout witnesses passed together (2 files / 40 tests).
Three fresh full samples followed:

| Sample | Wall (s) | Files / tests | Result |
| ---: | ---: | ---: | --- |
| 1 | 128.21 | 43 / 647 | clean |
| 2 | 127.18 | 43 / 647 | clean |
| 3 | 129.10 | 43 / 647 | clean |

The median is **128.21s**, range **1.92s**. Compared with the clean one-worker median,
this is a **73.9% wall-time reduction** (about **362.9 seconds saved** per database
lane run). All three samples had exact expected execution, no skipped/pending/todo
tests, no unhandled errors, and clean source before and after.

## Lifecycle and slow-file evidence

The existing lifecycle probe measured three disposable instances after the worker
series. Create plus migrate was **4.27s median** (3.92–5.42s). Across 43 files that is
about **183.7s of serial fixed work** before counting transforms, imports, resets, or
test bodies. Empty reset was 77.57ms median; a populated nine-table graph reset was
70.47ms median. The worker change overlaps independent per-file startup; it does not
reuse an instance or weaken isolation.

The slowest one-worker file spans were:

| File | Span (s) |
| --- | ---: |
| mock/server parity | 38.96 |
| database harness correctness | 25.94 |
| lineup squad settings | 21.50 |
| match create | 16.32 |
| match result | 16.18 |
| rating service | 14.39 |
| competition service | 12.78 |
| lineup service | 12.35 |
| account deletion | 12.09 |
| match-event push | 11.93 |

File spans overlap when workers exceed one and are not wall time. No test was moved,
combined, deleted, or weakened based on timing.

## Validation and rollback

- Benchmark failure-sensitivity checks: passed.
- Benchmark-tool scoped typecheck: passed.
- Collection parity before and after implementation: 342/342.
- Focused timeout witnesses through the release config: 2 files / 40 tests passed.
- `pnpm typecheck`: all four workspace projects passed.
- The single final `pnpm test:release`: **342 files / 3,483 tests passed** in
  **189.89 seconds**.
- `git diff --check`: clean.

Rollback is one configuration edit: restore the database project to one worker and
remove its database-only timeout overrides. The concurrency project remains one worker
throughout.

Home/away chair behavior is unchanged because this is runner-only work; both chairs
collect and execute the same database files and no product surface or authorization
rule moved.

Next owner: Codex Third
Required reasoning: Sol High for independent review of runner semantics, despite the
owner assigning implementation at Sol Medium.
Immediate next action: review the exact collection, retained failures, timeout bounds,
and four-worker release configuration with focused checks and typecheck.
Following-stage blocker: independent acceptance before merging into `feature/matchday`;
no `main`, production, deployment, migration, or release action is authorized here.
