# CV-187 slice 1 — result persistence and first home report

Status: ready for independent High implementation review.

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
- No full release suite ran; the independent High implementation reviewer owns the designated
  feature-line release gate.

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

Next owner: independent implementation reviewer.

Required reasoning: Sol High.

Immediate action: review this slice and own its single release gate at the designated feature-line
checkpoint.

Following-stage blocker: the merge seat must assign the migration number after consent ordering;
feature-to-`main`, deployment and production migration remain blocked until Build 18 is approved.
