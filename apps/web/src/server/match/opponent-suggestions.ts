import { accounts, matches, squadMembers, squads, type Db } from "@campus-ball/db";
import type { OffAppOpponentMatch, SquadOpponentSuggestion, SquadSearchResult } from "@campus-ball/shared";
import {
  matchOffAppOpponentName,
  rankSquadOpponentSuggestions,
  squadCrest,
  type SquadOpponentHistory,
} from "@campus-ball/shared/squad";
import { and, eq, isNotNull, isNull, ne, or, sql } from "drizzle-orm";

/** Two bounded set queries: eligible discovery plus aggregated verified history. */
export async function suggestSquadOpponents(
  db: Db,
  homeSquadId: string,
  now: Date,
): Promise<SquadOpponentSuggestion[]> {
  const eligible = await eligibleSquadOpponents(db, homeSquadId);
  const opponentId = sql<string>`case
    when ${matches.squadId} = ${homeSquadId} then ${matches.awaySquadId}
    else ${matches.squadId}
  end`;
  const scheduledEnd = sql<Date>`${matches.kickoffAt} + (${matches.durationMin} * interval '1 minute')`;
  const historyRows = await db
    .select({
      opponentId,
      latestEndedAt: sql<string>`max(${scheduledEnd})`,
      matchupCount: sql<number>`count(*)::int`,
    })
    .from(matches)
    .where(and(
      or(eq(matches.squadId, homeSquadId), eq(matches.awaySquadId, homeSquadId)),
      isNotNull(matches.awaySquadId),
      isNotNull(matches.awaySquadAcceptedAt),
      isNull(matches.cancelledAt),
      sql`${scheduledEnd} <= ${now.toISOString()}::timestamptz`,
    ))
    .groupBy(matches.squadId, matches.awaySquadId);

  const history: SquadOpponentHistory[] = historyRows.flatMap((row) =>
    row.opponentId === null ? [] : [{
      opponentId: row.opponentId,
      latestEndedAt: new Date(row.latestEndedAt).toISOString(),
      matchupCount: row.matchupCount,
    }]);
  return rankSquadOpponentSuggestions(eligible, history);
}

async function eligibleSquadOpponents(db: Db, homeSquadId: string): Promise<SquadSearchResult[]> {
  const memberCounts = db
    .select({
      squadId: squadMembers.squadId,
      value: sql<number>`count(distinct ${squadMembers.id})::int`.as("member_count"),
    })
    .from(squadMembers)
    .innerJoin(accounts, eq(accounts.userId, squadMembers.userId))
    .groupBy(squadMembers.squadId)
    .as("suggestion_member_counts");

  const eligibleRows = await db
    .select({
      id: squads.id,
      name: squads.name,
      handle: squads.normalizedHandle,
      crest: squads.crest,
      crestPrimary: squads.crestPrimary,
      crestSecondary: squads.crestSecondary,
      memberCount: sql<number>`coalesce(${memberCounts.value}, 0)::int`,
    })
    .from(squads)
    .leftJoin(memberCounts, eq(memberCounts.squadId, squads.id))
    .where(and(
      ne(squads.id, homeSquadId),
      eq(squads.visibility, "public"),
      isNull(squads.archivedAt),
      isNull(squads.suspendedAt),
    ));

  return eligibleRows.map((row) => ({
    id: row.id,
    name: row.name,
    handle: row.handle,
    crest: squadCrest(row.crest, row.crestPrimary, row.crestSecondary),
    memberCount: row.memberCount,
  }));
}

export async function matchOffAppOpponentSuggestions(
  db: Db,
  homeSquadId: string,
  opponentName: string,
): Promise<OffAppOpponentMatch[]> {
  return matchOffAppOpponentName(await eligibleSquadOpponents(db, homeSquadId), opponentName);
}
