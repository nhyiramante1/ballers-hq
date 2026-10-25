# Recruiting rewards and one displayed achievement - boards #363 / #375

Branch: `codex-new/recruit-restore-badges`, based on main `296a20ea` with #362.
The owner's 10/24 amendment sets Recruiter at **2 qualified recruits**, superseding
the original card's 3. #375 supersedes the original overall-credit behaviour: the fixed
reward is **2 day-rating points returned**, not 2 overall. Both are shared constants.

## Rating and accounting

`profiles.rating` stays the authoritative base rating. A read adds a separate credit:

1. Select the latest ten qualifying rating-history rows, ordered by match end and match ID.
   Cancelled and below-quorum games do not occupy a window slot.
2. For those same rows, recover each player's original engine score from the latest
   reveal/correction audit that actually contains that player. A later correction for
   another player cannot mask their earlier audit. Legacy reveals infer no deduction.
3. Convert each raw-minus-adjusted engine loss back to day points with `80 / 49`, the
   inverse of the settlement conversion. Sum those day losses for the cap.
4. Allocate `min(current eligible recruits * 2, day points lost)` to the newest late
   game first, spilling into older late games only after its loss is fully returned.
5. Convert returned day points to engine points with `49 / 80`, then run the normal
   formula on those restored scores, including each game's `n / (n + 2)` rater weight
   and the prior. Apply only the resulting overall delta to the authoritative stored
   base (preserving imported legacy bases); cap at 99 and floor only at display.
   One recruit never means +2 overall. With one three-rater game, 2 returned day points
   produce 0.459375 overall, rather than 2 overall.

The private own-score adjustment includes optional `latenessRestored`, so the player's
day score and deduction details show what was returned for that game. Other players'
day rankings, podium day scores, result-card day scores and recap keep the revealed
numbers. The original audit, penalty and history remain unchanged. Games outside the
current window receive no current restoration.

The countdown finds the first additional recruit count whose real projected overall
reaches `floor(current overall) + 1`, with a monotone binary search. If full recovery
cannot cross that threshold, it instead counts invites to recover all remaining day
points. Zero-loss and fully-returned screens make no reward pitch. All allocations
are recomputed with the same newest-first policy, including future invite projections.

Unused credit is **banked** as a reusable budget derived from the current eligible
recruit count. It is not a permanent consumption ledger: every read recalculates the
credit against the current window. A loss rolling out or a recruit becoming ineligible
reduces the applied credit immediately. The owner's 21:35 amendment sets a shared
`RECRUIT_CLAWBACK_DAYS = 7`: a recruit counts immediately on qualification. During the
first seven days they need an account and membership in any squad. Leaving the last
squad or deleting their account then forfeits that recruit's reward; after seven days
later departure/deletion does not revoke it. Suspension excludes a recruit at any age.
Lifetime referral attribution remains sticky. No credit is written into a day score,
rating-history row, stored base rating, attendance, show rate or punctuality.

This projection is used for private/public player reads, roster summaries, lineup
generation/refresh and podium cards' current overall number. Podium content hashes
therefore reflect that number. Historical day rankings and their before/after evidence
retain their existing meaning.

## Queries and compatibility

The loader takes all player IDs for the current read and uses two SQL statements:
a pre-0044 readiness check, then one batched projection. It uses existing profile,
referrer, rating-history user, and event user/match indexes. Each player's score input
is bounded to ten history rows; count/earned-time output is bounded. There are no
per-player HTTP requests, polling loops, dependencies or native-config changes.
`/api/me` reuses its loaded projection and allocates an invite code only if one is missing.

New `displayedBadge` fields on player/match-player DTOs and private `/api/me.recruiting`
are optional. Old clients strip unknown keys; new clients retain OG rendering with an
old server and suppress the new optional flow until it is supported. Before 0044,
the loader returns no reward projection without referencing its missing table.

