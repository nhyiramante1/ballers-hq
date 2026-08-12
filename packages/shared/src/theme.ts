/** Platform-neutral design tokens shared by the native and web surfaces. */
export const palette = {
  pitch: "#061c14",
  surface: "#0d3526",
  elevated: "#143d2c",
  border: "#2b5a45",
  lime: "#b8ff5c",
  cream: "#f5f1df",
  muted: "#8fb39f",
  amber: "#ffb547",
  danger: "#ff6b57",
} as const;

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

export const semanticColors = {
  background: palette.pitch,
  foreground: palette.cream,
  panel: palette.surface,
  panelRaised: palette.elevated,
  outline: palette.border,
  primary: palette.lime,
  secondaryText: palette.muted,
  warning: palette.amber,
  destructive: palette.danger,
} as const;

export type PaletteColor = keyof typeof palette;
export type SemanticColor = keyof typeof semanticColors;
