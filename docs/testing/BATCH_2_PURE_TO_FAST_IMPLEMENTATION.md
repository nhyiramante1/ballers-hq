# Batch 2 pure-to-fast implementation boundary

Owner: Codex OG, Sol High
Base: `origin/codex-new/test-efficiency-b1-integration` at `425f61d`
Input classification: DB-MOVE-01 through DB-MOVE-06 from
`origin/codex-new/test-efficiency-next-db-classification`
Status: technically accepted with reviewer corrections; classification re-review still gates integration

## Scope and invariant

Move the 17 already classified pure executions out of database-named files and into fast web test
files. Preserve every input partition and assertion. Split the current three-concern rating-policy
execution into three focused executions, so the batch finishes with 19 fast executions for the same
evidence and a net increase of two in the fast destinations. Separately split the valid maximum-limit
SQL assertion from its invalid-limit execution, adding one database-survivor execution. The database
files remain collected and retain their SQL, constraint, transaction, persistence, and composition
evidence.

The release union will gain four fast test paths because the database files cannot be removed. That
is an intentional path-set addition, not duplicate collection: the same 17 source executions leave
their old files and their evidence appears once in the new files. The rating diagnostic split adds
two fast executions, and the maximum-limit survivor split adds one database execution, for a
release-union increase of three. No input partition or assertion is added merely to chase a count.
`test:collection` must report exact agreement between static inventory and Vitest collection after
the move, with every path in exactly one lane and zero classification drift.

## Rollback boundary

- `account/delete.database.test.ts` -> new fast `account/delete.test.ts`: deadlock recognition and
  retry refusal for ordinary errors.
- `player/update.database.test.ts` -> existing fast `player/service.test.ts`: `profilePatch` omitted,
  null, and array-ownership partitions.
- `push/notify.database.test.ts` -> new fast `push/notify.test.ts`: seven state-aware reminder-copy
  executions, retaining the database composition null assertion.
- `rating/service.database.test.ts` -> new fast `rating/service.test.ts`: reveal schedule,
  star-to-integer conversion, and not-due decision.
- `squad/membership.database.test.ts` -> new fast `squad/membership.test.ts`: unique-error
  classification and four pre-SQL validation decisions using a database stand-in that fails on
  access.

No production file, runner configuration, worker default, database harness, fixture, transaction,
schema, migration, dependency, or test assertion is changed. Reverting this implementation restores
the 17 source executions to their original database files (with the rating assertions recombined).

## Author validation

Run the affected fast and database files, `test:collection`, and the web scoped typecheck. Confirm
the fast destinations fail when their pure decisions are mutated and that fail-on-access stand-ins
prove the membership validation cases do not reach SQL. Do not run `test:release`; the consolidated
reviewer owns the single full gate.

## Implementation evidence

- Affected fast slice: 5 files, 27/27 executions passed in 5.39s; the test bodies themselves took
  104ms. This includes all four new fast paths and the existing player fast destination.
- Affected database survivors: 5 files, 98/98 executions passed in 25.35s. The database bodies took
  18.27s, and all five files remain in the database lane.
- Collection parity: passed at 204 total paths. The four new paths account for the expected increase
  from the 200-path settled Batch 1 inventory; every path is still classified exactly once.
- Web scoped typecheck: Next route type generation and `tsc --noEmit` both passed.
- The membership destinations use a throwing `Proxy<Db>`; all validation assertions passed without
  touching any database property, while the valid maximum-limit assertion remains database-backed.
- The author did not run `test:release`. Full-suite timing and the one complete batch gate remain
  reviewer-owned.
