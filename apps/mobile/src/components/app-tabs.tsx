import { NativeTabs } from 'expo-router/unstable-native-tabs';

import { useTheme } from '@/hooks/use-theme';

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
 * **It also stops being welded to dark.** `Colors.dark` was hardcoded here, so the bar ignored
 * the theme on the very screens that carry the theme control — a light-mode app with a dark bar
 * bolted to the bottom. The system material adapts on its own, and the tint now reads from the
 * resolved palette like every other surface.
 */
export default function AppTabs() {
  const theme = useTheme();
  return (
    <NativeTabs indicatorColor={theme.backgroundSelected} tintColor={theme.primary}>
      <NativeTabs.Trigger name="index"><NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label><NativeTabs.Trigger.Icon src={require('@/assets/images/tabIcons/home.png')} renderingMode="template" /></NativeTabs.Trigger>
      <NativeTabs.Trigger name="squad"><NativeTabs.Trigger.Label>Squad</NativeTabs.Trigger.Label><NativeTabs.Trigger.Icon src={require('@/assets/images/tabIcons/explore.png')} renderingMode="template" /></NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile"><NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label><NativeTabs.Trigger.Icon src={require('@/assets/images/tabIcons/explore.png')} renderingMode="template" /></NativeTabs.Trigger>
    </NativeTabs>
  );
}
