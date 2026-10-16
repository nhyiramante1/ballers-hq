Status: accepted with fixes

# #251 independent review of #249

Reviewer: Codex New, High, 2026-10-16. Author: Codex OG.
Exact author commit: `6d4ff481`, directly based on settled accepted #247 tip `f4140b5f`.
Independent branch: `codex-new/review-formation-labels`. Acceptance covers the author commit
plus this branch's reviewer correction; the author branch/worktree was not edited.

## Consolidated verdict

No P1 or design disagreement. One narrow-phone P2 was corrected under the one-round review rule:

At **360px**, the 14-player one-squad fixture's five-midfielder angled row has adjacent rating/position
bounds overlapping by about **0.14 CSS pixels**. Flat view leaves only 0.91px. The author's supplied
393px captures do not expose this edge: their gaps are 4.70px angled and 6.86px flat.

The reviewer moves the rating inset from **12 to 14 logical points**, narrowing the total label
footprint from 52 to 50. Nothing else in the production correction changes: rating remains right,
position left, name below; font size, widths, fit/scaling settings, contrast, shirt, coordinates,
projection, gestures, and outer accessibility are retained.

The new exact row-geometry regression uses the existing shared coordinate/projection functions,
360px screen and Section padding, 1% angled-stage insets, and the actual component label styles.
It fails against the author inset (flat gap 0.92, angled gap -0.115) and passes after correction with
more than 1px separation. Density/perspective cases, all four position abbreviations and the complete
outer accessibility announcement are also checked. These tests guard geometry, not native glyph rasterisation.

## Visual and runtime evidence

- Inspected all six author captures in `assets/formation-labels`: flat/angled and Home, light/dark.
- Independently entered the actual local Expo fictional-data preview at port 8123 and inspected
  Home and match pitch at **360 / 393 / 430 x 852**, dark theme. A fresh session initially remained
  at entry while auth was pending. Browser interception supplied an unauthenticated auth response;
  all external browser requests were blocked for the successful fixture checks. Only guest/demo mode
  and local pitch view preferences were changed.
- Home's 76 is still **64px**, line-height **80px**, padding **2px 4px**, and has no horizontal text
  overflow at those widths. No font-size reduction or shared `ThemedText` edit hides clipping.
  The local figure row wraps; the explanatory copy may shrink. Tests pin those choices for 20/76/100.
- [Home at 360px](assets/formation-label-review/home-360-dark.png),
  [author flat boundary](assets/formation-label-review/before-flat-360-dark.png),
  [author angled boundary](assets/formation-label-review/before-angled-360-dark.png).
- An **explicit DOM layout probe**, applying only the same scaled two-point rating inset to the
  author preview, gives the following minimum neighbouring label-bound gaps. Each measurement
  scopes to the match pitch's 14 markers (not the separately mounted Home pitch); none has label
  `scrollWidth > clientWidth`.

| View | 360px | 393px | 430px |
| --- | ---: | ---: | ---: |
| Flat, corrected-inset probe | 2.91px | 8.86px | 15.52px |
| Angled, corrected-inset probe | 1.53px | 6.38px | 11.81px |

[Flat 360px layout probe](assets/formation-label-review/layout-probe-flat-360-dark.png) ·
[Angled 360px layout probe](assets/formation-label-review/layout-probe-angled-360-dark.png).
The `layout-probe-*` captures are **not** claimed as a compiled reviewer-build or device run.
The attempt to start a separate reviewer Expo server on 8124 failed Metro resolution of the existing
dependency junctions (`expo-router/entry`, then log-box); no install was attempted. That server was
stopped and its temporary Metro configuration removed. Source correctness is checked by the focused
tests/types; the integration coordinator must verify the actual combined build's presentation.

## Focused validation and scope

**6 files / 40 tests passed** (2.51s); mobile TypeScript and `git diff --check` passed.

```powershell
$env:pnpm_config_verify_deps_before_run='false'
pnpm exec vitest run apps/mobile/src/components/lineup/marker-label-spacing.test.tsx apps/mobile/src/components/lineup/angled-formation-pitch.test.tsx apps/mobile/src/screen-tests/home-reveal.test.tsx apps/mobile/src/components/home/home-reveal-notice-metrics.test.tsx apps/mobile/src/components/lineup/formation-pitch.test.ts apps/mobile/src/components/lineup/drag-preview-layer.test.tsx
pnpm --filter @campus-ball/mobile typecheck
git diff --check
```

Author's small implementation otherwise passes review: native fit-to-width and bounded font multiplier
are forwarded to text; the correct shared marker reaches flat/angled/Home pitch consumers; local Home
line metrics have additional ink room without changing shared scoreboard typography. Selection/drag/drop
and marker accessibility shells are outside the diff; focused existing geometry/drag tests pass.

No full release gate was repeated. No test deletion, timeline changes, install, dependency/schema change,
production write, author-branch edit, merge, main push or deployment occurred. The retained native limit is
important: **physical iPhone/Android large-digit clipping and accessibility text scaling are not proven
by browser CSS or React-element tests**. Owner device/visual acceptance remains required before publication.

Next owner: Codex OG, High. Immediate next action: combine accepted #247 (`f4140b5f`), #249 including this
review branch's correction, and independently accepted #250 (`7a2a6dc1`) locally, then run the exact-tree
integration gate and verify the compiled preview. Following-stage blockers: owner visuals/device acceptance
and separate explicit main/production publication authorization. No seat wake event was sent.
