# Squad-vs-squad implementation design re-review

Status: changes required
Reviewer: Codex Third, Sol High
Reviewed branch: `codex-new/squad-vs-squad-design`
Reviewed commit: `7dbef86`

## Verdict

The amendment closes all five findings from the first review. The additive build-18 strategy,
home-only host transfer, per-side lock floor, server/mock opponent validation, and isolated PGlite
migration boundary are now explicit and mutually consistent.

Implementation is still held on one newly exposed roster-ingress gap. The design makes a persisted
squad side mandatory for every roster row in a squad match, but it does not completely define a
side for either guest ingress path. Public tap-in creates an unverified `web_guest` row before any
controller approves it, and controller-add accepts only a name even though a controller may belong
to both squads.

No feature code, contract, schema, migration, preview, database, deployment, or `main` state changed
during this re-review.

## P1 — guest ingress has no complete persisted-side rule

The persisted-model invariant says that, whenever `awaySquadId` is present, every roster write must
store either the home or away squad ID. Existing public guest tap-in writes a `match_players` row
immediately, before approval, from this input:

```ts
{ name, snapHandle?, jerseyNo?, preferredPosition? }
```

There is no `squadId`, no authenticated membership from which to infer one, and no controller in
that transaction whose side can be used. Deferring the choice until approval would require the
pending row to violate the stated invariant. Defaulting every shared-link guest to home would be a
new product decision and would misclassify guests invited by the away squad.

The controller-add path is incomplete for the same reason. Its existing body is `{ name }`. The
amendment says a host-added player is assigned by the controller adding them, while also granting
add-player authority to home and away controllers. A current build-18 host can safely infer home,
but an updated controller may manage both squads; "the controller's side" is then not a value. The
design must say when the old body infers home and when the updated client must send a validated side.

This is not confined to presentation. The side is later used for the one-confirmed-player-per-side
lock floor, fixed lineup partition, and same-side rating boundary. A missing or guessed value can
therefore lock the wrong match, place a player on the wrong team, or grant the wrong rating edge.

Amend the design with one complete rule for public guests. Viable shapes include:

- collect and validate a home/away squad choice at tap-in;
- allow `squadId = null` only while the guest is unverified, then require an authorised controller
  to choose a side atomically with approval; or
- explicitly disable public guest tap-in for squad matches.

Whichever rule is chosen must state pending visibility, build-18/public-web compatibility, old and
new controller-add behavior, who may choose or change the side, and the mock/server tests that make
a guest unable to count, enter a lineup, or rate across sides before that choice is valid.

## The five first-round findings are closed

1. **Build 18:** unchanged enums, optional response fields, a dedicated create route, unambiguous
   RSVP inference, and server-owned fixed-side lineup validation form an additive boundary.
2. **Host ownership:** host transfer has a separate home-side actor and nominee rule.
3. **Locking:** acceptance reevaluates the ordinary transition atomically and requires at least one
   confirmed player on each persisted side.
4. **Opponent eligibility:** the server and mock lock and validate both squads before insert rather
   than trusting search filtering.
5. **Migration safety:** authoring and disposable-PGlite application are allowed; shared, preview,
   production, deployment, and `main` changes remain prohibited while the gate is active.

## Checks

This is a documentation-only design re-review. Checks were source/amendment diff inspection,
reconciliation against the five original findings, and tracing the existing RSVP, host-add,
public-guest, approval, lineup, and rating roster paths. No test suite is warranted before the
design selects the missing guest-side rule.

**Next owner:** product owner for the guest-side decision, then Codex New for the bounded amendment.
**Required reasoning:** Sol High for the persistence and authorization boundary.
**Immediate action:** choose the public guest rule and amend the persisted-model, contract, product
surface, and test matrix together; do not start the persistence/contract slice yet.
**Following-stage blocker:** no contract/schema/migration implementation before this roster-ingress
gap is closed and independently accepted; no feature integration reaches `main` before build 18 is
cleared.
