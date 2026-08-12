import { describe, expect, it } from "vitest";

import { palette, radii, semanticColors, spacing, typography } from "./theme";

describe("design tokens", () => {
  it("keeps the canonical pitch palette exact", () => {
    expect(palette).toEqual({
      pitch: "#061c14",
      surface: "#0d3526",
      elevated: "#143d2c",
      border: "#2b5a45",
      lime: "#b8ff5c",
      cream: "#f5f1df",
      muted: "#8fb39f",
      amber: "#ffb547",
      danger: "#ff6b57",
    });
  });

  it("exports the specified spacing, radii and type scales", () => {
    expect(Object.values(spacing)).toEqual([4, 8, 12, 16, 24, 32, 48, 64]);
    expect(Object.values(radii)).toEqual([8, 12, 18, 999]);
    expect(Object.values(typography)).toEqual([64, 36, 24, 16, 13, 11]);
  });

  it("resolves semantic aliases to canonical colors", () => {
    expect(semanticColors).toEqual({
      background: palette.pitch,
      foreground: palette.cream,
      panel: palette.surface,
      panelRaised: palette.elevated,
      outline: palette.border,
      primary: palette.lime,
      secondaryText: palette.muted,
      warning: palette.amber,
      destructive: palette.danger,
    });
  });
});
