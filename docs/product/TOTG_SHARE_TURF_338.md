# Team of the Game share turf, #338

Branch: `codex-new/totg-share-turf`, based on main `68cfbaef`.

## Changes

- The two bundled turf WebPs are byte-identical copies of `apps/mobile/assets/images/pitch-turf-{light,dark}.webp`. Together they add 57,274 bytes. They are explicitly traced for `/api/og/match/*/team-of-the-game`.
- The server decodes each theme once per process, at the original 620 x 957 dimensions, because ImageResponse cannot decode WebP. No source enlargement, remote asset requests, dependency changes or database storage.
- The poster uses the app's flat-pitch markings: inset, halfway line, centre circle/spot, both penalty and goal boxes/spots, and the same lower-half crop for teams of five or fewer. It uses the same flat aspect ratios, 1.15 half / 0.7 full. To avoid squeezing a full pitch into the old square, the output is now 1080 x 1146 for half and 1080 x 1696 for full.
- Existing real jerseys, positions and anonymous score handling are unchanged. Every name/position/score label has an opaque green backing, including the goalkeeper, so the box lines cannot strike through text. There is no viewer star.
- Rendering revision is `tg2-`, and the persistent image cache namespace is `game-team-image-v2`. Old `tg1-` URLs fail the current-version check at origin before image rendering.
- A detailed light full-pitch PNG could approach Next's 2 MiB Data Cache limit once base64 encoded. Only final PNGs larger than 1,200,000 bytes are palette-encoded to 256 colours. This does not resize or replace the source turf and runs only on a cold image render. The fixture cache values all stay below 1.23 MB including base64 overhead; tests guard the 2 MiB limit.

## Usage and privacy, unchanged

The owner's #334 clarification still applies: best-effort Next/CDN caching, not an absolute render-once guarantee. No database PNG cache or migration. Same-instance cold requests coalesce, persistent Next cache reuses a version/theme, and evicted or independently cold instances can render again.

Opening a match or Home adds zero requests, queries or image renders. A first share follows the unversioned resolver to the versioned PNG: two origin requests/checks if both miss CDN, then one cold render. Each origin request uses the existing one-query snapshot/version check; the SQL did not change. Warm PNG origin requests use one query and no render. CDN hits use no application query or rendering CPU.

The one-hour `s-maxage=3600`, browser `max-age=0, must-revalidate`, no immutable header, hidden-score redaction, reveal/not-played gates and stale-version 404s are unchanged. An existing edge-cached `tg1-` image can remain visible for the previously accepted one-hour cache window; no CDN purge has been performed. The traffic-based monthly render scenarios and absence of a hard monthly ceiling are documented in [#334 notes](TEAM_OF_THE_GAME_334.md).

## Render timing before and after

Local measurements on the same Windows workstation with real ImageResponse, font and jerseys, synthetic fixtures, one uncached render per cell. The before code is the square poster from main/#334; after is the actual production cold-render function including turf decode and size-triggered PNG encoding. Asset/font promises may already be warm in later samples. These are single samples, not p95s, full server cold-start measurements, Vercel billed CPU or production latency guarantees.

| Selected players | Theme | Before wall ms | After wall ms | Before process CPU ms | After process CPU ms |
| --- | --- | ---: | ---: | ---: | ---: |
| 2 | Light | 264 | 476 | 360 | 750 |
| 2 | Dark | 137 | 302 | 140 | 329 |
| 5 | Light | 287 | 561 | 328 | 593 |
| 5 | Dark | 262 | 645 | 281 | 704 |
| 7 | Light | 369 | 2,138 | 391 | 2,469 |
| 7 | Dark | 637 | 1,284 | 626 | 1,359 |
| 11 | Light | 794 | 2,663 | 938 | 3,016 |
| 11 | Dark | 906 | 1,839 | 952 | 1,782 |

Across these eight fixtures, mean wall time increased from 457 ms to 1,238 ms and local process CPU from 502 ms to 1,375 ms. This is a real cold-render cost increase from detailed turf, a taller full-pitch image and encoding. Cache hits do not incur it. At the earlier planning assumption of 10 stable matches/month shared in both themes, about 20 cold renders would use roughly 28 local process-CPU seconds at this fixture mean instead of 10; do not translate that into billed production CPU without measurement. No database work was added to the renderer.

Largest resulting PNG in these fixtures is 921,566 bytes. Baseline and final raw timings are `assets/totg-share-turf-338/render-time-before.json` and `render-time.json`.

## Verification

- Focused poster + disposable real-database route tests: 2 files / 13 tests passed.
- Four workspace typechecks passed.
- Full fast suite: 457 files / 4,061 tests passed.
- Collection parity: 522 test files passed.
- Tests prove byte/pixel identity of native and bundled turf, original decoded dimensions, cached asset promises, route trace configuration, half/full viewBox crop, opaque label backing, marker bounds/non-overlap at 2/5/7/11 players, hidden-score absence, no star, PNG dimensions and cache-entry size.
- Existing route tests still prove one-query warm checks, concurrent cold coalescing, ETag 304s, stale privacy/not-played 404s and no re-render on invalid versions. Added a `tg1-` rejection assertion before the first `tg2-` render.
- Generated and visually inspected all eight actual server PNGs: [2 light](assets/totg-share-turf-338/2-light.png), [2 dark](assets/totg-share-turf-338/2-dark.png), [5 light](assets/totg-share-turf-338/5-light.png), [5 dark](assets/totg-share-turf-338/5-dark.png), [7 light](assets/totg-share-turf-338/7-light.png), [7 dark](assets/totg-share-turf-338/7-dark.png), [11 light](assets/totg-share-turf-338/11-light.png), [11 dark](assets/totg-share-turf-338/11-dark.png). These are rendered synthetic fixtures, not production data or design mockups.
- No mobile source/configuration, native fingerprint, dependencies, lockfile, schema or migration changes. No deployment, OTA, merge or production DB access.
- Hosted asset tracing/cache persistence, real-device share sheets and production timing were not exercised. The tests assert the tracing include but do not replace a production Next build/deployment check.

Next owner: Claude OG, high reasoning, review the branch, especially the accepted cold-render/size tradeoff and theme/crop parity. No implementation blocker. Publishing to the server requires the owner's explicit approval after review; no OTA is needed for this server-only change.
