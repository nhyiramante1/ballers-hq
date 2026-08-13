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

/**
 * Rating split into the number and its qualifier.
 *
 * `ratingCopy` fuses them into "80 · provisional", which forces both to the same type
 * size. On the player card the number is the dominant object — it is what the whole
 * rating engine exists to produce — and "provisional" is a footnote on it, so they
 * have to be renderable at different weights.
 */
export function ratingParts(
  player: Pick<PlayerSummary, 'rating' | 'isProvisional'>,
): { value: string | null; qualifier: string | null } {
  if (player.rating === null) return { value: null, qualifier: 'Rating hidden' };
  return {
    value: String(Math.round(player.rating)),
    qualifier: player.isProvisional ? 'Provisional' : null,
  };
}

const badgeLabels: Record<PlayerSummary['badge'], string> = {
  always: 'Always shows',
  usually: 'Usually shows',
  flaky: 'Sometimes misses',
  new: 'New — no history yet',
};

export function badgeLabel(badge: PlayerSummary['badge']): string {
  return badgeLabels[badge];
}

/**
 * Groups the squad by reliability rather than listing it flat.
 *
 * Reliability is the squad screen's actual subject — it is how you decide whether a
 * count of ten means ten. As a trailing chip on every row it reads as decoration; as
 * the structure of the list it answers "who can I count on" at a glance.
 *
 * Empty tiers are dropped so a squad with nobody flaky does not advertise the absence.
 */
export function groupPlayersByBadge(
  players: PlayerSummary[],
): Array<{ badge: PlayerSummary['badge']; label: string; players: PlayerSummary[] }> {
  const order: PlayerSummary['badge'][] = ['always', 'usually', 'flaky', 'new'];
  return order
    .map((badge) => ({
      badge,
      label: badgeLabels[badge],
      players: sortPlayers(players.filter((player) => player.badge === badge)),
    }))
    .filter((group) => group.players.length > 0);
}

/**
 * One line for the top of the squad screen. Counts the players you can actually rely
 * on rather than just the headcount, which is the same distinction the match screens
 * make between "confirmed" and "likely".
 */
export function squadSummary(players: PlayerSummary[]): string {
  if (players.length === 0) return 'No players yet';
  const dependable = players.filter((player) => player.badge === 'always').length;
  const noun = players.length === 1 ? 'player' : 'players';
  return `${players.length} ${noun} · ${dependable} always show`;
}

export function punctualityCopy(minutes: number | null): string {
  if (minutes === null) return 'No timing history';
  const rounded = Math.round(Math.abs(minutes));
  if (minutes < 0) return rounded === 0 ? 'Usually on time' : `Usually ${rounded} min early`;
  if (minutes > 0) return `Usually ${rounded} min late`;
  return 'Usually on time';
}
