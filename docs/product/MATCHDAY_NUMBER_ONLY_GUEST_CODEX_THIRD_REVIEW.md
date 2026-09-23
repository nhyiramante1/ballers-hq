Status: accepted with fixes

# Codex Third review — matchday number-only guests

The board labels this review `Sol · high`, while the active assignment protocol requires seats to
work at `Sol · medium` and leave High for a later pass. I reviewed source `0f1fa75` at Medium under
the one-round rule, fixed the sole P2 directly, and found no P1 or design disagreement.

## Review result

The feature contract is otherwise sound:

- `addPlayerInput` requires a trimmed name or integer jersey number, bounds the number to 1–99,
  and accepts the existing preferred-position enum.
- A named input still passes through `acceptableName`, including when it also supplies a valid
  jersey number. A genuinely number-only input skips name moderation because no name is stored.
- The existing squad authority resolver places an unambiguous controller-added guest on that
  controller's side and still refuses a dual controller without an explicit side.
- Server and mock persist and project jersey/position metadata, render number-only identity as
  `#<number>`, keep `host_added` rows verified, and count an in-capacity row as confirmed.
- No schema or migration was needed; the existing guest columns are used.

## P2 fixed in review

The HTTP route and mock parsed `addPlayerInput`, but the server's exported `addPlayer` domain
service trusted its compile-time `AddPlayerInput`. A direct server caller could therefore insert a
host-added row with neither name nor number or with an out-of-range jersey. This contradicted the
assignment's “must be impossible” boundary and made server/mock validation asymmetric.

The service now parses the same shared contract before moderation or transaction work. A database
regression covers empty identity, jersey 0, jersey 100, and a supplied objectionable name paired
with valid jersey 27; every case returns `validation_failed` and writes no host-added row.

## Verification

- Focused contract, mock, server-rule, database, and parity suite: 5/5 files and 134/134 tests
  passed after the correction.
- Mutation: bypassing the new service parse made the direct empty-identity case resolve and failed
  the targeted database regression 1/1. The production source was restored and the case passed.
- Explicit chair check: ordinary and off-app home hosts plus the accepted away controller passed
  3/3 focused database cases (86 unrelated cases skipped).
- Workspace typecheck passed for all four scoped workspaces.

## Final gate

- Collection parity passed at 255 files.
- Release gate, run once after restoring the mutation: 255/255 files and 2,817/2,817 tests passed
  in 280.94 seconds.

Next owner: Claude OG merge seat.
Required reasoning: Sol Medium for mechanical integration; the requested later High audit remains
available if the owner wants one.
Immediate next action: integrate the accepted-with-fixes review commit into `feature/matchday`.
Following-stage blocker: merge-seat acceptance; no migration, deployment, build, or production
action is part of this review.
