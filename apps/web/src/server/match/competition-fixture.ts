import { and, eq } from "drizzle-orm";
import { OPEN_MATCH_CAP_MIN } from "@campus-ball/shared/match-rules";
import { matchRoles, matches, venues } from "@campus-ball/db";
import type { CreateSquadMatchInput } from "@campus-ball/shared";

import { ApiError } from "../errors";
import { scheduledRatingRevealAt } from "../rating/service";
import { loadOrganizerFixtureSquads } from "./organizer-fixture";
import { recordEvent, type DbLike } from "./repository";

/** Server-only provenance supplied by the competition scheduler. */
export type CompetitionFixtureContext = {
  competitionId: string;
  round: number;
  homeResponse: { at: Date; by: string };
  awayResponse: { at: Date; by: string };
};

export type CompetitionFixtureEffect = {
  matchId: string;
  kickoffAt: Date;
  durationMin: number;
};

/**
 * Writes one competition fixture into the caller's transaction and performs no external
 * effects. The round scheduler calls this repeatedly while holding the competition lock, so
 * either every pairing and event commits or none do. QStash and push work belongs after commit.
 */
export async function insertCompetitionFixture(
  tx: DbLike,
  args: {
    id: string;
    input: CreateSquadMatchInput;
    organizerUserId: string;
    competition: CompetitionFixtureContext;
    title: string | null;
    notes: string | null;
    kickoffAt: Date;
  },
): Promise<CompetitionFixtureEffect> {
  if (args.input.asOrganizer !== true) {
    throw new ApiError("validation_failed", "A competition fixture requires a neutral organiser");
  }
  if (args.input.homeSquadId === args.input.awaySquadId) {
    throw new ApiError("squad_not_found", "Opponent squad not found");
  }
  const [venue] = await tx.select({ id: venues.id }).from(venues).where(and(
    eq(venues.id, args.input.venueId),
    eq(venues.isActive, true),
  ));
  if (!venue) throw new ApiError("validation_failed", "Venue is not available");

  const sideIds = [args.input.homeSquadId, args.input.awaySquadId].sort();
  const sides = await loadOrganizerFixtureSquads(tx, sideIds, args.organizerUserId);
  const home = sides.find((squad) => squad.id === args.input.homeSquadId);
  const away = sides.find((squad) => squad.id === args.input.awaySquadId);
  if (!home || !away) throw new ApiError("squad_not_found", "Opponent squad not found");

  await tx.insert(matches).values({
    id: args.id,
    slug: crypto.randomUUID().replaceAll("-", "").slice(0, 12),
    squadId: home.id,
    awaySquadId: away.id,
    hostId: args.organizerUserId,
    organizerUserId: args.organizerUserId,
    competitionId: args.competition.competitionId,
    competitionRound: args.competition.round,
    venueId: args.input.venueId,
    kickoffAt: args.kickoffAt,
    durationMin: OPEN_MATCH_CAP_MIN,
    minPlayers: 4,
    homeMinPlayers: 2,
    awayMinPlayers: 2,
    homeSharesLineup: true,
    awaySharesLineup: true,
    homeSquadAcceptedAt: args.competition.homeResponse.at,
    awaySquadAcceptedAt: args.competition.awayResponse.at,
    maxPlayers: args.input.maxPlayers,
    teamMode: "none",
    title: args.title,
    notes: args.notes,
    ratingsRevealAt: scheduledRatingRevealAt(args.kickoffAt, OPEN_MATCH_CAP_MIN),
    status: "filling",
  });
  if (args.input.requiredRoles.length > 0) {
    await tx.insert(matchRoles).values(
      [...new Set(args.input.requiredRoles)].map((kind) => ({ matchId: args.id, kind, isRequired: true })),
    );
  }
  await recordEvent(tx, { kind: "match.created", matchId: args.id, userId: args.organizerUserId });
  await recordEvent(tx, {
    kind: "match.opponent_invited",
    matchId: args.id,
    userId: args.organizerUserId,
    payload: { homeSquadId: home.id, awaySquadId: away.id },
  });
  await recordEvent(tx, {
    kind: "match.opponent_accepted",
    matchId: args.id,
    userId: args.competition.homeResponse.by,
    payload: { squadId: home.id, carriedFromCompetition: true },
  });
  await recordEvent(tx, {
    kind: "match.opponent_accepted",
    matchId: args.id,
    userId: args.competition.awayResponse.by,
    payload: { squadId: away.id, carriedFromCompetition: true },
  });
  await recordEvent(tx, { kind: "match.published", matchId: args.id, userId: args.organizerUserId });

  return { matchId: args.id, kickoffAt: args.kickoffAt, durationMin: OPEN_MATCH_CAP_MIN };
}
