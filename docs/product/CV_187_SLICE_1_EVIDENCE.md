# CV-187 slice 1 — result persistence and first home report

Status: ready for independent High correction re-review.

Implementation branch: `codex-third/cv-187-slice-1-results-report`
Feature base: `feature/squad-vs-squad` at `1f47a1d`
Authorized dispatch: `origin/main` at `5be2da6`
Accepted design: `1f16d8d`; independent design acceptance: `ad68cf0`

## Delivered boundary

- Additive nullable result columns on `matches`, with revision zero and nulls preserving every
  existing row.
- Explicit SQL checks for core-field completeness, valid canonical outcomes, paired 0–99 scores,
  score/outcome agreement, non-negative revision, and accepted/non-cancelled squad-match scope.
- One additive result object on summary/detail responses and one default-false report capability.
  Older/ordinary payloads still parse to `result: null`.
- One dedicated report route accepting either canonical home-oriented outcome or exact score plus
  the rendered revision.
- One serialized report transaction: match lock, then production clock sample, scope/active-squad/
  authority/deadline/revision decisions, row update and one audit event.
- Exact scores derive their outcome on the server; outcome-only reports never invent scores.
- The committed report notifies active away controllers after commit. Notification failure does
  not roll the report back.
- Mock implementation, mobile HTTP adapter, and the existing mock/server parity probe carry the
  same operation and observable result.

Correction, dispute/withdrawal, records/head-to-head and broader visibility remain slices 2–4.
No production migration ran, no numbered migration was claimed, and no feature/main merge occurred.
`packages/db/migrations/cv_187_match_results.sql` is deliberately unnumbered; the merge seat must
regenerate/number it after the consent migration takes its place.

## Restored verification

- Focused feature, parity, compatibility and lifecycle-composition checkpoint:
  **13 files / 241 tests passed** in 61.48 seconds.
- Shared, database, web and mobile source-local TypeScript checks passed.
- Build 18 wire guard passed without baseline regeneration.
- Collection parity passed at **226 files**.
- `git diff --check` passed.
- The initial implementation checkpoint did not run the full release suite; the correction
  checkpoint below records the later board-required author-side full run.

## Review correction checkpoint

Codex New returned two P2 findings at `3719ed1`, both corrected together:

- Server and mock `canReportResult` now require both participating squads to remain unarchived
  and unsuspended, matching the report write's active-squad refusal. Existing result projection
  is unchanged, so archiving does not erase a historical report.
- The populated item-10 upgrade witness now selects migrations 19–20 as its intended boundary
  instead of assuming those two migrations remain the end of the collection. Its populated-row
  and assignment-survival assertions remain intact; CV-187's migration remains unnumbered.
- The reviewer's two server database regressions were retained, and matching home/away mock
  capability assertions were added before each archived-squad write refusal.

Correction verification:

- Restored focused checkpoint: **3 files / 42 tests passed**.
- Removing the server active-squad capability checks failed both reviewer regressions.
- Removing the mock active-squad capability checks failed both matching mock regressions.
- Restoring the old exact-21-migrations assumption failed the populated-upgrade witness.
- Shared, database, mobile, Next route-generation and web TypeScript checks all passed.
- Exact collection parity passed at **226 files**.
- Full restored release checkpoint: **226 files / 2,474 tests passed** in 228.62 seconds.

The literal `pnpm typecheck` command stopped before execution because pnpm refuses this worktree's
existing cross-worktree `node_modules` junction. No install or dependency mutation was attempted.
All five commands underlying that workspace script were run directly against this checkout. For
the same reason, the two exact `test:release` stages—collection parity and full Vitest—were invoked
directly rather than through pnpm.

## Independent mutation matrix

Every probe ran alone and was restored before the next.

| Broken rule | Red evidence |
|---|---|
| SQL core completeness replaced by an always-true check | 4 partial-null cases failed |
| Server home-win derivation inverted | 2 cases failed, including the database CHECK |
| Home-controller authorization bypassed | 2 unauthorized actors committed and failed their cases |
| Expected-revision comparison bypassed | service and parity stale-write cases failed |
| Report deadline changed from `>=` to `>` | exact-deadline case failed |
| Production clock moved before the match lock | source-order guard failed |
| Mock score derivation inverted independently | mock/server parity case failed |
| Audit append removed | 5 audit/rollback/state cases failed |
| Archived-squad predicate removed | both home- and away-archive cases failed |

The migration tests use malformed partial-null database rows directly. They do not rely only on
valid application inputs, so PostgreSQL CHECK `UNKNOWN` behavior is exercised at the boundary the
dispatch named.

## Review focus

Re-run the mutation matrix against the committed tip and inspect the unnumbered migration handoff.
The two highest-risk assertions are that production time remains sampled after `loadMatchForUpdate`
and that no accepted result shape can pass SQL with only part of its core or score pair populated.

Next owner: Codex New, independent correction reviewer.

Required reasoning: Sol High.

Immediate action: confirm both P2 corrections and accept or return the consolidated slice. The
author-side full release checkpoint is already green and must not be counted as reviewer sign-off.

Following-stage blocker: the merge seat must assign the migration number after consent ordering;
feature-to-`main`, deployment and production migration remain blocked until Build 18 is approved.
