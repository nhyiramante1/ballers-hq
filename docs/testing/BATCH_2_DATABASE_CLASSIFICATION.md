# Batch 2 database classification

Owner: Codex New, Sol High
Program base: `5fbb0e3` (`origin/test-efficiency/program`)
Benchmark tool and measured tree: `066550e`
Settled Batch 1 database-source reference: `dc19048`
Status: corrected classification returned for consolidated High risk-boundary re-review

This batch ranks 17 database-efficiency candidates. It authorizes one reproducible benchmark tool
and documentation only. Runner defaults, lane membership, shared fixtures, transactions, reset
semantics, database lifecycle, test bodies, and deletion remain unchanged.

## Declared branch scope

Branch: `codex-new/test-efficiency-next-db-classification`

- this classification;
- `docs/testing/baselines/2026-09-07-batch-2-database.md`;
- `docs/testing/reviews/BATCH_2_DATABASE_CLASSIFICATION_REVIEW.md` (reviewer-authored);
- `scripts/test-database-lifecycle-benchmark.mts`;
- `scripts/test-database-worker-benchmark.mts`;
- `scripts/tsconfig.database-lifecycle-benchmark.json`;
- `vitest.database-benchmark.config.ts`.

There is no application, existing-test, runner, fixture, harness, schema, migration, lockfile, or
dependency overlap with another owner. Raw JSON samples remain uncommitted.

## Measurement and runner candidates

| ID | Candidate | Evidence and decision | Risk boundary |
| --- | --- | --- | --- |
| DB2-01 | Reproducible benchmark tools | Keep the lifecycle probe, worker driver, benchmark-only Vitest config, and scoped TypeScript config as operator tooling. Both drivers reject a dirty tree and self-report the Git commit and exact relative inputs. The worker driver also rejects a resolved project worker count that differs from its requested value. | High evidence/runner review before program integration; neither tool enters release collection. |
| DB2-02 | One-worker reference | Retain Batch 1's conservative default while design is reviewed. Three corrected loaded-machine samples passed at a median 90.8s with no hook timeout. | No behavior change. |
| DB2-03 | Two-worker prototype | Corrected median 52.7s was 41.9% below one worker, with a 7.0s range. This is a credible implementation-design candidate, not authority to change the default. | High runner/database boundary before changing the default. |
| DB2-04 | Three-worker prototype | Corrected median 40.9s was 54.9% below one worker and 22.4% below two workers, with a 6.9s range. Prior evidence that three workers was slower is withdrawn. Prototype only behind a separately reviewed design. | High before adoption; no current default change. |

## Harness and lifecycle candidates

| ID | Candidate | Evidence and decision | Risk boundary |
| --- | --- | --- | --- |
| DB2-05 | Cache migrated public-table catalogue | A catalogue lookup costs 1.702ms median versus 27.282ms for cached-name truncate. The theoretical complete-lane saving is only ~0.44s. Defer: measured benefit does not justify cache invalidation/staleness risk. | High harness review if reconsidered. |
| DB2-06 | Reuse a migrated PGlite instance per worker | Create/migrate is ~2.240s median and occurs once in each of 25 files, making it the largest measured fixed-cost target. Do not prototype until ownership, reset isolation, failed-file cleanup, worker teardown, and leakage detection are designed. | High database architecture review before prototype or semantics change. |
| DB2-07 | Raise database hook/test timeouts | Nine worker samples passed without the Batch 0 timeout signature. Reject for now; a higher timeout would conceal contention without improving lifecycle cost. | High runner semantics if future evidence revives it. |
| DB2-08 | Strengthen reset-instrument correctness evidence | Current harness tests one user-row reset, migrations, two constraints, and rollback. A future harness batch should explicitly prove a related-row graph is cleared, identities/sequences restart where present, the migration ledger survives, and newly migrated public tables cannot escape reset. | High harness correctness review; test additions must land separately from optimization. |
| DB2-09 | Preserve concurrency honesty | Lineup and QStash promise-shaped cases remain serialized PGlite outcome evidence; push-token refresh remains an injected interleaving. Do not use worker-count results to upgrade any real-concurrency claim. | High for transaction/concurrency semantics; real-Postgres work remains a later explicit non-production lane. |

## Fixture candidates

