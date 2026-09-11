# Database groundwork sweep review

Status: accepted with bounded reviewer corrections  
Reviewer: Codex OG, Sol High  
Reviewed branch: `codex-new/test-efficiency-db-groundwork-sweep` at `2ec85ba`  
Review branch: `codex-og/review-test-efficiency-db-groundwork-sweep`  
Corrected functional commit: `57db6a7`

## Verdict

Accept the database-groundwork sweep through the review branch. The 17-case harness suite proves
the intended reset, transaction, instance-lifetime, and migration-ledger boundaries. The recorded
nine-sample worker result remains adequate to retain the one-worker database default and defer
catalogue caching and PGlite reuse.

The review found two false-green paths in benchmark evidence handling. Both were bounded to the
operator tooling and corrected together before the single release gate:

1. Both benchmark writers allowed a new evidence file inside the Git worktree. Their pre-write
   `sourceAfter` check could report clean and `success: true`, then the final write left the tree
   dirty. The lifecycle tool reproduced exactly that result. Both tools now resolve the evidence
   parent and reject any output path inside the real worktree before opening a database or runner.
2. The worker tool recorded resolved `pool` and `isolate` values but accepted a run based only on
   project name and worker count. It now requires exactly one `database-benchmark` project with the
   requested worker count, `pool: forks`, and `isolate: true`. Direct negative checks cover missing
   and duplicate projects plus name, worker, pool, and isolation drift.

No release runner, lane membership, database default, harness implementation, schema, migration,
application fixture, production code, or shared program branch changed in the correction.

## Adversarial harness review

Three representative mutations were applied individually at their executing harness boundary and
restored before the clean run:

| Boundary | Temporary mutation | Observed result |
| --- | --- | --- |
| Identity reset | Remove `restart identity` from the harness truncate | 1/17 red; generated id was `3` instead of `1` |
| Late-table discovery | Omit the post-reset `sweep_late_table` from the executing table list | 1/17 red; its row survived reset |
| Instance cleanup | Make `close()` return without closing the PGlite client | 1/17 red; the closed query path still resolved |

The restored `packages/db/src/testing.ts` has no diff. The clean harness file passed 17/17.

## Benchmark and cleanup review

The benchmark negative checks accept the exact valid execution shape and reject twelve incomplete
or failed execution shapes. They now also reject all six configuration mutations and any evidence
path inside the worktree.

A one-sample lifecycle smoke wrote outside the worktree at functional commit `57db6a7`. It reported
`success: true`, identical source commits, clean source state before and after, and one recorded
sample for every creation, reset, fixture, close, catalogue, and truncate timing.

A targeted one-worker benchmark then resolved exactly one project with `maxWorkers: 1`,
`pool: forks`, and `isolate: true`; all 26 database files and 272 tests passed, `problems` was empty,
and source state was clean before and after. Its 66.98-second run is a reviewer smoke, not a new
controlled median and not grounds to change the existing worker recommendation.

## Reviewer-owned checks

| Check | Result |
| --- | --- |
| Database harness | 17/17 passed |
| DB package typecheck | passed |
| Benchmark-tool typecheck | passed |
| Benchmark negative checks | passed |
| Collection parity | exact at 207 files |
| Single `test:release` gate | 207/2075 passed in 78.81 seconds |

The release gate ran exactly once on the corrected functional state. Its 78.81-second wall time is
below the 90-second milestone target, but remains one uncontrolled sample rather than the pending
controlled before/after comparison.

## Remaining program boundary

This acceptance authorizes later consolidation into `test-efficiency/program`; it does not itself
update that shared line, adopt extra database workers, add shared PGlite state, or publish anything
to `main`. Mobile persistence remains excluded until a reviewer other than its Codex OG author
accepts or rejects it.

**Next owner:** Codex New

**Required reasoning:** Sol High

**Immediate action:** Independently review `origin/codex-og/test-efficiency-persistence-mechanical`, correct bounded findings if necessary, and record acceptance or rejection.

**Following-stage blocker:** Shared program assembly waits on the mobile-persistence decision; milestone completion then waits on controlled measurements and an independent High audit, while publication to `main` remains held for the live App Store release.
