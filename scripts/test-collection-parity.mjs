import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

function normalizePath(path) {
  return path.trim().replaceAll("\\", "/").replace(/^\.\//, "");
}

function duplicatePaths(paths) {
  const seen = new Set();
  const duplicates = new Set();
  for (const path of paths) {
    if (seen.has(path)) duplicates.add(path);
    seen.add(path);
  }
  return [...duplicates].sort((left, right) => left.localeCompare(right));
}

export function parseInventoryPaths(output) {
  return output
    .split(/\r?\n/)
    .map(normalizePath)
    .filter(Boolean);
}

export function parseVitestPaths(output) {
  return output
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return null;
      const match = /^\[[^\]]+\]\s+(.+)$/.exec(trimmed);
      if (!match) throw new Error(`Unexpected Vitest list output: ${trimmed}`);
      return normalizePath(match[1]);
    })
    .filter((path) => path !== null);
}

export function collectionDifference(expectedPaths, actualPaths) {
  const expected = new Set(expectedPaths);
  const actual = new Set(actualPaths);
  return {
    duplicateExpected: duplicatePaths(expectedPaths),
    duplicateActual: duplicatePaths(actualPaths),
    missing: [...expected]
      .filter((path) => !actual.has(path))
      .sort((left, right) => left.localeCompare(right)),
    unexpected: [...actual]
      .filter((path) => !expected.has(path))
      .sort((left, right) => left.localeCompare(right)),
  };
}

export function assertCollectionParity(expectedPaths, actualPaths) {
  const difference = collectionDifference(expectedPaths, actualPaths);
  const sections = [
    ["duplicate inventory paths", difference.duplicateExpected],
    ["duplicate Vitest paths", difference.duplicateActual],
    ["missing from Vitest", difference.missing],
    ["unexpected in Vitest", difference.unexpected],
  ].filter(([, paths]) => paths.length > 0);

  if (sections.length > 0) {
    const detail = sections
      .map(([label, paths]) => `${label}:\n${paths.map((path) => `  - ${path}`).join("\n")}`)
      .join("\n");
    throw new Error(`Test collection parity failed\n${detail}`);
  }
}

function runNode(root, arguments_) {
  const result = spawnSync(process.execPath, arguments_, {
    cwd: root,
    encoding: "utf8",
    shell: false,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || `Node exited with status ${result.status}`);
  }
  return result.stdout;
}

function main() {
  const root = process.cwd();
  const inventoryOutput = runNode(root, [
    resolve(root, "scripts/test-inventory.mjs"),
    "--paths",
    "--check",
  ]);
  const vitestOutput = runNode(root, [
    resolve(root, "node_modules/vitest/vitest.mjs"),
    "list",
    "--filesOnly",
  ]);
  const expectedPaths = parseInventoryPaths(inventoryOutput);
  const actualPaths = parseVitestPaths(vitestOutput);
  assertCollectionParity(expectedPaths, actualPaths);
  console.log(`test collection parity passed: ${actualPaths.length} files`);
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : null;
if (invokedPath === import.meta.url) main();
