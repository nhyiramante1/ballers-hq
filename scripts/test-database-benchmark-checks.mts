// Explicit operator-tool checks; no new release lane or test collection rule.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import {
  assertEvidenceOutputOutsideWorktree,
  benchmarkConfigurationProblems,
  executionProblems,
  summary,
} from "./database-benchmark-support.mts";
const good = { path: "a.test.ts", passed: true, tests: [{ name: "case", state: "passed" }] };
assert.deepEqual(executionProblems([good.path], [good], 0), []);
const rejected = [
  executionProblems([], [], 0),
  executionProblems([good.path], [], 0),
  executionProblems([good.path], [good, good], 0),
  executionProblems([good.path, good.path], [good], 0),
  executionProblems([good.path], [{ ...good, path: "unexpected.test.ts" }], 0),
  executionProblems([good.path], [{ ...good, tests: [] }], 0),
  executionProblems([good.path], [{ ...good, passed: false }], 0),
  executionProblems([good.path], [good], 1),
  ...["failed", "pending", "skipped", "todo"].map((state) => executionProblems([good.path], [{ ...good, tests: [{ name: "case", state }] }], 0)),
];
for (const problems of rejected) assert.ok(problems.length > 0);
assert.equal(summary([3, 1, 2]).medianMs, 2);
assert.equal(summary([4, 1, 3, 2]).medianMs, 2.5);
assert.throws(() => summary([]));
assert.throws(() => summary([Number.NaN]));
const expectedProject = {
  name: "database-benchmark",
  maxWorkers: 1,
  pool: "forks",
  isolate: true,
};
assert.deepEqual(benchmarkConfigurationProblems([expectedProject], 1), []);
for (const mutation of [
  [],
  [expectedProject, expectedProject],
  [{ ...expectedProject, name: "database" }],
  [{ ...expectedProject, maxWorkers: 2 }],
  [{ ...expectedProject, pool: "threads" }],
  [{ ...expectedProject, isolate: false }],
]) {
  assert.ok(benchmarkConfigurationProblems(mutation, 1).length > 0);
}
assert.throws(
  () => assertEvidenceOutputOutsideWorktree(resolve("benchmark-inside.json")),
  /outside the worktree/,
);
assert.doesNotThrow(() =>
  assertEvidenceOutputOutsideWorktree(resolve("..", "benchmark-outside.json")),
);
console.log("benchmark checks: execution, timing, configuration, and evidence-output failures passed");
