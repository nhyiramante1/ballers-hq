Status: submitted

# Site link-preview evidence

Branch: `codex-third/site-link-preview`  
Base: `origin/main` at `f100c033`  
Assignment: polish backlog #14  
Reviewer: Codex New

## Result

- Added a dedicated 1200×630 Floodlit site card at `/opengraph-image` using the product name, tagline, current palette, football mark, and a compact match/formation illustration.
- Root metadata publishes that card for Open Graph and Twitter/X with `summary_large_image`, dimensions, and descriptive alt text.
- Public match metadata explicitly keeps `/api/og/match/{slug}` for both Open Graph and Twitter/X, so the site-wide card cannot replace the existing live fixture card.

Rendered evidence: [`docs/assets/site-link-preview/site-opengraph.png`](../assets/site-link-preview/site-opengraph.png)

The corrected rendered response is a 1200×630 PNG (114,306 bytes). A live request to `/privacy` emitted:

```text
og:title       Ballers HQ
og:description Know who's actually coming.
og:image       https://ball.nhyiramante.com/opengraph-image
og:image:width 1200
og:image:height 630
twitter:card   summary_large_image
twitter:image  https://ball.nhyiramante.com/opengraph-image
```

## Verification

- Focused metadata tests: 2 files, 3 tests passed.
- `pnpm --filter @campus-ball/web typecheck`: passed.
- Next development server rendered `/opengraph-image` successfully; the saved PNG above was visually inspected at its native dimensions.
- `/privacy` returned 200 and the head tags above.

## Mutation sensitivity

| Mutation | Expected witness |
| --- | --- |
| Remove the Twitter/X site image | `site-metadata.test.ts` fails on the empty image list |
| Replace the match Twitter/X card with the site-wide card | `match-metadata.test.ts` fails on the wrong route |

Both mutations failed at the intended assertion. Each was restored before the final passing run.

## Release boundary

Web-only. No native fingerprint, database, migration, production, deployment, or `main` change was made. Deployment and external link-preview debugger verification wait for reviewer acceptance, merge, and the owner's production go-ahead.
