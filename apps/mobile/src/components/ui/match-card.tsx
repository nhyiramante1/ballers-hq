import { LOCALE, TIMEZONE } from '@campus-ball/shared/config';
import type { MatchDetail } from '@campus-ball/shared/contract';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { CountStrip } from '@/components/ui/count-strip';
import { StatusPill } from '@/components/ui/status-pill';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function kickoffLabel(value: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: TIMEZONE,
  }).format(new Date(value));
}

function rsvpLabel(rsvp: MatchDetail['viewer']['rsvp']): string {
  if (rsvp === 'in') return "You're in";
  if (rsvp === 'conditional') return `In if it locks`;
  if (rsvp === 'out') return `You're out`;
  if (rsvp === 'waitlist') return 'Waitlisted';
  return 'No RSVP yet';
}

export function MatchCard({ match, onPress }: { match: MatchDetail; onPress?: () => void }) {
  const theme = useTheme();
  const requiredMissing = match.roles.filter((role) => role.isRequired && role.claimedBy === null);
  const card = (
    <View style={styles.content}>
      <View style={styles.topLine}>
        <StatusPill status={match.status} />
        <ThemedText type="caption" themeColor="textSecondary">
          {rsvpLabel(match.viewer.rsvp)}
        </ThemedText>
      </View>
      <View style={styles.heading}>
        <ThemedText type="section">{match.venue.name}</ThemedText>
        <ThemedText themeColor="textSecondary">{kickoffLabel(match.kickoffAt)}</ThemedText>
      </View>
      <CountStrip counts={match.counts} />
      <View style={styles.roles}>
        {match.roles.map((role) => {
          const missing = role.isRequired && role.claimedBy === null;
          return (
            <View key={role.kind} style={[styles.role, { borderColor: missing ? theme.warning : theme.border }]}>
              <ThemedText type="caption">{role.kind}</ThemedText>
              <ThemedText type="caption" style={{ color: missing ? theme.warning : theme.textSecondary }}>
                {role.claimedBy?.displayName ?? (role.isRequired ? 'Needed' : 'Open')}
              </ThemedText>
            </View>
          );
        })}
      </View>
      {requiredMissing.length > 0 && (
        <ThemedText type="label" style={{ color: theme.warning }}>
          {requiredMissing.map((role) => role.kind).join(', ')} required before lock
        </ThemedText>
      )}
    </View>
  );

  if (!onPress) {
    return <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>{card}</View>;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${match.venue.name} match`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        pressed && styles.pressed,
      ]}>
      {card}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.lg, overflow: 'hidden' },
  content: { padding: Spacing.three, gap: Spacing.three },
  topLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  heading: { gap: Spacing.one },
  roles: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  role: { minWidth: 90, flexGrow: 1, borderWidth: 1, borderRadius: Radius.sm, padding: Spacing.two, gap: Spacing.one },
  pressed: { opacity: 0.78 },
});
