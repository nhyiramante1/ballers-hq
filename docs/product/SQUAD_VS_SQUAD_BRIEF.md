# Squad vs squad — implementation design

> **Status: final design candidate; implementation starts only after Codex Third accepts it, and is
> held from `main` until the release owner records build 18 approval.** The owner unfroze
> `contract.ts`, `schema.ts`, and migrations narrowly for this layer. All slices branch from the
> isolated feature line and return there after independent review. Do not exercise a
> database-writing preview or apply its migration to production while the build-18 compatibility
> gate is active.

## Product decisions

1. The away side is a real second squad, not a list of invited individuals.
2. Teams are fixed to squads. Uneven squads play short; players are never borrowed across sides.
3. The home squad may fill while the invitation is pending. The away squad must accept and each
   side must have at least one confirmed player before the match can lock and say it is on.
4. Public squads appear in opponent search; private squads do not.
5. The host and owners/managers of either squad control the match. Either squad may cancel it.
6. A decline or unanswered invitation never silently converts or cancels the match. Home-side
   controllers are shown the state and choose whether to convert it to an in-squad match.
7. Opposing squads cannot rate one another in the first release. Cross-squad rating is a later,
   explicit opt-in design.
8. A public guest chooses the squad they intend to play for, and only that squad's controllers can
   see or decide the pending request. While an invitation is pending, home is the only eligible
   choice because the invited squad has not yet accepted participation.

The lock decision is deliberate: opponent acceptance and one confirmed player per side are
preconditions just like a claimed ball, not new lifecycle statuses. `filling` remains truthful while
either is missing. The existing global `minPlayers` threshold still applies, so one-per-side is a
floor rather than a replacement. No new `MATCH_STATUS` member is needed.

## Persisted model

The first migration is additive and has no backfill:

| Table | Column | Meaning |
|---|---|---|
| `matches` | `away_squad_id uuid null` | The invited opponent; null keeps every existing match an in-squad match. |
| `matches` | `away_squad_accepted_at timestamptz null` | Acceptance by an authorised away controller. |
| `matches` | `away_squad_declined_at timestamptz null` | Explicit decline; mutually exclusive with acceptance. |
| `match_players` | `squad_id uuid null` | The squad-side captured when a player joins a squad match. Null for existing and ordinary matches. |

`match_players.squad_id` is necessary, not denormalisation for convenience. Membership changes
after a match must not rewrite which side somebody played for, and the existing `team` column cannot
carry the fact: its database constraint requires position and ordinal whenever `team` is non-null.
For a match with `awaySquadId`, application writes require each roster row's squad ID to equal
exactly one of the match's home or away squad IDs. A dual member chooses a side when RSVPing; the
server validates that membership and the choice is stable for that match. Host-added players are
assigned under the same unambiguous-side rule. A public guest row is inserted with its validated
side immediately; approval never fills in or changes that fact. Database tests pin these cross-row
rules because PostgreSQL cannot express them as a simple row check.

The migration adds foreign keys and indexes for away-match visibility and roster-side reads. It also
adds a row-local check that accepted and declined timestamps cannot both be set. It does not add a
challenge table, change `matches.squad_id`, backfill rows, or create production data.

## Contract boundary

The rollout is additive because build 18 cannot be identified reliably. Its app code sends only
`Content-Type` and the session `Cookie`; no version, build, API, or capability identifier exists.
The worktree has no production database credentials, so the suggested session-row User-Agent read
could not be performed here. Even if iOS supplied a build-bearing User-Agent, its undocumented
format would be defence in depth only, never the primary compatibility boundary.

The future-client contract therefore widens only through optional fields:

- `TEAM_MODE` does **not** gain `"squads"`. Squad matches store and emit `teamMode: "none"`, which
  truthfully disables balancing and remains valid for build 18. New clients detect squad mode from
  non-null `awaySquad`; server code derives it from `awaySquadId`.
- Match summaries and details gain optional, default-null `awaySquad` and opponent response fields:
  `{ status: "pending" | "accepted" | "declined", respondedAt: string | null }`. It is null for
  ordinary matches. Build 18 discards them; a new client against an older server defaults them to
  null and sees an ordinary match.
- Match players gain optional, default-null `squadId`, so new clients group the roster from a
  persisted fact while build 18 discards it.
