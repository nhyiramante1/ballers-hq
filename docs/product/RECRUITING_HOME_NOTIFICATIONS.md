# Home recovery shortcut, seen state and pushes - board #378

Branch `codex-new/recruiting-home-notifications`, based on #375 `be6bb05c`.
The #363/#375 review branch is unchanged by this follow-up.

## Home and the owner's busy-screen correction

The first full-width recovery row was rejected: vertical space is expensive. The final
shortcut replaces the existing small brand-caption slot above the player's name with
`↺ Win back lateness`, plus an 8px red dot for an unseen deduction. It does not add a
content row or header height, and does not move check-in, rating or match content down.
Following the owner's 22:12 revision, it is now a small filled/outlined chip with a
chevron rather than bare link text. Its 21px visual surface paints into the existing
header whitespace without changing layout height or reducing caption type size.
When no day points remain to recover, the ordinary brand caption returns instead.
The control has a button role, descriptive accessibility label/hint, keyboard support,
and 14px touch expansion around its small visible label. The unseen badge is 18px
including its 2px edge (14px red centre), enlarged from the original 8px speck.

While Home is focused and the deduction is unseen, the badge gently breathes over
1.4 seconds: opacity 1 to 0.6 and scale 1 to 1.12, then back. It never flashes off.
Only opacity/transform animate, so layout does not shift. Motion starts only after the
OS explicitly reports Reduce Motion disabled; enabled, unknown or failed preference
reads keep a fully visible static dot. Live preference changes stop/restart it, and a
late initial query cannot override a newer OS event. Seen state unmounts the badge;
blur/unmount stops the animation and removes the listener. No new dependency or polling.

The owner's additional popup request is also implemented: the one-time announcement
renders `RecruitingHomeHint`, which uses the **same `RecruitingHomeShortcut` component**
as Home, with its red badge and `Find it on Home, above your name`. The example sets
`animateBadge={false}`: it starts no pulse or OS-motion listener, even when focused.
The chip itself opens recovery, as does the unchanged `See my restored points` action.
No fake profile or duplicated chip styling is used. Light/dark popup previews are in
`review/recruiting/popup-*-393.png`.
The final popup-focused gate passes five files / sixteen tests, including explicit
shared-component identity, static-on-focus and navigation tests. These include three
additional tests added after the broad fast gate began. All four typechecks pass;
the two popup previews pass the 393px render check.

Playing Home and Organising Home both expose it. **The Profile tab does not get a dot**:
the owner asked for an easy Home route, not a second navigation badge. Existing Profile,
personal reveal and announcement links remain available. Home uses its existing `/api/me`
profile, with no extra fetch or polling. Returning from recovery refreshes via the existing
Home focus lifecycle. The shared React Native Web app at `/app` uses the same control.

## Seen state

The batched recruiting projection finds the latest positive lateness deduction in the
current ten-game qualifying window, identified by its audit event UUID. A correction
that increases the penalty counts; a decrease alone does not. Ties use audit revision
and event UUID. Only private `/api/me.recruiting` exposes `latestDeductionId` and
`unseenLateness`; public profile/match DTOs do not expose them.

After the recovery screen has rendered its loaded profile, it submits the displayed
audit UUID through optional `updateProfile({ recruitingSeen })`. The server verifies
that it is a positive lateness audit belonging to the authenticated user, then records
an idempotent `profile.recruiting.seen` event. This is not a device flag: other devices
observe the same state. An old screen response can mark only its old UUID; it cannot
clear a new deduction or regress a newer seen marker. Failure is visible with a retry
instruction rather than silently pretending the server marker was saved.

The entry remains while losses exceed returned day points, even after its dot clears.
Zero losses or fully returned losses hide it regardless of seen state. Mock profiles
and updates mirror the seen lifecycle and immutable deduction IDs.

## Notifications and transaction boundaries

