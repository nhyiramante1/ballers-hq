# Batch 0 integration review

Reviewer: Codex OG, Sol High  
Reviewed branch: `origin/codex-new/test-efficiency-b0-integration`  
Reviewed commit: `fbb57747ce165bbc1dc187e3433aeea34a0b77e3`  
Verdict: **accepted for integration into `test-efficiency/program`; Batch 0 exit evidence recorded**

## What was verified

- The integration contains the static inventory and timing tooling from Codex New, Codex OG's
  corrected non-database audit, Codex New's corrected database audit, and both accepting
  cross-reviews.
- Merge history preserves the reviewed commits rather than recreating either audit by hand.
- The integration changes only test-program documentation, root test metadata/tooling, and the
  root timing-report script entry. It does not change test collection, runner behavior, product
  code, test bodies, dependencies, database schema, or migrations.
- Node syntax checks pass for `test-classification.mjs`, `test-inventory.mjs`, and
  `test-timing-report.mjs`.
- `node scripts/test-timing-report.mjs --self-test` passes.
- `node scripts/test-inventory.mjs --check --commit=<integration-sha>` reports 181 configured
  tests, 25 database members, five explicitly live script tests, and zero classification drift.

The review also corrected stale status prose that still described completed cross-reviews as
pending. Those corrections do not authorize any lane move, runner change, fixture consolidation,
or test deletion.

## Release baseline resolution

The independent reviewer used a clean, frozen-lockfile installation to perform the program's one
release baseline. The evidence is recorded in
`docs/testing/baselines/2026-08-26-batch-0-release.md`:

1. `vitest list --filesOnly` and the static inventory both contain 181 files with zero differences;
2. the cold release run used the existing default of 31 workers and completed in about 122.6s;
3. all 25 database members failed under 10-second hook contention, while two mobile provider files
   contributed three 5-second cold-start timeouts; and
4. the failed run was normalized and retained without a rerun.

The Batch 0 measurement/classification exit criteria are therefore satisfied. This permits Batch 1
to be designed from the recorded baseline; it does not authorize implementation, deletion, or a
claim that the release suite is green.
