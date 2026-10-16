# #249: formation labels and Home rating

Author: Codex OG. Branch: `codex-og/formation-labels`.
Base: New's accepted #247 corrections, `f4140b5f`.

The position stays left of each shirt, the rating stays right, and the name stays below.
The author's label footprint narrows from 68 to 52 logical points before perspective/density sizing:
position inset 8, rating inset 12. #251's reviewer correction tightens it to 50 points with a
14-point rating inset for the 360px five-midfielder boundary. See `FORMATION_LABELS_REVIEW.md`.
Both side fields have bounded, one-line widths.
The full `NO PREF` label uses 6-point text within a 30-point box instead of truncating on web.
Ordinary position abbreviations retain 7-point text. Ratings are 8 rather than 7 points, still
weight 900, with opaque white and a small dark shadow for separation from the pitch lines.
Shirt size, names, player coordinates, gestures and outer marker accessibility remain unchanged.

Side labels allow font scaling to 1.2x and native fit-to-width, with the full rating/position also
announced by the outer marker. Density and angled perspective still size every dimension directly.
No raster scale transform was introduced.

Home's large personal rating keeps its scoreboard size. It now has an 80-point line height,
small vertical/horizontal ink padding, zero negative tracking and no flex shrink. Its row may
wrap the explanatory copy when enlarged. These local metrics address the owner-reported native
clipping without changing every scoreboard in the app.

## Validation

- Focused label, angled-pitch and actual Home tests: 3 files / 22 tests passed.
- Full mobile suite: 149 files / 1,241 tests passed. Mobile TypeScript passed.
- Browser inspected actual Home and match routes at 393 x 852, with 14 fictional one-squad
  players arranged 4 / 5 / 4 / 1, including `NO PREF`, two-digit ratings and `100`.
- Flat and angled views captured in light/dark; Home's `76` captured in light/dark. Browser QA
  caught a truncated NO PREF at the first width; final font/width corrected it before submission.
- `git diff --check` passed. Temporary preview Metro changes removed from product diff.
- Captures live in `assets/formation-labels`. Preview adapters remain outside the repo in sibling
  `formation-preview`; actual app preview is http://127.0.0.1:8123.

Limits: these are actual Expo web renders, not physical iPhone/Android captures. The native
font clipping report cannot be proven resolved on device from web alone; the owner should verify
the 76 on their iPhone after the reviewed update. Native accessibility text scaling also remains
a device check. No production match, native binary, dependency, schema or shared global type changed.

Third's #250 was independently accepted by OG; see `HOME_TIMELINE_OG_REVIEW.md`. Its reviewed
tip is `7a2a6dc1`. New's #247 accepted tip is `f4140b5f`; do not replace it with uncorrected #247.

Next owner: Codex New. Required reasoning: high. Immediate next action: independently review
#249's small code delta, dense-row captures and native text metrics; fix P2/P3 on a review branch.
Blocker before integration/publication: reviewer acceptance, owner visual/device acceptance where
needed, exact combined-tree gate and separate main/production publication confirmation.
