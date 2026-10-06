import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  BALLERS_HQ_DEEP_DIVE_URL,
  HowIBuiltThis,
} from "./how-i-built-this";

vi.mock("next/image", () => ({
  default: ({ fill: _fill, ...props }: Record<string, unknown>) => (
    // The component contract is what matters here; Next's image optimizer has its own suite.
    // eslint-disable-next-line @next/next/no-img-element
    <img {...props} />
  ),
}));

describe("How I built this", () => {
  it("opens the live Ballers HQ deep dive from a real browser-window preview", () => {
    const html = renderToStaticMarkup(<HowIBuiltThis />);

    expect(html).toContain(`href="${BALLERS_HQ_DEEP_DIVE_URL}"`);
    expect(html).toContain("nhyiramante.com/projects/ballers-hq");
    expect(html).toContain("/projects/ballers-hq-preview.webp");
    expect(html).toContain("How I built this");
    expect(html).toContain(
      "Ballers HQ is the app I built so pickup football games actually happen.",
    );
    expect(html).not.toContain("—");
  });

  it("sits after How it works on the public home page", () => {
    const source = readFileSync(
      new URL("../../app/page.tsx", import.meta.url),
      "utf8",
    );

    expect(source.indexOf("<HowIBuiltThis />")).toBeGreaterThan(
      source.indexOf('id="how-it-works"'),
    );
  });

  it("uses the established theme tokens instead of literal colours", () => {
    const source = readFileSync(
      new URL("./how-i-built-this.tsx", import.meta.url),
      "utf8",
    );

    expect(source).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(source).not.toMatch(/\b(?:rgb|hsl|oklch)a?\(/i);
    expect(source).not.toMatch(/(?:bg|text|border)-\[color:/i);
  });
});
