# Test-efficiency first milestone integration — 2026-09-10

Integrator and independent milestone reviewer: Codex Third, Sol High  
Candidate branch: `codex-third/test-efficiency-milestone-integration`  
Tested commit: `5b0ae85f6865154879260c1fb3d9135565b325e1`  
Shared program ancestor: `425f61d75495e666ac9f913790334c384733f9ab`

## Verdict

The first milestone candidate is accepted on the isolated candidate branch. It combines the
independently accepted database-groundwork checkpoint at `b8e8cf2` with the independently accepted
mobile-persistence checkpoint at `08dc231`. Exact collection parity is preserved, every owner-set
timing threshold was met in the recorded samples, the combined release gate passed once, and no
production application behavior, schema, migration, dependency, runner default, or shared program
branch changed.

This result authorizes promotion of the candidate into `test-efficiency/program` by its designated
custodian. It does not authorize merging the program into `main`; that hold remains until the first
App Store release is live and the final post-release gate is complete.

## Integration and conflict resolution

The candidate started at accepted database review `b8e8cf2`, which already contains the accepted
Batch 2/3 integration. Accepted persistence review `08dc231` was merged at `5b0ae85`.

Two textual conflicts were resolved:

- `apps/mobile/src/lib/theme-store.test.ts` retains Batch 3's accepted removal of two redundant
  adapter-reporting cases and persistence review's two direct shared-fixture failure contracts.
  The resulting three persistence suites contain 40 tests: the accepted 38 surviving adapter cases
  plus the two direct contracts.
- `WORKPLAN.md` retains the newer database-review dispatch board. The persistence acceptance remains
  recorded in `docs/testing/reviews/MOBILE_PERSISTENCE_MECHANICAL_REVIEW.md`; this milestone entry
  supersedes the board's older next-owner line.

The refreshed remote state still placed `origin/test-efficiency/program` at `425f61d`; it is an
ancestor of this candidate. Codex New's branch was not checked out, reset, merged, or pushed, so the
pass did not contend with that seat's unfinished work.

## Correctness evidence on the combined tree

| Check | Result |
| --- | --- |
| Persistence focused suites | 3 files / 40 tests passed |
| Persistence four-guard no-throw mutation | red: 2/40 failed at the direct Web and Secure fixture contracts |
| Theme persistence-flag mutation | red: 4/23 failed at retained Web, Secure, and memory assertions |
| Database harness | 17/17 passed |
| Database representative mutations | independently accepted red probes for identity restart, late-table discovery, and closed-instance cleanup |
| Mobile scoped typecheck | passed |
| Database package typecheck | passed |
| Benchmark-tool typecheck | passed |
| Benchmark negative checks | passed |
| Exact collection parity | 207 files; 181 fast plus 26 database files |

Every temporary mutation was restored before the clean commit and measured runs. The persistence
merge adds no test file; the integrated total remains 207 files.

## Milestone timing evidence

Node 24.16.0, Vitest 4.1.10, Windows reference machine. Commands ran from clean source commit
`5b0ae85`, with one database worker and no competing test process started by this task. Temporary
and JSON evidence paths were outside the Git worktree under
`C:\Users\nhyir\Experiments\campus-ball-benchmark-evidence-third`.

| Lane | Files / tests | Vitest duration | Command wall | Target | Result |
| --- | ---: | ---: | ---: | ---: | --- |
| First fresh fast process after integration | 181 / 1,805 | 8.99s | 9.78s | cold <=30s | met as observed |
| Immediate valid fast repeat | 181 / 1,805 | 9.04s | 9.80s | warm <=20s | met |
| Representative non-database affected run, `--changed=b8e8cf2` | 3 / 40 | 0.21s | 2.24s | <=15s | met |
| Database, accepted nine-sample one-worker series | 26 / 272 | n/a | 61.97s median | <=75s median | met |
| Integrated release, run once | 207 / 2,077 | 74.20s | 75.60s | <=90s | met |

The first fast process is the first complete fast-lane process after the integration merge, but it
is not a laboratory cold-cache result: OS and dependency caches were not cleared and earlier focused
review commands had already run on the machine. It is therefore reported as meeting the cold numeric
limit under observed conditions, not as strict cold-cache certification.

One attempted repeat is excluded from timing evidence. Windows denied Vitest access to its default
temporary directory before imports or tests (`EPERM`, 181 files reported failed with zero tests).
The valid repeat pinned `TEMP` and `TMP` to the external writable evidence directory. The invalid
attempt was not rerun-until-green test evidence and does not count as a sample.

## Before/after interpretation

Batch 1 recorded a 157-file / 1,657-test fast lane at 27.62 seconds Vitest duration. The current
candidate runs the larger 181-file / 1,805-test fast lane in about nine seconds in both recorded
processes. This is useful directional context, but not a controlled speedup calculation: the source
tree, machine activity, dependency state, and cache conditions differ. No percentage improvement is
claimed.

The accepted database series is likewise the comparison authority for the 75-second median target,
not the single database portion of the integrated release. One worker remains the recommended
default. The evidence does not justify extra workers, catalogue caching, shared PGlite reuse, or
weaker isolation.

## Handoff

**Next owner:** Codex New or the owner-designated shared-program custodian.  
**Required reasoning:** Sol High for promotion of a milestone candidate.  
**Immediate action:** review this report and fast-forward or merge
`codex-third/test-efficiency-milestone-integration` into `test-efficiency/program` without rewriting
history.  
**Following-stage blocker:** do not merge the test-efficiency program into `main` until the first App
Store release is live and the documented final post-release gate passes.
