# Batch 0 tooling guide

These commands collect metadata or normalize a run that was already required. They do not install
packages, start Vitest, access production, or change runner behavior.

## Static inventory and lane guard

```powershell
$testEfficiencyCommit = git rev-parse HEAD
node scripts/test-inventory.mjs --check "--commit=$testEfficiencyCommit"
node scripts/test-inventory.mjs --json "--commit=$testEfficiencyCommit"
```

`--check` exits nonzero when:

- a file calls `createTestDatabase()` outside the proposed database lane;
- an explicit database member disappears without updating the classification;
- a test source appears outside configured projects and the explicit live-script lane.

The classification is a Batch 0 proposal until cross-review. It does not modify
`vitest.config.ts`.

## Audit worksheet generation

```powershell
$testEfficiencyCommit = git rev-parse HEAD
node scripts/test-inventory.mjs "--audit=database" "--commit=$testEfficiencyCommit"
node scripts/test-inventory.mjs "--audit=non-database" "--commit=$testEfficiencyCommit"
```

The generated worksheets are starting surfaces, not conclusions. Static
`harness.reset()` call-site counts do not state how many resets execute or how long they take.
Codex New owns the database worksheet; Codex OG owns the non-database worksheet. Fill candidates
using the evidence record in `BATCH_0_CLASSIFICATION.md` and commit only reviewed findings, not
empty generated pages.

## Normalizing the merger's release run

Only the merger/reviewer runs the full release suite. On its already-required run, it can add the
official Vitest JSON reporter and an explicit temporary output file:

```powershell
$testEfficiencyReport = Join-Path $env:TEMP "campus-ball-vitest-release.json"
node node_modules/vitest/vitest.mjs run `
  --reporter=default `
  --reporter=json `
  "--outputFile.json=$testEfficiencyReport"
```

Vitest documents the JSON reporter and `outputFile` in its official
[reporter guide](https://v4.vitest.dev/guide/reporters) and
[configuration reference](https://v4.vitest.dev/config/outputfile). The JSON contains per-file
`startTime` and `endTime`; it does not expose every default-reporter stage as structured fields.

After recording wall time, worker count, machine load, and the default reporter's stage summary,
normalize without rerunning tests:

```powershell
node scripts/test-timing-report.mjs $testEfficiencyReport `
  "--commit=<exact-sha>" `
  "--source-state=<clean-or-dirty>" `
  "--command=node node_modules/vitest/vitest.mjs run" `
  "--sample=cold" `
  "--workers=<worker-count>" `
  "--wall-ms=<measured-wall-time>" `
  "--machine-load=<idle-or-shared-notes>" `
  "--vitest-version=<exact-version>" `
  "--notes=<timeouts-retries-or-other-context>" `
  "--transform-ms=<default-reporter-value>" `
  "--collect-ms=<default-reporter-value>" `
  "--setup-ms=<default-reporter-value>" `
  "--tests-ms=<default-reporter-value>" `
  "--environment-ms=<default-reporter-value>" `
  "--prepare-ms=<default-reporter-value>"
```

Stage and notes flags are optional because Vitest may omit a stage and a clean run may have no
extra context. Commit, source state, command, sample, worker count, wall time, machine load, and
Vitest version are required. The output is normalized JSON with the report start timestamp, lane
totals, the 20 slowest files, every file's assertion/status data, and failed assertion messages.

`fileTestSpanMs` means Vitest JSON's `endTime - startTime`. Files overlap across workers and setup
or collection can fall outside that span, so summing it is not wall time. The report states this
directly to prevent a convenient but false speedup claim.

## Tool self-checks

```powershell
node scripts/test-inventory.mjs --check
node scripts/test-timing-report.mjs --self-test
```

These checks use only Node and repository files. They are the targeted verification for Batch 0
tooling; they are not substitutes for collection parity or the merger's release run.
