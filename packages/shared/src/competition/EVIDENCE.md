Status: submitted

# C1 competitions core evidence

## Boundary implemented

- Shared Zod contract for league and knockout competitions, entries, fixtures, tables, brackets, detail responses, inputs, and C2 route names.
- Pure league scoring, competition ranking, deterministic balanced round-robin scheduling, and seeded knockout progression.
- The confirmed-result boundary is extracted as `isCountedSquadResult`; competition projections consume the server-stated `counted` fact rather than independently guessing whether a match is settled.
- Review mock exposes C2-shaped methods and makes a six-squad league and eight-squad knockout reachable from `createReviewFixtureState`.
- No database, runner, app, migration, or production behavior changed.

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

## Validation

- Shared typecheck: clean.
- Focused competition/contract/mock/shared-result tests: 4 files, 19 tests passed.
- Home and away are treated symmetrically by the table and bracket fixtures; round-robin balance is asserted for odd and even fields, and the knockout test advances winners from both home and away sides.
- Repository typecheck: all four package checks passed (shared, database, mobile, web; web route types generated first).
- Single full release gate: collection parity passed at 293 files; 293 files / 3,118 tests passed in 154.28s.