**No new migration is required.** Existing migration 0044 remains the prerequisite.
Leave, manager-removal and account-deletion transactions record an idempotent
`referral.reward.early_exit` event when an early recruit loses their last membership
or account. This durable forfeit prevents an early exit silently becoming permanent
credit as time passes; rejoining does not reset a forfeited referral. The helper locks
the recruit profile before a fresh eligibility check, serializing concurrent exits from
different squads. The exit event rolls back with the removal. It is pre-0044 safe.
Normal app account deletion anonymizes rather than hard-deleting the user/profile,
so mature referrals and moderation state remain available. Direct out-of-band SQL
membership/account deletion must call the same helper in its transaction if inside
the early window; raw SQL bypassing app hooks is not a supported reward maintenance path.
Badge choices are persisted as `profile.badge.selected` events, with identity from the
authenticated profile update, an earned-badge check and a profile-row lock. Timestamping
uses the database clock after locking. Invalid/mixed badge writes are refused. The
existing database-generation ETag invalidates after these events or referral/account
changes; successful 304s still bypass all payload/reward building.

## Achievements and UI

OG requires the existing server eligibility and revealed timestamp. Recruiter requires
two currently eligible qualified recruits, with the threshold qualification time as
its earned timestamp. The first earned achievement is the default; existing OG holders
retain OG. A saved choice wins only while still earned, then safely falls back.
The manager/owner marks are role indicators, and the reliability mark is a separate
attendance indicator; they are not included in achievement selection.

One selected achievement is projected onto the player card, squad/match roster and
lineup shirt. The settings live at `/recruiting`, reached from Profile/Account's invite
section and the personal lateness-deduction action.

The first transparency layout was rejected by the owner as too much text. Its replacement
leads with points taken for lateness, the returned number, a capped loss/recovery meter,
a formula-based invite countdown, a shareable invite ticket, a
two-recruit path to the badge, and compact badge radio choices. Exact accounting and
eligibility explanations are available under the expandable **How this works**.
The owner subsequently removed the unnecessary "not a bonus" wording; both screen
and popup retain the returned-lateness-points framing without that disclaimer.

Home/Fixtures displays one device/account-scoped announcement using the existing
storage adapters and an isolated feature key. It uses the profile already fetched by
Home, makes no request, excludes the guest demo, and defers to an unseen OG reveal.
It opens the transparency screen or shares the current code. Share failures expose
a selectable link. The announcement marker is consumed only when it is presented,
not when a cancelled Home render starts checking storage.

## Verification and screenshots

- #375 final seven-day policy: 473 fast files / 4,200 tests, eleven database files /
  133 tests and all four typechecks pass. Final six-file / 41-test focused rerun also
  verifies saved badge-choice cloning and the owner's last popup copy correction.
- Shared tests cover day-point capping, newest-first allocation, formula-based overall
  and countdown, exact window rollover, quorum, legacy reveals,
  unchanged source/reliability evidence, banked budget and first-earned/explicit badges.
- Disposable migrated PostgreSQL covers latest per-player corrections, count exclusions,
  private/public projection, badge persistence/refusal and pre-0044 fallback.
- Mock, old-wire, selected-badge/lineup and announcement tests cover the corresponding
  client boundaries, including concurrent presentation and guest exclusion.
- 393px light/dark component previews: `review/recruiting/*-393.png`, including partial,
  cap-reached and no-loss states. `review/recruiting/before/` captures the old component
  from 2ea45ca9 with the same display values for direct copy/layout comparison (not a
  simulation of its obsolete overall-credit calculation). These use the real
  React Native Web transparency and dialog surface. Only Modal's portal is unwrapped
  for server rendering; the existing OG image is embedded and the share glyph is stubbed.
  They verify layout/copy, not native Share, real account login, device focus transitions
  or a production deployment.

Regenerate in PowerShell (use an installed Playwright module for the second command):

```powershell
$env:RECRUITING_REVIEW_DIR = 'review/recruiting'
pnpm exec vitest run --project=mobile-fast apps/mobile/src/components/referrals/recruiting-ui.test.tsx --maxWorkers=1
$env:PLAYWRIGHT_LIBRARY = 'C:\Users\nhyir\Experiments\codex-portable-workaround\app\resources\cua_node\bin\node_modules\playwright'
node scripts/recruiting-render.cjs
```

## Handoff

Next owner: Claude New, to assign independent re-review #374. Required reasoning: medium.
Review the accounting policy, batched SQL, earned-choice validation and announcement
lifecycle. Owner-controlled main push and web/native publication remain separate steps.
No production migration, main push or publication was performed by this build seat.
