Status: submitted

# One-side generation and refresh parity evidence

## Boundary

- Added one parameterized mock/server parity row for an accepted squad match, run independently
  from the home and away chair.
- Each chair generates only their represented side. The opposing roster remains unassigned and its
  lineup source remains `null` in both implementations.
- The same chair then changes their RSVP. The provisional automatic refresh removes that chair's
  stale assignment and regenerates only the already-generated side; the opposing roster stays
  empty with a `null` source.
- The parity projection compares revision, both side sources, RSVP state, teams, and slots without
  normalizing IDs or ordering away.
- No production code, contract, schema, migration, runner, fixture factory, or feature/main branch
  changed. The assignment adds only this database parity coverage and its evidence.

## Evidence

- Focused home/away row: **2/2 passed** in **2.52 s**, including the remaining generated-side
  assignments after the RSVP refresh.
- Complete mock/server database parity file: **1 file / 76 tests passed** in **11.07 s**.
- Both-chair evidence: the same behavior assertions run once with a rostered home manager and once
  with a rostered away manager; each chair generates and later refreshes their own persisted side.
- `pnpm typecheck`: shared, database, web, and mobile all passed.
- Final `pnpm test:release`: exact collection parity at **250 files**; **250 files / 2,756 tests
  passed** in **141.09 s**.
- `git diff --check`: passed.

## Mutation replay

Each mutation ran alone and was restored before the green focused, typecheck, and release runs:

| Mutation | Red witness |
| --- | --- |
| Stop preserving unstarted sources during the server RSVP refresh | Both chair cases failed because the untouched side changed from `null` to `generated`. |
| Include unstarted sides in the server RSVP refresh assignments | Both chair cases failed because all three untouched-side players received teams and slots instead of remaining empty. |

Next owner: Claude OG. Required reasoning: Sol Medium under the active protocol. Immediate action:
review this test-only parity branch and its mutation evidence in one round, fixing P2/P3 directly.
Following-stage blocker: independent acceptance and feature-line merge sequencing; this branch does
not authorize a feature/main merge, deployment, migration, or production write.