- Viewer state gains optional, default-false capabilities (`canManageMatch`,
  `canRespondForAwaySquad`, and
  `canConvertToInSquad`) rather than teaching clients to infer authority from `isHost`.
- The existing create route and input remain unchanged. A dedicated squad-match create route takes
  the ordinary match fields plus required `homeSquadId` and `awaySquadId`, and stores
  `teamMode: "none"`. A new client that reaches an older server therefore gets a missing-route
  failure instead of having `awaySquadId` stripped and silently creating the wrong ordinary match.
- RSVP gains an optional `squadId`. An existing roster row keeps its stored side. Otherwise the
  server infers home or away when the viewer belongs to exactly one side. A dual member who omits
  it is rejected with the existing `validation_failed` code and must use the updated client to
  choose; a non-member keeps the existing `not_a_squad_member` refusal. This keeps build-18 RSVP
  bodies (`{ rsvp }`) working for every unambiguous viewer.
- Guest tap-in and controller-add gain optional `squadId` fields at the wire boundary so an old
  body still parses. For a squad match, the server applies the contextual rules below before any
  row is inserted. Updated guest and controller surfaces always send the selected side when two
  sides are eligible.
- Dedicated accept, decline, and convert inputs/routes make invitation transitions auditable.

`MATCH_STATUS` and `TEAM_MODE` stay unchanged. List and detail responses remain parseable by build
18 because all new response data is additive. Build 18 may still expose its existing manual lineup
editor to a host because it sees `teamMode: "none"`; the server accepts position changes within a
persisted squad side and rejects any cross-side assignment with the existing `lineup_conflict`
error. New clients hide cross-side movement in the UI, but server validation owns the boundary.
The build-18 wire guard must stay green without a baseline refresh.

### Guest-ingress compatibility and validation

For a pending invitation, the only eligible guest side is home. The public form shows the named
home squad as the sole choice and submits its ID; a legacy public body without `squadId` also infers
home. An explicit away or unrelated ID is `validation_failed`. This is not a cosmetic default: the
away squad has not consented to the match, its members cannot yet see or RSVP to it, and creating an
away roster row would cross that invitation boundary.

After acceptance, the public form offers both named squads and requires an explicit choice with no
preselected default. The server accepts exactly the persisted home or away ID. A missing side in a
legacy or stale public-web body is now ambiguous and returns `validation_failed`; silently assigning
home would misclassify a guest invited by the away squad. Ordinary matches keep their current guest
contract and behaviour.

Controller-add uses the RSVP rule. The server intersects the match's currently eligible sides with
the sides the actor controls. If exactly one remains, an omitted `squadId` is inferred, preserving a
build-18 `{ name }` request. If the actor controls both eligible sides, omission is
`validation_failed` and the updated client must choose. A supplied side must be eligible and
controlled by the actor. Pending invitations expose only home as eligible; acceptance makes both
sides eligible. No client-side inference is an authority boundary.

## State and transition rules

| State | Visibility | Allowed next action | Locking |
|---|---|---|---|
| ordinary (`awaySquadId=null`) | Existing rules | Existing rules | Existing rules |
| pending | Home squad and host; away owners/managers receive the invitation | Away accept/decline; home cancel or convert | Blocked |
| accepted | Both squads, roster, and host | Either side may manage or cancel | Global minimum, required roles, and at least one confirmed player per side |
| declined | Home squad and controllers of both sides | Home controller converts or cancels | Blocked |

Pending guest rows are a narrower resource than match visibility. For guest ingress, the match host
controls the home side; an active owner/manager controls each squad on which they hold that role.
A row is returned only when one of those facts gives the viewer control of its persisted `squadId`,
and approve/reject rechecks the same rule server-side. A person who controls both squads may see and
decide either side's rows; a controller of only the other side cannot learn that the request exists.
Build 18 therefore receives only pending guests it may decide even though its screen has no
side-aware filtering.

There is no automatic timeout in the first release. A persistent pending callout makes
non-acceptance visible immediately; an explicit decline also creates the existing event/push style
of notification. Adding a timed expiry would require a duration product decision and a new scheduled
job, neither of which the owner authorised.

Acceptance locks and updates under the existing match-row serialization. In that same transaction,
it stamps acceptance and calls the normal status-transition path exactly once. If the global
headcount, required roles, and one-confirmed-player-per-side floor are already satisfied, the match
locks immediately and emits the ordinary lock effects once; otherwise it remains `filling` until a
later roster or role change reevaluates the same predicate.

