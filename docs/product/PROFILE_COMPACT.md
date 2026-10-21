# Compact Profile rows (#341)

Base: current main aefbc02a. Branch: codex-third/profile-compact. Checked 2026-10-21.

## Selected layout

- Narrow Profile puts Account, Feedback and the theme toggle in one header row. The
  compact header fits at 320 pixels, so the fallback below the stats is not used.
- Feedback retains the secondary button treatment and 48-pixel tap height, but uses
  quieter 14-pixel, medium-weight mixed-case text. Account keeps its existing bold label.
  Its accessibility label remains Send feedback; both destinations are unchanged.
- The Always there badge sits directly above the position inside the identity card.
  Non-positive tiers render no badge or reserved wrapper. No separate badge row remains.
- The own narrow identity card uses a 72-pixel avatar and tighter horizontal spacing so
  the badge and handle fit on one line even at 320 pixels. The rating's font size and
  value do not change. Other RatingCrest consumers retain their existing defaults.
- Narrow Profile's vertical gaps are eight pixels. The jersey artwork/size is unchanged.
- Wide Profile keeps its existing feedback card and reliability context rail. Home's
  feedback footer, the Account settings row and the organising Account tab are untouched.

## Actual-app comparison

These are real Expo web builds of the app's components, fonts, themes and fictional demo,
not mockups. Viewports are 393 x 852 and 320 x 852. The existing first-visit Profile tip is
dismissed through its real Got it action in both captures, representing a returning user.
The tip still appears normally for a first-time visitor; it was not removed by this change.

| Width / theme | Before | After |
| --- | --- | --- |
| 393 light | [Before](assets/profile-compact/before-393-light.png) | [After](assets/profile-compact/after-393-light.png) |
| 393 dark | [Before](assets/profile-compact/before-393-dark.png) | [After](assets/profile-compact/after-393-dark.png) |
| 320 light | [Before](assets/profile-compact/before-320-light.png) | [After](assets/profile-compact/after-320-light.png) |
| 320 dark | [Before](assets/profile-compact/before-320-dark.png) | [After](assets/profile-compact/after-320-dark.png) |

At 393 pixels, the stats start 146 pixels earlier. The entire stats row ends at y=810
in light and y=842 in dark, inside the 852-pixel viewport. At 320 pixels it ends at
y=770/light and y=802/dark. The existing app-wide navigation wraps at 320 pixels in
both versions; the revised Profile controls themselves stay on one line without overlap.
The badge and handle each remain a single line. No horizontal page overflow or page
errors occur in the four final browser checks. Account and Feedback navigate correctly.

Raw geometry: assets/profile-compact/before-results.json and after-results.json.
Reproduce with scripts/profile-compact-render.cjs, an existing PLAYWRIGHT_LIBRARY and
PROFILE_PREVIEW_URL (defaults to localhost:8158). PROFILE_CAPTURE_PHASE selects before
or after. Before captures were taken before the source edits on the stated base; do not
label an after-source build as before. No CSS or DOM is rewritten for the screenshots.

## Validation and limits

Focused render/navigation tests pass: 18 tests in four files. They cover the header
destinations and quieter label, wide placement, badge-before-position composition,
all three non-positive tiers, unchanged default consumers, and the unchanged tap height.
All four workspace typechecks pass. Final exact-tree fast gate: 459 files / 4,091 tests
PASS with two workers. All eight before/after screenshots were visually inspected.

This is app-only presentation work, with no new request, dependency, native configuration
or feedback-submission behavior. Intended for owner-controlled over-the-air publication
after review. No native device/simulator was available on this Windows host; browser
viewport measurements are not a claim of physical-device verification. Large text sizes
and first-visit tip visibility can still require scrolling.

No main push, merge, pull-request change, deployment or EAS update was performed.
