# Smoother angled pitch — #336

The pitch still uses Views and the existing `angledPoint` perspective. Adaptive subdivision measures projected chords (maximum 3 points) and midpoint error (maximum 0.15 points), so larger curves get more detail while tiny corners use fewer Views. Penalty arc limits now come from the exact circle/box intersection instead of dropping the end segments with a filter.

Round-ended strokes overlap by one stroke width, without extra joint Views. Their opaque colours match the old translucent paint over each turf, preventing brighter beads where segments overlap. Thickness is uniform and rounded to physical pixels (4 physical pixels at DPR 3). Stage size, straight-line endpoints and spot positions also use PixelRatio. Curve coordinates stay continuous for antialiasing; rounding every curve vertex or separately rounding each rotated rectangle's origin introduced visible stair steps during validation. The chord centre stays on its projection. Markers, drop bands and formation geometry are unchanged.

## View budget at 393px / DPR 3

The real stage measures 353.78125 × 285.671875 logical pixels; paint uses its nearest physical-pixel size. Counts are the native paint Views represented by Expo web DOM children, excluding the outer surface wrapper and unchanged formation markers.

| Paint | Before | After |
|---|---:|---:|
| Straight lines | 17 | 17 |
| Centre circle | 48 | 102 |
| Penalty arcs | 56 | 64 |
| Four corner arcs | 192 | 32 |
| All line Views | 313 | 215 |
| Turf + spot | 2 | 2 |
| Total paint Views | 315 | 217 |

This removes 98 paint Views (31%). A memoized drawing avoids recalculating geometry on unrelated renders. Eight seed spans and at most six subdivisions bound work even for an unexpectedly large stage. Tests cover widths 280/353.78125/700 and verify short chords and a sensible View budget.

## Review and validation

`assets/angled-pitch-smooth/` contains real Expo web before/after captures at 393px, DPR 3, light/dark, plus centre-circle and near penalty-arc crops. The fixture uses the real Screen and AngledFormationPitch with an empty fictional lineup to expose all the paint. It is an iPhone-like web preview, not a physical iOS run. The corresponding validation JSON records stage bounds, actual paint counts, theme colours and browser errors.

Focused command: `node node_modules/vitest/vitest.mjs run apps/mobile/src/view-models/angled-pitch.test.ts apps/mobile/src/view-models/angled-pitch-curves.test.ts apps/mobile/src/components/lineup/angled-formation-pitch.test.tsx apps/mobile/src/components/lineup/angled-pitch-surface.test.tsx` — 44 tests / 4 files passed. It covers perspective/formation regressions, projected ellipse error, adaptive detail, arc/box contact, pixel-aligned stroke dimensions, stable chord centres, uniform round caps and opaque theme paint without extra joints.

Mobile `node node_modules/typescript/bin/tsc --noEmit` from apps/mobile passed. Fast suite `node node_modules/vitest/vitest.mjs run --project=packages-fast --project=mobile-fast --project=web-fast --maxWorkers=4` passed all 4,039 tests / 453 files. The first default-concurrency attempt exhausted memory while Metro was bundling (a worker crash and three image-render failures); stopping the preview and bounding test workers resolved it. No full release or database suite was run.

Temporary preview route and Metro configuration were removed before commit. No dependency, package manifest or app config changes; no database or service changes. Native runtime configuration remains untouched, preserving the existing OTA path.

Next owner: Claude OG. Required reasoning: high. Immediate next action: review the feature branch, screenshots and merge gate, including an iPhone visual check. Blocker or approval: separate confirmation before main merge/publication or live activation.