Conversion is one transaction: require a pending or declined, unlocked match; remove the away squad
and response timestamps; choose an ordinary team mode; remove any away-side roster rows if they can
exist; record an event; then return the ordinary match. The first implementation should prevent away
RSVPs before acceptance, making that cleanup a defended invariant rather than a normal path.

Cancellation keeps the existing `cancelled` lifecycle status and records who acted and which squad
withdrew in the cancellation event/push copy. It does not introduce squad-specific cancellation
statuses.

## Authority and visibility

One server predicate answers whether a user is the host or an active owner/manager of the home or
away squad. Attendance correction, lineup generation/editing, and cancellation consume that broad
match-control answer. Roster writes first require that answer and then refine it by the chosen or
persisted side as specified below. Accept/decline is narrower: only an active away owner/manager may
answer the invitation.

Guest list and decision paths do not consume that broad answer alone. They first load the pending
row's immutable `squadId`, then require control of that side. Approval preserves the side and
revalidates that it is still an eligible side of the match in the same transaction; it cannot move
the guest across squads. A mistaken request is rejected and resubmitted. Rejection/removal uses the
same side-scoped authority so neither its response nor its timing becomes an existence oracle.

Host transfer is deliberately narrower too. Only the current host or an active home-squad owner or
manager may initiate it, and the nominee must be an eligible home-squad member. Away controllers
cannot choose the owner of the home squad's match record. This actor rule has its own predicate so a
future broad-control call-site sweep cannot silently grant it.

Pending visibility must not be implemented as an unconditional fourth clause in
`visibleToViewer`. That would announce an unaccepted match to every away member. The predicate is:

- existing home-squad, roster, and host clauses;
- away owner/manager while pending or declined;
- every away member only after acceptance.

`loadMatchForUpdate` checks both squads for suspension. A suspended away squad makes pending or
accepted writes unavailable without aborting unrelated account deletion or squad-leave work; those
callers retain their current skip-on-unloadable behaviour.

If the home host leaves, the existing home-squad heir rule applies; no away member can inherit the
host role.

## Teams, lineup, and ratings

Squad mode never calls the rating-balancing split. Confirmed roster rows are partitioned by their
persisted `squadId`; home maps to team A and away to team B. The existing position-cost assignment
runs independently within each side. `lineupBalance` and `unevenSidesNote` report the resulting
numbers without adjudicating them.

The lineup writer validates that every assignment's team agrees with the roster-side squad ID. A
manual edit may move positions within a side but cannot move a player between squads. Rename-style
tests must prove both the server and mock reject that crossing.

Rating eligibility for squad mode is same-side only, based on the persisted roster-side squad ID,
not current membership. The separate opt-in feature may widen that later.

## Creation and the path a person takes

From Home, a person taps **Call a ball**, chooses **Within my squad** or **Against another squad**,
then selects their home squad. Against-another-squad shows the existing squad search restricted to
public, active squads and excludes the selected home squad. They select an opponent, finish the
ordinary match form, and publish.

Home members can RSVP immediately and see **Waiting for [Away squad] to accept**. Away owners and
managers see the invitation on their squad surface and open it to accept or decline. After acceptance,
away members see the match in Home and can RSVP. A decline leaves the home controller a visible
choice: **Make this an in-squad ball** or **Cancel ball**.

The picker is not the security boundary. The dedicated server and mock create paths lock and validate both
squad rows, require distinct IDs, require the away squad to be public, active, and neither archived
nor suspended, and require the caller to be a current member of the active home squad. A direct
request with a private, inactive, missing, or identical away squad is rejected without creating a
match or revealing more than squad search already exposes.

The public guest path uses the same invitation state. Pending shows one labelled home-squad choice;
accepted shows two named choices and requires one. The controller add-player surface preselects the
only controlled eligible side, but requires an explicit selection when the actor controls both.
Unverified guests stay separate from confirmed counts, cannot enter a lineup, and cannot rate until
approval; carrying a side on the pending row does not widen those capabilities.

## Cohesive implementation slices

Each slice is independently reviewed and merges only to `feature/squad-vs-squad`:

1. **Persistence and contract (High).** Add all four columns, migration, future contract shapes,
   migration tests, and build-18 guard evidence. No production behaviour.
