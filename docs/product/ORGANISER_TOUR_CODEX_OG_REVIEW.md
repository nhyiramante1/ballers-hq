Status: accepted with fixes

# Organiser tour skip — Codex OG review

Reviewed `claude-og/organiser-tour` at `6ab6d195` against the accepted
`claude-og/role-choice` base at `9d86653`. Review branch:
`codex-og/review-organiser-tour`.

## Verdict

The change is ready to integrate after one reviewer-owned P2 test correction. The platform-neutral `tourAppliesTo` rule correctly keeps the
existing player walkthrough for playing and legacy/missing modes while excluding organising mode.
The three consumers preserve that boundary:

- onboarding sends organisers directly home and players to the tour;
- `TourRedirect` runs only in the real experience and cannot redirect an organiser to the tour;
- Account omits “Show me around” for organisers while retaining it for players.

Because `_layout.tsx` mounts `TourRedirect` inside the real-experience branch, guest demo does not
run it. Account obtains the server-stated app mode from the experience provider and applies the
same shared rule, so its organising/demo presentation cannot expose the replay row.

## Evidence

- Clean focused suite: `apps/mobile/src/view-models/tour.test.ts` — 1 file / 19 tests passed.
- Scoped mobile typecheck: 0 errors.
- Mutation `tourAppliesTo(...) => true`: killed by the organising-mode case.
- Mutation `tourAppliesTo(...) => false`: killed independently by playing mode and the legacy
  missing-mode case (2 failures).
- Restored implementation rerun: 1 file / 19 tests passed.
- Updated three pre-existing source-wiring assertions to describe the accepted organiser branch
  rather than the superseded player-only source shape: 1 file / 8 tests passed. This correction
  changes tests only; the old assertions caused the clean release gate's only three failures.
- Read all three runtime call sites and the `_layout.tsx` experience boundary; no alternate tour
  entry or organiser-only bypass was found.

No production behavior, shared fixtures, runner configuration, or collection rules were changed
by this review. The full release run collected exactly 298 files and exposed only the three stale
wiring assertions corrected above; its remaining 297 files / 3,162 tests passed before correction.
