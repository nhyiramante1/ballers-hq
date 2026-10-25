import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { squadCrest } from "@campus-ball/shared/squad";
import {
  accounts,
  profiles,
  squadInvitations,
  squadMembers,
  squads,
  users,
  type Db,
} from "@campus-ball/db";
import type { SquadInvitation, SquadPendingInvitation } from "@campus-ball/shared/contract";
import { ApiError } from "../errors";
import { assertDirectInteractionAllowed } from "../moderation/service";
import { joinSquadMembership, squadJoinNotice, type SquadJoinNotice } from "./membership";
import { retryPostgresDeadlock } from '../account/delete';

/**
 * Squad invitations — CV-77.
 *
 * **Accepted rather than applied**, by the owner's decision: squad membership is a visibility
 * grant, so adding somebody without their agreement would put their name on a roster and their
 * squad's matches in your app. Finding a squad and joining it is your choice; being put in one is
 * also your choice.
 *
 * **This table never grants visibility on its own.** Accepting writes a `squad_members` row
 * through `joinSquadMembership`, the same path `joinSquad` uses, so membership stays the single
 * source of truth for "is in the squad" and no reader of `squad_members` has to learn about
 * invitations. That is the whole reason a separate table was chosen over a status column.
 */

/** Only a member may invite. A squad is not a mailing list somebody outside it can add people to. */
export async function inviteToSquad(
  db: Db,
  args: { squadId: string; inviterId: string; inviteeId: string },
): Promise<void> {
  return db.transaction(async (tx) => {
    // Give missing/archived squads their contract errors before the invitation insert reaches
    // its FK. This observation is revalidated under a lock after the invitation is held.
    const [observedSquad] = await tx
      .select({ id: squads.id, archivedAt: squads.archivedAt, suspendedAt: squads.suspendedAt })
      .from(squads)
      .where(eq(squads.id, args.squadId));
    if (!observedSquad) throw new ApiError("squad_not_found", "Squad not found");
    if (observedSquad.suspendedAt !== null) throw new ApiError("squad_not_found", "Squad not found");
    if (observedSquad.archivedAt !== null) {
      throw new ApiError("squad_archived", "This squad has been archived");
    }

    /**
     * Lock the live identity while creating the request. Account deletion locks this same user
     * before it removes the OAuth account and closes pending invitations. Without this lock, an
     * inviter could observe the account, pause, and insert a new pending row after deletion's
     * cleanup statement had already run.
     */
    const [invitee] = await tx.select({ id: users.id }).from(users)
      .innerJoin(accounts, eq(accounts.userId, users.id))
      .where(eq(users.id, args.inviteeId))
      .for("update");
    if (!invitee) throw new ApiError("not_found", "Player not found");
    await assertDirectInteractionAllowed(tx, args.inviterId, args.inviteeId);

    /**
     * **Re-inviting somebody who declined replaces the old row rather than adding one.** The
     * unique index makes a second insert impossible, so without this an invitation could never
     * be renewed after a no — and a decline is an answer to one request, not a permanent bar.
     */
    await tx.insert(squadInvitations)
      .values({
        squadId: args.squadId,
        inviteeId: args.inviteeId,
        invitedBy: args.inviterId,
        status: "pending",
      })
      .onConflictDoUpdate({
        target: [squadInvitations.squadId, squadInvitations.inviteeId],
        set: { status: "pending", invitedBy: args.inviterId, respondedAt: null },
      });

    /**
     * Acceptance locks invitation then squad. Re-invitation must use the same order or the two
     * operations can deadlock while each holds the row the other needs. The upsert above holds
     * the invitation; this second read now serialises archiving and rolls the upsert back if a
     * last-member departure won first.
     */
    const [lockedSquad] = await tx
      .select({ id: squads.id, archivedAt: squads.archivedAt, suspendedAt: squads.suspendedAt })
      .from(squads)
      .where(eq(squads.id, args.squadId))
      .for("update");
    if (!lockedSquad) throw new ApiError("squad_not_found", "Squad not found");
    if (lockedSquad.suspendedAt !== null) throw new ApiError("squad_not_found", "Squad not found");
    if (lockedSquad.archivedAt !== null) {
      throw new ApiError("squad_archived", "This squad has been archived");
    }

    const [inviterMembership] = await tx.select({ userId: squadMembers.userId })
      .from(squadMembers)
      .where(and(eq(squadMembers.squadId, args.squadId), eq(squadMembers.userId, args.inviterId)));
    if (!inviterMembership) {
      throw new ApiError("not_a_squad_member", "You are not in this squad");
    }

    const [existingMembership] = await tx.select({ userId: squadMembers.userId })
      .from(squadMembers)
      .where(and(eq(squadMembers.squadId, args.squadId), eq(squadMembers.userId, args.inviteeId)));
    /**
     * **Already a member is a refusal, not a no-op.** Silently succeeding would leave the
     * inviter believing an invitation is outstanding, and the invitee would never see one —
     * which reads as the feature being broken rather than as the request being unnecessary.
     */
    if (existingMembership) {
      throw new ApiError("validation_failed", "They are already in this squad");
    }
  });
}

