import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isAbsolute, relative, sep } from "node:path";
import { laneFor } from "./test-classification.mjs";

function argument(name, { required = false } = {}) {
  const prefix = `--${name}=`;
  const match = process.argv.find((value) => value.startsWith(prefix));
  const value = match?.slice(prefix.length);
  if (required && !value) throw new Error(`Missing required ${prefix}<value>`);
  return value;
}

function finiteNumber(name, { required = false } = {}) {
  const value = argument(name, { required });
  if (value === undefined) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`--${name} must be a non-negative number`);
  }
  return parsed;
}

function positiveInteger(name) {
  const parsed = finiteNumber(name, { required: true });
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`--${name} must be a positive integer`);
  }
  return parsed;
}

function repositoryPath(path, root) {
  const normalized = isAbsolute(path) ? relative(root, path) : path;
  return normalized.split(sep).join("/");
}

function assertionCounts(assertions) {
  const counts = { passed: 0, failed: 0, skipped: 0, pending: 0, todo: 0, disabled: 0 };
  for (const assertion of assertions) {
    if (assertion.status in counts) counts[assertion.status] += 1;
  }
  return counts;
}

export function normalizeVitestReport(report, metadata) {
  if (!Array.isArray(report?.testResults)) {
    throw new Error("Input is not a Vitest JSON report: testResults must be an array");
  }

  const files = report.testResults
    .map((result) => {
      if (typeof result.name !== "string") throw new Error("A test result is missing its name");
      const startTime = Number(result.startTime);
      const endTime = Number(result.endTime);
      if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime < startTime) {
        throw new Error(`${result.name} has invalid startTime/endTime`);
      }
      const path = repositoryPath(result.name, metadata.root);
      const assertions = Array.isArray(result.assertionResults) ? result.assertionResults : [];
      return {
        path,
        lane: laneFor(path),
        status: result.status,
        fileTestSpanMs: endTime - startTime,
        assertions: assertionCounts(assertions),
      };
    })
    .sort((left, right) => right.fileTestSpanMs - left.fileTestSpanMs || left.path.localeCompare(right.path));

  const laneNames = [...new Set(files.map((file) => file.lane))].sort();
  const lanes = Object.fromEntries(
    laneNames.map((lane) => {
      const members = files.filter((file) => file.lane === lane);
      return [
        lane,
        {
          files: members.length,
          failedFiles: members.filter((file) => file.status === "failed").length,
          assertions: members.reduce(
            (sum, file) => sum + Object.values(file.assertions).reduce((left, right) => left + right, 0),
            0,
          ),
          fileTestSpanMs: members.reduce((sum, file) => sum + file.fileTestSpanMs, 0),
        },
      ];
    }),
  );

  return {
    metadata: {
      commit: metadata.commit,
      command: metadata.command,
      sample: metadata.sample,
      workers: metadata.workers,
      wallMs: metadata.wallMs,
      machineLoad: metadata.machineLoad,
      nodeVersion: process.version,
      stages: metadata.stages,
    },
    result: {
      success: report.success,
      totalSuites: report.numTotalTestSuites,
      totalTests: report.numTotalTests,
      failedSuites: report.numFailedTestSuites,
      failedTests: report.numFailedTests,
    },
    lanes,
    slowestFiles: files.slice(0, 20),
    files,
    notes: [
      "fileTestSpanMs is endTime - startTime from Vitest's JSON reporter.",
      "File spans can overlap across workers and exclude collection/setup, so their sum is not wall time.",
      "Stage durations are operator-supplied from the default reporter when available.",
    ],
  };
}

function selfTest() {
  const normalized = normalizeVitestReport(
    {
      success: true,
      numTotalTestSuites: 2,
      numTotalTests: 3,
      numFailedTestSuites: 0,
      numFailedTests: 0,
      testResults: [
        {
          name: "apps/web/src/server/match/rsvp.database.test.ts",
          status: "passed",
          startTime: 100,
          endTime: 350,
          assertionResults: [{ status: "passed" }, { status: "passed" }],
        },
        {
          name: "packages/shared/src/time/index.test.ts",
          status: "passed",
          startTime: 200,
          endTime: 220,
          assertionResults: [{ status: "passed" }],
        },
      ],
    },
    {
      root: process.cwd(),
      commit: "fixture",
      command: "fixture",
      sample: "cold",
      workers: 2,
      wallMs: 300,
      machineLoad: "idle",
      stages: {},
    },
  );
  assert.equal(normalized.lanes.database.files, 1);
  assert.equal(normalized.lanes["packages-fast"].files, 1);
  assert.equal(normalized.slowestFiles[0].fileTestSpanMs, 250);
  assert.equal(normalized.result.totalTests, 3);
  console.log("timing report self-test passed");
}

if (process.argv.includes("--self-test")) {
  selfTest();
} else {
  const input = process.argv[2];
  if (!input || input.startsWith("--")) {
    throw new Error("Usage: node scripts/test-timing-report.mjs <vitest-json> --commit=<sha> --command=<text> --sample=<cold|warm> --workers=<n> --wall-ms=<n> --machine-load=<text>");
  }
  const sample = argument("sample", { required: true });
  if (sample !== "cold" && sample !== "warm") {
    throw new Error("--sample must be cold or warm");
  }
  const normalized = normalizeVitestReport(JSON.parse(readFileSync(input, "utf8")), {
    root: process.cwd(),
    commit: argument("commit", { required: true }),
    command: argument("command", { required: true }),
    sample,
    workers: positiveInteger("workers"),
    wallMs: finiteNumber("wall-ms", { required: true }),
    machineLoad: argument("machine-load", { required: true }),
    stages: {
      transformMs: finiteNumber("transform-ms"),
      collectMs: finiteNumber("collect-ms"),
      setupMs: finiteNumber("setup-ms"),
      testsMs: finiteNumber("tests-ms"),
      environmentMs: finiteNumber("environment-ms"),
      prepareMs: finiteNumber("prepare-ms"),
    },
  });
  process.stdout.write(`${JSON.stringify(normalized, null, 2)}\n`);
}
