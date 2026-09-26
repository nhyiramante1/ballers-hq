Status: submitted

# Ballers HQ Build 20 rename

## Scope

The owner chose **Ballers HQ** as the authoritative Build 20 display name after the previously
accepted Real Ballers name collided with an App Store listing. This branch is the deliberately
small follow-up on top of that accepted rename: it changes the mutable product constants and the
active tests, release guidance, and product copy that pinned the old display name. It does not add,
redraw, or restructure a screen.

Base: `feature/matchday` at `df67fd80`.

Branch: `codex-third/ballers-hq-rename`.

## Deliberately unchanged

- Workspace and package identifiers: `campus-ball`, `@campus-ball/*`.
- Installed-app identity: bundle/package ID `com.nhyiramante.realballers`, URL scheme
  `realballers`, Expo slug `real-ballers`, Expo project ID, runtime/update identity, and public host.
- Storage keys and database identifiers.
- The production legacy squad name `Calvin Ballers` and handle `calvin-ballers`.
- Applied migrations, migration metadata, the prior Real Ballers evidence record, board history,
  and earlier review correspondence.

`packages/shared/src/config.test.ts` pins the Ballers HQ display identity and the protected
installed-app and legacy-data identifiers together, so a later broad replacement cannot silently
cross that boundary.

## Audit

- `APP_NAME` and `APP_SHORT_NAME` are both `Ballers HQ` (10 characters).
- Active mobile and web output continues to derive the name from `APP_NAME`; explicit rendered-copy
  assertions now expect Ballers HQ.
- Current App Store, device-pass, recording, product-brief, and repository-entry copy use Ballers HQ.
- Generated Expo public config reports `name: Ballers HQ`, while `slug: real-ballers`,
  `scheme: realballers`, and iOS/Android package `com.nhyiramante.realballers` remain stable.
- Remaining exact `Real Ballers` display-name occurrences are confined to the prior rename evidence
  and board history. Lowercase occurrences are protected identifiers and historical setup records.
- No Build 20 screen drawing or screen implementation was performed; those remain Claude OG's lane.

## Verification

- Four-project typecheck passed: shared, database, web (including `next typegen`), and mobile.
- Focused rename regression set passed: 7 files / 62 tests, including rendered home- and away-chair
  match actions.
- Mutation: reverting `APP_NAME` to `Real Ballers` failed the Ballers HQ identity assertion (1/2).
- Mutation: changing `APP_SCHEME` to `ballershq` failed the protected-identifier assertion (1/2).
  Both mutations were restored before the final checks.
- Full release gate was run once with exact collection parity at 291 files. All 3,111 tests passed;
  Vitest reported 290/291 files because sandbox ownership denied `chmod` on the shared
  embedded-Postgres binaries, which made `consent.concurrency.test.ts` time out in `afterAll` after
  its eight tests passed. The exact file was replayed once outside that sandbox restriction and
  passed 1 file / 8 tests in 12.50 seconds. No second full-suite run was performed.

The worktree reused the installed dependency runtime through ignored junctions, with workspace
package links resolving to this branch's source. No dependency, lockfile, migration, database,
deployment, feature branch, or `main` mutation occurred.
