# Batch 2 pure-to-fast implementation review

Status: technically accepted with reviewer corrections; classification re-review still gates integration  
Reviewer: Codex New, Sol High  
Reviewed implementation: `codex-og/test-efficiency-pure-to-fast` at `3c4f761`  
Program base: `425f61d` (`origin/test-efficiency/program`)  
Release-tested correction: `a6b0c41`

## Verdict

Accept the cohesive implementation boundary. All 17 classified pure executions leave their
database-named source files, all input partitions survive, the rating aggregate becomes three
focused fast executions, and the valid maximum popularity limit remains a real-SQL survivor. No
production code, runner configuration, database harness, fixture, transaction, schema, migration,
dependency, or test deletion is part of the batch.

Two review corrections are included. First, the inherited rating input did not prove the rounding
boundary it named. Second, the implementation evidence counted the rating split but omitted the
additional execution created when the valid maximum-limit SQL assertion was separated from the
invalid fast partitions. Neither correction changes production behavior.

This technical acceptance does not close Codex OG's still-pending consolidated re-review of the
corrected database classification at `7fe2407`. The earlier review at `7aa9bea` explicitly held
implementation pending that correction even while confirming the pure-to-fast boundaries were
sound. Record that re-review before integrating this batch into the shared program branch. This
review does not authorize database worker, lifecycle, reset, fixture, transaction, concurrency,
harness, or deletion changes.

## Corrected false-green boundary

`persistedRatingScore(4.3)` is `90` under both `Math.round` and `Math.floor`, because the engine
mapping produces `90.425`. The original assertion therefore stayed green if the named integer
persistence boundary changed from rounding to flooring. The reviewed test now uses `4.25`, whose
engine score is `89.8125`: the intended implementation returns `90`, while the floor mutation
returns `89` and fails only the corrected assertion.

## Domain-by-domain evidence

- Account deletion moves the injected `40P01` recognition, three-attempt retry, nested-cause
  recognition, and ordinary-error refusal into `account/delete.test.ts`. Every real deletion
  transaction remains in the database file. Returning false for the recognized deadlock makes the
  moved execution fail.
- Player updates move the three `profilePatch` partitions unchanged: omitted keys, explicit null,
  and caller-array ownership. Real partial UPDATE, clear, protected-field, normalization,
  atomicity, and missing-row evidence remain database-backed. Aliasing the caller array makes the
  ownership test fail.
- Push reminders move seven state-aware copy executions. Recipient selection, match composition,
  token retirement, events, and the `attendance_close` null composition assertion remain in the
  database file. Mutating the locked final-20m title fails the matching table row.
- Ratings move the schedule, persistence conversion, and not-due decisions into three focused
  executions. Stored reveal deadlines, checked-in gating, upsert/settlement, profile movement, and
  rating history remain database-backed. Schedule and decision mutations fail their focused tests;
  the corrected input now also kills the floor mutation.
- Squad membership moves the `23505` classifier and four pre-SQL decisions behind a database proxy
  that throws on any property access. Mutations that bypass the unusable-name, empty-query,
  overlong-query, invalid-limit, or unique-code decisions fail all five fast executions. The
  maximum valid limit remains in the database file and reaches real SQL; unique collision,
  no-partial-write, wildcard, filtering, counts, and membership writes also survive there.

The release union grows from 200 to 204 paths. The four new paths are fast destinations and are not
also present in the database project. Execution count grows from 2,061 to 2,064: +2 from splitting
the rating aggregate and +1 from separating the valid maximum-limit SQL survivor. No assertion or
input partition was added to manufacture the increase.

## Validation

- Static inventory: 204 configured paths; 35 packages-fast, 88 web-fast, 55 mobile-fast, and 26
  database; zero classification drift; all 26 PGlite consumers remain in the database lane.
- Direct lane listing: all five fast destinations appear only in `web-fast`; all five affected
  database survivors appear only in `database`.
- Corrected fast slice: 5 files, 27/27 executions passed in 2.78s; test bodies took 95ms.
- Database survivors: 5 files, 98/98 executions passed in 39.08s; test bodies took 27.21s.
- Collection parity: 204/204 paths, no missing, unexpected, or duplicate path.
- Collection-parity helper: 5/5 executions passed.
- Web scoped typecheck: Next route generation and `tsc --noEmit` passed.
- Mutation evidence: the combined five-domain probe produced 10 intended failures; the dedicated
  floor probe produced the corrected rating failure (`89` received, `90` expected).
- Full release gate ran exactly once at `a6b0c41`: 204/204 files and 2,064/2,064 executions passed.
  Vitest reported 199.32s and the command wall time was 206.5s.

The full release result is correct but does not meet the owner-approved 90s milestone target. It is
not comparable evidence of a regression: the reviewed diff adds four tiny fast files and no runner
or harness change, while the run occurred through cross-worktree dependency junctions under current
machine load. Do not rerun this batch's full gate to seek a better number. Carry the miss into the
milestone's controlled before/after report with cold/warm state and machine conditions.

An initial focused database attempt used a dependency tree whose workspace links pointed at the
older Batch 1 validation source, producing missing current-main exports and schema mismatches. That
instrument was rejected rather than treated as a product failure. The accepted 98/98 run used a
dependency source whose `packages/db` and non-test `packages/shared` trees match the reviewed
program state.
