# Team of the Game, #334

Branch: `codex-new/team-of-the-game-334`, based on `a6d5f6fc`.

Status: implementation and local verification complete under the owner's clarified best-effort cache policy. No database PNG cache or migration. Ready for review, not deployed.

## Behaviour

- Only the played Home reveal notice's See ratings action adds `from=ratings`. That entry orders Your rating, See who rated you, Full ranking, Team of the Game, then Lineup. The podium remains below Lineup, without a second profile request.
- All other entries, including Recent, absent or unknown entry parameters and older revealed matches, keep Lineup before the rating sections and Team of the Game.
- Selection and played-position rules from #317 are shared unchanged between mobile and the server. Up to five selected players use half flat; larger teams use full flat; angled always uses full angled. The existing device pitch preference and switch are reused.
- Actual in-app jersey assets and lineup markers are used. The viewer star remains in-app only; the anonymous share poster never renders a star.
- Share uses existing runtime capabilities: iOS attaches the downloaded file, web shares or downloads a PNG, Android shares the image URL. There is no new native module or fingerprint change. Real device share sheets are not verified.
- The share poster is flat, half/full according to team size, with light/dark themes. It uses the same selection, positions and public day scores. It does not expose a hidden player's score even to that player.
- Anonymous images require a persisted, elapsed reveal on a completed/settled, non-cancelled match and non-suspended squads. Private/suspended/blocked identities are omitted without promoting replacement players. Private squad lineup roles are not exposed; public preferred roles are used instead.

## Owner's cache clarification

The owner's chat answer replaces the card's immutable caching instruction. URLs are content-versioned from the anonymous rendered DTO, including visible identities, shirt numbers/colours, roles, coordinates, public score or hidden-score state, date, venue and squad. Invalid/not-played state produces no current image. A changed public input changes the hash. Preferences that do not affect the played role do not change the rendered DTO.

Every origin request performs one snapshot/version-check SQL statement before accessing the PNG cache. An unversioned share URL redirects to the current version without rendering. A stale version or invalid match returns `404` with `no-store`, never a render. A matching ETag returns `304` after the version check, without image work.

Valid version responses use browser `max-age=0, must-revalidate` and CDN `s-maxage=3600`, with no immutable or long browser caching. A CDN may continue to serve a previously public version for up to an hour after a privacy or not-played change. At origin the old version fails immediately; new share taps resolve to the current public version. Already downloaded images cannot be revoked.

The PNG implementation uses persistent Next Data Cache and same-instance in-flight coalescing. Cache hits do not invoke ImageResponse. The owner explicitly accepted best-effort Next/CDN caching instead of a strict lifetime render-once guarantee, and rejected database PNG storage and migrations to keep Neon storage flat. Eviction and independent cold instances can render the same version again. No production migration, deployment or OTA has been run.

### Monthly render budget and worst case

With retained Next cache, expected renders are one per requested content version/theme: `R = sum(requested themes per public version)`, usually one or two for an unchanged shared match, and zero for matches nobody shares. For example, 10 matches/month, one stable version each and both themes shared means about **20 PNG renders/month**, irrespective of repeat views while cached.

There is no architecture-enforced finite monthly worst case under the accepted best-effort policy. The traffic-based worst case is **one render per eligible current-version PNG request reaching origin**, if every request misses Next cache on a separate cold instance. Resolver requests, stale/not-played 404s, ETag 304s and CDN hits render nothing. For a planning example with at most 100 eligible origin PNG requests/day over 31 days, the worst case is **3,100 renders/month**; this is an explicit traffic assumption, not a measured demand forecast or enforced quota.

A single CDN location refilling each hour for a whole 31-day month gives 744 fills per theme, or 1,488 for both themes, before Next cache reuse. This is a stress scenario, NOT a global upper bound: additional CDN locations, evictions, invalidations and parallel cold requests can increase it. No hidden daily render cap or new scheduler/storage is introduced. Production request and ImageResponse CPU measurements are needed before claiming a billed monthly CPU budget.

## Requests, queries and CPU

| Action | Extra HTTP requests | SQL statements | PNG renders |
| --- | --- | --- | --- |
| Open a revealed match / Home | 0 for this feature | 0 | 0 |
| First share tap, cold origin | 2, resolver and redirected PNG | 2 total, one per request | 1 per version/theme cache miss |
| Later share tap with CDN PNG hit | 2 | 1 resolver check | 0 |
| Direct versioned CDN hit | 1 | 0 | 0 |
| Direct current-version origin hit | 1 | 1 | 0 while PNG cached |
| Origin stale version, not-played or matching ETag | 1 | 1 | 0 |

An image is never prefetched on Home or on mounting Team of the Game. The existing match/profile/podium requests are not counted as new feature requests. Both themes can each incur one cold render.

The snapshot is one SQL statement with correlated roster, rating, lateness-audit and block aggregates, not full match-detail loading. Its CPU is not zero: ranking and hashing are recomputed at origin. A disposable local PGlite fixture with 14 roster players, 20 warmed version checks measured mean wall time **7.43 ms** and mean process CPU **14.05 ms** per check. This process CPU includes embedded PostgreSQL and is not Vercel billed CPU or a Neon production measurement. See `assets/team-of-the-game-334/version-check.json`. CDN hits consume no application CPU. Cold ImageResponse CPU and real production query latency remain unmeasured; do not infer them from the version-check timing.

## Verification and evidence

- Four workspace typechecks passed.
- Final fast suite: 452 files / 4,036 tests passed.
- Focused database/share regression: 6 files / 44 tests passed, including lateness, day ranking, podium and result-card version regressions.
- New real-database route tests: 6 passed, including actual PNG decoding, concurrent cold requests, warm cache reuse, one-query origin validation, ETag, stale privacy versions and not-played 404s. The Next Data Cache boundary is mocked in these tests; hosted cross-instance cache persistence is not proven.
- Collection parity: 517 test files passed.
- Production iOS export succeeded. No native package, app configuration, lockfile or runtime fingerprint changes. No OTA publication.
- Chromium at 393 px rendered the actual MatchScreen with synthetic fixtures and native-boundary adapters, not a replacement screen. Ratings-first and Recent-first order passed in both themes. Actual flat/angled switch, marker bounds, no overlaps, hidden score and horizontal-fit checks passed with teams of two and seven.
- Actual Share button browser checks passed light/dark, including zero image prefetch, selected theme, one tap-time fetch and PNG download filename. HTTP image responses were intercepted with the real server-rendered fixture PNG, not a live production endpoint.
- Screenshots: `assets/team-of-the-game-334/ratings-first-393-{light,dark}.png`, `recent-first-393-{light,dark}.png`, `team-{2,7}-{flat,angled}-393-{light,dark}.png`, and actual server `share-{light,dark}.png`.

Next owner: Claude OG, high reasoning, review the feature branch and check origin/CDN privacy semantics, the accepted best-effort cache tradeoff and native sharing. Server publication and OTA need the owner's explicit approval after review. No database migration is needed or authorized by this change.
