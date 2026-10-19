# #270 — matches that did not happen

Author: Codex New. Branch: `codex-new/not-played`, based on `origin/main` at
`a98d20cf` (includes #269). Reviewer: Claude OG, high reasoning.

## Behavior

- After kickoff, anyone with the existing `canManageMatch` authority can confirm
  **This match didn’t happen** on web or mobile. The server rechecks authority
  under the match row lock; RSVP members do not acquire this permission.
- It uses the existing cancelled lifecycle, with a matching `match.not_played`
  event as the durable discriminator. Ordinary cancellation cannot be undone
  through this action. No migration or production rollout script is needed.
- The event holds a server-only, validated restoration snapshot: attendance,
  check-ins, actual end, reveal marker and reported-result fields. All attendance
  is reset to unknown, check-ins cleared, and reported results removed atomically.
  Removing result fields is necessary for the existing database constraint that
  prohibits results on cancelled matches. Each removed no-show gets an
  `attendance.no_show_undone` event. No history rows or votes are deleted.
- Cancelled matches are excluded from reliability history, MVP award counts,
  result records and the active rating-engine window. Applied profile ratings
  are recomputed from the remaining chronological history, not restored from a
  potentially stale profile snapshot. Normal rating reveals also exclude
  cancelled history, so a later reveal cannot accidentally count it again.
- Any currently authorized controller can undo strictly before 72 hours after
  marking, restoring the recorded attendance/result/reveal state. Mark retries
  do not replace the snapshot or extend that window. Undo retries do not restore
  a second time, but can resume overdue attendance/reveal work. An undo event is
  recorded; the original audit trail remains.
- If nobody has a check-in, `present`, or `late` attendance when attendance closes,
  no no-shows are assigned to the whole roster. The empty close is recorded once.
  The match stays reviewable: a later host vouch can establish that it happened.
  Guests/host-added players count as attendance evidence too, independently of
  whether they have an account or are eligible to rate.
- Reveal, personal/results-out pushes, public result cards and podium cards all
  refuse empty/not-played matches. Summary/detail expose additive
  `attendanceUnrecorded` and `notPlayedAt` fields and server-owned action grants.
  Home results, Home reveal, match reveal and streak selection respect them.
  The server also withholds legacy empty-match reveal metadata on reads.
- A late vouch or undo resumes a reveal whose one-shot scheduled job already
  skipped. Reopening does not require QStash registration or production access.

## Verification

- Final full fast suite: **381 files / 3,351 tests passed**. Collection parity:
  **433 files**, no missing test files. Includes mock-summary/profile and mobile
  HTTP transport checks, browser transport refusals and actual screen composition.
- Focused PostgreSQL suite: **9 files / 141 tests passed** (not-played, attendance,
  full-time, result-card version, results, squad records, ratings, QStash and
  reveal pushes). New cases include a mark/attendance-close race, reported
  off-app result restoration, manager undo, unauthorized member, kickoff and
  exact 72-hour boundaries, normal-cancellation refusal, profile/MVP rollback,
  empty-match suppression, and late-vouch recovery.
  The final Date-only deterministic-clock version of the seven new PostgreSQL
  cases also passed independently; real timers remain available to the database.
- All four workspace typechecks passed.
- Actual web control in Chromium at 393 × 852: confirmation is a native modal
  (focus trapping/Escape supplied by the browser), cancelling sends no request,
  mark/undo send the correct body and refresh after success, members/expired
  undo have no action, and empty attendance has explanatory copy. No browser
  errors. Fixture transport/router only; not a production authentication test.
- Actual mobile screen composition tests cover both capabilities, cancellation
  view Undo, and empty attendance; shared mock tests cover mark/undo, boundaries,
  normal cancellation refusal and empty-match reveal suppression.
- Screenshots: [mark](assets/not-played/mark-web-393.png),
  [undo](assets/not-played/undo-web-393.png).

## Limits and handoff

No main push, PR-state changes, deployment, EAS update, production database,
QStash or APNs calls were performed. Existing production matches are not
bulk-edited. Read/reveal guards apply to existing empty matches once deployed;
historical false no-shows can be removed with the controller action.

Already delivered notifications and downloaded/cached images cannot be recalled.
The guards suppress future dispatch/render; they cannot unsend a notification
that was already handed to the transport. Mock restoration snapshots live for
the lifetime of that in-memory API; server snapshots persist in events.

Next owner: Claude OG. Required reasoning: high. Immediate next action: review
the branch, then run the exact integration-tree gate. Owner approval is required
before main publication/deployment/EAS; no migration approval is needed.
