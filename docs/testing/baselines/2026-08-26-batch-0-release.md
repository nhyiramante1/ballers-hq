# Batch 0 release baseline — 2026-08-26

Reviewer: Codex OG, Sol Medium  
Source commit: `fbb57747ce165bbc1dc187e3433aeea34a0b77e3`  
Source state: clean before the ignored dependency installation  
Node: `v24.16.0`  
Vitest: `4.1.10`  
Sample: cold, after `pnpm install --offline --frozen-lockfile`  
Machine conditions: Codex desktop active; no other suite intentionally launched

The offline install linked 972 packages from the local store and downloaded none. No package,
lockfile, source, schema, migration, database, or remote state changed.

## Collection parity

The configured collection and static inventory agree exactly:

| Evidence | Files |
| --- | ---: |
| `vitest list --filesOnly` | 181 |
| `test-inventory.mjs --json` | 181 |
| Set difference | 0 |

The static check also reported 25 database members, five intentionally explicit live-script tests,
and zero classification drift.

## Single release run

Command:

```powershell
node node_modules/vitest/vitest.mjs run --reporter=default --reporter=json `
  --outputFile.json=<temporary-report>
```

Vitest's existing default used 31 workers (`availableParallelism() - 1` on this 32-thread host).
No worker override or runner change was introduced for the baseline.

| Result | Value |
| --- | ---: |
| Wall time | approximately 122,600 ms |
| Tests | 1,916 |
| Passed tests | 1,882 |
| Failed tests | 34 |
| Test suites reported by JSON | 547 |
| Failed suites reported by JSON | 57 |

The run failed. It was not rerun. The normalized lane summary is:

| Lane | Files | Failed files | Assertions | Sum of file spans (ms) |
| --- | ---: | ---: | ---: | ---: |
| `packages-fast` | 31 | 0 | 401 | 6,785 |
| `mobile-fast` | 47 | 2 | 458 | 22,530 |
| `web-fast` | 78 | 0 | 793 | 29,157 |
| `database` | 25 | 25 | 264 | 1,542,220 |

File spans overlap across workers and are not wall time. Their database sum is included only as a
per-file cost map.

## Database file evidence

Every proposed database member failed after the default parallel run saturated cold PGlite setup
or reset work. The repeated signature was a 10,000 ms `beforeEach` hook timeout.

| Database member | Span (ms) | Failed tests |
| --- | ---: | ---: |
| `apps/web/src/server/account/delete.database.test.ts` | 73,516 | 1 |
| `apps/web/src/server/lineup/service.database.test.ts` | 73,007 | 1 |
| `apps/web/src/server/match/check-in.database.test.ts` | 44,447 | 1 |
| `apps/web/src/server/match/create.database.test.ts` | 63,666 | 2 |
| `apps/web/src/server/match/guest.database.test.ts` | 63,678 | 1 |
| `apps/web/src/server/match/remove-player.database.test.ts` | 61,189 | 1 |
| `apps/web/src/server/match/rsvp.database.test.ts` | 64,297 | 1 |
| `apps/web/src/server/match/transition.database.test.ts` | 61,717 | 2 |
| `apps/web/src/server/match/visibility.database.test.ts` | 69,134 | 1 |
| `apps/web/src/server/moderation/service.database.test.ts` | 61,972 | 1 |
| `apps/web/src/server/player/squad-filter.database.test.ts` | 64,578 | 2 |
| `apps/web/src/server/player/update.database.test.ts` | 69,485 | 2 |
| `apps/web/src/server/profile/bootstrap.database.test.ts` | 31,961 | 1 |
| `apps/web/src/server/push/match-events.database.test.ts` | 60,079 | 1 |
| `apps/web/src/server/push/notify.database.test.ts` | 72,056 | 1 |
| `apps/web/src/server/qstash/service.database.test.ts` | 70,793 | 2 |
| `apps/web/src/server/rating/service.database.test.ts` | 72,050 | 2 |
| `apps/web/src/server/squad/bootstrap.database.test.ts` | 63,527 | 1 |
| `apps/web/src/server/squad/invitations.database.test.ts` | 69,973 | 1 |
| `apps/web/src/server/squad/leave.database.test.ts` | 69,383 | 1 |
| `apps/web/src/server/squad/maintenance.database.test.ts` | 69,896 | 1 |
| `apps/web/src/server/squad/member-management.database.test.ts` | 12,976 | 1 |
| `apps/web/src/server/squad/membership.database.test.ts` | 78,516 | 1 |
| `apps/web/src/server/squad/service.database.test.ts` | 42,563 | 1 |
| `packages/db/src/testing.test.ts` | 57,761 | 1 |

This run establishes contention and timeout cost; it does not isolate migration time from reset
time and does not imply that the underlying database assertions are incorrect.

## Non-database failures

- `apps/mobile/src/providers/auth-session-provider.test.ts`: one 5,000 ms cold-start timeout;
  file span 8,662 ms.
- `apps/mobile/src/providers/match-api-provider.test.ts`: two 5,000 ms cold-start timeouts;
  file span 9,646 ms.

All 31 package-fast files and all 78 web-fast files passed. Forty-five of 47 mobile-fast files
passed. The mobile failures should remain visible when Batch 1 introduces focused fast lanes; they
must not be silently excluded or treated as database contention.

## Batch 0 conclusion

The baseline confirms that the current all-in-one default is not a dependable fast feedback lane on
this machine. The next reviewed batch may separate fast and database collection and choose database
worker limits using repeated focused samples. This record does not authorize test deletion, timeout
inflation, or a runner change by itself.
