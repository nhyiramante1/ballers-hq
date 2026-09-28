Status: in progress

# Pending squad invitation notice — evidence

## Scope

- Branch: `codex-new/pending-invite-notice`
- Base: `feature/matchday@55c62049`
- Claim: `93ab1ef6` (`start: pending squad invite notice`)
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

- Pending final probes.

## Validation

- Focused entry-flow/mobile tests: **7 files / 55 tests passed**.
- Mobile typecheck: passed.
- Collection parity and the single full release gate: pending final settled-base validation.

## Review request

- Pending final settled-base validation and submission.
