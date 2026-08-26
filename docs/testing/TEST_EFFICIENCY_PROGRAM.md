# Test Efficiency Program

Status: active in parallel with product delivery  
Integration branch: `test-efficiency/program`  
Owners: Codex New and Codex OG  
Merge hold: do not merge this program into `main` until the first App Store version is live

## Objective

Reduce the time and noise of Campus Ball's test feedback without weakening confidence. The
program must make the fast path genuinely fast, keep database and release evidence explicit,
remove only proven duplication, and expose gaps that a large green suite currently hides.

This is not a target to delete a percentage of tests. Test count is not a success metric. A change
is successful only when it shortens or clarifies a named verification lane while preserving or
improving the behavior, boundary, mutation, reachability, and persistence evidence that matters.

## Current shape and working hypotheses

The root Vitest configuration currently has three projects: `packages`, `web`, and `mobile`.
Database-backed web tests share the `web` project with fast tests. Every PGlite consumer creates
and migrates a database for its file, and `reset()` re-queries `pg_tables` before every truncate.
The repository also records cold-start hook timeouts and the limitation that PGlite serializes
transactions, so a green PGlite test cannot prove real concurrent transaction behavior.

These are hypotheses to measure, not conclusions to code around:

1. Database startup, migration, reset, and worker contention dominate the slow tail.
2. Separating fast and database lanes will improve ordinary feedback even before test deletion.
3. Some repeated pure-rule cases can become table-driven or move out of database files.
4. Some tests are duplicates, but deleting them before mapping their boundary and mutation value
   would trade visible runtime for invisible coverage loss.

## Branch and merge topology

`test-efficiency/program` is the shared integration line. Nobody should do implementation work
directly on it after the documentation anchor. Each batch uses short-lived branches from the
latest program head, for example:

```text
codex-new/test-efficiency-b0-baseline
codex-og/test-efficiency-b0-audit
codex-new/test-efficiency-b1-runner
codex-og/test-efficiency-b1-fast-tests
```

The other owner reviews each branch before it enters the program line. At major milestones and
before the final merge, a third independent merger/reviewer runs the release gate. Only that
merger/reviewer runs the full suite; authors run targeted tests and scoped typechecks. This avoids
paying for the same serial gate twice.

Product work continues on `main`. At batch boundaries, merge current `origin/main` into the
program branch and resolve drift there. Do not rebase or force-push the shared program line. Do
not merge the program line back into `main` before the first App Store version is live. Keep the
submitted release commit and its hotfix path independent of this program.

## Model profile policy

Use Sol High to decide what should change and Sol Medium for bounded execution after the decision
is recorded.

- Both High: baseline design, classification rules, deletion decisions, PGlite/harness design,
  milestone review, and final integration.
- High author / Medium partner: runner and lane design with a settled mechanical inventory.
- Medium author / High reviewer: approved table conversions, fixture cleanup, and other mechanical
  rewrites.
- High author / High reviewer: any test deletion or harness-level change.

The profile is selected per batch, not fixed for the entire program.

## Batch 0 — baseline and classification

No test deletion and no runner behavior change.

Codex New owns the reproducible inventory, timing schema, PGlite cost map, and baseline report.
Codex OG owns the non-database audit map: repeated fixtures/setup, repeated input partitions,
table-driven candidates, and places where tests prove a helper but not its composition or route.

Record, at minimum:

- exact commit and clean/dirty state;
- files collected by each configured Vitest project;
- database-named files and actual `createTestDatabase` consumers;
- transform, collection, setup/hook, test, and total duration where the reporter exposes them;
- slowest files and cold versus warm behavior;
- database worker count and machine-load conditions;
- flaky signatures, especially hook timeouts;
- the existing release run supplied by the merger, rather than a duplicate full run by an author.

The static inventory command is:

```powershell
node scripts/test-inventory.mjs --commit=(git rev-parse HEAD)
node scripts/test-inventory.mjs --json --commit=(git rev-parse HEAD)
```

The script does not spawn package managers, Git, or Vitest. The commit is passed in explicitly so
the command remains usable in Windows agent sessions that prohibit nested process creation.

`vitest list --filesOnly` remains the collection authority. The inventory script mirrors the
configured globs and adds static classification; the baseline must compare the two rather than
assuming configuration means collection.

Batch 0 exits only when both owners agree that the measurements are reproducible and every later
optimization has a before value.

