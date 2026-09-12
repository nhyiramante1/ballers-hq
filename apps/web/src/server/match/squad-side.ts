import { and, eq, inArray, isNull } from "drizzle-orm";
import { squadMembers, squads } from "@campus-ball/db";
import {
  resolveSquadRosterSide,
  type SquadRosterSideState,
} from "@campus-ball/shared/match-rules";

import { ApiError } from "../errors";
import type { SquadMatchAuthority } from "./authority";
import type { DbLike } from "./repository";

export type SquadRosterMatch = {
  squadId: string;
  awaySquadId: string | null;
  awaySquadAcceptedAt: Date | null;
  awaySquadDeclinedAt: Date | null;
};

export function squadRosterSideState(match: SquadRosterMatch): SquadRosterSideState {
  return {
    homeSquadId: match.squadId,
    awaySquadId: match.awaySquadId,
    opponentStatus: match.awaySquadId === null
      ? null
      : match.awaySquadAcceptedAt !== null
        ? "accepted"
        : match.awaySquadDeclinedAt !== null
          ? "declined"
          : "pending",
  };
}

export async function activeMembershipSquadIds(
  db: DbLike,
  userId: string,
  match: SquadRosterMatch,
): Promise<string[]> {
  const sideIds = match.awaySquadId === null
    ? [match.squadId]
    : [match.squadId, match.awaySquadId];
  const rows = await db.select({ squadId: squadMembers.squadId })
    .from(squadMembers)
    .innerJoin(squads, eq(squads.id, squadMembers.squadId))
    .where(and(
      eq(squadMembers.userId, userId),
      inArray(squadMembers.squadId, sideIds),
      isNull(squads.archivedAt),
      isNull(squads.suspendedAt),
    ));
  return rows.map((row) => row.squadId);
}

export function controlledRosterSquadIds(
  match: SquadRosterMatch,
  authority: SquadMatchAuthority,
): string[] {
  return [
    ...(authority.controlsHome ? [match.squadId] : []),
    ...(authority.controlsAway && match.awaySquadId ? [match.awaySquadId] : []),
  ];
}

export function controlsRosterSide(
  match: SquadRosterMatch,
  authority: SquadMatchAuthority,
  squadId: string | null,
): boolean {
  if (match.awaySquadId === null) return authority.controlsHome;
  if (squadId === match.squadId) return authority.controlsHome;
  return squadId === match.awaySquadId && authority.controlsAway &&
    match.awaySquadAcceptedAt !== null;
}

export function resolveRosterSideOrThrow(args: {
  match: SquadRosterMatch;
  requestedSquadId?: string;
  availableSquadIds: readonly string[];
  unavailableCode?: "not_found" | "forbidden";
}): string | null {
  const resolution = resolveSquadRosterSide(
    squadRosterSideState(args.match),
    args.requestedSquadId,
    args.availableSquadIds,
  );
  if (resolution.ok) return resolution.squadId;
  if (resolution.reason === "closed") {
    throw new ApiError("rsvp_closed", "This squad match is not accepting roster changes");
  }
  if (resolution.reason === "unavailable") {
    throw new ApiError(args.unavailableCode ?? "forbidden", "No eligible squad side is available");
  }
  throw new ApiError(
    "validation_failed",
    resolution.reason === "ambiguous"
      ? "Choose which squad side this player represents"
      : "That squad side is not available for this match",
  );
}
