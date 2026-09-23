Status: ready for review — privacy-safe pitch overlap facts pass the complete author gate.

# Pitch-clash nudge evidence

## Boundary implemented

- Added `POST /api/matches/pitch-clashes` and matching HTTP/mock `checkPitchClashes` methods.
- Input is only the proposed venue, kickoff, duration, and an optional match id to exclude while
  editing. The endpoint is advisory and separate from every create/update write, so an overlap
  cannot block a save.
- Overlaps use half-open windows: an existing match must start before the proposed end and end after
  the proposed start. Back-to-back fixtures are not clashes.
- Cancelled fixtures, other venues, and the explicitly excluded edited fixture are ignored.
- Each returned fact is `relation: "own" | "other"` plus a nullable title. The title is present for
  the viewer's own fixture and for an already-public fixture; a private outside fixture returns
  `title: null`, revealing only that the pitch is occupied.
- The response contains no UI wording, severity, dialog instruction, or save decision. Claude OG's
  screens can render the same facts as plain information or an amber nudge.
- Named additive index: `matches_venue_kickoff_idx` on `(venue_id, kickoff_at)`. This branch does not
  add a migration; the merge seat owns generation.

## Server and mock parity

- `apps/web/src/server/match/pitch-clash.database.test.ts`: 2 database tests pass, covering own,
  public-other and private-other facts; privacy; cancellation; venue filtering; exclusion; and both
  exact adjacency boundaries.
- `packages/shared/src/mock/pitch-clash.test.ts`: 1 parity test passes with the same three facts and
  the same half-open boundary.
- The HTTP client uses the shared route and schemas; the scoped shared, web, and mobile typechecks
  pass.

## Mutation replay

Each material mutation was applied independently and reverted:

- Naming a private outside draft made the privacy test fail with `Secret fixture` instead of null.
- Extending the kickoff upper bound by one millisecond made an exactly adjacent fixture appear.
- Classifying every overlap as outside made the own-fixture relation assertion fail.

## Complete author gate

- `pnpm typecheck`: passed across shared, database, web and mobile.
- `pnpm test:release`: collection parity passed at 258 files; 258 files / 2,838 tests passed.
- No screen, migration, runner, production, or save-path behavior changed.
