Status: ready for review

# Frozen Build 19 own-side legacy save

## Boundary

The installed Build 19 squad-match editor sends only the viewer's own assignments through legacy
`saveLineup`. The server and mock now treat an omitted opposing row as unchanged. If an opposing row
is supplied, it remains compare-only and must exactly match its stored team and slot; supplying an
assignment for an unassigned opponent still conflicts. The existing opposing-colour comparison is
unchanged.

Writes remain scoped to the represented squad. This correction does not change the dedicated side
endpoint, permissions, projection, notification, generation, sharing, or lineup revision contract.

## Regressions

- Database regressions cover both home and away chairs with assigned opposing starters and an
  opposing bench row. An own-side-only payload succeeds, changes only the represented side, preserves
  the opponent byte-for-byte, and marks only the represented side manual.
- The existing side-scope composition case now proves that an empty legacy payload clears only the
  represented side and preserves the opponent.
- Mock regressions cover the same home and away own-side payload and preservation boundary.
- Existing database and mock tests continue to prove that exact opposing rows are accepted as
  compare-only while a changed opposing slot or colour is rejected without a write.

## Mutation replay

Restoring the previous comparison made five focused cases fail with `lineup_conflict`: the home and
away database witnesses, the home and away mock witnesses, and the empty own-side clear. The
correction was restored and the focused run passed 2 files / 80 tests.

## Validation

- Both-chair focused server and mock run: 2 files / 80 tests passed.
- `pnpm typecheck`: passed for all four workspace projects.
- `pnpm test:release`: collection parity passed at 269 files; 269 files / 2,929 tests passed in
  155.05 seconds.

Next owner: Codex Third. Required reasoning: Sol high. Immediate action: review the frozen-client
own-side preservation and explicit-opponent refusal boundaries. Blocker: reviewer acceptance before
the correction joins the batched Build 19 server update.
