# Calvin Ballers — public App Store release checklist

**Status:** **submitted to App Review 2026-08-26** — build 13 (commit `30403e7`), version 1.0.0,
manual release selected. Apple's own estimate is up to 48 hours. This file stops being a plan for
getting *to* submission and becomes the list for what still has to happen **after** an approval
email arrives — most importantly the geofence bypass below, which is deliberately still on.

## Release decisions already made

- Initial storefront: **United States and Ghana** — owner decision 2026-08-23. Ghana is a two-minute availability tick in App Store Connect; the work that makes it *honest* is the squad-timezone change recorded in the board entry of the same date. **Do not tick Ghana until that ships**, or every Ghanaian kickoff renders in Michigan time.
- Price: **free**, with no V1 purchases or subscriptions.
- First public version supports iPhone; the Expo config deliberately sets
  `supportsTablet: false`.
- Release manually after approval rather than automatically publishing an unobserved build.
- **BUILD QUOTA IS NOT THE CONSTRAINT — owner, 2026-09-07: "I have like a solid 10 to 12 builds
  left this month so we are not build limited."** Read this before reusing any "not worth a build"
  reasoning from earlier in this document or from the board.

  The plan below was written on 2026-08-22 against **12 of 15 monthly builds used**, leaving three:
  slot 13 for a consolidated beta, 14 for the release candidate, 15 as the only contingency. **That
  scarcity is gone**, and it was doing real work in decisions — it is why the hero-card ordering
  was deferred, why a purpose-string wording fix was declined, and why several items were argued
  down as "not worth a slot". Those were correct under a three-build budget and are not
  automatically correct now.

  **What has not changed** is the argument that has nothing to do with quota: *a resubmit binary
  should be small*. Every change in a build going to App Review is surface nobody has seen on a
  device, and the device pass is the only gate. Keep build 15 minimal because it faces a reviewer,
  not because builds are scarce — and put everything else in the build after it, which is now cheap.

  The historical slot numbering below is left as written, because the gates reference it.

The EAS monthly-use number is not the iOS build number. At the time of this decision the
installed iOS binary was build 11, while EAS counted 12 monthly jobs across the project.

## Foundation already present — verify, do not rebuild

- [x] Apple Developer membership, bundle identifier, App ID and EAS project exist.
- [x] `apps/mobile/eas.json` has an auto-incrementing production profile and submit profile.
- [x] The production build/upload/TestFlight pipeline has completed successfully.
- [x] Sign in with Apple exists alongside Google sign-in.
- [x] In-app account deletion is implemented.
- [x] `ITSAppUsesNonExemptEncryption` is currently declared `false`; confirm that remains
  truthful for the final dependency set.
- [x] The production API is deployed at `https://ball.nhyiramante.com`.
- [x] Production APNs delivery reached a real TestFlight iPhone for guest-request and
  cancellation events. Sleep Focus explained the first apparently missing alert.
- [x] Universal-link identity and associated-domain configuration exist.

These checks say the mechanisms exist. They do not certify every path below.

## Gate 1 — consolidate product and stability fixes before quota slot 13

Release implementation stack consolidated and pushed to `origin/main` at `a8b1d51` on
2026-08-22. Production migrations `0008_chilly_phalanx.sql` and
`0009_strong_wiccan.sql` were then applied and verified against both the Neon migration
ledger and the three live nullable columns.

Production check-ins require location verification.
- [x] **Squad-level timezone** — merged `2822f98`, migration `0011` applied to production and verified on 2026-08-23: `squads.timezone text NOT NULL DEFAULT 'America/Detroit'`, 12 rows in the migration ledger, and both existing squads carrying the historical default. **The Ghana storefront is no longer blocked by code**; ticking the territory is now a decision, not a dependency.
- [ ] Implement and verify the parked owner device findings in
  `FUTURE_PRODUCT_BRIEF.md`, especially:
  - the locked match-detail freeze after a guest request/notification;
  - [x] drag-versus-scroll arbitration and the displaced yellow drop indicator corrected
    locally (2026-08-22; still needs device confirmation);
  - [x] direct same-team and cross-team pitch editing implemented locally (2026-08-22;
    still needs device confirmation);
  - [x] pending guest name display proven through the real SQL/read path, with explicit
    host-only rejection implemented locally (2026-08-22; still needs device confirmation);
  - [x] a cancelled-match terminal state with no lineup, formation or role controls,
    implemented and statically verified locally (2026-08-22; still needs device confirmation);
  - [x] signed-out routing to the new real-app/demo entry surface with no tab bar,
    implemented and statically verified locally (2026-08-22; still needs device confirmation);
  - [x] separate optional football nickname implemented for Account, onboarding, Home, and
    match/formation labels with account-name fallback (2026-08-22; production migration
    applied, device confirmation still required);
  - [x] Profile rating crest reserves non-shrinking trailing width and safer line height so
    two-digit ratings are not cropped (2026-08-22; still needs device confirmation);
  - [x] centered rotating-ball loading states on Home, Profile and Squad implemented locally
    with shared loader/state regressions (2026-08-22; still needs device confirmation);
  - [x] Call Ball from the viewed Squad with explicit route-priority preselection implemented
    locally (2026-08-22; still needs device confirmation);
  - [x] optional public-guest jersey number and preferred position, name-only tap-in, and clean
    missing-position fallback implemented locally (2026-08-22; production migration applied,
    device confirmation still required);
  - [x] embedded-browser visual handoff now identifies the captured bottom-bar open-in-browser
    icon with concise escape instructions while preserving the ordinary-browser primary CTA
    (2026-08-22; still needs Snapchat/device confirmation).
