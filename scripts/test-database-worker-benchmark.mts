import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { resolve } from "node:path";

import { createVitest } from "vitest/node";

function requiredArgument(name: string): string {
  const prefix = `--${name}=`;
  const value = process.argv.find((argument) => argument.startsWith(prefix))?.slice(prefix.length);
  if (!value) throw new Error(`missing --${name}=<value>`);
  return value;
}

function positiveInteger(name: string): number {
  const raw = requiredArgument(name);
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer`);
  }
  return value;
}

function git(...arguments_: string[]): string {
  return execFileSync("git", arguments_, { encoding: "utf8" }).trim();
}

const workers = positiveInteger("workers");
const output = resolve(requiredArgument("output"));
const sourceCommit = git("rev-parse", "HEAD");
const dirtyPaths = git("status", "--porcelain=v1", "--untracked-files=normal")
  .split(/\r?\n/u)
  .filter(Boolean);

if (dirtyPaths.length > 0) {
  throw new Error(`benchmark worktree must be clean; found: ${dirtyPaths.join(", ")}`);
}

process.env.DATABASE_BENCHMARK_WORKERS = String(workers);
const vitest = await createVitest("test", {
  config: "vitest.database-benchmark.config.ts",
  root: process.cwd(),
  run: true,
  watch: false,
});

try {
  const resolvedProjects = vitest.projects.map((project) => ({
    name: project.name,
    projectMaxWorkers: project.config.maxWorkers,
    globalMaxWorkers: vitest.config.maxWorkers,
  }));
  if (
    resolvedProjects.length !== 1
    || resolvedProjects[0]?.name !== "database-benchmark"
    || resolvedProjects[0]?.projectMaxWorkers !== workers
  ) {
    throw new Error(`unexpected resolved configuration: ${JSON.stringify(resolvedProjects)}`);
  }

  const started = performance.now();
  const result = await vitest.start();
  const wallMs = Number((performance.now() - started).toFixed(3));
  const tests = result.testModules.flatMap((module) => [...module.children.allTests()]);
  const passedTests = tests.filter((test) => test.result().state === "passed").length;
  const failedTests = tests.filter((test) => test.result().state === "failed").length;
  const skippedTests = tests.length - passedTests - failedTests;
  const failedFiles = result.testModules.filter((module) => !module.ok()).length;

  const report = {
    toolSource: {
      commit: sourceCommit,
      relativePath: "scripts/test-database-worker-benchmark.mts",
    },
    measuredTestState: {
      commit: sourceCommit,
      worktree: process.cwd(),
      configRelativePath: "vitest.database-benchmark.config.ts",
      include: [
        "apps/web/src/**/*.database.test.{ts,tsx}",
        "packages/db/src/testing.test.ts",
      ],
    },
    requestedWorkers: workers,
    resolvedProjects,
    wallMs,
    files: {
      total: result.testModules.length,
      failed: failedFiles,
    },
    tests: {
      total: tests.length,
      passed: passedTests,
      failed: failedTests,
      skipped: skippedTests,
    },
    unhandledErrors: result.unhandledErrors.length,
  };
  await writeFile(output, `${JSON.stringify(report, null, 2)}\n`, "utf8");

  if (failedFiles > 0 || failedTests > 0 || result.unhandledErrors.length > 0) {
    process.exitCode = 1;
  }
} finally {
  await vitest.close();
}
