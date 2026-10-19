# #282 — bench below the lineup

Author: Codex New. Base: `origin/main` at `3fdd95ee`.
Branch: `codex-new/bench-below-lineup`. Reviewer: Claude OG, medium reasoning.

## Behavior

- Removed the duplicate on-pitch player cards/position lists. Compact team count
  and rating summaries remain; the bench is the first section after the pitch.
- The bench is a measured drop target, including when empty. Drop a shirt there,
  or select its shirt and tap Bench. Removing a middle player renumbers the row
  so the server can accept Save.
- Tap a substitute then a shirt, or drag the substitute onto that shirt, to swap
  into its exact team/slot. The outgoing player returns to the bench. Hovering a
  shirt highlights the substitution target rather than promising an extra slot.
- Pitch zones still support position/order changes. Adding beyond the match
  maximum explains that the pitch is full and asks for a substitution. Ordinary
  balance rules and fixed-squad side permissions are unchanged.
- One-side editing now follows the device's saved angled/flat preference. Flat
  one-side shirts, drop bands and hover previews share the full-pitch projection;
  changing projection does not change assignments or save eligibility.
- Interactive pitches are capped at 400 px wide and compacted in flat mode so
  the nearby bench is within drag range. Read-only pitch proportions are unchanged.
- Read-only match benches show individual named chips and expose Manage bench /
  substitutions only to existing lineup editors while the lineup is open.
  Both pitch variants and their bench receive `visibleLineupPlayers`, fixing the
  ordinary-match bench disappearing when roster rows have null squad IDs.

## Pickup contract

The shared gesture for shirts and bench cards now uses a **120 ms hold** (was
220 ms), with the existing **4-point movement threshold**. Short taps continue to
select. The lifted card is 164 px wide, centered horizontally on the finger and
64 px above it, with a shadow, outlined target and faded source. The existing
AppState/stray-touch cancellation and generation guard remain in place.

## Verification

- Final fast suite: **392 files / 3,477 tests passed**. All four workspace
  typechecks passed. Collection parity: **445 files**, no missing tests.
- Added regression tests for contiguous slots after benching, exact-slot
  substitutions, flat one-side projection/bands, editor permissions, removal of
  duplicate cards, ordinary visible-roster/bench parity, and pickup/tap cleanup.
- Shared generator regression: **13 confirmed players, five-a-side -> 10 on the
  pitch (5 per team), 3 benched**. Generation already implements overflow; this
  change preserves that behavior rather than adding a second generator.
- Database-backed existing lineup integration: overflow confirmation stays
  benched and a substitution saves successfully: **1 passed / 19 filtered out**.
- Chromium: **12 scenarios passed**, 393 x 852 and 1366 x 900; light/dark;
  angled, flat one-side, and ordinary two-team views. Each used 13 players
  (5 + 8 for a one-side maximum of 5, or 10 + 3 for ordinary five-a-side).
  Verified full-pitch refusal, short touchscreen tap substitution, touchscreen
  pitch -> bench -> vacated pitch zone, bench -> occupied shirt substitution,
  exact saved assignments, contiguous ordinals, and no page errors. Pickup used
  a 160 ms test hold; preview coordinates matched the configured finger offset
  within 2 px. Also exercised mouse drag-to-bench.
- These are the actual mobile editor, Screen layout, pitch, bench and Gesture
  Handler web implementation, with fixture match/save/router/theme/image adapters.
  Save payload capture is not an authenticated HTTP roundtrip; the separate
  database integration test covers persisted overflow/substitution behavior.
  Local browser runner: sibling `bench-preview/matrix.cjs` in the author workspace.

Screenshots (real editor with fixture data):

- [Phone: ordinary 13-player overflow](assets/bench-below-lineup/393-dark-both.png)
- [Phone: angled one-side bench](assets/bench-below-lineup/393-dark-angled.png)
- [Phone: flat/light one-side bench](assets/bench-below-lineup/393-light-flat.png)
- [Laptop: angled/light](assets/bench-below-lineup/1366-light-angled.png)
- [Touch pickup and highlighted swap destination](assets/bench-below-lineup/touch-lifted.png)

## #273 integration and limits

Claude New owns finished-match attendee eligibility and day-of arrival/addition
projection. No in-progress branch was cherry-picked. This branch deliberately
does not invent a second attendance policy. Apply #273's projection upstream of
both pitch and bench: `visibleLineupPlayers` for the match screen and
`editablePlayers`/`initialAssignments` for the editor. New eligible rows without
slots naturally join the same bench. Review the combined tree with a completed
match, an absent confirmed player, a vouched attendee and a day-of addition.

No schema change, deployment, EAS update, production database mutation, main push,
or pull-request-state change. No physical iOS/Android device test or production
authentication test. Browser touch emulation is not native gesture validation.

Next owner: Claude OG. Reasoning: medium. Review the branch and coordinate #273
before integration. Owner approval is required before main publication or EAS /
deployment; native phone validation remains a release-stage check.
