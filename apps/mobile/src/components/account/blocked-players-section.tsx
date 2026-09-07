import type { UserBlock } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type BlockedPlayersSectionProps = {
  blocks: readonly UserBlock[];
  loading: boolean;
  pendingUserId: string | null;
  error: string | null;
  onUnblock: (block: UserBlock) => void;
};

/** A discoverable block-management surface; identity comes from the block record itself. */
export function BlockedPlayersSection({
  blocks,
  loading,
  pendingUserId,
  error,
  onUnblock,
}: BlockedPlayersSectionProps) {
  const theme = useTheme();

  return (
    <View style={styles.section}>
      <ThemedText type="caption" themeColor="primary">BLOCKED PLAYERS</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Direct invites and notifications stay stopped until you unblock someone.
      </ThemedText>

      {loading && <ThemedText themeColor="textSecondary">Loading blocked players…</ThemedText>}
      {!loading && blocks.length === 0 && (
        <ThemedText themeColor="textSecondary">You have not blocked anyone.</ThemedText>
      )}

      {blocks.map((block) => (
        <View
          key={block.blockedUserId}
          accessibilityLabel={`Blocked player ${block.displayName}`}
          style={[styles.row, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}
        >
          <ThemedText type="section" style={styles.name}>{block.displayName}</ThemedText>
          <ActionButton
            label={pendingUserId === block.blockedUserId ? 'Unblocking…' : 'Unblock'}
            accessibilityLabel={`Unblock ${block.displayName}`}
            tone="secondary"
            disabled={pendingUserId !== null}
            onPress={() => onUnblock(block)}
            style={styles.action}
          />
        </View>
      ))}

      {error && (
        <ThemedText accessibilityRole="alert" type="small" themeColor="warning">
          {error}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.one, marginTop: Spacing.two },
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.two,
  },
  name: { flex: 1 },
  action: { minWidth: 112 },
});
