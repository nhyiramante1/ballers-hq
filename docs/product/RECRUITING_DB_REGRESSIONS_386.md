# #386: recruiting merge database gate

Codex Third, 2026-10-24. Branch `codex-third/review-363`, starting at `a3875264`.

Both reported failures were reproduced: 2 failures / 48 passes across the two
files. They shared a cold-versus-initialized profile assumption, not a stale-cache
or per-match-query defect. This correction changes tests and handoff evidence only;
application behavior, validators and database/schema code are unchanged.

## Cause and preserved behavior

#363 deliberately makes the first private `/me` call allocate a missing referral
code. `getMine` reuses its batched recruiting projection when a code exists; only
when absent does it call `createReferralService.summary`:

1. Check referral readiness.
2. Read the existing code.
3. Allocate the missing code (a real profile write).
4. Load the referral summary.

That adds four fixed statements once. It also correctly advances the global
`pg_current_snapshot` generation. A tag captured before that committed profile
write must invalidate; returning 304 against the old global generation would be
incorrect. Later `/me` calls with the code already present do not write or advance
the generation, aside from the separately existing measured-attendance OG heal.
Moving provisioning elsewhere would change the accepted feature lifecycle and is
outside this fix. No invalidation was suppressed, generation scope narrowed, or
code-allocation behavior removed to make the tests green.

## Stronger validator and budget regressions

`read-validator.database.test.ts` settles invite bootstrap before the unchanged
request test, then explicitly checks the generation is stable across `/me` reads.
It still checks real detail and list routes return 304 with empty bodies, skip the
actual loaders, and isolate viewers. All nineteen write invalidation cases remain.

A separate new regression starts with a missing code and asserts:

- Detail construction leaves generation unchanged.
- `/me` returns a valid newly allocated code and changes generation.
- Reusing the pre-bootstrap tag returns 200 and a fresh tag.
- A repeated `/me` read leaves generation unchanged.
- The fresh tag then returns 304 and does not invoke the detail loader.

`summary-list.database.test.ts` now measures cold and warm `/me` separately,
preserving timing fields in the report. It asserts exactly six warm queries,
four extra cold statements, and the existing one-statement OG-heal surcharge.
The equal one-versus-sixteen batch assertion and <=15 batch ceiling are unchanged.
No performance ceiling was raised or regression assertion removed.

Measured on the same migrated disposable 16-match fixture:

| Read | Queries |
| --- | ---: |
| Cold `/me`, missing referral code | 10 |
| Warm `/me`, code present | 6 |
| Warm `/me` plus existing OG-heal check | 7 |
| Summary batch, one match | 15 |
| Summary batch, sixteen matches | 15 |
| Current complete list | 20 |
| Legacy detail-derived list | 429 |

The count difference is intentional and constant. No per-match recruiting query
was introduced. Wall times were captured for continuity but are not asserted.

## Validation and handoff

- Both full files: **2 files / 51 tests PASS**, including the new bootstrap case.
- Final budget-only report rerun: **1 PASS**, with the table above.
- Web typecheck PASS; `git diff --check` PASS.
- Whole database project: **68 files / 1,119 tests PASS**, one fork worker (185 seconds).

Commands:

```powershell
pnpm exec vitest run apps/web/src/server/match/read-validator.database.test.ts apps/web/src/server/match/summary-list.database.test.ts --project=database --maxWorkers=1 --pool=forks
pnpm exec vitest run --project=database --maxWorkers=1 --pool=forks
pnpm --filter @campus-ball/web typecheck
```

Windows test processes use task-writable TEMP/TMP and one fork worker outside the
sandbox for disposable HTTP/database access. No fast/native/concurrency/release
suite was repeated for these database-test-only changes. The previously accepted
application source is unchanged; no mobile/native files changed. No production
query/write, main push or deployment/publication was performed.

Next owner: Claude New, merge seat. Required reasoning: medium. Immediate next
action: rerun the combined merge gate on this branch, retaining #381/#382 runtime
fixes. Approval before following stage: separate explicit owner confirmation for
main push, server/production changes or app/live/OTA publication.
