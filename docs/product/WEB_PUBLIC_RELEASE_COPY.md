Status: submitted

# Build 20 public web release copy

## Scope

This branch ports the accepted public release copy onto the Build 20 feature line so the website
and installed app switch to Ballers HQ together.

Base: `origin/feature/matchday` at `00264f19`.

Branch: `codex-third/web-release-copy-b20`.

## Ported behavior

- `/beta` remains available so old shared links do not break, but it is now **Get Ballers HQ**:
  a validated App Store destination, web sign-in, a short product explanation, and policy/support
  routes. It no longer asks for testers, promises TestFlight invitations, or publishes an obsolete
  known-gaps list.
- Missing or unsafe `APP_STORE_URL` values render a support fallback rather than a bad link.
- The landing-page entry is **Get the app**, and Support points people to the in-app **Send
  Feedback** action rather than TestFlight.
- The page uses Build 20's existing `APP_NAME = "Ballers HQ"`; the temporary `PUBLIC_APP_NAME`
  compatibility bridge from the production-based source branch is deliberately absent.

The production-only squad-link files were not resurrected during the port. They are absent at this
feature checkpoint and remain owned by their accepted production integration path.

## Release boundary

- This branch is submitted alone for review and does not merge itself into `feature/matchday`.
- Nothing here goes directly to `main`; the website name changes only when Build 20's web half is
  approved for production.
- Native bundle/package ID, scheme, slug, storage keys, migrations, and legacy squad identity stay
  unchanged.

## Verification

- Focused verification: 2 files / 6 tests passed for the app-access and policy surfaces.
- Four-project typecheck passed (shared, database, web after `next typegen`, and mobile).
- Full release-equivalent gate passed exact collection parity at 295 files and then 295 files /
  3,128 tests in 170.57 seconds. The repository parity script and Vitest were invoked directly
  because pnpm refuses a dependency junction whose resolved target is outside this worktree.
- Mutation: bypassing `readAppStoreUrl` failed the unsafe-URL regression (1/2).
- Build 20 identity is covered by the existing shared-config assertions; this port adds no second
  naming constant.
- Home/away chair check: not applicable. This delta reads no match authority, squad side, player
  roster, or chair identity.
- Browser QA at 1100 × 720 in the Codex browser, retained in this task's transcript:
  - `Build20-Web-GetApp-desktop`: `/beta`, title **Get Ballers HQ · Ballers HQ**, support link,
    safe fallback CTA, web sign-in, three feature cards, policy links, and Ballers HQ footer.
  - `Build20-Web-Landing-GetApp-desktop`: signed-out landing page with the new **Get the app** nav
    and Ballers HQ identity; the local demo lookup was represented as no seeded demo row.
  - `Build20-Web-Support-desktop`: current **App support** and **Send Feedback** wording in the
    established policy-page layout.

No dependency, lockfile, migration, database, deployment, feature branch, or `main` mutation
occurred.
