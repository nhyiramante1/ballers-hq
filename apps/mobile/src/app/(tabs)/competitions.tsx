import { APP_NAME } from '@campus-ball/shared/config';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * **Competitions — the organiser's second tab (owner, 2026-09-26).**
 *
 * *"Tournament, league, and just a basic match that reports results."* Three formats, kept basic:
 * a league is a points table (win 3, draw 1, loss 0), a knockout is a bracket where a drawn tie needs
 * the organiser to record who went through, and a single match is the fixture Arrange already makes.
 * Each format is drawn, not described, so the difference is visible before anything is read.
 *
 * **League and knockout wait for the competitions backend (C1/C2 on the board).** Until it lands they
 * say so rather than opening a form that cannot save; the single match works today.
 */
export default function CompetitionsTab() {
  return (
    <Screen>
      <ThemedText type="caption" themeColor="primary">{APP_NAME.toUpperCase()} · ORGANISING</ThemedText>
      <ThemedText type="section" accessibilityRole="header">Competitions</ThemedText>
      <ThemedText themeColor="textSecondary">
        Run a league or a knockout between squads. The table and the bracket fill in from the results you
        already report.
      </ThemedText>

      <FormatCard
        title="League"
        body="Everyone plays everyone. A win is 3 points, a draw 1."
        art={<LeagueArt />}
        status="Coming in this build"
      />
      <FormatCard
        title="Knockout"
        body="Win and go through. A drawn tie needs a winner, and you record it."
        art={<KnockoutArt />}
        status="Coming in this build"
      />
      <FormatCard
        title="Single match"
        body="One fixture, one result."
        onPress={() => router.push('/arrange' as never)}
      />
    </Screen>
  );
}

function FormatCard({
  title,
  body,
  art,
  status,
  onPress,
}: {
  title: string;
  body: string;
  art?: ReactNode;
  status?: string;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const enabled = onPress !== undefined;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${body}${status ? ` ${status}.` : ''}`}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        pressed && styles.pressed,
      ]}>
      <View style={styles.cardHead}>
        <View style={styles.cardCopy}>
          <ThemedText type="subtitle" style={styles.cardTitle}>{title}</ThemedText>
          <ThemedText themeColor="textSecondary">{body}</ThemedText>
          {!enabled && status && (
            <View style={[styles.pill, { borderColor: theme.border }]}>
              <ThemedText type="small" themeColor="textSecondary">{status}</ThemedText>
            </View>
          )}
        </View>
        {enabled && <ThemedText type="section" themeColor="primary">›</ThemedText>}
      </View>
      {art && (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.art, { backgroundColor: theme.background, borderColor: theme.border }]}>
          {art}
        </View>
      )}
    </Pressable>
  );
}

const LEAGUE_ROWS = [
  { squad: 'Riverside FC', played: 3, won: 2, drawn: 1, lost: 0, points: 7 },
  { squad: 'Monday 5v5', played: 3, won: 2, drawn: 0, lost: 1, points: 6 },
  { squad: 'Knollcrest', played: 3, won: 1, drawn: 1, lost: 1, points: 4 },
] as const;

function LeagueArt() {
  const theme = useTheme();
  const head = ['P', 'W', 'D', 'L', 'Pts'];
  return (
    <View style={styles.table}>
      <View style={styles.tableRow}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.squadCell}>Squad</ThemedText>
        {head.map((cell) => (
          <ThemedText key={cell} type="small" themeColor="textSecondary" style={styles.numCell}>{cell}</ThemedText>
        ))}
      </View>
      {LEAGUE_ROWS.map((row, index) => (
        <View key={row.squad} style={[styles.tableRow, styles.rule, { borderTopColor: theme.divider }]}>
          <ThemedText type="small" style={styles.squadCell} numberOfLines={1}>{index + 1}  {row.squad}</ThemedText>
          {[row.played, row.won, row.drawn, row.lost].map((value, cell) => (
            <ThemedText key={cell} type="small" style={styles.numCell}>{value}</ThemedText>
          ))}
          <ThemedText type="smallBold" style={[styles.numCell, index === 0 && { color: theme.primary }]}>{row.points}</ThemedText>
        </View>
      ))}
    </View>
  );
}

function KnockoutArt() {
  return (
    <View style={styles.bracket}>
      <View style={styles.round}>
        <ThemedText type="small" themeColor="textSecondary">Semi-finals</ThemedText>
        <Tie home="Riverside FC" away="Monday 5v5" score={['2', '1']} winner="home" />
        <Tie home="Knollcrest" away="Lakeshore" score={['1', '1']} winner="home" note="Knollcrest on pens" />
      </View>
      <View style={[styles.round, styles.finalRound]}>
        <ThemedText type="small" themeColor="textSecondary">Final</ThemedText>
        <Tie home="Riverside FC" away="Knollcrest" />
      </View>
    </View>
  );
}

function Tie({
  home,
  away,
  score,
  winner,
  note,
}: {
  home: string;
  away: string;
  score?: [string, string];
  winner?: 'home' | 'away';
  note?: string;
}) {
  const theme = useTheme();
  const side = (name: string, goals: string | undefined, won: boolean) => (
    <View style={styles.tieSide}>
      <ThemedText type={won ? 'smallBold' : 'small'} numberOfLines={1} style={styles.tieName}>{name}</ThemedText>
      {goals !== undefined && (
        <ThemedText type={won ? 'smallBold' : 'small'} style={won && { color: theme.primary }}>{goals}</ThemedText>
      )}
    </View>
  );
  return (
    <View style={[styles.tie, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
      {side(home, score?.[0], winner === 'home')}
      <View style={[styles.tieRule, { backgroundColor: theme.divider }]} />
      {side(away, score?.[1], winner === 'away')}
      {note && <ThemedText type="small" themeColor="textSecondary" style={styles.tieNote}>{note}</ThemedText>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.compact, padding: Spacing.three, borderWidth: 1, borderRadius: Radius.lg },
  pressed: { opacity: 0.85 },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  cardCopy: { flex: 1, gap: Spacing.half },
  cardTitle: { fontSize: 24, lineHeight: 30 },
  pill: { alignSelf: 'flex-start', marginTop: Spacing.one, borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: Spacing.two, paddingVertical: Spacing.half },
  art: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.compact },
  table: { gap: Spacing.one },
  tableRow: { flexDirection: 'row', alignItems: 'center' },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.one },
  squadCell: { flex: 1 },
  numCell: { width: 30, textAlign: 'right' },
  bracket: { flexDirection: 'row', gap: Spacing.compact },
  round: { flex: 1, gap: Spacing.two },
  finalRound: { justifyContent: 'center' },
  tie: { borderWidth: 1, borderRadius: Radius.sm, paddingHorizontal: Spacing.two, paddingVertical: Spacing.one },
  tieSide: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  tieName: { flex: 1 },
  tieRule: { height: StyleSheet.hairlineWidth, marginVertical: Spacing.half },
  tieNote: { fontSize: 11, lineHeight: 14 },
});
