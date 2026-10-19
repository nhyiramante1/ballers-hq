import { useContext } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { UpdateBannerContext } from '@/providers/update-banner-context';

export function UpdateReadyBanner() {
  const banner = useContext(UpdateBannerContext);
  const theme = useTheme();
  if (!banner?.state || banner.state.status === 'restarting') return null;
  const { state, restart, dismiss } = banner;
  return <View style={[styles.banner, { backgroundColor: theme.backgroundElement, borderBottomColor: theme.border }]}>
    <View style={styles.copy} accessibilityLiveRegion="polite">
      <ThemedText style={styles.label}>{state.status === 'downloading' ? 'Downloading update…'
        : state.status === 'restart_failed' ? 'Close and reopen the app to finish updating.'
          : 'Update ready · Restart to get the latest'}</ThemedText>
      {state.status === 'ready' && state.note && <ThemedText themeColor="textSecondary" style={styles.note}>{state.note}</ThemedText>}
    </View>
    {state.status === 'ready' && <Pressable accessibilityRole="button" accessibilityLabel="Restart to get the latest update"
      onPress={restart} style={styles.control}>
      <ThemedText style={{ color: theme.primary }}>Restart</ThemedText>
    </Pressable>}
    <Pressable accessibilityRole="button" accessibilityLabel="Dismiss update banner" onPress={dismiss} style={styles.control}>
      <ThemedText themeColor="textSecondary">Dismiss</ThemedText>
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.two, gap: Spacing.one, borderBottomWidth: 1 },
  copy: { flex: 1, paddingVertical: Spacing.one },
  label: { fontSize: 13, lineHeight: 18 },
  note: { fontSize: 12, lineHeight: 16 },
  control: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.one },
});
