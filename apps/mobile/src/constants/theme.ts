/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import '@/global.css';

import { floodlit, minTouchTarget, radii, spacing, typography } from '@campus-ball/shared/theme';
import { Platform } from 'react-native';

/**
 * Screen colours, mapped from the shared Floodlit tokens so native and web cannot
 * drift apart. The on* partners come along with each accent — see theme.ts for why
 * that pairing is mandatory rather than a convention.
 */
export const Colors = {
  light: {
    text: floodlit.light.foreground,
    background: floodlit.light.background,
    backgroundElement: floodlit.light.panel,
    backgroundSelected: floodlit.light.panelRaised,
    textSecondary: floodlit.light.foregroundMuted,
    primary: floodlit.light.primary,
    onPrimary: floodlit.light.onPrimary,
    border: floodlit.light.border,
    divider: floodlit.light.divider,
    warning: floodlit.light.warning,
    onWarning: floodlit.light.onWarning,
    danger: floodlit.light.danger,
    onDanger: floodlit.light.onDanger,
    dangerSoft: floodlit.light.dangerSoft,
    onDangerSoft: floodlit.light.onDangerSoft,
  },
  dark: {
    text: floodlit.dark.foreground,
    background: floodlit.dark.background,
    backgroundElement: floodlit.dark.panel,
    backgroundSelected: floodlit.dark.panelRaised,
    textSecondary: floodlit.dark.foregroundMuted,
    primary: floodlit.dark.primary,
    onPrimary: floodlit.dark.onPrimary,
    border: floodlit.dark.border,
    divider: floodlit.dark.divider,
    warning: floodlit.dark.warning,
    onWarning: floodlit.dark.onWarning,
    danger: floodlit.dark.danger,
    onDanger: floodlit.dark.onDanger,
    dangerSoft: floodlit.dark.dangerSoft,
    onDangerSoft: floodlit.dark.onDangerSoft,
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: spacing.xs,
  two: spacing.sm,
  compact: spacing.md,
  three: spacing.lg,
  four: spacing.xl,
  five: spacing['2xl'],
  roomy: spacing['3xl'],
  six: spacing['4xl'],
} as const;

export const Radius = radii;
export const TypeScale = typography;
/** Smallest legal tappable size on either axis. See the token for why it exists. */
export const MinTouchTarget = minTouchTarget;
export { floodlit };

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
// Phone-shaped. At 800 the app rendered as a stretched web page on desktop, which
// read as unstyled rather than as an app.
export const MaxContentWidth = 460;
