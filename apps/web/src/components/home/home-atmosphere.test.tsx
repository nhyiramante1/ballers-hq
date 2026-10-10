import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HomeAtmosphere } from "./home-atmosphere";

describe("HomeAtmosphere", () => {
  it("keeps a still phone pitch and adds a separate wide treatment", () => {
    const markup = renderToStaticMarkup(<HomeAtmosphere />);
    expect(markup.match(/<svg/g)).toHaveLength(1);
    expect(markup).toContain('aria-hidden="true"');
  });

  it("uses theme tokens and stops all custom motion when reduced motion is requested", () => {
    const css = readFileSync(
      new URL("./home-atmosphere.module.css", import.meta.url),
      "utf8",
    );

    expect(css).toContain("var(--color-primary)");
    expect(css).toContain("var(--color-border)");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("animation: none");
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });
});
