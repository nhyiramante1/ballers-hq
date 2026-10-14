# Notification settings — design checkpoint

Branch: `codex-third/notification-settings` from cached `origin/feature/matchday@47c7d154`

Status: Implemented on this branch. The generated migration is intentionally not applied; the owner applies it.

## Recommendation

Replace the single Account switch with one **Notifications** row. Its trailing summary is **All on**
when the master and all five optional categories are enabled, **Off** when the master is disabled,
or **N off** when individual categories are disabled. Tapping the row opens one screen with:

1. the existing master preference first, named **Notifications**;
2. five owner-readable category switches;
3. a short **Always on** section for rare notices that cannot be disabled.

Keep every optional preference on by default. Existing accounts therefore behave exactly as they do
today until somebody makes a choice. The master switch remains the one-step quiet control: off means
no optional match or squad notification even if category switches remain on underneath it. Required
cancellation, handover, account, and safety notices are exempt and are named on the screen rather than
silently overriding the control.

This is deliberately category-level, not one switch per copy variant. The code has more than twenty
lock-screen messages, including state-dependent titles for the same reminder. A literal switch for
every title would expose implementation vocabulary (`reconfirm_2h`, result-dispute withdrawal) and
make the settings brittle whenever copy changes. Five stable reasons for interruption are understandable
and still let an owner silence the thing they dislike.

## Rendered phone mockups

The Account summary and Notifications detail states were also re-rendered and visually checked in
the real Expo demo build after implementation. Executable screen-composition tests cover both final
routes and their copy; the deterministic 390x844 design references remain linked below.

The entry-state mockup shows the replacement Account row. The detail-state mockup shows the default
configuration and the required-notice disclosure. Captures are 390×844 and use the app's checked-in
Floodlit color tokens.

| Screen | Light | Dark |
| --- | --- | --- |
| Account entry | [view](notification-settings-mockups/account-light.png) | [view](notification-settings-mockups/account-dark.png) |
| Notification choices | [view](notification-settings-mockups/notifications-light.png) | [view](notification-settings-mockups/notifications-dark.png) |

The inspectable layout reference is
[`notification-settings-mockups/mockups.html`](notification-settings-mockups/mockups.html). Run the
deterministic Windows renderer
[`notification-settings-mockups/render-mockups.ps1`](notification-settings-mockups/render-mockups.ps1)
to regenerate all four PNGs without external assets.

## Inventory of push behavior today

This inventory follows production callers, not test copy. `attendance_close` is also recorded because
it is a scheduled notification-shaped event but intentionally sends no push today.

| What reaches the lock screen | Source | Proposed setting | Policy |
| --- | --- | --- | --- |
| New ball called | `push/match-events.ts: notifyMatchCreated` | Match calls & reminders | Switchable |
| Match is on / place confirmed | `push/match-events.ts: notifyMatchLocked` | Match calls & reminders | Switchable |
| No answer at 5h; locked or still filling copy | `push/notify.ts: no_answer_5h` | Match calls & reminders | Switchable |
| No answer at 2h for a short-notice ball | `push/notify.ts: no_answer_short_2h` | Match calls & reminders | Switchable |
| Reconfirm at 2h; on, at risk, or still filling copy | `push/notify.ts: reconfirm_2h` | Match calls & reminders | Switchable |
| Final 20-minute status | `push/notify.ts: final_20m` | Match calls & reminders | Switchable |
| Final lineup, revised final lineup, or in-play lineup change | `push/match-events.ts: notifyLineupReleased`, `notifyLineupChangedInPlay` | Match calls & reminders | Switchable |
| Check in at the pitch | `push/notify.ts: checkin_nudge` | Check-in | Switchable |
| Two-to-go / one-to-go progress | `match/reach.ts: notifyNearTargetProgress` | Squad asks & pings | Switchable |
| Organiser reminds the unanswered squad | `match/reach.ts: remindSquad` | Squad asks & pings | Switchable |
| Organiser directly pings one player | `match/reach.ts: pingSquadMember` | Squad asks & pings | Switchable |
| Personal ratings ready | `push/rating-events.ts: notifyRatingsRevealed` | Results & ratings | Switchable |
| MVP ready, or combined ratings and MVP ready | `push/rating-events.ts: notifyRatingsRevealed` | Results & ratings | Switchable |
| Score / results out to squadmates, optionally naming MVP | `push/rating-events.ts: notifySquadsResultsOut` | Results & ratings | Switchable |
| Match result reported or corrected | `push/match-events.ts: notifyMatchResultReported` | Results & ratings | Switchable |
| Result disputed or dispute withdrawn | `push/match-events.ts: notifyMatchResultDisputeChanged` | Results & ratings | Switchable |
| Squad match invitation | `push/match-events.ts: notifySquadMatchInvited` | Squad admin | Switchable |
| Squad match declined | `push/match-events.ts: notifySquadMatchDeclined` | Squad admin | Switchable |
| Guest waiting for approval | `push/match-events.ts: notifyGuestRequest` | Squad admin | Switchable |
| Member joined the squad | `push/squad-events.ts: notifySquadMemberJoined` | Squad admin | Switchable |
| Squad became public or private | `push/squad-events.ts: notifySquadVisibilityChanged` | Squad admin | Switchable |
| Ball called off, including deletion/leave/scheduled cancellation paths | `push/match-events.ts: notifyMatchCancelled`; `account/notify.ts` | Always on | Required logistics/safety |
| You are now host, including deletion/leave/attendance transfer paths | `push/match-events.ts: notifyHostTransferred`; `account/notify.ts` | Always on | Required responsibility handover |
| Attendance close | `push/notify.ts: attendance_close` | None | No push exists today |

