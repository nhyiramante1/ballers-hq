# Batch 1 lane validation — 2026-08-26

Author: Codex OG, Sol Medium  
Validated commit: `5109f6a837e3648c37f7d9bb3a40b996cd12dd69`  
Source state: clean, detached validation worktree  
Node: `v24.16.0`  
Vitest: `4.1.10`

Validation used a dedicated worktree and one owner-authorized
`pnpm install --offline --frozen-lockfile`. The install linked 972 packages from the local store
and downloaded none. It did not alter the lockfile, dependencies, another worktree, or remote state.

An earlier fast-lane attempt from the implementation worktree is excluded from evidence because
that worktree's `node_modules` resolved into the product `main` worktree. It loaded branch-mismatched
workspace exports and dependencies, and pnpm correctly refused to mutate the shared target. No code
was changed in response to those invalid failures.

## Static and focused checks

| Check | Result |
| --- | --- |
| `node --check` for both changed scripts | passed |
| Shared-package TypeScript check via the installed `tsc` entry point | passed |
| Parity helper focused test | 1 file, 5 tests passed |
| Static classification check | zero drift |
| `test:affected` in a clean worktree | exited 0 with no selected tests |

## Collection partition

Actual `vitest list --filesOnly` output and the static inventory agree at 182 files. This is the
complete 181-file Batch 0 collection plus the new packages-fast parity-helper test.

| Project | Files |
| --- | ---: |
| `packages-fast` | 32 |
| `mobile-fast` | 47 |
| `web-fast` | 78 |
| `database` | 25 |
| Total | 182 |

No file appears in more than one project and the symmetric difference is empty.

## Fast lane

Command equivalent to `test:fast`:

```powershell
node node_modules/vitest/vitest.mjs run `
  --project=packages-fast --project=mobile-fast --project=web-fast
```

Result: **157 files passed, 1,657 tests passed**, Vitest duration 27.62s. No database member was
collected.

## Database lane

Each sample used a fresh Vitest process and the database project's configured `maxWorkers: 1`.

| Sample | Files | Tests | Vitest duration | Measured wall time | Result |
| --- | ---: | ---: | ---: | ---: | --- |
| 1 | 25 | 264 | 114.89s | 116,319 ms | passed |
| 2 | 25 | 264 | 98.87s | 100,476 ms | passed |
| 3 | 25 | 264 | 95.79s | 96,477 ms | passed |

Median wall time was 100,476 ms; the range was 19,842 ms. None of the three samples reproduced the
Batch 0 10-second database hook-timeout signature.

`push/notify.database.test.ts` deliberately emitted its mocked APNs 503 diagnostic once per sample
while verifying that transient failure retains a token. The tests passed and the message is not a
flake or external network call.

## Review boundary

The author did not run `test:release` or another full suite. The completed implementation branch now
receives one High cross-review under the risk-boundary cadence. That reviewer owns the single
integrated release gate and must preserve a failure as evidence rather than rerun until green.
