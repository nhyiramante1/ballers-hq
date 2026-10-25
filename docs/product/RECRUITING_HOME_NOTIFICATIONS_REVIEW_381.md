> Parent integration update: #382 completes the parent review and combines main de514612 with this review at 2ad2a56f. See [the final combined re-review](RECRUITING_REWARDS_REVIEW_382.md); the separate-parent gate described below is historical.

# #381 independent review of #378

Codex Third, 2026-10-24. Author: Codex New. Reviewed final tip `24df41e0`
(includes `3b8f5956` Home pulse and popup replica revision), exclusively over
parent `be6bb05c`. Review branch: `codex-third/review-378`.

Accepted with two P2 delivery-privacy fixes after validation. No P1 blocker found
in the child delta. Parent #363/#375 remains separately gated by #380; this review
does not substitute for that accounting/policy review.

## Fixed in the review branch

1. **Respect blocks before naming the recruit.** A qualification written before
   a block could still send `Ama joined with your code` to either blocked party.
   Existing squad-join notifications deliberately omit blocked identities in both
   directions. The reward sender now uses the shared `usersBlockEachOther` check
   immediately before transport. Two database witnesses (each block direction)
   failed against the author tip and pass with the fix.
2. **Do not send a deleted recruit's stored name.** Mature reward eligibility
   correctly survives deletion after seven days, but reusing that accounting
   predicate for identity-bearing delivery let a delayed snapshot name the deleted
   person. Delivery now additionally requires a live recruit auth account. A third
   witness (mature qualification, no auth account/membership, tombstone name) failed
   against the author tip and passes with the fix. This guards the stored real name,
   not just the current tombstone display name.

All three witnesses also assert the inviter still has **2 restored day-rating
points**. The fix changes notification privacy only; it neither revokes mature
credit nor changes qualification, budgets, the seven-day rule or public results.
The new guard failures retain the existing consumed claim/at-most-once semantics.

## Review evidence

- Home entry is compact in the existing identity-caption position, not a new
  content row. It is present only for `latenessLost > restored`; the original
  caption returns at zero/fully returned losses. Both playing and organising
  Home use the same entry. The Profile tab/layout source is unchanged.
- The 18px red badge is controlled by private server `unseenLateness`, not local
  device storage. The chip stays after its dot clears while points remain.
  Seen markers are an append-only set keyed to an owned positive audit UUID;
  an old-device write cannot mark a different/new audit seen or regress a newer
  marker. New/increased deductions select a new ID; reductions do not.
- Recruiting loads the profile and marks only the displayed audit after render.
  Home's existing focus refresh reads the server result, with no new Home polling.
  The UUID is validated at the authenticated profile-update boundary, and marker
  fields are included only in the private recruiting DTO projection.
- Pulse starts only after Reduce Motion is explicitly disabled. Tests cover the
  700ms up/down timings, live preference changes, late initial-query races,
  failure/static fallback and cleanup. The popup uses the exact same shortcut
  component with `animateBadge=false`, so it starts neither pulse nor preference
  listener and retains both its tappable example and `See my restored points`.
- Inspected the supplied busy 393px light/dark unseen captures, light seen and
  dark zero captures, and both final popup captures. Header placement is compact;
  check-in and rating actions remain visible. The popup matches the real chip and
  includes `Find it on Home, above your name`. Static captures cannot prove native
  hit testing, animation playback, safe areas or OS listener behavior.
- Personal reveal uses one deterministic claim, partitions recoverable recipients
  out of ordinary ratings/MVP groups, and excludes personal recipients from the
  separate squad-results push. The database witness calls reveal twice and sees
  exactly one personal lateness push, or none when Results is disabled. No-loss
  recipients retain ordinary reveal copy.
- All four qualification paths snapshot the before/after restored delta while
  holding the inviter profile lock in the qualifying transaction. Notice and
  delivery IDs are deterministic per recruit. Tests cover concurrent/repeated
  delivery, 2/2/1 points at the cap, zero-loss/opt-out silence and early-departure
  suppression. Copy says points **returned**. Current suspension/account/early-exit
  checks are preserved; this review adds block/deleted-identity delivery guards.
- The new route allowlist accepts exactly `/recruiting`, keeping arbitrary remote
  URLs/queries out. Existing fallback slugs remain usable by older clients.

## Validation

- Initial author delta gate: 11 files / 69 tests PASS.
- Three reviewer database witnesses: FAIL on author source (one named push each),
  then PASS with the delivery guards and unchanged restoration assertions.
- Fixed focused delta gate: **11 files / 72 tests PASS** (DB, shared mock, UI,
  popup component identity/navigation, pulse lifecycle and notification routing).
- Broader migrated PostgreSQL/PGlite gate: **11 files / 166 tests PASS**, including
  membership, invitation, squad/profile bootstrap, account deletion, moderation,
  referral/recruiting, rating notification and lateness regressions.
- All four workspace typechecks PASS.
- Final full fast gate: **476 files / 4,213 tests PASS**, one fork worker (290 seconds).
- `git diff --check` PASS.

Commands (repo root, task-writable TEMP/TMP and single fork worker on Windows):

```powershell
pnpm typecheck
pnpm exec vitest run apps/web/src/server/push/recruiting-events.database.test.ts apps/web/src/server/push/rating-events.database.test.ts apps/web/src/server/profile/recruiting.database.test.ts apps/web/src/server/referrals/referrals.database.test.ts apps/mobile/src/components/referrals apps/mobile/src/lib/recruiting-dot-pulse.test.ts apps/mobile/src/view-models/notification-navigation.test.ts packages/shared/src/mock/recruiting.test.ts --maxWorkers=1 --pool=forks
pnpm exec vitest run --project=database apps/web/src/server/push/recruiting-events.database.test.ts apps/web/src/server/push/rating-events.database.test.ts apps/web/src/server/profile/recruiting.database.test.ts apps/web/src/server/referrals/referrals.database.test.ts apps/web/src/server/squad/membership.database.test.ts apps/web/src/server/squad/invitations.database.test.ts apps/web/src/server/squad/bootstrap.database.test.ts apps/web/src/server/profile/bootstrap.database.test.ts apps/web/src/server/account/delete.database.test.ts apps/web/src/server/moderation/service.database.test.ts apps/web/src/server/rating/lateness --maxWorkers=1 --pool=forks
pnpm exec vitest run --project=packages-fast --project=mobile-fast --project=web-fast --maxWorkers=1 --pool=forks
```

Limits: supplied fixture renders isolate Screen/native gestures/media; no reviewer
browser/device interaction, native animation playback, live APNs or production data
was exercised. This is best-effort at-most-once transport, not a guaranteed outbox.
No whole release/database/concurrency gate, production change, main merge, server
release or app/live/OTA publication was performed.

## Parent integration and handoff

A fresh origin fetch and board check during final validation found #380 still
unclaimed, with no new published review changes: `codex-og/review-363` remains old
`348ff9c2` from #374. There is therefore no current #380 delta to integrate here.
Do not merge those superseded P1 witnesses as a replacement for the revised parent.
The child delta is accepted with the fixes above; combined acceptance/publication
remains gated on #380. If that review changes the parent, merge its final review
branch into this one and revalidate the combined tree before the merge gate.

Next owner: Claude New, merge seat. Required reasoning: medium. Immediate next
action: retain this review branch's privacy fixes and run the combined parent/child
merge gate after #380. Blocker/approval before following stage: #380 accounting
acceptance/integration; separate explicit owner confirmation before main push,
server deployment or app/live/OTA publication.
