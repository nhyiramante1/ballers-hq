import type { PlayerSummary } from '@campus-ball/shared/contract';

const badgeOrder: Record<PlayerSummary['badge'], number> = {
  always: 0,
  usually: 1,
  flaky: 2,
  new: 3,
};

export function sortPlayers(players: PlayerSummary[]): PlayerSummary[] {
  return [...players].sort((a, b) =>
    badgeOrder[a.badge] - badgeOrder[b.badge] || a.displayName.localeCompare(b.displayName),
  );
}

export function ratingCopy(player: Pick<PlayerSummary, 'rating' | 'isProvisional'>): string {
  if (player.rating === null) return 'Rating hidden';
  return `${Math.round(player.rating)}${player.isProvisional ? ' · provisional' : ''}`;
}

export function showRateCopy(rate: number | null): string {
  return rate === null ? 'New' : `${Math.round(rate * 100)}% show rate`;
}

export function punctualityCopy(minutes: number | null): string {
  if (minutes === null) return 'No timing history';
  const rounded = Math.round(Math.abs(minutes));
  if (minutes < 0) return rounded === 0 ? 'Usually on time' : `Usually ${rounded} min early`;
  if (minutes > 0) return `Usually ${rounded} min late`;
  return 'Usually on time';
}
