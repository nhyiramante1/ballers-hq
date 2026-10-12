import type { OffAppOpponentMatch } from '@campus-ball/shared/contract';
import { Pressable, StyleSheet, View } from 'react-native';

import { SquadCrestMark } from '@/components/squad/squad-crest';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function OffAppOpponentSuggestions({
  rows,
  onCallAgainst,
  onDifferentTeam,
}: {
  rows: readonly OffAppOpponentMatch[];
  onCallAgainst: (squad: OffAppOpponentMatch) => void;
  onDifferentTeam: () => void;
}) {
  const theme = useTheme();
  if (rows.length === 0) return null;

  return (
    <View style={[styles.panel, { borderColor: theme.primary, backgroundColor: theme.backgroundElement }]}>
      <ThemedText type="section">Did you mean the squad on the app?</ThemedText>
      {rows.map((squad) => (
        <Pressable
          key={squad.id}
          accessibilityRole="button"
          accessibilityLabel={`Call against ${squad.name} instead`}
          onPress={() => onCallAgainst(squad)}
          style={[styles.row, { borderColor: theme.border }]}
        >
          <SquadCrestMark name={squad.name} crest={squad.crest} size={36} />
          <View style={styles.copy}>
            <ThemedText>{squad.name}</ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">
              {squad.memberCount} {squad.memberCount === 1 ? 'member' : 'members'}
            </ThemedText>
            <ThemedText type="caption" themeColor="primary">Call against {squad.name} instead</ThemedText>
          </View>
        </Pressable>
      ))}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="No, a different team"
        onPress={onDifferentTeam}
        style={styles.dismiss}
      >
        <ThemedText type="caption" themeColor="textSecondary">No, a different team</ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: Spacing.one, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.compact },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderTopWidth: 1, paddingTop: Spacing.one },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  dismiss: { alignSelf: 'flex-start', paddingVertical: Spacing.one },
});
