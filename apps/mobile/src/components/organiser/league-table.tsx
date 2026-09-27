import type { LeagueTableRow, SquadCrestChoice } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { SquadCrestMark } from '@/components/squad/squad-crest';

const COLUMNS = [
  { key: 'played', label: 'P', name: 'played' },
  { key: 'won', label: 'W', name: 'won' },
  { key: 'drawn', label: 'D', name: 'drawn' },
  { key: 'lost', label: 'L', name: 'lost' },
  { key: 'goalDifference', label: 'GD', name: 'goal difference' },
] as const;

/**
 * **The league table — owner, 2026-09-26: "represent the points in the league format".**
 *
 * The server's rows, drawn as they come: position, squad, played, won, drawn, lost, goal difference
 * and points (3 for a win, 1 for a draw). Equal rows share a position, which the server already
 * decided; this only draws it. Each row reads as one sentence to a screen reader.
 */
export function LeagueTable({ rows, crestFor }: {
  rows: readonly LeagueTableRow[];
  /** L4: each squad's crest (C4), drawn beside its name; initials when null. */
  crestFor?: (squadId: string) => SquadCrestChoice | null;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.table, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <ThemedText type="small" themeColor="textSecondary" style={styles.position}>#</ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.squad}>Squad</ThemedText>
        {COLUMNS.map((column) => (
          <ThemedText key={column.key} type="small" themeColor="textSecondary" style={styles.number}>{column.label}</ThemedText>
        ))}
        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.points}>Pts</ThemedText>
      </View>
      {rows.map((row) => (
        <View
          key={row.squadId}
          accessible
          accessibilityLabel={`${ordinal(row.position)}, ${row.squadName}, ${row.points} points: ${
            COLUMNS.map((column) => `${row[column.key]} ${column.name}`).join(', ')}`}
          style={[styles.row, styles.rule, { borderTopColor: theme.divider }]}>
          <ThemedText type="smallBold" style={styles.position}>{row.position}</ThemedText>
          <View style={styles.squad}>
            <SquadCrestMark name={row.squadName} crest={crestFor?.(row.squadId) ?? null} size={22} />
            {/* Two lines, not an ellipsis — "Northgate Athle…" was the owner's note. */}
            <ThemedText type="small" numberOfLines={2} style={styles.squadName}>{row.squadName}</ThemedText>
          </View>
          {COLUMNS.map((column) => (
            <ThemedText key={column.key} type="small" style={styles.number}>
              {column.key === 'goalDifference' && row.goalDifference > 0 ? `+${row.goalDifference}` : row[column.key]}
            </ThemedText>
          ))}
          <ThemedText type="smallBold" style={[styles.points, row.position === 1 && { color: theme.primary }]}>
            {row.points}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

function ordinal(position: number): string {
  const tens = position % 100;
  if (tens >= 11 && tens <= 13) return `${position}th`;
  return `${position}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[position % 10] ?? 'th'}`;
}

const styles = StyleSheet.create({
  table: { borderWidth: 1, borderRadius: Radius.lg, paddingHorizontal: Spacing.compact, paddingVertical: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 36 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth },
  position: { width: 22 },
  squad: { flex: 1, paddingRight: Spacing.one, flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  squadName: { flexShrink: 1, fontSize: 13, lineHeight: 16 },
  number: { width: 28, textAlign: 'right' },
  points: { width: 34, textAlign: 'right' },
});
