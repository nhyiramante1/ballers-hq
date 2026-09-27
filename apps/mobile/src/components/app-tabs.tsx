import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { Platform } from 'react-native';

import { nativeTabChrome } from '@/components/native-tab-chrome';
import { useTheme } from '@/hooks/use-theme';
import { useAppMode } from '@/providers/app-mode-provider';
import { accountTabLabel } from '@/view-models/organiser-account';
import { useThemePreference } from '@/providers/theme-preference-provider';

/**
 * The phone's tab bar.
 *
 * **Translucent since CV-140, and that is what makes `Screen`'s bottom fix visible.** This passed
 * `backgroundColor={Colors.dark.background}`, which replaces iOS's default material with an
 * opaque fill. `Screen` no longer pads its bottom safe-area edge, so content genuinely travels
 * under the bar now — but under an opaque bar it simply disappears, which is not what the owner
 * asked for. Omitting `backgroundColor` restores the system material, so content is visible
 * passing beneath it.
 *
 * **It also stops being welded to dark.** `Colors.dark` was hardcoded here, while the navigator
 * and app configuration still request dark native chrome. Omitting the old background restores
 * translucency on iOS, but does not make a manually chosen light app theme reach that system
 * material. The resolved mode therefore selects the iOS material explicitly; Android has no blur
 * material and receives the resolved surface colour instead.
 */
export default function AppTabs() {
  const theme = useTheme();
  const { mode } = useThemePreference();
  const chrome = nativeTabChrome(mode, Platform.OS, theme.background);
  // Owner, 2026-09-26: one account, both roles, separate screens. Organising swaps Squad for
  // Competitions and reads the first tab as Fixtures; the route underneath is the same `index`.
  const { appMode } = useAppMode();
  const organising = appMode === 'organizing';
  return (
    <NativeTabs {...chrome} indicatorColor={theme.backgroundSelected} tintColor={theme.primary}>
      <NativeTabs.Trigger name="index"><NativeTabs.Trigger.Label>{organising ? 'Fixtures' : 'Home'}</NativeTabs.Trigger.Label><NativeTabs.Trigger.Icon src={require('@/assets/images/tabIcons/home.png')} renderingMode="template" /></NativeTabs.Trigger>
      <NativeTabs.Trigger name="squad" hidden={organising}><NativeTabs.Trigger.Label>Squad</NativeTabs.Trigger.Label><NativeTabs.Trigger.Icon src={require('@/assets/images/tabIcons/explore.png')} renderingMode="template" /></NativeTabs.Trigger>
      <NativeTabs.Trigger name="competitions" hidden={!organising}><NativeTabs.Trigger.Label>Competitions</NativeTabs.Trigger.Label><NativeTabs.Trigger.Icon src={require('@/assets/images/tabIcons/explore.png')} renderingMode="template" /></NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile"><NativeTabs.Trigger.Label>{accountTabLabel(appMode)}</NativeTabs.Trigger.Label><NativeTabs.Trigger.Icon src={require('@/assets/images/tabIcons/explore.png')} renderingMode="template" /></NativeTabs.Trigger>
    </NativeTabs>
  );
}
