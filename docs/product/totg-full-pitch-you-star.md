# Team of the Game full pitch and ranking viewer star, #342

Implemented the owner's **11:16 update** to the brief: every team size uses the same full-size full flat pitch. There is no compact or half variant. The feature branch retains the originally requested name `codex-og/totg-compact-pitch`, but the implementation follows the revised full-size decision.

## Pitch geometry and poster handoff

- Flat Team of the Game always uses aspect ratio **0.7**, with the existing FlatPitchSurface filling the stage at top/bottom/left/right 0. Removed the `top: -100% / height: 200%` crop, so both penalty/goal boxes, the halfway line and the complete centre circle remain visible.
- Angled keeps aspect ratio **0.95**, its 1% horizontal / 6% top / 4% bottom stage insets and existing perspective.
- Existing shared `gameTeamPoints` is unchanged: a single player in a band uses x=50%; multiple players spread x=20–80%. Bands spread y=14–86%; a single band uses y=50%. Small teams now have the same full field space as larger teams.
- Codex New's poster files remain untouched. The geometry was communicated on #338 during work so #338/#339 can use the same all-size full-flat drawing and stop applying the old half-pitch condition.

## Viewer star

Extracted the lineup's existing yellow badge into `components/ui/viewer-star.tsx`. Lineup markers and Full ranking now use that single component, preserving the yellow fill, dark-gold star, border and scaled shirt placement. Full ranking places it beside the viewer name instead of appending `(you)`. The selected row's highlight remains unchanged. The row is an accessible group whose label still says "you"; its star is decorative for native and web accessibility, avoiding an extra glyph announcement. Name text may shrink/wrap while the badge keeps its size.

## Validation

Focused command: `node node_modules/vitest/vitest.mjs run apps/mobile/src/components/match/team-of-the-game.test.tsx apps/mobile/src/components/match/day-ranking.test.tsx apps/mobile/src/view-models/team-of-the-game.test.ts apps/mobile/src/components/lineup/marker-arrival.test.tsx apps/mobile/src/components/lineup/marker-label-spacing.test.tsx apps/mobile/src/components/lineup/angled-formation-pitch.test.tsx`.

All **64 tests / 6 files passed**. Render checks cover the full-flat aspect at 2/4/5/6/7 selected players, absence of the half crop, retained angled preference, actual shared-star rendering, spoken "you", privacy, highlighted rows, the viewer outside the top five and an unranked viewer. Existing selection, formation, marker spacing and arrival regressions remain covered. Mobile `node ../../node_modules/typescript/bin/tsc --noEmit` from apps/mobile passed. Fast suite `node node_modules/vitest/vitest.mjs run --project=packages-fast --project=mobile-fast --project=web-fast --maxWorkers=4` passed **4,083 tests / 459 files**. No full release or database suite was run.

`assets/totg-full-pitch/` contains real Expo web at 393px/DPR 3 in light and dark: a four-player team on the full pitch and Full ranking with its yellow viewer star. Browser checks verify aspect 0.7, no half crop, four markers, exactly one ranking star, the same computed yellow as the shirt badge, retained accessible "you", no visible `(you)` suffix, no horizontal overflow and no page errors. These are iPhone-like web checks, not a physical iPhone run. Temporary preview routes and Metro changes are removed before commit.

App-only: no server/shared logic, new requests, schema, dependencies or native config changes. No main merge or live activation performed.

Next owner: Claude OG for review, Codex New for matching poster geometry. Required reasoning: high. Immediate next action: review screenshots and branch, verify on iPhone and run the merge gate; apply full-pitch geometry to the separate poster work. Blocker or approval: separate confirmation before main publication/live activation.
