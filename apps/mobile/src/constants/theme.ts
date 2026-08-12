/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import '@/global.css';

import { palette, radii, semanticColors, spacing, typography } from '@campus-ball/shared/theme';
import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: palette.pitch,
    background: palette.cream,
    backgroundElement: '#e4e7d8',
    backgroundSelected: '#d6ddc4',
    textSecondary: '#486455',
    primary: '#397113',
    border: palette.border,
    warning: '#8a4d00',
    danger: '#a32f27',
  },
  dark: {
    text: semanticColors.foreground,
    background: semanticColors.background,
    backgroundElement: semanticColors.panel,
    backgroundSelected: semanticColors.panelRaised,
    textSecondary: semanticColors.secondaryText,
    primary: semanticColors.primary,
    border: semanticColors.outline,
    warning: semanticColors.warning,
    danger: semanticColors.destructive,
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
export { palette };

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
// Phone-shaped. At 800 the app rendered as a stretched web page on desktop, which
// read as unstyled rather than as an app.
export const MaxContentWidth = 460;
