import type { MatchPlayer, PlayerSummary } from '@campus-ball/shared/contract';
import { PlayerBadge } from './player-badge';

/** Optional field preserves old servers; explicit null means no achievement is displayed. */
export function achievementBadge(player: Pick<PlayerSummary, 'displayedBadge'> & Partial<Pick<PlayerSummary, 'isFoundingMember' | 'ogBadgeRevealedAt'>>) {
  return player.displayedBadge !== undefined ? player.displayedBadge
    : player.isFoundingMember && player.ogBadgeRevealedAt ? 'founder' : null;
}

export function AchievementBadge({ player, size = 'sm' }: {
  player: Pick<MatchPlayer, 'displayedBadge'> & Partial<Pick<PlayerSummary, 'isFoundingMember' | 'ogBadgeRevealedAt'>>;
  size?: 'xs' | 'sm' | 'md';
}) {
  const kind = achievementBadge(player);
  return kind ? <PlayerBadge kind={kind} size={size} /> : null;
}
