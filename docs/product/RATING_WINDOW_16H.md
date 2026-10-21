# Sixteen-hour rating window (#324)

`RATING_WINDOW_MS` in `packages/shared/src/types.ts` is the single policy constant.
New matches, recorded full time, full-time undo, controller edits, additions,
mobile timeline/countdown fallback, and the demo use it. Everyone-rated early
reveal is unchanged. The separate result-dispute window remains 24 hours.

## Existing countdowns and matches live during deployment

Existing stored `ratingsRevealAt` values remain authoritative until the owner runs
the backfill. Both signed-in summaries and details now carry that value, so Home
does not advertise a new deadline before the server accepts it. Older API payloads
without the field use the shared constant as a fallback.

The backfill includes every unrevealed match with a stored deadline except
cancelled/not-played matches. Its target is recorded `endedAt` plus sixteen hours,
or scheduled end plus sixteen hours if no whistle has been recorded yet. This
includes matches already live when the server deployment happens. A later whistle
or undo recalculates the same policy and reconciles its jobs as usual. Already
revealed history and legacy rows with no stored deadline are untouched.

## Owner-run production step

Only run after the reviewed branch is merged/pushed to main and that server
version is deployed. Use the main/publishing worktree with the intended production
environment loaded: `DATABASE_URL`, QStash configuration and `BETTER_AUTH_URL`
must identify the same production app. This script does not load `.env` files or
switch environments for you. Do not print credentials.

From the repository root, preview (the default; no writes or QStash calls):

```powershell
pnpm exec tsx --tsconfig apps/web/tsconfig.json apps/web/scripts/backfill-rating-window.ts
```

Inspect each match's ID, squad, effective end, old/new deadlines and proposed
`reveal now`/`reschedule` action. With explicit owner approval, apply:

```powershell
pnpm exec tsx --tsconfig apps/web/tsconfig.json apps/web/scripts/backfill-rating-window.ts --apply
```

Run one instance at a time. The apply command prints a fresh dry-run plan first.
Future deadlines require QStash configuration before any writes begin. Overdue
matches use the exact same `runRatingRevealJob` as the QStash webhook: normal
ratings settlement, lateness audit, MVP/podium, card invalidation/warming and
notifications. A match without recorded attendance still follows the normal
reveal guard and is reported `skipped`; it is not fabricated into played history.

Future deadlines use the full-time scheduler's replacement/deduplication mechanism,
with only rating jobs selected. A reminder is scheduled only if still in the
future. Old 24-hour jobs are deliberately left alive; once revealed they return
`already_revealed` without another rating, MVP, card warm or notification.

If a run fails or is interrupted, rerun the dry-run command, inspect, then apply
again. Deadline changes persist an attempt before external scheduling; an unfinished
attempt is selected again using the same QStash deduplication key. Completion is
recorded only after settlement/scheduling. A completed second run has no actions.
Concurrent whistle/undo/cancellation changes are rechecked under the match lock;
a stale plan does not overwrite a newer end. A `changed concurrently` outcome
requires another dry run. Scheduling/provider errors are not swallowed: stop and
resolve the reported error, then rerun. No schema migration is required.

## Validation and handoff

The database suite `window-backfill.database.test.ts` exercises read-only dry run,
overdue normal settlement (including lateness, MVP, notifications and card version),
future replacement, live scheduled-end fallback, excluded history, interrupted-run
recovery, missing-QStash preflight, repeat-run idempotence and old-job no-op behavior.
Full-time/undo, lineup windows, timeline labels/poll boundaries and the demo rating
card have coverage at sixteen hours. Source guards pin the shared imports and the
unchanged 24-hour result-dispute policy.

No production backfill, server deployment or mobile publish is performed by the
build seat. Reviewer owns the full release gate and main integration; the owner
owns the production apply and publish.
