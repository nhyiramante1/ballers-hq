import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { availableParallelism, cpus, freemem, totalmem } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

export function git(...args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}
export function sourceState() {
  return { commit: git("rev-parse", "HEAD"), dirty: git("status", "--porcelain=v1", "--untracked-files=normal") };
}
export function assertClean(state: ReturnType<typeof sourceState>) {
  if (state.dirty) throw new Error(`benchmark worktree must be clean: ${state.dirty}`);
}
export function assertEvidenceOutputOutsideWorktree(output: string) {
  const root = realpathSync(git("rev-parse", "--show-toplevel"));
  const candidate = join(realpathSync(dirname(output)), basename(output));
  const relation = relative(root, candidate);
  const inside =
    relation === "" ||
    (relation !== ".." && !relation.startsWith(`..${sep}`) && !isAbsolute(relation));
  if (inside) throw new Error(`benchmark evidence output must be outside the worktree: ${output}`);
}
export function metadata() {
  const require = createRequire(import.meta.url);
  // Some packages intentionally do not export package.json. Locate the actual resolved
  // package rather than assuming all consumers can import its metadata subpath.
  const version = (name: string): string => {
    let directory = dirname(require.resolve(name));
    while (true) {
      const file = join(directory, "package.json");
      if (existsSync(file)) {
        const manifest = JSON.parse(readFileSync(file, "utf8"));
        if (manifest.name === name && typeof manifest.version === "string") return manifest.version;
      }
      const parent = dirname(directory);
      if (parent === directory) throw new Error(`cannot find installed version for ${name}`);
      directory = parent;
    }
  };
  return {
    timestampUtc: new Date().toISOString(), command: [process.execPath, ...process.argv.slice(1)],
    worktree: process.cwd(), node: process.version, vitest: version("vitest"), pglite: version("@electric-sql/pglite"),
    platform: process.platform, arch: process.arch, cpu: cpus()[0]?.model,
    availableParallelism: availableParallelism(), totalMemoryBytes: totalmem(), freeMemoryBytes: freemem(),
    processState: "fresh process; OS/dependency caches uncontrolled",
    machineConditions: argument("conditions"),
  };
}
export function argument(name: string, fallback?: string): string {
  const prefix = `--${name}=`;
  const value = process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length) ?? fallback;
  if (!value) throw new Error(`missing --${name}=<value>`);
  return value;
}
export function positiveInteger(name: string, fallback?: number): number {
  const value = Number(argument(name, fallback?.toString()));
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`${name} must be a positive integer`);
  return value;
}
export function summary(values: number[]) {
  if (!values.length || values.some((v) => !Number.isFinite(v) || v < 0)) throw new Error("invalid timing samples");
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return {
    samples: sorted.length, minimumMs: sorted[0]!,
    medianMs: sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2,
    maximumMs: sorted.at(-1)!, rangeMs: sorted.at(-1)! - sorted[0]!,
  };
}
export function errorDetail(error: unknown): { name: string; message: string; stack?: string } {
  if (typeof error === "object" && error !== null && "message" in error) {
    return {
      name: "name" in error ? String(error.name) : "Error", message: String(error.message),
      stack: "stack" in error ? String(error.stack) : undefined,
    };
  }
  return error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : { name: "Error", message: String(error) };
}
export type ModuleResult = { path: string; passed: boolean; tests: { name: string; state: string }[] };
export type BenchmarkProject = {
  name: unknown;
  maxWorkers: unknown;
  pool: unknown;
  isolate: unknown;
};
const pathKey = (path: string) => resolve(path).replaceAll("\\", "/");

/** Reject benchmark runs whose isolation semantics differ from the measured contract. */
export function benchmarkConfigurationProblems(
  projects: BenchmarkProject[],
  requestedWorkers: number,
): string[] {
  if (projects.length !== 1) return [`expected one benchmark project; found ${projects.length}`];
  const project = projects[0]!;
  const expected: BenchmarkProject = {
    name: "database-benchmark",
    maxWorkers: requestedWorkers,
    pool: "forks",
    isolate: true,
  };
  return (Object.keys(expected) as (keyof BenchmarkProject)[])
    .filter((key) => project[key] !== expected[key])
    .map((key) => `unexpected ${key}: ${String(project[key])}; expected ${String(expected[key])}`);
}

/** Exact path membership and complete execution, independent of the runner's green summary. */
export function executionProblems(expected: string[], actual: ModuleResult[], unhandledErrors: number): string[] {
  const problems: string[] = [];
  const wanted = expected.map(pathKey);
  const found = actual.map((file) => pathKey(file.path));
  if (!wanted.length) problems.push("empty expected collection");
  if (new Set(wanted).size !== wanted.length) problems.push("duplicate expected path");
  if (new Set(found).size !== found.length) problems.push("duplicate executed path");
  for (const path of wanted) if (!found.includes(path)) problems.push(`missing executed file: ${path}`);
  for (const path of found) if (!wanted.includes(path)) problems.push(`unexpected executed file: ${path}`);
  for (const file of actual) {
    if (!file.passed) problems.push(`failed module: ${file.path}`);
    if (!file.tests.length) problems.push(`empty module: ${file.path}`);
    for (const test of file.tests) if (test.state !== "passed") problems.push(`${file.path}: ${test.name}: ${test.state}`);
  }
  if (unhandledErrors) problems.push(`${unhandledErrors} unhandled error(s)`);
  return problems;
}
