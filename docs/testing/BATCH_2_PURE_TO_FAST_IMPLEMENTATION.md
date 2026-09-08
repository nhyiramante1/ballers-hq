# Batch 2 pure-to-fast implementation boundary

Owner: Codex OG, Sol High
Base: `origin/codex-new/test-efficiency-b1-integration` at `425f61d`
Input classification: DB-MOVE-01 through DB-MOVE-06 from
`origin/codex-new/test-efficiency-next-db-classification`
Status: owner-authorized implementation in progress

## Scope and invariant

Move the 17 already classified pure executions out of database-named files and into fast web test
files. Preserve every input partition and assertion. The database files remain collected and retain
their SQL, constraint, transaction, persistence, and composition evidence.

The release union will gain four fast test paths because the database files cannot be removed. That
is an intentional path-set addition, not duplicate collection: the same 17 executions leave their
old files, appear once in their new files, and the total test execution count remains unchanged.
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
all 17 executions to their original database files.

## Author validation

Run the affected fast and database files, `test:collection`, and the web scoped typecheck. Confirm
the fast destinations fail when their pure decisions are mutated and that fail-on-access stand-ins
prove the membership validation cases do not reach SQL. Do not run `test:release`; the consolidated
reviewer owns the single full gate.
