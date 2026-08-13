import { TabList, TabSlot, Tabs, TabTrigger, type TabListProps, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { MaxContentWidth, MinTouchTarget, Radius, Spacing } from '@/constants/theme';

export default function AppTabs() {
  // TabList is rendered before TabSlot on purpose. `Tabs` is a plain flex-column View
  // (see expo-router/ui), so whichever child comes first sits on top with no extra
  // styling. The nav used to come second in the JSX but was pulled to the top with
  // `position: absolute` instead — which took it out of the layout flow entirely, so
  // TabSlot's content had no idea the nav existed and started right under it. Ordering
  // the JSX to match the visual order lets the column layout reserve the nav's space
  // for free, for whatever height the nav actually is, rather than a number that goes
  // stale the next time a touch-target pass changes it.
  return <Tabs><TabList asChild><CustomTabList><TabTrigger name="home" href="/" asChild><TabButton>Home</TabButton></TabTrigger><TabTrigger name="squad" href={'/squad' as never} asChild><TabButton>Squad</TabButton></TabTrigger><TabTrigger name="profile" href={'/profile' as never} asChild><TabButton>Profile</TabButton></TabTrigger></CustomTabList></TabList><TabSlot style={styles.slot} /></Tabs>;
}

function TabButton({ children, isFocused, ...props }: TabTriggerSlotProps) {
  return <Pressable {...props} style={({ pressed }) => pressed && styles.pressed}><ThemedView type={isFocused ? 'backgroundSelected' : 'backgroundElement'} style={styles.button}><ThemedText type="caption" themeColor={isFocused ? 'primary' : 'textSecondary'}>{children}</ThemedText></ThemedView></Pressable>;
}

function CustomTabList(props: TabListProps) {
  return <View {...props} style={styles.shell}><ThemedView type="backgroundElement" style={styles.list}><ThemedText type="label" style={styles.brand}>Calvin Ballers</ThemedText>{props.children}<ThemeToggle /></ThemedView></View>;
}

const styles = StyleSheet.create({
  // flex: 1 rather than height: '100%' — the nav is now a normal-flow sibling above
  // this, and 100% of the parent would be taller than the space actually left over,
  // pushing the page past the viewport. flex: 1 fills whatever remains.
  slot: { flex: 1 },
  shell: { width: '100%', padding: Spacing.three, alignItems: 'center' },
  list: { width: '100%', maxWidth: MaxContentWidth, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.two, borderRadius: Radius.lg }, brand: { marginRight: 'auto' },
  // minHeight rather than more padding: the three labels are different lengths, and
  // padding alone left these 31pt tall — every tab in the app under the 44pt floor.
  button: { minHeight: MinTouchTarget, justifyContent: 'center', paddingVertical: Spacing.two, paddingHorizontal: Spacing.compact, borderRadius: Radius.md },
  pressed: { opacity: 0.7 } });
