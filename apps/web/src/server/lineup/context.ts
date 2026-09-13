import { and, eq } from "drizzle-orm";
import { matchPlayers, matches } from "@campus-ball/db";
import { resolveSquadLineupContext } from "@campus-ball/shared/squad";
import { ApiError } from "../errors";
import { loadSquadMatchAuthority } from "../match/authority";
import { activeMembershipSquadIds } from "../match/squad-side";
import type { DbLike } from "../match/repository";

/** Live operation-specific authority; neither preferences nor roster identity grant writes. */
export async function lineupContext(db: DbLike, match: typeof matches.$inferSelect,
  userId: string, operation: "read" | "write" | "preference", requestedSquadId?: string,
  now = new Date(),
) {
  if (!match.awaySquadId) {
    if (requestedSquadId !== undefined) throw new ApiError("forbidden", "No squad-match side is available");
    return { viewerSquadId: null, selectionNeeded: false };
  }
  const authority = await loadSquadMatchAuthority(db, match, userId, now);
  const members = await activeMembershipSquadIds(db, userId, match);
  const [roster] = await db.select({ squadId: matchPlayers.squadId }).from(matchPlayers)
    .where(and(eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, userId)));
  const controlled = [
    ...(authority.controlsHome ? [match.squadId] : []),
    ...(authority.controlsAway && (operation === "read" || match.awaySquadAcceptedAt !== null)
      ? [match.awaySquadId] : []),
  ];
  const resolution = resolveSquadLineupContext({
    homeSquadId: match.squadId, awaySquadId: match.awaySquadId,
    rosterSquadId: roster?.squadId ?? null,
    activeMemberSquadIds: members.filter(id => id === match.squadId || match.awaySquadAcceptedAt !== null),
    controlledSquadIds: controlled, operation, requestedSquadId,
  });
  if (!resolution.ok) throw new ApiError("forbidden", resolution.reason === "selection_required"
    ? "Choose the squad side you represent" : "That squad side is not available to you");
  return { viewerSquadId: resolution.viewerSquadId, selectionNeeded: resolution.selectionNeeded };
}
