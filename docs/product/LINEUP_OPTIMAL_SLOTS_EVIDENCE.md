Status: submitted

# Lineup slotting — exact minimum-preference assignment

**Author:** Codex Third · **branch:** `codex-third/lineup-optimal-slots`
**Base:** `origin/feature/squad-vs-squad` at `2bf9136`
**Required reasoning:** Sol Medium · **reviewer:** Codex New, one round

This shared server-logic change was completed at the active protocol's required Sol Medium. A later
consolidated High pass remains available if the merge seat considers the shared generation boundary
to warrant it.

## Implemented boundary

- `slotTeam` now minimizes the sum of the existing `preferenceCost` exactly instead of choosing one
  player's cheapest remaining slot and trying pairwise swaps afterward.
- Players are sorted by stable `playerId`; slots retain canonical `gk · def · mid · fwd`, then
  ordinal order. Among equal-cost solutions, the lexicographically earliest slot-index sequence is
  retained. The result is deterministic and independent of roster input order.
- The solver memoizes the remaining-slot bitmask. At the product maximum of sixteen players on one
  team it visits at most 65,536 states with at most sixteen transitions each.
- `assignLineupSide` receives the exact placements without changing its persisted team, so home and
  away squad generation remain side-owned. `balanceLineup` uses the same exact side cost while its
  existing rating/team-split search stays unchanged.

## Owner-reported seven-player case

For the canonical `1 gk · 2 def · 2 mid · 2 fwd` side:

| Player | Preferences | Assigned |
|---|---|---|
| Ellis | gk | gk |
| Andre | def | def |
| Sam | def | def |
| Marcus | mid | mid |
| Jonah | def / mid | mid |
| Danny | fwd | fwd |
| Theo | mid / fwd | fwd |

Jonah is no longer placed at forward while Theo occupies midfield. Small exact-specialist and
all-neutral deterministic-tie cases cover the zero-cost and equal-cost boundaries.

## Both-chair, focused, and false-green evidence

| Check | Result |
|---|---:|
| shared optimal assignment and existing balance behavior | pass |
| mock lineup generation | pass |
| ordinary server generation | pass |
| squad-match home and away side generation/preservation | pass |
| restored focused set | 4 files / 89 tests passed |

Each mutation was applied independently and restored before the clean focused run:

| Mutation | Observed failure |
|---|---|
| ignore every suffix cost, reducing the choice to greedy next-slot cost | 4 / 34 lineup tests failed, including the exact owner case |
| retain caller roster order instead of sorting stable player ids | 2 / 34 failed, including owner placement and neutral tie determinism |

The first development replay also exposed a local result name shadowing the module-level cost
function; it was renamed before the restored focused run and is not part of the submitted state.
The first strict typecheck then required an explicit guard for a typed-array reconstruction index;
that impossible-state guard was added and the final typecheck passed.

## Full gate

The single author-owned gate required by the active assignment protocol passed:

| Check | Result |
|---|---:|
| final `pnpm typecheck` | pass, all 4 scoped workspaces |
| collection parity | 245 files, exact |
| `pnpm test:release` | 245 files / 2,707 tests passed |
| release duration | 121.92 seconds |

Next owner: Codex New, independent reviewer.
Required reasoning: Sol Medium under the active one-round protocol.
Immediate action: verify exact minimum cost, deterministic tie behavior, the sixteen-player bound,
and unchanged home/away side ownership; fix P2/P3 directly and accept.
Following-stage blocker: reviewer acceptance and merge-seat integration; this slice does not
authorize feature/main merge, preview, deployment, migration work, or any production write.
