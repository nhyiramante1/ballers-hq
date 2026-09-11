import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { resolve } from "node:path";
import { createVitest } from "vitest/node";
import {
  argument,
  assertClean,
  assertEvidenceOutputOutsideWorktree,
  benchmarkConfigurationProblems,
  errorDetail,
  executionProblems,
  metadata,
  positiveInteger,
  sourceState,
} from "./database-benchmark-support.mts";

const workers = positiveInteger("workers");
const output = resolve(argument("output"));
assertEvidenceOutputOutsideWorktree(output);
if (existsSync(output)) throw new Error(`refusing to overwrite prior evidence: ${output}`);
const source = sourceState();
assertClean(source);
const report: Record<string, unknown> = {
  ...metadata(), source, requestedWorkers: workers, success: false,
  toolRelativePath: "scripts/test-database-worker-benchmark.mts",
  configRelativePath: "vitest.database-benchmark.config.ts",
};
let vitest: Awaited<ReturnType<typeof createVitest>> | undefined;
const started = performance.now();
try {
  const inventory = JSON.parse(execFileSync(process.execPath, ["scripts/test-inventory.mjs", "--json", "--check"], { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 })) as { files: { lane: string; path: string }[] };
  const expectedFiles = inventory.files.filter((file) => file.lane === "database").map((file) => file.path).sort();
  report.expectedFiles = expectedFiles;
  process.env.DATABASE_BENCHMARK_WORKERS = String(workers);
  vitest = await createVitest("test", {
    config: "vitest.database-benchmark.config.ts", root: process.cwd(), run: true, watch: false, allowOnly: false,
  });
  const resolvedProjects = vitest.projects.map((project) => ({
    name: project.name, maxWorkers: project.config.maxWorkers, pool: project.config.pool, isolate: project.config.isolate,
  }));
  report.resolvedProjects = resolvedProjects;
  const configurationProblems = benchmarkConfigurationProblems(resolvedProjects, workers);
  if (configurationProblems.length) throw new Error(configurationProblems.join("\n"));
  // Globbing does not import tests or warm their modules before the measured run.
  const specifications = await vitest.globTestSpecifications();
  const collectionProblems = executionProblems(expectedFiles, specifications.map((spec) => ({ path: spec.moduleId, passed: true, tests: [{ name: "path-only check", state: "passed" }] })), 0);
  if (collectionProblems.length) throw new Error(collectionProblems.join("\n"));

  const runStarted = performance.now();
  const result = await vitest.start();
  report.runWallMs = performance.now() - runStarted;
  const modules = result.testModules.map((module) => ({
    path: module.relativeModuleId, passed: module.ok(), diagnostic: module.diagnostic(),
    errors: module.errors().map((error) => ({ name: error.name, message: error.message, stack: error.stack })),
    tests: [...module.children.allTests()].map((test) => ({ name: test.fullName, ...test.result(), diagnostic: test.diagnostic() })),
  }));
  report.modules = modules;
  report.unhandledErrors = result.unhandledErrors.map(errorDetail);
  const problems = executionProblems(expectedFiles, modules, result.unhandledErrors.length);
  const after = sourceState();
  report.sourceAfter = after;
  if (after.commit !== source.commit || after.dirty) problems.push("source changed during measurement");
  if (process.exitCode) problems.push(`runner set exit code ${process.exitCode}`);
  report.problems = problems;
  report.success = problems.length === 0;
} catch (error) {
  report.fatalError = errorDetail(error);
} finally {
  try { await vitest?.close(); } catch (error) { report.cleanupError = errorDetail(error); report.success = false; }
  report.totalWallMs = performance.now() - started;
  await writeFile(output, `${JSON.stringify(report, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
  if (!report.success) process.exitCode = 1;
  console.log(`benchmark ${report.success ? "valid" : "FAILED"}: ${output}`);
}
