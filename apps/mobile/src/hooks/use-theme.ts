import { Colors } from '@/constants/theme';
import { useThemePreference } from '@/providers/theme-preference-provider';

/**
 * The palette for the currently resolved mode.
 *
 * Previously this hard-returned dark because there was a designed light palette but no
 * way for someone to *choose* it — and a media query alone is not a choice, since a
 * light-mode phone could not opt into dark. That preference now exists
 * (`ThemePreferenceProvider`), so this reads it.
 *
 * Behaviour is unchanged in practice: the default preference is still dark, and no
 * toggle is exposed until native persistence is installable. What changed is that the
 * decision now lives in one place instead of being welded shut here.
 *
 * The return shape is deliberately identical to before — every screen destructures
 * colours off it — so this stays a drop-in.
 */
export function useTheme() {
  const { mode } = useThemePreference();
  return Colors[mode];
}
