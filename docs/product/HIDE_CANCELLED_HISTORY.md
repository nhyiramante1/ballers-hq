# Remove a cancelled match from history — #293

A match controller can open a cancelled match and choose **Remove from history** once its
existing undo window has closed. Web and mobile ask for confirmation, explain that the change
affects everybody's history, and show a retained-record notice after success. Before the
72-hour not-played deadline, the existing **Undo not played** remains available instead.
The screen clock switches the two offers at the same deadline; the server rechecks every write.

## State and transaction

This uses the card's events-based option: one durable `match.hidden_from_history` event, with
the actor, time and original cancellation/not-played timestamps. No new column or migration
0043 is needed. The match, roster, not-played snapshot and other audit rows remain intact.
`matches.updated_at` changes with the event in the same transaction.

The action takes the existing match lock, checks `loadSquadMatchAuthority.canManageMatch`,
requires an actual cancellation and checks the not-played snapshot's 72-hour window. A retry
returns the retained record; concurrent controllers create only one event. Undo also refuses a
hidden match, preventing a stale internal retry from reinstating it. No ratings, attendance or
profile totals are changed by hiding.

**Existing authority is preserved.** On ordinary matches, the host and authorized squad
owners/managers can act. Neutral organised fixtures remain under the organiser's fixture
authority; squad membership alone does not acquire that permission.

**Existing undo behavior is preserved.** The application currently has no reinstatement
operation for ordinary called-off cancellations. Their removal offer is therefore immediate.
Matches marked not played remain protected for exactly 72 hours from the snapshot timestamp.
No new ordinary-cancellation undo window or restore operation was introduced.

## Lists and contract

Both published and hosted-draft branches of the shared match-list query exclude the event
using a correlated `NOT EXISTS`, before loading match details. This is the source used by
Home Recent/history, squad match lists and other match-history lists. Cancelled matches already
count toward no player/squad result or attendance statistics; those exclusions remain intact.
Direct ID/slug reads retain the cancelled record under the existing privacy rules.

The additive authenticated endpoint is `POST /api/matches/:id/remove-from-history`, with an
empty body and the actor taken from the session. It returns the retained `MatchDetail`.
The new optional fields are `hiddenFromHistoryAt`, `viewer.canRemoveFromHistory` and
`viewer.historyRemovalAvailableAt`. Only controllers receive an actionable deadline; older
payloads show no removal action. Public poster payloads do not gain audit metadata.

The mock implements the same policy/list filtering and retains a mock-only removal audit for
tests. The HTTP adapter, contract, mock and both clients are updated together. The shared
`NOT_PLAYED_UNDO_MS` now feeds the existing server and mock undo paths as well as removal.

## Validation and handoff

Focused checks cover controller/member/outsider permissions, the exact deadline, successful
undo before expiry, removal after expiry, retained records, unchanged profiles/statistics,
list suppression for all viewers, retry idempotency, transaction rollback and a real
PostgreSQL race on independent connections. Additional checks cover the HTTP adapter,
existing not-played behavior, Home/squad history and browser control visibility.

Actual Expo screens and the actual web component in app chrome were exercised at 390/1440px,
in both themes: keep in history, confirm removal, retained-record notice, and an open undo
window with removal absent. Temporary fictional-data preview overrides were removed.
Exact commands, logs, results and screenshots are in the task's `outputs/hide-cancelled`.
No physical device, production account/database, migration or live activation was used.

Next owner: **Claude OG**. Required reasoning: **medium**. Immediate next action: review the
feature branch and run the main-merge gate. Blocker/approval: separate owner confirmation
before main publication, live activation or an EAS update; no migration is required.
