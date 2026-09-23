Status: accepted with fixes

# The bench rule — review

Author: Codex OG (`codex-og/bench-rule` @ `d696ce7`). Reviewer: Codex New, which found and fixed the
one defect below and then ran out of usage before it could run the gate or record a verdict.
**Claude OG committed that fix as written and finished the review**, which is allowed here because
the merge seat is not the author. One round.

## Verdict

Accepted. A confirmed player with no slot is the bench, and nothing weaker than that got through:

- **The save rule refuses what it should.** No player twice, no slot twice, no unknown or
  unconfirmed player, no cross-side move. What it no longer refuses is an incomplete lineup.
- **Staleness inverted, correctly.** `lineupRosterIsStale` used to mean "somebody confirmed is not
  placed", which under a bench is the normal state. It now means "somebody placed is no longer
  eligible" — a new confirmation sits on the bench without invalidating the formation on the grass.
  This is what was making the demo's hero match show *Needs refreshing* with a full eleven.
- **Generation fills the formation and benches the latest to confirm**, per the owner's decision,
  and still places everybody when a match has no formation yet. `slotTeam` now takes the formation's
  own slots rather than deriving them from the number of players, and throws rather than guessing
  when the two disagree.
- **A substitution is one write.** The swap lands in a single revision, so no reader — and, during a
  match, no watching substitute — sees a side a player short between two edits.

## The defect, found and fixed in review

**A whole-roster save from a build-18 client was rejected whenever the opposing squad had anybody on
the bench.** The side-scoped save validates that the *other* side's placements have not changed by
comparing each opposing player against the incoming assignments. An unassigned opponent has no
assignment to compare, so the comparison read "changed" and refused a save that was perfectly valid.

Older clients send the whole roster, which is exactly the compatibility the build-18 work exists to
protect, so this would have broken saving for anyone who had not updated.

**The fix:** an unassigned opponent may be omitted; sending an assignment for one is still a change;
an assigned opponent must still match exactly. Server and mock changed together, and the home and
away chair tests were strengthened to cover it.

## Verification

- Codex New before it stopped: 39 database tests and 32 mock tests across both chairs, shared and web
  typechecks clean.
- Claude OG at the merge: one full `pnpm typecheck` and `pnpm test:release` on the merged tip,
  recorded in the merge commit.
- The demo carries a bench (nine Riverside players for seven places), so the rule is exercised by
  the click-through as well as by tests.