/** The invitations waiting on you. Never anybody else's — the route is viewer-scoped. */
export async function listMyInvitations(db: Db, userId: string): Promise<SquadInvitation[]> {
  const rows = await db
    .select({
      id: squadInvitations.id,
      createdAt: squadInvitations.createdAt,
      squadId: squads.id,
      squadName: squads.name,
      squadHandle: squads.normalizedHandle,
      squadCrestId: squads.crest,
      squadCrestPrimary: squads.crestPrimary,
      squadCrestSecondary: squads.crestSecondary,
      invitedByName: users.name,
      memberCount: sql<number>`(
        select count(*)::int from ${squadMembers}
        where ${squadMembers.squadId} = ${squads.id}
          and exists (
            select 1 from ${accounts} where ${accounts.userId} = ${squadMembers.userId}
          )
      )`,
    })
    .from(squadInvitations)
    .innerJoin(squads, eq(squads.id, squadInvitations.squadId))
    .innerJoin(users, eq(users.id, squadInvitations.invitedBy))
    .where(and(
      eq(squadInvitations.inviteeId, userId),
      eq(squadInvitations.status, "pending"),
      isNull(squads.archivedAt),
      isNull(squads.suspendedAt),
    ))
    .orderBy(desc(squadInvitations.createdAt));

  return rows.map((row) => ({
    id: row.id,
    squad: {
      id: row.squadId,
      crest: squadCrest(row.squadCrestId, row.squadCrestPrimary, row.squadCrestSecondary),
      name: row.squadName,
      handle: row.squadHandle,
      memberCount: row.memberCount,
    },
    invitedByName: row.invitedByName,
    createdAt: row.createdAt.toISOString(),
  }));
}

/** Pending invitations sent by one squad, visible to every current member of that squad. */
export async function listSquadPendingInvitations(
  db: Db,
  args: { squadId: string; viewerId: string },
): Promise<SquadPendingInvitation[]> {
  const [squad] = await db.select({
    id: squads.id,
    archivedAt: squads.archivedAt,
    suspendedAt: squads.suspendedAt,
  })
    .from(squads)
    .where(eq(squads.id, args.squadId));
  if (!squad) throw new ApiError("squad_not_found", "Squad not found");
  if (squad.suspendedAt !== null) throw new ApiError("squad_not_found", "Squad not found");
  if (squad.archivedAt !== null) throw new ApiError("squad_archived", "This squad has been archived");

  const [membership] = await db.select({ id: squadMembers.id })
    .from(squadMembers)
    .where(and(
      eq(squadMembers.squadId, args.squadId),
      eq(squadMembers.userId, args.viewerId),
    ));
  if (!membership) throw new ApiError("not_a_squad_member", "You are not in this squad");

  const rows = await db.select({
    id: squadInvitations.id,
    inviteeId: users.id,
    displayName: profiles.displayName,
    accountName: users.name,
    avatarUrl: users.image,
    createdAt: squadInvitations.createdAt,
  })
    .from(squadInvitations)
    .innerJoin(users, eq(users.id, squadInvitations.inviteeId))
    .innerJoin(accounts, eq(accounts.userId, users.id))
    .leftJoin(profiles, eq(profiles.userId, users.id))
    .where(and(
      eq(squadInvitations.squadId, args.squadId),
      eq(squadInvitations.status, "pending"),
      isNull(profiles.suspendedAt),
    ))
    .orderBy(desc(squadInvitations.createdAt));

  return rows.map((row) => ({
    id: row.id,
    invitee: {
      id: row.inviteeId,
      displayName: row.displayName ?? row.accountName ?? "Player",
      avatarUrl: row.avatarUrl,
    },
    createdAt: row.createdAt.toISOString(),
  }));
}

/**
 * Answer an invitation. Accepting joins; declining records the no.
 *
 * **The row is kept either way rather than deleted on an answer.** A decline is *why* somebody is
 * not in a squad, and removing it would let the same person be invited on a loop with nothing
 * recording that they already said no.
 */
export async function respondToInvitation(
  db: Db,
  args: { invitationId: string; userId: string; accept: boolean; now?: Date },
): Promise<{ notification: SquadJoinNotice | null }> {
  const now = args.now ?? new Date();

  return retryPostgresDeadlock(() => db.transaction(async (tx) => {
    /**
     * Locked, because two taps on a slow connection are two requests. Without it both could read
     * `pending` and both accept — harmless for membership, which `joinSquadMembership` makes
     * idempotent, but it would overwrite `respondedAt` and log the answer twice.
     */
    const [invitation] = await tx
      .select({
        id: squadInvitations.id,
        squadId: squadInvitations.squadId,
        inviteeId: squadInvitations.inviteeId,
        status: squadInvitations.status,
      })
      .from(squadInvitations)
      .where(eq(squadInvitations.id, args.invitationId))
      .for("update");

    /**
     * **`not_found` rather than a refusal, and the distinction is the same one the board drew
     * for match reads.** Answering that an invitation exists but is not yours confirms it exists;
     * somebody probing ids should learn nothing.
     */
    if (!invitation || invitation.inviteeId !== args.userId) {
      throw new ApiError("not_found", "Invitation not found");
    }
    if (invitation.status !== "pending") {
      throw new ApiError("validation_failed", "You have already answered this invitation");
    }

    await tx.update(squadInvitations)
      .set({ status: args.accept ? "accepted" : "declined", respondedAt: now })
      .where(eq(squadInvitations.id, args.invitationId));

    if (!args.accept) return { notification: null };
    const { squad, inserted } = await joinSquadMembership(tx, {
      squadId: invitation.squadId,
      userId: args.userId,
      admission: "invitation",
    });
    // "X joined your squad" (owner, 2026-10-01), sent by the route after commit.
    return {
      notification: inserted
        ? await squadJoinNotice(tx, { squadId: squad.id, squadName: squad.name, joinerId: args.userId })
        : null,
    };
  }));
}
