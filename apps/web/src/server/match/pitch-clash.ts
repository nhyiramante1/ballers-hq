import { and, asc, eq, inArray, lt, ne, sql } from "drizzle-orm";
import { matchPlayers, matches, squadMembers, squads, venues, type Db } from "@campus-ball/db";
import type { PitchClash, PitchClashInput } from "@campus-ball/shared";
import { matchTitle } from "@campus-ball/shared/match-title";
import { OPEN_MATCH_CAP_MIN } from "@campus-ball/shared/match-rules";

/**
 * Finds half-open time-window overlaps without turning the venue record into a booking system.
 * The caller receives facts only; saving the match remains unconditionally available.
 */
export async function findPitchClashes(
  db: Db,
  userId: string,
  input: PitchClashInput,
): Promise<PitchClash[]> {
  const proposedStart = new Date(input.kickoffAt);
  const proposedEnd = new Date(proposedStart.getTime() + OPEN_MATCH_CAP_MIN * 60_000);
  const rows = await db.select({
    id: matches.id,
    hostId: matches.hostId,
    squadId: matches.squadId,
    awaySquadId: matches.awaySquadId,
    awaySquadAcceptedAt: matches.awaySquadAcceptedAt,
    status: matches.status,
    title: matches.title,
    opponentName: matches.opponentName,
    kickoffAt: matches.kickoffAt,
    durationMin: matches.durationMin,
    venueName: venues.name,
  }).from(matches)
    .innerJoin(venues, eq(venues.id, matches.venueId))
    .where(and(
      eq(matches.venueId, input.venueId),
      ne(matches.status, "cancelled"),
      input.excludeMatchId === undefined ? undefined : ne(matches.id, input.excludeMatchId),
      lt(matches.kickoffAt, proposedEnd),
      sql`${matches.kickoffAt} + (${matches.durationMin} * interval '1 minute') > ${proposedStart}`,
    ))
    .orderBy(asc(matches.kickoffAt), asc(matches.id));
  if (rows.length === 0) return [];

  const [memberships, rosterRows] = await Promise.all([
    db.select({
      squadId: squadMembers.squadId,
      role: squadMembers.role,
      archivedAt: squads.archivedAt,
      suspendedAt: squads.suspendedAt,
    }).from(squadMembers)
      .innerJoin(squads, eq(squads.id, squadMembers.squadId))
      .where(eq(squadMembers.userId, userId)),
    db.select({ matchId: matchPlayers.matchId }).from(matchPlayers).where(and(
      eq(matchPlayers.userId, userId),
      inArray(matchPlayers.matchId, rows.map(row => row.id)),
    )),
  ]);
  const memberSquadIds = new Set(memberships.map(row => row.squadId));
  const controlledSquadIds = new Set(memberships
    .filter(row => (row.role === "owner" || row.role === "manager") &&
      row.archivedAt === null && row.suspendedAt === null)
    .map(row => row.squadId));
  const rosterMatchIds = new Set(rosterRows.map(row => row.matchId));
  const squadIds = [...new Set(rows.flatMap(row =>
    row.awaySquadId === null ? [row.squadId] : [row.squadId, row.awaySquadId]))];
  const squadRows = await db.select({ id: squads.id, name: squads.name, visibility: squads.visibility })
    .from(squads).where(inArray(squads.id, squadIds));
  const squadNames = new Map(squadRows.map(row => [row.id, row.name]));
  const publicSquadIds = new Set(squadRows.filter(row => row.visibility === "public").map(row => row.id));

  return rows.map(row => {
    const own = row.hostId === userId || rosterMatchIds.has(row.id) ||
      memberSquadIds.has(row.squadId) ||
      (row.awaySquadId !== null && (
        controlledSquadIds.has(row.awaySquadId) ||
        (row.awaySquadAcceptedAt !== null && memberSquadIds.has(row.awaySquadId))
      ));
    const homeName = squadNames.get(row.squadId);
    const awayName = row.awaySquadId === null ? null : squadNames.get(row.awaySquadId);
    /**
     * **Named only when the asker could already see it — reviewer, 2026-09-23.**
     *
     * This read `own || status !== "draft"`, which is a different claim: a match is reachable by
     * its slug once it leaves draft, but that takes a link somebody chose to share. This endpoint
     * volunteers the answer to anybody who proposes a time, so the same rule would let a stranger
     * walk a venue and a week and read off every squad's fixtures, private squads included.
     *
     * A public squad's fixture is already discoverable, so naming it costs nothing. Everything else
     * says only that the pitch is taken, which is all the nudge needs to do its job.
     */
    const mayName = own || (row.status !== "draft" && publicSquadIds.has(row.squadId));
    return {
      relation: own ? "own" : "other",
      title: mayName && homeName && (row.awaySquadId === null || awayName)
        ? matchTitle({
            title: row.title,
            squad: { name: homeName },
            awaySquad: awayName ? { name: awayName } : null,
            opponentName: row.opponentName,
            venue: { name: row.venueName },
          })
        : null,
    };
  });
}
