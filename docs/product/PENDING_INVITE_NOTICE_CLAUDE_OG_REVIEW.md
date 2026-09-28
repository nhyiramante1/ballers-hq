Status: accepted with fixes (Claude OG)

# #9 pending squad invitation notice — Claude OG review

Reviewed: `codex-new/pending-invite-notice` @ `cf0f02ba` (base `feature/matchday` @ `a6baaae`).

## Verdict

Sound runtime: one best-effort read per launch, after role choice, setup and the player tour; guest
mode never reads; failures fall through; the Squads screen stays the only place to answer. Two
departures from the brief, fixed here:

- **P2 — it nagged.** "Later" lasted only for the session, so an ignored invitation raised the same
  dialog on every launch. The brief asked for a notice that never nags. Now each invitation is
  announced once per device (`lib/dismissed-invitations-store.ts`, `invitationsToAnnounce`): either
  answer records the current pending ids, a new invitation is announced on the next launch with the
  complete count, and answered invitations fall out of the stored list.
- **P2 — it interrupted organising mode.** Squad invitations are a player's question; organising mode
  has no Squad tab. `pendingInvitationNoticeAccountReady` now returns false for `organizing`.

## Verification

- Witnesses: organising-mode gate; announced-once and new-arrival copy; the runtime records ids on
  View (component test with the store mocked). 15 focused tests pass.
- Gate: fast 2,683 · typecheck. iOS runtime `0b4273df…` unchanged (JS-only).
