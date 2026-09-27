import { TabList, TabSlot, Tabs, TabTrigger, type TabListProps, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet, View } from 'react-native';
import { APP_NAME } from '@campus-ball/shared/config';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useAppMode } from '@/providers/app-mode-provider';
import { accountTabLabel } from '@/view-models/organiser-account';

/**
 * No theme control here — walk-through, 2026-09-15: web showed two moons on every tab screen. `Screen`
 * already mounts the one theme control on every screen (CV-123/CV-194), so the tab bar no longer
 * repeats it.
 */
export default function AppTabs() {
  // TabList is rendered before TabSlot on purpose. `Tabs` is a plain flex-column View
  // (see expo-router/ui), so whichever child comes first sits on top with no extra
  // styling. The nav used to come second in the JSX but was pulled to the top with
  // `position: absolute` instead — which took it out of the layout flow entirely, so
  // TabSlot's content had no idea the nav existed and started right under it. Ordering
  // the JSX to match the visual order lets the column layout reserve the nav's space
  // for free, for whatever height the nav actually is, rather than a number that goes
  // stale the next time a touch-target pass changes it.
  // Organising swaps Squad for Competitions (owner, 2026-09-26). Both triggers stay registered so
  // either route resolves; the one that does not belong to this mode is simply not drawn.
  const { appMode } = useAppMode();
  const organising = appMode === 'organizing';
  return <Tabs><TabList asChild><CustomTabList><TabTrigger name="home" href="/" asChild><TabButton>{organising ? 'Fixtures' : 'Home'}</TabButton></TabTrigger><TabTrigger name="squad" href={'/squad' as never} asChild><TabButton hidden={organising}>Squad</TabButton></TabTrigger><TabTrigger name="competitions" href={'/competitions' as never} asChild><TabButton hidden={!organising}>Competitions</TabButton></TabTrigger><TabTrigger name="profile" href={'/profile' as never} asChild><TabButton>{accountTabLabel(appMode)}</TabButton></TabTrigger></CustomTabList></TabList><TabSlot style={styles.slot} /></Tabs>;
}

function TabButton({ children, isFocused, hidden = false, ...props }: TabTriggerSlotProps & { hidden?: boolean }) {
  if (hidden) return null;
  return <Pressable {...props} style={({ pressed }) => pressed && styles.pressed}><ThemedView type={isFocused ? 'backgroundSelected' : 'backgroundElement'} style={styles.button}><ThemedText type="caption" themeColor={isFocused ? 'primary' : 'textSecondary'}>{children}</ThemedText></ThemedView></Pressable>;
}

function CustomTabList(props: TabListProps) {
  // The tabs and the theme control live in their own non-wrapping row, so when the bar
  // runs out of width they move to a second line *together* rather than the wrap point
  // falling wherever the tab labels happen to end. The first attempt let the list wrap
  // directly and produced "brand, Home, Squad" over "Profile, Dark" — the navigation
  // split across two rows at an arbitrary place. Grouping them makes the only possible
  // break the one between identity and controls, which is the meaningful seam, and it
  // needs no width threshold to go stale.
  return <View {...props} style={styles.shell}><ThemedView type="backgroundElement" style={styles.list}><ThemedText type="label" style={styles.brand}>{APP_NAME}</ThemedText><View style={styles.controls}>{props.children}</View></ThemedView></View>;
}

const styles = StyleSheet.create({
  // flex: 1 rather than height: '100%' — the nav is now a normal-flow sibling above
  // this, and 100% of the parent would be taller than the space actually left over,
  // pushing the page past the viewport. flex: 1 fills whatever remains.
  slot: { flex: 1 },
  shell: { width: '100%', padding: Spacing.three, alignItems: 'center' },
  // `flexWrap` and a non-shrinking toggle. The row is brand + three tabs + the theme
  // control, and at 375 their combined min-content width exceeds the bar. Without wrap
  // the overflow lands on the last child, so the toggle was sliced in half at the right
  // edge — visible as a stray bracket rather than as anything a reader could identify.
  // Wrapping lets the tabs drop to a second line when they must, which is self-adjusting
  // for whatever the labels become later, rather than a breakpoint that goes stale.
  list: { width: '100%', maxWidth: MaxContentWidth, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two, padding: Spacing.two, borderRadius: Radius.lg },
  brand: { marginRight: 'auto' },
  controls: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  // minHeight rather than more padding: the three labels are different lengths, and
  // padding alone left these 31pt tall — every tab in the app under the 44pt floor.
  button: { minHeight: MinTouchTarget, justifyContent: 'center', paddingVertical: Spacing.two, paddingHorizontal: Spacing.compact, borderRadius: Radius.md },
  pressed: { opacity: 0.7 } });
