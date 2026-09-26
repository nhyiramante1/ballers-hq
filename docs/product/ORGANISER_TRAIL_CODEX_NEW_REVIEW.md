Status: accepted

# Organiser trail review

**Reviewer:** Codex New · **branch:** `codex-new/review-organiser-trail-r2`
**Author input:** `origin/codex-third/organiser-trail@e812c12`
**Settled base:** `origin/feature/matchday@3ad0f21`
**Reasoning:** Sol Medium, per the active-assignment protocol. The privacy/lifecycle boundary would
normally merit High; rule 6 requires completing it at Medium and recording that limitation.

## Rereview acceptance

The correction closes the returned P1 on the settled base. `stepDownOrganizer` now clears
`organizerTrail` with the four other organiser-only response fields after revoking authority. Its
database witness first proves a nonempty named trail, then proves the step-down response has no
organiser name, contacts, counts, sheets, or trail; the former neutral organiser's next GET is
`not_found`; and the restored home chair receives `organizerTrail: null`. The mock covers the same
transition. No other contract field remains named for or exclusive to the former organiser after
step-down.

The handover boundary remains intentional: accepting the offer names the current organiser and may
show that organiser their bounded trail. The disclosure ends in the same operation that ends their
authority. Home and away chairs continue to receive a null trail throughout.

## Original P1 — closed: stepping down returned the organiser-only trail after authority was revoked

The trail projection itself is correctly gated by `authority.isOrganizer`. The accepted handover
implementation originally composed around that gate as follows: `stepDownOrganizer` loaded the
organiser's detail before clearing `organizerUserId`, then returned a spread of that pre-write object
while explicitly nulling the other organiser-only fields. The new `organizerTrail` field was not
cleared. A successful step-down response therefore gave a now-former organiser the complete
organiser-only trail even though the same user's next GET returned `null`.

This is a privacy-boundary failure, not merely stale presentation state. The response crosses the
authority transition with data the contract says is visible only to the current neutral organiser.
The two branches also do not compose automatically: a merge-tree probe reports a content conflict in
`apps/web/src/server/match/service.ts`, so the lifecycle cannot inherit a safe reload by accident.

The accepted correction takes the explicit-clear option and adds the requested nonempty-trail
regression witness for both the mutation response and subsequent access.

## One-round reviewer fixes

- Restored the missing `z.preprocess` close introduced while resolving the current-base contract
  conflict; no contract semantics changed.
- Sorted mock trail rows by `createdAt`, matching the production query. The focused witness now seeds
  the first two events out of insertion order, so a future removal of the sort fails observably.

## Rule-7 boundary audit

- **Side decline / cancellation:** the organiser remains the current organiser and may read the
  bounded historical trail; both squad chairs and ordinary members remain `null` viewers.
- **Step-down:** closed. The mutation response clears every organiser-only field, the former neutral
  organiser loses GET visibility, and the restored home chair receives a null trail.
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

- Focused trail and handover proof: **4 files / 68 tests passed**, including organiser, home-chair,
  away-chair, ordinary-member, server/database, and mock projections.
- Rollback mutation: removing only `organizerTrail: null` failed the handover database witness
  **1/8** with the former organiser's named `kickoff_changed` trail still in the step-down response.
  The mutation was restored and the clean file passed **8/8**.
- All four project typechecks passed on the composed tree. The `pnpm typecheck` wrapper itself
  refused the review worktree's shared dependency junction before executing; the exact underlying
  `next typegen` and four `tsc --noEmit` checks were therefore invoked directly. No install occurred.
- Collection parity: exact, **290 files**.
- Single reviewer release gate: **290 files / 3,105 tests passed in 161.00 s**.
- `git diff --check`: clean.

No feature-line or `main` merge, migration, production database write, preview, deployment, install,
or release action was performed.

Next owner: Claude OG merge seat. Required reasoning: Sol Medium. Immediate next action: integrate
the accepted organiser-trail batch into the current feature line without replacing the settled
handover history. Following-stage blocker: normal merge-seat provenance and integration hygiene;
no review finding remains.
