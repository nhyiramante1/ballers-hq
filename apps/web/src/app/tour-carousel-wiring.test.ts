import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * **The CV-102 wiring a unit test on `tour.ts` cannot reach.** Its pure logic (clamping, the
 * version comparison, card-set shape) is covered directly; what is not observable from there is
 * whether the screen is actually mounted, whether the two redirect components are actually
 * wired into `_layout.tsx`, and whether the entry points route where the brief says they must.
 *
 * Read as source rather than rendered because CV-56 means nothing renders a mobile screen in
 * this repository — the same precedent CV-93's, CN-A1's, CV-99's and CV-101's guards follow.
 * Lives in `apps/web` because `@types/node` resolves there and not in the mobile project.
 */
const MOBILE = (...parts: string[]) => join(process.cwd(), "apps", "mobile", "src", ...parts);
const readMobile = (...parts: string[]) => readFileSync(MOBILE(...parts), "utf8");

describe("TourRedirect is actually mounted — the wired-but-unmounted shape", () => {
  const layout = readMobile("app", "_layout.tsx");

  it("_layout.tsx imports and renders TourRedirect, not just OnboardingRedirect", () => {
    expect(layout).toContain("import { TourRedirect }");
    expect(layout).toContain("<TourRedirect />");
  });
});

describe("TourRedirect requires BOTH conditions, not one alone", () => {
  const source = readMobile("components", "tour-redirect.tsx");

  /**
   * **The gate has two halves and both are load-bearing.** Dropping `!needsOnboarding` would
   * route a mid-setup account into a tour describing a squad that does not exist yet — the same
   * live-vs-not-ready mistake this board keeps finding under a different name. Dropping
   * `needsTour` would show the tour on every real-mode navigation forever. Asserted as two
   * separate `if` refusals rather than one combined boolean, because that is what the file
   * actually does and a combined-condition version would be equally easy to write with one half
   * silently missing.
   */
  it("refuses to redirect while setup is still owed", () => {
    expect(source).toMatch(/if\s*\(needsOnboarding\(profile\.onboardingVersion\)\)\s*return/);
  });

  it("gates the redirect itself on needsTour, not on setup completion alone", () => {
    expect(source).toMatch(/if\s*\(needsTour\(seenVersion\)\)\s*router\.replace\('\/tour'\)/);
  });
});

describe("Skip is reachable unconditionally — the owner's 'must never trap' constraint", () => {
  const source = readMobile("app", "tour.tsx");

  /**
   * The Skip button must not be gated on `index` at all. It renders once, above the deck, with
   * no conditional around it — verified by checking it is not preceded by an `index ===` or
   * `index >` guard anywhere before its own definition, which is the shape a "skip only appears
   * after the first card" regression would take.
   */
  it("Skip is not wrapped in any index-based conditional", () => {
    const skipBlockStart = source.indexOf('label="Skip"');
    expect(skipBlockStart).toBeGreaterThan(-1);
    const before = source.slice(0, skipBlockStart);
    const lastOpenBrace = before.lastIndexOf('{');
    const guardCandidate = before.slice(lastOpenBrace + 1);
    expect(guardCandidate).not.toMatch(/index/);
  });

  it("Skip calls the same finish path Done does, not a separate dead-end", () => {
    expect(source).toContain('onPress={finish}');
  });
});

describe("Entry points route where the brief requires — CV-102", () => {
  it("onboarding's finish() sends a fresh signup to the tour, not straight to Home", () => {
    const source = readMobile("app", "onboarding.tsx");
    expect(source).toContain("router.replace('/tour')");
  });

  it("Account's replay control marks the request as a replay", () => {
    const source = readMobile("app", "account.tsx");
    expect(source).toContain("router.push('/tour?replay=1' as never)");
  });

  /**
   * The screen must actually read the flag it is sent, and must return somewhere other than
   * Home when it is set — a replay that always lands on Home after finishing would strand
   * whoever opened it from Account back at the app root instead of where they asked from.
   */
  it("tour.tsx reads the replay param and branches its finish destination on it", () => {
    const source = readMobile("app", "tour.tsx");
    expect(source).toMatch(/replay\s*===\s*'1'/);
    expect(source).toContain('if (isReplay) router.back();');
  });
});
