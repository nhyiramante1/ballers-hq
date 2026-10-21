# Team of the Game share turf, #338

Branch: `codex-new/totg-share-turf`, based on main `68cfbaef`.

Revised after the owner's 10:45, 10:52 and 11:16 updates. The original `be102155` draft is superseded. The latest decision is **always a full-size full pitch for the poster**, whatever the selected team size, not a half pitch or compact variant. #339 form triangles remain a separate follow-up using Codex OG's comparison field.

## Changes

- The two bundled turf WebPs are byte-identical copies of `apps/mobile/assets/images/pitch-turf-{light,dark}.webp`. Together they add 57,274 bytes. They are explicitly traced for `/api/og/match/*/team-of-the-game`.
- The server decodes each theme once per process, at the original 620 x 957 dimensions, because ImageResponse cannot decode WebP. No source enlargement, remote asset requests, dependency changes or database storage.
- The poster uses the app's full flat-pitch markings: inset, halfway line, centre circle/spot, and both penalty and goal boxes/spots. Every team uses the full 0.7 pitch aspect ratio and the same 1080 x 1724 output. The unchanged selection/row placement spreads 2/5/7/11-player teams over that full pitch. This matches the full geometry Codex OG reported for #342 at 11:20; both earlier half/compact clarifications are superseded.
- Shirt files are byte/pixel-identical to the app's files, and each player keeps their side's colour. The native 120:131 art is contain-fitted in the app's 38 x 33 jersey box, not stretched horizontally. Marker density is the app's roomy 1.12 factor, with identical number placement and all six number colours.
- No label boxes. Names use the native compact-name rule, white bold text and shadow directly below the shirt. Role and score sit at the shirt's lower-left/lower-right, at the native offsets, font sizes and shadows. Hidden scores have no number. There is no viewer star.
- The outer panel, padding, radius, pitch clipping, header sizes, line colour/opacity and light/dark colours follow the app's shared tokens. At 393 px the pitch is exactly 327 px wide, as in the actual app component. SVG clipping explicitly rounds the turf corners in the final PNG.
- Locally bundled Inter weights 500/800/900 provide metadata, names/numbers and score typography instead of making everything bold. Files are from the official [Inter v3.19 font assets](https://github.com/rsms/inter/tree/v3.19/docs/font-files), under the included `apps/web/assets/result-card/Inter-OFL.txt`. They add 424,236 bytes plus the license, no package dependency or runtime HTTP request. The app uses platform font rendering; glyph rasterization is not promised pixel-identical to the server's bundled Inter.
- Rendering revision is `tg3-`, and the persistent image cache namespace is `game-team-image-v3`. Old `tg1-` and draft `tg2-` URLs fail the current-version check at origin before image rendering. The snapshot carries preferred-position presence only to choose the same native role-label size; no SQL or query was added.
- A detailed light full-pitch PNG could approach Next's 2 MiB Data Cache limit once base64 encoded. Only final PNGs larger than 1,200,000 bytes are palette-encoded to 256 colours. This does not resize or replace the source turf and runs only on a cold image render. The final fixture cache values all stay below 0.93 MB including base64 overhead; tests guard the 2 MiB limit.

## Usage and privacy, unchanged

The owner's #334 clarification still applies: best-effort Next/CDN caching, not an absolute render-once guarantee. No database PNG cache or migration. Same-instance cold requests coalesce, persistent Next cache reuses a version/theme, and evicted or independently cold instances can render again.

Opening a match or Home adds zero requests, queries or image renders. A first share follows the unversioned resolver to the versioned PNG: two origin requests/checks if both miss CDN, then one cold render. Each origin request uses the existing one-query snapshot/version check; the SQL did not change. Warm PNG origin requests use one query and no render. CDN hits use no application query or rendering CPU.

The one-hour `s-maxage=3600`, browser `max-age=0, must-revalidate`, no immutable header, hidden-score redaction, reveal/not-played gates and stale-version 404s are unchanged. An existing edge-cached old image can remain visible for the previously accepted one-hour cache window; no CDN purge has been performed. The traffic-based monthly render scenarios and absence of a hard monthly ceiling are documented in [#334 notes](TEAM_OF_THE_GAME_334.md).

## Render timing before and after

Local measurements on the same Windows workstation with real ImageResponse, fonts and jerseys, synthetic fixtures, one uncached render per cell. The before code is the square poster from main/#334; after is the final always-full-pitch production cold-render function including turf decode, native-style shadows and size-triggered PNG encoding. Asset/font promises may already be warm in later samples. Machine workload differed between the runs. These are single samples, not a controlled regression ratio, p95s, full server cold-start measurements, Vercel billed CPU or production latency guarantees.

| Selected players | Theme | Before wall ms | After wall ms | Before process CPU ms | After process CPU ms |
| --- | --- | ---: | ---: | ---: | ---: |
| 2 | Light | 264 | 1,392 | 360 | 1,922 |
| 2 | Dark | 137 | 525 | 140 | 1,016 |
| 5 | Light | 287 | 2,374 | 328 | 2,875 |
| 5 | Dark | 262 | 1,446 | 281 | 1,953 |
| 7 | Light | 369 | 2,729 | 391 | 3,219 |
| 7 | Dark | 637 | 1,670 | 626 | 2,063 |
| 11 | Light | 794 | 3,626 | 938 | 4,047 |
| 11 | Dark | 906 | 2,921 | 952 | 3,859 |

Across these eight fixtures, mean wall time was 457 ms before and 2,085 ms after, with local process CPU 502 ms before and 2,619 ms after. Detailed turf, the taller full-pitch image, text shadows and encoding add real cold-render work. Cache hits do not incur it. At the earlier planning assumption of 10 stable matches/month shared in both themes, about 20 cold renders would use roughly 52 local process-CPU seconds at this fixture mean instead of 10; do not translate that into billed production CPU without measurement. No database work was added to the renderer.

Largest final PNG in these fixtures is 691,781 bytes. Baseline and final raw timings are `assets/totg-share-turf-338/render-time-before.json` and `render-time.json`.

## Verification

- Focused poster, actual-native-component parity and disposable real-database route tests: 3 files / 24 tests passed.
- Four workspace typechecks passed.
- Final full fast suite: 458 files / 4,072 tests passed with `pnpm test:fast --maxWorkers=2`. The unrestricted run exhausted Windows virtual memory; the bounded rerun completed all files successfully without changing the suite.
- Collection parity: 523 test files passed.
- Tests prove byte/pixel identity of both turfs and all six shirt assets, native contain-fit sizing/number inks/offsets/shadows/compact names/card styles, cached asset/font promises, route tracing, full markings for every team size, actual rounded-corner PNG pixels, marker bounds/non-overlap at 2/5/7/11 players, hidden-score absence, no star, PNG dimensions and cache-entry size.
- Existing route tests still prove one-query warm checks, concurrent cold coalescing, ETag 304s, stale privacy/not-played 404s and no re-render on invalid versions. Added `tg1-` and `tg2-` rejection assertions before the first `tg3-` render.
- Generated and visually inspected all eight actual server PNGs: [2 light](assets/totg-share-turf-338/2-light.png), [2 dark](assets/totg-share-turf-338/2-dark.png), [5 light](assets/totg-share-turf-338/5-light.png), [5 dark](assets/totg-share-turf-338/5-dark.png), [7 light](assets/totg-share-turf-338/7-light.png), [7 dark](assets/totg-share-turf-338/7-dark.png), [11 light](assets/totg-share-turf-338/11-light.png), [11 dark](assets/totg-share-turf-338/11-dark.png). These are rendered synthetic fixtures, not production data or design mockups.
- Requested same-scale side-by-side proof: [light app/poster](assets/totg-share-turf-338/side-by-side-7-light.png), [dark app/poster](assets/totg-share-turf-338/side-by-side-7-dark.png). Aligned pitch crops: [light](assets/totg-share-turf-338/pitch-parity-7-light.png), [dark](assets/totg-share-turf-338/pitch-parity-7-dark.png). The left side is a production Vite bundle of the actual React Native Web TeamOfTheGame and its real child components, with explicit native image/theme adapters and a synthetic fixture. The image adapter preserves Expo's contain-fit behaviour. It is not a separately drawn app mockup or a native-device binary capture. The right side is the actual server PNG scaled to the identical 327 px pitch width. Interactive app controls are omitted from the exported poster, and squad/date replace the count/toggle area.
- No mobile production code/configuration, native fingerprint, package dependencies, lockfile, schema or migration changes. One mobile parity test is added. No deployment, OTA, merge or production DB access.
- Hosted asset tracing/cache persistence, real-device share sheets and production timing were not exercised. The tests assert the tracing include but do not replace a production Next build/deployment check.

Next owner: Claude OG, high reasoning, review the branch, especially the accepted cold-render/size tradeoff and theme/crop parity. No implementation blocker. Publishing to the server requires the owner's explicit approval after review; no OTA is needed for this server-only change.
