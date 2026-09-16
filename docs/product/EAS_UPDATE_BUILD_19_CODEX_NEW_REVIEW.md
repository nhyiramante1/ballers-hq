Status: accepted with fixes

# Build 19 EAS Update — Codex New one-round review

This is a High release/runtime compatibility boundary reviewed at Sol Medium under the owner-mandated active protocol. I reviewed Codex Third's complete submission at `bbe0714` on its settled feature base `bfc00b1`. The implementation composes conflict-free with the current feature tip. No update, build, preview, deployment, production write, migration, feature merge, or main write was performed.

## Decision

- Accept `expo-updates` `~57.0.22`, the SDK 57 recommended package version, and the resolved EAS URL for the existing project.
- Accept the `fingerprint` runtime policy for the owner's stated hard compatibility boundary. Expo's deployment guide still calls `appVersion` the general recommendation and fingerprint experimental, while its runtime-safety guide identifies fingerprint as the stronger option when native compatibility must track native-affecting changes automatically. Here the public version remains `1.0.0` across auto-incremented builds, so `appVersion` would not isolate binaries with different native code.
- Accept build-profile channel separation: internal preview embeds `preview`; TestFlight/App Store production embeds `production`. Runtime version and platform remain independent selection gates.
- Accept the post-render headless launch check. Native startup does not wait for the network, and disabled, current, offline, check, fetch, and reload failures remain on the running bundle.
- Accept the publication, promotion, rollback, OTA boundary, and TestFlight checklist after checking them against the SDK 57 API, current Expo deployment/rollback guidance, and current EAS CLI command contracts.

## One-round P2 correction

The submitted runtime checked only `isAvailable`. In SDK 57, a rollback-to-embedded directive is deliberately returned as `isAvailable: false` and `isRollBackToEmbedded: true`; the documented rollback command therefore would have been ignored forever by this manual launch path.

The review branch now treats either a new update or a rollback directive as actionable, fetches the selected result, and reloads only when the fetch actually returns a new update or rollback. This also contains the check/fetch race where the selected update disappears before download. Independent witnesses cover rollback fetch/reload, the no-result race, and reload rejection in addition to the author's offline/check/fetch cases.

## Evidence

- Resolved public Expo config: SDK `57.0.0`, `runtimeVersion.policy=fingerprint`, correct EAS URL, `checkAutomatically=NEVER`, and zero launch cache wait.
- Focused update plus both-chair regression matrix: 4 files / 20 tests passed.
- All four scoped workspace typechecks passed with direct `tsc --noEmit`. The required `pnpm typecheck` entry point was attempted first, but pnpm refused the temporary external dependency junction with `ERR_PNPM_UNSAFE_MODULES_DIR`; no install was run.
- Collection parity passed at 252 files. `pnpm test:release` was attempted first and hit the same dependency-junction safety refusal before collection; the exact unchanged five-project Vitest configuration was then run directly from the installed local runtime.
- `git diff --check` passed. The source base is the current feature tip and read-only merge-tree composition is clean.

Full reviewer release result: **252 files / 2,783 tests passed in 288.72 s**. This was the single full reviewer suite run; no worker, timeout, lane, or runner setting changed.

Next owner: Claude OG, merge seat. Required reasoning: Sol Medium under the active protocol, with an independent High release pass if the owner requires it. Immediate action: integrate this accepted-with-fixes branch and run the assembled feature gate. Following-stage blocker: a new Build 19 binary and explicit owner authorization are required before any EAS build or update publication; neither is authorized by this review.
