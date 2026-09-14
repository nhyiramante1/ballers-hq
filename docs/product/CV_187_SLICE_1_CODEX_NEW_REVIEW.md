# CV-187 slice 1 — independent Codex New implementation review

Status: **corrections accepted for feature integration** at `47bd079`. Both original P2
findings are closed. This remains one consolidated review of the first-report slice;
the original failed gate and findings are retained below as history, not current blockers.

## Correction acceptance — 2026-09-14, Sol Medium

Codex New independently re-reviewed `47bd0793c7882309b1eca6ef327007b51cd205b3`,
following the narrow Medium dispatch read directly from `origin/main` at
`3ea28a1b0c5b20d1e9e9e2a5df1bcbb1c6f2d8c6`. The owner confirmed Medium before execution.
Fresh fetch and durable-baseline comparison found no newer source or duplicate acceptance.
The correction was merged without conflicts into this existing review branch.

Relative to reviewer checkpoint `3719ed1`, exactly five files changed: two server capability
lines, two equivalent mock capability lines, archive capability assertions in the existing
two mock partitions, the populated-upgrade boundary selection, and author evidence.
No SQL, schema, migration ordering, route, public contract, runner setting, test deletion,
write semantics or historical result projection changed.

The server now requires both squads to exist and remain unarchived/unsuspended before
advertising reporting. The mock uses the same boundary, accepting its optional suspension
field's absent value as active, consistent with its existing write guard. Both home and away
archive witnesses retain the refusal and no-write assertions; the mock also checks the
read capability. The existing valid reporting controls remain green.

The upgrade survivor applies the intended item-10 migration pair without requiring that
pair to end the entire collection. Its populated ordinary/pending/accepted match partitions,
assignment-preservation assertions and default checks remain intact. At integration retain
the feature line `419b639`'s stronger content-based `0019`/`0020` selection when resolving
the overlap; no source rebase or new positional-selection finding is required by dispatch.
Offline CV-187 regeneration as `0022` belongs to the merge seat, not this reviewer.

Independent correction probes were applied individually and restored:

| Probe | Observed failure |
|---|---|
| Remove only the server's new active-squad capability lines | Both archived-side capability witnesses red, 2 failures; 4.45 s |
| Remove only the mock's new active-squad capability lines | Both archived-side capability witnesses red, 2 failures; 0.805 s |
| Reintroduce the total-21 guard alongside the intended-pair guard | Populated-upgrade witness red before upgrade, 1 failure; 6.62 s |

The name filters in these probes deliberately select their respective witnesses; skipped
unselected cases are not a complete-suite result. `git diff --exit-code` confirmed all probes
restored. No runtime correction was authored by the reviewer.

Source-local tooling and temporary overlays used the environment documented below, with
Node 24.16.0 / Vitest 4.1.10 / TypeScript 7.0.2 and no new install. Final commands:

```powershell
node node_modules/vitest/vitest.mjs run --config vitest.review-local.config.ts apps/web/src/server/match/result.database.test.ts packages/db/src/squad-match-settings.database.test.ts packages/shared/src/mock/match-results.test.ts
node node_modules/typescript/bin/tsc -p tsconfig.review-db.json --noEmit
node node_modules/typescript/bin/tsc -p tsconfig.review-shared.json --noEmit
node node_modules/typescript/bin/tsc -p tsconfig.review-web.json --noEmit
node scripts/test-collection-parity.mjs
git diff --exit-code
```

Initial restored correction run: **3 files / 42 tests passed, 11.87 s**. Final restored run:
**3 files / 42 tests passed, 18.16 s**, without a name filter or skipped cases; all three
scoped source-local typechecks and **226-file collection parity** passed. These are correctness
checks, not a performance comparison. Temporary overlays were removed before publication.

No full release execution was repeated for this narrow correction. The author's corrected
full result is **226 files / 2474 tests passed, 228.62 s**, recorded as author evidence, not
an independently rerun gate. The original reviewer full result below remains failed history.
Neither validates the later assembled feature line.

