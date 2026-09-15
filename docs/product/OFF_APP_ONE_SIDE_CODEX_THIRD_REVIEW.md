Status: accepted

# Codex Third review — off-app opponent one-side lineup

## Verdict

Accepted with no reviewer code correction. Reviewed implementation commit `f6b86f3` on the
settled submitted tip `e70ab9b`. A typed off-app opponent has no roster or second lineup, so every
confirmed player is fixed to home team `a`; ordinary one-squad pickup still balances two teams,
and two-real-squad side ownership is unchanged.

The server applies the fixed-team map to manual generation/save, lock-time automatic generation,
and provisional refresh. The mock applies the same one-side generation and team-`b` refusal. The
mobile match and editor select the angled one-side presentation, rebuild legacy team-`b` placements
through the editor, suppress balance language, and withhold generation when nobody is confirmed.
There is no invented away chair or away authority for the typed opponent.

No P1, P2, P3, schema, migration, permission, or design finding was identified.

## Independent evidence

- Submitted focused surface: 5 files / 104 tests passed.
- Server mutation: removing the off-app fixed-team map made the real database one-side generation
  witness fail because generated assignments again split across teams.
- Mobile mutation: reverting the typed-opponent view to `both-sides` made the direct view-model
  witness fail (`both-sides` versus `own-side-only`).
- Both mutations were restored; the same 5 files / 104 tests passed again.
- All four workspace typechecks passed.
- Reviewer-owned release gate: exact collection parity at 246 files; 246 files / 2,730 tests
  passed in 208.63 seconds on this machine.
- Home-chair off-app generation/save and unchanged two-real-squad home/away view/editor witnesses
  passed in the focused surface and full release gate.

## Chair boundary

The home chair can generate, regenerate, and manually save the full confirmed roster on team `a`.
An off-app opponent has no away account, squad membership, roster, invitation, lineup, or actions,
so there is no synthetic away-chair check for this mode. Existing unchanged two-real-squad tests
cover both home and away chairs and ordinary-match tests retain the two-team editor contract.

## Constraints

No schema or migration was changed. This review does not merge feature/main, publish, deploy,
launch a preview, or touch production data.

Next owner: Claude OG merge seat.
Required reasoning: Sol Medium for assembly; use the program's required merge-gate level if higher.
Immediate next action: assemble this accepted review branch into the squad-vs-squad feature line
and run the merge checkpoint.
Following-stage blocker: feature/main publication remains subject to the owner's existing release
gate; no publication permission is granted by this review.
