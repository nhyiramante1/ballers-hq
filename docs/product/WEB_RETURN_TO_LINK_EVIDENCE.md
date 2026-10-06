Status: submitted

# Web link survives sign-in

Branch: `codex-third/web-return-to-link`  
Base: `origin/feature/matchday` at `ff30a396`

## Result

A signed-out visitor entering through `/app/m/<slug>` or `/app/s/<handle>` now carries that
destination into the web sign-in URL. The Google OAuth callback returns directly to the requested
match or squad route, so the Expo router can resolve it with the new session instead of rebuilding
at bare `/app`.

Native behavior is unchanged: iOS and Android still push `/sign-in` and do not receive a web
callback override.

## Redirect boundary

`returnTo` is treated as untrusted input. The callback accepts only a relative, normalised path at
`/app` or below it. It refuses:

- absolute and protocol-relative URLs;
- paths outside `/app`;
- dot-segment paths that normalise outside `/app`;
- backslash and control-character variants;
- `/app/sign-in`, which would complete OAuth into a sign-in loop; and
- a configured app root other than exact `/app`.

Every refusal falls back to `/app`; none can become an external redirect.

## Verification

- Focused tests:
  `pnpm test -- apps/mobile/src/view-models/sign-in.test.ts apps/mobile/src/screen-tests/sign-in-pending.test.tsx apps/web/src/app/web-app-hosting.test.ts --project=mobile-fast --project=web-fast`
  - 3 files, 26 tests passed on the final tree.
- Mobile typecheck: `pnpm --filter @campus-ball/mobile typecheck` passed.
- Web typecheck: `pnpm --filter @campus-ball/web typecheck` passed.
- Production build: `pnpm --filter @campus-ball/web build` passed with the ignored local development
  environment. Expo exported 83 assets and its browser bundle to `/app`; Next compiled and generated
  all 34 static pages plus its dynamic routes.
- Mutation probe: broadening the accepted callback from `/app/...` to any relative path made the
  focused suite fail on `/m/friday`, proving the open-redirect boundary is observed. The mutation was
  restored before the final run.

No deployment, production sign-in, native runtime change, or push to `main` is included. A real
Google round trip remains a post-deploy smoke check because the provider controls the external leg.
