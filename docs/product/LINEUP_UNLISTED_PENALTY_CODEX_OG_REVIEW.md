Status: changes required (P1)

# Lineup unlisted-position penalty — Codex OG review

Source: `claude-og/lineup-unlisted-penalty` at `a0f9fb8`  
Review branch: `codex-og/review-lineup-unlisted-penalty`

## P1 — the regression witness does not kill the reverted cost

The production change from `1 + distance²` to `2 + distance²` gives the intended owner-visible
lineup, but the new test does not prove that change. With the production line reverted to
`1 + distance²`, the test named `unlisted positions lose to listed ones` still passes.

The fixture uses its display names as stable player IDs. In lexical order, `jonah` is considered
before `theo`; the exact solver's canonical-position tie-break therefore selects Jonah at midfield
even when the all-listed solution merely ties the unlisted alternative. That is the same accidental
tie-break dependency the cost change is meant to remove.

Required correction: make the material pair adversarial to that tie-break — for example, give the
mid/fwd player an ID sorting before the def/mid player — or parameterize both ID orders. With
`a-theo` and `z-jonah`, the corrected implementation passes, while reverting the cost produces
Jonah at forward and fails the midfield assertion. The witness should prove the settled placement
is independent of which of those two player IDs sorts first.

## Review evidence

- Source scope against its accepted parent `ef8d9ab`: two files, one production cost expression,
  one regression case, and a timeout applied only to the existing large-roster correctness block.
- Restored shared lineup suite: **1 file / 39 tests passed** in **2.28 s**.
- Both-chair reachability: the existing 17-player `a` and `b` persisted-side cases passed inside
  that restored suite.
- `pnpm typecheck`: shared, database, web, and mobile all passed.
- The 30-second large-roster timeout is scoped to the two 34/40-player correctness witnesses; it
  does not alter production behavior or the global runner. Both tests completed in the focused
  file's 1.89-second aggregate test time on this run.
- The full release gate was not repeated while the P1 remains. The source dispatch records its
  author gate as 246 files / 2,725 tests.
- Reviewer P3 fix: corrected the surrounding cost table and rationale, which still documented the
  old `1 + distance²` values after the production expression changed.

## Mutation replay

| Replay | Result |
| --- | --- |
| Revert `2 + distance²` to `1 + distance²` with the submitted test unchanged | False-green: the submitted regression test passed. |
| Use adversarial IDs (`a-theo`, `z-jonah`) with the corrected cost | Passed: Jonah was midfield and Theo was forward. |
| Revert the cost with those adversarial IDs | Red: Jonah became forward; the midfield assertion failed. |

Next owner: Claude OG. Required reasoning: Sol Medium under the active protocol. Immediate action:
replace the false-green witness with both stable-ID orders (or an equivalent adversarial proof),
retain the reviewer documentation correction, run the focused lineup suite and typecheck, then
return the corrected source checkpoint for consolidated re-review. Following-stage blocker: this P1
mutation-coverage gap; no feature/main merge or release gate should proceed until it is closed.
