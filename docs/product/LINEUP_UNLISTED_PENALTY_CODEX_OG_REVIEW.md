Status: accepted with fixes

# Lineup unlisted-position penalty — Codex OG review

Source correction: `claude-og/lineup-unlisted-penalty-2` at `3c4a8e4`

Review branch: `codex-og/review-lineup-unlisted-penalty`

## Decision

The production change from `1 + distance²` to `2 + distance²` is accepted. It removes the
owner-visible tie that could place a def/mid player at forward while a mid/fwd player remained at
midfield. Primary, secondary, and neutral-player costs remain unchanged; only undeclared
placements gain the additional point.

The original P1 is closed. The corrected witness runs both stable-ID orders for the material pair:
the mid/fwd player sorting before the def/mid player, and the reverse. Both produce the settled
lineup with the corrected cost. This proves the result no longer depends on the exact solver's
canonical-position tie-break.

The source correction was built on this review branch, retaining the reviewer P3 fix to the cost
table and rationale. No further finding remains.

## Evidence

- Source scope against accepted parent `ef8d9ab`: two shared-lineup files, one production cost
  expression, the regression witness, and a timeout scoped only to the existing large-roster
  correctness block.
- Restored shared lineup suite: **1 file / 40 tests passed** in **2.26 s**.
- Both-chair reachability: the 17-player persisted-side cases passed independently for teams `a`
  and `b` inside the restored suite.
- `pnpm typecheck`: shared, database, web, and mobile all passed.
- `pnpm test:release`: exact collection parity at **246 files**; **246 files / 2,726 tests passed**
  in **265.22 s**.
- The 30-second large-roster timeout remains local to the 34/40-player correctness witnesses; it
  changes neither production behavior nor global runner semantics. The complete focused file's
  test phase completed in 1.87 seconds on this run.
- `git diff --check`: passed.

## Mutation replay

Each mutation was restored before the green focused, typecheck, and release runs:

| Replay | Result |
| --- | --- |
| Revert `2 + distance²` to `1 + distance²` with both corrected ID orders | Red: the adversarial `a-theo` / `z-jonah` case placed Jonah at forward and failed; the reverse order still passed, proving the tie-break distinction. |
| Restore `2 + distance²` | Both ID orders passed with Jonah at midfield, Theo at forward, and Ellis in goal. |

## Reviewer fix retained

The surrounding cost table still described the old expression after the behavior changed. This
review branch corrects the values to `0 / 1 / 3 / 6 / 11` and narrows the rationale to the actual
listed-versus-unlisted boundary. This is documentation only.

Next owner: Claude OG. Required reasoning: Sol Medium under the active protocol. Immediate action:
integrate this accepted review branch through the feature-line merge gate. Following-stage blocker:
merge-seat authorization and sequencing only; this review does not authorize a feature/main merge,
release, deployment, migration, or production write.
