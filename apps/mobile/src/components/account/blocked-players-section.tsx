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

  /*
    **Styled as a settings group — account redesign, owner 2026-09-25.** Same card, hairline rows and
    grey title as `SettingsGroup`, written out here rather than composed from it so every message stays
    a plain text element this component's own tests can find.
  */
  return (
    <View style={styles.section}>
      <ThemedText type="caption" themeColor="textSecondary" style={styles.inset}>BLOCKED PLAYERS</ThemedText>
      <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
        {loading && <ThemedText themeColor="textSecondary" style={styles.cell}>Loading blocked players…</ThemedText>}
        {!loading && error === null && blocks.length === 0 && (
          <ThemedText themeColor="textSecondary" style={styles.cell}>You have not blocked anyone.</ThemedText>
        )}

        {blocks.map((block, index) => (
          <View
            key={block.blockedUserId}
            accessibilityLabel={`Blocked player ${block.displayName}`}
            style={[styles.row, index > 0 && [styles.ruled, { borderColor: theme.divider }]]}
          >
            <ThemedText style={styles.name} numberOfLines={1}>{block.displayName}</ThemedText>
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
      </View>
      <ThemedText type="small" themeColor="textSecondary" style={styles.inset}>
        Direct invites stay stopped until you unblock someone.
      </ThemedText>

      {error && (
        <ThemedText accessibilityRole="alert" type="small" themeColor="warning">
          {error}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.one },
  inset: { paddingHorizontal: Spacing.two },
  card: { borderWidth: 1, borderRadius: Radius.md, overflow: 'hidden' },
  cell: { paddingHorizontal: Spacing.two, paddingVertical: Spacing.compact },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  ruled: { borderTopWidth: StyleSheet.hairlineWidth },
  name: { flex: 1, minWidth: 0 },
  action: { minWidth: 112 },
});
