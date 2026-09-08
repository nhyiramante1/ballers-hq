# Future product brief — ratings, teams, notifications, and release policy

**Status:** owner-approved product direction. Ready for future task briefs; it is not by
itself permission to migrate Neon, publish, or change any remote service.

## Rating flow

### Who rates whom

- Only players recorded as checked in to a completed match may submit ratings.
- A player may rate every other checked-in player from that match.
- Self-rating is prohibited.
- Rating is optional and skippable. No nagging or penalty for declining to rate.

### Input

- The person rating uses a **1.0–5.0 star** scale.
- A tap on a star is the fast path for whole stars. They may optionally specify a one-decimal
  score such as `4.3` when they want to be precise.
- Do not expose the app’s internal 50–99 player rating as the input control. It is a player
  skill/ranking number, not a natural way to rate one performance.
- Preserve the existing 50–99 rating engine by mapping the submitted star value to its input
  range before applying it:

  ```text
  engineScore = round(50 + ((stars - 1) / 4) * 49)
  ```

  Thus 1.0 stars maps to 50 and 5.0 maps to 99. The stored/rating-engine score remains the
  established 50–99 integer, so this change does not create a competing second skill rating.
  The submitted star value may be retained only if future product work genuinely needs it;
  V1’s revealed surface does not display individual scores.

### Reveal and privacy

- The window closes 24 hours after the match.
- A player sees the aggregate average and the names of people who rated them, but never a
  name-to-score mapping.
- No rating notes in v1.
- Three received ratings are required before the player’s stored skill rating changes.
- With fewer than three ratings, reveal **“Not enough ratings to update yet”** rather than
  manufacturing an unstable change. Do not show an individual-score breakdown.

> **Corrected 2026-08-15 by the owner, after a hole was found in the rule above.**
>
> **Below three raters, hide the aggregate and the rater names as well** — show only
> "Not enough ratings to update yet". Nothing else.
>
> **Why the original wording did not hold.** "Aggregate plus rater names, never a
> name-to-score mapping" produces a name-to-score mapping on its own arithmetic whenever the
> rater count is small: with one rater the average *is* their score beside their name, and
> with two it is bounded to a narrow pair. The three-rating rule was about whether the
> **stored** rating changes, which is a different question from what is **displayed**, and
> the two were being asked to do each other's job.
>
> So the promise broke exactly where the group was smallest — a new squad's first match,
> which is when trust in it is being established. The gate is now the same number for both,
> which also makes it one rule to explain rather than two.
>
> **Test it as a privacy rule, not a display rule.** One rater and two raters must reveal
> nothing about who gave what, including through the aggregate. That is the assertion; a
> test that only checks the copy string would pass while the leak was live.

## Auto-balanced teams

- V1 makes two teams only.
- The host can request automatic balancing once the match is locked.
- Balancing uses player rating plus the selected primary/secondary positions.
- Positions are **soft preferences**: spread Goalkeeper, Defender, Midfielder, and Forward
  where possible, but still form even teams from an uneven roster.
- Everyone at the match may view the line-up. Only the host may drag players between sides
  before kickoff.
- Captain draft is a later alternative, not a V1 mode running beside auto-balance.

### Server foundation now built (2026-08-20)

- A match may hold one revision-guarded two-team lineup generated from the locked roster.
- Each player has a team plus one discrete tactical slot: position line and stable ordinal.
- The host may move players or swap sides; everyone who can view the match may view the lineup.
- The server rejects stale revisions and roster changes instead of overwriting a newer edit.
- Screen hierarchy, pitch rendering and drag interaction remain UI work for Claude OG/New.

## Notifications

V1 has one match-notifications toggle. When enabled, it covers transactional match updates
only:

- T−2h reconfirm reminder
- T−20m reminder
- the match locking or being cancelled
- host transfer (including why it happened)
- guest request awaiting host approval, and guest approval outcome

