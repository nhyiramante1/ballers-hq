import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import {
  DATABASE_EXPLICIT_FILES,
  isDatabaseNamed,
  laneFor,
  projectFor,
} from "./test-classification.mjs";

const TEST_FILE = /\.test\.(?:ts|tsx)$/;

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
      lane: laneFor(path),
      lines: source.split(/\r?\n/).length,
      bytes: Buffer.byteLength(source),
      databaseNamed: isDatabaseNamed(path),
      pgliteConsumer: /\bcreateTestDatabase\s*\(/.test(source),
      harnessResetCallSites: source.match(/\bharness\.reset\s*\(/g)?.length ?? 0,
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

const laneNames = ["packages-fast", "web-fast", "mobile-fast", "database", "concurrency"];
const lanes = Object.fromEntries(
  laneNames.map((lane) => [lane, files.filter((file) => file.lane === lane).length]),
);

const drift = [
  ...files
    .filter((file) => file.pgliteConsumer && file.lane !== "database")
    .map((file) => `${file.path} uses createTestDatabase() outside the database lane`),
  ...[...DATABASE_EXPLICIT_FILES]
    .filter((path) => !files.some((file) => file.path === path))
    .map((path) => `${path} is declared as database membership but was not found`),
  ...unconfiguredTests
    .filter((path) => laneFor(path) === "unconfigured")
    .map((path) => `${path} is outside every configured or explicitly-live lane`),
];

const inventory = {
  commit,
  total: files.length,
  totalLines: files.reduce((sum, file) => sum + file.lines, 0),
  totalBytes: files.reduce((sum, file) => sum + file.bytes, 0),
  projects,
  lanes,
  databaseNamed: files.filter((file) => file.databaseNamed).length,
  pgliteConsumers: files.filter((file) => file.pgliteConsumer).length,
  unconfiguredTests,
  drift,
  files,
};

const auditArgument = process.argv.find((argument) => argument.startsWith("--audit="));
const auditScope = auditArgument?.slice("--audit=".length);

if (auditScope && auditScope !== "database" && auditScope !== "non-database") {
  throw new Error("--audit must be database or non-database");
}

if (auditScope) {
  const selected = files.filter((file) =>
    auditScope === "database" ? file.lane === "database" : file.lane !== "database",
  );
  console.log(`# Batch 0 ${auditScope} audit worksheet`);
  console.log("");
  console.log(`Generated from ${commit ?? "an unrecorded commit"}; ${selected.length} files.`);
  for (const file of selected) {
    console.log("");
    console.log(`## ${file.path}`);
    console.log("");
    console.log(`- Lane: \`${file.lane}\``);
    console.log(`- Static size: ${file.lines} lines / ${file.bytes} bytes`);
    if (file.lane === "database") {
      console.log(`- PGlite consumer: ${file.pgliteConsumer ? "yes" : "no"}`);
      console.log(`- Static \`harness.reset()\` call sites: ${file.harnessResetCallSites}`);
    }
    console.log("- Evidence boundaries:");
    console.log("- Distinct input partitions/boundaries:");
    console.log("- Unique mutation value:");
    console.log("- Consolidation or lane-move candidates:");
    console.log("- Execution evidence still needed:");
    console.log("- Decision: keep | consolidate | move lane | delete | needs execution evidence");
  }
} else if (process.argv.includes("--paths")) {
  for (const file of files) console.log(file.path);
  if (process.argv.includes("--check") && drift.length > 0) {
    for (const issue of drift) console.error(`classification drift: ${issue}`);
  }
} else if (process.argv.includes("--json")) {
  process.stdout.write(`${JSON.stringify(inventory, null, 2)}\n`);
} else {
  console.log(`commit: ${inventory.commit ?? "not supplied (use --commit=<sha>)"}`);
  console.log(`collected by configured globs: ${inventory.total}`);
  console.log(`test source: ${inventory.totalLines} lines, ${inventory.totalBytes} bytes`);
  console.log(`projects: ${Object.entries(projects).map(([name, count]) => `${name}=${count}`).join(", ")}`);
  console.log(`proposed lanes: ${Object.entries(lanes).map(([name, count]) => `${name}=${count}`).join(", ")}`);
  console.log(`*.database.test files: ${inventory.databaseNamed}`);
  console.log(`createTestDatabase consumers: ${inventory.pgliteConsumers}`);
  console.log(`test files outside configured projects: ${inventory.unconfiguredTests.length}`);
  for (const path of inventory.unconfiguredTests) console.log(`  - ${path}`);
  console.log(`classification drift: ${inventory.drift.length}`);
  for (const issue of inventory.drift) console.log(`  - ${issue}`);
  console.log("\nUse --json for the per-file inventory.");
}

if (process.argv.includes("--check") && drift.length > 0) process.exitCode = 1;
