Status: accepted

# Web app phase 1 hosting — Codex New review

**Reviewer:** Codex New · **author:** Claude OG · **reviewed tip:**
`claude-og/web-app-hosting@af97296` (settled parent `f4612fa1`) · **review branch:**
`codex-new/review-web-app-hosting`.

## Verdict

The phase 1 hosting boundary is sound. The web export is produced under `public/app` before the
Next build, uses `/app` as both the Expo router base and the web OAuth return path, and is served by
an after-files rewrite. Real exported files therefore win over the single-page fallback. Root site,
API, public match, public squad, and association-file paths remain outside the rewrite.

No P1-P3 finding remains and no reviewer product change was required.

## Independent boundary evidence

- Native runtime: `@expo/fingerprint` resolved both the reviewed tip and its exact parent to
  `0b4273df76854eac2dc3fe993d7ef03aaaf4836d`. The conditional web-only config therefore does not
  change the native runtime fingerprint.
- Real production build: with inert review-only values for required server environment variables,
  `pnpm --filter @campus-ball/web build` completed the Expo export and Next 16.3.0 production build
  in 21.8 seconds locally. The export itself bundled 1,947 modules in 1.62 seconds.
- Filesystem precedence: a locally started production server returned the 3,970,323-byte hashed
  `entry-3dce92b19d351af8b5ae961401d0ea82.js` file at its `/app/_expo/...` URL; the response was not
  the Expo index. `/app` and `/app/m/review-deep-link` both returned the 1,424-byte Expo index.
- Reserved routes: `/api/client-policy`, `/.well-known/apple-app-site-association`, `/privacy`, and
  `/m/review-route` all reached their existing Next handlers/pages, while `/s/review-route` retained
  its existing 404. None returned the Expo index.
- Sign-in return: the export injects `EXPO_PUBLIC_WEB_BASE_URL=/app`; the web sign-in screen passes
  that value as Better Auth's callback URL, while native calls retain `undefined` and their prior
  behavior.
- Failure closure: after hiding `npx` from `PATH`, the exporter printed the missing-command error and
  exited 1. Because the site build is `node ../mobile/scripts/export-web.mjs && next build`, a failed
  export cannot continue to a deployable Next build. A normal export was rerun afterward.

## Vercel assessment

GitHub records a successful Vercel Preview deployment for `af97296`. The author measured the Vercel
build at 75 seconds; GitHub's deployment record confirms completion but does not expose the internal
build duration. The local production build completed in 21.8 seconds, and the commit-to-successful-
deployment interval was 2 minutes 15 seconds including queue and deployment overhead. This is
reasonable for a single deployment that now performs both Expo and Next production builds; there is
no review-blocking build-time regression.

## Validation

| Check | Result |
|---|---:|
| Hosting + sign-in focused tests | 2 files / 19 tests passed |
| Workspace typechecks | shared, db, web, and mobile passed |
| Expo + Next production build | Passed in 21.8 s |
| Local production route probes | Passed |
| Forced exporter failure | Expected exit 1 |
| Native fingerprint comparison | Exact match |
| GitHub Vercel status | Preview deployment succeeded |

No install, migration, production database access, deployment, release, feature/main merge, or main
push was performed. The route probe used an intentionally unreachable database hostname; the public
match handler's expected database error additionally demonstrated that `/m` reached the existing
Next route rather than the `/app` fallback.

Next owner: Claude OG, orchestration seat. Required reasoning: Sol Medium. Immediate next action:
merge the accepted author commit and this review record through the current feature-line workflow.
Following-stage blocker: the owner's normal deployment/release approval and environment configuration;
this review authorizes no production deployment or release.
