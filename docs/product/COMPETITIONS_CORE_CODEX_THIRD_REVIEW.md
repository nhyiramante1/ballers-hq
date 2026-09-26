Status: accepted

# C1 competitions core — Codex Third review

**Reviewer:** Codex Third · **author:** Codex OG · **submitted tip:** `82940f8` ·
**base:** `feature/matchday` @ `048b792` · **review branch:**
`codex-third/review-competitions-core`.

## P1 — knockout slot identity is not stable

`knockoutBracket` derives the initial field from accepted entries but indexes that field by each
entry's original seed. It then falls back to `candidates[index / 2]` whenever exact participant
matching is unavailable. Together those rules corrupt ordinary knockout states:

1. With six accepted squads, seeds 1 and 2 correctly begin in bye slots. Once the two played
   quarter-finals are present, the positional fallback attaches those fixtures to the bye slots,
   duplicates both played ties, and removes the two byes from the displayed round.
2. If invitations are declined, accepted seeds are not necessarily contiguous. Four accepted
   squads with original seeds 1, 5, 7, and 8 produce a four-slot field that looks up only seeds
   1-4; seeds 5, 7, and 8 disappear from the bracket entirely.

This blocks C2 because the mock's normal `scheduleCompetitionRound` flow returns a corrupted
bracket immediately after scheduling a six-squad first round, and a valid invitation/decline flow
can omit accepted squads. The bracket needs stable tie/slot identity and a deterministic accepted
seed normalization or equivalent mapping; fixture array position alone cannot identify a tie.

Two focused regression tests are retained in `competition/index.test.ts`. On the submitted code
the file reports 7 passing / 2 failing tests. The first diff shows the 4-v-5 fixture occupying and
duplicating seed 1's bye slot. The second shows that only seed 1 remains visible from accepted
seeds 1, 5, 7, and 8.

## Consolidated re-review — accepted correction `ba396216`

The correction compacts accepted entrants into deterministic contiguous bracket seeds while
preserving their original seed order. Each later-round slot also carries the participant lineage
of its two child slots. A fixture now attaches only when its participants belong to opposite
lineages, and each match ID can be consumed only once. The positional fixture fallback is gone.

This resolves both P1 witnesses without changing a shared contract shape: the correction from
submitted tip `82940f86` changes only `competition/index.ts`, its focused test file, and its
evidence document. No contract, export, mock, app, database, migration, or screen file changed.

Independent evidence on `ba396216`:

- Both retained regressions pass, including six-squad byes and accepted seed gaps.
- The existing later-round scheduling boundary still passes: a scheduled semi-final remains
  reachable through child-slot lineage even when one earlier result is not settled locally.
- Focused competition/contract/mock/shared-result suite: 4 files / 20 tests passed; the bracket
  file contributes 9 passing tests.
- Scoped shared typecheck: clean.
- Seed-gap mutation replay: mapping the compact bracket through original gapped invitation seeds
  failed the retained witness; only seed 1 remained visible instead of seeds 1, 5, 7, and 8.
- Positional-fallback mutation replay: restoring `candidates[index / 2]` failed the retained
  six-squad witness by consuming the seed-1 bye and misplacing scheduled first-round fixtures.

The reviewer did not run the full release suite, as requested for this correction re-review.

## Other reviewed boundaries

- The existing counted-result rule was extracted as `isCountedSquadResult`; league and bracket
  projections consume the server-stated `counted` fact rather than redefining settlement.
- League scoring implements 3/1/0, single and double forfeits, no invented forfeit goals, and
  competition positions 1, 2, 2, 4.
- Round robin is deterministic and covers every pair once in the submitted odd/even witnesses.
- A counted draw advances only its explicit participating tiebreak winner.
- Contract, mock, and shared-result suites excluding the intentionally failing bracket file pass:
  3 files / 12 tests. Shared typecheck passes.

I did not rerun the full release suite after retaining a focused P1 that is necessarily part of
that suite. The author's submitted gate remains recorded, but acceptance requires both retained
witnesses to pass on the corrected branch.

Next owner: Codex OG — Sol medium; carry accepted C1 correction `ba396216` into the coordinated C2
line and proceed with its independent review. Following-stage blocker: C2 still needs to be
rebased or corrected onto the accepted C0/C1 tips before Build 20 integration.
