import { and, eq, inArray, isNull } from "drizzle-orm";
import { squadMembers, squads } from "@campus-ball/db";
import type { DbLike } from "./repository";

export type SquadMatchAuthoritySubject = {
  hostId: string;
  squadId: string;
  awaySquadId: string | null;
  awaySquadAcceptedAt: Date | null;
  awaySquadDeclinedAt: Date | null;
  cancelledAt: Date | null;
  kickoffAt: Date;
  lockedAt: Date | null;
};

export type SquadMatchAuthority = {
  controlsHome: boolean;
  controlsAway: boolean;
  canManageMatch: boolean;
  canRespondForAwaySquad: boolean;
  canConvertToInSquad: boolean;
};

/** Host succession never inherits the broader accepted-away match-control grant. */
export function canInitiateHostTransfer(
  match: Pick<SquadMatchAuthoritySubject, "hostId" | "awaySquadId">,
  actorId: string,
  authority: Pick<SquadMatchAuthority, "controlsHome">,
): boolean {
  return match.hostId === actorId || (match.awaySquadId !== null && authority.controlsHome);
}

/** One active-membership predicate feeds detail capabilities and every broad match write. */
export async function loadSquadMatchAuthority(
  db: DbLike,
  match: SquadMatchAuthoritySubject,
  userId: string,
  now = new Date(),
): Promise<SquadMatchAuthority> {
  const sideIds = match.awaySquadId === null
    ? [match.squadId]
    : [match.squadId, match.awaySquadId];
  const memberships = await db.select({ squadId: squadMembers.squadId, role: squadMembers.role })
    .from(squadMembers)
    .innerJoin(squads, eq(squads.id, squadMembers.squadId))
    .where(and(
      eq(squadMembers.userId, userId),
      inArray(squadMembers.squadId, sideIds),
      isNull(squads.archivedAt),
      isNull(squads.suspendedAt),
    ));
  const controls = (squadId: string | null): boolean => {
    if (squadId === null) return false;
    const role = memberships.find((membership) => membership.squadId === squadId)?.role;
    return role === "owner" || role === "manager";
  };
  const controlsHome = match.hostId === userId || controls(match.squadId);
  const controlsAway = controls(match.awaySquadId);
  const accepted = match.awaySquadAcceptedAt !== null;
  const pending = match.awaySquadId !== null &&
    match.awaySquadAcceptedAt === null && match.awaySquadDeclinedAt === null;
  const declined = match.awaySquadDeclinedAt !== null;
  const invitationClosed = match.cancelledAt !== null || match.kickoffAt <= now;
  return {
    controlsHome,
    controlsAway,
    canManageMatch: controlsHome || (accepted && controlsAway),
    canRespondForAwaySquad: pending && !invitationClosed && controlsAway,
    canConvertToInSquad:
      (pending || declined) && !invitationClosed && match.lockedAt === null && controlsHome,
  };
}
