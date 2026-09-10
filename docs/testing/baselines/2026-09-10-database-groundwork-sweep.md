# Database groundwork sweep — correctness and measured design

Original implementation: Codex New, owner-planned Astra High.
Interrupted-work continuation and measurements: Codex Third, Sol Medium, at the owner's request.
Branch: `codex-new/test-efficiency-db-groundwork-sweep`.
Integrated parent: `d12fb81` (`codex-new/test-efficiency-b2-b3-integration`).
Measured source/tool commit: `cf3e5ec1357942392b0d4da1a1691bb1b6f8574a`.
Source state: clean dedicated worktree for every accepted sample.

This batch adds evidence and benchmark tooling only. It does not change `TestDatabase`, the
database worker default, test collection, schema, migrations, fixtures used by application tests,
or PGlite lifecycle semantics.

## Integrated provenance and milestone state

The parent checkpoint contains the four owner-accepted Batch 2/3 inputs: corrected database
classification (`7fe2407`), reviewed pure-to-fast work (`e958204`), reviewed route-composition
evidence (`42ed7a5`), and accepted exact redundancy (`f8e8560`). Its one release run passed 207
files / 2,063 tests in 71.044 seconds with exact collection parity. Mobile persistence was not
included.

This child checkpoint adds twelve cases to the existing database-harness file, taking it from five
to seventeen cases without adding another PGlite-owning test file. The cases cover populated graph
reset, value reuse, repeated resets, late-created public tables, identity restart, exact migration
ledger preservation, failed and committed transactions, post-reset constraints, two-instance
isolation, close behavior, and clean migrated replacement instances.

Focused validation on the restored tree:

| Check | Result |
| --- | --- |
| `packages/db/src/testing.test.ts` | 17/17 passed |
| DB package typecheck | passed |
| Benchmark-tool typecheck | passed |
| Report failure-sensitivity checks | valid execution accepted; 12 incomplete/failed shapes rejected; timing-summary edge cases passed |
| Lifecycle-tool smoke | passed after resolving package metadata through installed entry points |

The first smoke attempt was correctly rejected before opening a database because its temporary
directory made the worktree dirty. Temporary and evidence paths were then moved outside the
worktree; the accepted smoke and every measured sample started and ended clean. No result was
replaced by a rerun.

## Worker-count measurement

Command shape:

```powershell
node_modules\.bin\tsx.cmd scripts\test-database-worker-benchmark.mts `
  --workers=<1|2|3> --conditions=<text> --output=<outside-worktree-json>
