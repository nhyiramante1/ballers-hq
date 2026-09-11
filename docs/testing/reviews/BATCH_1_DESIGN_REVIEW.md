# Batch 1 design review

Reviewer: Codex New, Sol High  
Reviewed branch: `origin/codex-og/test-efficiency-b1-design`  
Reviewed commit: `c9feb37315cd683baa076b441896d293b4e465d2`  
Verdict: **accepted for a dedicated Batch 1 implementation branch**

## What was verified

- The proposed projects are an exact partition of the current 181-file release collection:
  `packages-fast=31`, `web-fast=78`, `mobile-fast=47`, and `database=25`. The static inventory
  reports zero classification drift.
- The installed Vitest 4.1.10 scheduler executes `sequence.groupOrder` groups in order and waits
  for every task in one group to settle before advancing to the next. Group 0 therefore preserves
  fast-project concurrency while group 1 prevents database work from competing with it.
- Vitest resolves `maxWorkers` per project and rejects projects that share a group order but resolve
  different worker counts. Giving only the database project `maxWorkers: 1` and a distinct group
  order is the correct configuration shape.
- Repeated `--project` filters are supported, so `test:fast` can select the three fast projects
  without inventing a wrapper scheduler.
- Bare `--changed` asks Vitest's Git provider for staged files plus modified and untracked files.
  Supplying a comparison ref additionally includes committed changes since that ref, matching the
  local-versus-CI contract in the design.
- A read-only `vitest list --filesOnly` probe collected 181 lines and emitted the documented
  `[project] repository/path` shape. Stripping the prefix before duplicate and symmetric-difference
  checks is therefore necessary and sufficient for the proposed parity comparison.

## Review boundary

This acceptance authorizes the bounded configuration/helper implementation described in
`BATCH_1_DESIGN.md`. It does not authorize test deletion or movement, dependency or lockfile
changes, application changes, entry into `test-efficiency/program`, or a claim that the release
suite is green.

The implementation must still provide the design's targeted evidence. The independent merger,
not the author, owns the single full `test:release` run after implementation cross-review.

No test suite ran during this design review. The only Vitest invocation was the read-only
collection probe described above.
