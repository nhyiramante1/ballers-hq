Status: accepted with fixes

# Web push phase 1 — Codex OG review

Reviewed `codex-new/web-push-substrate@ef63332d` from its settled
`feature/matchday@7884f11f` base.

## Decision

Accepted. The browser substrate is additive and remains disabled by default. The generated worker
owns only `push` and `notificationclick`, has no `fetch` handler or cache use, and is scoped and
registered under `/app/`. The Account state is both rollout-gated and web-gated; permission is
requested only from its explicit action.

The reviewer made two non-functional fixes in this branch:

1. Corrected the submitted evidence's false alternate fingerprint. With a worktree-local locked
   dependency install, the branch tip resolves to the required iOS live-update runtime exactly:
   `0b4273df76854eac2dc3fe993d7ef03aaaf4836d`.
2. Added an explicit witness that even with registration enabled, a non-web runtime returns the
   hidden state. This pins the requirement that the Account control never appears on iOS.

## Verification

- Focused suites: **4 files / 16 tests passed** before the reviewer test addition.
- Mobile typecheck: clean.
- Web typecheck and route generation: clean.
- Real Expo single-page export, flag unset: manifest and worker files present; worker registration
  absent.
- Real Expo single-page export, flag exactly `true`: manifest and worker files present; scoped worker
  registration present.
- Required mutation: adding `self.addEventListener("fetch", ...)` failed
  `owns push and click events, never page traffic or caches`; the mutation was removed.
- Final focused rerun and diff hygiene are recorded on the review commit.

No browser permission prompt or production flag was enabled. No deployment, subscription backend,
VAPID material, or shared delivery path is part of this acceptance.
