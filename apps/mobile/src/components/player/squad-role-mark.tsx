import type { SquadMember } from '@campus-ball/shared/contract';

import { PlayerBadge } from '@/components/player/player-badge';
import { ThemedText } from '@/components/themed-text';

export type VisibleSquadRole = SquadMember['role'];

/** The spoken role copied into an accessible roster row label. */
export function squadRoleLabel(role: VisibleSquadRole | undefined): string | null {
  if (role === 'owner') return 'squad owner';
  if (role === 'manager') return 'squad manager';
  return null;
}

/**
 * Role identity beside a player name.
 *
 * Managers use CV-110's shared badge primitive. Owners are deliberately written out rather
 * than borrowing the manager mark: ownership and delegated management are different powers,
 * and a second round badge would make them look like variants of the same job.
 */
export function SquadRoleMark({ role }: { role: VisibleSquadRole | undefined }) {
  if (role === 'manager') return <PlayerBadge kind="manager" size="md" />;
  if (role === 'owner') {
    return (
      <ThemedText type="caption" accessibilityLabel="Squad owner">
        OWNER
      </ThemedText>
    );
  }
  return null;
}
