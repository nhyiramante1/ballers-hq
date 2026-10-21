import { and, eq, inArray, isNull } from "drizzle-orm";
import { squadMembers, squads } from "@campus-ball/db";
import type { DbLike } from "./repository";

export type SquadMatchAuthoritySubject = {
  hostId: string;
  organizerUserId?: string | null;
  squadId: string;
  awaySquadId: string | null;
  homeSquadAcceptedAt?: Date | null;
  homeSquadDeclinedAt?: Date | null;
  awaySquadAcceptedAt: Date | null;
  awaySquadDeclinedAt: Date | null;
  cancelledAt: Date | null;
  kickoffAt: Date;
  lockedAt: Date | null;
};

export type SquadMatchAuthority = {
  isOrganizer: boolean;
  controlsHome: boolean;
  controlsAway: boolean;
  /** Fixture-level writes such as details and cancellation. */
  canManageMatch: boolean;
  /** Side-owned writes. The organiser never inherits this capability. */
  canManageRoster: boolean;
  canRespondForHomeSquad: boolean;
  canRespondForAwaySquad: boolean;
  canConvertToInSquad: boolean;
};

/** Host succession never inherits the broader accepted-away match-control grant. */
export function canInitiateHostTransfer(
  match: Pick<SquadMatchAuthoritySubject, "hostId" | "awaySquadId" | "organizerUserId">,
  actorId: string,
  authority: Pick<SquadMatchAuthority, "controlsHome">,
): boolean {
  return match.organizerUserId == null &&
    (match.hostId === actorId || (match.awaySquadId !== null && authority.controlsHome));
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
  return squadMatchAuthority(match, userId, memberships, now);
}

/** Shared pure authority rule for single-match writes and the batched summary read. */
export function squadMatchAuthority(match: SquadMatchAuthoritySubject, userId: string,
  memberships: readonly { squadId: string; role: string }[], now: Date): SquadMatchAuthority {
  const controls = (squadId: string | null): boolean => {
    if (squadId === null) return false;
    const role = memberships.find((membership) => membership.squadId === squadId)?.role;
    return role === "owner" || role === "manager";
  };
  const isOrganizer = match.organizerUserId === userId;
  // A legacy host still controls home. Once an organiser holds the fixture, host identity
  // is fixture authority only and never grants a side.
  // Organiser identity is an absorbing exclusion for side authority. Joining either squad
  // later (and even becoming its manager) must not turn the neutral fixture officer into a
  // roster or response controller on the match they organise.
  const controlsHome = !isOrganizer && (
    (match.organizerUserId == null && match.hostId === userId) || controls(match.squadId)
  );
  const controlsAway = !isOrganizer && controls(match.awaySquadId);
  const homeAccepted = match.organizerUserId == null || match.homeSquadAcceptedAt != null;
  const awayAccepted = match.awaySquadAcceptedAt !== null;
  const homePending = match.organizerUserId != null &&
    match.homeSquadAcceptedAt == null && match.homeSquadDeclinedAt == null;
  const awayPending = match.awaySquadId !== null &&
    match.awaySquadAcceptedAt === null && match.awaySquadDeclinedAt === null;
  const awayDeclined = match.awaySquadDeclinedAt !== null;
  const invitationClosed = match.cancelledAt !== null || match.kickoffAt <= now;
  const bothAccepted = homeAccepted && awayAccepted;
  return {
    isOrganizer,
    controlsHome,
    controlsAway,
    canManageMatch: isOrganizer || (match.organizerUserId == null &&
      (controlsHome || (awayAccepted && controlsAway))),
    canManageRoster: match.organizerUserId == null
      ? controlsHome || (awayAccepted && controlsAway)
      : bothAccepted && (controlsHome || controlsAway),
    canRespondForHomeSquad: homePending && !invitationClosed && controlsHome,
    canRespondForAwaySquad: awayPending && !invitationClosed && controlsAway,
    canConvertToInSquad:
      match.organizerUserId == null && (awayPending || awayDeclined) &&
      !invitationClosed && match.lockedAt === null && controlsHome,
  };
}
