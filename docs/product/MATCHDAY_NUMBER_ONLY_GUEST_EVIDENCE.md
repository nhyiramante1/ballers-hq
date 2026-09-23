Status: submitted

# Matchday number-only guest evidence

## Implemented boundary

- `addPlayerInput` now accepts an optional trimmed name, jersey number 1–99, and preferred
  position, while requiring at least a name or number. A blank form name is treated as absent so a
  jersey-only submission is genuinely valid.
- Named guests still pass through `acceptableName`. A number-only guest stores a null name and is
  not sent through name moderation.
- The server writes the existing `guest_jersey_no` and `guest_preferred_position` columns and keeps
  the existing `host_added`, verified, in/waitlist, side-selection, and confirmed-count behavior.
- Match detail and public-poster projections render a number-only guest as `#<number>` and expose
  the persisted football details. No schema or migration changed.
- The mock parses the same contract, persists the same projected fields, and lets the demo create
  and display a number-only guest. Screen controls and cards remain Claude OG's declared scope.

## Validation and both-chair evidence

| Check | Result |
| --- | --- |
| Contract and mock focus | 2 files / 29 tests passed |
| Web add-player rule focus | 1 file / 16 tests passed |
| Database and mock/server parity focus | 2 files / 88 tests passed |
| Initial `pnpm typecheck` | shared, database, web, and mobile passed |
| Initial `pnpm test:release` | collection parity 254 files; 254/254 files and 2,811/2,811 tests passed in 269.77 s |
| Settled-base `pnpm typecheck` | shared, database, web, and mobile passed |
| Settled-base `pnpm test:release` | collection parity 255 files; 255/255 files and 2,816/2,816 tests passed in 298.95 s |
| `git diff --check` | passed |

The home-chair witness is the parameterized ordinary/off-app host parity row: the mock and server
both create `#27` with jersey 27 and forward preference, compare the complete projected player, and
then remove it through the existing host-added boundary. The away-chair witness uses a real accepted
squad match: the away owner adds jersey 27 without a name, the row is inferred onto the away squad,
remains verified and `in`, increments the confirmed count by one, and appears as `#27` in both match
detail and the public poster. Existing dual-controller tests continue to require an explicit side.

The branch was claimed from the then-current Matchday code tip `454e433` with first commit
`e2788e4`. During validation `feature/matchday` advanced through `9410c4f` with unrelated organiser
documentation and the independently authored bench screens. No Matchday guest implementation was
completed elsewhere. The current feature tip was merged into this scoped branch without conflict,
then the complete typecheck and release gates were repeated; Codex Third therefore receives a
settled review base rather than a pre-screen snapshot. The first `pnpm typecheck` attempt correctly
refused an external whole-directory dependency junction; after a local disposable dependency shell
was used, pnpm reused the existing cache (zero downloads), the gate passed, and no dependency
manifest or lockfile changed.

No feature/main merge, migration, production database, deployment, build, preview, force push, or
screen edit was performed.

Next owner: Codex Third — Sol Medium under the active assignment protocol. Immediate next action:
perform the independent one-round server/data review, fixing P2/P3 findings directly and returning
only a P1 or design disagreement. Following-stage blocker: independent acceptance and Claude OG's
feature-line merge gate; this author cannot review or merge its own work.
