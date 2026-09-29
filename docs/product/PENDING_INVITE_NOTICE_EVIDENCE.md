Status: submitted

# Pending squad invitation notice — evidence

## Scope

- Branch: `codex-new/pending-invite-notice`
- Assigned base: `feature/matchday@55c62049`
- Settled review base: `feature/matchday@a6baaaef` (the branch first absorbed `2c68a61f`, then
  refreshed again after C3 advanced the shared line)
- Claim: `93ab1ef6` (`start: pending squad invite notice`)
- Implementation: `4cdce176`; runtime-boundary tests: `01470e84`
- Owner brief: an invitee should see that a squad invitation is waiting when the app opens, rather
  than finding it only after navigating to the invitation list.

No invitation, membership, server, persistence, notification, migration, native, build, deployment,
or production semantics change. The existing viewer-scoped invitation endpoint and Squads answer
screen remain authoritative.

## Implemented boundary

- The app makes one best-effort viewer-scoped `listMyInvitations` read per mounted real-account
  session after role choice, onboarding, and the player tour are settled.
- No pending rows means no UI. One row names its inviter and squad; several rows state the complete
  pending count rather than pretending one invitation is the only one.
- The house alert offers **Later** and **View invitations**. Later dismisses only for this app
  session, so an unanswered invitation is announced again on a later launch. View routes to the
  existing Squads screen, which remains the only accept/decline surface.
- Guest mode never reads or displays the disposable demo world's invitations. Failures fall
  through without blocking the app; signed-out and offline surfaces keep their existing ownership.
- The runtime is mounted once beside the existing setup/tour redirects. A ref closes the probe after
  its first complete answer, so route changes cannot turn the opening notice into a navigation-time
  popup loop.

## 390 × 844 web-demo evidence

- [Opening notice](../assets/pending-invite-notice/open-notice-390.png) — the named invitation is
  readable over Home with one preferred route to the answer screen and one explicit deferral.
- [Invitation destination](../assets/pending-invite-notice/invitation-list-390.png) — **View
  invitations** reaches the existing row with Join and No thanks; the new notice does not duplicate
  answer semantics.

The capture used a temporary local guest/mock display seam only because the clean screenshot
browser has no real account session. The committed gate remains `mode === 'real'`; the mock invitee
override, forced dialog, capture script, and demo-checkout edits were all restored before validation.

## Mutation evidence

Each mutation was applied alone, observed failing, and restored before the clean gate:

| Removed or corrupted boundary | Observed witness |
|---|---|
| Let guest mode pass the cheap gate | 2/12 failed: the pure real-account gate and the runtime no-read assertion |
| Bypass role choice and onboarding | 2/12 failed: account readiness and the retryable entry-obligation runtime |
| Treat an owed player tour as settled | 1/6 failed: the player-tour ordering assertion |
| Return a notice for an empty invitation list | 1/6 failed: the ordinary empty-state assertion |
| Replace the one-invite sender/squad copy with generic copy | 1/6 failed: the personalised-copy assertion |
| Collapse a multi-invite result to a singular message | 1/6 failed: the complete-count assertion |
| Omit the completed-probe transition | 1/6 failed: the once-per-launch runtime assertion |
| Route the preferred action home instead of to `/squads` | 1/6 failed: the destination assertion |
| Surface a speculative notice after a failed account read | 1/7 failed: the best-effort fall-through assertion |

## Validation

- Focused feature gate after all restored probes: **2 files / 13 tests passed**.
- Workspace typechecks: shared, database, mobile, and web (including `next typegen`) passed.
  The root `pnpm typecheck` wrapper itself refused the intentionally external dependency junction
  before running scripts (`ERR_PNPM_UNSAFE_MODULES_DIR`); no install was performed. The same four
  workspace scripts were therefore run directly against local package junctions and all passed.
- Collection parity: **318 files**, passed.
- Single full `test:release` execution: **318 files / 3,309 tests passed** in **134.80 s**. The
  production source was final. The focused error-path witness was added afterward as validation-only
  work and passed in the 13-test feature gate; the independent reviewer therefore owns the next full
  run, expected to collect one additional test.
- Diff hygiene: passed after every mutation was restored.

## Review request

Independent one-round review requested. Verify the launch-time ownership boundary, the one-probe
lifetime, the existing `/squads` answer path, the two 390 × 844 captures, and the mutation table.
No production, server, schema, native, build, release, or publication action is requested.
