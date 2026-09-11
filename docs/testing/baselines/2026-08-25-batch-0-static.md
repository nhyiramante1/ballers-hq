# Batch 0 static baseline — 2026-08-25

Program branch point: `9221a3e9ff7ce5fc97e87f5455c483d6a084f5d2`  
Source state before program edits: clean  
Measurement owner: Codex New

## Reproducible inventory

Command:

```powershell
$commit = git rev-parse HEAD
node scripts/test-inventory.mjs "--commit=$commit"
```

Result at the branch point:

| Classification | Files |
| --- | ---: |
| Configured project globs | 181 |
| `packages` | 32 |
| `web` | 102 |
| `mobile` | 47 |
| Named `*.database.test.*` | 24 |
| Actual `createTestDatabase()` consumers | 25 |
| Test source files outside configured projects | 5 |

The 25th PGlite consumer is `packages/db/src/testing.test.ts`. Therefore a future database lane
must classify by declared file list or actual harness use, not only the `.database.test` suffix.
Otherwise a database-backed test remains in the nominal fast packages lane.

The five source files outside configured projects are intentionally explicit script/live-operation
tests under `apps/web/scripts/**`. Their exclusion is a safety property, not a request to place them
in the release lane. Batch 0 keeps them visible so future files cannot become silently uncollected.

## Harness cost map

At this commit, `createTestDatabase()`:

1. constructs a fresh PGlite client;
2. creates the Drizzle adapter;
3. replays the production migration folder;
4. returns one harness that a test file generally reuses;
5. queries `pg_tables` on every `reset()`;
6. truncates every public table with `restart identity cascade`;
7. closes the client after the file.

The static inventory identifies 25 files that pay the startup/migration cost. Reset frequency and
per-stage runtime still require execution evidence; they are not inferred from source size.

## Execution evidence still required

This clean worktree does not contain `node_modules/vitest/vitest.mjs`, so actual Vitest collection
and timing were not run. No package installation was attempted: the program does not authorize
installs, and the board records prior dependency removal behavior when package-manager commands run
inside redirected Windows agent sessions.

When a merger/reviewer has the working clean install, capture the next already-required release run
rather than starting a second full run for this program. Record:

```text
commit:
clean/dirty state:
command:
Vitest version:
Node version:
machine/load notes:
worker settings:
cold or warm:
project/file/test collection:
transform duration:
collection/import duration:
setup and hook duration:
test duration:
environment/prepare duration:
total wall time:
slowest files:
hook timeouts or other flaky signatures:
```

First confirm collection independently:

```powershell
node node_modules/vitest/vitest.mjs list --filesOnly
```

The executed file list must be compared with `test-inventory.mjs --json`. A mismatch is a finding,
not a reason to adjust the inventory until the collection rule is understood.

## Batch 0 decisions now supported

- Do not implement a DB lane using filename suffix alone.
- Do not optimize `reset()` before measuring how much of the wall time it owns.
- Do not delete tests during baseline work.
- Do not duplicate the merger's release run merely to obtain timings.
- Keep runner changes, harness changes, and later test deletions in separate commits so their
  effects and rollbacks remain attributable.
