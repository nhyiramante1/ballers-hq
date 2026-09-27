import type { CompetitionDetail, CompetitionFixture } from '@campus-ball/shared/contract';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { SquadCrestMark } from '@/components/squad/squad-crest';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  fixtureResultNote,
  fixturesByDay,
  fixtureScore,
  kickoffLabel,
  squadCrestFor,
  squadName,
  type FixtureRound,
} from '@/view-models/competitions';

/**
 * **A round of fixtures laid out like a real fixtures list — L4 (owner, 2026-09-27).**
 *
 * *"The all-white round boxes don't feel intentional… take a page from sites that do real fixtures."*
 * So: one panel per round instead of a card per match, a heading per day, and each row reads across
 * the way a scoreline does — home squad and crest on the left of the centre, the score (or the
 * kickoff time, before it is played) in the middle, the away crest and squad on the right. The venue
 * or the result note sits small underneath. Rows are separated by hairlines, not boxes.
 */
export function FixtureRoundList({ detail, round }: { detail: CompetitionDetail; round: FixtureRound }) {
  const theme = useTheme();
  return (
    <View style={styles.round}>
      <ThemedText type="label" themeColor="textSecondary">ROUND {round.round}</ThemedText>
      <View style={[styles.panel, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
        {fixturesByDay(round.fixtures).map((day, dayIndex) => (
          <View key={day.day}>
            <View style={[
              styles.dayHeader,
              { backgroundColor: theme.background, borderColor: theme.divider },
              dayIndex > 0 && styles.dayHeaderRule,
            ]}>
              <ThemedText type="smallBold" themeColor="textSecondary">{day.day}</ThemedText>
            </View>
            {day.fixtures.map((fixture, index) => (
              <FixtureLine key={fixture.matchId} detail={detail} fixture={fixture} first={index === 0} />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

function FixtureLine({ detail, fixture, first }: { detail: CompetitionDetail; fixture: CompetitionFixture; first: boolean }) {
  const theme = useTheme();
  const home = squadName(detail, fixture.homeSquadId);
  const away = squadName(detail, fixture.awaySquadId);
  const played = Boolean(fixture.result?.outcome);
  const centre = played ? fixtureScore(fixture) : kickoffLabel(fixture.kickoffAt, 'time');
  const note = fixtureResultNote(fixture, { home, away });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${home} against ${away}, ${played ? fixtureScore(fixture) : `kickoff ${centre}`}${note ? `, ${note}` : ''}, at ${fixture.venueName}`}
      onPress={() => router.push(`/match/${fixture.matchId}` as never)}
      style={({ pressed }) => [
        styles.line,
        !first && [styles.lineRule, { borderColor: theme.divider }],
        pressed && { backgroundColor: theme.backgroundSelected },
      ]}>
      <View style={styles.teams}>
        <View style={[styles.side, styles.homeSide]}>
          <ThemedText type="small" numberOfLines={2} style={[styles.name, styles.homeName]}>{home}</ThemedText>
          <SquadCrestMark name={home} crest={squadCrestFor(detail, fixture.homeSquadId)} size={22} />
        </View>
        <View style={[styles.centre, played && { backgroundColor: theme.background, borderColor: theme.border }]}>
          <ThemedText type="smallBold" themeColor={played ? 'text' : 'textSecondary'}>{centre}</ThemedText>
        </View>
        <View style={styles.side}>
          <SquadCrestMark name={away} crest={squadCrestFor(detail, fixture.awaySquadId)} size={22} />
          <ThemedText type="small" numberOfLines={2} style={styles.name}>{away}</ThemedText>
        </View>
      </View>
      <ThemedText type="small" themeColor="textSecondary" style={styles.meta} numberOfLines={1}>
        {note ?? fixture.venueName}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  round: { gap: Spacing.two },
  panel: { borderWidth: 1, borderRadius: Radius.lg, overflow: 'hidden' },
  dayHeader: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.one },
  dayHeaderRule: { borderTopWidth: StyleSheet.hairlineWidth },
  line: { gap: Spacing.half, paddingHorizontal: Spacing.two, paddingVertical: Spacing.compact },
  lineRule: { borderTopWidth: StyleSheet.hairlineWidth },
  teams: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  side: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.one, minWidth: 0 },
  homeSide: { justifyContent: 'flex-end' },
  name: { flexShrink: 1, fontSize: 13, lineHeight: 16 },
  homeName: { textAlign: 'right' },
  centre: { minWidth: 64, alignItems: 'center', paddingHorizontal: Spacing.one, paddingVertical: 2, borderRadius: Radius.sm, borderWidth: 1, borderColor: 'transparent' },
  meta: { textAlign: 'center', fontSize: 12, lineHeight: 16 },
});
