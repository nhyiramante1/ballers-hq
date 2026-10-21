# Team of the Game poster form triangles, #339

Branch: `codex-new/totg-share-form`.

Base: main `4f2cc12b`, including Codex OG's #340 comparison field and #342 full-pitch/filled-triangle updates. The branch merges #338 `e0c7b767` as a dependency in `0893468b`; that merge changes only this feature branch, not main. Review/deploy with #338 accepted. The #339 implementation is the diff after that dependency merge.

## Comparison and data source

The poster consumes OG's `formDirection` through the existing shared `dayRankingForMatch`, `teamOfTheGame` and `gameTeamPoints` functions. No second comparison algorithm or client-side score conversion is introduced.

The existing snapshot statement adds a left join to the unique `rating_history(user_id, match_id)` row inside its roster aggregate. It reads only the saved comparison pair, not a history collection. The comparison input is the audit's robust, lateness-adjusted `adjustedEngineScore`, then saved `rating_history.match_score`, then the shared legacy unrounded engine mean. The baseline is saved `rating_history.before`, falling back to current `profiles.rating` only if there is no saved row. This matches the app's loader.

`before` represents the existing rating window excluding this match at settlement; attendance corrections can recompute it. It is not a new immutable chronological snapshot. No history is rewritten and no migration is added.

The engine value is never compared with the displayed day number. A four-star day displays **80**, but its engine value is **86.75** and is above overall **83**, so it gets an up triangle. Differences within the inclusive `[-0.5, +0.5]` band are neutral. Saved pre-match values take precedence over a later current rating. Unknown inputs remain neutral.

The internal snapshot carries comparison numbers only into the shared projection. The public poster DTO adds only `formDirection: 'up' | 'down' | null`, not history, baseline or engine inputs. Hidden scores get both `score: null` and `formDirection: null`. The renderer independently refuses to draw a triangle without a public score, even if handed a malformed internal fixture. Changing a hidden player's baseline does not change the public image version.

## Drawing and versioning

- Filled vector triangles represent ▲/▼, in the app's bright green `#2ee66b` and red `#ff3b3b`. Direction is carried by shape, not colour alone. No thin arrow glyphs or runtime fallback-font requests.
- Marker offsets, width and line box match the actual native `LineupMarkerContent`: right 2, top 27, width 10, line 11 at the same roomy factor. A parity test checks the real mobile component's styling and filled glyphs.
- Above/below triangles sit beside the day score, not beside the shirt number. Hidden and neutral players have no player triangle.
- A compact legend says these are day scores compared with overall. It adds one metadata line; the output is now 1080 x 1801. The pitch itself remains the full-size full-marked 0.7 layout at every team size, with #338's actual shirts, turf, rounded card and native-style labels unchanged.
- Revision is `tg4-`, image cache namespace `game-team-image-v4`. Direction-only changes alter the public hash. Old `tg1-`, `tg2-` and `tg3-` versions fail the current-version check at origin before rendering.

## Requests, queries and CPU

No new match-screen or Home requests, queries or prefetches. No mobile production code changes. The origin snapshot still uses **one SQL statement**, including the indexed history join, not a query per player. Rendering performs no database work.

| Request path | Origin SQL statements | Image renders |
| --- | ---: | ---: |
| Open Home/match for this feature | 0 | 0 |
| Share resolver, no version | 1 | 0, redirects |
| Current version at origin, cached PNG | 1 | 0 |
| Current version at origin, cold PNG | 1 | 1 |
| Stale version / not-played / ETag 304 at origin | 1 | 0 |
| Versioned CDN hit | 0 | 0 |

A first share can make two HTTP requests, resolver plus PNG, and therefore two origin queries if both reach origin. A later share typically makes one resolver origin query and a CDN PNG hit. Best-effort Next/CDN caching is retained, with same-instance cold-request coalescing, browser `max-age=0, must-revalidate`, CDN `s-maxage=3600`, no immutable header and no database PNG storage. There is no hard monthly render ceiling; the traffic-based worst-case model from [#334](TEAM_OF_THE_GAME_334.md) still applies. An old edge-cached public image can survive for the previously accepted one-hour window after an origin privacy/version change.

Local disposable PGlite fixture, 14 roster players, 20 warmed snapshot checks: mean wall **5.97 ms**, mean process CPU **7.00 ms**, one query per check. These include embedded PostgreSQL and are not Neon production latency or Vercel billed CPU.

Two local cache-miss API renders, seven selected players, one query and one real ImageResponse each:

| Theme | Wall ms | Process CPU ms | PNG bytes |
| --- | ---: | ---: | ---: |
| Light | 2,720 | 3,579 | 666,884 |
| Dark | 2,241 | 2,563 | 560,663 |

These are single local samples, not full server-process cold starts, production estimates or a controlled comparison with #338. Local process CPU includes Node, PGlite and image workers. Warm image-cache requests do not incur image rendering CPU. Assuming ten unchanged matches shared in both themes and retained cache gives about 20 renders/month, roughly 61 local process-CPU seconds using these particular samples; eviction, changed versions and independent cold instances can increase that. Do not present this as a hosted CPU budget.

Raw measurements: `assets/totg-share-form-339/version-check.json` and `cold-share-{light,dark}.json`. Both resulting base64 PNG values fit Next's 2 MiB cache-entry limit, which remains tested.

## Verification and visual proof

- Focused form/shared/native-parity/database checks: 4 files / 26 tests passed.
- Database regression set, including ranking and lateness: 3 files / 28 tests passed. Final poster snapshot rerun: 10 tests passed.
- All four workspace typechecks passed.
- Full fast suite with bounded workers: 463 files / 4,115 tests passed.
- Test collection parity: 529 files passed.
- Tests cover the 80-vs-83 trap, saved baseline versus later profile changes, legacy current-overall fallback, unrounded inclusive neutral band, audit precedence, hidden score/direction suppression, actual app/poster field parity, direction-only hash changes, stale-version no-render behaviour, one-query warm checks and all previous reveal/cache gates.
- Chromium at 393 px checks the actual production-bundled React Native Web TeamOfTheGame on flat and angled views, both themes. Up/down glyphs and hidden/neutral suppression are asserted. The fixture reuses the real database poster DTO's public form values; no displayed-score comparison is invented for the browser proof. The build uses explicit native image/theme adapters, not a separately drawn app screen, and is not a native-device binary capture.
- Actual server share images: [light](assets/totg-share-form-339/share-light.png), [dark](assets/totg-share-form-339/share-dark.png).
- Same-scale app/poster comparisons: [light](assets/totg-share-form-339/side-by-side-7-light.png), [dark](assets/totg-share-form-339/side-by-side-7-dark.png). Aligned pitch crops: [light](assets/totg-share-form-339/pitch-parity-7-light.png), [dark](assets/totg-share-form-339/pitch-parity-7-dark.png). Native-component angled captures: [light](assets/totg-share-form-339/app-7-angled-393-light.png), [dark](assets/totg-share-form-339/app-7-angled-393-dark.png). Fixtures are synthetic, not production player data.

No dependency, lockfile, native fingerprint, schema, migration, mobile production, production DB, deployment or OTA changes. Hosted Next cache/CDN persistence and real-device share sheets were not exercised; the Next Data Cache test boundary is mocked. No full release gate was run.

Next owner: Claude OG, high reasoning, review #339 with its #338 dependency, especially scale/history selection, anonymity, cache invalidation and visual parity. No implementation blocker. Main/live publication needs separate owner approval; this poster-only change needs no OTA.
