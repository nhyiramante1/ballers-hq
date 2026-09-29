import type { Venue } from '@campus-ball/shared/contract';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { venueSubtitle } from '@/view-models/venues';

/**
 * Venues get full-width rows rather than the pill treatment the other options use.
 *
 * A venue is not the same class of choice as "draft teams" or "bring bibs" — it is the
 * one field that sends people to a physical place, and picking the wrong one sends the
 * squad to the wrong side of Grand Rapids. So it gets the area line beneath the name,
 * and the name is set at body size rather than in `caption`, which uppercases: a pitch
 * has a proper name and `PHI CHI FIELD` shouts it.
 */
export function VenueChoice({
  venue,
  selected,
  multiple = false,
  onPress,
}: {
  venue: Venue;
  selected: boolean;
  /** One of several that can be picked together (a round across pitches): announced as a checkbox. */
  multiple?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      // Both spellings on purpose. Native reads `accessibilityState.checked`; on web,
      // react-native-web did not emit an aria attribute from it, which left the radios
      // with no announced selection at all — the one thing a radio has to convey.
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      accessibilityLabel={`${venue.name}, ${venueSubtitle(venue)}`}
      onPress={onPress}
      style={[styles.venue, { borderColor: selected ? theme.primary : theme.border, backgroundColor: theme.backgroundElement }]}>
      <ThemedText themeColor={selected ? 'primary' : 'text'}>{venue.name}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">{venueSubtitle(venue)}</ThemedText>
      {venue.notes ? <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>{venue.notes}</ThemedText> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  venue: {
    gap: 2,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.compact,
    paddingVertical: Spacing.two,
  },
});
