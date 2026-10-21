# Lean match list (#326)

Branch: `codex-og/lean-match-list`. Base: `201dc17a` (current main when OG started). Codex New continued the owner's supplied handoff, preserving OG's existing implementation and adding a missing-profile parity regression. No deployment, production query, migration, client update or cache change was performed.

## Implementation

`createMatchService.list` keeps the existing visibility, draft, history, demo-match and app-mode selection. It now passes those authorized ids to `loadMatchSummaries` rather than building a full detail for each id and discarding most of it.

The summary builder batches its SQL reads across all ids. It reads roster/role facts, memberships and sign-in availability, viewer-specific ratings/votes, received-rating counts, relevant audit events, lineup preferences, blocks and venue history. Expected turnout shares one attendance-history read across confirmed users. It does not construct player display cards, recap ratings, day rankings, podium images, lineup history or head-to-head data for every match. Counts, including `counts.attended`, and all existing viewer capabilities/flags remain present. The roster facts are still proportional to the visible roster size; this is fixed-query batching, not a claim of constant CPU or constant returned database rows.

The existing single result-card stamp remains on the same latest persisted completed/settled match. Its canonical result-card loader still runs once, rather than replacing the fingerprint with an incomplete cheaper hash. Modern app-mode clients retain their existing extra account-mode lookup.

Pure authority, lifecycle facts and result projection are shared by the detail and summary paths. Rating membership projection is also shared. The original list path is retained only in `summary-list-reference.test-support.ts` as a real-database comparison/measurement oracle; production list requests never call it.

## Parity evidence

`summary-list.database.test.ts` builds a varied 16-match disposable migrated PostgreSQL/PGlite fixture and compares every parsed summary with the original detail-derived result, including list ordering and viewer fields. Eight identities cover home owner, manager, member, away owner/member, neutral organiser, guest and dual-squad membership. Both legacy and modern result/app-mode flags run.

The fixture includes hosted drafts, ordinary and squad matches, off-app opposition, private lineups and per-match preferences, pending/declined invitations, a suspended away squad, completed/revealed matches, ordinary cancellation, not-played history, late arrivals, an unverified guest, open rating/MVP eligibility, edits/new players to rate, blocks, venue changes and reminder cooldowns. Additional variants cover suspended profiles, missing sign-in accounts and unrecorded attendance. The added missing-profile test verifies the deliberately different rating and MVP rules: an attended roster account can remain an MVP candidate without a profile, while ordinary rating eligibility requires the active profile. The lean list matches the existing behavior.

## Measurement

One warmed local sample, same database and viewer, default playing-mode list:

| Read | Original | Lean |
| --- | ---: | ---: |
| Matches returned | 16 | 16 |
| SQL queries | 397 | 20 |
| Elapsed milliseconds | 479.82 | 37.89 |

The summary batch without stamping uses 15 queries for both one and sixteen matches. Tests assert equal batch query counts, a ceiling of 15, one retained result stamp, and summary equality. Wall time is reported, not used as a flaky CI speed threshold. The raw report is [lean-match-list.json](assets/lean-match-list.json).

This is about 95% fewer SQL calls in this fixture, not a measured 95% production CPU saving. PGlite elapsed time excludes remote database/network latency and is not Vercel Fluid Active CPU. The owner's production observability needs to confirm endpoint CPU after an approved deployment; no billing-limit or monthly-usage forecast is claimed.

Reproduce the benchmark with `LEAN_LIST_BENCH_REPORT` set to an optional output JSON path, then run:

```powershell
node node_modules/vitest/vitest.mjs run --project=database apps/web/src/server/match/summary-list.database.test.ts --maxWorkers=2 --testTimeout=30000 --reporter=verbose
```

## `/api/me` inspection

The same fixture measures four queries and 5.24 ms for `createPlayerService.getMine`. Enabling eligibility for an unstamped founder adds exactly one conditional `UPDATE ... EXISTS`, for five queries total. The query-count regression asserts one heal statement and one additional call; no per-match recovery loop was introduced. The existing self-heal implementation was left unchanged.

Obvious follow-up opportunities are the overlapping profile reads in `service.get` and the preference read, and loading attendance history for reliability/played-count projections on each request (plus the MVP award aggregate). Any reuse or caching must preserve current consent, suspension, attendance and badge state. These are reported opportunities, not an unreviewed change to authentication/profile behavior inside #326.

## Verification and known baseline failure

- Lean-list real-database parity and measurement: 21 tests passed.
- Database regressions: 11 files, 228 tests passed. Covers match visibility, guests, app mode, organiser handover, reach, results/result-card versions, history visibility, squad lineup settings, rating service and OG self-heal.
- All four workspace typechecks passed. Collection parity passed: 508 files.
- Full fast run: 445 files and 3,972 tests passed; one suite failed at collection, so the full fast gate is **not green**.
- The failure is unchanged `apps/mobile/src/providers/auth-session-storage.test.ts`, which imports Better Auth's real adapter and fails to find native `ExpoLinking` (with missing `TurboModuleRegistry` mock warnings). A separate detached checkout of untouched base `201dc17a`, using the same installed dependencies, reproduces the identical failure with that one test. No #326 server implementation exists in that checkout. This is a verified baseline test-environment failure, not waived or silently excluded.

Next owner: Claude OG, high reasoning, review the branch and run the full gate, including resolving/triaging the baseline native-module test setup. Card #326 remains assigned to Codex OG; Codex New documented the explicit owner handoff but did not impersonate or finish another seat's card. Release/deployment and production CPU measurement require the owner's normal approval workflow.