- [x] **Deploy** N3 state-aware scheduled reminders. **Merged 2026-08-22 at `ab79a99`** (`6036807`, `60487b7` beneath it) and **deployed — verified against production 2026-08-24**, which is the correction: this box read unticked for two days on nothing but its own stale prose, and CV-104 then inherited the error and re-reported "not deployed" from the checklist rather than from the world. `GET /api/webhooks/qstash/reminder` answers **405** in production — the route exists and refuses the method — while a route that does not exist answers **404** (`/api/health`, used as the control). N3 is `apps/web` only, so a web deploy carries it; nothing here waits on an EAS build. **Still unproven by observation:** that filling, locked and at-risk matches receive truthful copy and that cancelled or stale jobs stay silent — deployment is not delivery, and that is a device-pass observation.
- [x] **Development-only surfaces removed from both apps** — mobile `dev/design-system`, `dev/formations`, `sign-in-trace`, the typed check-in coordinates and the `?preview=1` flag (`d6a40dc`); web `dev/og-preview` and `dev/themes` (CN-A3). Verified nothing links to `/dev/` in either app.
- [x] ~~Remove development-only controls, traces, scratch query flags, placeholder copy and~~
  unreachable legacy surfaces from the production experience.
- [x] **Button audit done both lanes, 2026-08-23.** No literal no-op handlers exist in either app; every create-screen input traces to a real consumer. The one inert control found — the Teams field — was implemented (CV-94), not hidden. See the audit rows CV-95 through CV-98 and CN-A1 through CN-B1.
- [x] ~~Confirm every visible button either performs its stated action or is removed. App~~
  Review rejects incomplete bundles and obvious broken controls.
- [ ] Run static checks and an iOS production export before spending quota slot 13.

## Gate 2 — minimum public-safety and moderation surface

Calvin Ballers accepts and exposes user-created display names, squad names and guest names.
Treat that as user-generated content for release planning. Before public submission:

- [x] Filter objectionable content server-side at every name write boundary; client-only
  filtering is insufficient. Implemented locally 2026-08-22 for account/provider names,
  football nicknames, squad create/rename, public guest tap-in and host-added guests; the
  shared refusal also normalises common accent, leetspeak and separator bypasses.
- [x] Add Report User and Report Squad actions with durable report records. Implemented locally
  2026-08-22 with server-captured target-name evidence; migration `0010` was applied to production
  and its tables, suspension columns and uniqueness indexes were verified the same day.
- [x] Add a Block User action and define its V1 effect consistently across discovery,
  rosters and direct interaction. V1 hides either party from discovery and roster identity,
  stops direct squad invitations, and masks identity where existing match state must retain
  operational counts.
- [x] Provide an operator path to review reports and suspend/remove abusive users or squads.
  The allowlisted `/moderation` queue records review ownership and can suspend either target;
  suspended targets are rejected centrally and removed from public/product reads.
- [ ] Publish community standards and a reachable moderation/support contact. The standards and
  Support pages are implemented locally; TestFlight feedback covers Build 13 and the supplied
  developer contact is `https://nhyiramante.com`. Production deployment remains.
- [x] Test that reports and blocks cannot be forged for another signed-in account. Both routes
  derive actor authority only from the authenticated session; focused route and database tests
  cover the boundary.

If the team chooses not to build this baseline, globally searchable/open user-created squads
must be narrowed before submission. Do not silently submit the current UGC surface and hope
Guideline 1.2 is not applied.

The parked owner/manager Public/Private squad setting is later product work and is not counted
as completing this gate. A visibility toggle alone does not provide reporting, blocking,
operator review, community standards, or support.

