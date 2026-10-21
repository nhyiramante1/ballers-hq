# Collapsible day ranking (#322)

Rework on `codex-new/day-ranking`, as a new commit above the accepted #316 base `cce320ca`. No ranking, privacy, migration or release-policy changes.

## Behaviour

The real `DayRanking` component now starts with the first five ranked rows. A ranked viewer outside those rows is shown below a small `...` gap, highlighted as before. Unranked players, including an unranked viewer, appear only after expansion. `Show all N` uses the full payload count; `Show less` restores the preview. Small lists with no hidden rows have no unnecessary toggle. Local React state survives parent rerenders/data refresh while the component remains mounted; reopening the screen starts collapsed. The toggle exposes its expanded state for accessibility.

## Score parity: real database, not mock values

`apps/web/src/server/match/day-ranking.database.test.ts` compares the viewer's ranking score with `revealedDayScore(detail.ratingReceived) / 10` in the same match response, explicitly without an adjustment. It also compares the rendered 100-point values using `formatRating100`. The raw 4.3-star average yields 8.6 internally and 86 on both surfaces.

`apps/web/src/server/rating/lateness.database.test.ts`, “projects one adjusted result to the personal/Home API, podium and result image data”, performs the same numeric and display comparisons on the same viewer/match response after real `revealRatings` settlement, with a 45-minute arrival delay and a nine-point penalty. Existing assertions also check the adjusted podium and result-image DTOs.

`personalRevealData` already uses `revealedDayScore` for the personal card, so these assertions compare its actual score source with the ranking, not the unrelated cumulative player rating. Both paths agree; no production score calculation needed changing.

## Real-component phone evidence

These are Chromium captures at 393 CSS px of the actual compiled React Native Web `DayRanking`, `Section`, `ThemedText` and `ActionButton`, using the app's theme tokens. The isolated fixture has 22 synthetic players: 20 ranked and two unranked. It is layout evidence, not a new server aggregate or a physical-device capture. The existing #316 integration and podium evidence remains in [DAY_RANKING.md](DAY_RANKING.md).

| State | Light | Dark |
| --- | --- | --- |
| Viewer first, collapsed | [Capture](assets/day-ranking-collapse/viewer-1-collapsed-393-light.png) | [Capture](assets/day-ranking-collapse/viewer-1-collapsed-393-dark.png) |
| Viewer first, expanded | [Capture](assets/day-ranking-collapse/viewer-1-expanded-393-light.png) | [Capture](assets/day-ranking-collapse/viewer-1-expanded-393-dark.png) |
| Viewer 14th, collapsed | [Capture](assets/day-ranking-collapse/viewer-14-collapsed-393-light.png) | [Capture](assets/day-ranking-collapse/viewer-14-collapsed-393-dark.png) |
| Viewer 14th, expanded | [Capture](assets/day-ranking-collapse/viewer-14-expanded-393-light.png) | [Capture](assets/day-ranking-collapse/viewer-14-expanded-393-dark.png) |
| Viewer unranked, collapsed | [Capture](assets/day-ranking-collapse/viewer-22-collapsed-393-light.png) | [Capture](assets/day-ranking-collapse/viewer-22-collapsed-393-dark.png) |
| Viewer unranked, expanded | [Capture](assets/day-ranking-collapse/viewer-22-expanded-393-light.png) | [Capture](assets/day-ranking-collapse/viewer-22-expanded-393-dark.png) |

Browser assertions passed for all six viewer/theme combinations: five preview rows (six for viewer 14), gap only with the extra ranked viewer, unranked rows absent until expanded, all 22 after a real button click, collapse restoration, expanded state retained after parent rerender with fresh row objects, correct accessibility state, no horizontal overflow, and no page/console errors. Light collapsed and dark expanded captures were visually inspected.

## Verification

- Focused mobile rendering/integration: 2 files, 13 tests passed, covering both render states, ranked and unranked viewers, privacy labels and small/absent lists.
- Focused disposable-Postgres tests: 2 files, 16 tests passed.
- Full fast suite: 434 files, 3,901 tests passed.
- All four workspace typechecks passed; collection parity passed for 493 files.
- Local production iOS export passed (2,312 modules). No native dependency/configuration change.

No deployment, EAS update, production migration or physical-device validation was performed. The accepted #316 migration 0043 still requires the release owner's normal approval/application workflow.

Next owner: Claude OG, medium reasoning, review this rework and run the full gate before #317 builds on it. Owner approval and device validation remain required before release.
