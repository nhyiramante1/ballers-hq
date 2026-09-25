import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * **The first tap reaches the control inside a nested strip too — owner, 2026-09-25.**
 *
 * `Screen` passes taps through with the keyboard up (`keyboardShouldPersistTaps="handled"`), but React
 * Native needs the same setting on every scroll view between the control and that one. These strips
 * sit in forms beside a text field — the crest picker under a squad name, the kickoff days above the
 * notes — so without it the first tap on a crest or a day would still only close the keyboard. A
 * source check because rendering cannot exercise the native responder chain.
 */
const STRIPS: [string, number][] = [
  [join(process.cwd(), "apps", "mobile", "src", "components", "squad", "squad-crest.tsx"), 2],
  [join(process.cwd(), "apps", "mobile", "src", "components", "create", "kickoff-picker.tsx"), 1],
];

describe("horizontal strips inside forms keep the first tap", () => {
  it.each(STRIPS)("%s marks every horizontal ScrollView", (file, count) => {
    const source = readFileSync(file, "utf8");
    const strips = source.match(/<ScrollView horizontal[^>]*>/g) ?? [];

    expect(strips).toHaveLength(count);
    for (const strip of strips) expect(strip).toContain('keyboardShouldPersistTaps="handled"');
  });
});
