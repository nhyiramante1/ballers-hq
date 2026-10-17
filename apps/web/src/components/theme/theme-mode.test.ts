import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { nextThemeMode, parseThemeMode, THEME_MODE_SCRIPT, THEME_MODE_STORAGE_KEY } from "./theme-mode";

/** Owner, 2026-10-10: a dark mode for the home page, beyond following the device. */
describe("the site's light/dark switch", () => {
  it("offers the opposite of what is showing", () => {
    expect(nextThemeMode("light")).toBe("dark");
    expect(nextThemeMode("dark")).toBe("light");
  });

  it("trusts only the two stored values", () => {
    expect(parseThemeMode("dark")).toBe("dark");
    expect(parseThemeMode("light")).toBe("light");
    expect(parseThemeMode("Dark")).toBeNull();
    expect(parseThemeMode(null)).toBeNull();
  });

  it("applies a stored choice to <html> before paint, and survives blocked storage", () => {
    expect(THEME_MODE_SCRIPT).toContain(THEME_MODE_STORAGE_KEY);
    expect(THEME_MODE_SCRIPT).toContain("document.documentElement.dataset.mode=m");
    expect(THEME_MODE_SCRIPT.startsWith("try{")).toBe(true);
    const layout = readFileSync("apps/web/src/app/layout.tsx", "utf8");
    expect(layout).toContain('strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: THEME_MODE_SCRIPT }}');
    expect(layout).toContain("suppressHydrationWarning");
  });

  it("drives the selectors globals.css already themes", () => {
    const css = readFileSync("apps/web/src/app/globals.css", "utf8");
    expect(css).toContain('[data-mode="dark"]');
    expect(css).toContain('[data-mode="light"]');
  });

  it("is in the shared marketing header", () => {
    const page = readFileSync("apps/web/src/app/page.tsx", "utf8");
    expect(page.match(/<ThemeModeToggle \/>/g)).toHaveLength(1);
  });
});
