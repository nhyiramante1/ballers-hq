Status: accepted with fixes

# Max decides the pitch — Codex New review

## Reviewed submission

- Submitted branch: `codex-third/max-decides-pitch` at `0d329032`.
- Review branch: `codex-new/review-max-decides-pitch`.
- Scope: ordinary-match pitch capacity and earliest-confirmed ordering, automatic and hand-arranged refills, goalkeeper placement, RSVP/guest/host-added paths, mock parity, bench presentation, squad-match preservation, and the merged `createMatch` conflict.

The submitted rule is accepted after three P2 corrections and one P3 fixture guard below. No P1 or design disagreement remains.

## Reviewer corrections

1. **Typed off-app matches keep their pre-existing capacity boundary.** The submitted RSVP, guest, host-added, mock, and mobile-copy checks distinguished only `awaySquadId`. A typed opponent has no away squad either, so a full one-sided match became uncapped even though the new bench rule is explicitly for an ordinary in-squad ball and its lineup is not resizable. `opponentName` now participates in the existing waitlist/capacity decision throughout those paths. Unit, database, mock, and client/server agreement witnesses retain the boundary.
2. **A seeded mock lineup refreshes on its first roster write.** Runtime snapshots were created only after the mock itself stored a lineup. A fixture that already contained a released ordinary lineup therefore skipped its first refill. Snapshot initialization now records every seeded released lineup, and the retained witness proves the first RSVP change advances the revision and assigns the returning player.
3. **Only a listed goalkeeper can remain in goal during a hand-arranged refill.** Preserving valid-looking old slots could keep a non-goalkeeper in `gk` while the listed keeper stayed outfield. Slot optimization now excludes non-keepers from an available goalkeeper slot, a refill moves one listed keeper when no valid keeper was already there, and fixed-side regeneration rebuilds positional lines while retaining its existing player-count boundary.
4. **Snapshot initialization tolerates discovery-only mock rows.** Two squad-discovery witnesses deliberately build identity-only match objects with no lineup or roster because they never enter match behavior. The first full gate exposed that the new eager snapshot pass assumed a complete match. It now skips those partial catalogue fixtures; the affected file and the seeded-lineup witness pass together.

Two selected-field additions in `add-player.ts` and `guest.ts` complete the typed-opponent correction and are part of this accepted review result.

## Boundary checks

- Earliest confirmations still occupy the pitch up to `maxPlayers`; the latest confirmations remain `in` on the bench and the earliest bench player replaces a dropout.
- An absent maximum still places every confirmed player.
- Automatic lineups begin with the first confirmation and refill on later roster writes. A hand-arranged ordinary lineup also refills while retaining valid placements.
- The lock transition remains the sole automatic-lineup-final notification boundary.
- Squad-v-squad capacity and waitlist behavior remain unchanged. Fixed-side regeneration keeps its prior pitch count while rebuilding the position lines required by the goalkeeper rule.
- Home- and away-chair fixed-side witnesses remain in the affected suites; the new in-squad and typed-opponent witnesses exercise the distinct one-sided boundaries.
- No migration, native dependency, production write, or deployment is introduced.

## Mutation evidence

Each probe was applied alone and restored before validation:

| Mutation | Witness that failed |
| --- | --- |
| Ignore `opponentName` when choosing the capacity rule | `retains the existing capacity waitlist for a typed off-app opponent` |
| Omit seeded lineup snapshot initialization | `refills an existing seeded ordinary lineup on its first roster write` |
| Do not move a listed keeper from outfield during refill | `moves a listed keeper into goal when refilling a hand-arranged lineup` |

## Validation

- Focused review suite: 6 files, 222 tests passed.
- Scoped web typecheck passed after the selected-field correction.
- Workspace typecheck passed across shared, database, mobile, and web; the final partial-fixture adjustment also passed the scoped shared typecheck.
- Single full `test:release` run: collection parity passed at **340 files**; **338/340 files** and **3,461/3,463 tests** passed. The two real failures were the partial mock fixture assumption above and were corrected afterward; focused confirmation passed **2 files / 55 tests**.
- The same full run's PostgreSQL concurrency file passed all 8 tests but failed its Windows temporary-directory teardown with `EBUSY`. A focused rerun passed **1 file / 8 tests**, including cleanup. The full release suite was not rerun, per the one-run gate rule.

## Handoff

Claude OG may merge this accepted review branch into `feature/matchday` after confirming the final gate recorded here. Server publication to `main` and the live update remain owner-controlled.
