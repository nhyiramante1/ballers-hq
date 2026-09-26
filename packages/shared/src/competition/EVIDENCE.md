Status: submitted

# C1 competitions core evidence

## Boundary implemented

- Shared Zod contract for league and knockout competitions, entries, fixtures, tables, brackets, detail responses, inputs, and C2 route names.
- Pure league scoring, competition ranking, deterministic balanced round-robin scheduling, and seeded knockout progression.
- The confirmed-result boundary is extracted as `isCountedSquadResult`; competition projections consume the server-stated `counted` fact rather than independently guessing whether a match is settled.
- Review mock exposes C2-shaped methods and makes a six-squad league and eight-squad knockout reachable from `createReviewFixtureState`.
- No database, runner, app, migration, or production behavior changed.

## P1 correction — stable knockout tie identity

- Accepted entrants are sorted by their original seed and then compacted to contiguous bracket seeds, so declines cannot make accepted squads disappear.
- Every later-round slot carries the two child slots' participant lineage. A fixture attaches only when its two participants belong to opposite child lineages; fixture array position is never used as tie identity.
- Empty first-round slots remain actual byes, while a server-scheduled later-round fixture is still displayed when an earlier result in its lineage has not settled locally.
- `CompetitionDetail`, `KnockoutRound`, `LeagueTableRow`, and every other shared contract shape are unchanged, so Claude OG's screen branch does not need an adaptation.

## Representative review world

- League: two complete rounds, including one draw and one forfeit; every row has two played matches.
- Knockout: quarter-finals complete, one draw explicitly resolved by tiebreak, and both semi-finals scheduled.
- The mock create/respond/schedule path and explicit knockout-tiebreak path are covered independently.

## Mutation replay

Each material mutation failed its focused test before being restored:

1. Win points `3 → 2`: scoring assertion failed.
2. Ignored `fixture.counted`: pending evidence changed played/goals and failed.
3. Removed drawn-tie advancement: the expected tiebreak winner failed.
4. Disabled home/away balancing: both odd and even balance bounds failed.
5. Removed seeded semi-finals: mock reachability assertion failed.
6. Replaced compacted accepted seeds with their gapped invitation seeds: the declined-entry regression lost seeds 5, 7, and 8.
7. Restored positional fixture fallback: the six-squad regression consumed both seeded bye slots and duplicated/misplaced the played ties.

## Validation

- Shared typecheck: clean.
- Focused competition/contract/mock/shared-result tests: 4 files, 19 tests passed.
- Home and away are treated symmetrically by the table and bracket fixtures; round-robin balance is asserted for odd and even fields, and the knockout test advances winners from both home and away sides.
- Repository typecheck: all four package checks passed (shared, database, mobile, web; web route types generated first).
- Single full release gate: collection parity passed at 293 files; 293 files / 3,118 tests passed in 154.28s.
- P1 correction focused suite: 4 files / 21 tests passed; `competition/index.test.ts` contributes 9 tests, including both reviewer-retained regressions and the existing scheduled-later-round case.
- P1 correction shared typecheck: clean.
