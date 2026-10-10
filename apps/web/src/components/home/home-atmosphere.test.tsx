import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HomeAtmosphere } from "./home-atmosphere";

/** Owner, 2026-10-10: replace the drawn pitch ("the badly drawn pitch") with an animation. */
describe("HomeAtmosphere", () => {
  it("draws no pitch: a field of dots where ten pledges fill", () => {
    const markup = renderToStaticMarkup(<HomeAtmosphere />);
    expect(markup).not.toContain("<svg");
    expect(markup.match(/<span/g)).toHaveLength(48);
    expect(markup.match(/--pledge-delay/g)).toHaveLength(10);
    expect(markup).toContain('aria-hidden="true"');
  });

  it("uses theme tokens and stops all motion when reduced motion is requested", () => {
    const css = readFileSync(new URL("./home-atmosphere.module.css", import.meta.url), "utf8");
    expect(css).toContain("var(--color-primary)");
    expect(css).toContain("var(--color-border)");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("animation: none");
    expect(css).not.toMatch(/#[0-9a-f]{3,8}/i);
  });
});
