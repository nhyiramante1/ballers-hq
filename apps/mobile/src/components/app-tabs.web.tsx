import { TabList, TabSlot, Tabs, TabTrigger, type TabListProps, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, MinTouchTarget, Radius, Spacing } from '@/constants/theme';

export default function AppTabs() {
  return <Tabs><TabSlot style={styles.slot} /><TabList asChild><CustomTabList><TabTrigger name="home" href="/" asChild><TabButton>Home</TabButton></TabTrigger><TabTrigger name="squad" href={'/squad' as never} asChild><TabButton>Squad</TabButton></TabTrigger><TabTrigger name="profile" href={'/profile' as never} asChild><TabButton>Profile</TabButton></TabTrigger></CustomTabList></TabList></Tabs>;
}

function TabButton({ children, isFocused, ...props }: TabTriggerSlotProps) {
  return <Pressable {...props} style={({ pressed }) => pressed && styles.pressed}><ThemedView type={isFocused ? 'backgroundSelected' : 'backgroundElement'} style={styles.button}><ThemedText type="caption" themeColor={isFocused ? 'primary' : 'textSecondary'}>{children}</ThemedText></ThemedView></Pressable>;
}

function CustomTabList(props: TabListProps) {
  return <View {...props} style={styles.shell}><ThemedView type="backgroundElement" style={styles.list}><ThemedText type="label" style={styles.brand}>Calvin Ballers</ThemedText>{props.children}</ThemedView></View>;
}

const styles = StyleSheet.create({ slot: { height: '100%' }, shell: { position: 'absolute', width: '100%', padding: Spacing.three, alignItems: 'center' }, list: { width: '100%', maxWidth: MaxContentWidth, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.two, borderRadius: Radius.lg }, brand: { marginRight: 'auto' },
  // minHeight rather than more padding: the three labels are different lengths, and
  // padding alone left these 31pt tall — every tab in the app under the 44pt floor.
  button: { minHeight: MinTouchTarget, justifyContent: 'center', paddingVertical: Spacing.two, paddingHorizontal: Spacing.compact, borderRadius: Radius.md },
  pressed: { opacity: 0.7 } });
