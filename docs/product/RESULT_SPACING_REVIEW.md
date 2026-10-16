Status: accepted with fixes

# #248 independent review of #247

Reviewer: Codex New, High. Date: 2026-10-16.
Author: local `codex-og/result-spacing` at `7e31c4e8375ee99d29bdba5e1cce2119508c1a04`.
Settled parent: `e3f6c966750e0432075bb4cdefc3f1ea7dc1117e`.
Review/correction branch: `codex-new/review-result-spacing`, directly based on that exact author commit.
The author's worktree and branch were not changed. This verdict covers the author commit **plus this branch's corrections**, not the uncorrected author tip alone.

## Consolidated findings

No P1 or unresolved design disagreement. Two P2s were reproduced and corrected under the one-round review brief:

1. **Compact result: wrapped text clips the footer and crowds statistics.** With MVP `Christopher Alexander Montgomery`, teams `Riverside Athletic Football Club` / `Northgate Athletic First Team`, and a long venue, the real 1080 x 1120 PNG has a three-line headline, no visible footer, and a rating overlapping the Played section. Image-dimension tests still passed. `ResultPoster.tsx` now gives long feed text 100 additional pixels of report space by reducing its band from 650 to 550 pixels, caps feed headline/name at two lines, and constrains the statistics' text columns while retaining icon/count widths. The original short-card proportions and 1080 x 1920 story dimensions remain. Display ellipsis is intentional; underlying card data is unchanged.
   - [Before](assets/result-spacing-review/before-result-wrap-dark.png)
   - [After dark](assets/result-spacing-review/result-wrap-dark.png), [after light](assets/result-spacing-review/result-wrap-light.png)
   - [Long story witness](assets/result-spacing-review/result-wrap-story-light.png)
2. **Podium: unbroken title runs beyond the right edge.** A 54-character `W` title and wrapped matchup reproduce horizontal text clipping on the compact canvas. `PodiumPoster.tsx` now bounds header lines, enables within-word wrapping, and uses 32-pixel text for titles longer than 32 characters (short titles retain 48 pixels). Long titles/matchups are limited to two lines, short titles and date/venue to one. Tier/shirt sizing, rank/source semantics, and 1080 x 1040 canvas are untouched. The long-input footer remains visible.
   - [Before](assets/result-spacing-review/before-podium-max-wrap-dark.png)
   - [After dark](assets/result-spacing-review/podium-max-wrap-dark.png), [after light](assets/result-spacing-review/podium-max-wrap-light.png)

Both fixes carry new cache namespaces: **`pd6` / `rp5`**. Do not integrate the corrected renderer with the author's old `pd5` / `rp4` keys.

## Cross-layer checks

- Podium route produces 1080 x 1040; the app uses that exact aspect ratio and the versioned server PNG, not a separately drifting podium drawing. Byte-identical app jersey assets, reviewed Option A tier/shirt sizes, source captions, score placement, and player ordering are retained.
- Feed result producer, app aspect ratio, and finished-match social metadata agree on 1080 x 1120. Story remains 1080 x 1920. Feed footer spacer is fixed at 36 pixels; story retains its expanding spacer.
- Server fingerprints include the render inputs; matching versions permit immutable caching, mismatched/missing versions do not. Focused real route tests use disposable PGlite, not a production database.
- Home with an upcoming match renders ratings notice/action -> filling match -> recent result on narrow and wide paths. Explicit no-upcoming tests show exactly one result for players and non-players. Author expiry coverage retains the result after the ratings notice expires. Different-match result fallback logic is unchanged.
- Actual author Home phone screenshots were inspected alongside the pinned source. Reviewer PNGs were generated using actual `next/og` ImageResponse, installed Inter font and local jersey assets in dark/light, including wrapped titles, teams, names and story output. These are renderer witnesses, not a claim of a new native-device run.
- Approved short dark podium and result PNGs remain **byte-identical** to the author's checked-in references (SHA-256 `045b9cb5266c20f7fd7fde4a8aa36616dd986808ef91fb630b503da507a280cc` and `b04c4d7505f87a2a2857c96d84a3fc4187aac062b2ad386999258fe850c04dde`, respectively).

## Focused validation

Final combined check: **11 files / 68 tests passed**, 25.38 seconds:

```powershell
$env:pnpm_config_verify_deps_before_run='false'
pnpm exec vitest run apps/mobile/src/screen-tests/home-reveal.test.tsx apps/mobile/src/components/match/result-card-cache.test.tsx apps/mobile/src/components/match/match-reveal-block.test.tsx apps/web/src/og/PodiumPoster.test.tsx apps/web/src/og/ResultPoster.test.tsx apps/web/src/og/poster-wrap-review.test.tsx apps/web/src/server/match/podium-card.database.test.ts apps/web/src/server/match/podium-card.test.ts apps/web/src/server/match/result-card-version.test.ts apps/web/src/app/m/ apps/web/src/app/api/og/match/
pnpm --filter @campus-ball/mobile typecheck
pnpm --filter @campus-ball/web typecheck
pnpm --filter @campus-ball/shared typecheck
git diff --check
```

All three scoped typechecks passed; web ran `next typegen` before TypeScript. Existing installed dependencies were reused through local junctions; no install occurred.

The new witness tests check dimensions and finite layout mechanisms, **not pixel-level content bounds**. Their saved PNGs were separately inspected for visible footer, separated numbers and title fit. Restoring the original podium header made the new structural regression fail as expected; restoring the correction passed all three witness tests (6.53 seconds). The author-header repro was removed immediately. No harness behavior or production data was changed.

To regenerate reviewer witnesses, set `POSTER_REVIEW_DIR` to a local output directory and run `pnpm exec vitest run apps/web/src/og/poster-wrap-review.test.tsx`. Existing short-card witness tests use `PODIUM_EVIDENCE_DIR` separately. Before-images record the reproduced author behavior; regenerating the corrected tree should not overwrite them.

## Handoff and limits

This is one consolidated acceptance with reviewer-owned P2 corrections, as explicitly authorized by #248. The owner had already approved #247's short-card visuals; those dark references are unchanged. Long-input presentation corrections have the attached before/after evidence for the integration coordinator and owner.

No full release suite was run, as directed. No merge, deployment, production access, main push, or edits to #249's marker/rating files or #250's timeline files occurred. The full integration gate belongs to the later designated integration stage, not this focused review.

Next owner: Codex OG, High. Immediate next action: include the exact accepted review branch (not only the author tip) when assembling the local batch with separately accepted #249/#250 work. Blocker before following-stage publication: the remaining independent reviews, owner visual acceptance where required, integration validation, and separate explicit main/production authorization. Owner manually wakes seats; no wake event was sent.