Two current inconsistencies matter for Step 2:

- squad visibility changes explicitly bypass the current match opt-in, while every other listed push
  is gated by it;
- QStash reminders send directly to device tokens, so they bypass `transactional.ts`, the nearest
  thing to a shared delivery path.

The implementation should remove both exceptions rather than layering category checks into each
sender.

## Exact category contract

| Key | UI label | Includes | Default |
| --- | --- | --- | --- |
| `match_calls` | Match calls & reminders | creation, lock, no-answer, reconfirm, final-20m, final/in-play lineups | On |
| `check_in` | Check-in | arrival/check-in nudges | On |
| `squad_reach` | Squad asks & pings | near-target progress, remind-the-squad, direct organiser ping | On |
| `results` | Results & ratings | reports, corrections, disputes, ratings, MVP and results-out | On |
| `squad_admin` | Squad admin | fixture invitations/declines, guest approval, joins and visibility changes | On |

`required_service` is an internal delivery classification, not a stored preference. It contains
cancellations, host handovers, and future account/security/safety notices. It bypasses the optional
master and category switches. The UI says this plainly under **Always on**.

## Storage and delivery proposal

Keep `profiles.match_notifications_enabled` as the optional master. In the one owner-applied migration,
add five `NOT NULL DEFAULT true` columns to `profiles`, one for each category above. Columns are a
better fit than a row-per-category table here: the category vocabulary is intentionally small and
versioned with the app contract, reads happen on every fan-out, and one profile row gives native and
web the same answer without joins or missing-row semantics.

Add the five booleans to the shared profile/update schemas so iOS and the web Account surface read and
write the same server state. The Account summary is derived, never stored:

- master off → `Off`;
- master on and zero categories off → `All on`;
- master on and one or more categories off → `N off`.

Give every outgoing message one required internal `category`. Then put preference filtering at a new
user-level delivery boundary before transport fan-out:

```text
event sender → user ids + category + copy → shared preference gate → iOS APNs / browser push
```

`required_service` skips preference filtering; optional categories require both the master and their
category flag. QStash reminder recipient queries should return user ids rather than final APNs tokens,
then use this same boundary. That is also the seam where web push work #197/#198 attaches: neither
event senders nor preference semantics should know which registered transport delivered the message.

Pending mode notifications must retain the category alongside their copy. Rechecking preferences when
they flush prevents a queued alert from appearing after the user turned that category off.

## Approved implementation choices

The owner approved these four decisions, plus moving browser-alert enrollment from Account to the
Notifications screen below the master control, behind its rollout flag and absent on iOS:

1. Five optional categories: **Match calls & reminders**, **Check-in**, **Squad asks & pings**,
   **Results & ratings**, and **Squad admin**.
2. Only cancellations, host handovers, and future account/security/safety notices are always on.
3. The Account row summary is `All on`, `Off`, or `N off`; the existing master moves to the top of
   the detail screen.
4. Store five default-on booleans beside the existing master on `profiles`, and require every sender
   to pass a category through one shared, transport-neutral delivery gate.

## Handoff

Next owner: Codex OG. Required reasoning: medium. Immediate action: review the implementation and
generated `0037_notification_settings` migration. Following-stage blocker: the owner must apply the
migration; this branch does not apply it.
