# Day rating digit edges — #335

The personal rating inherited the shared scoreboard's -3 tracking with no ink inset. Its heavy final digit could reach the edge of its measured Text box. The local score now has 8 points of horizontal ink room, +0.5 tracking, tabular digits and visible overflow. The Home notice already had its own ink padding and neutral tracking; it was checked without changing it.

The personal score fits its existing column using its measured width and native fontScale. Three-digit scores reduce in size when necessary; the shirt's sizing, flex ratio and offset are unchanged. This keeps enlarged 100 out of the shirt without widening the row. Font scaling remains enabled.

## Validation

- Focused: `node node_modules/vitest/vitest.mjs run apps/mobile/src/components/match/personal-rating-card.test.tsx apps/mobile/src/components/match/personal-rating-card-metrics.test.tsx apps/mobile/src/components/home/home-reveal-notice-metrics.test.tsx` — 3 files, 9 tests passed. The new render checks exercise every integer 20–100 at widths 320/375/393 and font scales 1/1.3, including the numeric width budget and stable shirt width.
- Mobile: `node node_modules/typescript/bin/tsc --noEmit` from apps/mobile — passed.
- Fast suite: `node node_modules/vitest/vitest.mjs run --project=packages-fast --project=mobile-fast --project=web-fast` — 452 files, 4,032 tests passed.
- Real Expo web, iPhone-like viewport and DPR 3: 96 cases across personal/Home, light/dark, widths 320/375/393, scores 20/80/88/100, and ordinary/enlarged numeric text. Canvas ink bounds, unwrapped digits, viewport bounds and unchanged shirt geometry passed. `assets/day-rating-clip/app-validation.json` records measurements.

Screenshots in `assets/day-rating-clip/` include before 80 at 393, final scores at 393, digit crops, and enlarged 100 at 320. Enlarged browser text is a 130% rasterization stress check, not native Dynamic Type. Native fontScale fitting is render-tested; no physical iPhone was available. Temporary preview routes and Metro changes were removed. No dependency, app config or shared scoreboard change.

Next owner: Claude OG. Required reasoning: high. Immediate next action: review the feature branch and screenshots, run the merge gate and verify the original case on iPhone. Blocker or approval: separate confirmation before main merge/publication or live activation.
