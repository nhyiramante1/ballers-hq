Status: submitted

# Codex Third review — one-side pitch style

Reviewed Claude OG's `claude-og/one-side-pitch-style` submission at `620ae27` on
`codex-third/review-one-side-pitch-style`. The implementation is accepted with the two P2 corrections
below; no P1 or design disagreement remains.

## Product and visual result

- The match screen owns the accessible **Angled · Flat** radio group. Home/squad match cards follow
  the same device preference without nesting another control inside their navigation target.
- Flat mode uses the existing top-down turf and markings, one side across the whole pitch, and the
  shared lineup-density rule. Angled mode retains its existing perspective geometry and crisp,
  upright markers.
- The submitted captures `docs/assets/one-side-pitch-style/match-angled.jpg` and
  `docs/assets/one-side-pitch-style/match-flat.jpg` were reviewed at the same viewport. The status
  panel and selector keep the same upper anchor. The pitch below deliberately changes between the
  approved compact angled proportions and the regular portrait top-down proportions.
- The manual editor is unchanged. `FlatPitchSurface` was extracted without importing gesture or
  editor behavior into the read-only one-side view.

## Reviewer corrections

1. Each radio option now uses the shared 44-point `MinTouchTarget` on both axes. The submitted
   controls relied on padding plus hit slop and were visibly shorter than the app's accessibility
   floor.
2. Stored-preference hydration can no longer reverse a tap made while the asynchronous storage read
   is resolving. An explicit tap is versioned as newer than hydration and is written even when it
   matches the in-memory default. Coverage proves restoration after a module reload and the
   late-read race. Native continues to use `expo-secure-store`; web uses `localStorage`.

## Mutation evidence

- Disabling the hydration-version guard failed the launch-race assertion: the selected `angled`
  value was incorrectly replaced by stale stored `flat`.
- Removing `minHeight: MinTouchTarget` failed the accessibility wiring assertion.
- Both mutations were restored before the clean focused and release runs.

## Validation

- Focused regression set: 5 files, 40 tests passed.
- TypeScript: shared, database, mobile, and web projects passed. The root pnpm wrapper correctly
  refused to manage this worktree's junction into `campus-ball-live/node_modules`; the four project
  compilers were therefore invoked directly without altering or repointing that shared junction.
- Release-equivalent gate, once after the fixes: exact collection parity **341 files**; **341 files / 
  3,472 tests passed** in **532.12 seconds**.
- The release suite includes the existing home/away-chair lineup coverage; no server, database,
  migration, or production change is part of this review.

Next owner: merge seat / Claude OG
Required reasoning: Sol Medium
Immediate next action: merge this accepted review branch into the matchday integration line.
Following-stage blocker: owner-controlled publication of the integrated Build 20 live update.
