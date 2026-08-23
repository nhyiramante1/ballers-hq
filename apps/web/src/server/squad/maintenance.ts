import { and, eq, inArray, sql } from "drizzle-orm";
import { accounts, events, squadMembers, squads, type Db } from "@campus-ball/db";
import type { RenameSquadInput, Squad } from "@campus-ball/shared";
import { normalizeSquadHandle } from "@campus-ball/shared/squad";
import { ApiError } from "../errors";
import type { DbLike } from "../match/repository";
import { acceptableName } from "../moderation/name-filter";

async function ownerSquadView(
  db: DbLike,
  squad: typeof squads.$inferSelect,
  ownerId: string,
): Promise<Squad> {
  const [counted] = await db.select({ value: sql<number>`count(*)::int` })
    .from(squadMembers)
    .where(and(
      eq(squadMembers.squadId, squad.id),
      inArray(squadMembers.userId, db.select({ userId: accounts.userId }).from(accounts)),
    ));
  return {
    id: squad.id,
    name: squad.name,
    handle: squad.normalizedHandle,
    memberCount: counted?.value ?? 0,
    isArchived: squad.archivedAt !== null,
    isOwner: squad.createdBy === ownerId,
    viewerRole: "owner",
    timezone: squad.timezone,
  };
}

/** Owner-only display rename. The stable handle is identity and deliberately never changes. */
export async function renameSquad(
  db: Db,
  args: { squadId: string; ownerId: string; input: RenameSquadInput },
): Promise<Squad> {
  const name = acceptableName(args.input.name, "Squad name");
  if (normalizeSquadHandle(name) === "") {
    throw new ApiError("validation_failed", "That name has no letters or numbers in it");
  }

  return db.transaction(async (tx) => {
    const [squad] = await tx.select().from(squads)
      .where(eq(squads.id, args.squadId))
      .for("update");
    if (!squad) throw new ApiError("squad_not_found", "Squad not found");
    if (squad.suspendedAt !== null) throw new ApiError("squad_not_found", "Squad not found");
    if (squad.createdBy !== args.ownerId) {
      throw new ApiError("forbidden", "Only the squad owner can rename it");
    }
    if (squad.archivedAt !== null) {
      throw new ApiError("squad_archived", "This squad has been archived");
    }
    if (squad.name === name) return ownerSquadView(tx, squad, args.ownerId);

    await tx.update(squads).set({ name }).where(eq(squads.id, args.squadId));
    await tx.insert(events).values({
      kind: "squad.renamed",
      matchId: null,
      userId: args.ownerId,
      payload: { squadId: args.squadId, before: squad.name, after: name },
    });
    return ownerSquadView(tx, { ...squad, name }, args.ownerId);
  });
}

/**
 * One-way V1 archival. Memberships and matches stay in place; all creation/join paths already
 * lock and reject an archived squad. Repeating the request is idempotent.
 */
export async function archiveSquad(
  db: Db,
  args: { squadId: string; ownerId: string; now?: Date },
): Promise<Squad> {
  const now = args.now ?? new Date();
  return db.transaction(async (tx) => {
    const [squad] = await tx.select().from(squads)
      .where(eq(squads.id, args.squadId))
      .for("update");
    if (!squad) throw new ApiError("squad_not_found", "Squad not found");
    if (squad.suspendedAt !== null) throw new ApiError("squad_not_found", "Squad not found");
    if (squad.createdBy !== args.ownerId) {
      throw new ApiError("forbidden", "Only the squad owner can archive it");
    }
    if (squad.archivedAt !== null) return ownerSquadView(tx, squad, args.ownerId);

    await tx.update(squads).set({ archivedAt: now }).where(eq(squads.id, args.squadId));
    await tx.insert(events).values({
      kind: "squad.archived",
      matchId: null,
      userId: args.ownerId,
      payload: { squadId: args.squadId },
    });
    return ownerSquadView(tx, { ...squad, archivedAt: now }, args.ownerId);
  });
}
