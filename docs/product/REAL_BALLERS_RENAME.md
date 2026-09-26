Status: submitted

# Real Ballers Build 20 rename

## Scope

The owner made **Real Ballers** the authoritative Build 20 product name. This branch changes the
mutable display identity and active user-facing copy only. Existing surfaces read the product name
from `APP_NAME` wherever practical; it does not add, redraw, or restructure a screen.

Base: `feature/matchday` at `048b792987fe083246c7583943f40fc36a6b8315`.

Branch: `codex-third/real-ballers-rename`.

## Deliberately unchanged

- Workspace and package identifiers: `campus-ball`, `@campus-ball/*`.
- Installed-app identity: bundle/package ID `com.nhyiramante.realballers`, URL scheme
  `realballers`, Expo project ID, runtime/update identity, and public host.
- Storage keys and database identifiers.
- The production legacy squad name `Calvin Ballers` and handle `calvin-ballers`.
- Applied migrations, migration metadata, historical evidence, prior review correspondence, and
  the legacy-squad rename runbook.

`packages/shared/src/config.test.ts` pins the new display identity and those protected installed-app
and legacy-data identifiers together, so a later broad replacement cannot silently cross the
boundary.

## Audit

- Active mobile labels, share/open-in-app copy, update prompts, and generated app metadata use
  `Real Ballers`.
- Active web metadata, public-match copy, moderation and policy surfaces use `Real Ballers`.
- Current release guidance and product briefs use `Real Ballers`; historical records retain the
  name under which the recorded event happened.
- Remaining source/test occurrences of `Calvin Ballers` are the protected legacy squad or comments
  explaining that legacy value. No package, scheme, bundle, storage, migration, or database rename
  is included.
- Generated Expo public config reports `name: Real Ballers`, `scheme: realballers`, and
  `bundleIdentifier` / Android `package: com.nhyiramante.realballers`.
- No Build 20 screen drawing or screen implementation was performed; those remain Claude OG's
  lane. Existing text outputs changed without layout or navigation changes.

## Verification

- Four-project typecheck: shared, database, web (including `next typegen`), and mobile passed.
- Focused rename regression set: 7 files / 60 tests passed, including rendered home- and
  away-chair match actions.
- Full release gate, run once: exact collection parity at 291 files; 291 files / 3,107 tests passed
  in 138.83 seconds.
- Mutation: reverting `APP_NAME` to `Calvin Ballers` failed the display-identity assertion (1/2).
- Mutation: changing `APP_SCHEME` to `realballers-v2` failed the protected-identifier assertion
  (1/2). Both mutations were restored before the green focused and typecheck runs.

The worktree reused an existing installed dependency runtime through ignored junctions, with
workspace-package links resolving to this branch's own source. No dependency, lockfile, migration,
database, deployment, feature branch, or `main` mutation occurred.
