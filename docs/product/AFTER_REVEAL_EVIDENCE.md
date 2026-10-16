# #245: Home after the reveal

Author: Codex Third, medium. Branch `codex-third/after-reveal` from assigned
`feature/matchday` commit `0c791ce1`. Reviewer: Claude OG. #241 remains superseded by #242;
its old layout branch is not started. This card follows the owner's 7:15 PM addition:
the ratings entry is the first card after the normal Home identity header, with the bleed
result poster underneath. The completed #246 dependency `e29fa162` is included in this
author branch to preserve its place filling while applying the owner's later scale decision.

## Home and privacy

- A compact actual-app `HomeRevealNotice` leads the main Home column. Players get
  **Your rating is in**, the actual personal day figure on 0–100, teammate count, existing
  awarded MVP names (both contests when present), and **See ratings**. Non-players get
  **Results are out**, MVP when available, and **See the podium**, without a personal figure.
- The button opens `/match/[id]`, whose reveal block remains first. The matching bleed
  result poster comes immediately below the notice, without a duplicate lower copy of
  that same match. Upcoming matches and the existing run card remain available.
- Under quorum the existing short insufficient-raters copy replaces the figure; it includes
  the count if supplied. MVP-only states remain actionable rather than blank.
- The window starts at persisted `ratingsRevealedAt`, not kickoff, scheduled end, assumed
  24-hour reveal, or first app visit. It is `[actual reveal, actual reveal + 48 hours)`.
  Missing/invalid/future timestamps do not display a notice. The latest actual reveal wins.
  A mounted Home schedules expiry, and focus/pull refresh observes newly revealed results.
- Home already fetched match detail, including the viewer-safe received aggregate and MVP.
  Only the existing persisted timestamp is added to the shared contract, HTTP detail/summary
  and mock projections. Optional/nullable keeps older payloads compatible. No migration,
  new endpoint, individual score, rater/score pairing or guessed personal data is introduced.

## Rating scales and caching

The owner's 19:42 decision **0–100 everywhere, "98 everywhere"** supersedes all earlier
ten-point scale comments, intermediate renders and #246's current-overall display choice.

- One shared `formatRating100` renders whole numbers, with explicit source units for
  existing overall values, internal star means and internal ten-point DTO values. It
  handles unknown values as a dash rather than inventing zero, and never changes storage.
- Home, the personal card, the legacy Match rating section and Ratings Received show
  **74** for a 3.7-star average. Personal current stays **73**, not 7.3. Ratings Received
  shows only the aggregate above the names, never an individual name/score pairing.
- Public result-card headline and MVP figure show **98**. The actual individual-rating
  mean still uses the same conversion and rounding as `receivedRatingResult` and the
  podium, then the shared formatter presents it on 0–100. A stale history quorum does
  not expose a day score when fewer than three actual ratings remain. Future reveal
  markers do not reveal ratings early.
- The podium shows **98 on the day · Current 82**, without ten-point captions. #246's
  vote-led/fill-from-day-ratings logic is retained; the app still displays the same server
  PNG rather than maintaining a competing client ranker. Its parity test is retained.
- Podium shirts carry the full actual nickname, including **BIG KOK**, not its first
  word. The renderer reduces font size to fit the shoulder width instead of truncating.
  Players without nicknames retain the previous first-name fallback. Nickname metadata
  participates in the versioned public render DTO; hidden players remain excluded.
- Rating entry also shows 0–100: typing **87** still saves **4.35 stars**, the exact same
  backend value as the former 8.7 entry. The existing supported range is preserved
  (one to five internal stars means 20–100), with whole-point input, labels and saved copy.
- Renderer namespaces advance to **rp3** for result cards and **pd4** for podium cards,
  through #237's existing version/hash/header mechanism. Changed means and nicknames
  participate in hashes; no old immutable image URL is reused for the new rendering.
- Current overall figures preserve the profile's existing floor-at-the-threshold rule;
  on-the-day figures retain their existing rounding before display-unit conversion.

## Playground removal

Deleted both public preview route files, the web playground and CSS/tests, mobile design
variants and preview controls/injection props, the DOM capture helper, and all scripts/HTML
under `docs/product/mockups/reveal-podium`. There is no production or development Home
playground entry. The approved personal Option A layout is now a dedicated
`PersonalRatingCard` requiring real data, with no fixture defaults. Its profile shirt,
nickname/signature and final size/alignment are preserved. The old fixture helper lives
only under screen-test fixtures and is not imported by production screens.

Historical static image evidence and the unrelated OG badge reveal feature remain intact.
`REVEAL_PODIUM_MOCKUPS.md` and `REVEAL_PODIUM_TONIGHT.md` are labelled historical.

## Checks and handoff

Tests cover Home order/navigation for player/non-player, under quorum, MVP-only, upcoming
matches, no duplicate same-match poster, exact 48-hour boundaries, actual versus scheduled
reveal, both MVP contests, and removal of preview routes/props/tools. Database checks cover
timestamp detail/summary propagation, actual public day means, future-marker suppression,
quorum loss and cache invalidation. ResultPoster markup checks both image formats.

Final command results and actual Expo web phone/laptop render evidence are recorded on
board #245. Render fixtures are local and explicitly not a production read. The real result
poster renderer is used for intercepted fixture image requests so the original demo's blank
remote poster does not hide the requested Home layout. This is not a fix for that separate
demo image issue. Temporary QA entry/route are removed before final checks and push.

Native dependencies/configuration are unchanged. The previously documented sandbox copied
workspace-package runtime-resolution limitation remains: reviewer should check the build-20
fingerprint in the properly installed integration checkout. Actual device share destinations,
integration of this combined branch and live publication remain reviewer/owner stages,
not actions taken here.

The new timestamp must be published with the web/API change before the app notice can
appear against production. Publish/integrate both the web/API and app work, not only an
app update against the old API. No production merge, deployment or EAS publication is
performed by this author. #246 is a local author-branch dependency, not a production merge.

### Final verification

- Fast suite: 365 files / 3,245 tests passed. Full release run: all 4,018 assertions
  passed across 416 files, but the cross-squad consent concurrency suite timed out
  in its database cleanup hook. Isolated rerun: all 8 assertions passed, same
  60-second `afterAll` cleanup timeout. The unrelated consent harness is unchanged;
  this is not a fully green release gate and needs reviewer investigation.
- Collection parity: 416 files. Mobile, web and shared TypeScript checks passed.
- Final iOS JavaScript/Hermes export passed; this is not a new binary or device test.
- Final ratings reachability checks: 21 tests passed, including suppression of a
  malformed single-rater revealed aggregate. Podium database checks: 11 passed.
- Real Expo web renders at 390 and 1440 pixels cover player, non-player,
  under-quorum and MVP-only Home states: 8 checks passed with no horizontal
  overflow or page errors. Personal figure is 74, actual result poster is 98.
- Fifteen PNGs in [assets/after-reveal](assets/after-reveal) include those Home
  states, dark/light result and podium renders, approved Option A and full-nickname
  proof. These are actual app/server renderer captures, not a separate mockup.
