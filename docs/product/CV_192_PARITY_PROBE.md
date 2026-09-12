# CV-192 — mock/server parity probe, first slice

## Boundary

The probe in `apps/web/src/server/parity/mock-server.database.test.ts` builds one logical fixture,
seeds its relational equivalent into disposable PGlite, drives both implementations with the same
operation inputs, and compares the observable answer implicated by each historical divergence.

It covers:

- CV-143: `ratePlayer` followed by `getMatch`, including `ratingsGiven` and
  `hasRatedTeammates`.
- CV-147: `searchSquads` through a name-only query that the handle cannot satisfy.
- CV-154: `getMatch.ratingReceived` on a completed match with a reveal timestamp.
- CV-155: crest coherence across `getMatch` and `listMySquads`.
- CV-156, as superseded by CV-165: an own-block remains present in the squad-scoped player list
  and does not change its size.
- CV-166: `listUserBlocks` resolves the blocked player's current display name rather than a
  block-time snapshot.
- CV-189: on a non-completed match, the closed rating window wins over a missing target; both the
  error code and message are compared.

IDs are identical on both sides and the clock is fixed. Timestamps are therefore directly
comparable where they appear. No error code or list ordering is normalized.

## Historical mutation replay

Each known-bad state was applied alone to the mock and the named case went red:

| Divergence | Replayed mutation | Observed mismatch |
| --- | --- | --- |
| CV-143 | Keep the fixture's seeded `hasRatedTeammates` after a successful rating | `false` vs `true` |
| CV-147 | Remove the display-name branch from squad search | no result vs the Riverside FC result |
| CV-154 | Treat `status === "settled"` as the reveal fact | `pending` vs `revealed` |
| CV-155 | Return `crest: null` from the mock squad projection | null squad crest vs the selected crest |
| CV-156 | Filter the viewer's own blocked target from the mock squad player list | 13 vs 14 players; target absent vs present |
| CV-166 | Return the block-time display-name snapshot | `Danny Okafor` vs `Renamed Player` |
| CV-189 | Look up the target before checking the rating window | `not_found` vs `rsvp_closed` |

After restoring all mutations, the focused file passes 7/7 and collection parity is exact at 210
files. The scoped web typecheck passes after regenerating stale local Next route metadata.

## What this first slice cannot see

This is not whole-surface equivalence. It does not cover HTTP route parsing, authentication or
serialization; unrelated fields on the compared responses; the other `MatchApi` operations;
reverse-direction block privacy; unscoped player search; squad-member role projections;
notifications; transaction isolation, deadlock retries, or concurrent writes. CV-189 coverage here
is specifically error precedence, not the full block-versus-rating implementation currently held
for CV-190. Expanding any of those areas should be a separately reviewed slice rather than an
implied claim attached to these seven cases.

## Handoff

**Next owner:** Codex Third or Codex New, whichever seat is free and has not authored this branch.

**Required reasoning:** High.

**Immediate action:** Independently review `origin/codex-og/cv-192-parity-probe` at `34c911d`, replay
representative mutations from all seven rows, run the focused database file and scoped web
typecheck, and accept or return one consolidated correction set.

**Following-stage blocker:** CV-192 must not integrate until that independent review accepts both
the comparisons and the stated uncovered surface; the designated merger, not the author, owns any
broader gate required by the live board.
