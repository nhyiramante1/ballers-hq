# Batch 0 classification and measurement contract

Decision status: accepted by Codex OG as a Batch 0 classification artifact. This acceptance does
not authorize runner changes; those require the separately reviewed Batch 1 implementation.

## What is being classified

There are two different universes and reports must not conflate them:

1. **Test source inventory** — every tracked-looking `*.test.ts` or `*.test.tsx` outside ignored
   build/dependency directories.
2. **Default Vitest collection** — files included by the three projects in `vitest.config.ts` and
   confirmed by `vitest list --filesOnly`.

Files outside the configured projects are not automatically defects. `apps/web/scripts/**` contains
explicit/live-operation tests that are intentionally excluded from the safe default suite. They
must remain visible in the inventory so "not collected" cannot be mistaken for "covered".

## Proposed verification lanes

This is the Batch 1 target, not a Batch 0 config change.

| Lane | Membership rule | Purpose |
| --- | --- | --- |
| `packages-fast` | Current packages project except declared database membership | Pure/shared/package feedback |
| `mobile-fast` | Current mobile project | Mobile decisions and headless component seams |
| `web-fast` | Current web project except declared database membership | HTTP, service seams, view-models, and components without PGlite |
| `database` | All `*.database.test.{ts,tsx}` plus `packages/db/src/testing.test.ts` | Migration, SQL, constraint, transaction, and persistence evidence |
| `release` | Union of the four lanes, with collection parity asserted | Merger/reviewer gate |
| `live-explicit` | Tests intentionally outside the default projects | Never run implicitly; separate owner authorization applies |

### Database membership decision

At branch point `9221a3e`, every one of the 24 files named `*.database.test.*` calls
`createTestDatabase()`. One additional consumer, `packages/db/src/testing.test.ts`, does not carry
the suffix because it tests the harness itself. Therefore suffix-only inclusion is incomplete.

The Batch 1 configuration must use both:

```text
**/*.database.test.{ts,tsx}
packages/db/src/testing.test.ts
```

Fast projects must exclude exactly the same membership. Add a collection guard that fails if a new
default-collected test calls `createTestDatabase()` without entering the database lane. Do not make
source scanning the runtime selector; use it as a guard against the explicit configuration drifting.

## Evidence taxonomy for the redundancy audit

Each candidate gets one primary evidence boundary and any relevant secondary boundaries:

| Boundary | What it proves | What cannot replace it |
| --- | --- | --- |
| Pure decision | Input partition, boundary arithmetic, state transition | A happy-path caller test |
| View-model | Product copy and display decision | A pure helper that is never composed |
| Render/component | Prop composition, conditional rendering, interaction wiring | A view-model test |
| HTTP/contract | Authentication, parsing, serialization, status/error mapping | Direct service calls |
| Service orchestration | Call order, failure handling, injected side effects | Independent helper tests |
| Database | SQL shape, constraints, persisted rows, transaction effects | A mock database |
| Migration | Production schema history can reach the expected state | Pushing current schema |
| Reachability/manual | A real route/control/path reaches the feature | Any isolated automated test |
| Concurrency | Behavior under an actual or deliberately injected interleaving | Sequential PGlite transactions |

Two tests with similar prose are not redundant when they prove different rows in this table.

## Candidate record

Codex OG's non-database audit and Codex New's database audit should use this exact record:

```text
candidate id:
functional slice:
files/tests:
current evidence boundary:
input partition or boundary instant:
mutation uniquely killed:
composition/auth/serialization/persistence/render/reachability value:
proposed survivor or consolidation:
diagnostic quality before/after:
measured runtime or maintenance benefit:
decision: keep | consolidate | move lane | delete | needs execution evidence
author profile:
reviewer profile:
```

No `delete` decision is valid without a named survivor, a mutation comparison, and Sol High
cross-review. "Same function" and "same expected value" are insufficient.

## Timing measurement contract

Every timing sample records:

- exact commit and clean/dirty state;
- exact command and selected project/lane;
- Node and Vitest versions;
- worker settings;
- cold or warm process/cache state;
- whether other agent builds/tests were running;
- file and test counts actually collected;
- transform, collection/import, setup/hook, test, environment/prepare, and wall time when exposed;
- slowest files;
- every timeout/retry/flaky signature.

The timing normalizer requires the identity fields and preserves failed assertion messages plus an
operator-notes field for timeout, retry, and simultaneous-agent context.

Use at least three comparable samples before choosing database worker count or claiming an
optimization. Report median and range; do not select only the fastest run. A rerun after a timeout
is a separate flaky sample, not a replacement for the failed one.

The merger's already-required full release run supplies the release baseline. Authors may run
targeted timing samples for their lane, but do not run a second full suite.

## Batch 0 exit criteria

- Static inventory and actual `vitest list --filesOnly` agree or every mismatch is explained.
- The merger supplies one release timing sample from a clean install.
- PGlite consumers have per-file duration evidence and reset/startup cost is not inferred.
- Codex OG completes the non-database candidate map without deleting tests.
- Codex New completes the database candidate map without changing the harness.
- Both owners cross-review this classification and agree on the Batch 1 lane membership.
