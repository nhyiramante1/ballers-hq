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

/**
 * **Every colour utility must name a colour the theme actually maps — CV-75.**
 *
 * The sibling of the `var(--line)` defect above, through a different door. Tailwind emits a rule
 * only for names in `@theme inline`; `text-muted` when the map says `foreground-muted` produces
 * **no declaration at all**, so the element inherits — the same silent fallback, without a custom
 * property in sight to make it obvious.
 *
 * Found by sweeping after CV-74 rather than by a screenshot, and all four instances were written
 * by the seat that had diagnosed CV-74 hours earlier. **That is the argument for a test rather
 * than a lesson.**
 */
describe("colour utilities", () => {
  const themeBlock = readFileSync("apps/web/src/app/globals.css", "utf8")
    .split("@theme inline")[1]
    ?.split("}")[0] ?? "";
  const mapped = new Set(
    themeBlock
      .split("\n")
      .map((line) => /^\s*--color-([a-z-]+):/.exec(line)?.[1])
      .filter((name): name is string => Boolean(name)),
  );
  // Sides, sizes and styles share the text-/bg-/border- prefixes: `border-b`, `text-sm`, `border-solid`.
  const notAColour = /^([btlrxyse]|sm|md|lg|xs|\d?xl|base|left|right|center|justify|wrap|nowrap|balance|pretty|ellipsis|clip|collapse|separate|solid|dashed|dotted|none)$|^\d/;
  const builtIn = /^(transparent|current|inherit|white|black)$/;
  /**
   * Non-colour utilities that share the prefixes and survive the pattern above. **Kept explicit
   * and kept short**: the guard exists to catch a colour name the theme does not map, not to
   * classify the whole of Tailwind, and a growing ignore list would mean the pattern is wrong
   * rather than that the exceptions are real.
   */
  const notColourUtilities = new Set(["b-", "t-", "color", "gradient-to-r", "box"]);

  it("finds the theme's colour names to check against", () => {
    expect(mapped.size).toBeGreaterThan(5);
    expect(mapped.has("foreground-muted")).toBe(true);
  });

  it("never names a colour the theme does not map", () => {
    const offenders: string[] = [];
    for (const page of tsxFiles("apps/web/src")) {
      const source = readFileSync(page, "utf8");
      for (const match of source.matchAll(/\b(?:text|bg|border)-([a-z][a-z-]*)\b/g)) {
        const name = match[1] ?? "";
        if (notAColour.test(name) || builtIn.test(name) || mapped.has(name)) continue;
        if (notColourUtilities.has(name)) continue;
        offenders.push(`${page}: ${name}`);
      }
    }

    expect(offenders).toEqual([]);
  });
});
