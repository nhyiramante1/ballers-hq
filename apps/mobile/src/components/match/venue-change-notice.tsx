import type { MatchSummary, VenueChange } from '@campus-ball/shared/contract';
import { LOCALE } from '@campus-ball/shared/config';
import { canChangeMatchVenue } from '@campus-ball/shared/match-rules';
import { View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

export function venueChangeTime(change: VenueChange, timezone: string): string {
  return new Intl.DateTimeFormat(LOCALE, { weekday: 'short', hour: 'numeric', minute: '2-digit',
    timeZone: timezone }).format(new Date(change.changedAt));
}

export function VenueChangeNotice({ match, now = new Date() }: { match: MatchSummary; now?: Date }) {
  const change = match.latestVenueChange;
  if (!change || !canChangeMatchVenue(match, now)) return null;
  return <View accessibilityLiveRegion="polite" style={{ gap: Spacing.half }}>
    <ThemedText type="smallBold" themeColor="warning">Location changed to {change.to.name}</ThemedText>
    <ThemedText type="small" themeColor="textSecondary">Changed {venueChangeTime(change, match.squad.timezone)}</ThemedText>
  </View>;
}
