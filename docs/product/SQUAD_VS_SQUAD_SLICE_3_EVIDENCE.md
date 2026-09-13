# Squad versus squad — Slice 3 integrated handoff

Current status and final review boundary: see
[`SQUAD_VS_SQUAD_SLICE_3_AUTHOR_AUDIT.md`](./SQUAD_VS_SQUAD_SLICE_3_AUTHOR_AUDIT.md).
It supersedes the historical counts and unfinished-review status in this handoff.
The author submission is now ready for one final independent High review on settled feature
`288d6c6`; it is not permission to integrate, implement settings persistence, or publish main.

## Historical integration checkpoint

Author: Codex New. Integration reasoning: Sol Medium, explicitly assigned by current
`origin/main:WORKPLAN.md` (assignment entry introduced at `99e795d`).

## Provenance and merge resolutions

- Existing Slice 3 implementation: `bc9b34a`, based on Slice 2 `b2751a0`.
- Integrated correction: `origin/codex-og/svs-slice-2-corrections` at `41d4a21`,
  including its parity foundation `7027252`. Both histories are retained.
- The three conflicts were in mock list/slug reads and overlapping appended tests.
  List reads keep OG's active-home filter and suspended-away degradation, and retain
  Slice 3's viewer-relative pending-guest filtering. Direct slug reads keep OG's
  availability/visibility refusal and return Slice 3's viewer-filtered detail.
- Both branches' appended contract tests survive. The cancellation refusal fixture
  remains an explicitly unrelated viewer rather than accidentally retaining squad authority.
- Three Slice 3 authority projections now select `cancelledAt` and `kickoffAt`,
  required by the corrected Slice 2 authority subject. No authority rule was loosened.
- The suspended-opponent representation is OG's reviewed-candidate shape:
  retain the match/RSVP/response, but project `awaySquad: null` in lists; direct
  detail and writes continue refusing access. This integration does not substitute a new shape.

Slice 2 is still awaiting Codex Third's independent re-review. This descendant
checkpoint does not accept that correction or publish either slice to the feature line.
Unrelated main advances, including CV-189, were not merged as part of this assigned integration.

## Implemented Slice 3 boundary

The existing implementation supplies explicit/inferred roster-side selection with immutable
confirmed sides, side-scoped controller-add and public guest ingress, side-scoped pending guest
reads and decisions, fixed home-A/away-B lineup generation and edit validation, same-side
ratings, and home-side-only host succession. Ordinary matches retain their existing path.
No schema/migration, worker default, shared harness, test deletion, install, deployment,
production/shared database write, or Build 18 baseline regeneration occurred.

## Parity extension

Six probes were added to the existing disposable-PGlite parity file (16 probes total):

| Boundary | Observable comparisons and controls |
|---|---|
| RSVP | Ambiguous dual membership fails; explicit away RSVP succeeds; later home selection fails without moving the row |
| Ingress | Uncontrolled controller-add side and ambiguous public side fail; valid home friend and away public guest retain their sides |
| Guest decisions | Away-only controller cannot see/approve/reject home pending rows; its own guest can be approved and another rejected |
| Lineup | Generated assignments agree exactly; valid save agrees; a cross-side edit fails on both implementations |
| Ratings | Checked-in opponent fails; checked-in teammate succeeds with identical submission |
| Host succession | An away nominee is not selected; resulting host agrees |

Inputs share IDs and Date-only fixed clocks. Generated assignment comparisons are sorted by ID
because row query order is not the lineup contract; neither team nor slot is normalized away.
New ingress IDs are deliberately not compared: stored side/verification and response markers
are compared instead. Error codes are asserted independently against the expected code, not
merely compared to each other. Existing Slice 2 probes retain full error comparisons.
These probes are not exhaustive HTTP-authentication, transaction-race, notification-delivery,
or every-response-field parity evidence; those remain independent review surfaces.

## Validation

Final cohesive focused replay: **16 files / 300 tests pass**.

- Shared: Build 18 wire guard, match-rules, lineup, squad-vs-squad contract, mock host actions.
- Mobile: HTTP match API seam.
- Web: add-player unit, match creation/RSVP/guest database, lineup database,
  rating unit/database, cancellation database, match push database, parity database.
- Shared, web and mobile scoped TypeScript checks: pass.
- `node scripts/test-collection-parity.mjs`: **212 files, exact**.
- Diff hygiene and conflict-marker checks: pass.

Earlier parity attempts failed on three incorrect probe assumptions: uncontrolled side error
spelling, inherited fixture lineup revision, and assuming public unverified guests were hidden.
The inputs/expectations were corrected against the actual contracts; no production code was
changed to satisfy those probes. Public rosters retain unverified markers; private controller
detail is the side-filtered surface.

Tooling used Node `v24.16.0` and Vitest `4.1.10`. No full suite or release gate ran.
Vitest/collection child-process execution needed sandbox escalation; no external application
service was contacted by these tests.

### Worktree-source resolution

The existing ignored dependency junction resolves workspace package links into the separate
`campus-ball` checkout, not this feature tree. Focused execution therefore used temporary
`vitest.svs-local.config.ts` and `tsconfig.svs-{shared,web,mobile}.json` files, removed before
the commit. The ordinary committed runner and lane definitions are unchanged.

To reproduce without installing: generate exact Vitest aliases from every export in this
tree's `packages/shared/package.json` and `packages/db/package.json`, resolving each to
its local package directory. Prepend those aliases to each original inline project's aliases,
retaining project settings. For each scoped tsconfig, extend its original and add absolute
paths for `@campus-ball/shared`, `@campus-ball/shared/*`, `@campus-ball/db`, and
`@campus-ball/db/*` into this tree; retain the app's `@/*` (and mobile asset) paths.
Disable incremental output in the temporary configs.

Run the local dependency Vitest executable with `run --config vitest.svs-local.config.ts`
and the 16 focused files above, then the local TypeScript executable with
`-p tsconfig.svs-{shared,web,mobile}.json --noEmit` separately.
Collection parity uses the unchanged committed configuration and does not execute tests.

## Handoff

Next owner: independent Slice 3 reviewer designated by the owner/merge seat.
Required reasoning: Sol High for the cohesive side-authority and roster/lineup/rating boundary.
Immediate action: review this exact integrated descendant, after confirming the Slice 2
`41d4a21` re-review outcome; return consolidated findings rather than per-file rounds.
Following-stage blocker: independent acceptance of both slices before feature integration;
Build 18/owner release clearance before any main publication or deployment. The designated
milestone merger, not this author, owns the eventual single full release gate.
