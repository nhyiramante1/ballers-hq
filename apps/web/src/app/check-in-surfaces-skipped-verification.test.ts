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

/**
 * **The one-squad switcher rule must be invoked — CV-95.**
 *
 * `showsSquadSwitcher` was tested, correct and called by nothing, so CV-79's decision never
 * reached a screen: a person in one squad was offered a switcher with one option in three
 * places. Testing the rule again would not have caught that; only asking whether anything calls
 * it does.
 *
 * Call Ball is deliberately excluded. There the selector names which squad the ball is for,
 * which decides who gets notified, so hiding it removes information rather than a dead control.
 */
const VIEWING_SURFACES = [
  join(process.cwd(), "apps", "mobile", "src", "app", "(tabs)", "squad.tsx"),
  join(process.cwd(), "apps", "mobile", "src", "app", "squad", "manage.tsx"),
];

describe("the squad-viewing surfaces hide a one-option switcher", () => {
  it.each(VIEWING_SURFACES)("%s gates SquadSelector on showsSquadSwitcher", (file) => {
    const source = readFileSync(file, "utf8");

    expect(source).toContain("showsSquadSwitcher");
    // **The answer must gate something, not merely be computed.**
    // Calling the rule and discarding the result renders the switcher unconditionally, which is
    // the exact defect this row exists to close -- and the earlier version of this assertion
    // passed on `(showsSquadSwitcher(mine) || true)`. Found by Claude New, by mutation.
    // CN-A1s guard forty lines above already asserted call AND render for this reason; the two
    // guards disagreed about what wired up means, and this settles it the stricter way.
    //
    // **Two spellings, one property.** CV-157 bound the call to a const on `manage.tsx` so the
    // same answer could also feed the membership summary; `squad.tsx` still gates inline. The
    // property is "the result gates the render", not "the call sits next to `&&`", so accept a
    // const **only when that const is itself used as a gate**. Both branches still fail on
    // `(showsSquadSwitcher(mine) || true)`, on `= showsSquadSwitcher(mine) || true`, and on a
    // binding that is computed and never rendered against.
    const gatesInline = /showsSquadSwitcher\(mine\)\s*&&/.test(source);
    const binding = source.match(/const\s+(\w+)\s*=\s*showsSquadSwitcher\(mine\)\s*;/);
    const gatesViaBinding = binding !== null && source.includes(`{${binding[1]} &&`);

    expect(gatesInline || gatesViaBinding).toBe(true);
  });
});
