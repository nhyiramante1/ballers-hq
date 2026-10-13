Status: submitted

# Web push phase 1 — browser substrate evidence

## Provenance and boundary

- Implemented on `codex-new/web-push-substrate`, rebased onto settled `origin/feature/matchday@7884f11f`.
- Follows the accepted design at `codex-new/web-push-design@2064c14` and Claude OG's acceptance at `claude-og/review-web-push-design@900aecf`.
- This phase adds only the `/app` manifest, push-only worker, export wiring, capability/permission state, and explicit Account prompt.
- `EXPO_PUBLIC_WEB_PUSH_REGISTRATION_ENABLED` must be exactly `true`. It defaults to false; with it false, neither the Account prompt nor worker registration is emitted.
- There is no subscription persistence, VAPID material, server send path, database migration, background cache, request interception, deployment, or production change in this branch.

## Implemented behavior

- The manifest is confined to `/app/`, launches `/app`, uses standalone display, and carries verified 192×192 and 512×512 derivatives of the existing app icon.
- The worker handles only `push` and `notificationclick`. It rejects cross-origin, control-character, backslash, dot-segment, and encoded-separator targets; rejected targets fall back to `/app`.
- A click reuses and focuses an existing same-origin `/app` window when possible, otherwise it opens the safe target.
- Next serves the worker with `Cache-Control: no-cache, max-age=0, must-revalidate`.
- The export script injects the manifest metadata after Expo's single-page export, injects registration only when the rollout flag is true, and fails the build for missing files, wrong scope, flag/registration mismatch, a fetch listener, or cache ownership.
- Account distinguishes unavailable, iOS Home Screen prerequisite, offer, in-flight, enabled, dismissed, blocked, and error states. Permission is requested only from the explicit button action; denial and dismissal do not immediately re-prompt.

## Validation

- Focused Vitest: 4 files, 16 tests passed.
  - capability and permission state
  - Account prompt/state copy and suppression
  - worker event ownership, target confinement, focus/open behavior
  - export integrity and worker response headers
- Mobile scoped typecheck: passed.
- Web route generation and scoped typecheck: passed.
- Real Expo single-page export with registration flag unset: passed; manifest/assets present and registration absent.
- Real Expo single-page export with registration flag exactly `true`: passed; manifest/assets and scoped registration present.
- Icon dimensions: 192×192 and 512×512 verified from decoded PNGs.
- iOS fingerprint: `0b4273df76854eac2dc3fe993d7ef03aaaf4836d`, the required live-update
  runtime, resolved at the submitted branch tip with a worktree-local locked install. The author's
  first evidence value came from a non-canonical dependency/worktree setup and was not the branch's
  runtime; independent review corrected the evidence rather than changing product code.
- Diff hygiene: passed.

The first real export caught that Expo's `single` output did not consume a custom `+html` shell. The final implementation wires and verifies the generated `index.html` in the existing export script instead, and both flag states were then exported successfully. This avoids retaining dead configuration that tests could mistake for deployed behavior.

## Review and later-phase gates

- Independent review is required before integration into the feature line.
- Enabling the flag remains outside this phase and must wait for the reviewed subscription/server phases.
- Browser/device manual checks (desktop Chromium permission lifecycle, installed iOS Home Screen capability, notification delivery and click-through) require the later subscription/send path and a review environment; none is represented as completed here.
