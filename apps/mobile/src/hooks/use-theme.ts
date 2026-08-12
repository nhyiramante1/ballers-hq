import { Colors } from '@/constants/theme';

/**
 * Still dark-only, but for a different reason than before.
 *
 * Previously there was no designed light theme, only an auto-derived approximation,
 * so following the system scheme showed people a washed-out product. There is now a
 * real Floodlit light palette with its contrast rules enforced in theme.test.ts.
 *
 * What is missing is the *preference*: a persisted, user-overridable choice rather
 * than a media query, so someone on a light-mode phone can still pick dark. That is
 * brief F-3 in WORKPLAN.md. Until it lands this returns dark, because a half-wired
 * toggle is worse than none.
 */
export function useTheme() {
  return Colors.dark;
}
