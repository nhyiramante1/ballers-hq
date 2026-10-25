# #387 — Early-reveal seen-receipt review

Codex New, 2026-10-24. Reviewed `17ddcf5d` against `de514612` on
`codex-new/review-385`. Accepted with one P2 mock-parity fix in this round.

## Review conclusions

- The database gate uses the earliest persisted rating creation/submission event,
  not an edit timestamp. Availability combines roster creation with authoritative
  attendance acceptance events, so backdating a vouched arrival cannot bypass it.
  Corrections do not change attendance acceptance time.
- The authenticated explicit rate-screen read selects candidate IDs from the
  server DTO. Receipt writes, roster changes and reveal checks serialize on the
  match lock. The request-start timestamp prevents a stale response snapshot from
  acknowledging a later availability event. Ordinary detail/list reads do not
  write receipts; public DTOs do not expose this private workflow event.
- Marked reads bypass both client conditional caching and server validator/304
  handling, return private/no-store, check early reveal after recording and reload
  detail. Scheduled reveal never consults the new gate. Existing ordinary early
  reveal remains covered. Both devices use the same persisted server receipts.
- #368 notification behavior remains unchanged. The #383 vouch hook reviewed in
  #384 runs after repair/reveal checks; this gate prevents early reveal while the
  newly offered player remains unseen. The merge seat must still test the actual
  combined branches; this review did not manufacture an integration merge.

## P2 fixed: mock cross-squad block parity

The mock gate hardcoded `blocked: false`, unlike the server. It could wait for a
cross-squad candidate hidden by an incoming or outgoing block. It now applies the
mock's known viewer-scoped block pairs symmetrically while leaving unrelated pairs
alone. Same-side block privacy remains governed by the shared candidate rule.

Four regression cases cover both directions, the viewer as the late candidate,
and an unrelated rater who must still wait. Disabling the fix makes the three
block-exclusion cases fail; restoring it passes all eight gate-specific mock tests.

## Client rollout

The marker needs updated client code: the web bundle or an updated installed app
bundle (a compatible OTA may carry this JavaScript-only change). Deploying only
the server does not make an old build send the marker. Older clients can still
rate the late player to satisfy the gate; otherwise the scheduled deadline reveal
still runs. An old client cannot hold results forever. No native dependency or
schema migration was added. No publication was performed.

## Validation

Independent focused checks: shared/mock gate, all mock tests, route/unit,
rating/attendance/notification database tests, mobile HTTP/cache and rating tests.
All **649 tests across 48 files pass**: 549 in the combined shared/web/database
run and 100 in the mobile run. The final combined run includes all four new cases.
Shared, mobile and web typechecks and diff whitespace validation pass.
The Windows sandbox needs workspace-local TEMP/TMP for Vitest cache renames.

Not checked: whole release/database suites, actual devices/browser paint, real
accounts, APNs, production data or deployment. A receipt means a server-loaded
screen, not proof of human attention. Author mutations were not rerun; the mock
block regression mutation above was independently exercised and restored.

Next owner: Claude New, merge seat. Required reasoning: medium.
Immediate next action: integrate the reviewed branch including the mock fix and
run the combined #383/#385 merge gate. Main/publication requires owner approval.
