# Batch 2 database benchmark baseline — corrected 2026-09-07

Author: Codex New, Sol High
Program base: `5fbb0e3` (`origin/test-efficiency/program`)
Benchmark tool commit: `066550e0a01939bcf2769676ea68dc6dd2ca01f5`
Measured test-state commit: `066550e0a01939bcf2769676ea68dc6dd2ca01f5`
Settled Batch 1 database-source reference: `dc190480547e7ebf368a1aec2e4b0af5ce1023d9`
Measurement worktree: `C:\Users\nhyir\Experiments\campus-ball-codex-test-efficiency-db`
Source state: clean dedicated worktree for every recorded sample
Node: `v24.16.0`
Vitest: `4.1.10`

This supersedes the Medium-authored worker and lifecycle evidence previously recorded in this file.
The earlier 1/2/3 labels were invalid because Batch 1's inline database project remained at one
worker. Its timing conclusions are withdrawn. This corrected pass changes no release runner,
database worker default, collection, transaction, fixture, reset, PGlite lifecycle, test body,
schema, or migration.

## Reproducible source and configuration

Both benchmark drivers discover `git rev-parse HEAD`, reject any tracked or untracked dirty path,
and report the relative files used from their current worktree. They do not accept a caller-supplied
commit label. The tool and measured test tree therefore identify `066550e` separately even though
they intentionally coincide in this pass.

The database tests, harness, schema, and migrations at `066550e` are byte-identical to the settled
Batch 1 reference; this command produced no paths:

```powershell
git diff --name-status dc19048..066550e -- `
  apps/web/src packages/db/src packages/db/migrations
```

`vitest.database-benchmark.config.ts` is benchmark-only. It reads
`DATABASE_BENCHMARK_WORKERS` and sets `test.maxWorkers` on its sole database project. The driver
uses Vitest's Node API and refuses to run unless the resolved project is exactly
`database-benchmark` with the requested worker value. This branch's `vitest.config.ts` remains
unchanged from program base `5fbb0e3`; the settled Batch 1 config at `dc19048` separately retains
its conservative one-worker database default.

## Worker method

The corrected lane benchmark ran nine times in interleaved order `1, 2, 3, 3, 2, 1, 2, 1, 3`:

```powershell
node_modules\.bin\tsx.cmd scripts\test-database-worker-benchmark.mts `
  --workers=<1|2|3> --output=<sample.json>
```

Each JSON report records requested workers, Vitest's resolved global and project values, tool and
measured commits, exact include patterns, wall time, file/test totals, failures, skips, and
unhandled errors. Raw reports remain local measurement artifacts outside the repository.

The machine was contention-loaded, so absolute times are not portable. Interleaving reduces but
does not remove that limitation.

## Corrected database-lane results

Every sample resolved the worker value shown and passed 25 files / 264 tests with no skips,
failures, unhandled errors, or Batch 0 hook-timeout signature.

| Workers | Wall samples (ms) | Median (ms) | Range (ms) | Result |
| ---: | --- | ---: | ---: | --- |
| 1 | 102,001.853; 90,801.181; 81,595.060 | 90,801.181 | 20,406.793 | all passed; resolved 1 |
| 2 | 52,722.784; 47,966.980; 55,000.599 | 52,722.784 | 7,033.619 | all passed; resolved 2 |
| 3 | 40,936.519; 39,502.987; 46,452.039 | 40,936.519 | 6,949.052 | all passed; resolved 3 |

Two workers were 41.9% below the one-worker median. Three workers were 54.9% below one and 22.4%
below two. That is a strong signal for a separately reviewed runner prototype, but it is not an
authorization to change the default. The experiment does not prove fixture isolation,
transactional equivalence, deterministic cleanup after a worker failure, or real PostgreSQL
concurrency semantics.

## Harness lifecycle probe

The lifecycle command used the same clean `066550e` worktree and relative imports:

```powershell
node_modules\.bin\tsx.cmd scripts\test-database-lifecycle-benchmark.mts `
  --samples=3 --reset-iterations=5 --catalogue-iterations=50
```

Its output self-reported the tool plus `packages/db/src/testing.ts`, `schema.ts`, and migrations
from `066550e`. It created only in-memory PGlite databases.

| Operation | Samples | Minimum (ms) | Median (ms) | Maximum (ms) |
| --- | ---: | ---: | ---: | ---: |
| create and migrate | 3 | 1,903.390 | 2,240.216 | 3,234.887 |
| reset empty database | 15 | 23.810 | 41.121 | 55.091 |
| reset after one user insert | 15 | 27.060 | 37.933 | 55.321 |
| close | 3 | 8.919 | 10.123 | 15.677 |
| public-table catalogue query | 50 | 1.074 | 1.702 | 2.307 |
| truncate using already-known names | 50 | 20.146 | 27.282 | 44.288 |

The migrated database exposed 19 public tables. The Drizzle migration ledger was not in the public
catalogue and therefore was not a reset target, matching the current harness contract.

## Executed lifecycle count and directional cost

The accepted derivation remains 25 create/migrate operations, 256 resets, and 25 closes. Of 264
tests, three `profilePatch` and seven reminder-copy cases are top-level siblings outside database
hooks. The other 254 execute a file-local reset, while the harness and lineup suites each perform
one deliberate mid-test reset.

Using this corrected probe's medians gives a directional fixed-cost estimate:

- creation/migration: about 56.0 seconds (`25 × 2,240.216ms`);
- dirty resets: about 9.7 seconds (`256 × 37.933ms`);
- closes: about 0.3 seconds (`25 × 10.123ms`);
- combined: about 66.0 seconds, or 72.7% of the one-worker lane median.

This is not a decomposition of a Vitest run. The lifecycle process excludes transform,
collection, most fixture inserts, and product behavior. It ranks creation/migration as the largest
fixed-cost target. Even eliminating every catalogue query would save only about 0.44 seconds
(`256 × 1.702ms`) before correctness costs.

## Fixture and pure-move boundaries

Static inspection still finds 40 locally named `seed*`, `insert*`, or `create*` fixture helpers and
174 `harness.db.insert(...)` call sites. Fifteen files define a `seedUser`/`seedHost`-style helper,
but their required rows differ across user-only, account, profile, combined, and deletion-specific
states. This is a maintenance inventory, not evidence for semantic consolidation.

The six accepted Batch 0 pure-to-fast groups contain 17 executions. Ten already sit outside DB
hooks; seven currently pay a reset. At the corrected dirty-reset median, those seven represent
about 266ms per complete lane, and moving them removes no database file or migration. Their value
is honest lane ownership and focused feedback, not a release-speed claim. Every recorded database
composition survivor remains required.

## Evidence boundary

No full release suite ran. No Neon, external database, production write, schema change, migration,
dependency install, collection change, fixture change, transaction change, or harness semantic
change occurred. The scoped tooling typecheck passed before measurement. This corrected evidence
returns the worker probe, provenance fix, and High-author ratification together for one
consolidated cross-review.
