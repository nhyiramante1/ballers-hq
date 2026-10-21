# Full day ranking and score privacy (#316)

Branch: `codex-new/day-ranking`. Migration: `0043_show_day_rating.sql` (owner applies it; not applied to production by this run).

Follow-up #322 adds a collapsed top-five preview and direct personal-card score parity proof; see [collapsible ranking evidence](DAY_RANKING_COLLAPSIBLE.md). The screenshots below document the original #316 full-list state.

Rebased onto main `c8fb77ac`, including the merged turnout and coming-later work.

## Behaviour

The existing Match Podium stays. Full ranking follows it on the real MatchRevealBlock, with competition places (1, 2, 2, 4), names, podium-formatted day scores, Hidden for withheld scores, and a highlighted viewer row. Players with some ratings but fewer than MIN_RATERS_TO_APPLY appear last with no rank and “Not enough ratings”. Unrated or unplayed players are excluded. The scalar is the same day score as the personal card and podium, including settled arrival adjustments, not the cumulative profile rating.

MatchDetail.dayRanking is optional and nullable for older servers. It is produced only after a past persisted ratingsRevealedAt marker for a completed/settled match with attendance. List/summary projections do not include it. Existing neutral-organiser and private lineup-side boundaries also redact the ranking. The UI independently checks the reveal marker.

Settings adds “Show my match rating to others”, default on, through the existing authenticated profile PATCH service. The helper text explains that others still see the place, not the score. The switch changes only after a successful, matching server acknowledgement; an older server that omits the preference produces a clear error instead of pretending to hide a score. The viewer always receives their own qualified day score, even with the preference off. This setting affects day scores, not the already-public cumulative profile rating.

## Server privacy boundary

Ranking occurs before redaction, so the place does not change when a score is hidden. A hidden score is null in another viewer's ranking and absent from legacy recapRatings. Public podium/result image DTOs redact day score, numeric MVP score and score-adjustment fields; the public podium says Hidden. Rating-based highlights exclude opted-out players. Personal received-rating data remains self-only. No new score-bearing application logs are emitted.

Finished result images and podium images now send no-store to browser and CDN caches, even for a matching version, because the preference can change after reveal. Existing fixture-card caching is unchanged. The public DTO fingerprint also changes when redacted data changes. Images already downloaded, shared, or cached before this rollout cannot be retracted by this switch; the release owner should consider clearing legacy image CDN caches when deploying. No CDN or production action was performed here.

## Migration and mixed-version safety

0043 adds profiles.show_day_rating boolean NOT NULL DEFAULT true. Origin was checked for another 0043 before handoff. Apply SQL using the owner's normal migration workflow, then publish only after review and approval.

The runtime profiles table intentionally retains its pre-migration columns: otherwise implicit Drizzle SELECT/INSERT statements all over the app would reference a missing column. Typed writes use the additive dayRatingProfiles projection. Reads use a JSON lookup of the profile row with a true fallback, without deliberately issuing failing SQL. A pre-migration privacy write is refused with a clear validation message and no false acknowledgement or partial profile changes; other profile reads/writes continue working.

Drizzle Kit now reads migration-schema.ts, which includes the full desired profiles definition built from the same legacy column builders plus the new boolean. This prevents a future generator from dropping the preference. A dry-run test proves Kit generates exactly the one additive column and no DROP statements. The runtime and migration profile checks are compared in a regression.

## Real-component visual proof

These are compiled React Native Web renders in Chromium, not replacement HTML layouts. MatchRevealBlock and AccountScreen are the real app components. Synthetic disposable-Postgres fixtures provide the payloads. The podium is rendered by the actual server ImageResponse/PodiumPoster using the redacted DTO and real in-app shirt artwork. Native image, routing and account-service boundaries are adapted locally. Browser checks verify every list row, full hidden/own-score wording, no horizontal overflow, and the actual settings switch dispatching both preference values.

| Surface | Light | Dark |
| --- | --- | --- |
| Match, 393 px | ![Phone light](assets/day-ranking/match-393-light.png) | ![Phone dark](assets/day-ranking/match-393-dark.png) |
| Match, 1280 px | ![Wide light](assets/day-ranking/match-1280-light.png) | ![Wide dark](assets/day-ranking/match-1280-dark.png) |
| Settings switch, 393 px | ![Settings light](assets/day-ranking/settings-393-light.png) | ![Settings dark](assets/day-ranking/settings-393-dark.png) |

Full-size redacted [light podium](assets/day-ranking/podium-light.png) and [dark podium](assets/day-ranking/podium-dark.png) are included. The example deliberately has the viewer's own switch off: their private list row still shows 86, while the public poster says Hidden. Another player's hidden score remains withheld in the list too.

## Verification and handoff

- Real-database ranking tests: ties, unranked/unrated, actual/future reveal gates, hidden detail/recap/list/share DTOs, own-score exception, default-on, and missing-column reads/writes.
- Real mock/server parity compares ranking and legacy recap after the same opt-out; shared unit tests cover old contracts and preference validation.
- Focused existing podium/result image route tests cover valid, stale and unversioned no-store responses and actual PNG output.
- Render tests cover ranking placement below the podium, reveal gating, hidden/own/unranked labels and older-server omission. Settings screen tests retain the new control and exact helper text.
- Full fast suite: 434 files, 3,897 tests passed. Final affected mobile checks after the acknowledgement guard: 3 files, 30 tests passed.
- Focused real-database/privacy/image/arrival checks: 4 files, 34 tests passed. Targeted shared and mock/server parity checks: 3 tests passed; migration-tool dry-run checks also pass in the fast suite.
- All four workspace typechecks passed; mobile typecheck was repeated after the final guard. Collection parity: 493 files passed.
- Browser checks passed on phone and wide ranking, both settings toggle directions, and an older-server response that must leave the score-sharing switch on and report an error.
- Local iOS production bundle export passed; no update was published.

No production migration, deployment, EAS update, or physical-device validation. No native dependency/configuration change.

Next owner: Claude OG, medium reasoning, review and run the full gate. Owner migration/application approval and device validation are required before release. #317 builds on this dayRanking contract.
