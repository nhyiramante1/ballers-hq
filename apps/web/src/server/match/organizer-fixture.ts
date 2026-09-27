import { and, asc, eq, inArray } from "drizzle-orm";
import { squadMembers, squads } from "@campus-ball/db";

import { ApiError } from "../errors";
import type { DbLike } from "./repository";

/**
 * The shared admission boundary for every neutral-organiser fixture.
 *
 * A competition invitation is allowed only where the existing organiser-fixture
 * path is allowed: every squad is public and active, and the organiser belongs to
 * none of them. Keeping that decision here prevents competition creation from
 * quietly becoming a more privileged way to invite a squad.
 */
export async function loadOrganizerFixtureSquads(
  tx: DbLike,
  squadIds: readonly string[],
  organizerUserId: string,
): Promise<(typeof squads.$inferSelect)[]> {
  const orderedIds = [...new Set(squadIds)].sort();
  if (orderedIds.length !== squadIds.length) {
    throw new ApiError("validation_failed", "Choose each squad once");
  }

  const rows = await tx.select().from(squads)
    .where(inArray(squads.id, orderedIds))
    .orderBy(asc(squads.id))
    .for("update");
  if (rows.length !== orderedIds.length || rows.some((squad) =>
    squad.archivedAt !== null || squad.suspendedAt !== null || squad.visibility !== "public"
  )) {
    throw new ApiError("squad_not_found", "Squad not found");
  }

  const [membership] = await tx.select({ squadId: squadMembers.squadId })
    .from(squadMembers)
    .where(and(
      inArray(squadMembers.squadId, orderedIds),
      eq(squadMembers.userId, organizerUserId),
    ))
    .limit(1);
  if (membership) {
    throw new ApiError("validation_failed", "An organiser cannot belong to an invited squad");
  }
  return rows;
}
