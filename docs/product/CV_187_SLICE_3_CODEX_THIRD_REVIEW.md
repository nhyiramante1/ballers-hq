Status: accepted with fixes

# CV-187 slice 3 — Codex Third review

Reviewed at Sol Medium as required by the active assignment protocol. The server/data aggregation
would normally warrant High; this is the independent Medium pass requested by the board.

## Decision

The derived record is correct and remains non-authoritative: it counts only accepted, on-app,
non-cancelled squad matches whose reported result is undisputed and past its challenge deadline.
Home/away outcomes invert correctly, pending and disputed claims do not become W-D-L, and an
unreported home match is attributed without inventing an away loss. No schema, migration, stored
counter, production write, or outsider projection was added.

I fixed two P2/P3 composition gaps directly under the one-round review rule:

1. Head-to-head was nested inside `match.result !== null`, making historical matchup context
   invisible on the upcoming match where it is useful. It now renders as its own section whenever
   the server supplies `headToHead`; the screen witness uses an upcoming match with no current
   result.
2. The database composition suite tested the aggregate loader but not the authenticated match
   projection from both chairs. It now proves inverse home/away records and verifies that an
   ambiguous dual-squad member receives `headToHead: null` until a side is selected.

No P1 or unresolved design disagreement remains.

## Independent evidence

- Focused review matrix: 9 files / 135 tests passed.
- Reviewer-fix matrix: 3 files / 6 tests passed, including server home, away and ambiguous-chair
  composition plus the upcoming screen.
- `pnpm typecheck`: all four workspaces passed.
- Collection parity: exact at 247 files on both release attempts.
- Release attempt 1: 246/247 files and 2,685/2,686 tests passed; one untouched push-notification
  database suite timed out in its 10-second reset hook. Its isolated replay passed 21/21 in 7.97 s.
- Replacement release attempt: 246/247 files and 2,685/2,686 tests passed; a different untouched
  result database suite timed out in its 10-second reset hook. Its isolated replay passed 35/35 in
  8.69 s. The reviewed files and every focused witness stayed green. A third full run was not
  launched merely to chase machine-load-dependent reset timing; Claude OG's merge checkpoint
  remains the next full-suite boundary.
- `git diff --check`: passed.

Next owner: Claude OG, merge seat.
Required reasoning: Sol Medium under the active protocol.
Immediate next action: take the two reviewer commits and run the feature-line merge checkpoint.
Following-stage blocker: merge-seat integration and its clean release gate; no main merge,
deployment, migration, preview, or production write is authorized by this review.