**Lateness at reveal is folded into the existing personal reveal notification**, not a
second push. A recoverable new deduction gets `Lateness took X day-rating points`, with
the ratings/MVP-ready message and invitation recovery action in its body. It opens
`/recruiting` (the match slug remains for older installed clients). Other personal reveal
audiences retain their existing copy. A deterministic event claim makes the personal
reveal delivery at-most-once across duplicate workers; squad-results delivery retains
its existing independent claim and excludes personal recipients.

**Qualification** uses an immutable `referral.reward.qualified` event, written in the
same transaction as qualification. The inviter profile is locked while the before/after
returned-day-point difference is computed. Joining a squad, accepting an invitation,
creating a squad, and applying a code after already joining all use this seam. SQL's
existing sticky qualification remains authoritative. Normal operations retry only
PostgreSQL's transaction-aborted deadlock signal (up to three attempts), not business
errors; referral rate-limit refusals still commit their counters before mapping to
API errors.

After commit, the route sends `Ama joined with your code` / `2 day-rating points returned.`
through the existing APNs transport. At the cap it announces only the actual remaining
amount; a qualification returning nothing creates no push. A deterministic delivery
claim prevents concurrent/retried routes from sending twice. The results category and
global match-notification opt-out are respected. Both inviter and recruit eligibility
are checked before delivery; a delayed qualification notice does not send after an
early departure. Leave, deletion and moderation produce no new reward push themselves.
The final seven-day policy from #375 is unchanged.

Delivery is **best effort, at-most-once**, not guaranteed exactly-once: a process failure,
unconfigured transport or rejected send after claiming does not create repeated alerts.
Delivery results are recorded when the send completes. No queue worker, recurring scan,
new dependency, native setting or migration was added. This reuses the existing iOS
APNs transport; it does not introduce Android or browser push delivery.

The mobile push route allowlist now accepts exactly `/recruiting`, with no arbitrary
URLs/query redirects. A correction can restore the Home dot; this card adds no separate
correction push beyond the specified reveal notification.

## Previews and verification

`review/recruiting-home/home-busy-*-393-top.png` shows the first screen with live check-in,
rating prompt and live match content. `*-393.png` retains the full page. Both light and
dark themes cover busy/empty Home with dot, without dot and with no remaining recovery.
The older rejected full-width entry previews are preserved in `before/`.

These render actual Home/match/rating components with fixture data. The Screen shell,
native gesture integration, image assets and glyph transport are isolated for server
rendering; native login, focus, touch hit-testing, device APNs delivery and production
deployment are not claimed. Edge checks 393px overflow and equal header height across
all three recovery states. Regenerate:

```powershell
$env:RECRUITING_HOME_REVIEW_DIR = 'review/recruiting-home'
pnpm exec vitest run --project=mobile-fast apps/mobile/src/components/referrals/recruiting-home-ui.test.tsx --maxWorkers=1
$env:PLAYWRIGHT_LIBRARY = 'C:\Users\nhyir\Experiments\codex-portable-workaround\app\resources\cua_node\bin\node_modules\playwright'
node scripts/recruiting-home-render.cjs
```

Final visual revision: **475 fast files / 4,210 tests PASS**, including the new motion
lifecycle file; all four workspace typechecks and diff check PASS. Unchanged backend
baseline: **12 database files / 193 tests PASS** (not repeated for the visual-only revision).
The final compact-header preview
rerun (one file / two tests) passes all twelve 393px scene/theme/state captures and
equal-header-height checks. The focused
database cases cover seen/clear/new-correction, stale device writes, ownership validation,
all four qualification paths, capped partial returns, concurrent delivery claims,
opt-outs, zero-loss suppression and early-departure suppression. Existing referral,
membership, invitation, bootstrap, profile, lateness and account-delete regressions
are included in the broader database gate. The visual-only revision additionally tests
the 1.4-second pulse, Reduce Motion, live preference changes, failed/stale preference
queries and cleanup, with updated busy-Home previews in both themes. Static PNGs show
badge size/placement, not native animation playback. Backend behavior is unchanged.

Next owner: Claude New, to assign independent review. Reasoning: medium. Review the
header placement, audit seen marker, qualification snapshot locks and delivery claims.
Main push and publication remain separate owner-approved stages.
