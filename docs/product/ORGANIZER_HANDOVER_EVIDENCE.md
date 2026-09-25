Status: submitted

# Organiser handover P1 correction evidence

Implementation branch: `codex-new/organiser-handover`
Assembled base: `origin/feature/matchday@0554ee0` (merged at `fad1374`)
Dispatch: `origin/main@069ae27`

This correction was completed at Sol High because it crosses account deletion, persistent
authority, squad availability, and privacy projection boundaries. It requires a fresh independent
Codex OG review before integration.

## Corrected boundary

- Account deletion now clears every pending organiser offer addressed to the deleted identity in
  the same database transaction that removes its account, session, and push-token rows. A forced
  later validation failure proves the offer cleanup rolls back with the rest of deletion.
- The mock performs the same offer cleanup before its existing deletion lifecycles. The offered
  neutral person loses the offer-only route to the fixture; the established home-chair witness
  proves the resulting no-offer state can offer again.
- Offer, acceptance, and step-down now require two active, non-archived participant squads. A
  failed response load can no longer conceal a committed offer against a suspended side.
- Cancellation (including decline, which cancels an organiser fixture) closes offer acceptance and
  step-down. Viewer capabilities use the same cancellation and side-availability boundaries.
- Acceptance rechecks neutrality, so a candidate who joins either squad after being offered the
  role cannot accept it.
- Step-down explicitly removes `organizerName`, squad contacts, readiness counts, shared team
  sheets, the home response, and organiser capabilities from its returned payload. It no longer
  returns the pre-mutation fixture-officer projection.
- Acceptance preserves complete roster rows and concrete persisted lineup assignments, not merely
  their row count. The witness seeds home `a/def/1` and away `b/mid/1` assignments and compares the
  full rows and the assignment tuple before and after.

## Rule-7 lifecycle check

| Existing lifecycle | Handover result checked here |
|---|---|
| Account deletion | Pending offers clear atomically; rollback restores the offer; accepted organiser deletion remains the separate established organiser-deletion lifecycle. |
| Cancellation | Offer acceptance and voluntary step-down refuse a cancelled fixture; capabilities are false. |
| Squad decline | The existing decline transition cancels an organiser fixture, so it reaches the same closed cancellation boundary rather than a second rule. |
| Suspension / archival | Both sides must remain active for offer, acceptance, or step-down; server and mock cover unavailable-side refusal. |
| Voluntary step-down | Refused after cancellation or a result; successful response removes every organiser-only §4a projection. |
| Leaving or joining a squad | Side authority is recomputed from current owner/manager membership; candidate neutrality is rechecked at acceptance after an intervening join. |

No migration number was chosen. The task branch retains the reviewed nullable
`organizer_offer_user_id` schema change and test-harness bridge; numbered migration generation
remains merge-seat work.

## Mutation evidence

Each probe was applied alone, observed red, and restored before the clean checks:

| Mutated rule | Observed failure |
|---|---|
| Remove database offer cleanup during deletion | The deletion witness retained `organizer_offer_user_id` (1 expected failure). |
| Remove mock offer cleanup | The deleted offered person still loaded the private fixture with `canAcceptOrganizerOffer: true` (1 expected failure). |
| Keep the pre-step-down organiser projection | Name, contacts, counts, and shared sheet remained in the response (1 expected failure). |
| Clear saved lineup assignments during acceptance | Both home-owner and home-manager preservation partitions failed on full roster/assignment equality (2 expected failures). |
| Allow an unavailable database side | The offer committed despite the suspended-side response failing (1 expected failure). |
| Allow an archived mock side | The home chair successfully offered into an archived participant fixture (1 expected failure). |
| Allow acceptance after cancellation | The cancelled fixture acquired an organiser (1 expected failure). |
| Allow step-down after cancellation | The cancelled fixture lost its historical organiser seat (1 expected failure). |

## Validation

- Focused restored checkpoint: 2 files / 13 tests passed.
- Required workspace typecheck: shared, database, web, and mobile all passed.
- Single full release gate: exact collection parity at 281 files; 281 files / 3,044 tests passed
  in 151.54 seconds.
- Both-chair evidence: the database suite proves home owner and home manager success, away-chair
  refusal, and a restored home-chair offer after candidate deletion; the mock independently covers
  home/away authority and private offered-person visibility.
- `git diff --check`: passed.

No feature/main merge, generated migration edit, dependency install, build, preview, deployment,
production database action, EAS publication, or release action occurred.

Next owner: Codex OG. Required reasoning: Sol High. Immediate next action: independently review the
P1 correction, rule-7 lifecycle closures, mutation matrix, and server/mock parity. Following-stage
blocker: independent acceptance is required before merge-seat integration; migration generation
remains merge-seat work.
