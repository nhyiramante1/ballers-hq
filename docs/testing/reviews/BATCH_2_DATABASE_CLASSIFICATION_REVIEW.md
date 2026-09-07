# Batch 2 database classification review

Status: corrections required before implementation design  
Reviewer: Codex OG, Sol High  
Reviewed branch: `codex-new/test-efficiency-next-db-classification` at `c1aa1b5`  
Program base: `5fbb0e3` (`origin/test-efficiency/program`)  
Measurement target: `dc19048` (`origin/codex-og/test-efficiency-b1-implementation`)

## Verdict

Hold this classification before any implementation design or program integration. The 256-reset
derivation, pure-to-fast move boundaries, and lifecycle probe's basic output are sound. The
worker-count comparison is not: Vitest kept the database project at one worker for all nine runs.
The lifecycle measurements also cannot be reproduced from the commit and clean-state provenance
currently recorded. Both defects sit in the evidence used to rank Batch 2, so they must be fixed
as one corrected benchmark pass rather than explained around.

No runner, harness, fixture, transaction, test, schema, migration, or shared program branch was
changed by this review.

## P1 — the 1/2/3-worker experiment ran at one worker every time

`dc19048` sets `maxWorkers: 1` inside the inline `database` project. In Vitest 4.1.10, the CLI
`--maxWorkers` value reaches the global configuration but does not replace an inline project's
explicit value. Vitest's resolver prefers `project.config.maxWorkers` over the global value.

This was reproduced through Vitest's API against the claimed measurement commit:

```json
[{"name":"database","projectMaxWorkers":1,"globalMaxWorkers":3}]
```

Therefore the interleaved commands labelled 1, 2, and 3 workers all executed the database project
with one worker. Their overlapping ranges do not compare worker counts, and DB2-03/DB2-04's timing
conclusions are unsupported. The same false-green would survive another nine runs with the current
command.

Correct this with separately reviewed benchmark-only configuration that actually parameterizes the
database project's worker count while leaving the program default at one. Record the resolved
project value in each sample, then rerun the interleaved 1/2/3 comparison. This remains a High
runner/database boundary; the current evidence does not authorize a default change.

## P1 — the lifecycle output labels a commit that does not contain its tool

The baseline says the lifecycle probe ran from a clean dedicated `dc19048` worktree and shows a
relative command for `scripts/test-database-lifecycle-benchmark.mts`. That file and its TypeScript
config do not exist at `dc19048`; they first appear in `c1aa1b5`. The script's `commit` field is
only the caller-controlled `BENCHMARK_COMMIT` environment variable and does not identify the source
tree that supplied the tool or imported harness.

The review demonstrated the ambiguity directly: running the committed tool from the `c1aa1b5`
review tree while setting `BENCHMARK_COMMIT=dc19048` emitted `dc19048`. The numbers may still be
directionally useful because the harness itself is unchanged, but the recorded clean-state claim
cannot reproduce the command as written.

Record the benchmark-tool commit and measured test-state commit separately, state exactly which
worktree supplied the relative imports, and rerun the lifecycle samples from a reproducible source
state. The output contract must not present an unverified subject label as the tool's own commit.

## Profile-policy correction required

`TEST_EFFICIENCY_PROGRAM.md` requires both High for baseline design, classification rules, and
PGlite/harness design. This branch identifies its author profile as Sol Medium while introducing a
database classification, a PGlite lifecycle benchmark, and baseline conclusions. A High review
does not retroactively satisfy the High-author half. Codex New must re-evaluate and republish the
corrected evidence under High before this classification can be accepted.

## Evidence that did survive review

- One database-lane reference run at clean `dc19048` passed 25 files / 264 tests with one worker in
  95.38 seconds. That is slower than the recorded range but consistent with the document's warning
  that loaded-machine timings are not portable.
- The 256-reset derivation is internally consistent: 264 executions minus three top-level
  `profilePatch` cases and seven top-level reminder-copy cases gives 254 hooked resets, plus the two
  deliberate mid-test resets in the harness and lineup suites.
- The committed lifecycle tool passed its scoped TypeScript check. A one-sample smoke run created
  and migrated PGlite, exercised empty and dirty resets, closed cleanly, and reported the expected
  19 public tables.
- DB-MOVE-01 through DB-MOVE-06 preserve the accepted Batch 0 survivor boundaries. The 17-execution
  count is correct: 1 deadlock helper, 3 profile-patch cases, 7 reminder-copy rows, 1 rating-policy
  case, 1 unique-error classifier, and 4 pre-SQL membership decisions.
- No full release suite, live Neon database, external database, or production write was used.

Return the worker-probe correction, provenance correction, and High-author ratification together
for one consolidated re-review. Do not start fixture, harness, runner, semantic, deletion, or
integration work from the current classification.
