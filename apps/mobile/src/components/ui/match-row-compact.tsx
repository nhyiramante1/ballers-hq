import type { MatchDetail } from '@campus-ball/shared/contract';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { kickoffLabel } from '@/components/ui/match-card';
import { StatusPill } from '@/components/ui/status-pill';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * The demoted sibling of MatchCard for a dominant-hero home screen: one line of
 * identity, one line of truth, and the status pill — not the full roles/count
 * breakdown, which stays reserved for whichever match is next.
 */
export function MatchRowCompact({ match, onPress }: { match: MatchDetail; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${match.venue.name} match`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        pressed && styles.pressed,
      ]}>
      <View style={styles.copy}>
        <ThemedText numberOfLines={1}>{match.venue.name}</ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">
          {kickoffLabel(match.kickoffAt)} · {match.counts.confirmed} confirmed
        </ThemedText>
      </View>
      <StatusPill status={match.status} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.compact,
  },
  copy: { flex: 1, gap: 2 },
  pressed: { opacity: 0.78 },
});