| ID | Candidate | Evidence and decision | Risk boundary |
| --- | --- | --- | --- |
| DB2-10 | Shared user fixture primitive | Fifteen files have similarly named user helpers, but their required rows differ: user-only, account, profile, both, and deletion-specific identity state. Do not consolidate by name. First design explicit row-presence options and fail-loud return types, then prove deliberately absent rows remain absent. | High shared-fixture review before implementation. |
| DB2-11 | Local fixture cleanup | Forty named helpers and 174 insert call sites are a maintenance map, not a speed claim. File-local mechanical cleanup may proceed only when row shape and test diagnostics are unchanged; it must not be bundled with shared lifecycle work. | Medium for already-decided local mechanics; High if a helper crosses files or changes seeded semantics. |

## Accepted pure-to-fast move groups

These retain the Batch 0 IDs and evidence boundaries. They are moves, not deletions. Together they
represent 17 current executions, only seven database-hook resets, and no removable PGlite file.

| ID | Current evidence | Destination and survivor | Decision |
| --- | --- | --- | --- |
| DB-MOVE-01 | Injected `40P01` recognition, retry count, and ordinary-error refusal in account deletion. | New fast `account/delete.test.ts`; every real deletion transaction remains database-backed. | Safe-to-design move. Preserve the explicit statement that this is not a real PostgreSQL deadlock. |
| DB-MOVE-02 | Three pure `profilePatch` partitions: omitted keys, explicit null, and array ownership. | Existing fast `player/service.test.ts`; write, clear, protected-field, normalization atomicity, and missing-row cases survive in database. | Safe mechanical move; already outside the database hook, so no reset saving. |
| DB-MOVE-03 | Seven state-aware reminder-copy cases. | New fast `push/notify.test.ts`; recipient/device selection, real match composition, attendance-close silence, token outcomes, and event records survive in database. | Safe mechanical move; already outside the database hook. Keep the database composition null assertion. |
| DB-MOVE-04 | Reveal schedule, star-to-integer conversion, and not-due decision currently share one hooked test. | New fast `rating/service.test.ts`; stored reveal, unique upsert, checked-in gate, settlement, profile, and history writes survive in database. | Safe-to-design move. Split unrelated assertions for diagnostics. |
| DB-MOVE-05 | PostgreSQL `23505` classification versus deadlock and ordinary errors. | New fast `squad/membership.test.ts`; the real unique-index collision and no-partial-write evidence survive in database. | Safe-to-design move. No claim of real race execution. |
| DB-MOVE-06 | Four pre-SQL membership decisions: unusable name, empty query, overlong query, and invalid popular limit. | Same fast membership file with a fail-on-access database stand-in; objectionable-name no-write, wildcard SQL, filtering/counts, valid maximum limit, collision, and membership writes survive in database. | Safe-to-design move. Split the valid maximum-limit assertion from invalid partitions. |

## Rollback slices for a later implementation

1. Benchmark tool and documentation only.
2. Pure moves already outside database hooks: DB-MOVE-02 and DB-MOVE-03.
3. Hooked pure decisions with fail-on-access seams: DB-MOVE-01 and DB-MOVE-04 through DB-MOVE-06.
4. Local fixture mechanics, only if separately approved and behavior-identical.
5. Runner or harness prototypes, each isolated behind its own High review.

No slice deletes a test. Shared fixtures never share a commit with lifecycle changes. Worker changes,
catalogue caching, per-worker reuse, reset correctness, and transaction/concurrency semantics never
share a Medium implementation slice.

## High-author correction and proposed re-review

The original Medium-authored timing conclusions are withdrawn. Under Sol High, Codex New reviewed
the runner resolution path, separated benchmark-tool provenance from the intended Batch 1
reference, and reran every lifecycle and worker sample from clean commit `066550e`. The database
tests, harness, schema, and migrations at that commit have no diff from `dc19048`; only the
benchmark-only configuration supplies a parameterized project worker value. The release
`vitest.config.ts` remains unchanged from the program base and is not used to claim a default.

Re-review the worker-probe correction, provenance correction, and High-author ratification as one
cohesive response. Acceptance may authorize a later design branch; it must not authorize a worker
default, harness, fixture, transaction, lifecycle, collection, or deletion change.
