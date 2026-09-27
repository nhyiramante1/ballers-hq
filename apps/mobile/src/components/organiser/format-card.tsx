import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ActionButtonIcon } from '@/components/ui/action-button';

/**
 * **The three formats, drawn — owner, 2026-09-26: "tournament, league and just a basic match".**
 *
 * One card per format with a small picture of what it produces, so the difference is seen before it
 * is read. Used where an organiser first meets the formats (the empty Competitions tab) and where
 * they choose one (New competition), so the two can never describe a format differently.
 */
/**
 * **Each format's emblem — L5 (owner, 2026-09-27: "league and knockout should have some icons… it
 * just looks like a very well formatted form page, it doesn't have enough identity").** SF Symbols
 * on iOS, Material Symbols on Android and web — the same `SymbolView` route the app already uses.
 */
export const FORMAT_ICONS = {
  league: { ios: 'list.number', android: 'leaderboard', web: 'leaderboard' },
  knockout: { ios: 'trophy.fill', android: 'emoji_events', web: 'emoji_events' },
  single: { ios: 'sportscourt.fill', android: 'sports_soccer', web: 'sports_soccer' },
} as const satisfies Record<string, ActionButtonIcon>;

export function FormatCard({
  title,
  body,
  art,
  icon,
  selected = false,
  onPress,
}: {
  title: string;
  body: string;
  art?: ReactNode;
  icon?: ActionButtonIcon;
  selected?: boolean;
  onPress?: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${body}`}
      accessibilityState={{ selected, disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: selected ? theme.backgroundSelected : theme.backgroundElement,
          borderColor: selected ? theme.primary : theme.border,
        },
        pressed && styles.pressed,
      ]}>
      <View style={styles.head}>
        {icon && (
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.emblem, { backgroundColor: selected ? theme.primary : theme.backgroundSelected }]}>
            <SymbolView name={icon} size={24} weight="semibold" tintColor={selected ? theme.onPrimary : theme.primary} />
          </View>
        )}
        <View style={styles.copy}>
          <ThemedText type="subtitle" style={styles.title}>{title}</ThemedText>
          <ThemedText themeColor="textSecondary">{body}</ThemedText>
        </View>
        {onPress && <ThemedText type="section" themeColor="primary">›</ThemedText>}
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

const SAMPLE_TABLE = [
  { squad: 'Riverside FC', played: 3, won: 2, drawn: 1, lost: 0, points: 7 },
  { squad: 'Monday 5v5', played: 3, won: 2, drawn: 0, lost: 1, points: 6 },
  { squad: 'Knollcrest', played: 3, won: 1, drawn: 1, lost: 1, points: 4 },
] as const;

export function LeagueArt() {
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
      {SAMPLE_TABLE.map((row, index) => (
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

export function KnockoutArt() {
  return (
    <View style={styles.bracket}>
      <View style={styles.round}>
        <ThemedText type="small" themeColor="textSecondary">Semi-finals</ThemedText>
        <SampleTie home="Riverside FC" away="Monday 5v5" score={['2', '1']} winner="home" />
        <SampleTie home="Knollcrest" away="Lakeshore" score={['1', '1']} winner="home" note="Knollcrest on pens" />
      </View>
      <View style={[styles.round, styles.finalRound]}>
        <ThemedText type="small" themeColor="textSecondary">Final</ThemedText>
        <SampleTie home="Riverside FC" away="Knollcrest" />
      </View>
    </View>
  );
}

function SampleTie({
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
  emblem: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  card: { gap: Spacing.compact, padding: Spacing.three, borderWidth: 1, borderRadius: Radius.lg },
  pressed: { opacity: 0.85 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  copy: { flex: 1, gap: Spacing.half },
  title: { fontSize: 24, lineHeight: 30 },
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
