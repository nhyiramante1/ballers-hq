import { describe, expect, it } from "vitest";

import {
  contrastRatio,
  floodlit,
  radii,
  spacing,
  typography,
  type ThemeColors,
  type ThemeMode,
} from "./theme";

/**
 * These assert *properties*, not hex values.
 *
 * The previous version snapshotted the palette exactly, so it failed on any palette
 * change and passed on every accessibility defect — it happily accepted a lime whose
 * text contrast was 1.06:1. A token test earns its place by encoding the rules the
 * palette has to obey, so that a future retune is free but a broken pairing is not.
 */

const MODES: ThemeMode[] = ["light", "dark"];

/** Foreground/background pairs that carry text, with the minimum each must clear. */
const textPairs: Array<[keyof ThemeColors, keyof ThemeColors, number, string]> = [
  ["foreground", "background", 7, "body text on the page ground"],
  ["foreground", "panel", 7, "body text on a card"],
  ["foreground", "panelRaised", 7, "body text on a raised card"],
  ["foregroundMuted", "background", 4.5, "muted text on the page ground"],
  ["foregroundMuted", "panel", 4.5, "muted text on a card"],
  ["onPrimary", "primary", 4.5, "label on a primary button"],
  ["onWarning", "warning", 4.5, "label on a warning surface"],
  ["onDanger", "danger", 4.5, "label on a danger surface"],
  ["onDangerSoft", "dangerSoft", 4.5, "label on a danger-soft surface"],
];

describe.each(MODES)("floodlit %s", (mode) => {
  const c = floodlit[mode];

  it.each(textPairs)(
    "%s on %s clears %s:1 — %s",
    (fg, bg, minimum) => {
      expect(contrastRatio(c[fg], c[bg])).toBeGreaterThanOrEqual(minimum);
    },
  );

  it("keeps borders perceptible without making them the boundary", () => {
    // Deliberately NOT the 3:1 that WCAG asks of meaningful non-text UI. In this
    // design the edge of a card is carried by the surface step below, not by its
    // outline — borders are a hairline on top of that, and pushing them to 3:1
    // turns every panel into a drawn box. The reference system this palette follows
    // uses ~12% alpha borders, which land nearer 1.4:1 than 2:1.
    //
    // The rule that must hold is that a card is still distinguishable with borders
    // ignored entirely, which the surface-step assertion below enforces.
    expect(contrastRatio(c.border, c.background)).toBeGreaterThan(1.5);
  });

  it("distinguishes surfaces by their own value, not by their border", () => {
    // This is the assertion that actually protects the layout: if panels stopped
    // separating from the ground, the UI would collapse into one flat sheet no
    // matter how strong the borders were.
    expect(contrastRatio(c.panel, c.background)).toBeGreaterThan(1.12);
    expect(contrastRatio(c.panelRaised, c.panel)).toBeGreaterThan(1.12);
  });

  it("never pairs the default foreground with an accent", () => {
    // The original defect: cream on lime measured 1.06:1. Any accent that would be
    // used as a background must be a poor match for the body colour, which is
    // precisely why the on* partners exist.
    for (const accent of ["primary", "warning", "danger", "dangerSoft"] as const) {
      expect(contrastRatio(c.foreground, c[accent])).toBeLessThan(4.5);
    }
  });

  it("uses valid six-digit hex throughout", () => {
    for (const value of Object.values(c)) {
      expect(value).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe("scales", () => {
  it("exports the specified spacing, radii and type scales", () => {
    expect(Object.values(spacing)).toEqual([4, 8, 12, 16, 24, 32, 48, 64]);
    expect(Object.values(radii)).toEqual([8, 12, 18, 999]);
    expect(Object.values(typography)).toEqual([64, 36, 24, 16, 13, 11]);
  });
});

describe("contrastRatio", () => {
  it("returns 21 for black on white and 1 for identical colours", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrastRatio("#123456", "#123456")).toBeCloseTo(1, 5);
  });

  it("is order independent", () => {
    expect(contrastRatio("#0f1612", "#77d787")).toBeCloseTo(
      contrastRatio("#77d787", "#0f1612"),
      10,
    );
  });
});
