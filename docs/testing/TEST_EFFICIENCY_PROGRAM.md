# Test Efficiency Program

Status: active in parallel with product delivery  
Integration branch: `test-efficiency/program`  
Owners: Codex New and Codex OG  
Merge hold: do not merge this program into `main` until the first App Store version is live

## Current integrated checkpoint — 2026-09-10

The accepted Batch 0/1, Batch 2/3, database-groundwork, and mobile-persistence work is assembled on
the isolated first-milestone candidate `codex-third/test-efficiency-milestone-integration`, tested
at `5b0ae85`. Exact collection parity passed at 207 files. The fast lane passed 181 files / 1,805
tests in 9.78s first-process and 9.80s immediate-repeat command wall time; a representative
non-database affected run passed 3 files / 40 tests in 2.24s; the accepted one-worker database
series has a 61.97s median; and the milestone's single release gate passed 207 files / 2,077 tests
in 75.60s command wall time. All owner-approved numeric thresholds are met under the recorded
conditions.

The milestone review, conflict resolution, mutation replays, timing limits, and comparison caveats
are recorded in `baselines/2026-09-10-first-milestone-integration.md`. The first fast run is not
claimed as strict cold-cache certification because earlier focused work had warmed machine and
dependency caches. The older Batch 1 timing is directional context only, not a controlled speedup
comparison.

The shared remote `test-efficiency/program` remains at `425f61d`; the candidate has not published to
that shared line or to `main`. One database worker remains the recommendation. Extra workers,
catalogue caching, shared PGlite reuse, schema or migration changes, and test deletion are not
authorized by this milestone.

## Objective

Reduce the time and noise of Campus Ball's test feedback without weakening confidence. The
program must make the fast path genuinely fast, keep database and release evidence explicit,
remove only proven duplication, and expose gaps that a large green suite currently hides.

This is not a target to delete a percentage of tests. Test count is not a success metric. A change
is successful only when it shortens or clarifies a named verification lane while preserving or
improving the behavior, boundary, mutation, reachability, and persistence evidence that matters.

## Owner-approved first-milestone performance targets — 2026-09-08

Measure these on the established reference machine and report cold/warm state, commit, worker count,
and machine conditions with every result:

- `test:fast`: at most 30 seconds cold and 20 seconds warm;
- a typical non-database `test:affected` run: at most 15 seconds;
- `test:db`: median at most 75 seconds across three comparable samples, with no hook timeout;
- `test:release`: at most 90 seconds wall time;
- exact collection parity, one lane per collected file, and zero classification drift.

There is no test-count reduction target. The first useful milestone ends when Batch 1, the mobile
persistence fixture slice, and the accepted pure-to-fast moves are integrated and the before/after
report either meets these thresholds or identifies the remaining measured constraint. Test deletion,
shared PGlite lifecycle changes, and real-concurrency lanes are later work rather than prerequisites.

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

The other owner reviews each cohesive implementation batch before it enters the program line.
Do not turn planning, helper construction, configuration, focused tests, and documentation into
separate review rounds when they belong to one rollback boundary. At major milestones and before
the final merge, a third independent merger/reviewer checks the integrated result. Only the
designated merger/reviewer runs the full suite; authors run targeted tests and scoped typechecks.
This avoids repeatedly rebuilding the same context or paying for the same serial gate twice.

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

## Review cadence and batch sizing

**Standing owner decision: review at risk boundaries, not workflow stages.** The default unit of
review is a complete, cohesive implementation batch. A batch may contain its plan-derived config,
helper scripts, focused tests, command wiring, evidence, and documentation when they implement one
risk theme and can be reverted together. Preserve intelligible commits inside the branch so an
individual mechanism can still be reverted or investigated without repeating the review.

The normal path is:

1. Use Medium for inventories, written plans, mechanical analysis, and already-decided rewrites.
   These artifacts do not receive their own High review unless they change the risk contract.
2. Implement the whole bounded batch before requesting review. The author runs targeted tests,
   scoped typechecks, collection checks, and mutation probes required by that batch, never the
   full release suite.
3. Use one strong High cross-review on the finished branch. The reviewer checks the interactions
   across the complete diff, may fix small bounded findings on the review branch, and runs the
   batch's single integrated release gate when the batch requires one.
4. Return major structural findings to the author as one consolidated review. Do not create a new
   review round for every small correction; re-review the corrected branch as a whole.
5. Group later consolidation work by behavior area rather than by individual test. A typical
   redundancy batch should cover a coherent slice and roughly 10–20 candidates when the evidence
   remains understandable, with one review for the group.
6. Run an independent High milestone review after several related batches, when a batch changes a
   program invariant, and before proposing the program for `main`.

An additional pre-implementation High gate is required only when the proposed batch crosses one
of these boundaries:

- a test will stop being collected, move lanes, or be deleted;
- runner or parity behavior could create a false-green release result;
- database concurrency, transaction, fixture, or harness semantics will change;
- schema, migration, production data, deployment, secrets, or security boundaries are involved;
- the work no longer fits one clear rollback boundary.

For those cases, record the invariant and rollback boundary before coding, then still wait until
the cohesive implementation is complete for the main cross-review. Do not subdivide the review
unless the reviewer finds that the batch itself is too broad to reason about safely.

For Batch 1 specifically, its accepted design is the pre-implementation gate. Configuration,
collection parity, root commands, focused helper tests, and evidence should now be implemented as
one batch and reviewed once at completion. They do not need separate intermediate reviews.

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

The cohesive implementation and its targeted evidence are recorded on
`codex-og/test-efficiency-b1-implementation` and in
`docs/testing/baselines/2026-08-26-batch-1-lanes.md`. Per the risk-boundary cadence, configuration,
commands, parity tooling, focused tests and evidence receive one High review together. The author
did not run `test:release`.

Codex New accepted the complete implementation with one bounded collection false-green correction
in `docs/testing/reviews/BATCH_1_IMPLEMENTATION_REVIEW.md`. The reviewer ran `test:release` exactly
once on the corrected state: collection parity passed at 182 files and all 1,921 tests passed.
Batch 1 is ready for integration into the shared program line; it remains separate from `main`.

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
