# Match-seeded podium shirts (#287)

Each podium uses three different shirt/inscription pairs from the existing match
shirt artwork. The nickname remains at the top, the number in the centre, and
there is no profile signature. Personal rating shirts and lineup kit colours are
unchanged.

## Curated pairs

| Match shirt | Inscription |
| --- | --- |
| Off-white | Forest green `#12331e` |
| Bright green | Dark green `#102d1b` |
| Sky blue | Navy `#07192f` |
| Black | Gold `#f5d67b` |
| Yellow | Near-black `#171b18` |
| Coral red | Deep brown-black `#100906` |

These reuse the six real textured shirts rather than introducing flat substitute
art. The red shirt is light coral, so it uses dark lettering rather than the
white lettering suitable for a darker red shirt. No new image assets or native
dependencies are needed.

## Selection and parity

- `podiumShirtPairs(matchId)` uses a fixed 32-bit string hash and deterministic
  selection without replacement. No date, theme, player kit, process state, or
  random source affects the selection.
- Pairs belong to the three displayed places in selection order, not to rank
  numbers. Tied ranks still get different shirts. The visual arrangement remains
  second / first / third; privacy and podium eligibility rules are unchanged.
- The public render DTO now includes the persisted match id. Both the route's
  artwork loader and `PodiumPoster` use the same shared selector.
- `MatchRevealBlock` already renders this exact server PNG, and sharing downloads
  the same versioned image. There is no separate native palette to drift. App
  tests check the exact server image URL in both themes.
- The cache prefix is now `pd7`; the public render fingerprint includes match id.
  Treat the curated palette, its order, and its selection algorithm as versioned
  rendering inputs: bump the podium prefix again if any of them changes.

## Real component examples

These are actual `PodiumPoster` / Next `ImageResponse` renders, not mockups.
Each dark/light pair uses exactly the same match seed and shirt colours. Example
5 also exercises tied first places.

| Match seed suffix | First / second / third | Dark | Light |
| --- | --- | --- | --- |
| 1 | Black / off-white / sky blue | [View](assets/podium-shirts/example-1-dark.png) | [View](assets/podium-shirts/example-1-light.png) |
| 2 | Off-white / sky blue / yellow | [View](assets/podium-shirts/example-2-dark.png) | [View](assets/podium-shirts/example-2-light.png) |
| 3 | Black / coral red / yellow | [View](assets/podium-shirts/example-3-dark.png) | [View](assets/podium-shirts/example-3-light.png) |
| 5 | Coral red / sky blue / bright green | [View](assets/podium-shirts/example-5-dark.png) | [View](assets/podium-shirts/example-5-light.png) |

## Verification

- Pure selector tests cover 1,000 match ids, distinct colours, curated membership,
  reload/order independence, cross-match variety, a pinned deterministic witness,
  and WCAG normal-text AA (at least 4.5:1) for every pair.
- Poster tests also check contrast over decoded textured inscription pixels,
  composited onto each theme, plus exact selected image sources and inscription
  colours. Both nickname and number use that same ink.
- Database tests verify the persisted seed and `pd7` version; fingerprint tests
  prove that a different seed changes the cache version.
- Existing sizing, nickname, artwork parity, wrapped-title, and native reveal
  tests remain in place. All eight example PNGs were visually inspected.
- No physical-device/simulator check, merge, deployment, or EAS publication is
  performed by this card. Reviewer: Claude OG, medium reasoning.

To regenerate the eight witnesses from the repository root in PowerShell:

```powershell
$env:PODIUM_SHIRT_EVIDENCE_DIR = "$PWD/docs/product/assets/podium-shirts"
node node_modules/vitest/vitest.mjs run apps/web/src/og/PodiumPoster.test.tsx
```
