import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

type TeamSummaryHeadingProps = {
  label: string;
  /** A squad name is already a name; a colour needs "team" after it. */
  isSquadName?: boolean;
  playerCount: number;
  average: number | null;
  jerseyColour: string;
  borderColour: string;
};

/** A two-line team summary that can shrink and wrap inside either half of the lineup. */
export function TeamSummaryHeading({
  label,
  isSquadName = false,
  playerCount,
  average,
  jerseyColour,
  borderColour,
}: TeamSummaryHeadingProps) {
  const roundedAverage = average === null ? null : Math.round(average);
  const playerCountLabel = `${playerCount} player${playerCount === 1 ? '' : 's'}`;

  return (
    <View
      accessible
      accessibilityLabel={`${isSquadName ? label : `${label} team`}, ${playerCountLabel}${roundedAverage === null ? '' : `, average ${roundedAverage}`}`}
      style={styles.heading}
    >
      <View style={[styles.swatch, { backgroundColor: jerseyColour, borderColor: borderColour }]} />
      <View style={styles.copy}>
        <ThemedText type="label">{isSquadName ? label : `${label} team`}</ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">
          {`${playerCountLabel}${roundedAverage === null ? '' : ` · avg ${roundedAverage}`}`}
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.one,
  },
  swatch: { width: 16, height: 16, marginTop: 1, borderWidth: 1, borderRadius: 4 },
  copy: { flex: 1, minWidth: 0, gap: 1 },
});