```

The sequential order was `1, 2, 3, 2, 3, 1, 3, 1, 2`. Each fresh process resolved exactly one
`database-benchmark` project, `pool: forks`, `isolate: true`, and the requested project worker
count. Every sample passed the same 26 files / 272 tests, with no missing, unexpected, empty,
failed, skipped, pending, or todo execution and no unhandled error.

| Sequence | Workers | Run wall (ms) | Result |
| ---: | ---: | ---: | --- |
| 1 | 1 | 57,175.50 | valid |
| 2 | 2 | 32,545.78 | valid |
| 3 | 3 | 24,386.61 | valid |
| 4 | 2 | 33,526.81 | valid |
| 5 | 3 | 57,583.11 | valid; retained high-variance sample |
| 6 | 1 | 69,577.58 | valid |
| 7 | 3 | 26,344.06 | valid |
| 8 | 1 | 61,974.03 | valid |
| 9 | 2 | 33,222.95 | valid |

| Workers | Median (ms) | Range (ms) | Target result |
| ---: | ---: | ---: | --- |
| 1 | 61,974.03 | 12,402.08 | meets 75s |
| 2 | 33,222.95 | 981.03 | meets 75s |
| 3 | 26,344.06 | 33,196.50 | meets 75s, high variance |

The owner-approved rule is to choose the smallest tested worker count whose clean median is at most
75 seconds. **That is one worker.** The recommendation is therefore to retain the current database
default, not adopt a runner change. Two and three workers show potential headroom, but headroom is
not the milestone and the three-worker outlier argues against changing policy from this series.

These absolute values are not a controlled comparison with the 2026-09-07 baseline: the collected
tree changed from 25/264 to 26/272, machine activity was not controlled, and OS/dependency caches
were not cleared. No competing test was launched by this task; ambient system and other agent load
remained uncontrolled. Raw JSON reports for all nine samples were retained locally outside the
repository at `C:\Users\nhyir\Experiments\campus-ball-benchmark-evidence-third`.

## Lifecycle measurement

The lifecycle driver ran three fresh create/migrate/close samples, five empty and populated reset
iterations per instance, and fifty separate catalogue-query/truncate measurements. It used only
disposable in-memory PGlite instances. Node was 24.16.0, Vitest 4.1.10, and PGlite 0.5.5.

| Operation | Samples | Minimum (ms) | Median (ms) | Maximum (ms) |
| --- | ---: | ---: | ---: | ---: |
| create and migrate | 3 | 925.53 | 1,238.92 | 1,561.16 |
| reset empty database | 15 | 12.57 | 23.61 | 31.14 |
| one-user fixture outside reset | 15 | 0.71 | 1.06 | 1.73 |
| reset after one user | 15 | 13.04 | 24.02 | 28.96 |
| nine-table graph fixture outside reset | 15 | 7.13 | 9.74 | 11.81 |
| reset after graph | 15 | 10.99 | 23.94 | 27.74 |
| close | 3 | 7.22 | 13.54 | 14.54 |
| public-table catalogue query | 50 | 0.97 | 1.23 | 2.16 |
| truncate with already-known names | 50 | 20.25 | 23.52 | 31.38 |

The migrated catalogue contained 19 public application tables. Fixture cost is measured separately
from reset cost; neither is extrapolated into a claim about whole-suite savings. Catalogue lookup
is roughly 1.23ms at median while truncate is roughly 23.52ms, so caching table names offers little
directional value and would weaken the newly proved late-table discovery boundary.

## Mutation evidence

The interrupted author run applied seven probes individually, inspected the active mutation, and
restored it before the next. All seven failed at the intended boundary; the restored 17-case suite
then passed. The handoff preserved the result summary but not separate raw mutation logs; the table
below reconstructs the applied boundaries from that summary and the retained assertions. Treat it
as author evidence until the independent reviewer replays representative probes.

| Boundary | Temporary mutation | Reported failure |
| --- | --- | --- |
| Populated reset | Leave a populated table out of reset | Pre-proved graph row remains / reuse is rejected |
| Reset dependency handling | Remove cascade behavior from the clearing statement | Related graph cannot be cleared cleanly |
| Late catalogue discovery | Reuse an earlier table list | Row in the table created after the first reset remains |
| Identity restart | Remove `restart identity` | Next generated id is not reset to `1` |
| Ledger preservation | Include the migration ledger in clearing | Nonempty ledger no longer equals its pre-reset value |
| Transaction rollback | Route graph writes outside the transaction under test | Failed transaction leaves related rows behind |
| Instance cleanup | Make close ineffective | A query through the closed instance unexpectedly succeeds |

These are correctness tests for the current instrument, not authorization to alter it. An
independent reviewer must replay representative probes from the matrix before accepting this batch
or any lifecycle experiment. The transaction row mutates the executing consumer call because the
harness exposes Drizzle's transaction directly; it is dependency-capability evidence, not evidence
for transaction logic implemented by `TestDatabase` itself.

## Candidate dispositions

| Candidate | Disposition | Evidence |
| --- | --- | --- |
| Keep one DB worker | Recommend | Smallest clean count meeting the 75s median target |
| Adopt two or three workers | Defer | Faster medians are unnecessary for the milestone; three workers varied sharply |
| Cache the table catalogue | Defer | ~1.23ms median lookup; permanent caching conflicts with late-table discovery |
| Increase DB hook timeouts | Reject for now | Nine complete samples had no hook timeout |
| Shared/per-worker PGlite | Design only; defer | Target already met; lifecycle reuse changes isolation and cleanup semantics |
| Shared fixture factory | Out of scope | Local graph costs 9.74ms median, but fixtures encode different row contracts |

## Deferred per-worker PGlite experiment

If later measurements miss the target, prototype reuse on a separate branch without changing the
public `TestDatabase` interface:

1. Store one migrated PGlite owner per Vitest fork on the host `process` under a versioned symbol,
   outside isolated test-module state. Keep `pool: forks` and `isolate: true`; do not disable module
   isolation to make reuse work.
2. Let `createTestDatabase()` acquire an exclusive generation-tagged lease. Acquisition resets the
   database before returning the existing `{ db, reset, close }` shape. Reject overlapping leases
   with the owning file/token in the error.
3. Keep every existing `beforeEach` reset. Treat `close()` as release: reset again, invalidate the
   lease token, and reject later queries through that lease. A reset failure closes and discards the
   physical instance rather than returning it to the worker.
4. Add a database-project-only Vitest environment whose per-file teardown detects an unreleased
   lease after a failed file, resets it, and closes/discards it if cleanup fails. Worker teardown
   physically closes the retained owner and reports cleanup errors as run failures.
5. Detect leakage with a monotonically increasing generation plus a sentinel row/table check at
   acquisition. A stale generation, active transaction, unexpected table, or surviving row makes
   the next file fail visibly and replaces the instance.
6. Validate with the current 17 harness cases plus deliberate failed-file, leaked-lease,
   afterAll-not-reached, reset-failure, and worker-crash probes. Run the same 1/2/3 interleaving and
   compare only clean, exact-execution samples.
7. Roll back by removing the benchmark-only environment/registry and restoring the current
   per-file constructor. No application test or caller should need an edit because the interface is
   preserved.

The experiment must prove that the process-hosted owner really survives Vitest's isolated file
contexts while mocks and modules remain isolated. If it cannot, do not weaken `isolate: true`; stop
the experiment.

## Review gate

No full release suite ran after these authored changes. The independent reviewer owns the batch's
single release gate, a representative mutation replay, exact collection parity, both scoped
typechecks, and review of the benchmark failure paths. The program remains separate from `main`
until the first App Store version is live and the release owner clears its final gate.

**Next owner:** independent reviewer designated by the owner.
**Required reasoning:** Sol High, because this batch adds harness-boundary evidence and a deferred
lifecycle design.
**Immediate action:** review `codex-new/test-efficiency-db-groundwork-sweep`, replay representative
mutations, and run its one full release gate.
**Following-stage blocker:** no worker or lifecycle change and no merge to the shared program line
before that review; no merge to `main` before the App Store-release hold is lifted.
