import { and, eq, inArray, isNull } from "drizzle-orm";
import { competitionEntries, competitions, matches } from "@campus-ball/db";

import type { DbLike } from "../match/repository";

/** Cancel future competition work while preserving every played result row. */
export async function cancelUnplayedCompetitionFixtures(
  tx: DbLike,
  squadId: string,
  now: Date,
): Promise<void> {
  const affected = await tx.select({ id: competitions.id })
    .from(competitions)
    .innerJoin(competitionEntries, eq(competitionEntries.competitionId, competitions.id))
    .where(and(
      eq(competitionEntries.squadId, squadId),
      isNull(competitionEntries.declinedAt),
      isNull(competitions.finishedAt),
      isNull(competitions.cancelledAt),
    ));
  const competitionIds = [...new Set(affected.map(({ id }) => id))];
  if (competitionIds.length === 0) return;

  await tx.update(matches).set({
    status: "cancelled",
    cancelledAt: now,
    updatedAt: now,
  }).where(and(
    inArray(matches.competitionId, competitionIds),
    isNull(matches.cancelledAt),
    // A reported result proves the fixture was played, even before it becomes counted.
    eq(matches.resultRevision, 0),
  ));
  await tx.update(competitions).set({
    status: "cancelled",
    cancelledAt: now,
  }).where(and(
    inArray(competitions.id, competitionIds),
    isNull(competitions.finishedAt),
    isNull(competitions.cancelledAt),
  ));
}
