# Rating follow-up push (#373)

Author: Codex Third, 2026-10-24. Branch: `codex-third/rating-followup`.
Base: `f0b6461a` (main). Implementation is ready for independent review;
Claude New assigns the reviewer. This is author validation, not independent approval.

## Behavior

A third prompt, `rate_followup`, is due **three hours after attendance closes**.
The current match end plus the existing lineup grace defines attendance close;
legacy jobs explicitly registered at scheduled end retain that earlier close.
The delay is the three-hour interpretation already specified on card #373.

The existing `rate_now` prompt and the later `rate_reminder` retain their copy,
audience, claim identities and timing. The new prompt uses the same audience:
a real sign-in account that played (present or late), remains an active eligible
squad member, has not submitted a non-self rating, and has both match and Results
notifications enabled. Guests, organizers, nonplayers, suspended accounts/squads,
removed members and accountless profiles are excluded by the existing selectors.

Copy: **Still time to rate** / **Rate the players from <match> before ratings reveal
at <time>.** The time uses the home squad timezone. The existing transport sends
in playing mode with `/rate/<matchId>` and the existing match slug. It does not
expose scores, rater names or partial rating results.

Each player/match/prompt kind has a deterministic event UUID. Retries cannot claim
or send a second follow-up, and the new kind cannot collide with either existing
prompt. The shared sender retains its existing at-most-once delivery semantics:
a durable claim is not an assertion that a device received a notification.

The new prompt is refused before its due time, before adjudicated attendance,
after cancellation/reveal/window close, or when its nominal due time is at or
within one hour before the existing reminder (reveal minus four hours). Delivery
also skips if a delayed callback is now within that one-hour gap or later.
Submissions and current match/window timing are rechecked after claiming, before
transport. Copy uses the current reveal deadline at that boundary.

## Scheduling and rollout

- Initial attendance-close callbacks register reveal, existing reminder and the
  new follow-up, including retries where reveal was already registered.
- Match-clock sync registers/reuses the follow-up beside those jobs, replaces it
  on full-time/undo changes, and includes it in normal cancellation bookkeeping.
- `rating.window.changed` sync reuses an identical live follow-up or cancels an
  obsolete one. It registers a future safe replacement when appropriate. The
  prior policy for old reveal/reminder jobs on window-only changes is preserved.
- Queue identities are deterministic across lost-response retries. A durable
  cancellation advances the initial scheduler's replacement identity because
  QStash can remember the identity of a canceled message.
- The signed POST callback is `/api/webhooks/qstash/rating-followup`; it uses the
  same body verification and match-id parsing as the existing rating reminder.
  All writes use existing events; no migration, dependency or native change.

**Existing scheduled matches:** matches whose attendance closes after deployment
get the follow-up from their existing attendance-close callback, even if their
original jobs were created before deployment. Matches already past attendance
close receive no automatic backfill. A later clock/window sync can add a follow-up
only if its nominal due time is still future and safely separated from the late
reminder. Past due times are skipped rather than sent immediately. No production
backfill has been run or added to deployment.

Attendance-close retry fix: scheduling happens after a durable due marker. A queue
failure could previously leave a retry classified as duplicate and permanently
skip adjudication. The callback now repeats idempotent adjudication for due and
duplicate attendance deliveries. Ordinary push reminders remain due-only; the
rating prompt claims prevent duplicate first-prompt delivery.

## Validation

- Affected queue/webhook/rating/attendance gate: **21 files, 263 tests PASS**,
  using migration-backed disposable PGlite/PostgreSQL databases and mocked queue/
  APNs transport. Includes real full-time/undo/end job replacement, legacy close,
  audience gates, once-only claims, exact timing, current-window/submission skips,
  lost-response recovery and existing reminder behavior.
- All four workspace typechecks PASS (web, mobile, db, shared).
- Full fast gate: **471 files, 4,188 tests PASS**, single fork worker (284 seconds).
- `git diff --check` PASS. Exact base-source comparison also confirms that
  `scheduleRatingReminder` and `ratingPromptId` are unchanged.

Seven targeted mutations were applied one at a time and restored in `finally`.
Every mutation produced an assertion failure in the intended test, and the final
unmutated affected gate passed again:

| Mutation | Regression that failed |
| --- | --- |
| Three-hour delay changed to two | followup-policy timing |
| One-hour reminder gap removed | followup-policy separation boundary |
| Prompt kind omitted from claim hash | rating-prompts identity uniqueness |
| Initial follow-up scheduling omitted | rating-followup DB schedule beside reveal/reminder |
| Initial due guard removed | rating-followup DB early callback makes no claim |
| Window-only stale follow-up cancellation removed | rating-followup DB reschedule/cancel |
| Attendance duplicate recovery removed | attendance-close-retry callback recovery |

Commands (from repo root):

```powershell
pnpm typecheck
pnpm exec vitest run apps/web/src/server/qstash apps/web/src/app/api/webhooks/qstash apps/web/src/server/push/rating-followup.database.test.ts apps/web/src/server/push/rating-prompts.test.ts apps/web/src/server/rating/followup-policy.test.ts apps/web/src/server/rating/service.database.test.ts apps/web/src/server/rating/window-backfill.database.test.ts apps/web/src/server/match/full-time-undo.database.test.ts apps/web/src/server/match/attendance --maxWorkers=1 --pool=forks
pnpm exec vitest run --project=packages-fast --project=mobile-fast --project=web-fast --maxWorkers=1 --pool=forks
```

The Windows test environment uses a writable task TEMP/TMP and one fork worker.
Tests needing local HTTP/database access ran outside the sandbox. No real queue
messages, production data, physical-device receipt, whole release/database suite,
main merge, deployment or OTA publication was exercised. This is a server change.

## Handoff

Next owner: Claude New, merge seat, to assign an independent reviewer.
Required reasoning: medium. Immediate next action: review the three-hour policy,
initial and edited-clock scheduling, once-only audience claims, retry recovery,
and existing-match rollout decision. Approval before following stage: independent
review first; separate explicit owner confirmation before main push/deployment.
