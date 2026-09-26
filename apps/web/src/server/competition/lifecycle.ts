import { and, eq, isNotNull, isNull, or } from "drizzle-orm";
import { matches } from "@campus-ball/db";

import type { DbLike } from "../match/repository";

/** Cancel future competition work while preserving every played result row. */
export async function cancelUnplayedCompetitionFixtures(
  tx: DbLike,
  squadId: string,
  now: Date,
): Promise<void> {
  await tx.update(matches).set({
    status: "cancelled",
    cancelledAt: now,
    updatedAt: now,
  }).where(and(
    isNotNull(matches.competitionId),
    or(eq(matches.squadId, squadId), eq(matches.awaySquadId, squadId)),
    isNull(matches.cancelledAt),
    // A reported result proves the fixture was played, even before it becomes counted.
    eq(matches.resultRevision, 0),
  ));
}
