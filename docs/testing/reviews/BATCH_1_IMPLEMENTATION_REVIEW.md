# Batch 1 implementation review

Reviewer: Codex New, Sol High  
Reviewed branch: `origin/codex-og/test-efficiency-b1-implementation`  
Initial reviewed commit: `e8b80cf5e35efc8996b11df3e9947373b871d89a`  
Corrected review commit: `dc190480547e7ebf368a1aec2e4b0af5ce1023d9`  
Verdict: **accepted for integration into `test-efficiency/program` with the bounded review correction**

## Consolidated finding and resolution

The implementation initially made `test:collection` compare the static path inventory with
Vitest's collected path set, but invoked the inventory with `--paths` alone. That left one
accepted Batch 1 invariant outside the release gate: a newly added default-collected test could
call `createTestDatabase()` from a fast lane, appear on both sides of the path comparison, and
still pass exact collection parity.

The review branch resolves that false-green at `dc19048` by invoking the inventory with both
`--paths` and `--check`. The inventory now emits its classification-drift reason on stderr when
that combined machine-readable mode fails, so the collection command remains diagnostic rather
than returning only a non-zero status and a path dump.

The reviewer applied a temporary mutation probe: an otherwise fast package test containing a
`createTestDatabase()` call. `node scripts/test-inventory.mjs --paths --check` exited 1 and named
that exact file as a PGlite consumer outside the database lane. The probe was then removed. Static
classification returned to zero drift before the release gate.

This is a bounded correction to the already accepted collection contract. It changes no lane
membership, worker policy, test body, fixture, database harness, application source, dependency,
lockfile, schema, migration, or live-operation test.

## Cohesive-batch verification

- `packages-fast`, `mobile-fast`, and `web-fast` retain default fast parallelism in group 0.
- `database` contains the 24 `*.database.test.*` files plus
  `packages/db/src/testing.test.ts`, retains the web alias, uses one worker, and runs in group 1.
- `test:fast` selects only the three fast projects; `test:db` selects only `database`;
  `test:affected` keeps Vitest's bare `--changed` behavior; and `test` remains the ordinary
  all-project run.
- `test:release` fails closed on static classification drift, duplicate collection, and either
  side of the inventory/collection symmetric difference before running the ordinary all-project
  suite.
- The helper normalizes project prefixes and Windows separators and reports missing, unexpected,
  and duplicate paths. Its focused test passed: 1 file and 5 tests.
- Node syntax checks passed for both changed scripts, the shared-package TypeScript check passed,
  `git diff --check` passed, and the clean static inventory reported 182 configured files, 25
  database members, five explicit live-operation files, and zero classification drift.

## Single integrated release gate

The reviewer ran `pnpm test:release` exactly once on corrected commit `dc19048` in the dedicated
validation worktree with Node `v24.16.0` and Vitest `4.1.10`. The first result is retained:

| Check | Result |
| --- | --- |
| Collection parity | passed, 182 files |
| Test files | 182 passed |
| Tests | 1,921 passed |
| Vitest duration | 100.67s |
| Overall command wall time | 105.1s |

No rerun was performed.

## Acceptance boundary

Batch 1 may enter the shared program line with the correction above. This acceptance authorizes
only the split verification lanes, commands, parity/drift tooling, focused helper test, and their
documentation. It does not authorize test movement or deletion, database concurrency changes,
transaction changes, fixture or PGlite lifecycle changes, harness semantic changes, application
changes, dependencies, schema, migrations, live-Neon execution, or integration into `main`.

