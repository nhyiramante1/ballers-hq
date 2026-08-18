import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** A typed walk, because `globSync` is not in this `@types/node` and the test must typecheck. */
function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return tsxFiles(path);
    return entry.name.endsWith(".tsx") ? [path] : [];
  });
}

/**
 * **The pitch backdrop must paint in a token that exists — CV-74.**
 *
 * Every page rendered `text-[color:var(--line)]`, and `--line` was defined nowhere. `color` is an
 * inherited property, so an undefined variable makes the declaration invalid and the value falls
 * back to the parent's — the SVG paints with `currentColor`, so the pitch drew itself in the body
 * foreground. On dark that is near-white on a dark ground and reads as a plausible pitch; **on
 * light it is near-black lines across the page**, which is how the owner found it.
 *
 * Asserted as a grep rather than a render because that is what the defect was: not a component
 * behaving wrongly, but six call sites naming a variable that did not exist. A render test would
 * have passed — `currentColor` resolves to *something* either way.
 */
describe("pitch backdrop colour", () => {
  const pages: string[] = tsxFiles("apps/web/src");

  it("never paints from an undefined custom property", () => {
    const offenders = pages.filter((page) => readFileSync(page, "utf8").includes("var(--line)"));

    expect(offenders).toEqual([]);
  });

  it("uses a token that globals.css actually defines in both themes", () => {
    const css = readFileSync("apps/web/src/app/globals.css", "utf8");
    const users = pages.filter((page) => readFileSync(page, "utf8").includes("<PitchBackdrop"));

    expect(users.length).toBeGreaterThan(0);
    for (const page of users) {
      expect(readFileSync(page, "utf8")).toContain("text-border");
    }
    // Defined for light, redefined under the dark block, and exposed to Tailwind.
    expect(css.match(/--color-border:/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
  });
});
