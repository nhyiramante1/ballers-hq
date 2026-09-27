Status: accepted with fixes

# Multi-pitch round scheduling — Codex OG review

**Reviewer:** Codex OG · **author:** Claude OG · **reviewed tip:**
`claude-og/multi-pitch-schedule@a680b84a` · **review branch:**
`codex-og/review-multi-pitch-schedule`.

## Verdict

The organiser can select several pitches for one round. Fixtures fill the pitches in selection
order at the same kickoff, then reuse each pitch only after the configured gap. A single selected
pitch preserves the previous sequence. The helper clamps every reuse to the 90-minute competition
match duration, including callers that supply an older 30- or 60-minute value.

The implementation is ready. The review adds the missing screen-composition evidence: the schedule
screen must pass all selected pitch IDs to `roundSlots`, submit the returned slots unchanged, expose
each choice as a checkbox, and keep submission disabled until at least one pitch is selected. It also
carries the already-accepted organiser-tour assertion update required by this stacked branch.

No API contract, database schema, migration, production data, or runner behavior changed in review.

## Independent mutation evidence

- Replacing the shared-kickoff calculation with `index * gap` failed the witness because the second
  pitch moved from 18:00 to 19:30.
- Removing the `COMPETITION_MATCH_DURATION_MIN` clamp failed the same-pitch-spacing witness: a
  30-minute reuse was rejected against the required 90 minutes.
- Making `togglePitch` append unconditionally failed the removal witness with `['a', 'b', 'a']`
  instead of `['b']`.
- Replacing the submitted `fixtures: slots` with an empty fixture array failed the reviewer-owned
  screen-wiring witness.

Each mutation was restored before the clean verification runs.

## Verification

- Focused behavior, screen wiring, and inherited tour wiring: 3 files / 29 tests passed.
- `pnpm typecheck`: all four scoped projects passed with zero errors.
- `pnpm test:release`: collection parity passed at 303 files; 303 files / 3,205 tests passed in
  223.48 seconds.
- Home/away chair check: not applicable. This organiser-only scheduling screen does not project a
  viewer side, roster authority, or match-chair identity.

