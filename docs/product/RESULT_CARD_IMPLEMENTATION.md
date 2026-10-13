Status: ready for review

# Shareable match result card implementation

Branch: `codex-new/result-card`

## Delivered boundary

- The existing `/api/og/match/[slug]` route keeps its 1200×630 fixture card before full time.
- Completed and settled matches render the selected Poster at 1080×1350 by default.
- `?format=story` renders 1080×1920. `?theme=light` and `?theme=dark` select the Floodlit palette.
- The public match page declares the finished Poster as its Open Graph image with exact dimensions.
- A settled match shows the Poster above the existing personal rating result and offers **Share result**.
- iOS downloads the PNG to the Expo cache and gives React Native Share a local `file://` URL.
- Web shares an image `File` when supported, otherwise downloads the PNG.

## Data and privacy boundaries

- A score appears only from the existing undisputed public final result.
- Before reveal, the card contains no MVP and no rating.
- MVP candidates require at least `MIN_RATERS_TO_APPLY` raters and use the app's whole-number rating scale.
- Private or suspended profiles cannot become the public MVP.
- A candidate who blocked another participant is excluded so the universal public image cannot restore their identity across that block.
- Ties resolve by rater count, then public display name and user id for stable output.
- No goals or assists are inferred. MVP copy says how many players voted.

## Runtime boundary

`expo-file-system` is declared at exactly `57.0.2`, the version already present in the lockfile and native runtime. No native project, runtime, schema, migration, deployment, or production data changed.

## Evidence

The four PNGs in `docs/product/result-card-evidence/` were produced by the real Next `ImageResponse` renderer from a local, non-production copy of the owner-named 13 October match shape:

- `poster-dark-feed.png`, 1080×1350
- `poster-light-feed.png`, 1080×1350
- `poster-dark-story.png`, 1080×1920
- `poster-light-story.png`, 1080×1920

The local fixture's names, 3:2 score, attendance and MVP values are illustrative. The script performs no network or production reads.

## Validation

- Focused Vitest: 11 tests across MVP/headline selection, revealed and unrevealed OG rendering, and native/web share behavior.
- Mobile TypeScript: passed.
- Next route type generation and web TypeScript: passed.
- Real `ImageResponse` render: all four size/theme variants rendered and visually inspected.

No full release suite was run. The independent reviewer owns the requested broader gate.
