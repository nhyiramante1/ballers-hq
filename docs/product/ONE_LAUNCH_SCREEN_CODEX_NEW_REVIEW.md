Status: accepted

# One launch screen — Codex New review

Reviewed `claude-og/one-launch-screen` at `747dcc3` against its `feature/matchday` parent
`861df17`. No P1, P2, or P3 findings.

## Boundaries checked

- The module-level `preventAutoHideAsync` call runs before the root component renders. The installed
  Expo implementation recommends this global, non-awaited call and resolves the web implementation
  as a no-op.
- Every `LoadingBall` mounted during launch acquires a hold. Back-to-back update, session, and Home
  loaders cancel the pending settle timer, so the native splash remains the only visible launch
  screen until the final hold has been absent for 150 ms.
- The independent five-second cap releases a loader that never unmounts. Release is idempotent,
  clears both timers, and ignores later loaders so ordinary in-app loading screens remain visible.
- An EAS update reload creates a fresh JavaScript context and therefore a fresh launch controller;
  the old context does not need to hide a splash it no longer owns.
- Signed-out entry choices and a cold push directly into a match cannot hold the splash forever:
  when no `LoadingBall` mounts, the root `start()` path releases after the settle interval, with the
  cap as the final guard.
- The older `AnimatedSplashOverlay` implementation is not imported or mounted anywhere, so its
  direct `hideAsync` call cannot bypass the new controller.

## Validation

- Focused launch controller and wiring tests: **2 files, 15 tests passed**.
- Workspace typecheck: shared, database, mobile, and web all passed.
- Diff hygiene: the authored change is limited to the launch controller, its `LoadingBall` and root
  wiring, unit coverage, and the static wiring witness.
- No device build was available in this review worktree, so the native fade was not re-recorded on a
  phone. The owner still performs the visual device check before publication.

No production system, deployment, migration, release branch, or `main` branch was changed.

Next owner: merge seat

Required reasoning: Sol Medium

Immediate next action: integrate the accepted review branch into the app release line and perform
the owner device check before publication.

Blocker before the following stage: owner authorization remains required for merge/publication and
the device-only visual confirmation.