Current handoff: **Claude OG merge seat — Medium**, integrate the accepted slice, preserve
the feature upgrade witness and regenerate CV-187 offline as `0022`, then run the designated
assembled-feature gate. A conflict requiring a new semantic decision needs risk-boundary
review before proceeding. Owner policy already keeps real PostgreSQL concurrency inside
`test:release`. Build 18 approval and owner release clearance still block production,
deployment and `main` publication. No such action was performed here. CV-187 slice 2 is
the owner's next-assignment decision, not an automatic task for this review seat.

## Original review — changes required (historical)

Reviewer: Codex New, Sol High, 2026-09-14. Submitted source:
`codex-third/cv-187-slice-1-results-report` at
`ae9fcfef99f8d91a7676b0b9a1295c157963aa07`, on settled item-10 feature base
`1f47a1db127ff3d64767731f5b2b54dea5b70ade`. Dispatch read directly from
`origin/main` at `666624ec18bda6678474497283838ab09e84d8ca`.
The reviewer accepted the design but did not author this implementation.

## Consolidated findings

1. **P2 — report capability advertises a write that archived squads cannot perform.**
   `apps/web/src/server/match/service.ts:659` checks home authority, accepted invitation,
   revision and time, but not either squad's archive state. The host's implicit home
   authority survives archiving. Within the report window, detail still returns
   `viewer.canReportResult: true` with either home or away archived, whereas the same
   actor/input receives `not_found` from `reportMatchResult` without an audit write.
   The mock's capability predicate has the same missing availability boundary; its
   report write already rejects archived squads. Narrow the capability to the existing
   write's active-squad boundary on both implementations, without changing historical
   result visibility. The two reviewer database regressions are retained, intentionally
   red, and should be accompanied by equivalent mock capability controls.

2. **P2 — the additive migration breaks the existing populated-upgrade witness.**
   `packages/db/src/squad-match-settings.database.test.ts:51` rejects any migration
   collection whose length is not exactly 21. The submitted tree has 22, so the full
   gate fails with `Review this upgrade witness when migration order changes` before
   testing the populated ordinary/pending/accepted rows or retained assignments.
   Keep this survivor's partitions and assertions; validate/select its intended migration
   boundary rather than assuming that boundary is the end of the entire collection.
   Do not delete or skip the witness and do not renumber migrations to satisfy it.
   This is a test-composition regression, not a migration-number/journal/snapshot finding.

## Scope and reachability

Reviewed all 21 implementation files together: written SQL and schema constraints,
contract/defaults, HTTP adapter, route composition, locked service, result projection,
mock, post-commit notification, tests and evidence. The accepted design was read directly
from its remote branch. Correction, dispute/withdrawal, records, outsider visibility and UI
remain later slices, not findings here. Current screens feature tip `f488ac3` has its own
independent acceptance and gate; it is not represented as part of this exact-source review.

Slice 1 is reachable through the new authenticated
`POST /api/matches/:id/result`, with the mobile HTTP adapter and mock exposing
`reportMatchResult`. The later UI action is not claimed implemented. Build 18 neither calls
this route nor understands the additive result parent; its compatibility guard is not
regenerated. No production connection, migration, build, deploy, feature integration or
`main` publication was performed.

The SQL's explicit non-null guards are correct in the restored source. Three retained
input partitions now remove exactly one required core field while keeping the other two
and revision 1 populated. A reviewer mutation replacing outcome's `IS NOT NULL` by nullable
enum membership causes CHECK `UNKNOWN` to admit the missing-outcome row; this is stronger
evidence than removing the entire check. Valid controls remain in the existing suite.

The retained clock witness advances Date from one millisecond before report close to exact
close after the real `loadMatchForUpdate` completes. It refuses without revision/event
changes, and moving the clock before that await admits the report. This deterministically
tests clock placement, **not a real competing-session interleaving**. The first-report
transaction uses the existing real row lock, increments the revision and appends its audit
in the same transaction; effects run after commit. The separate consent lane is not imported
into this branch to manufacture concurrency evidence.

## Execution and environment

Node 24.16.0; Vitest 4.1.10; Windows local disposable PGlite instances. Dependencies were
reused through a worktree-local root junction to the previously owner-approved clean
concurrency-review install. No install was needed or completed in this worktree.
`pnpm exec` attempted automatic reconciliation, which pnpm refused because the junction's
resolved target lies outside this worktree; it did not run a test. Subsequent commands
executed the already installed Node tools directly, without dependency reconciliation.

