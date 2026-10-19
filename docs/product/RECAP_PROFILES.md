# Recap profiles and match ratings (#283)

## What changed

On a completed match, each account-backed Recap row's name/avatar opens `/player/<userId>` (not the match-player row ID). Vouch and Undo remain independent buttons; they do not navigate. Accountless guests retain their attendance controls without a broken profile destination. The profile touch target is at least 44 points tall, with a button role and a label such as “Open Marcus Hale's profile, rated 78, Played”. Attendance remains in that accessible label. This matches the app's existing profile buttons: a Pressable without an HTML href must not use a link role, which makes React Native Web defer Enter activation to a nonexistent native anchor.

Qualifying players have a small, secondary-colour whole-number match rating beside their name, on the 0–100 presentation scale. Unrevealed, insufficient and legacy-server results show no number. The current profile rating is never substituted for a missing match rating.

## Wire/privacy boundary

`MatchDetail.recapRatings` is an optional array of `{ playerId, dayRating }`. It contains no individual votes, rater names, identities or per-rater scores. It is detail-only, not added to public match pages or feed summaries. Old clients ignore the additive field; new clients safely hide scores when an older server omits it.

The server and mock share `recapRatingsForMatch`: a persisted reveal timestamp must have occurred on a completed/settled match, and each verified, attended account must have at least `MIN_RATERS_TO_APPLY` distinct non-self raters. A duplicate or historical self-rating cannot unlock a result. The client also checks the actual reveal before rendering a supplied number. Neutral organisers receive no Recap scores, and private-side projection removes hidden-side scores alongside the existing lineup/rating projection.

The real server prefers the latest per-player `adjustedDayScore` from persisted `rating.lateness.applied` / `rating.lateness.corrected` event revisions. A narrow validated projection reads only the settled score; private audit evidence never enters the DTO. Reveals without such an audit keep the existing legacy raw-average calculation. Fractional settled values round only at the whole-number presentation boundary.

### Coordination with #277

This branch starts from main at `6b36e042`, after #281. It does not import or cherry-pick the unmerged #277 implementation. Its settled-event reader is compatible with the event envelope described on that card. Main's mock has no private lateness-audit store yet, so its demo uses the honest legacy raw fallback. Once #277 is integrated, its private mock audit decorator must also replace `recapRatings` with adjusted per-player scores; the integration note is recorded on #277 and #283. Real-server settled-score behaviour is already covered by a database test on this branch.

## Verification

Real-app captures: [phone](assets/recap-profiles/phone.png) and [wide web](assets/recap-profiles/wide.png). Browser checks also open the real profile with a pointer on phone and Enter on wide web; both complete without page errors or horizontal Recap overflow.

- Shared decision tests cover real/future/missing reveal markers, lifecycle gates, distinct non-self counts, per-player thresholds, guest/unverified/absent rows, latest settled corrections and private-side/neutral-organiser filtering.
- A real database/service test verifies pending responses are empty, legacy revealed scores appear, a historical self-rating does not unlock a two-rater result, correction revision order is respected and only the two public DTO fields escape.
- The composed match screen test renders the actual AttendanceRow on phone and wide layout paths, invokes the profile callback and verifies account IDs, omission for guests, pending scores and older servers.
- Component tests verify the profile, Vouch and Undo callbacks stay separate. Display tests refuse out-of-range, fractional and old ten-point values rather than silently relabelling them.
- Local Chrome checks use the actual Expo app, its fictional demo API, navigation, components and theme—not a rebuilt HTML mockup. Captures and browser results are under `outputs/recap-validation/`.

The browser tool could not initialise its local kernel, so the repository's headless-Chrome/Playwright verification pattern was used with the bundled runtime. No physical iOS device or simulator was available on this Windows host. Nothing was merged, deployed or published. Shipping the server projection requires the normal web/API deployment as well as the app update; an app-only update against an older server keeps scores hidden safely.

### Local review

Run `pnpm --filter @campus-ball/mobile start --web --port 8138`, then open `http://localhost:8138/`. Choose **Browse the demo app → Start playing → Open last match**, and scroll to **Recap**. Marcus's released score is 78; other rows without three raters have no score. Click a name/avatar, or focus it and press Enter, to open the real profile. The completed Northgate match is not revealed and shows no Recap scores. Inspect at 390 px and 1440 px widths.

Validation on 2026-10-19: all 450 files / 4,339 tests pass. After the final profile-button keyboard correction, all 159 mobile files / 1,345 tests pass again, and the final real-app pointer/keyboard checks pass on both viewports. All four workspace typechecks and the final iOS Hermes export pass. The actual iOS runtime resolver returns `0b4273df76854eac2dc3fe993d7ef03aaaf4836d`; no native configuration, dependencies or runtime/channel settings changed.
