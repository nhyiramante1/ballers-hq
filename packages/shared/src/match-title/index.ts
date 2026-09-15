/** The platform-neutral facts needed to name a match. */
export type TitledMatch = {
  squad: { name: string };
  awaySquad?: { name: string } | null;
  opponentName?: string | null;
  venue: { name: string };
};

/** Whether the venue remains the title rather than moving to supporting copy. */
export function venueIsMatchTitle(match: TitledMatch): boolean {
  return (match.awaySquad ?? null) === null && (match.opponentName ?? null) === null;
}

/**
 * The single structural naming rule shared by server composers and client presentation:
 * ordinary matches use the venue, while squad matches use both squads, home first.
 */
export function matchTitle(match: TitledMatch): string {
  if (venueIsMatchTitle(match)) return match.venue.name;
  return `${match.squad.name} vs ${match.awaySquad?.name ?? match.opponentName}`;
}
