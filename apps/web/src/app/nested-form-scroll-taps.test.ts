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
const NESTED_FORM_SCROLLS: [string, number][] = [
  [join(process.cwd(), "apps", "mobile", "src", "components", "squad", "squad-crest.tsx"), 2],
  [join(process.cwd(), "apps", "mobile", "src", "components", "create", "kickoff-picker.tsx"), 2],
  [join(process.cwd(), "apps", "mobile", "src", "components", "squad", "squad-selector.tsx"), 1],
];

describe("nested interactive scroll views inside forms keep the first tap", () => {
  it.each(NESTED_FORM_SCROLLS)("%s marks every nested ScrollView", (file, count) => {
    const source = readFileSync(file, "utf8");
    const scrolls = source.match(/<(?:Animated\.)?ScrollView\s+[^>]*>/g) ?? [];

    expect(scrolls).toHaveLength(count);
    for (const scroll of scrolls) expect(scroll).toContain('keyboardShouldPersistTaps="handled"');
  });
});
