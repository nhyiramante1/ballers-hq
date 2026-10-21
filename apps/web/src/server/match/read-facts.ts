import type { matches } from '@campus-ball/db';

/** Keep single-detail and list lifecycle inputs identical. */
export function matchReadFacts(match: typeof matches.$inferSelect) {
  return {
    publishedAt: match.status === "draft" ? null : match.createdAt,
    cancelledAt: match.cancelledAt,
    lockedAt: match.lockedAt,
    kickoffAt: match.kickoffAt,
    durationMin: match.durationMin,
    endedAt: match.endedAt,
    minPlayers: match.minPlayers,
    maxPlayers: match.maxPlayers,
    ratingsRevealedAt: match.ratingsRevealedAt,
    homeSquadId: match.squadId,
    awaySquadId: match.awaySquadId,
    awaySquadAcceptedAt: match.awaySquadAcceptedAt,
    homeMinPlayers: match.homeMinPlayers,
    awayMinPlayers: match.awayMinPlayers,
  };
}
