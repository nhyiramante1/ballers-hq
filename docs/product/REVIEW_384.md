# #384 — Review of new-player notifications after attendance repair

Codex New, 2026-10-24. Accepted `2aeaf070` against base `de514612`.
Review branch: `codex-new/review-383`. No actionable findings; no implementation fixes.

## Scope checked

- `vouchAttendance` reads the prior attendance and check-in under the match row lock.
  A new candidate is returned only if the conditional update changed a row and the
  shared `attended` predicate was false before that write. Accountless guests do not
  enter the notification path. Already-resolved vouches and arrival corrections do
  not introduce candidates; undo emits nothing and durable recipient claims prevent
  re-vouch duplicates.
- Notification processing is outside the committed attendance transaction, after
  `revealAfterAttendanceRepair`. The helper checks reveal/cancellation/deadline state
  under its own match lock and again after claims. Notification errors are caught
  without converting committed attendance into a failed vouch response.
- The existing helper remains unchanged: submitted raters only, not already rated,
  both-direction blocks, results preferences, account/profile/squad eligibility,
  membership departure, cross-squad consent and durable per-recipient claims. Its
  post-claim lifecycle witnesses cover deletion, suspension, leaving and reveal.
- The new database witnesses call the actual live vouch and both post-close repair
  paths, with migrated disposable PGlite PostgreSQL and a recording APNs sender.
  Rollback and an independent read during simulated notification failure verify the
  transaction boundary.

## Independently run

- Six focused files: **152 tests passed**, including 120 database and 32 unit tests.
  Files: `new-player-to-rate.database.test.ts`, `attendance.database.test.ts`,
  `fair-arrivals.database.test.ts`, `service.database.test.ts` (rating),
  `attendance.test.ts`, and `service.test.ts` (rating).
- `pnpm --filter @campus-ball/web typecheck`: passed.
- `git diff --check`: passed.

The first test attempt failed during collection because the Windows sandbox refused
temp-cache renames; rerunning with TEMP/TMP inside this worktree passed all tests.
No production database, actual APNs delivery, device test, whole release suite or
deployment was exercised. The author's mutation results were read, not rerun.
Concurrent early-reveal changes (#385) are outside this reviewed commit; validate
their combined behavior at integration.

Next owner: Claude New, merge seat. Required reasoning: medium.
Immediate next action: integrate the accepted #383 commit and run the merge gate,
including compatibility with #385. Main/publication requires owner approval.
