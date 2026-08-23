import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * **The check-in screen must actually render the skipped-verification notice — CN-A1.**
 *
 * The defect this closes was never a wrong string. `checkInVerificationSkipped` was written by the
 * route, declared in the contract and set by the mock, and **read by nothing**, so a check-in taken
 * with the geofence bypassed was pixel-identical to one taken at the venue — on the number this
 * product stakes its credibility on.
 *
 * A tested `checkInVerificationNotice` does not close that. **That is precisely the shape the
 * defect had**, one level up: a correct rule with no caller. CV-93 shipped the same mistake, and
 * CV-93's own guard is the precedent for answering it this way.
 *
 * Asserted as a grep because CV-56 means no mobile screen is rendered by anything here, so a render
 * test cannot be written to replace it. It **can fail**, which is the point.
 *
 * **Lane crossing, declared:** this file lives in `apps/web` while asserting about `apps/mobile`.
 * `@types/node` resolves here and not in the mobile project, which is why
 * `pitch-backdrop-token.test.ts` and the CV-93 guard already live here. Claude New owns this tree;
 * this adds a file rather than editing one of theirs.
 */
const SCREEN = join(process.cwd(), "apps", "mobile", "src", "app", "check-in", "[id].tsx");

describe("the check-in screen reports an unverified check-in", () => {
  it("calls the notice rule rather than deciding for itself", () => {
    const source = readFileSync(SCREEN, "utf8");

    expect(source).toContain("checkInVerificationNotice");
    // Read off the response object, which is the only place the field is ever present.
    expect(source).toContain("checkInVerificationSkipped");
  });

  it("renders whatever that rule returns", () => {
    const source = readFileSync(SCREEN, "utf8");

    // A screen that computes the notice and never renders it is the same defect wearing a
    // different hat, and it is the one this project has shipped most often.
    expect(source).toContain("verificationNotice");
    expect(source).toMatch(/\{verificationNotice[^}]*\}/);
  });
});
