import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * **The rating control must delegate its arithmetic and obey its own refusal — CV-100.**
 *
 * Two things this guards, and neither is observable from a unit test of the rules themselves.
 *
 * **The screen must not do the step arithmetic inline.** `current + 0.1` is `4.199999999999999`
 * for 4.1 in binary floating point, which `starRefusal` correctly rejects as not a whole tenth —
 * so a stepper written the obvious way is refused by the exact rule that exists to permit it, at
 * some values and not others. `stepStars` counts in tenths and divides once; a screen that stops
 * calling it silently reintroduces the defect.
 *
 * **And the refusal has to gate the submit, not merely be computed.** That is CV-95's lesson,
 * earned on this codebase the same day: `toContain("starRefusal(")` is satisfied by a call whose
 * answer is discarded, and a screen that computes a refusal and posts anyway is the defect
 * wearing a different hat.
 *
 * Asserted as a grep because CV-56 means nothing renders a mobile screen in this repository, so
 * a render test cannot be written to replace it.
 *
 * **Lane crossing, declared:** this file lives in `apps/web` while asserting about `apps/mobile`,
 * because `@types/node` resolves here and not in the mobile project — verified, not assumed: no
 * mobile test uses a node builtin and `apps/mobile/tsconfig.json` adds no node types. It follows
 * `pitch-backdrop-token`, CV-93's guard and CN-A1's. **Named for what it guards rather than
 * folded into the check-in guard**, which would have put a rating assertion under a file called
 * `check-in-surfaces-skipped-verification` — a filename that lies is the thing this board keeps
 * finding.
 */
const SCREEN = join(process.cwd(), "apps", "mobile", "src", "app", "rate", "[id].tsx");

describe("the rating screen's 0–100 control", () => {
  /**
   * The ±0.1 stepper this guarded was replaced by a typed ten-point box on 2026-08-25 — the owner
   * judged the stepper insufficient. The guard's point is unchanged and is the reason it exists:
   * the screen must ask the rule what a typed figure means rather than dividing by two itself.
   * An inline conversion is how the two surfaces would drift into disagreeing, which is precisely
   * what the owner asked this feature to prevent.
   */
  it("delegates the typed rating to the rule rather than converting it itself", () => {
    const source = readFileSync(SCREEN, "utf8");

    expect(source).toContain("hundredScaleRefusal(");
    expect(source).not.toContain("/ 2)");
  });

  it("lets the refusal stop the submit, not merely compute one", () => {
    const source = readFileSync(SCREEN, "utf8");

    expect(source).toContain("starRefusal(");
    // The answer is USED: it short-circuits before anything is posted. A screen that computed
    // the refusal and carried on would satisfy the line above and none of the intent.
    expect(source).toMatch(/if \(refusal\)[^}]*return/);
  });
});
