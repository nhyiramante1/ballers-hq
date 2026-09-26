Status: changes required (P1)

# Organiser trail review

**Reviewer:** Codex New · **branch:** `codex-new/review-organiser-trail`  
**Author input:** `origin/codex-third/organiser-trail@7b2cb54`  
**Settled base:** `origin/feature/matchday@b082d40`  
**Reasoning:** Sol Medium, per the active-assignment protocol. The privacy/lifecycle boundary would
normally merit High; rule 6 requires completing it at Medium and recording that limitation.

## P1 — stepping down returns the organiser-only trail after authority is revoked

The trail projection itself is correctly gated by `authority.isOrganizer`. The accepted handover
implementation composes around that gate, however: `stepDownOrganizer` loads the organiser's detail
before clearing `organizerUserId`, then returns a spread of that pre-write object while explicitly
nulling the other organiser-only fields. The new `organizerTrail` field is not cleared. A successful
step-down response therefore gives a now-former organiser the complete organiser-only trail even
though the same user's next GET returns `null`.

This is a privacy-boundary failure, not merely stale presentation state. The response crosses the
authority transition with data the contract says is visible only to the current neutral organiser.
The two branches also do not compose automatically: a merge-tree probe reports a content conflict in
`apps/web/src/server/match/service.ts`, so the lifecycle cannot inherit a safe reload by accident.

Required correction: the handover composition must either reload detail after the transaction under
the new authority or explicitly set `organizerTrail: null` alongside every other organiser-only
field. Add a regression witness whose pre-step-down trail is nonempty and whose mutation response and
subsequent GET both expose no trail.

## One-round reviewer fixes

- Restored the missing `z.preprocess` close introduced while resolving the current-base contract
  conflict; no contract semantics changed.
- Sorted mock trail rows by `createdAt`, matching the production query. The focused witness now seeds
  the first two events out of insertion order, so a future removal of the sort fails observably.

## Rule-7 boundary audit

- **Side decline / cancellation:** the organiser remains the current organiser and may read the
  bounded historical trail; both squad chairs and ordinary members remain `null` viewers.
- **Step-down:** P1 above. The mutation response retains pre-transition organiser-only data.
- **Account deletion:** deleting a squad contact removes membership, so historical events no longer
  name that deleted actor unless the actor is still the organiser. Deleting the organiser resolves
  the fixture through handover/cancellation and subsequent reads are governed by the new authority.
- **Suspension / leaving a squad:** server attribution is recomputed from the earliest current,
  non-suspended owner then manager. A departed or suspended prior actor becomes unnamed rather than
  leaking stale identity.
- **Disclosure:** only the seven allowlisted event kinds project. Actor identity is derived from the
  event user id and current organiser/contact authority; raw payload names and unrelated event kinds
  are never returned.

## Validation

- Focused shared contract suite: **1 file / 21 tests passed**, including organiser, home-chair and
  away-chair projections and the out-of-order mock witness.
- Shared-package scoped TypeScript check: passed when invoked directly with the existing compiler.
- Real-database focused suite and the full gate could not start in this isolated worktree: its local
  dependency links are absent, and the approved shared dependency tree resolves workspace packages
  back to a different checkout. No install was performed. A direct attempt therefore failed during
  module resolution before collecting database tests; this is not represented as test evidence.
- `git diff --check`: clean.

No feature-line or `main` merge, migration, production database write, preview, deployment, install,
or release action was performed.

Next owner: Codex Third. Required reasoning: Sol Medium. Immediate next action: correct the step-down
composition and add the nonempty-trail regression witness. Following-stage blocker: this P1 must be
corrected before merge-seat integration.
