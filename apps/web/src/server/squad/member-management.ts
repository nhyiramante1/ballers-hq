import {
  accounts,
  matchPlayers,
  matches,
  squadMembers,
  squads,
  type Db,
} from "@campus-ball/db";
import type { SquadMember, SquadRole } from "@campus-ball/shared";
import { and, asc, eq, gt, inArray, ne, sql } from "drizzle-orm";

import { ApiError } from "../errors";
import { recordRecruitRewardExit } from '../profile/recruiting';
import { createPlayerService } from "../player/service";

async function assertMembership(db: Db, squadId: string, userId: string) {
  const [membership] = await db.select({ role: squadMembers.role })
    .from(squadMembers)
    .where(and(eq(squadMembers.squadId, squadId), eq(squadMembers.userId, userId)));
  if (!membership) throw new ApiError("not_a_squad_member", "You are not in this squad");
  return membership;
}

/** The private maintenance roster. Any member can read it and invite from it. */
export async function listSquadMembers(
  db: Db,
  args: { squadId: string; viewerId: string },
): Promise<SquadMember[]> {
  await assertMembership(db, args.squadId, args.viewerId);
  const [players, roles] = await Promise.all([
    createPlayerService(db).list(args.squadId, args.viewerId),
    db.select({ userId: squadMembers.userId, role: squadMembers.role })
      .from(squadMembers)
      .where(and(
        eq(squadMembers.squadId, args.squadId),
        inArray(squadMembers.userId, db.select({ userId: accounts.userId }).from(accounts)),
      )),
  ]);
  const byUser = new Map(roles.map((row) => [row.userId, row.role]));
  return players.flatMap((player) => {
    const role = byUser.get(player.id);
    return role ? [{ player, role }] : [];
  });
}

/** Only the owner can grant or remove manager authority. */
export async function updateSquadMemberRole(
  db: Db,
  args: { squadId: string; actorId: string; userId: string; role: "manager" | "member" },
): Promise<SquadMember[]> {
  await db.transaction(async (tx) => {
    const [squad] = await tx.select({ createdBy: squads.createdBy }).from(squads)
      .where(eq(squads.id, args.squadId)).for("update");
    if (!squad) throw new ApiError("squad_not_found", "Squad not found");
    if (squad.createdBy !== args.actorId) {
      throw new ApiError("forbidden", "Only the squad owner can change managers");
    }
    if (args.userId === squad.createdBy) {
      throw new ApiError("validation_failed", "The squad owner cannot be demoted");
    }
    const changed = await tx.update(squadMembers).set({ role: args.role })
      .where(and(eq(squadMembers.squadId, args.squadId), eq(squadMembers.userId, args.userId)))
      .returning({ id: squadMembers.id });
    if (changed.length === 0) throw new ApiError("not_found", "Squad member not found");
  });
  return listSquadMembers(db, { squadId: args.squadId, viewerId: args.actorId });
}

/**
 * Removes an ordinary member. Managers may remove members; owners may also remove managers.
 * Finished rosters remain history. Future roster rows are removed and any saved formation is
 * cleared so the match reads as stale until its host regenerates it.
 */
export async function removeSquadMember(
  db: Db,
  args: { squadId: string; actorId: string; userId: string; now?: Date },
): Promise<SquadMember[]> {
  const now = args.now ?? new Date();
  await db.transaction(async (tx) => {
    const [squad] = await tx.select({ createdBy: squads.createdBy }).from(squads)
      .where(eq(squads.id, args.squadId)).for("update");
    if (!squad) throw new ApiError("squad_not_found", "Squad not found");
    const memberships = await tx.select({ userId: squadMembers.userId, role: squadMembers.role })
      .from(squadMembers)
      .where(and(
        eq(squadMembers.squadId, args.squadId),
        inArray(squadMembers.userId, [args.actorId, args.userId]),
      )).for("update");
    const actor = memberships.find((row) => row.userId === args.actorId);
    const target = memberships.find((row) => row.userId === args.userId);
    if (!actor) throw new ApiError("not_a_squad_member", "You are not in this squad");
    if (!target) throw new ApiError("not_found", "Squad member not found");
    const actorRole: SquadRole = squad.createdBy === args.actorId ? "owner" : actor.role;
    const targetRole: SquadRole = squad.createdBy === args.userId ? "owner" : target.role;
    if (targetRole === "owner") {
      throw new ApiError("validation_failed", "Transfer ownership before removing the owner");
    }
    if (actorRole === "member" || (actorRole === "manager" && targetRole !== "member")) {
      throw new ApiError("forbidden", "You cannot remove this squad member");
    }

    await tx.delete(squadMembers).where(and(
      eq(squadMembers.squadId, args.squadId),
      eq(squadMembers.userId, args.userId),
    ));
    await recordRecruitRewardExit(tx, args.userId, now);

    const activeMatches = await tx.select({
      id: matches.id,
      hostId: matches.hostId,
      generatedAt: matches.lineupGeneratedAt,
    }).from(matches).innerJoin(matchPlayers, and(
      eq(matchPlayers.matchId, matches.id),
      eq(matchPlayers.userId, args.userId),
    )).where(and(
      eq(matches.squadId, args.squadId),
      gt(matches.kickoffAt, now),
      inArray(matches.status, ["filling", "locked", "at_risk"]),
    ));

    const remainingIds = tx.select({ userId: squadMembers.userId }).from(squadMembers)
      .where(eq(squadMembers.squadId, args.squadId));
    for (const match of activeMatches) {
      if (match.hostId === args.userId) {
        const [successor] = await tx.select({ userId: matchPlayers.userId })
          .from(matchPlayers)
          .where(and(
            eq(matchPlayers.matchId, match.id),
            ne(matchPlayers.userId, args.userId),
            inArray(matchPlayers.userId, remainingIds),
            eq(matchPlayers.isVerified, true),
            inArray(matchPlayers.rsvp, ["in", "conditional"]),
          )).orderBy(asc(matchPlayers.rsvpAt)).limit(1);
        if (successor?.userId) {
          await tx.update(matches).set({ hostId: successor.userId }).where(eq(matches.id, match.id));
        } else {
          await tx.update(matches).set({ status: "cancelled", cancelledAt: now })
            .where(eq(matches.id, match.id));
        }
      }
      await tx.delete(matchPlayers).where(and(
        eq(matchPlayers.matchId, match.id),
        eq(matchPlayers.userId, args.userId),
      ));
      if (match.generatedAt !== null) {
        await tx.update(matchPlayers).set({ team: null, lineupPosition: null, lineupOrdinal: null })
          .where(eq(matchPlayers.matchId, match.id));
        await tx.update(matches).set({
          lineupRevision: sql`${matches.lineupRevision} + 1`,
          lineupUpdatedAt: now,
        }).where(eq(matches.id, match.id));
      }
    }
  });
  return listSquadMembers(db, { squadId: args.squadId, viewerId: args.actorId });
}
