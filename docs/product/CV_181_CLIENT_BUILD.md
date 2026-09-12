# CV-181 client build gate

Continuation source: `origin/claude-new/cv-181-client-build` at `b1be364`  
Continuation branch: `codex-og/cv-181-client-screens`

> **Reassigned by `origin/main` at `37b3296`.** The owner returned screen ownership to Claude New
> while this continuation was being validated. This branch is a durable implementation/reference
> checkpoint only; it is not a review request and must not be merged as Codex OG's completed slice.

## Reachable behavior

`ClientUpdateGate` is mounted at the app root, above the experience-entry overlay. On a native
launch it fetches `/api/client-policy`; every later `AppState` transition to `active` starts another
open, clears only that open's nudge dismissal, and refetches. A person does not navigate to this
feature: below-threshold builds reach it from whatever screen was open when the app launched or
returned to the foreground.

- Below `CLIENT_MINIMUM_BUILD`, a full-screen modal says **Update Calvin Ballers to continue**. It
  has no dismissal action.
- At or above minimum but below `CLIENT_RECOMMENDED_BUILD`, the same root seam says **A newer Calvin
  Ballers is ready** and offers **Not now**. Dismissal lasts only for that open.
- A request, status, or response-shape failure supplies no new answer. With no prior policy the gate
  stays absent; with a prior policy the reducer keeps it, so going offline is not a route around an
  already-known minimum.

## Store destination: owner option B

`APP_STORE_URL` is the complete HTTPS destination served beside the thresholds. This keeps App
Store or TestFlight routing out of an obsolete binary and leaves frozen `config.ts` unchanged from
its pre-CV-181 state. The server and client both reject missing, malformed, and non-HTTPS values.
iOS then shows manual search instructions instead of a dead button. Android continues to derive its
`market://` destination from the permanent bundle id.

The public policy request carries `X-Client-Build` too. The endpoint remains unauthenticated because
a blocked client must be able to learn how to update before sign-in.

## Verification boundary

The policy, fetch boundary, both visible states, action hierarchy, this-open dismissal, header
propagation, and fail-open cases are ordinary focused tests. The `AppState` subscription is still a
native provider-wiring seam; per the dispatch it is named here rather than protected by another
source-reading guard.

The first build-19 TestFlight install must still prove `X-Client-Build: 19` in Vercel logs. No unit
test can prove that EAS embedded the expected native build number. `expo-application` and the
lockfile change inherited from `b1be364` also remain held off `main` until build 18 is approved.

## Author evidence

- Focused mobile/web suites: 7 files / 87 tests passed.
- Mobile, web, and shared scoped typechecks passed.
- Collection parity passed at 213 files.
- Adding a **Not now** escape to the minimum-build block failed 2 of 3 screen cases; accepting a
  non-HTTPS store destination failed the dedicated server policy case. Both mutations were restored.
- No full release suite, deployment, production write, or live service check ran.

**Next owner:** Claude New, High.

**Immediate action:** compare these notes and implementation against the owner-returned CV-181
screen assignment, then adopt, revise, or discard them on Claude New's own scoped branch.

**Following-stage blocker:** build 18 approval before merging this native-dependency branch, then a
build-19 TestFlight/Vercel-log check that the binary reports `X-Client-Build: 19`.
