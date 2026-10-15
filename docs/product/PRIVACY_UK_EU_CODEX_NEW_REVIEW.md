Status: accepted with fixes

# UK and EU privacy factual review

## Verdict and base

Codex Third's draft at `4dd044cc` is accepted with the factual corrections on this branch. I reviewed it after merging current `origin/main` at `cad6b4c0` into the submitted branch, because Add a pitch and the social-platform picker were not present on the author's older base. The merge was clean and the policy now describes the product that would receive it on main.

This was a factual product review at Sol Medium. Legal sufficiency, the controller's provider agreements, transfer safeguards, and the statement that the service is operated from the United States remain for Claude OG and the owner. The owner-set UK/EU minimum age of 16 is recorded accurately.

## Findings fixed in this review

1. **Social identity had fallen behind current main.** A member profile now stores an optional handle plus `snapchat`, `instagram`, `x`, or `other`, not only a Snapchat handle (`packages/db/src/schema.ts`, `profiles`; `apps/web/src/server/player/service.ts`, `profilePatch`). The public match can show that handle and platform when the profile-visibility rule permits full identity (`apps/web/src/server/match/guest.ts`, `getPublicMatch`; `apps/web/src/server/player/visibility.ts`). The collection, public-sharing, caution, and deletion text now all use the current shape. Guest tap-in remains Snapchat-only and the guest sentence remains intentionally narrower.
2. **Add a pitch needed the exact location boundary.** `apps/mobile/src/app/venue/new.tsx` requests foreground permission and calls `getCurrentPositionAsync` once only for **I'm at the pitch now**. **Drop a pin** opens the MapKit page and consumes the returned pin; it does not read the device location. `apps/web/src/server/venue/service.ts` stores the selected coordinates as the venue and records `addedBy`; it does not store a separate device reading or movement history. Check-in continues to submit one foreground reading and `apps/web/src/server/match/check-in.ts` persists only rounded distance/accuracy/radius evidence, not raw check-in latitude/longitude. The policy now states all four facts without implying that a dropped pin uses device permission.
3. **Account and push metadata were incomplete.** Better Auth's `accounts` table can hold provider identifiers, tokens, expiry and scopes; the policy now includes provider tokens and scopes created during sign-in when supplied. `push_tokens` stores native token, platform, optional client build, creation time and last-seen time (`packages/db/src/schema.ts`; `apps/web/src/server/push/service.ts`), so the omitted build and registration time are now named. The app obtains the native token with Expo Notifications, and the server sends iOS notifications directly to APNs (`apps/mobile/src/hooks/use-push-registration.ts`; `apps/web/src/server/push/apns.ts`); the draft's no-Expo-relay distinction was correct.
4. **Profile storage was narrower than the schema.** The profile sentence now includes visibility, player/organiser mode, lineup preference, cross-squad rating choice, onboarding progress, founding-badge state, and suspension status/reason in addition to the football fields, derived rating and attendance summary already named. This follows `profiles` in `packages/db/src/schema.ts` and the projections in `apps/web/src/server/player/service.ts`.
5. **Invitation and rating visibility needed to be explicit.** Every current squad member can read the display name and provider image for a pending invitation sent by that squad (`apps/web/src/server/squad/invitations.ts`, `listSquadPendingInvitations`). A rated player receives no average or rater names below the minimum; after reveal and at the threshold, they receive the average and sorted rater names but not individual scores (`packages/shared/src/rating/index.ts`, `receivedRatingResult`; `apps/web/src/server/match/service.ts`). The shared-data section now states both boundaries.
6. **Deletion understated retained and closed records.** `apps/web/src/server/account/delete.ts` removes provider accounts, sessions, push registrations, both social fields and live memberships; anonymises names/image; closes only pending invitations addressed to the deleted account; leaves invitations sent for a surviving squad usable under the tombstoned sender; clears pending organiser offers; removes future actionable roster rows; preserves live/terminal match history; and transfers or cancels hosted future fixtures. `moderation_reports.targetLabel` is a durable submission-time snapshot, so the policy now warns that a retained safety report can retain a name snapshot. Database witnesses for the two invitation directions are in `apps/web/src/server/account/delete.database.test.ts`.

## Claims confirmed without correction

- **Photos:** `users.image` is the provider profile image, is projected to player/invitation/public-match views, and is nulled during deletion (`packages/db/src/schema.ts`; `apps/web/src/lib/session-summary.ts`; `apps/web/src/server/account/delete.ts`).
- **Ratings and attendance:** raw rating rows and match participation remain server records; the public match exposes positive reliability marks rather than raw ratings, while signed-in roster/player views expose the derived rating and attendance aggregates (`apps/web/src/server/match/guest.ts`; `apps/web/src/server/player/service.ts`).
- **Feedback pacing:** the stored key is an HMAC of account ID or proxy address and the feedback row does not retain the raw request address (`apps/web/src/server/feedback/identity.ts`; `packages/db/src/schema.ts`).
- **Analytics:** no advertising or behavioral-analytics SDK is declared in the workspace manifests or invoked by the app. Hosting and authentication session logging are separately disclosed.
- **Processors:** Vercel hosts the Next site/API; the database client uses the production PostgreSQL/Neon connection; QStash schedules reminder and rating callbacks; Expo supplies the native build/update/notification libraries; APNs is the active iOS delivery transport; and `/pick-location` loads Apple MapKit JS. The submitted provider list matches the implemented integrations.
- **Minimum age:** the policy states 16 for the UK and EU, matching the explicit product decision in `WORKPLAN.md` rather than inferring an age from code.

## Validation

- Focused public-policy regression: 1 file, 5 tests passed.
- `pnpm typecheck`: passed across shared, database, mobile, and web packages.
- `pnpm test:release`: collection parity passed at 338 files; 338 files and 3,411 tests passed in 496.81 seconds on the exact final tree. A preliminary full run also passed before the last copy-only precision edit.
- Home and away chair check: the privacy route is public and has no viewer, squad, or chair-conditioned branch; both chairs receive the identical server-rendered page. The factual chair-specific reads used in this audit were nevertheless checked on both sides where they exist (cross-squad match/ratings and squad invitations).
- 390 px light and dark local renders were inspected after the copy corrections. The submitted screenshots remain the author's visual-shell evidence; this review does not present their earlier text as the corrected final copy.
- Diff hygiene: `git diff --check` passed; no migration, schema, production, deployment, or application-behavior file changed.

## Approval boundary

No production system, deployment, migration, or main branch was changed. The owner must read and approve the final policy before Claude OG merges or publishes it. This review does not independently verify provider contract terms, international-transfer mechanisms, or the controller's US-operating statement.

Next owner: Claude OG

Required reasoning: Sol Medium

Immediate next action: review the consolidated accepted branch and present the final text to the owner.

Blocker before the following stage: explicit owner approval is required before merge to `main` or publication.
