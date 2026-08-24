import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * **The pre-build-13 button fixes CV-101 asked for, guarded at the source — CN-B (this file).**
 *
 * `ActionButton` and its callers cannot be rendered in the mobile test project: `useTheme()` and
 * the surrounding hooks need a runtime this harness does not stand up (CV-56, same wall CV-93
 * and CN-A1 hit). So the same precedent applies here — a grep guard from `apps/web/`, where
 * `@types/node` resolves, that **can fail** when its exact defect is reinstated.
 *
 * ## What each assertion protects
 *
 * **CV-101c height invariance** is the sharpest and easiest to regress. The owner's constraint
 * was *"without changing the size of the button itself"* — the icon lives inside the existing
 * button padding, not in a wrapping row with its own padding. The button's `minHeight` is `48`
 * (the platform min touch target) and any icon-conditional height style is the defect. This
 * asserts both directly against the file.
 *
 * **CV-101c wiring** — the share button must actually opt in. A pending icon slot that no
 * caller sets is CV-95's shape from yesterday, on the same file that earned that lesson.
 *
 * **CV-101a tone** — when the viewer is out, "I'm in" gets the primary tone. The regression is
 * one line, and it silently reintroduces the same-grey collision the owner reported.
 */
const MOBILE = (...parts: string[]) => join(process.cwd(), "apps", "mobile", "src", ...parts);
const readMobile = (...parts: string[]) => readFileSync(MOBILE(...parts), "utf8");

describe("ActionButton — CV-101c", () => {
  const source = readMobile("components", "ui", "action-button.tsx");

  it("keeps the 48pt hit target regardless of icon presence", () => {
    expect(source).toContain("minHeight: 48,");
    // Exactly one `icon &&` — the render gate. Any second one would either duplicate the
    // render (double-icon) or introduce an icon-conditional style/wrapper, which is the
    // failure this row exists to catch. The `icon?: ActionButtonIcon` type annotation is
    // matched by a different shape (`icon?:`), so this stays clean of it.
    expect(source.match(/icon &&/g)).toHaveLength(1);
  });

  it("places the icon inline in a flex row, not in a wrapping stack that would add height", () => {
    expect(source).toContain("flexDirection: 'row'");
    expect(source).toContain("<SymbolView");
    // No inner View wrapping the icon: a wrapper is where an icon-conditional padding lands, and
    // this file has one View, the `dangerSoft`/`danger` gloss overlay. Two would be a finding.
    expect(source.match(/<View\b/g)).toHaveLength(1);
  });

  it("exports an icon prop callers can pass a tri-platform name mapping through", () => {
    expect(source).toContain("ActionButtonIcon");
    expect(source).toMatch(/icon\?: ActionButtonIcon/);
  });
});

describe("ShareMatchButton — CV-101c wiring", () => {
  const source = readMobile("components", "match", "share-match-button.tsx");

  it("hands ActionButton the share glyph in the tri-platform mapping the slot accepts", () => {
    expect(source).toContain("icon={{ ios: 'square.and.arrow.up'");
    // Every platform key present — a mapping missing a platform silently renders nothing there,
    // which is exactly the "no glyph on web preview" case the owner would not spot in review.
    expect(source).toMatch(/ios:\s*'square\.and\.arrow\.up'/);
    expect(source).toMatch(/android:\s*'share'/);
    expect(source).toMatch(/web:\s*'share'/);
  });
});

describe("RsvpControl tone — CV-101a", () => {
  const source = readMobile("components", "match", "rsvp-control.tsx");

  it("gives the primary tone to the re-join action when the viewer is out", () => {
    // The literal line from the fix. Reverting to `tone={selected ? 'primary' : 'secondary'}`
    // would drop this and the same-grey collision would return — the exact defect CV-101a is
    // about, hidden inside a one-character conditional if this guard were absent.
    expect(source).toContain("primary ? 'primary' : 'secondary'");
    expect(source).toContain("const isOut = value === 'out'");
    expect(source).toContain("const primary = isOut ? option.rsvp === 'in' : selected");
  });
});