2. **Invitation lifecycle (High).** Creation validation, public opponent lookup, accept/decline/
   convert transitions, eligible guest sides, visibility, authority predicate, events, and
   server/mock parity.
3. **Fixed roster and lineup (High).** Persist roster side, RSVP/add-player/guest-ingress rules,
   side-scoped pending-guest decisions, fixed-side lineup generation/editing, uneven-side copy, and
   same-side rating boundary.
4. **Product surfaces (Medium unless a contract boundary changes).** Web and mobile call-a-ball,
   invitation response, pending/declined callouts, two named sides, and navigation reachability.
5. **Milestone integration (High reviewer/merger).** Cross-slice review, focused checks, all scoped
   typechecks, and one full release suite only at the designated merge gate after build 18 clearance.

Mock and server change together in every behavioural slice. Tests distinguish their implementations
and cover home member, away member, away controller, dual member, stranger, suspended squad, pending,
accepted, declined, conversion, cancellation, uneven sides, and membership changes after play.

### Guest-ingress test matrix

Server and mock suites must carry the same cases, with rename-style probes proving that neither is a
wrapper around the other:

| Boundary | Required evidence |
|---|---|
| Pending choice | Public metadata/form offers home only; omitted legacy side infers home; explicit away or unrelated ID is rejected before insert. |
| Accepted choice | Home and away are both accepted when selected; unrelated IDs and an omitted ambiguous side return `validation_failed`. |
| Persisted identity | Every inserted squad-match guest row already has the validated side; approval preserves it and no rejected request leaves a row. |
| Side visibility | The chosen side's controller sees and decides the row; the other side's single-side controller sees no row and receives a non-disclosing refusal. |
| Dual control | A controller of both squads can list and decide either side's request, using the row side rather than a UI hint. |
| Controller-add | One controlled eligible side infers on `{ name }`; two require an explicit valid controlled side, including build-18 legacy rejection. |
| Invitation transition | Pending cannot create an away guest; after acceptance an away request succeeds; decline/conversion cannot orphan or expose an invalid side. |
| Unverified boundary | A side-bearing pending guest remains outside confirmed counts, lineup eligibility, locking, and rating until approval. |

## Safety and explicit exclusions

- Migration files may be authored and reviewed on the isolated feature line, and may be applied to
  disposable PGlite instances for tests while the build-18 gate is active.
- No squad-mode row in a shared environment, live-database test, preview database write, migration
  application to preview or production, deployment, or `main` merge while the gate is active.
- No new match lifecycle status, captain role, player borrowing, silent fallback, automatic timeout,
  or cross-squad rating permission.
- No production schema or migration execution as part of development; database behaviour uses
  disposable PGlite.
- The temporary build-18 guard is not weakened or regenerated. The additive wire design must keep
  it green.

## Review ownership

No author reviews their own slice. Contract/schema/migration, invitation state, authority,
visibility, fixed-side lineup, and final feature integration are High review boundaries. UI-only
surfaces may use Medium after their behaviour is fixed. Authors run focused tests and scoped
typechecks; the designated final merger runs the complete suite once.

### First review dispositions

| Finding | Amended boundary |
|---|---|
| Build 18 has no reliable identifier | Additive response fields, unchanged enums, optional RSVP side with unambiguous inference, and server-side lineup enforcement |
| Broad control contradicted host ownership | Host transfer actor and nominee are both restricted to the home side |
| Acceptance could lock with zero away players | One confirmed player per side plus atomic status reevaluation on acceptance |
| Picker-only opponent eligibility | Server and mock lock and validate public, active, distinct squads before insert |
| Migration prohibition contradicted slice 1 | Authoring/PGlite application allowed; preview/production application prohibited |

### Final re-review disposition: guest ingress

| Reviewer gap | Final boundary |
|---|---|
| Public guest had no persisted side | Tap-in stores a validated eligible home/away `squadId` before insert; it is immutable through approval. |
| Pending away participation was undefined | Home is the sole offered/inferred side until acceptance because the away squad has not consented. |
| Guest authority was match-wide | Server list and decision paths filter by the row's side; dual controllers may act on either. |
| Dual-controller add was ambiguous | One controlled side infers; two require selection; legacy omission returns `validation_failed`. |
| Compatibility and parity were unstated | Additive optional wire fields preserve ordinary/build-18 parsing; contextual ambiguity fails explicitly; mock and server share the matrix above. |
