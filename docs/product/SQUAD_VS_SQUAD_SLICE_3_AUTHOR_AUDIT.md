# Slice 3 author audit — checkpoint, not definition-of-done sign-off

## Settled feature-line incorporation

Owner dispatch on current main requires incorporating feature `07b0ad6` before
Third's held review. Merge `66ad8ff` does so without conflicts, retaining the accepted
Slice 2 history and attendance correction `8049bb4`. Focused branch-local parity and
attendance replay: **2 files / 47 tests pass**; diff hygiene passes. No production
implementation or runner configuration changed. The incomplete author-removal checklist
below remains explicit; this merge is not a claim that every rule has mutation evidence.

Codex New, Sol Medium. Workflow source: current `origin/main:WORKPLAN.md` at
`6bdcd75`: every touched operation needs parity; every stated rule needs an individually
removed-rule failure. The settled Slice 2 base is accepted `8cea63b`, incorporated
in Slice 3 merge `3fb9fc1`. OG's independent ACCEPT is recorded at `fc916fb` in
`docs/product/SQUAD_VS_SQUAD_SLICE_2_ACTIVE_SIDE_REVIEW.md`. Current main `6bdcd75`
and persistence feature base `c379987` are ancestors of this tree. The review must
name the final pushed Slice 3 checkpoint, not an earlier uncorrected base.

## Settled-base parity extension

The focused parity probe now passes **26 cases**. New partitions cover public guest
pending/accepted/declined/ordinary side selection, rejection without a roster write,
single-controller inference, dual-controller omission refusal and decisions on both
side queues. Lineup evidence explicitly excludes an unverified pending guest from
confirmed count and assignments; ratings use the persisted played side even after
the rater's membership moves to the opposing squad. The inherited suspension
controls now assign valid persisted home/away sides to their four players; their
refusal precedence and no-write assertions are retained.

Scoped branch-local web typecheck and diff hygiene pass. This extension is clean
test evidence, **not** completed removal-mutation evidence for these new partitions.
The remaining checklist below still gates the single finished-article review.

## Operation inventory

Inventory follows the production diff `b2751a0..bc9b34a`, not changed test names.
Shared-helper callers are also composition surfaces, not assumed covered by a helper test.

| Direct operation / surface | Current parity evidence |
|---|---|
| listMatches / server list | Suspended-opponent row; side-scoped pending-guest count (added here) |
| getMatch / server get | Pending-guest visibility, selected RSVP side, generated/saved lineup |
| getMatchBySlug / getBySlug | Side-scoped pending-guest visibility and count (added here) |
| getPublicMatch | Unverified guest marker and invitation-side choices |
| setRsvp | Dual-member omission, selected side, conflicting re-selection |
| addPlayer | Uncontrolled side refusal; selected controlled side |
| tapInAsGuest | Accepted-side omission refusal; selected away-side persistence |
| approveGuest | Other-side refusal; own-side approval preserves persisted side |
| rejectGuest | Other-side refusal; own-side successful rejection |
| generateLineup | Exact generated assignments and persisted-side team mapping |
| saveLineup | Valid save; complete cross-side swap refusal |
| ratePlayer / submitRating | Checked-in teammate succeeds; checked-in opponent refuses |
| transferHost / dropHostAndTransfer | Away nominee excluded; resulting host agrees |
| Automatic/provisional lineup refresh | Internal composition surface: dedicated mutation/parity still required |
| Guest-request notification delivery | External side effect: recipient/copy probe still required; parity alone is not delivery proof |

The diff context's `me` method is unchanged and is not counted as a newly implemented operation.
The existing probe does not establish exhaustive inputs or every field for the represented operations.

## Individually restored mutation evidence

Each mutation ran alone. All production sources were restored before the final clean replay.

| Removed rule | Probe | Observed result |
|---|---|---|
| Dual-member omission must fail | resolveSquadRosterSide unit slice | 1 failure |
| Pending excludes away | resolveSquadRosterSide unit slice | 1 failure |
| Accepted admits away | resolveSquadRosterSide unit slice | 1 failure |
| Declined is closed | resolveSquadRosterSide unit slice | 1 failure |
| Ordinary roster side remains null | resolveSquadRosterSide unit slice | 1 failure |
| Explicit selection must be in the available controlled sides | controller-add parity | 1 failure, unexpected success |
| Server save enforces persisted squad/team mapping | lineup parity | 1 failure, unexpected success |
| Mock save enforces persisted squad/team mapping | lineup parity | 1 failure, unexpected success |

The complete-side swap replaces a one-player crossing input. It preserves headcounts, unique slots
and contiguous ordinals, isolating the squad/team boundary from generic lineup validity checks.
This is a stronger input partition, not a test deletion or production semantics change.

## Remaining author work, before final High review

The following rule partitions require explicit traceability and individual mutation evidence.
Existing unit/database assertions may supply it, but presence is not yet observed-removal evidence:

1. Pending public legacy omission infers home; explicit away/unrelated selection leaves no row.
2. Accepted public home/away controls; unrelated side refusal; declined/conversion transition cleanup.
3. Single controlled side inference, dual-controller omission, and dual guest listing/decisions.
4. Pending guest exclusion from confirmed count, locking, lineup and ratings; approval preserves side.
5. Confirmed-side immutability after membership changes, and same-side rating based on played side
   rather than current membership.
6. Home-only host-transfer actor and nominee eligibility, including membership/role changes.
7. Fixed uneven sides without balancing/borrowing, independent position assignment, and automatic
   lock/provisional-refresh composition.
8. Side-scoped guest push recipients and best-effort post-commit delivery.
9. Slice 2 inherited rules must retain their existing evidence and incorporate the accepted
   `8cea63b` correction before the finished combined article is submitted.

This checkpoint does **not** request another intermediate review. OG accepted the narrow
`8cea63b` correction; Third's reserved High pass is for the finished Slice 2+3 article.

## Clean checkpoint validation

Focused parity, match-rules and unchanged Build 18 wire suites: **3 files / 96 tests pass**.
Scoped web typecheck and diff hygiene pass; collection parity remains exact at 212 files.
No production implementation remains modified. Temporary exact-workspace-export Vitest aliases
resolve this worktree's shared/db source rather than the other checkout behind dependency junctions;
they are removed before publication. No install, migration, shared harness, runner/lane adoption,
release suite, deployment, preview or production write occurred.

Next owner: Codex New, Sol Medium.
Immediate action: finish the remaining author partitions/mutations on settled `8cea63b`,
then provide one completed combined handoff naming the exact pushed checkpoint.
Following-stage blocker: no final review claim until this audit is complete; independent final
High acceptance before feature integration, plus owner release clearance before main/deployment.
