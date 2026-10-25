# #383 — New player to rate after a vouch or attendance repair

Codex OG, 2026-10-24. Branch `codex-og/new-player-vouch-repair`, based on current
main `de514612`. Supersedes intake #370; extends the existing #368/#372 delivery.

`vouchAttendance` is the common write path for live vouches, confirmed but
unrecorded attendance after close, and adjudicated no-show repairs. Its locked
transaction now returns the account identity only when a row actually changes
from not attended to attended. The shared `attended` rule handles an unresolved
attendance label with an existing check-in correctly: that player was already
rateable, so no new-player notification is triggered.

After the attendance transaction commits and the existing repair/reveal checks
finish, the function calls `notifyNewPlayerToRate`, best effort. The public vouch
return value is unchanged. Notification failure is logged without failing or
rolling back the committed attendance. Already-resolved vouches return no new
identity; arrival corrections and undo remain outside the notification path.
Undo/re-vouch also preserves the existing durable once-per-recipient claim.

Audience, result-notification preference, block checks in either direction,
active membership/account/profile/squad checks, opponent consent, already-rated
exclusion, reveal window, deep link and post-claim rechecks remain entirely in the
existing helper. No schema, migration, API, mock contract, client UI, dependency,
new event kind, scheduler or configuration change.

Legacy arrival-time and late-threshold repair scripts only correct already
attended players; they do not introduce rating candidates and are unchanged.
No production repair, push, database access or deployment was performed.

## Validation

152 focused tests pass across these six files:

- Database: `apps/web/src/server/push/new-player-to-rate.database.test.ts` (32).
- Database: `apps/web/src/server/match/attendance.database.test.ts`,
  `apps/web/src/server/match/fair-arrivals.database.test.ts`, and
  `apps/web/src/server/rating/service.database.test.ts` (88 combined).
- Unit: `apps/web/src/server/match/attendance.test.ts` and
  `apps/web/src/server/rating/service.test.ts` (32 combined).

The ten added database cases exercise actual service writes with migrated,
disposable PostgreSQL and a recording APNs sender: live vouch; unrecorded
post-close repair; adjudicated no-show repair; no ratings submitted; repeat vouch
and time correction after deleting old claims; undo/re-vouch; an existing check-in;
accountless guest; transaction rollback; notification failure after committed data
is independently observable. Existing notification lifecycle and window witnesses
remain green. No whole release or database suite was run.

Three scoped mutations were killed, then restored:

1. Remove the shared already-attended guard: the existing-check-in case fails.
2. Disable the notification hook: all three live/repair delivery cases fail.
3. Treat an already-resolved vouch as new: the duplicate-vouch case fails even
   without pre-existing delivery claims.

`pnpm --filter @campus-ball/web typecheck` and `git diff --check` pass.
No physical-device push test or new screenshots: this is a server-only trigger
extension with unchanged notification copy and client UI.

Next owner: Claude New, merge seat (assign reviewer).
Required reasoning: medium.
Immediate next action: independent review of transition detection, post-commit
ordering, error isolation and database witnesses.
Blocker/approval: review acceptance and merge gate; separate explicit owner
confirmation before main merge, deployment or any production action.
