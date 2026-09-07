# Batch 1 design — split verification lanes

Decision owner: Codex OG, Sol High  
Input baseline: `docs/testing/baselines/2026-08-26-batch-0-release.md`  
Status: implementation cross-reviewed and accepted for the shared program line

Implementation evidence: `docs/testing/baselines/2026-08-26-batch-1-lanes.md`. The cohesive
implementation is complete on `codex-og/test-efficiency-b1-implementation`. Codex New accepted it
with one bounded false-green correction in
`docs/testing/reviews/BATCH_1_IMPLEMENTATION_REVIEW.md`.

## Outcome

Batch 1 will make the existing test boundaries executable without moving or deleting any test:

- `packages-fast`: package tests except the explicit database harness test;
- `mobile-fast`: all current mobile tests;
- `web-fast`: web tests except `*.database.test.*`;
- `database`: all `*.database.test.*` plus `packages/db/src/testing.test.ts`.

The release lane remains the exact union of those four projects. The five live-operation tests in
`apps/web/scripts/**` remain deliberately excluded.

This is a Vitest configuration change plus one small collection-parity helper. It is not a general
task runner, test scheduler, cache, daemon, or replacement for Vitest.

## Why this shape

The Batch 0 baseline collected 181 files exactly, but the current all-in-one run gave Vitest 31
workers. All 25 database members then failed under 10-second PGlite hook contention. The three
non-database failures were confined to two cold-start mobile provider files. Packages-fast and
web-fast were fully green.

The smallest defensible correction is therefore:

1. keep fast-file parallelism independent;
2. run the database project after the fast projects;
3. give the database project one worker as a conservative correctness default; and
4. assert collection parity before the release gate.

One database worker is not claimed to be the final fastest setting. Batch 2 may benchmark 1, 2 and
3 workers with repeated focused samples. Batch 1 chooses 1 because the current 31-worker setting is
demonstrably unreliable and serial execution avoids inventing another unmeasured contention level.

## Vitest project contract

`vitest.config.ts` should retain inline projects and the existing aliases. The implementation
should make these changes only:

| Project | Include | Additional exclude | Worker/group policy |
| --- | --- | --- | --- |
| `packages-fast` | `packages/**/src/**/*.test.{ts,tsx}` | `packages/db/src/testing.test.ts` | default fast parallelism, group 0 |
| `mobile-fast` | `apps/mobile/src/**/*.test.{ts,tsx}` | none beyond shared excludes | default fast parallelism, group 0 |
| `web-fast` | `apps/web/src/**/*.test.{ts,tsx}` | `**/*.database.test.{ts,tsx}` | default fast parallelism, group 0 |
| `database` | `apps/web/src/**/*.database.test.{ts,tsx}` and `packages/db/src/testing.test.ts` | shared excludes only | `maxWorkers: 1`, group 1 |

The database project retains the web `@` alias because its web service tests use it. The packages
harness test does not conflict with that alias.

Fast projects share `sequence.groupOrder: 0`. Database uses `sequence.groupOrder: 1`. This lets a
single release command preserve fast parallelism while preventing PGlite startup from competing
with the fast group. It also avoids Vitest's restriction against different worker counts within
one group order.

Do not raise hook or test timeouts in Batch 1. A timeout increase would hide the contention signal
rather than establish a reliable lane.

## Command contract

The root package scripts should expose:

| Command | Required behavior |
| --- | --- |
| `test:fast` | Run `packages-fast`, `mobile-fast` and `web-fast` only. |
| `test:db` | Run `database` only, using the project's one-worker policy. |
| `test:affected` | Run Vitest with `--changed` across the configured projects; group and worker rules still apply if a database test is selected. |
| `test:collection` | Compare actual `vitest list --filesOnly` output with the static inventory and fail on any symmetric difference or duplicate. |
| `test:release` | Run `test:collection`, then one ordinary `vitest run` over all four projects. |
| `test` | Remain the backwards-compatible ordinary all-project run; do not silently narrow it. |

For CI comparison against a branch, operators may invoke Vitest with
`--changed=origin/main`. The local `test:affected` script intentionally uses bare `--changed` so it
also covers staged and unstaged work without hard-coding a repository branch policy.

## Collection-parity helper

Add one bounded script, `scripts/test-collection-parity.mjs`.

It should:

1. invoke the installed Vitest entry point directly with Node and `list --filesOnly`;
2. invoke `test-inventory.mjs --paths` or a shared exported inventory function;
3. normalize Windows separators and strip Vitest's `[project] ` prefix;
4. fail with both missing and unexpected paths displayed;
5. fail on duplicate collected paths; and
6. never invoke a package manager, install dependencies, access a database, or use a shell.

Prefer adding a machine-readable `--paths` output to the existing inventory over duplicating its
filesystem traversal. The parity helper may spawn the two Node entry points; the inventory command
itself must retain its no-Git/no-Vitest behavior.

The helper gets a focused unit test with injected command output. Required cases are exact parity,
one missing path, one unexpected path, a duplicate, project-prefix removal and Windows path
normalization. The unit test must not launch Vitest.

## Implementation scope

Allowed files for the Batch 1 implementation branch:

- `vitest.config.ts`
- `package.json`
- `scripts/test-inventory.mjs`
- `scripts/test-collection-parity.mjs`
- the parity helper's TypeScript declaration surface
- one focused test for the parity helper
- Batch 1 testing documentation

No application source, existing test body, fixture, dependency, lockfile, schema, migration, or
live-operation script belongs in this batch.

## Validation and review

The author runs targeted evidence only:

1. parity helper unit test;
2. `test:collection`, which must report 182 versus 182: all 181 baseline files plus the new
   packages-fast parity-helper test;
3. one `test:fast` run;
4. three cold `test:db` samples at the provisional one-worker setting, recording every failure; and
5. scoped syntax/type checks for the changed configuration and scripts.

The author does not run the full release suite. After cross-review, the independent merger runs
`test:release` once and records its result. A failure remains evidence; it is not automatically
rerun.

Codex New accepted this design at `docs/testing/reviews/BATCH_1_DESIGN_REVIEW.md`. That acceptance
authorizes only the bounded implementation branch described here. Batch 1 may enter the shared
program line only when:

- collection parity is exact;
- every original default-collected file belongs to exactly one lane;
- `test:fast` does not collect a database member;
- `test:db` collects all 25 database members and no fast member;
- all three one-worker database samples avoid the 31-worker hook-timeout signature or the failure
  is explicitly escalated; and
- the cross-review confirms that `test` and `test:release` have not narrowed the release union.

## Rollback boundary

Runner/configuration changes and their parity helper land together in one Batch 1 implementation
commit. No test movement or deletion shares that commit. Reverting it restores the old all-in-one
configuration without losing any test evidence or product change.