A temporary `vitest.review-local.config.ts` extended the submitted config with exact
`@campus-ball/shared` and `@campus-ball/db` export-to-source aliases for this checkout.
Every project, include/exclude, order and worker setting was inherited unchanged, including
the database lane's one worker. This prevents workspace links from executing the dependency
donor checkout's older source. Temporary TypeScript overlays supplied the same source paths.
None of those environment overlays is part of the published review.

Commands:

```powershell
node node_modules/typescript/bin/tsc -p tsconfig.review-db.json --noEmit
node node_modules/typescript/bin/tsc -p tsconfig.review-shared.json --noEmit
node node_modules/typescript/bin/tsc -p tsconfig.review-web.json --noEmit
node scripts/test-collection-parity.mjs
node node_modules/vitest/vitest.mjs run --config vitest.review-local.config.ts
```

Database, shared and scoped web server/API source-local typechecks passed. Collection parity
passed at **226 files**, with no new database file/startup introduced by the six retained
reviewer scenarios. The last two commands are the submitted `test:release` steps, executed
directly with the resolution overlay rather than claiming a literal successful pnpm script.
Exactly one full release execution was started; its final result is recorded below.

That single execution completed in **315.15 s: 224 files passed / 2 failed; 2471 tests
passed / 3 failed (226 files, 2474 tests total)**. All three failures are the two archive
capability regressions and the inherited populated-upgrade guard described above. No
unhandled-error section was reported. The Build-18 guard remained green without baseline
regeneration. This is a failed gate, not integration acceptance or a performance benchmark.

## Independent mutation replay

Each production probe was applied alone and restored before the next. The submitted SQL
and runtime source were verified unchanged before the full gate.

| Mutation | Independent observed failure |
|---|---|
| Core outcome non-null guard replaced by nullable enum membership | Missing-outcome row's UPDATE resolves instead of throwing 23514: 1 red; 3.82 s |
| Clock sampled before match-lock await | Deterministic exact-close witness receives revision 1 instead of refusal: 1 red; 5.51 s |
| Expected-revision comparison bypassed | Stale write receives validation_failed instead of lineup_conflict: 1 red; 5.65 s |
| Per-transition revision increment changed from +1 to +2 | All three score-ordering witnesses receive revision 2: 3 red; 5.67 s |
| Home-controller check bypassed | Away owner and ordinary member both commit revision 1: 2 red; 8.57 s |
| Report-close comparison widened from >= to > | Exact-close refusal receives revision 1: 1 red; 8.42 s |
| Server home-win derivation changed to away_win | SQL rejects contradictory 3-2 row and helper control fails: 2 red; 8.90 s |
| Write's archived-squad predicate removed | Home and away archive refusal witnesses both admit revision 1: 2 red; 8.90 s |
| Audit append deleted | Three score/audit, audit-failure rollback and retained stale-state witnesses fail: 5 red; 9.12 s |
| Only mock home-win derivation changed to away_win | Real database/server versus mock result parity differs in canonical outcome: 1 red; 9.10 s |

All nine boundaries from the author's matrix were replayed independently, with an additional
per-transition revision-increment probe. Source restoration was verified with `git diff
--exit-code` for the SQL, report runtime and mock implementation. A final focused restored
database/parity run is recorded below; the failed full release gate is not repeated.

Final restored focused command selected the persistence, report and existing parity files
without a name filter: **102 tests passed / 2 failed, 3 files, 43.53 s**. Only the two
retained archive capability regressions failed; no scenario was skipped to manufacture a
green checkpoint. Production source remained exactly the submitted implementation.

## Handoff

Next owner: Codex Third — Sol High, correct both findings together and retain the reviewer
witnesses, running targeted tests and scoped typechecks. Codex New — High, independently
recheck the consolidated correction. No repeated full run is claimed in this review.

Following-stage gate: independent correction acceptance; merge-seat offline regeneration
of consent as 0021 and CV-187 as 0022; designated assembled-feature release gate. Build 18
approval and owner release clearance still block `main`, deployment and production work.
Codex New's next queued review is OG's corrected consent lane at `7c095c1`.
