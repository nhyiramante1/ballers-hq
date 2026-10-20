import type { MatchSummary, Squad } from '@campus-ball/shared/contract';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { MatchRowCompact } from '@/components/ui/match-row-compact';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function SquadWideContext({
  squad,
  next,
  memberCount,
  reliableCount,
}: {
  squad: Squad;
  next: MatchSummary | null;
  memberCount: number;
  reliableCount: number;
}) {
  const theme = useTheme();
  const cardStyle = [styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }];

  return (
    <View style={styles.column} accessibilityLabel="Squad context">
      <View style={cardStyle}>
        <ThemedText type="caption" themeColor="primary">NEXT MATCH</ThemedText>
        {next ? (
          <MatchRowCompact match={next} onPress={() => router.push(`/match/${next.id}` as never)} />
        ) : (
          <ThemedText themeColor="textSecondary">No upcoming matches for this squad.</ThemedText>
        )}
      </View>

      <View style={cardStyle} accessibilityLabel="Squad actions">
        <ThemedText type="caption" themeColor="primary">SQUAD ACTIONS</ThemedText>
        <ContextAction
          label="Invite players"
          detail="Share a link to bring somebody into this squad."
          onPress={() => router.push('/squad/invite' as never)}
        />
        <ContextAction
          label="Manage squad"
          detail="Change squad settings and member roles."
          onPress={() => router.push('/squad/manage' as never)}
        />
      </View>

      <View style={cardStyle} accessibilityLabel="Squad reliability summary">
        <ThemedText type="caption" themeColor="primary">RELIABILITY</ThemedText>
        <ThemedText type="section">
          {reliableCount === 0
            ? 'No regulars yet'
            : `${reliableCount} ${reliableCount === 1 ? 'player always shows' : 'players always show'}`}
        </ThemedText>
        <ThemedText themeColor="textSecondary">
          {`${memberCount} ${memberCount === 1 ? 'member' : 'members'} in ${squad.name}`}
        </ThemedText>
      </View>
    </View>
  );
}

function ContextAction({ label, detail, onPress }: { label: string; detail: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        { borderColor: theme.border },
        pressed && styles.pressed,
      ]}>
      <View style={styles.actionCopy}>
        <ThemedText type="smallBold">{label}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">{detail}</ThemedText>
      </View>
      <ThemedText type="section" themeColor="primary">›</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  column: { gap: Spacing.three },
  card: { gap: Spacing.two, borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.three },
  action: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderTopWidth: 1,
    paddingTop: Spacing.two,
  },
  actionCopy: { flex: 1, minWidth: 0, gap: Spacing.half },
  pressed: { opacity: 0.78 },
});