## Gate 3 — public legal and support pages

- [ ] Publish `https://ball.nhyiramante.com/privacy`. Implemented and linked locally 2026-08-22;
  awaiting web deployment.
- [ ] Publish `https://ball.nhyiramante.com/support` with a working contact method. Implemented
  and linked locally with TestFlight feedback and the supplied `https://nhyiramante.com`
  developer contact; awaiting web deployment.
- [ ] Publish terms/community standards, or link clearly to them from Support. Community standards
  are implemented and linked locally; awaiting web deployment.
- [x] Privacy policy must accurately describe:
  - Apple/Google account identity and email;
  - account name, optional football nickname, positions, jersey number and Snapchat handle;
  - squads, matches, RSVP, attendance/check-in, ratings and guest data;
  - device push tokens and notification preferences;
  - any location use for check-in and the fact that background location is not used;
  - retention, account deletion and moderation/report handling;
  - processors actually used in production, such as hosting, database, authentication,
    notification and scheduling providers.
- [ ] **App Privacy: declare Precise Location** once the geofence ships — App Functionality, linked to the user, not used for tracking. Coarse cannot drive a 120 m radius. Until `expo-location` is in the submitted binary the honest answer is Not Collected, because the app cannot read device location at all.
- [x] Inventory every production SDK and backend collection before answering App Store
  Connect's App Privacy questionnaire. Do not infer “Data Not Collected” merely because
  there is no advertising SDK.
- [ ] Confirm account deletion works against production from the app and removes/reassigns
  data exactly as the policy describes.

## Gate 4 — quota slot 13: consolidated beta certification

> **Slot 13 includes the geofence. Owner decision, 2026-08-23.** It is a native change, so it is
> invisible to every local check in this repo and slot 13 is the only chance to device-test the
> permission prompt, the denial path and the accuracy refusal before the release candidate.
>
Production check-ins require location verification.
> standing at the venue, and the bypass still enforces the time window, records the real measured
> distance and marks `verificationSkipped`, so a bypassed check-in stays auditable as bypassed.
> **The off-site refusal test belongs to the release-candidate pass, with the flag `false`** — see
> Gate 6.

Build only when Gates 1–3's binary-affecting work is consolidated and locally green.

- [ ] Record the exact Git commit built and confirm the worktree is clean.
- [ ] Confirm EAS metadata reports that same commit; this prevents another old-source build.
- [ ] Install fresh through TestFlight on a real iPhone.
- [ ] Test first launch, real/demo choice, onboarding, sign-out and relaunch after sign-out.
- [ ] Test Apple and Google login round trips, persisted session and expired-session recovery.
- [ ] Test profile edits, primary/secondary positions, account name, football nickname and
  notification toggle.
- [ ] Test create/search/join/view/leave/manage squad and Call Ball from Home and Squad.
- [ ] Test Call Ball, RSVP, lock, at-risk, cancellation, guest request/approval/removal,
  lineup generation/editing and role behavior.
- [ ] Re-run the exact guest-notification freeze sequence on the locked match-detail screen.
- [ ] Test deep links from Safari and the known embedded browsers; finish the visual escape
  treatment for browsers that suppress Universal Links.
- [ ] Test notification permission, foreground presentation, background delivery,
  terminated-app tap routing and Focus-mode expectations.
- [ ] Test truthful T−2h and T−20m scheduled notifications for filling, locked and at-risk
  matches; verify cancelled/stale jobs remain silent and audit events explain zero/failure.
- [ ] Test account deletion, then verify the deleted session cannot continue using the API.
- [ ] Test offline startup, slow API, request failure, repeated taps and app resume.
- [ ] Check VoiceOver labels, Dynamic Type at practical sizes, contrast, touch targets,
  keyboard coverage and reduced-motion behavior where animation exists.
- [ ] Resolve every crash, freeze, blocked core action or misleading terminal state before
  promoting a release candidate.

## Gate 5 — App Store Connect listing and reviewer package

- [ ] Verify the App Store Connect app record uses the production bundle identifier.
- [ ] Finalize app name (30 characters maximum), subtitle, description and keywords.
- [ ] Choose the Sports category and complete the age-rating questionnaire honestly.
- [ ] Set availability to **United States and Ghana** and confirm the app is free. Gated on squad-level timezone landing; US-only is the fallback if it slips.
- [ ] Supply privacy-policy URL, support URL, copyright and content-rights answers.
- [ ] Complete App Privacy labels from the Gate 3 inventory, including third-party SDK data.
- [ ] Capture 5–6 representative iPhone screenshots using fictional/test identities rather
  than real player data. Suggested sequence: Home, match/RSVP, lineup, Squad, Call Ball,
  Profile/Account. Apple requires at least one screenshot and accepts up to ten.
