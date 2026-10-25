# Recruiting rewards and one displayed achievement - board #363

Branch: `codex-new/recruit-restore-badges`, based on main `296a20ea` with #362.
The owner's 10/24 amendment sets Recruiter at **2 qualified recruits**, superseding
the original card's 3. Both this threshold and the 2-point reward are shared constants.

## Rating and accounting

`profiles.rating` stays the authoritative base rating. A read adds a separate credit:

1. Select the latest ten qualifying rating-history rows, ordered by match end and match ID.
   Cancelled and below-quorum games do not occupy a window slot.
2. For those same rows, recover each player's original engine score from the latest
   reveal/correction audit that actually contains that player. A later correction for
   another player cannot mask their earlier audit. Legacy reveals infer no deduction.
3. Run the existing weighted rating engine on both the adjusted and raw scores. The
   difference is the overall rating actually lost to lateness, including rater weights
   and the rating prior. Summing day-score penalties would restore too much.
4. Add `min(active qualified recruits * 2, actual window loss, rating ceiling headroom)`
   to the base rating. Floor only at the existing display boundary.

Unused credit is **banked** as a reusable budget derived from the current eligible
recruit count. It is not a permanent consumption ledger: every read recalculates the
credit against the current window. A loss rolling out or a recruit becoming ineligible
reduces the applied credit immediately. No credit is written into a day score,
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
leads with the recovered number, a loss/recovery meter, a shareable invite ticket, a
two-recruit path to the badge, and compact badge radio choices. Exact accounting and
eligibility explanations are available under the expandable **How this works**.

Home/Fixtures displays one device/account-scoped announcement using the existing
storage adapters and an isolated feature key. It uses the profile already fetched by
Home, makes no request, excludes the guest demo, and defers to an unseen OG reveal.
It opens the transparency screen or shares the current code. Share failures expose
a selectable link. The announcement marker is consumed only when it is presented,
not when a cancelled Home render starts checking storage.

## Verification and screenshots

- Full fast gate: **473 files / 4,188 tests PASS**. All four workspace typechecks PASS.
- Focused database regressions: **6 files / 68 tests PASS** (recruiting, profile updates,
  squad filtering, OG self-healing, referral attribution and lateness settlement).
- Shared tests cover weighted capping, exact window rollover, quorum, legacy reveals,
  unchanged source/reliability evidence, banked budget and first-earned/explicit badges.
- Disposable migrated PostgreSQL covers latest per-player corrections, count exclusions,
  private/public projection, badge persistence/refusal and pre-0044 fallback.
- Mock, old-wire, selected-badge/lineup and announcement tests cover the corresponding
  client boundaries, including concurrent presentation and guest exclusion.
- 393px light/dark component previews: `review/recruiting/*-393.png`. These use the real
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

Next owner: Claude New, independent review/merge seat. Required reasoning: high.
Review the accounting policy, batched SQL, earned-choice validation and announcement
lifecycle. Owner-controlled main push and web/native publication remain separate steps.
No production migration, main push or publication was performed by this build seat.
