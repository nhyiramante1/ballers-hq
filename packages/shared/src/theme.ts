/**
 * Design tokens — the Floodlit scheme.
 *
 * Night football under lights: a neutral, near-black ground with green demoted to an
 * accent rather than being the entire room. The previous palette used a very saturated
 * lime (chroma ~0.29) as both ground and accent, which is what made it shout.
 *
 * Colours are authored in OKLCH — see apps/web/src/app/globals.css, which is the
 * canonical source and uses them natively. The hex values below are the sRGB
 * equivalents, computed once, because **React Native cannot parse `oklch()`**: RN
 * style colours must be hex/rgb/hsl. Keep the two in step; if you retune a colour,
 * retune it in OKLCH and re-derive the hex rather than nudging hex by eye.
 *
 * Every accent ships with its `on*` partner. That pairing is not decorative — the
 * original palette had no on-colours, so anything painting the default foreground
 * onto an accent produced 1.06:1 text. The test file asserts the pairings hold.
 */

export type ThemeMode = "light" | "dark";

export type ThemeColors = {
  /** Page ground. */
  background: string;
  /** Cards and raised sections. */
  panel: string;
  panelRaised: string;
  /** Body text. */
  foreground: string;
  /** Secondary text — captions, labels, metadata. */
  foregroundMuted: string;
  /** Hairline separators. Decorative; not held to text contrast. */
  divider: string;
  /** Component edges. Held to 3:1 against the ground. */
  border: string;
  primary: string;
  onPrimary: string;
  warning: string;
  onWarning: string;
  /** The severe tier — this cannot be undone and the blow lands on one identity. */
  danger: string;
  onDanger: string;
  /** Same hue, deliberately less saturated and lighter — irreversible, but the blow is
   *  smaller and shared (calling a match off). Owner's call, 2026-08-19: it read as the
   *  same weight as deleting an account, which it is not. */
  dangerSoft: string;
  onDangerSoft: string;
};

export const floodlit: Record<ThemeMode, ThemeColors> = {
  dark: {
    background: "#0f1612",
    panel: "#242e29",
    panelRaised: "#35403b",
    foreground: "#eef3f0",
    foregroundMuted: "#9ba8a1",
    divider: "#2a312d",
    border: "#404743",
    primary: "#77d787",
    onPrimary: "#0f1612",
    warning: "#f9b64f",
    onWarning: "#0f1612",
    danger: "#f9343c",
    onDanger: "#0f1612",
    dangerSoft: "#e88f87",
    onDangerSoft: "#0f1612",
  },
  light: {
    background: "#eaf0ed",
    panel: "#ffffff",
    panelRaised: "#e1e8e4",
    foreground: "#16221d",
    foregroundMuted: "#596760",
    divider: "#d9dedb",
    border: "#a0a8a4",
    primary: "#1d7635",
    onPrimary: "#fafdfb",
    warning: "#975800",
    onWarning: "#fefbf9",
    danger: "#a21921",
    onDanger: "#fefbf9",
    dangerSoft: "#9e615d",
    onDangerSoft: "#fefbf9",
  },
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  "2xl": 32,
  "3xl": 48,
  "4xl": 64,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 18,
  pill: 999,
} as const;

export const typography = {
  scoreboard: 64,
  title: 36,
  section: 24,
  body: 16,
  label: 13,
  caption: 11,
} as const;

/**
 * The smallest a tappable control may be, in points, on either axis.
 *
 * 44 is the figure both Apple and Android's guidance land on, and it exists here as a
 * token because a live pass on 2026-08-13 found every screen picking its own padding
 * instead: the tab bar came out 31pt tall, the create-form option chips 32, and a
 * check-in disclosure 23. None of that is visible in a screenshot — it shows up as a
 * control that takes two attempts on a real phone, outdoors, in a hurry, which is the
 * only condition this app is ever used in.
 *
 * Apply it as `minHeight`/`minWidth` rather than by tuning padding, so a control stays
 * legal when its label is short.
 */
export const minTouchTarget = 44;

/* ------------------------------------------------------------------ *
 * Contrast helpers — exported so the tests, and any future palette
 * work, measure rather than eyeball.
 * ------------------------------------------------------------------ */

function channel(hex: string, index: number): number {
  return Number.parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
}

function relativeLuminance(hex: string): number {
  const linear = [0, 1, 2].map((i) => {
    const c = channel(hex, i) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

/** WCAG contrast ratio between two hex colours, 1–21. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort(
    (x, y) => y - x,
  ) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
