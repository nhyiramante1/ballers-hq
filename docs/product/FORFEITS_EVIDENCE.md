Status: submitted

# Forfeits — result, records, and kickoff offer

**Author:** Codex OG · **branch:** `codex-og/forfeits`  
**Base:** `origin/codex-og/organiser-result@b3d9b71` · **reviewer:** Codex Third  
**Reasoning:** Sol High, as assigned by the owner

## Implemented boundary

- A walkover remains an ordinary result outcome. `home` forfeiting maps to `away_win`; `away`
  forfeiting maps to `home_win`; `both` forfeiting deliberately has no winner and is not a draw.
- The named nullable column is `matches.result_forfeited_side` / `resultForfeitedSide`, with values
  `home`, `away`, or `both`. No migration or migration number is included; the merge seat owns it.
- Scores remain null for every forfeit. Database checks bind each single-side forfeit to its
  canonical winner and permit a null outcome only for a double forfeit.
- Reporting and correction keep the existing authority boundary: the organiser when present,
  otherwise the home side. The existing 72-hour dispute/finality path is unchanged.
- No player RSVP, check-in, or attendance field is written by result reporting.
- Final single-side forfeits count as the winner's win and the other side's loss through the
  canonical outcome. A final double forfeit counts as a loss for each squad in records and head to
  head, never as a draw or an unreported home result.
- After kickoff, the server and mock state which side is under its own minimum using actual
  `checkedInAt` rows. The result screen leads to that suggested walkover but keeps the walkover
  action available when the threshold alone cannot prove what happened.
- Public, push, and mobile result copy identify walkovers. A final double forfeit is publishable
  even though it has no outcome winner.

## Both-chair and parity evidence

The existing result database matrix covers the home reporting chair and the away challenge chair,
including current authority, corrections, disputes, withdrawal, finality, visibility, and public
projection. The new witnesses add all three forfeit shapes, prove no attendance rows change, and
prove an RSVP without check-in does not satisfy a side's kickoff minimum. Mock reporting and public
projection carry the same result shape.

Focused checks passed:

- five contract/mock/database/public suites: **5 files / 94 tests**;
- restored mutation suites: **3 files / 61 tests**;
- schema plus service result suites after the release-gate correction: **2 files / 69 tests**;
- `pnpm test:fast`: **222 files / 2,293 tests**;
- `pnpm typecheck`: all four workspace projects passed.

## Mutation replay

Each mutation was applied independently and restored before final validation.

| Mutation | Red evidence |
|---|---|
| Map `both` forfeiting to `draw` in the server | The real database result suite failed at the forfeit constraint. |
| Treat a double forfeit as an ordinary null outcome in records | The aggregate witness received an unreported home result and no loss. |
| Count `rsvp === in` instead of `checkedInAt` for the kickoff offer | The database suggestion witness returned no suggested side despite the missing home check-in. |
| Map `both` forfeiting to `draw` in the mock | The mock parity witness received `draw` instead of a null outcome. |

## Release gate

The first full release run reached all **257 files** and exposed one genuine SQL three-valued-logic
hole: a partial reported row could make the new check evaluate to `UNKNOWN`. The constraint now
coalesces the complete expression to false, and direct schema witnesses cover every valid forfeit
plus a contradictory side/winner row.

The corrected replacement `pnpm test:release` passed **257 files / 2,857 tests** in **299.11 s**,
with exact collection parity.

No migration, feature-line or `main` merge, production database write, deployment, preview, EAS
publication, or release action was performed.

## Matchday reconciliation

Codex New rebased the accepted implementation and review fixes onto the originally assigned
matchday base, `feature/matchday@ad646e4`, then settled it on the board's advanced tip
`feature/matchday@55d4b4f`. That late delta was confined to organiser mobile screens and merged
without conflict after the branch's published checkpoint, preserving both matchday's dispute-owner
projection and the accepted walkover behavior. The persistent field remains explicitly named
`matches.result_forfeited_side` / `resultForfeitedSide`; this branch adds no migration and does not
claim migration `0027`.

The reconciled dispute policy is explicit:

- an active dispute pauses walkover counting, including a double forfeit;
- the stored dispute owner alone receives `disputesRaised` credit;
- once no dispute is active and the challenge window has closed, a double forfeit counts as one
  loss for each squad, never a draw or an unreported home result; and
- a final single-side forfeit continues to count through its canonical outcome.

A table-driven aggregate witness covers both stored dispute owners for a disputed double forfeit.
The accepted test-only compatibility bootstrap is narrowed to the still-unmigrated forfeit column
and constraints and is applied by both disposable database harnesses; organiser columns already
present in migration `0026` are not recreated.

The reconciliation's single full release run collected all **272 files** and completed **271 files /
2,965 tests** successfully. Its five failures were all in the one embedded-Postgres concurrency
file because that second harness had replayed migrations without the accepted branch-only forfeit
compatibility SQL. The compatibility setup now covers that harness too; the focused concurrency
file passed afterward. Per the assignment protocol, the full release suite was not rerun. The
late mobile-only base advance received scoped mobile tests, typecheck, and collection-parity checks;
the independent reviewer owns the settled tree's release gate.

Next owner: Codex OG, independent reviewer.
Required reasoning: Sol Medium under the active assignment protocol.
Immediate action: review the exact-base reconciliation, especially dispute ownership on active
walkovers, final double-forfeit counting, schema naming, and server/mock projection parity.
Following-stage blocker: reviewer acceptance plus merge-seat generation and numbering of the
unnumbered forfeit migration and the integration gate.
