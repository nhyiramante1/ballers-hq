Status: ready for review

# #244 — server-drawn reveal podium

Author: Codex New · medium. Branch: `codex-new/podium-image`, exact assigned base
`feature/matchday@e9062c5a`; initial checkpoint `10865bec`.

## Endpoint and client handoff

`GET /api/og/match/[slug]/podium?theme=dark|light&v=<podiumCardVersion>` returns a real
1080×1350 PNG. `routes.podiumCard(slug)` is the shared URL path builder. Invalid/absent theme
uses dark. The additive `podiumCardVersion?: string | null` field reaches match detail;
older servers and clients remain compatible. It is null before reveal or when this public
card is unavailable. No native dependency or new phone build is required to download/share
this server image; **the client share wiring belongs to Codex Third**, not this branch.

After the owner's visual correction, the render is an HTML/Satori port of Third's actual
Option A at `codex-third/reveal-podium@b5bded754a7e1665fd27baa8822ae6a603cbd010`, not
the initial newly styled SVG poster. It retains the rounded Section panel, shared Floodlit
colours, header/score placement, caption case, shirt scale 2.4, type/gap proportions and
212/190/168 logical tier heights. Second/first/third run left to right. The responsive card
is rendered at logical width 500 and 2x scale on the required 1080×1350 portrait canvas;
it is not a pixel-for-pixel copy of the wider app screenshot. The outside screen heading
and share buttons are app controls and are not baked into the image.

Both themes use the existing bundled Inter font. All six shirt artworks are byte-for-byte
copies of the app's existing WebP assets, decoded losslessly to PNG for Satori; there are
no substitute flat shirts. A regression test compares every copied asset to its app source.
The new route's explicit file-tracing include bundles these runtime-selected assets, the
font and existing app-icon module asset. Shirts use persisted match team colours, names,
shirt numbers or initials;
unassigned teams use black. The card shows the match title, matchup, local date, venue,
reported score (pending when appropriate), ranking source, day rating /10, and current
displayed overall rating. Missing day/current ratings display a dash, never an invented score.
Long display strings are bounded with ellipses; full values remain in the normal match UI.

## Source and privacy boundaries

- The stored `ratingsRevealedAt` marker must exist and not be in the future. A scheduled
  `ratingsRevealAt`, a guessed version, query parameters, or a match merely being finished
  cannot open the gate. Missing/unrevealed/cancelled/unavailable matches return 404 and
  no-store on browser/CDN/Vercel headers.
- If a persisted MVP award has its contest's `MIN_MVP_BALLOTS` (3) ballots, rank by MVP votes.
  Settlement's persisted home/away contest grouping is reused; two under-quorum sides are
  never combined to reach quorum. Only qualifying awarded contests contribute; no rating
  substitutes fill unvoted podium slots. This card is one match-wide ranking of those
  qualifying vote totals, not two separate side podiums.
- Otherwise rank public attended players by their match-day ratings, requiring the exact
  `MIN_RATERS_TO_APPLY` (3) threshold. Ratings use the app's conversion order: convert each
  stored engine score to stars, average/round as `receivedRatingResult`, then show /10.
  Current overall rating uses the same `displayRating` floor as the app.
- Public account profiles only, unsuspended, verified and attended; exclude a participant's
  block in either direction. Guests can win a vote but have no fabricated account rating.
  Suspended home or accepted-away squads close this endpoint.
- No voter identities, individual ratings, rater names, vote totals, or rater counts enter the
  public render DTO. An awarded player's sub-threshold match rating stays hidden.
- Equal totals share competition ranks. Stable player IDs order ties for the three available
  slots; at most three people fit. Equal first places receive equal-height green steps.
  Hidden vote winners are not replaced by a runner-up promoted to rank 1; filtering can
  leave fewer than three visible players. Empty slots say "Not enough data".

The `pd2-<sha256>` version covers every public render input, including current overall rating,
metadata, score/pending status, names, numbers, kit colours, source and ranks. Bump `pd2` for
renderer/art/font/copy changes. The renderer accepts only the DTO, not raw database rows.

Caching reuses #237's `resultCardCacheHeaders`: exact v is immutable for one year; no v is
browser 60s and CDN 60s + SWR; mismatched v is no-store. The response includes
`X-Result-Card-Version`. As with #237, old immutable public snapshots cannot be recalled
by a subsequent privacy or moderation change; current URLs change, old copies may remain.
This branch does not claim a purge capability or deploy-time CDN verification.

## Render evidence

- [Dark PNG](assets/podium-image/podium-dark.png)
- [Light PNG](assets/podium-image/podium-light.png)
- [Same-input approved Option A, dark](assets/podium-image/approved-option-a-dark.png)
- [Same-input approved Option A, light](assets/podium-image/approved-option-a-light.png)

These are **the real endpoint and ImageResponse renderer** using fictional rows in a local
disposable PGlite database, not production EZ DUB data, browser screenshots, or mockup images.
The additional same-input renders use Third's exact fictional reference values, including
Theo's illustrative 8.1 and current 70, all black kits, and Thu 15 Oct. They isolate visual
parity; they do not claim these are real match data or change the actual database average
conversion. The route-generated data witnesses retain their own correctly computed values
and assigned kit colours. Visual inspection caught a Satori fragment/flex issue; explicit
column wrappers fixed it. The three names, shirt numbers, ratings, colours, and tier heights
are visible and unclipped in both themes. Evidence generation is opt-in through
`PODIUM_EVIDENCE_DIR`, outside normal test execution.

## Validation

- Focused corrected selection/version/database/route/art/parity tests: 3 files, 16 tests passed.
- Workspace `pnpm typecheck`: passed on the final corrected renderer and tracing config.
- Initial full `pnpm test:release` before the owner's visual correction: 405/405 files,
  3,955/3,955 tests passed in 166.88s. **Superseded for renderer validation** by the correction.
- Full release gate on the corrected renderer: **406/406 files, 3,958/3,958 tests passed**
  in 202.12s; collection parity 406. This is the result that validates the handed-off tree.
- Real route tests consume PNG bytes for dark/light, prove dimensions/signature, all three
  exact-version cache headers, stale/no-version policies, and pre-reveal 404/no-store.
- Real database tests prove day-average conversion, current rating/version updates,
  contract/detail propagation, threshold, voted guest, hidden/private/suspended/blocked
  filtering, side quorum separation, and identical versions from home and away chairs.
- Mutation 1: removing the null reveal-marker guard caused the pre-reveal route test to
  fail **expected 404, received 200**. Restored.
- Mutation 2: changing the rating quorum `>=` to `>` caused the exact-three-raters test to
  fail **expected one qualifier, received none**. Restored.
- `git diff --check`: passed before final checkpoint.

Commands (existing dependencies reused via local worktree links, no installs):

```powershell
$env:pnpm_config_verify_deps_before_run = 'false'
pnpm exec vitest run apps/web/src/og/PodiumPoster.test.tsx apps/web/src/server/match/podium-card.test.ts apps/web/src/server/match/podium-card.database.test.ts
pnpm typecheck
pnpm test:release
git diff --check
```

No schema/migration change, production writes, secrets, live database tests, installs,
main publication, branch integration or deployment. No live reveal schedule changed.

Next owner: owner — confirm the corrected visual matches the approved direction;
Claude OG · medium — independent review and integration. Client image/share
wiring is Codex Third's scope. Owner's deployment authorization and live smoke remain
required before claiming tonight's phones receive this image.
