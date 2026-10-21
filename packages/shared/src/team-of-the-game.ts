import { POSITION, type Position } from './types';
import type { MatchDetail, MatchPlayer } from './contract';
import { lineupSlots } from './lineup';
import type { FormDirection } from './day-ranking';

export type GameTeamRoster = Pick<MatchPlayer, 'id' | 'userId' | 'displayName' | 'lineupSlot' | 'preferredPositions' | 'jerseyNo' | 'team'>;
export type GameTeamPlayer<P extends GameTeamRoster = MatchPlayer> = { player: P; position: Position; score: number | null; formDirection?: FormDirection };
export type GameTeam<P extends GameTeamRoster = MatchPlayer> = { ratedCount: number; players: GameTeamPlayer<P>[]; rows: { position: Position; players: GameTeamPlayer<P>[] }[] };

/** The server's rank remains authoritative even when its score has been redacted. */
export function teamOfTheGame<P extends GameTeamRoster>(match: Pick<MatchDetail, 'status' | 'ratingsRevealedAt' | 'notPlayedAt' | 'attendanceUnrecorded' | 'dayRanking'> & { players: P[] }, now = Date.now()): GameTeam<P> | null {
  const reveal = Date.parse(match.ratingsRevealedAt ?? '');
  if (!['completed', 'settled'].includes(match.status) || match.notPlayedAt || match.attendanceUnrecorded
    || !Number.isFinite(reveal) || reveal > now) return null;
  const roster = new Map(match.players.map(player => [player.id, player]));
  const rated = (match.dayRanking ?? []).filter(row => row.rank !== null && roster.has(row.matchPlayerId))
    .sort((a, b) => a.rank! - b.rank! || a.displayName.localeCompare(b.displayName) || a.matchPlayerId.localeCompare(b.matchPlayerId));
  if (rated.length < 2) return null;
  const picked = rated.slice(0, Math.ceil(rated.length / 2));
  const counts: Record<Position, number> = { gk: 0, def: 0, mid: 0, fwd: 0 };
  const positions = picked.map(row => {
    const player = roster.get(row.matchPlayerId)!;
    const position = player.lineupSlot?.position ?? player.preferredPositions?.[0] ?? null;
    if (position) counts[position]++;
    return position;
  });
  const target = lineupSlots(picked.length, counts.gk > 0);
  const players = picked.map((row, index): GameTeamPlayer<P> => {
    // Keep every known played/preferred role. Only undeclared roles fill formation gaps.
    const position = positions[index] ?? (['def', 'mid', 'fwd'] as const).reduce((best, candidate) => {
      const deficit = (p: Position) => target.filter(slot => slot.position === p).length - counts[p];
      return deficit(candidate) > deficit(best) ? candidate : best;
    }, 'mid' as 'def' | 'mid' | 'fwd');
    if (!positions[index]) counts[position]++;
    return { player: { ...roster.get(row.matchPlayerId)!, displayName: row.displayName }, position,
      score: row.hidden ? null : row.score, formDirection: row.hidden || row.score === null ? null : row.formDirection ?? null };
  });
  // An adaptive formation follows the roles actually played, without inventing a keeper.
  // Split crowded lines into bands so even eleven forwards fit on a phone.
  const rows = [...POSITION].reverse().flatMap(position => {
    const line = players.filter(entry => entry.position === position);
    return Array.from({ length: Math.ceil(line.length / 3) }, (_, index) => ({ position, players: line.slice(index * 3, index * 3 + 3) }));
  });
  return { ratedCount: rated.length, players, rows };
}

/** One team's bands across the chosen surface, shared with the public poster. */
export function gameTeamPoints<P extends GameTeamRoster>(team: GameTeam<P>) {
  return team.rows.flatMap((row, index) => row.players.map((entry, column) => ({
    ...entry, xPercent: row.players.length === 1 ? 50 : 20 + column * 60 / (row.players.length - 1),
    yPercent: team.rows.length === 1 ? 50 : 14 + index * 72 / (team.rows.length - 1),
  })));
}
