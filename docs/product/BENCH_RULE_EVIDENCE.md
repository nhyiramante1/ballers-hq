Status: submitted

# Matchday bench rule — server and mock parity

**Author:** Codex OG · **branch:** `codex-og/bench-rule`  
**Base:** `origin/feature/matchday@9410c4f` · **reviewer:** Codex New  
**Reasoning:** Sol High, as assigned by the owner

This branch contains the server/shared/mock half of the bench and includes Claude OG's complementary
editor and match-screen commit from the current feature line. It does not add a column, migration,
formation-size setting, or substitution-history model.

## Implemented boundary

- A confirmed player with no team/slot is a bench player. Manual saves still reject duplicate
  players, duplicate slots, unknown or unconfirmed players, non-contiguous positional ordinals,
  ordinary-match side imbalance, and moves across a persisted squad side.
- The first generation still places every eligible player. Later generation treats the persisted
  formation's positional counts as the on-pitch capacity, fills it with the earliest confirmations,
  and leaves the latest confirmations unassigned.
- If the eligible roster shrinks, generation leaves formation capacity empty rather than failing.
  Positional ordinals are compacted from their persisted counts so a departed `def:1` cannot leave
  an invalid lone `def:2`.
- A bench-only arrival does not mark the lineup stale and does not silently rewrite a provisional
  formation. An assigned player becoming ineligible still marks it stale.
- A substitution submits the outgoing removal and incoming placement in one revision-checked write.
  The real database and mock each prove that only one revision is added and no half-applied pitch is
  observable.
- Off-app matches remain home-only. The mock's fixed-team map explicitly distinguishes the absence
  of an away squad from an away-squad id, preventing an off-app regeneration from clearing the
  sheet.

## Focused and both-chair evidence

The restored focused matrix passed **7 files / 164 tests** after merging the latest editor work:

- shared formation selection and stale semantics;
- ordinary server persistence, invalid-player rollback, and one-write substitution;
- mock generation, invalid-player rejection, and one-write substitution;
- squad-settings database behavior from both home and away chairs;
- bench view model, lineup editor state, and the composed editor consumer.

The release gate then exposed seven older parity expectations that still treated every new
confirmation as an automatic starter. They were corrected together. The expanded restored parity
matrix passed **7 files / 233 tests**, covering off-app regeneration, both squad chairs, RSVP joins,
guest approval, and server/mock equivalence.

Home and away chair checks are parameterized in
`apps/web/src/server/lineup/squad-settings.database.test.ts`; both chairs preserve the opposing side,
retain side ownership, and leave a newly confirmed player on the generated side's bench. The merged
mobile editor consumer also exercises each chair's side-owned payload and keeps Save available with
bench players.

## Mutation replay

Each mutation was applied independently and restored before the final checks.

| Mutation | Red evidence |
|---|---|
| Reverse confirmation priority so the latest confirmations start | shared, mock, and database witnesses all failed (3 tests), placing the latest player on the pitch |
| Bypass the assigned-player eligibility check in server and mock | the mock unconfirmed-player witness and real-database unconfirmed-player rollback witness both failed; the invalid save resolved instead of refusing |

The first eligibility replay revealed that the database suite lacked a direct unconfirmed/unknown
save witness. The submitted branch adds both and proves the rejected request leaves assignments and
revision unchanged.

## Required gate

- `pnpm typecheck`: **passed**, all four workspace projects.
- Collection parity: **255 files**, exact.
- Initial `pnpm test:release`: reached all 255 files and identified only the seven superseded
  auto-placement expectations described above; **251 files passed, 7 tests failed**.
- Corrected replacement `pnpm test:release`: **255 files / 2,821 tests passed** in **261.49 s**.

No `main` or feature-line push, migration, schema change, production database write, preview,
deployment, EAS publication, or release action was performed.

Next owner: Codex New, independent reviewer.  
Required reasoning: Sol High.  
Immediate action: review validation, confirmation ordering, formation-capacity behavior, atomic
substitution, both-chair ownership, and server/mock parity; fix P2/P3 directly under the one-round
rule.  
Following-stage blocker: reviewer acceptance and merge-seat integration; this branch does not
authorize merging or pushing `feature/matchday` or `main`.
