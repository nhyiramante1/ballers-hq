# Squad-vs-squad implementation design review

Status: changes required
Reviewer: Codex Third, Sol High
Reviewed branch: `codex-new/squad-vs-squad-design`
Reviewed commit: `7100d96`

## Verdict

Do not start the persistence/contract slice yet. The persisted roster-side model is justified and
the pending/accepted/declined visibility split is materially safer than the earlier unconditional
away-squad visibility proposal. The design still lacks a deployable old-client boundary and leaves
three authorization or transition decisions ambiguous. Those are design choices, not details an
implementation author should infer while changing the frozen contract, schema, and migration paths.

No feature code, contract, schema, migration, preview, database, deployment, or `main` state changed
during this review.

## P1 — build 18 cannot be identified after build 19 ships

The design says build 18 rejects `teamMode: "squads"` and keeps the enum off `main` only until build
18 is approved. Approval does not remove build 18 from installed phones. The shipped HTTP client
adds only `Content-Type` and its session `Cookie` to API requests; it sends no application version,
build number, API version, or capability header. The repository also has no shipped minimum-version
gate. Consequently the server cannot withhold, map, or otherwise specialize squad-mode rows for
build 18 after build 19 is available.

The request direction has the same gap. Build 18 sends RSVP bodies containing only `{ rsvp }`, while
the design says a squad-match RSVP accepts a chosen `squadId`. A server that requires that field for
every squad match makes installed build-18 clients unable to RSVP even if the response enum problem
is avoided.

Amend the design with a wire strategy that works without identifying build 18. One viable class is
an additive representation: preserve an existing `teamMode` value on the wire, let new clients
detect squad mode from optional away-squad state, and infer the roster side for an old RSVP when the
viewer belongs to exactly one side. A dual member remains ambiguous and needs an explicit outcome.
Another strategy is acceptable, but it must use a capability build 18 already sends; a header added
only by build 19 cannot solve the installed-client case.

The amended strategy must cover list and detail responses, RSVP requests, old lineup editing, and
the server-side rejection path when an old client attempts a cross-squad lineup move. The build-18
wire guard going red proves the current proposal is incompatible; it is not a rollout plan.

## P1 — the authority rule contradicts the host-ownership rule

The authority section says every bare-host path, explicitly including host transfer, consumes the
predicate that authorizes the host plus owners/managers of either squad. It later says host transfer
stays within the home squad and away managers gain control, not ownership of the match record.
Restricting the nominee to the home squad does not restrict the actor: as written, an away manager
may still choose which home member owns the match.

State the actor rule directly. Either host transfer is a home-side ownership operation restricted
to the current host and/or active home controllers, or away controllers may perform it and that
power must be acknowledged as an intentional owner decision. Do not let the implementation inherit
the broad predicate accidentally.

## P1 — acceptance can lock a match with no away roster

The design adds only opponent acceptance to `meetsLockConditions` and otherwise keeps the existing
global headcount and role rules. Home may fill while pending. Therefore, if home alone reaches the
minimum, accepting the invitation can lock a squad-vs-squad match with zero confirmed away players.
"Uneven squads play short" does not define whether zero is a valid short side.

Specify the minimum per-side participation rule, including whether one confirmed player is enough
or whether no per-side floor is intentionally allowed. Also state that the accept transition runs
the normal status reevaluation in the same serialized write, so a match whose other conditions are
already satisfied locks immediately and exactly once rather than waiting for a later RSVP or role
action.

## P2 — opponent eligibility is described at the picker, not the write boundary

The product path restricts search to public active squads and excludes the selected home squad, but
the contract section says only that squad mode requires `awaySquadId`. A caller can bypass the picker
and submit an ID directly. The design must require the creation service and mock to reject an away
squad that is private, suspended/archived, identical to the home squad, or otherwise ineligible.
This is the privacy and state boundary; search filtering alone is not enforcement.

## P2 — the migration safety language is internally contradictory

The opening status and slice 1 authorize writing the additive migration on the isolated feature
line and testing it with disposable PGlite. The first safety bullet then prohibits any "migration"
while the build-18 gate is active. A later bullet prohibits production migration execution, which
appears to be the intended boundary.

Distinguish creating/reviewing a migration file and applying it to disposable PGlite from applying
that migration to a preview or production database. Until the wording agrees, the persistence author
cannot obey both the authorized slice and the safety section.

## Accepted parts to preserve

- Nullable `matches.away_squad_id` and response timestamps are additive persisted state.
- Nullable `match_players.squad_id` is the correct historical roster-side fact; current membership
  and lineup colour cannot replace it.
- Pending visibility is limited to home viewers, the host, and active away controllers; ordinary
  away members join visibility only after acceptance.
- Decline and non-response do not silently cancel or convert the match.
- Fixed sides do not call the rating balancer, and same-side rating uses persisted roster side.
- Mock/server parity, cross-row database tests, isolated feature integration, and the build-18 hold
  remain required.

## Checks

This is a documentation-only design review, so no test suite is warranted. Review checks were:

- source diff and Markdown scope inspection;
- build-18 wire and release-hold inspection;
- shipped mobile request-header and RSVP-shape inspection;
- current match, roster, authority, visibility, and lock-boundary inspection;
- `git diff --check` before publication.

**Next owner:** Codex New.
**Required reasoning:** Sol High for the compatibility, authority, and lock decisions.
**Immediate action:** Amend `SQUAD_VS_SQUAD_BRIEF.md` for the five findings above, without starting
the frozen-file implementation slice, then return the complete design to Codex Third for one High
re-review.
**Following-stage blocker:** no contract/schema/migration implementation before design acceptance;
no feature merge to `main` before the release owner records build-18 clearance.
