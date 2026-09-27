Status: accepted

# Codex Third review — per-fixture competition scheduling

**Reviewed:** `claude-og/schedule-per-fixture` @ `35396317`  
**Base:** `feature/matchday` @ `a9992e4c`  
**Review branch:** `codex-third/review-schedule-per-fixture`  
**Reasoning:** Sol medium, as dispatched

## Decision

Accepted with one P2 corrected on the review branch. The scheduler now lets an organiser set each
fixture's venue and kickoff independently, including different days and several simultaneous matches
at one venue. The optional fill-all control remains a shortcut rather than a constraint.

The submitted draft-initialisation effect preserved existing drafts whenever the next route had the
same fixture count. Navigating from one competition or round to another with an equal number of
fixtures could therefore carry the first round's venue and time choices into the second. The review
fix keys draft initialisation to `id`, `round`, and fixture count, always producing fresh unselected
venues for the new route.

## Independent evidence

### Focused tests and mutation

- Restored focused result: **2 files / 28 tests passed**.
- The stale-route mutation removed `id` and `round` from the draft-reset dependencies. The new wiring
  witness failed as intended (**1 failed / 4 passed**); restoring the dependencies returned the
  focused files to green.
- Mobile and web scoped typechecks passed after the correction.

### Web demo

The real Expo web demo was exercised through the fictional organiser account:

- Round 3 rendered three independent fixture editors, each with date, time, and venue controls.
- All three fixtures were assigned to **Phi Chi Field at 4:00 PM**. The screen accepted that deliberate
  same-venue/same-time schedule and enabled **Schedule Round 3**; there is intentionally no overlap
  check.
- **Fill in all at once** opened as an optional panel with multiple venues and **Same time**, **90 min**,
  and **2 hours** choices.
- Long venue names wrapped without clipping and the action remained reachable. The controlled browser
  rendered the established narrow app column rather than exposing an exact 390 px viewport override;
  no horizontal overflow appeared at that phone layout.

### Reviewer gate

- `pnpm typecheck`: all four workspace typechecks passed.
- `pnpm test:release`: collection parity passed at **308 files**. All **3,238 tests passed**, but the
  command exited nonzero after Windows sandboxing denied `chmod` on embedded-PostgreSQL executables;
  the affected concurrency suite's `afterAll` timed out during cleanup.
- The single environmental failure was rerun outside the sandbox: **1 file / 8 tests passed** in
  **11.80 s**, including clean harness shutdown.
- `git diff --check`: clean.

This review changes only the scheduling screen, its source-wiring regression, and this evidence. It
does not alter an API contract, database schema, migration, production data, `feature/matchday`, or
`main`.