- [ ] Inspect the final icon, splash screen and in-app Apple sign-in presentation on device.
- [ ] Create a dedicated App Review account with stable seeded squads and matches, or obtain
  Apple's agreement to use a fully featured demo mode. Prefer the dedicated seeded account.
- [ ] Keep the reviewer account, backend and seeded data live throughout review.
- [ ] Prepare Review Notes with exact steps for login, opening the seeded match, RSVP,
  guest flow, lineup, notifications and account deletion. Explain non-obvious scheduled or
  multi-participant behavior rather than expecting the reviewer to manufacture it.
- [ ] Provide current review contact details and a reachable phone/email contact.

## Gate 6 — quota slot 14: release candidate

Production check-ins require location verification.

### The on-site protocol — run this at the pitch with the build 13 binary

**The flag is server-side only** (`apps/web/src/lib/env.ts`; the app never reads it, it only renders
what the server returns). So this runs against **build 13 — no new binary, no EAS slot.** Flipping
it is a Vercel env change plus a redeploy.

**Before leaving for the pitch**

1. Create a match at that venue whose kickoff is timed so you arrive inside the window. **Check-in
   opens 30 minutes before kickoff and closes at kickoff + duration** (`CHECKIN_LEAD_MS`); outside
   that you get *"Check-in is not open"* and learn nothing about the fence.
Production check-ins require location verification.
3. **Coordinate the window with the testers.** With the flag off, nobody away from a venue can check
   in — this is production and it affects every account, not just yours. **Owner, 2026-08-24: the
   testers are on campus and can be on-site**, so this is a scheduling question rather than a
   blocker — see the note below on running the geofence inside the build 13 beta.

**At the pitch, in this order.** Test 2 is the one the gate exists for.

```
1  INSIDE, success      Stand on the pitch. Check in.
                        PASS: it succeeds AND the notice "Recorded without a location check"
                        is ABSENT. That absence is how you know the flag actually took effect —
                        it is the only on-screen difference between verified and bypassed.

2  OUTSIDE, refusal     Walk well clear — 300 m+, not 130 m. Attempt check-in.
   ** the whole gate **  PASS: "You are too far from this venue."
                        Go well outside deliberately: the radii are 120 / 120 / 220 m and GPS
                        drift near the boundary produces an ambiguous result that proves nothing.

3  POOR ACCURACY        Indoors or under heavy cover, attempt check-in.
                        PASS: "Your location is not precise enough yet. Move into an open area
                        and try again."
                        NOTE: accuracy is checked BEFORE distance, so in a bad-signal spot you
                        will see this instead of "too far". That is correct, not a bug — and
                        since CV-104 the server enforces it independently of the app.

4  PERMISSION DENIED    Deny location permission, attempt check-in.
                        PASS: "Location permission is required to verify that you are at the
                        venue," with a working Settings escape.

5  BOUNDARY (optional)  Around 100-110 m out, note what happens. Informational only — never
                        treat a boundary result as pass or fail.
```

**After the pass**

- The flag may go back **on** afterwards if the beta still needs check-ins from off-site — but
  **the release candidate must be built and shipped with it off**, and this protocol must have
  passed before that.
- Record which venue, which radius, and the actual outcome of test 2. *"Checked in fine"* is not
  the evidence this gate wants; the refusal is.

### Run the geofence inside the build 13 beta, not only at Gate 6 — owner update 2026-08-24

**The premise behind deferring this has changed.** The bypass was set ON for build 13 because
*"testers are not at the pitch."* The owner has since confirmed the **testers are on campus and can
be on-site**. Because the flag is server-side, it can be flipped **more than once, cheaply, against
the same binary** — so the geofence no longer has to wait for Gate 6.

**Do not simply turn it off for the whole beta.** CB-39 recorded exactly why: *the geofence blocks
testing everything behind it* — attendance, no-shows, vouching and ratings all sit downstream of a
check-in, and with the fence live those flows can only be exercised by physically standing at a
venue inside a match window. Turning it off for the duration would trade broad coverage for one
narrow proof.

**The shape that gets both:**

```
most of the beta   bypass ON  — testers exercise attendance, ratings, no-shows, reliability
                              from anywhere, which is the coverage CB-39 protects
one scheduled slot bypass OFF — the on-site protocol above, run at the pitch with the testers
                              who are already on campus. Then flip back ON if more downstream
                              testing remains
before the RC      bypass OFF — permanently, and it stays off through Gate 6 and submission
```

