# Ballers HQ

Ballers HQ helps campus football squads know whether a match is happening. Players can commit right away, join if the squad reaches a minimum turnout, or decline. When the match qualifies, the squad gets a confirmation. Players can check in at the pitch, see lineups, and catch up on results afterward.

[Open Ballers HQ](https://ball.nhyiramante.com/) · [Download on the App Store](https://apps.apple.com/us/app/ballers-hq/id6802320742)

## Screenshots

These web and iOS captures show fictional demo data.

| Match dashboard | Match check-in | Autumn League on iOS |
| --- | --- | --- |
| <img src="docs/readme-media/match-dashboard.png" alt="Dashboard with confirmed turnout and a pitch lineup" width="470"> | <img src="docs/readme-media/match-check-in.png" alt="Phone-size match view with squad turnout and a check-in button" width="215"> | <img src="docs/readme-media/autumn-league-ios.jpg" alt="Autumn League standings and upcoming fixtures on iOS" width="215"> |

## Architecture

| Directory | Role |
| --- | --- |
| `apps/web` | Next.js web app, public match pages and share cards, and the API used by both clients |
| `apps/mobile` | Expo and React Native app, on the App Store for iOS |
| `packages/shared` | Shared API contracts, types, validation, and domain logic |
| `packages/db` | PostgreSQL schema, Drizzle migrations, and database tooling |

The monorepo uses TypeScript and pnpm. Better Auth manages sign-in. PostgreSQL runs on Neon.

## Development and testing

Use Node.js 20 or later and pnpm. Install the workspace dependencies with `pnpm install`. For local web development, use `.env.example` as a reference for `apps/web/.env.local` and point it at a development database. Start the web app with `pnpm --filter @campus-ball/web dev`.

`pnpm test:fast` runs Vitest unit, component, and request tests across the shared packages and both apps. The repository also has database integration tests for persistence and authorization, plus concurrency tests for operations that must remain consistent when requests overlap. Run the workspace type checks with `pnpm typecheck`.

## How it was built

Nhyira Mante directs product and engineering for Ballers HQ. He assigns scoped implementation and independent review to Claude Code and Codex, then reviews the evidence and makes the product and release decisions. That workflow gives changes a second technical review while keeping accountability with the owner. [Read how Ballers HQ was built](docs/HOW_IT_WAS_BUILT.md).

All rights reserved.
