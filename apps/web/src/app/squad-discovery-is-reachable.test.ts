import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * **`/squads` must be reachable from somewhere a person actually goes — CV-124.**
 *
 * The screen — search, join, create — shipped weeks ago and worked. The only link to it in the
 * entire app was the Done button on the leave-squad confirmation, so **you could reach
 * find-a-squad only by leaving a squad first.** Its own docblock called it "the surface the
 * product has been missing", and it still was, because nothing pointed at it.
 *
 * That is §12's standing rule: name the path a person walks to reach a feature before calling it
 * done. Every existing test passed while the feature was unreachable, which is exactly why this
 * guard asserts **navigation** rather than behaviour.
 *
 * Lane crossing declared, as with the other source guards: this lives in `apps/web` because
 * `@types/node` resolves here and not in the mobile project.
 */
const mobile = (...parts: string[]) =>
  readFileSync(join(process.cwd(), "apps", "mobile", "src", ...parts), "utf8");

const ENTRY_POINTS: Array<[string, string[]]> = [
  ["the choose-squad sheet", ["components", "squad", "squad-selector.tsx"]],
  ["the squad tab", ["app", "(tabs)", "squad.tsx"]],
  ["home's empty state", ["app", "(tabs)", "index.tsx"]],
];

describe("squad discovery is reachable — CV-124", () => {
  it.each(ENTRY_POINTS)("routes to /squads from %s", (_label, parts) => {
    expect(mobile(...parts)).toContain("'/squads'");
  });

  /**
   * The owner asked for all three, and three is the assertion: losing one leaves the feature
   * reachable and quietly harder to find, which is the state this row existed to end.
   */
  it("keeps all three entry points, not just one", () => {
    const wired = ENTRY_POINTS.filter(([, parts]) => mobile(...parts).includes("'/squads'"));
    expect(wired).toHaveLength(3);
  });
});
