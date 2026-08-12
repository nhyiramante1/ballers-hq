import { Colors } from '@/constants/theme';

/**
 * Dark only, deliberately.
 *
 * The identity is a floodlit pitch — deep green ground, lime accent, cream type — and
 * the light variant was an auto-generated approximation of it that nobody designed.
 * Following the system scheme meant anyone on a light-mode device saw a washed-out
 * version of the app and reasonably concluded it was unstyled.
 *
 * Colors.light is kept in constants/theme.ts rather than deleted, so a proper light
 * theme can be designed later if it earns its place. Until then one theme done well
 * beats two done by accident.
 */
export function useTheme() {
  return Colors.dark;
}