**Owner decision, 2026-08-20:** the single toggle defaults to **enabled** for every new
account. A player may turn it off in their account settings; the preference is private and
must never appear on another player's card or squad roster.

**Implemented server behavior, 2026-08-20:** reminders and transactional APNs delivery now
share that opt-out gate. Match lock, cancellation, host transfer (with reason), and a guest
request to the host are sent only after the durable database action commits. Delivery remains
best-effort: an APNs or notification-read failure must not turn a successful match action into
a reported failure.

**Honest V1 limitation:** an anonymous web guest has no account or device token. Approval is
therefore visible by reopening/polling the public match page, but cannot be pushed to that guest.
Do not describe guest-outcome push as complete until a guest return channel is deliberately
chosen (authenticated guest, web push, or another verified contact method).

Do not send promotional, social, leaderboard, or marketing notifications in v1. A future
granular notification-preferences screen can split these categories after the basic loop is
proven.

## Squad lifecycle

> **Implemented locally, 2026-08-21 (`codex/squad-lifecycle`).** The owner can rename the
> display name without changing the normalized handle, or archive a squad through the shared
> contract/API. Archive is idempotent and one-way in V1. It preserves memberships, matches,
> ratings, and history while existing join, invitation, and Call Ball creation paths reject new
> activity. The legacy bootstrap squad is protected from archive while account bootstrap still
> targets it. UI controls remain for the design lane; no production data was changed.

- Squad membership is public and immediate: anyone can find a squad by name/handle and join
  or leave without approval in v1.
- The creator is the initial squad owner. The owner may rename or archive the squad; this is
  maintenance authority, not permission to vet members.
- If an owner leaves a non-empty squad, ownership transfers to the longest-standing remaining
  member. If no members remain, archive the squad.
- Archiving stops new joins and new Call Ball activity while retaining old matches and history.
- Invite-only/private squads, kicking members, and moderation workflows are deliberate later
  work, not silent V1 behaviour.

## First-run account setup

> **Backend implemented locally, 2026-08-21 (`codex/account-setup-backend`).** New profiles
> start at private `onboardingVersion = 0`. Completing or deliberately skipping the current
> account setup writes version `1` through `PATCH /api/me`; the contract rejects invented future
> versions. The value is returned only by private `MyProfile`, never `PlayerSummary`, rosters,
> match participants, or public pages. Migration `0005_wooden_domino.sql` was applied to Neon
> with owner approval and verified on 2026-08-21.

- The app-feature walkthrough is client-owned, versioned, replayable, and skippable. It does not
  need server progress for each slide.
- Account setup may edit the existing account/player name, optional football nickname,
  primary/secondary positions, jersey number, and Snapchat handle fields. Optional fields may be
  skipped without leaving setup permanently due.
- The client marks version `1` only after finish or explicit skip, so completion survives device
  changes and reinstall.
- Avatar upload is explicitly outside this slice and needs its own storage/upload brief.

## Privacy and release policy

The executable public-release checklist is
[`APP_STORE_RELEASE_CHECKLIST.md`](../release/APP_STORE_RELEASE_CHECKLIST.md). It is the source for
release gates, physical-device evidence, App Store Connect work and the three-build budget;
the product decisions below remain the policy inputs to that checklist.

- Initial App Store availability: **United States and Ghana** — the owner's 2026-08-23 decision,
  and the reason CV-93 put a timezone on the squad rather than leaving one constant. This line
  said *"United States only"* until CV-100; the board and the release checklist already said
  otherwise, and **they win over this file** — it was the stale copy, not the decision.
  Still do not opt into EU territories unless the owner later chooses to provide Apple's trader
  declaration; that reasoning is unchanged and is recorded in `QUESTIONS.md` §2b.
- The app makes no advertising or tracking use of location.
- Location exists only to verify a check-in is within the venue radius. Request it only when
  the player checks in; do not request background location.