**Why this is worth the scheduling effort:** proving the fence during the beta means a failure has a
whole build cycle to be fixed in. Discovering it at Gate 6 leaves only quota slot 15 — the single
contingency — to absorb both the fix and a new binary.

**⚠️ What actually happened, 2026-08-26 — this plan changed and the file must say so.** Build 13 was
Production check-ins require location verification.
real venue can still complete the check-in flow — see the Notes text in
`APP_STORE_SUBMISSION_ANSWERS.md` §4, which tells the reviewer exactly that. The on-site proof this
section describes **has not happened yet.**

**The action this leaves, and it is the single highest-priority item once approval lands:**

- [ ] The moment Apple's approval email arrives — **before release, not after** — set
      Production check-ins require location verification.
- [ ] Run the on-site protocol above for real: check in from inside the radius (succeeds, no
      "recorded without a location check" notice), then from 300 m+ outside it (refused)
- [ ] Only then release the version manually

Shipping with the bypass still on is the one mistake here with no second chance — a check-in that
never verifies location contradicts the location justification already given to Apple, and there is
no way to patch it without a new build and a new review.
- [ ] Freeze feature work; permit only reviewed release-blocking corrections.
- [ ] Build from clean, current `origin/main`, record the source commit and use the production
  EAS profile with auto-submit.
- [ ] Confirm the EAS/App Store Connect build number is higher than the beta and that EAS
  reports the expected Git commit.
- [ ] Install the processed candidate from TestFlight as a fresh install and as an update.
- [ ] Run a short release smoke suite covering both auth providers, create/join/call/RSVP,
  lineup, guest tap-in, notification delivery/tap, sign-out and account deletion.
- [ ] Confirm production environment, associated domains, APNs production environment and
  backend health without printing secrets.
- [ ] Make no source change after certification unless it is carried by a new binary.

## Gate 7 — submit for review

- [ ] Select the certified release-candidate build in App Store Connect.
- [ ] Resolve export-compliance, content-rights, age-rating, privacy and advertising-ID
  questions truthfully.
- [ ] Attach reviewer credentials and detailed Review Notes.
- [ ] Select **manual release** for the first version.
- [ ] Add the version for review and submit it to App Review.
- [ ] Monitor App Store Connect messages and respond with reproducible facts, screenshots or
  a corrected binary as required.

Submission and release are separate remote actions. Each needs explicit owner authorization
at the time it occurs.

## Gate 8 — quota slot 15 contingency

Spend the final slot only if release-candidate testing or App Review identifies a defect that
requires a new binary. Metadata, privacy-label, screenshot, reviewer-note and server-only fixes
normally do not justify another EAS build.

**Spent, 2026-09-07, and the gate worked as written.** Build 14 was built but **never submitted**,
so a rebuild cost this slot and no review restart. The trigger was the defect class this gate
exists for: blocking is enforced in production but the demo records it and shows nothing, and the
demo is where our own Review Notes send the reviewer — Guideline 1.2, with one App Review
round-trip already spent. Build 15 also carries CV-154, CV-157 and CV-158, which ride free because
the slot was being spent anyway.

**~~There is no slot 16 this month.~~ Corrected 2026-09-07:** the owner reports 10–12 builds
remaining, so build 16 and several after it are available. Build 15's device pass still matters —
it is the gate on the binary a reviewer sees — but a defect found there is now a rebuild rather
than a crisis.

## After approval

- [ ] Reconfirm production health, support contact and reviewer account before release.
- [ ] Manually release the approved version.
- [ ] Monitor authentication, API errors, crashes/freezes, notification delivery, moderation
  reports, account deletion and support mail during the first days.
- [ ] Keep a rollback/response plan; App Store release cannot instantly replace an installed
  broken binary.
- [ ] Triage findings into server/web fixes, OTA-eligible JavaScript fixes only if an updates
  pipeline is deliberately added, and native changes requiring the next App Store version.
- [ ] **Open `APP_STORE_URL` once the app is public and confirm it lands on Calvin Ballers.**
  Set in Vercel 2026-09-11 as `https://apps.apple.com/app/id6802320742`. **It cannot resolve before
  release**, so today's only check is that the number matches the **Apple ID** on App Information.
  **CV-181's blocking screen is the one screen with no way out** — the app will not open a malformed
  URL, but it cannot tell a well-formed one that 404s from a working one.

## Apple references checked 2026-08-22

- App Review Guidelines: https://developer.apple.com/app-store/review/guidelines/
- Submit an app: https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app
- App Privacy: https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy
- Platform version information: https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information
- Screenshots: https://developer.apple.com/help/app-store-connect/manage-app-information/upload-app-previews-and-screenshots