Batch 0 exit evidence was recorded on 2026-08-26 in
`docs/testing/baselines/2026-08-26-batch-0-release.md`. Collection parity was exact. The single
cold release run was retained as failed evidence: the repository default of 31 workers produced
widespread database-hook timeouts and three mobile-provider timeouts. It was not rerun until green.
This closes the measurement/classification batch; it does not authorize runner changes or claim a
green release gate.

The classification and timing contract is recorded in
`docs/testing/BATCH_0_CLASSIFICATION.md`. Codex OG accepted it as a Batch 0 classification artifact;
that acceptance does not authorize Batch 1 runner changes.

Operator commands for inventory drift, audit worksheets, and normalization of the merger's single
release run are in `docs/testing/BATCH_0_TOOLING.md`.

Codex New's Sol High database evidence map and six proposed pure-to-fast moves are recorded in
`docs/testing/audits/BATCH_0_DATABASE_AUDIT.md`. Codex OG accepted the corrected map; the moves
still require a separately reviewed implementation batch.

Codex New accepted Codex OG's corrected non-database audit in
`docs/testing/reviews/BATCH_0_NON_DATABASE_AUDIT_REVIEW.md`; no deletion is authorized by either
audit.

## Batch 1 — split verification lanes

No test removal. Proposed lanes, subject to Batch 0 evidence:

- `packages-fast`
- `mobile-fast`
- `web-fast`
- `web-database`

Proposed commands are `test:fast`, `test:db`, `test:affected`, and `test:release`. Database worker
limits must be independent of fast-test parallelism. The release command must still collect every
test that the current default suite collects.

The settled implementation contract is recorded in `docs/testing/BATCH_1_DESIGN.md`. It keeps fast
projects in group 0, isolates the database project in group 1 with a provisional one-worker
correctness default, and adds one exact collection-parity helper. Codex New accepted the design in
`docs/testing/reviews/BATCH_1_DESIGN_REVIEW.md`; a dedicated implementation branch may now build
that bounded contract, but it still requires implementation cross-review before entering this
program line.

## Batch 2 — low-risk database harness work

Benchmark before adopting any change. Candidates are caching the migrated table catalogue,
benchmarking database worker counts of 1, 2, and 3, applying database-only hook timeouts where
evidence requires them, and moving pure decisions out of database files. A migrated PGlite per
worker is a later prototype, not a default assumption, because isolation and leaked state become
harder to reason about.

## Batch 3 — evidence-based redundancy audit

Audit by functional slice: shared rules, mobile view-models, web view-models/components, HTTP
routes, database behavior, and mocks/contracts. A test may be removed only when the review records
all of the following:

1. The surviving test covers the same boundary and input partition.
2. No distinct mutation is lost.
3. Authentication, serialization, persistence, rendering, composition, or reachability evidence is
   not being mistaken for helper-level evidence.
4. The surviving failure is at least as diagnostic.
5. Runtime or maintenance cost measurably improves.

Every deletion is Sol High author plus Sol High cross-review. Test count falling is never evidence
by itself.

## Batch 4 — database rationalization

Keep pure rules in the fast lane and retain a smaller explicit set of SQL, constraint,
transaction, migration, and persistence cases in the database lane. Do not replace real-database
evidence with a mock that can agree with the implementation's mistake.

## Batch 5 — concurrency honesty

Use PGlite for SQL shape and sequential outcomes. Use injected interleavings for application-level
race decisions. Add a small explicit real-Postgres lane for claims that require actual concurrent
transactions; it must never target production and should be an explicit release/nightly gate, not
an accidental consequence of `vitest run`.

## Review and rollback rules

- Each branch declares file scope before editing and names any overlap with the other owner.
- Authors run targeted tests only. The merger/reviewer runs the full release suite once.
- Any optimization must preserve a command that reproduces the old complete collection.
- Any timing claim names commit, command, worker count, cold/warm state, and machine conditions.
- Any flaky rerun is recorded as a flake; rerun-until-green is not a pass.
- Harness changes land separately from test deletions so either can be reverted independently.
- No production writes, live-Neon tests, package installation, schema change, or migration is part
  of this program without a separate explicit authorization.

## Final gate after the App Store release is live

Merge current `main` into the program line, resolve drift, and have an independent reviewer run:

1. collection parity against the pre-program baseline;
2. fast, database, affected, and release commands from a clean install;
3. scoped typechecks and lint required by touched files;
4. mutation checks for every deletion or consolidated boundary;
5. the full release suite exactly once;
6. a before/after report separating cold, warm, database, and fast-lane time.

Only then may the program be proposed for merge into `main`.
