import type { PlayerSummary } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Avatar } from '@/components/ui/avatar';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ratingParts } from '@/view-models/player';

/**
 * The rating, at the scale it deserves.
 *
 * Previously it sat in a tile identical to "Matches", so the number the entire rating
 * engine exists to produce carried the same weight as a headcount. On a squad card the
 * rating is the object; everything else annotates it.
 *
 * `provisional` stays visually attached rather than becoming a separate stat, because
 * it is a qualifier on this number specifically — a provisional 81 and a settled 81 are
 * not the same claim.
 */
export function RatingCrest({ player }: { player: PlayerSummary }) {
  const theme = useTheme();
  const { value, qualifier } = ratingParts(player);

  const positions =
    player.positions.length > 0
      ? player.positions.join(' · ').toUpperCase()
      : 'NO POSITION SET';

  return (
    <View
      accessibilityLabel={
        value === null
          ? `${player.displayName}, rating hidden`
          : `${player.displayName}, rating ${value}${qualifier ? `, ${qualifier}` : ''}`
      }
      style={[
        styles.crest,
        { borderColor: theme.border, backgroundColor: theme.backgroundElement },
      ]}
    >
      <View style={styles.numberColumn}>
        {value === null ? (
          <ThemedText type="section" themeColor="textSecondary">
            —
          </ThemedText>
        ) : (
          <ThemedText type="scoreboard" style={styles.number}>
            {value}
          </ThemedText>
        )}
        {qualifier && (
          <ThemedText type="caption" themeColor="textSecondary">
            {qualifier.toUpperCase()}
          </ThemedText>
        )}
      </View>

      <Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} />

      <View style={styles.identity}>
        <ThemedText type="section">{player.displayName}</ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">
          {positions}
          {player.jerseyNo === null ? '' : ` · #${player.jerseyNo}`}
        </ThemedText>
        {player.snapHandle && (
          // `small`, not `caption`: caption uppercases, and a Snap handle is an
          // identifier someone chose, not a label. Rendering it as @MARCUSH is both
          // shouty and wrong.
          <ThemedText type="small" themeColor="textSecondary">
            @{player.snapHandle}
          </ThemedText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  crest: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.three,
  },
  numberColumn: { alignItems: 'center', gap: Spacing.one },
  // Tabular so a 79 and an 81 occupy the same width and the card does not shift.
  //
  // No lineHeight here. The scoreboard primitive already sets 68 for its 64pt font,
  // deliberately; overriding it to 64 clipped the digits. A screen quietly defeating a
  // considered value in a shared primitive is the same shape of bug CN-4 fixed.
  number: { fontVariant: ['tabular-nums'] },
  identity: { flex: 1, gap: Spacing.one },
});
