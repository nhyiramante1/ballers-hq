import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * **No test file may live under `apps/mobile/src/app/` — CV-120.**
 *
 * Expo Router treats every file in that tree as a route, so a `*.test.tsx` beside a screen is
 * bundled into the application itself. Its `import { vi } from 'vitest'` then fails the **build**,
 * not a test: the dev server refuses to compile with *"Vitest failed to access its internal
 * state."* The owner hit exactly that after CV-118 added `app/squad/manage.test.tsx`, and nothing
 * in the test suite could have caught it — every suite passed while the app would not start.
 *
 * That is the point of this guard. It asserts a property of the **file tree**, because the failure
 * is a build failure and no amount of green tests observes it.
 *
 * Screen tests belong in `apps/mobile/src/screen-tests/`, which `vitest.config.ts` still collects.
 */
const ROUTES = join(process.cwd(), "apps", "mobile", "src", "app");

function testFilesUnder(dir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) testFilesUnder(full, found);
    else if (/\.(test|spec)\.[tj]sx?$/.test(entry)) found.push(full);
  }
  return found;
}

describe("the mobile router tree carries no test files", () => {
  it("keeps every test out of apps/mobile/src/app", () => {
    const offenders = testFilesUnder(ROUTES).map((f) => f.replace(process.cwd(), ""));

    expect(
      offenders,
      "a test file under src/app becomes a route and breaks the app build — move it to src/screen-tests/",
    ).toEqual([]);
  });
});
