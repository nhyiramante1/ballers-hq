Status: submitted

# “How I built this” evidence

Branch: `codex-third/how-i-built-this`  
Base: `origin/main` at `7d815940`

## What changed

- Added a large browser-window card below “How it works” on the signed-out web home.
- The whole card opens the live Ballers HQ deep dive at
  `https://nhyiramante.com/projects/ballers-hq`.
- Reused the deep dive's real 1280 × 800 preview asset and its published opening copy.
- Used only the web app's established semantic colour tokens.
- Kept the layout phone-first and preserved light and dark system themes.

The public copy contains no em dashes. The owner must read and approve the copy before this
branch is merged to `main`.

## Visual evidence

| View | Light | Dark |
| --- | --- | --- |
| Phone, 390 × 844 | [PNG](./evidence/how-i-built-this-phone-light.png) | [PNG](./evidence/how-i-built-this-phone-dark.png) |
| Laptop, 1440 × 900 | [PNG](./evidence/how-i-built-this-laptop-light.png) | [PNG](./evidence/how-i-built-this-laptop-dark.png) |

The screenshots were captured from the real Next.js home page at those CSS viewport sizes.

## Verification

- `pnpm test -- apps/web/src/components/home/how-i-built-this.test.tsx apps/web/src/app/pitch-backdrop-token.test.ts --project=web-fast`
  - 2 files, 7 tests passed.
- `pnpm --filter @campus-ball/web typecheck`
  - passed.
- Focused coverage proves the live destination, real preview asset, published copy, placement after
  “How it works”, absence of em dashes, and absence of literal colour values.

No push to `main`, deployment, or production change is included.
