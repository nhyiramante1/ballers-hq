import type { SquadSearchResult } from '@campus-ball/shared/contract';
import { Pressable, StyleSheet, View } from 'react-native';

import { SquadCrestMark } from '@/components/squad/squad-crest';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** One renderer for ranked suggestions and typed results so neither path loses safe discovery data. */
export function OpponentRows({
  rows,
  onSelect,
}: {
  rows: readonly SquadSearchResult[];
  onSelect: (squad: SquadSearchResult) => void;
}) {
  const theme = useTheme();
  return rows.map((squad) => (
    <Pressable
      key={squad.id}
      accessibilityRole="button"
      accessibilityLabel={`${squad.name}, ${squad.memberCount} ${squad.memberCount === 1 ? 'member' : 'members'}`}
      onPress={() => onSelect(squad)}
      style={[styles.row, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}
    >
      <View style={styles.content}>
        <SquadCrestMark name={squad.name} crest={squad.crest} size={36} />
        <View style={styles.copy}>
          <ThemedText>{squad.name}</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">
            {squad.memberCount} {squad.memberCount === 1 ? 'member' : 'members'}
          </ThemedText>
        </View>
      </View>
    </Pressable>
  ));
}

const styles = StyleSheet.create({
  row: {
    gap: 2,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.compact,
    paddingVertical: Spacing.two,
  },
  content: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  copy: { flex: 1, minWidth: 0, gap: 2 },
});
