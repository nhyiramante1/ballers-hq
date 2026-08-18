import type { PlayerSummary } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Avatar } from '@/components/ui/avatar';
import { ReliabilityBadge } from '@/components/ui/reliability-badge';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ratingCopy, showsReliabilityMark, squadShowRateCopy } from '@/view-models/player';
import { router } from 'expo-router';
import { ActionButton } from '@/components/ui/action-button';

/**
 * A teammate as seen by someone else.
 *
 * The row carries a live show-rate percentage and, for the top tier only, a positive
 * mark. `squadShowRateCopy` holds why the number is here and why it is gated;
 * `showsReliabilityMark` holds why the mark is positive-only. No row ever carries a
 * negative label.
 *
 * The accessibility label is assembled from the same values the row renders, so a
 * screen-reader user gets what a sighted user gets — not the previous version of it.
 * That is easy to lose whenever this row changes, and it has to be checked each time.
 */
export function PlayerRow({ player }: { player: PlayerSummary }) {
  const theme = useTheme();
  const positions = player.positions.length > 0 ? player.positions.join(' · ').toUpperCase() : 'No position set';
  const showRate = squadShowRateCopy(player);
  return (
    <View
      style={[styles.row, { borderColor: theme.border }]}
      accessibilityLabel={`${player.displayName}, ${positions}, ${ratingCopy(player)}, ${showRate}`}>
      <Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} />
      <View style={styles.copy}>
        <ThemedText type="section">
          {player.displayName}
          {player.jerseyNo === null ? '' : ` #${player.jerseyNo}`}
        </ThemedText>
        <ThemedText themeColor="textSecondary">{positions}</ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">
          {ratingCopy(player)} · {showRate}
        </ThemedText>
      </View>
      {showsReliabilityMark(player.badge) && <ReliabilityBadge badge={player.badge} />}
      {/*
        CV-82. **A labelled control rather than a tappable row**, which is the owner's
        requirement: *"when implemented it should be obvious as a feature."* A row that happens
        to respond to a press is a feature nobody finds — CV-68's unlinked page in a different
        shape.
      */}
      <ActionButton
        label="View profile"
        tone="secondary"
        onPress={() => router.push(`/player/${player.id}` as never)}
      />
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderBottomWidth: 1, paddingVertical: Spacing.compact }, copy: { flex: 1, gap: Spacing.one } });
