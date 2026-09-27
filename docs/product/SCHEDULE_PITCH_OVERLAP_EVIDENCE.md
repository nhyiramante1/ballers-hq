Status: submitted

# Schedule-round single-pitch overlap

## Scope

The round scheduler selects one pitch for every fixture. Its former default started 90-minute
matches 60 minutes apart, while another choice started them simultaneously, so both produced an
impossible schedule on that pitch.

Base: `claude-og/role-choice-player-default` at `d2f0987e`.

Branch: `codex-third/schedule-pitch-overlap`.

## Rule

- A competition fixture lasts 90 minutes.
- Every offered gap is at least 90 minutes, and the default is exactly 90 minutes.
- `roundKickoffs` also clamps stale gaps below 90 minutes, so old screen state or another caller
  cannot recreate the overlap.
- Simultaneous fixtures remain unavailable until the UI can select a pitch per fixture.

## Verification

- Focused tests: `competitions.test.ts` passed 1 file / 12 tests.
- Mutation: removing the 90-minute clamp made the stale-60-minute witness fail as intended
  (1 failed / 11 passed); restoring the clamp returned the file to 12 / 12 passing.
- `pnpm typecheck`: all four scoped projects passed.
- `pnpm test:release`: exact collection parity passed at 298 files; 297 files passed and 1
  unrelated pre-existing web wiring file failed (3,163 passed / 3 failed of 3,166 tests, 183.98 s).
  All three failures are source-shape assertions in `apps/web/src/app/tour-carousel-wiring.test.ts`
  against tour/onboarding files that this branch does not change. The scheduler test passed inside
  that run.
- Phone-layout visual capture: the real Expo web demo at the Round 3 scheduler shows only `90 min`
  and `2 hours`, with `90 min` selected by default. Its fixture preview starts at 4:00 PM, 5:30 PM,
  and 7:00 PM on the single chosen pitch. The browser renderer held the app column at 428 px rather
  than accepting an exact 390 px viewport override; the responsive phone layout itself showed no
  clipping or overflow.
- Home/away chair check: not applicable. This client-side time calculation reads no match authority,
  squad side, player roster, or chair identity.

No API contract, database schema, migration, production data, feature branch, or `main` state is
changed by this slice.
