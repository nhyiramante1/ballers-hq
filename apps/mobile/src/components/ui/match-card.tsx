import { LOCALE, TIMEZONE } from '@campus-ball/shared/config';
import { requiredRoleBlocker } from '@/view-models/match';
import type { MatchDetail } from '@campus-ball/shared/contract';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { CountStrip } from '@/components/ui/count-strip';
import { RsvpBadge } from '@/components/ui/rsvp-badge';
import { StatusPill } from '@/components/ui/status-pill';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { matchTitle, venueNeedsSaying } from '@/view-models/match-title';

export function kickoffLabel(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone,
  }).format(new Date(value));
}

export function MatchCard({ match, onPress }: { match: MatchDetail; onPress?: () => void }) {
  const theme = useTheme();
  // CV-96. The sentence used to be built here from the same fields the view-model already
  // filters, so one rule had two declarations and the copy that rendered was the copy with no
  // test. `requiredRoleBlocker` is that rule, and it was sitting uncalled.
  const roleBlocker = requiredRoleBlocker(match);
  const card = (
    <View style={styles.content}>
      <View style={styles.topLine}>
        <StatusPill status={match.status} />
        {/* CV-40. Was a private `rsvpLabel` in this file — a third copy of wording that
            already existed in two view-models — rendered as plain muted caption text, so
            every answer looked identical. The ladder is shared with the web now, and the
            tone is the part that does the work. */}
        <RsvpBadge match={match} />
      </View>
      <View style={styles.heading}>
        <ThemedText type="section">{matchTitle(match)}</ThemedText>
        <ThemedText themeColor="textSecondary">{venueNeedsSaying(match) ? `${match.venue.name} · ${kickoffLabel(match.kickoffAt, match.squad.timezone)}` : kickoffLabel(match.kickoffAt, match.squad.timezone)}</ThemedText>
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
      {roleBlocker !== null && (
        <ThemedText type="label" style={{ color: theme.warning }}>
          {roleBlocker}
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
      accessibilityLabel={`Open ${matchTitle(match)} match`}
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
  roles: { flexDirection: 'row', gap: Spacing.two },
  // One row, equal columns, no wrapping.
  //
  // These were `minWidth: 90, flexGrow: 1` with `flexWrap`. At 375 the three chips no
  // longer fit, so the last one wrapped — and because `flexGrow` stretches whatever
  // ends up on a line, it then spanned the full width while its two siblings shared the
  // row above. Three equal things rendered as two-plus-one, which reads as a layout
  // failure rather than a roster.
  //
  // `flexBasis: 0` with `minWidth: 0` divides the row evenly and lets each chip shrink
  // below its content width instead of forcing a wrap; the names inside wrap to a second
  // line if they must, and the row keeps equal heights for free. The roles are a fixed
  // set of three short kinds, so there is no case where this needs to wrap at all.
  role: { flexBasis: 0, flexGrow: 1, minWidth: 0, borderWidth: 1, borderRadius: Radius.sm, padding: Spacing.two, gap: Spacing.one },
  pressed: { opacity: 0.78 },
});
