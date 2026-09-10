# Batch 2 route-composition implementation

Classification commit: `7511dacb47af3ec35d35e3e9193fb05190ee7abd`

Implementation owner: Codex OG, Sol High

Status: accepted with consolidated High-review corrections

## Boundary

This batch resolves the four composition gaps classified as `ROUTE-04`, `ROUTE-05`, `ROUTE-06`,
and `ROUTE-15` in `BATCH_2_ROUTE_BOUNDARY_CLASSIFICATION.md`:

- check-in forwards the authenticated user, parsed match id, and parsed location to the mutation,
  then reads that user's stored detail;
- generated lineup mutation completes before the stored-detail read;
- manual lineup save completes before the stored-detail read; and
- lineup and public-match responses pass through their declared projection schemas rather than
  leaking undeclared service fields.

The batch strengthens four existing tests without adding or deleting a test case. Production
routes, shared fixtures, runner configuration, collection, dependencies, schemas, migrations, and
database tests are unchanged.

## Implementation choices

### Check-in composition

The existing suite returned fixed values from anonymous HTTP mocks, so it could observe only the
response's `checkInVerificationSkipped` field. The mocks are now named spies, return parser outputs
that deliberately differ from the raw request values, and pin both the `checkInInput` schema call
and the parsed values reaching the mutation. The test also reuses one local mock API instance when
loading the stored detail instead of constructing two independent fixture worlds.

The full schema-valid detail remains in place. A partial fixture would make the route schema stop
participating in the test and would turn simplification into a false green.

### Lineup mutation before read

Both lineup suites already claimed that the mutation completed before returning the stored detail,
but asserted only that both calls occurred. Each mutation mock now yields for one microtask and
records its settlement before the read mock records access. The test checks that async sequence,
the viewer-scoped read, and the serialized response. This distinguishes settlement-before-read
from starting a write, reading stale detail, and awaiting the write afterward.

Each file retains its own local fixture and mock boundary. No shared/global route mock was created.
The fixture is initialized once per file because neither suite mutates it; the service mock returns
a fresh shallow object for each test.

### Projection schemas remain observable

The lineup and public-match service mocks add an `internalOnly` sentinel. The expected JSON omits
it. This makes removal of `matchDetailSchema.parse` or `publicMatchSchema.parse` observable without
asserting Zod's implementation or duplicating the complete contract by hand.

## Targeted verification

Restored implementation:

```text
web-fast: 4 files passed, 5 tests passed
Vitest duration: 1.37s
Reported test time: 213ms
```

Scoped web type surface:

```powershell
..\..\node_modules\.bin\next.cmd typegen
..\..\node_modules\.bin\tsc.cmd --noEmit -p tsconfig.json
```

Both commands passed. The commands were invoked directly because pnpm correctly refused to manage
the worktree's node-modules link outside this worktree root; no install or dependency change was
performed.

## Mutation evidence

Four temporary production mutations were applied together, executed once, and immediately
restored:

| Mutation | Killing assertion |
| --- | --- |
| Substitute a wrong check-in `userId` after authentication | Exact `checkIn` composition failed |
| Read generated-lineup detail before calling `generateLineup` | Invocation-order assertion failed |
| Return manual-lineup service detail without `matchDetailSchema.parse` | `internalOnly` leaked into JSON |
| Return public-match service detail without `publicMatchSchema.parse` | `internalOnly` leaked into JSON |

The probe produced four intended failures across four files. The unrelated duplicate-lineup
rejection test remained green. After restoration, the same four files and five tests passed, and
`git diff` confirmed that no production route remained modified.

The consolidated reviewer found two additional false greens in that original evidence. Raw and
parsed check-in values were identical, so parser calls did not prove their returned values were
used. Vitest invocation order also proved only that a write started before a read, not that the
write promise settled first. The accepted review correction uses distinct parser outputs and async
settlement sequences; the bypass and stale-read mutations now fail.

## Review and merge boundary

Treat the four test changes as one High review unit. A reviewer should verify that:

1. the new assertions observe production composition rather than restating mock behavior;
2. the internal sentinel can reach the response only if the projection schema is bypassed;
3. module-local immutable fixture reuse does not introduce test-order coupling; and
4. no production, collection, shared-fixture, or runner change entered the branch.

The consolidated High review is accepted in
`reviews/BATCH_2_ROUTE_COMPOSITION_IMPLEMENTATION_REVIEW.md`. Shared-program integration remains a
separate merger action; no review branch updates the shared line directly.
