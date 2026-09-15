/**
 * **Each squad's own count in the lock header — owner walk-through, 2026-09-15.**
 *
 * The header read "8 of 10 confirmed · 2 more to lock" on a squad match whose banner says "each squad
 * locks on its own number" — the total contradicted the rule directly above it, and a 9–1 split
 * looked closer to locking than a 4–4 one. A squad match now shows one row per squad, the reader's
 * own first, and the copy names whichever squad is short.
 */
export type SideLockRow = { squadId: string; name: string; confirmed: number; needed: number | null; isViewers: boolean };

export type SideLockProgress = { rows: SideLockRow[]; copy: string };

type Match = {
  squad: { id: string; name: string };
  awaySquad?: { id: string; name: string } | null;
  lockedAt: string | null;
  viewer: { viewerSquadId?: string | null };
  squadMatchSettings?: {
    homeMinPlayers: number; awayMinPlayers: number | null; homeConfirmed: number; awayConfirmed: number;
  } | null;
};

export function sideLockProgress(match: Match): SideLockProgress | null {
  const settings = match.squadMatchSettings ?? null;
  const away = match.awaySquad ?? null;
  if (settings === null || away === null) return null;
  const viewer = match.viewer.viewerSquadId ?? null;
  const home: SideLockRow = { squadId: match.squad.id, name: match.squad.name, confirmed: settings.homeConfirmed,
    needed: settings.homeMinPlayers, isViewers: viewer === match.squad.id };
  const other: SideLockRow = { squadId: away.id, name: away.name, confirmed: settings.awayConfirmed,
    needed: settings.awayMinPlayers, isViewers: viewer === away.id };
  const rows = other.isViewers ? [other, home] : [home, other];
  if (match.lockedAt !== null) return { rows, copy: 'Match locked' };
  if (other.needed === null) {
    return { rows, copy: other.isViewers ? 'Waiting for your answer' : `Waiting for ${away.name} to accept` };
  }
  const short = rows.filter((row) => row.needed !== null && row.confirmed < row.needed);
  if (short.length === 0) return { rows, copy: 'Both squads have their numbers · required roles still open' };
  const [first] = short;
  return {
    rows,
    copy: short.length === 2
      ? 'Both squads still need players'
      : `${first!.isViewers ? 'Your squad needs' : `${first!.name} needs`} ${first!.needed! - first!.confirmed} more`,
  };
}
