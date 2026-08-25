import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const TEST_FILE = /\.test\.(?:ts|tsx)$/;

function projectFor(path) {
  if (/^packages\/[^/]+\/src\//.test(path)) return "packages";
  if (path.startsWith("apps/web/src/")) return "web";
  if (path.startsWith("apps/mobile/src/")) return "mobile";
  return null;
}

const EXCLUDED_DIRECTORIES = new Set([
  ".expo",
  ".git",
  ".next",
  ".turbo",
  "build",
  "coverage",
  "dist",
  "node_modules",
  "out",
]);

function repositoryFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory() && EXCLUDED_DIRECTORIES.has(entry.name)) return [];

    const absolutePath = join(directory, entry.name);
    if (entry.isDirectory()) return repositoryFiles(absolutePath);
    if (!entry.isFile()) return [];
    return [relative(process.cwd(), absolutePath).split(sep).join("/")];
  });
}

const commitArgument = process.argv.find((argument) => argument.startsWith("--commit="));
const commit = commitArgument?.slice("--commit=".length) || null;

const allTestFiles = repositoryFiles(process.cwd()).filter((path) => TEST_FILE.test(path));
const unconfiguredTests = allTestFiles
  .filter((path) => projectFor(path) === null)
  .sort((left, right) => left.localeCompare(right));

const files = allTestFiles
  .filter((path) => TEST_FILE.test(path))
  .map((path) => {
    const project = projectFor(path);
    if (project === null) return null;

    const source = readFileSync(path, "utf8");
    return {
      path,
      project,
      lines: source.split(/\r?\n/).length,
      bytes: Buffer.byteLength(source),
      databaseNamed: /\.database\.test\.(?:ts|tsx)$/.test(path),
      pgliteConsumer: /\bcreateTestDatabase\s*\(/.test(source),
    };
  })
  .filter(Boolean)
  .sort((left, right) => left.path.localeCompare(right.path));

const projects = Object.fromEntries(
  ["packages", "web", "mobile"].map((project) => [
    project,
    files.filter((file) => file.project === project).length,
  ]),
);

const inventory = {
  commit,
  total: files.length,
  totalLines: files.reduce((sum, file) => sum + file.lines, 0),
  totalBytes: files.reduce((sum, file) => sum + file.bytes, 0),
  projects,
  databaseNamed: files.filter((file) => file.databaseNamed).length,
  pgliteConsumers: files.filter((file) => file.pgliteConsumer).length,
  unconfiguredTests,
  files,
};

if (process.argv.includes("--json")) {
  process.stdout.write(`${JSON.stringify(inventory, null, 2)}\n`);
} else {
  console.log(`commit: ${inventory.commit ?? "not supplied (use --commit=<sha>)"}`);
  console.log(`collected by configured globs: ${inventory.total}`);
  console.log(`test source: ${inventory.totalLines} lines, ${inventory.totalBytes} bytes`);
  console.log(`projects: ${Object.entries(projects).map(([name, count]) => `${name}=${count}`).join(", ")}`);
  console.log(`*.database.test files: ${inventory.databaseNamed}`);
  console.log(`createTestDatabase consumers: ${inventory.pgliteConsumers}`);
  console.log(`test files outside configured projects: ${inventory.unconfiguredTests.length}`);
  for (const path of inventory.unconfiguredTests) console.log(`  - ${path}`);
  console.log("\nUse --json for the per-file inventory.");
}
