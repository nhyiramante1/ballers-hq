# #276 — undo Full time and show who ended the match

Author: Codex New. Branch: `codex-new/full-time-undo`, from `origin/main`
`d8703cd6`. Reviewer: Claude OG, high reasoning.

## Product behavior

- A controller who has the same underlying `canManageMatch` authority used by
  `canEndMatch` may undo a manual final whistle. It is not restricted to the
  original caller. Active squad-owner/manager and organiser authority is checked
  again under the match row lock.
- The window is strictly before five minutes from the actual whistle, and never
  extends beyond the original safety end. A 2h59 whistle can therefore be undone
  for one minute, not beyond the three-hour cap. Automatic closes, cancelled or
  already revealed matches, unknown legacy ends, and unauthorized users cannot
  be reopened through this action.
- Undo clears `endedAt`, restores the scheduled-end-plus-16h reveal deadline and
  live status, and records `match.full_time_undone`. Mark/undo attribution stays
  in the audit trail. Retries do not duplicate a whistle or undo.
- Web and mobile show **Ended by {name} at {time}**, formatted in the match's
  timezone. Automatic close says **Automatically ended at {time}**. Legacy
  records without attribution say **Full time at {time}** rather than inventing
  an actor. Suspended actors receive the existing unavailable-player label.
- Additive summary/detail fields: `endedBy`, `fullTimeUndoUntil`, and
  `viewer.canUndoFullTime`. Old servers omit them and new clients hide Undo.
  Mobile uses the normal mutation/refetch path and a confirmation dialog; the
  browser posts to the authenticated endpoint and refreshes. Expired actions
  disappear locally, with the server enforcing the precise cutoff.

## Scheduling and recovery

The same synchronizer now follows both manual/automatic Full time and Undo:

- attendance close = current end + 20 minutes;
- reveal = current end + the shared rating window (16 hours since #324);
- rating reminder = reveal minus four hours;
- the original three-hour cap and 15-minute warning are retained while still
  future; Undo also restores a future kickoff+10-minute check-in nudge.

Clock writes and scheduling share the match row lock. A delayed scheduler for
an older whistle cannot overwrite a newer undo/end. Replacements publish before
superseded jobs are cancelled. Clock-event-specific QStash deduplication IDs
avoid reusing a cancelled message's cached identity on end → undo → end. A retry
can recover a publication accepted remotely but not committed locally; already
published replacements stay live instead of being cancelled into the dedup cache.
The original safety job remains available through partial scheduling failure.
Old attendance jobs fail the existing schedule check; old rating jobs still
respect the current persisted reveal/reminder deadline.

Clock events have strictly increasing audit timestamps even when calls occur
in one millisecond; the actual `endedAt` remains the real whistle time. This
prevents ordering clock actions by random UUID on a timestamp tie.

No migration is required. Previously entered ratings/votes are retained but are
not revealed by reopening; their normal eligibility/window guards still apply.

## Verification

- Final full fast suite: **385 files / 3,364 tests passed**.
- Focused client/API: 19 files / 126 tests passed.
- Focused PostgreSQL: six files / 93 tests passed; after adding same-millisecond
  clock ordering, the two clock files passed 16 tests. Includes exact expiry,
  cross-controller undo, unauthorized users, automatic/cancelled/revealed refusal,
  all restored job times, check-in nudge, stale callbacks/schedulers, repeated
  end/undo/end with a cancellation-aware dedup cache, and partial-publish recovery.
- Workspace typechecks passed for all four packages/apps.
- Collection parity passed: 437 files, no missing test files.
- Actual web Undo control in Chromium at 393 × 852: actor/time text, POST,
  successful refresh, server refusal, member/expired suppression and local
  deadline expiry all passed, with no browser errors. Only fixture transport and
  router adapters were used; this was not a production authentication test.
- Actual mobile match-screen composition and HTTP-adapter tests cover the
  capability, actor label, expiry hiding and endpoint. Shared mock covers undo,
  retries, ending again and the automatic-close distinction.
- [Browser screenshot](assets/full-time-undo/undo-web-393.png).

## Integration and limits

#270 was author-complete at `23a1b64b` but was not in `origin/main` when this
branch was created or last fetched. No other feature branch was cherry-picked.
Review/integrate #270 first as requested by this card, then resolve the additive
contract, match-loader and match-screen changes and run the exact-tree gate.
This branch also includes the already merged #271/#268 main baseline.

No main push, deployment, EAS update, production database, QStash, APNs or
pull-request-state changes were performed. No native-device rendering or
production job-delivery test was performed. Queue calls in tests used the fake
transport against a real PostgreSQL-compatible test database.

Next owner: Claude OG. Required reasoning: high. Immediate next action: review
after #270 integration and run the combined-tree gate. Owner approval is required
before main publication/deployment/EAS; no schema approval is needed.
