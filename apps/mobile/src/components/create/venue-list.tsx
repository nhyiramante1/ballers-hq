import type { Venue } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { VenueChoice } from '@/components/create/venue-choice';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Spacing } from '@/constants/theme';
import { groupVenues } from '@/view-models/venues';

/**
 * **Recommended, then your squad's pitches — owner, 2026-09-28.** One list for every picker (a match,
 * an arranged fixture, a competition round). Headings appear only once a squad pitch exists, so a
 * list with nothing but curated venues reads exactly as it did before squad pitches.
 */
export function VenueList({
  venues,
  isSelected,
  onToggle,
  multiple = false,
  onAddPitch,
}: {
  venues: readonly Venue[];
  isSelected: (venue: Venue) => boolean;
  onToggle: (venue: Venue) => void;
  multiple?: boolean;
  /** Present only for a squad owner or manager. */
  onAddPitch?: () => void;
}) {
  const { recommended, squad } = groupVenues(venues);
  const headed = squad.length > 0;
  const rows = (list: readonly Venue[]) => list.map((venue) => (
    <VenueChoice
      key={venue.id}
      venue={venue}
      selected={isSelected(venue)}
      multiple={multiple}
      onPress={() => onToggle(venue)}
    />
  ));
  return (
    <View style={styles.list}>
      {headed && <ThemedText type="caption" themeColor="textSecondary">RECOMMENDED</ThemedText>}
      <View accessibilityRole={multiple ? undefined : 'radiogroup'} style={styles.list}>
        {rows(recommended)}
        {headed && <ThemedText type="caption" themeColor="textSecondary" style={styles.heading}>YOUR SQUAD’S PITCHES</ThemedText>}
        {rows(squad)}
      </View>
      {onAddPitch && (
        <ActionButton label="+ Add a pitch" tone="secondary" onPress={onAddPitch} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.two },
  heading: { marginTop: Spacing.two },
});