- First distribution sequence: owner test first, then a small selected TestFlight group.
  A single shared feedback channel is sufficient for V1.
- **Build-budget decision, 2026-08-22:** EAS reported 12 of 15 monthly builds used. Spend
  quota slot 13 only after the next fixes are consolidated into one substantial beta pass;
  use slot 14 for the App Store release candidate; reserve slot 15 for a release-blocking
  device defect or review-required binary correction. A passing slot-14 binary can be
  submitted directly; there is no requirement to consume slot 15.

## Deliberately later

- **Parked squad visibility settings (owner note, 2026-08-22):** add a Public/Private setting
  to squad management. Owners and managers may change it; ordinary members cannot. Public
  retains the current searchable, immediate-join behavior. The private discovery and admission
  rules need a separate brief before implementation: decide search visibility, direct-link and
  stable-handle behavior, invitations versus join requests, existing-member behavior when the
  setting changes, member notification, and audit history. A separately shared public match
  link must remain privacy-filtered and must not expose the squad roster. This is later work,
  not authorization for a schema change or a blocker for the current release sweep.
- **Implemented locally, pending merge/device confirmation — unified mobile loading states
  (owner note, 2026-08-22):** Home, Profile, and Squad now return the same full-height centered
  rotating-ball screen for their initial request. Home does not render `Next ball` until that
  request settles, and Profile/Squad no longer place loading copy in the eventual heading area.
  A shared foreground-state resolver preserves signed-out and retry precedence while the existing
  refresh trackers keep settled data visible during focus refresh. Empty states are unchanged.
- **Implemented locally, pending merge/device confirmation — pending-guest roster fixes
  (owner device test, 2026-08-22):** a pending guest's
  roster row must display the submitted guest name, and the host must have an explicit way
  to remove/reject a pending guest from the match. Treat the missing name and missing host
  action as separate defects and verify both against the real API rather than fixtures only.
  The real-SQL regression now proves the submitted name reaches the authenticated match read;
  the host has a dedicated rejection operation that cannot remove approved or app players.
- **Implemented locally, pending merge/device confirmation — cancelled-match terminal state
  (owner device test, 2026-08-22):** cancellation
  must replace the formation surface with a clear `Match was called off` terminal state.
  Do not show `Lineup not ready`, formation generation/editing, or match-role controls after
  cancellation; those actions and placeholders imply a cancelled match can still progress.
  Mobile now exits into that terminal presentation before rendering the normal match sections.
- **Implemented locally, pending merge/device confirmation — signed-out entry routing defect
  (owner device test, 2026-08-22):** signing out
  must return to the new top-level entry choices: sign in to the real app or browse the demo.
  The legacy sign-in screen must not appear after sign-out, and no signed-out entry or sign-in
  surface may retain the authenticated tab bar. Verify direct launch after a prior sign-out as
  well as an in-session sign-out, so persisted experience state cannot reopen the legacy path.
  The real/demo choice now has its own top-level route; explicit sign-out, account deletion, and
  every real-API 401 reset the experience boundary to it and clear account-owned history.
- **Implemented and migrated, pending device confirmation — account name plus football
  nickname (owner correction, 2026-08-22):** the earlier audit treated the required profile name
  as the requested display-name control. The intended control is a separate optional nickname.
  Account and first-run setup now edit it alongside name, Snapchat, shirt number, and positions.
  Home and match-facing labels prefer the nickname and fall back to the required account name;
  anonymous guest-submitted names remain separate. Migration `0008_chilly_phalanx.sql` added the
  nullable profile column to production on 2026-08-22; its ledger hash and live column were
  verified after application.
