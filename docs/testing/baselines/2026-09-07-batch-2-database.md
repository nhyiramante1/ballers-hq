# Batch 2 database benchmark baseline — 2026-09-07

Author: Codex New, Sol Medium
Program base: `5fbb0e3` (`origin/test-efficiency/program`)
Measurement commit: `dc190480547e7ebf368a1aec2e4b0af5ce1023d9`
Measurement branch: `codex-og/test-efficiency-b1-implementation`
Source state: clean dedicated Batch 1 validation worktree
Node: `v24.16.0`
Vitest: `4.1.10`

This is benchmark and classification evidence only. It changes no database worker default,
transaction, fixture, reset, PGlite lifecycle, runner configuration, test collection, test body,
schema, or migration.

## Environment and method

The machine reported a 13th Gen Intel Core i9-13900HX, 32 logical CPUs, 31.8 GiB total memory,
and 2.0 GiB free before the lane samples. Thirteen Node processes were already present, including
one long-lived process with substantial accumulated CPU time. These are contention-loaded local
samples, not portable performance claims.

The lane benchmark ran the settled Batch 1 database project nine times in interleaved worker order
`1, 2, 3, 3, 2, 1, 2, 1, 3`:

```powershell
node node_modules/vitest/vitest.mjs run `
  --project=database --maxWorkers=<1|2|3> --reporter=json --outputFile=<sample.json>
```

The command-line worker value was temporary benchmark input. It did not edit the one-worker
project default. A sandboxed attempt failed while loading the Vite config because process spawn
was denied; it collected no tests and is excluded from the samples below.

## Database-lane results

Every real sample passed all 25 files and 264 tests. No sample reproduced the Batch 0 database-hook
timeout signature.

| Workers | Wall samples (ms) | Median | Range | Result |
| ---: | --- | ---: | ---: | --- |
| 1 | 86,204; 83,862; 91,137 | 86,204 | 7,275 | all passed |
| 2 | 79,693; 91,386; 82,990 | 82,990 | 11,693 | all passed |
| 3 | 87,606; 92,530; 83,135 | 87,606 | 9,395 | all passed |

Two workers had the lowest median, 3.2 seconds (3.7%) below one worker, but its own 11.7-second
range is more than three times that difference and all three ranges overlap. This pass therefore
does not justify changing the conservative one-worker default. A clean-machine repeat and High
runner/harness review are required before adoption.

The slowest median file spans across the nine JSON reports were:

| File | Tests | Median span (ms) | Median first assertion (ms) |
| --- | ---: | ---: | ---: |
| `squad/membership.database.test.ts` | 36 | 3,490 | 1,863 |
| `lineup/service.database.test.ts` | 13 | 3,104 | 2,010 |
| `rating/service.database.test.ts` | 13 | 2,751 | 1,819 |
| `account/delete.database.test.ts` | 16 | 2,610 | 1,739 |
| `match/visibility.database.test.ts` | 11 | 2,512 | 1,873 |

The first hooked assertion normally includes that file's lazy create-and-migrate. Push notification
copy is an unhooked top-level suite, so its first database-composition assertion, not its first file
assertion, carries the startup cost. The table is diagnostic evidence, not a fixture-only timing:
assertion duration can also include reset, seeding, and production behavior.

## Harness lifecycle probe

`scripts/test-database-lifecycle-benchmark.mts` invokes the existing `createTestDatabase()` and
times creation/migration, empty reset, one-user dirty reset, and close. A separate probe database
replays the same migrations and prices the two statements inside `reset()` independently; it is
instrumentation, not an alternate harness.

Final command:

```powershell
$env:BENCHMARK_COMMIT = 'dc190480547e7ebf368a1aec2e4b0af5ce1023d9'
node_modules\.bin\tsx.cmd scripts\test-database-lifecycle-benchmark.mts `
  --samples=3 --reset-iterations=5 --catalogue-iterations=50
```

| Operation | Samples | Minimum (ms) | Median (ms) | Maximum (ms) |
| --- | ---: | ---: | ---: | ---: |
| create and migrate | 3 | 1,656.243 | 1,703.981 | 1,753.047 |
| reset empty database | 15 | 19.563 | 24.580 | 32.696 |
| reset after one user insert | 15 | 19.528 | 24.420 | 32.984 |
| close | 3 | 6.751 | 8.900 | 10.909 |
| public-table catalogue query | 50 | 0.995 | 1.684 | 2.055 |
| truncate using already-known names | 50 | 15.960 | 26.204 | 33.890 |

The migrated database exposed 19 public tables. The Drizzle migration ledger was not in the public
catalogue and therefore was not a reset target, matching the current harness comment.

## Executed lifecycle count and cost estimate

The lane has 264 tests. Three `profilePatch` tests and seven reminder-copy tests are top-level
siblings outside database hooks. The remaining 254 tests execute a file-local database
`beforeEach`; the harness and lineup suites each execute one additional deliberate mid-test reset.
That yields 25 create/migrate operations, 256 resets, and 25 closes in a complete database run.

Applying the lifecycle medians gives a directional fixed-cost estimate:

- creation/migration: about 42.6 seconds (`25 × 1,703.981ms`);
- resets: about 6.3 seconds (`256 × 24.58ms`);
- closes: about 0.2 seconds (`25 × 8.9ms`);
- combined: about 49.1 seconds, or 57% of the one-worker lane median.

This is not a measured decomposition of one Vitest run: the lifecycle probe is a separate process
and excludes transform, collection, fixture inserts, and product behavior. It is strong enough to
rank opportunities. Per-file creation/migration is the dominant fixed cost. Even a perfect
catalogue cache could save only about 0.43 seconds (`256 × 1.684ms`), roughly 0.5% of the one-worker
median, before accounting for cache correctness.

## Fixture inventory

Static source inspection found 40 locally named `seed*`, `insert*`, or `create*` fixture helpers
and 174 `harness.db.insert(...)` call sites. Fifteen files define a `seedUser`/`seedHost`-style
helper, but they do not share one contract:

- some insert only a user;
- some also require a Better Auth account;
- some require a profile;
- two require account and profile rows;
- account deletion deliberately adds verified email, image, profile, account, and session-relevant
  state.

Names alone therefore do not prove safe consolidation. The 40 helpers and 174 inserts are a
maintenance inventory; no runtime benefit is attributed to sharing them. Any shared fixture layer
must preserve each test's deliberately absent rows and receive High risk-boundary review.

## Pure-to-fast measured boundary

The six accepted Batch 0 move groups contain 17 current test executions. Ten already sit outside
database hooks (three `profilePatch`, seven reminder-copy), while seven currently pay a reset. At
the measured reset median, moving all seven hooked pure decisions avoids only about 172ms of
database reset work per complete lane run, and no database file or migration disappears. Four new
fast test files may also add transform cost.

Their benefit is therefore honest lane ownership and faster focused feedback, not a claimed release
speedup. Database composition survivors remain required exactly as recorded in the Batch 0 audit.

## Evidence boundary

No full release suite ran. The benchmark did not contact Neon or any external database. It did not
change collection or write production data. Raw JSON samples were local measurement artifacts and
are not part of the committed baseline. The benchmark tool passed its scoped TypeScript check and
a final one-sample in-memory smoke run after the recorded measurement run.
