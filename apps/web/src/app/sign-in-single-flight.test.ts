import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * **One sign-in at a time — kept when Google stopped dimming for Apple, owner 2026-09-26.**
 *
 * Pressing Apple used to disable Google, and a disabled `ActionButton` dims exactly like a pressed one,
 * so Google looked pressed. Google now keeps its look while Apple is in flight, which leaves the
 * `inFlight` guard in `app/sign-in.tsx` as the only thing stopping a second OAuth flow from starting
 * and overwriting the first one's `state`. A source check because a static render cannot tap.
 */
describe("the mobile sign-in screen", () => {
  const source = readFileSync(join(process.cwd(), "apps", "mobile", "src", "app", "sign-in.tsx"), "utf8");

  it("refuses a second sign-in while one is in flight, before anything is set", () => {
    expect(source).toMatch(/if \(inFlight\.current\) return;\s*inFlight\.current = provider;\s*setPending\(provider\);/);
  });

  it("releases the guard when a sign-in fails or is cancelled, so the screen is not left dead", () => {
    expect(source).toMatch(/setError\(outcome\.message\);\s*inFlight\.current = null;\s*setPending\(null\);/);
  });
});