- **Implemented locally, pending device confirmation — in-app-browser handoff redesign (owner
  device test, 2026-08-22):** CV-92's user-agent detection and universal-link fallback remain
  intact. Detected embedded browsers now lead with a high-contrast rendering of the bottom-bar
  **open in browser** icon from the owner's Snapchat capture and the concise instruction `Tap
  this icon at the bottom of your screen to open Calvin Ballers.` The possibly swallowed app
  button remains underneath as a secondary fallback, while ordinary browsers retain the direct
  app CTA as the primary action. The treatment is in normal document flow rather than pinned to
  browser-specific toolbar coordinates, so differing chrome and safe areas cannot cover it. No
  scratch preview query is present in the implementation branch.
- **Implemented locally, pending device confirmation — direct pitch editing and drag
  correctness (owner device test, 2026-08-22):** edit
  lineup must support dragging a player directly between tactical zones, both within the same
  team and across teams, with the same final capabilities as the manual team/slot dropdowns.
  The current drag is confirmed broken on device: moving a held player upward also scrolls the
  page, so the player gesture and parent scroll gesture run together. While that happens, the
  yellow drop-zone indicator renders above the finger and advertises the wrong destination,
  even though releasing the card currently places the player under the finger. Fix gesture
  arbitration and put the indicator and hit-testing in one scroll-aware coordinate space;
  do not change the currently correct final drop target merely to match the incorrect marker.
  The editor now locks its native scroll container only while a player owns the gesture,
  measures visible pitch and tactical-section targets in viewport coordinates once per drag,
  and uses that same snapshot for both hover and placement. Completed lineups retain all eight
  pitch targets while the section targets remain available when the pitch is off-screen.
  Verify upward/downward drags, same-team moves, cross-team moves, and dragging after the page
  has already been scrolled.
- **Parked match-screen freeze after guest notification (owner device test, 2026-08-22):**
  reproduction sequence: create a match, land on its match/lineup surface, share it, submit a
  guest tap-in through the public link, and receive the guest-request push. The native app then
  became completely unresponsive on its current screen. The owner later identified the likely
  surface as the locked `match/[id]` detail screen: lock-progress card, inline formation pitch,
  Edit Lineup / Regenerate Balanced Lineup / Share Match actions, followed by RSVP controls.
  The supplied image is representative rather than a capture of the frozen moment, so confirm
  the route during reproduction. Add logging around match refresh, notification receipt and
  navigation, focus refresh, and lineup gesture state rather than assuming the notification
  itself is the cause. Acceptance requires that the visible match refreshes without navigation
  loops, blocked touches, runaway renders, or a stuck drag overlay.
- **Implemented locally, pending device confirmation — Squad-tab Call Ball entry (owner device
  test, 2026-08-22):** each viewed squad needs
  a visible Call Ball action so match creation is not available only from Home. Launch the
  existing create flow with that squad preselected; do not create a second creation form or
  silently switch to another squad.
  The viewed Squad now routes to the existing create form with its id, and create-flow
  selection gives that explicit route priority over current or persisted choices while still
  refusing stale ids for squads the viewer has left. Archived squads show the action disabled.
- **Implemented and migrated, pending device confirmation — missing-position fallback and
  guest metadata (owner device test, 2026-08-22):** demo
  players and pending guests without a preferred position currently render malformed/weird
  characters. Lineup editing now renders the deliberate `No position preference` fallback,
  while compact pitch markers use `NO PREF`. Public guest tap-in accepts optional jersey number,
  Snapchat handle, and preferred position; those fields flow through validation, persistence,
  public/private match reads, lineup generation, and roster display while name remains the only
  required field. The existing position vocabulary, including Goalkeeper, is reused. Migration
  `0009_strong_wiccan.sql` added the two nullable guest metadata columns to production on
  2026-08-22; its ledger hash and both live columns were verified after application.
- Squad reporting/moderation and anti-name-squatting rules
- Invite-only/private squad admission and join requests, as part of the parked visibility brief
- Granular notification preferences
- Captain draft, formations beyond two balanced sides, and hard position constraints
- Rating notes, attribute-level ratings, and public leaderboards

These are not blockers for the current build. They should be briefed separately if product
use proves they are needed.
