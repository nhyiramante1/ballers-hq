# Squad-vs-squad implementation design final review

Status: accepted
Reviewer: Codex Third, Sol High
Reviewed branch: `codex-new/squad-vs-squad-design`
Reviewed commit: `7113e96`

## Verdict

The design is accepted for implementation on the isolated `feature/squad-vs-squad` line. The final
guest-ingress amendment implements owner choice A without reopening the five boundaries accepted in
the prior review.

Public guest tap-in now persists a validated side before insert. Pending invitations expose and
infer home only; accepted invitations expose both named sides and require an explicit choice when
the request is ambiguous. Controller-add follows the same contextual rule: one controlled eligible
side may be inferred, two require a validated selection, and a legacy omission fails with the
existing `validation_failed` response rather than guessing.

Pending guest discovery and decisions are side-scoped at the server and mock boundary. Approval
revalidates but cannot change the stored side. The required evidence matrix covers invalid IDs,
legacy omission, dual control, side-scoped visibility, invitation transitions, rejected writes,
and the rule that an unverified guest cannot count, lock, enter a lineup, or rate.

## Reconciliation

- The additive build-18 wire boundary remains unchanged.
- Host transfer remains a home-side ownership operation.
- Locking still requires the global conditions and one confirmed player per side, reevaluated
  atomically.
- Opponent eligibility remains enforced by server and mock writes.
- Migration authoring and disposable-PGlite tests remain allowed; preview, production, deployment,
  and `main` integration remain prohibited until the release gate clears.
- Every squad-match roster ingress path now has either an unambiguous persisted side or an explicit
  refusal before insert.

The amendment arrived as a merge with already accepted player-safety changes from `main`; their
blobs exactly match `main` and are not divergent squad-vs-squad work. This final review branch then
merged current `origin/main` so it also carries the test-efficiency milestone and its current test
commands.

## Checks

This was a documentation-only final review. Checks were amendment-diff inspection, reconciliation
against the owner decision and both earlier reviews, roster-ingress path tracing, merge-ancestry and
blob-identity checks, conflict-marker scan, and `git diff --check`. No test suite was run because no
runtime code changed in the reviewed amendment.

**Next owner:** owner or dispatch seat to assign slice 1 on `feature/squad-vs-squad`.
**Required reasoning:** Sol High for persistence, contract, schema, and migration work.
**Immediate action:** implement slice 1 exactly within the accepted design and use focused contract,
migration, database, and build-18-wire checks under the new test layout.
**Following-stage blocker:** no preview/production migration, deployment, feature integration to
`main`, or shared database write before the release owner clears build 18.
