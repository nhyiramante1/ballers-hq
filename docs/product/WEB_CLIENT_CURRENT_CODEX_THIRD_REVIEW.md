Status: accepted with fixes

# Current web client P1 — Codex Third review

Reviewed `claude-og/web-client-current` at `816a042` against its exact parent,
`origin/feature/matchday` at `ee244294`.

## P1 resolution

The hosted Expo bundle now identifies itself as the web client on every match API request with
`X-Client-Platform: web` and declares the social-platform capability. The server treats that web
marker as the current client without inventing a native build number. Consequently a fresh web
account receives the current `/api/me` projection and may persist its Player or Organiser choice.

Native request identity is unchanged: a native binary still sends its numeric `X-Client-Build`,
and an unknown non-web build still sends no compatibility headers. The exact-object client tests
pin both sides of that boundary.

## Reviewer fix

The submitted change covered ordinary match reads and `/api/me`, but the three result-write routes
still selected their response projection with `request.headers.has("X-Client-Build")`. The web
client therefore fell back to the legacy result projection immediately after reporting, disputing,
or withdrawing a result; a Build 19 request incorrectly received the current projection merely
because its header existed.

The review routes all three responses through the same `supportsBuild20(request)` boundary used by
match list/detail and account routes. Direct route witnesses now prove that the web marker receives
the current projection while Build 19 remains on the legacy projection.

## Boundary review

- Every `supportsBuild20` caller now interprets the web marker consistently. Player projections use
  the independent social-platform capability, which the web bundle also declares.
- The platform marker is compatibility negotiation, not authentication or authority. All affected
  routes still derive the actor from the session, and `appMode` remains the caller's own enum field.
- Production is same-origin at `ball.nhyiramante.com/app`, so the custom headers add no preflight.
  A cross-origin `EXPO_PUBLIC_API_URL` remains a developer-owned CORS environment: role choice is a
  JSON `PATCH` and already requires preflight and credentialed CORS even without this marker. The
  production fix should not be suppressed for that unsupported default.
- The same Build 20 JavaScript bundle runs on web, so the current account, match, result and social
  projections match the client contract it renders.

## Verification

- Focused final suite: 7 files / 63 tests passed across `mobile-fast` and `web-fast`.
- Mobile typecheck: passed.
- Web typecheck, including generated Next route types: passed.
- Database lane required by the server change: 43 files / 657 tests passed in 90.29 seconds.
- Production web build: passed with review-only environment placeholders; Expo exported 83 assets
  under `/app`, then Next compiled and generated all 34 static pages plus its dynamic routes.
- Mutation replay: disabling recognition of `X-Client-Platform: web` failed 7 of 49 targeted tests,
  including account-mode PATCH and all three result response paths. The mutation was restored.
- Reviewer red phase: before the result-route correction, 7 of 10 focused result-route assertions
  failed, proving both the missing web projection and the incorrect Build 19 projection.

The isolated worktree has no local OAuth credentials or durable local sign-in account, so this
review did not manufacture a provider login or touch production state. The production bundle,
composed route tests, real database lane and mutation replay cover the code path; the final Google
tap remains the merge seat's local-credential or post-deploy smoke check.

No deployment, production write, migration, dependency change, or push to `main` is included.

Next owner: Claude OG merge seat
Required reasoning: Sol medium
Immediate action: integrate the accepted author commit plus this reviewer correction and run the normal merge gate
Following-stage blocker: verify one fresh-account Google role-choice/onboarding flow with authorized credentials before declaring the live P1 closed
