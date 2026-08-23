import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * **Squad creation must offer the device's zone — CV-93.**
 *
 * The defect this exists for shipped once, and a fully green suite did not see it.
 * `resolveSquadTimeZone` had unit tests, and the server call site had database tests that passed
 * an explicit zone. Both stayed green while **no client sent one**, so every squad — including one
 * created in Ghana — silently took the default. The rule was tested; nobody asked whether anything
 * invoked it with a real value.
 *
 * Asserted as a grep rather than a render for the same reason CV-74 is: no mobile screen is
 * rendered by anything in this repository (CV-56), so a render test cannot exist to be written.
 * This one **can fail**, which is the whole point — deleting the argument turns it red instead of
 * turning nothing red.
 *
 * Lives in the web project because that is where `@types/node` resolves, following
 * `pitch-backdrop-token.test.ts`. It asserts about mobile source, which is why the paths are
 * repo-relative rather than package-relative.
 */
const CREATION_SCREENS = ["onboarding.tsx", "squads.tsx"];
// vitest runs from the workspace root, so this is repo-relative already.
const SCREEN_DIR = join(process.cwd(), "apps", "mobile", "src", "app");

function screenSource(file: string): string {
  return readFileSync(join(SCREEN_DIR, file), "utf8");
}

describe("squad creation offers the device timezone", () => {
  it.each(CREATION_SCREENS)("%s passes a timezone to createSquad", (file) => {
    const call = /api\.createSquad\(\{[^}]*\}/.exec(screenSource(file));

    expect(call, `${file} does not call api.createSquad`).not.toBeNull();
    expect(call?.[0]).toContain("timezone");
    // **The value, not just the key.** `timezone: undefined` satisfies the line above and is the
    // original defect exactly: resolveSquadTimeZone(undefined) returns the default, so every squad
    // is seated in Detroit again. Found by Claude New reviewing round 2 -- the guard that exists to
    // catch this defect admitted it.
    expect(call?.[0]).toContain("deviceTimeZone");
  });

  it.each(CREATION_SCREENS)("%s asks the device rather than hardcoding a zone", (file) => {
    // A literal zone here would seat every squad created on any device in one country. This reads
    // the whole file and so cannot police the call itself -- the assertion above does that.
    //
    // **`\s*`, and the backslash is the whole point.** This shipped as `s*`, which means zero or
    // more letter `s`, so it did not match `timezone: "America/Detroit"` -- the exact string it
    // exists to reject -- and the assertion named for catching a hardcoded zone could not catch
    // one. CV-1 was the same defect: a pattern holding literal backspace bytes where the source
    // needed `\b`, passing vacuously against the copy it was written to reject. Filed as CN-A2.
    expect(screenSource(file)).not.toMatch(/timezone:\s*["']/);
  });
});
