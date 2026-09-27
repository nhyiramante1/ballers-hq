import { and, eq, inArray, sql } from "drizzle-orm";
import { accounts, events, squadMembers, squads, type Db } from "@campus-ball/db";
import type {
  RenameSquadInput,
  Squad,
  SquadRole,
  SquadVisibility,
  UpdateSquadVisibilityInput,
} from "@campus-ball/shared";
import { normalizeSquadHandle, squadCrest } from "@campus-ball/shared/squad";
import { ApiError } from "../errors";
import type { DbLike } from "../match/repository";
import { acceptableName } from "../moderation/name-filter";
import { loadSquadResultRecords } from "./results";
import { cancelUnplayedCompetitionFixtures } from "../competition/lifecycle";

async function memberSquadView(
  db: DbLike,
  squad: typeof squads.$inferSelect,
  viewerId: string,
  viewerRole: SquadRole,
): Promise<Squad> {
  const record = (await loadSquadResultRecords(db, [squad.id])).get(squad.id) ?? null;
  const [counted] = await db.select({ value: sql<number>`count(*)::int` })
    .from(squadMembers)
    .where(and(
      eq(squadMembers.squadId, squad.id),
      inArray(squadMembers.userId, db.select({ userId: accounts.userId }).from(accounts)),
    ));
  return {
    resultRecord: record,
    id: squad.id,
    name: squad.name,
    handle: squad.normalizedHandle,
    crest: squadCrest(squad.crest, squad.crestPrimary, squad.crestSecondary),
    memberCount: counted?.value ?? 0,
    isArchived: squad.archivedAt !== null,
    isOwner: squad.createdBy === viewerId,
    viewerRole,
    timezone: squad.timezone,
    visibility: squad.visibility,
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
    // `undefined` means the caller did not mention the crest, so leave it exactly as it is;
    // `null` is an explicit "use initials". The two must not collapse into one.
    const crestTouched = args.input.crest !== undefined;
    const nextCrest = args.input.crest ?? null;
    if (squad.name === name && !crestTouched) return memberSquadView(tx, squad, args.ownerId, "owner");

    await tx.update(squads).set({
      name,
      ...(crestTouched ? {
        crest: nextCrest === null ? null : nextCrest.id,
        crestPrimary: nextCrest === null ? null : nextCrest.primary,
        crestSecondary: nextCrest === null ? null : nextCrest.secondary,
      } : {}),
    }).where(eq(squads.id, args.squadId));
    await tx.insert(events).values({
      kind: "squad.renamed",
      matchId: null,
      userId: args.ownerId,
      payload: { squadId: args.squadId, before: squad.name, after: name },
    });
    return memberSquadView(tx, {
      ...squad,
      name,
      ...(crestTouched ? {
        crest: nextCrest === null ? null : nextCrest.id,
        crestPrimary: nextCrest === null ? null : nextCrest.primary,
        crestSecondary: nextCrest === null ? null : nextCrest.secondary,
      } : {}),
    }, args.ownerId, "owner");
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
    if (squad.archivedAt !== null) return memberSquadView(tx, squad, args.ownerId, "owner");

    await tx.update(squads).set({ archivedAt: now }).where(eq(squads.id, args.squadId));
    await cancelUnplayedCompetitionFixtures(tx, args.squadId, now);
    await tx.insert(events).values({
      kind: "squad.archived",
      matchId: null,
      userId: args.ownerId,
      payload: { squadId: args.squadId },
    });
    return memberSquadView(tx, { ...squad, archivedAt: now }, args.ownerId, "owner");
  });
}

export type SquadVisibilityChange = {
  squad: Squad;
  notification: {
    memberIds: string[];
    squadName: string;
    visibility: SquadVisibility;
  } | null;
};

/**
 * Changes discovery and admission together under the squad lock.
 *
 * The same lock is taken by `joinSquadMembership`, so a concurrent public join either commits
 * before the flip and remains an existing member, or observes `private` and is refused. There is
 * no interval where search says private while admission still behaves as public.
 */
export async function updateSquadVisibility(
  db: Db,
  args: {
    squadId: string;
    actorId: string;
    input: UpdateSquadVisibilityInput;
    now?: Date;
  },
): Promise<SquadVisibilityChange> {
  const now = args.now ?? new Date();
  return db.transaction(async (tx) => {
    const [squad] = await tx.select().from(squads)
      .where(eq(squads.id, args.squadId))
      .for("update");
    if (!squad) throw new ApiError("squad_not_found", "Squad not found");
    if (squad.suspendedAt !== null) throw new ApiError("squad_not_found", "Squad not found");

    const [membership] = await tx.select({ role: squadMembers.role })
      .from(squadMembers)
      .where(and(
        eq(squadMembers.squadId, args.squadId),
        eq(squadMembers.userId, args.actorId),
      ));
    const actorRole: SquadRole | null = squad.createdBy === args.actorId
      ? "owner"
      : membership?.role ?? null;
    if (actorRole !== "owner" && actorRole !== "manager") {
      throw new ApiError("forbidden", "Only squad owners and managers can change visibility");
    }
    if (squad.archivedAt !== null) {
      throw new ApiError("squad_archived", "This squad has been archived");
    }

    if (squad.visibility === args.input.visibility) {
      return {
        squad: await memberSquadView(tx, squad, args.actorId, actorRole),
        notification: null,
      };
    }

    const updated = {
      ...squad,
      visibility: args.input.visibility,
      visibilityChangedBy: args.actorId,
      visibilityChangedAt: now,
    };
    await tx.update(squads).set({
      visibility: args.input.visibility,
      visibilityChangedBy: args.actorId,
      visibilityChangedAt: now,
    }).where(eq(squads.id, args.squadId));
    await tx.insert(events).values({
      kind: "squad.visibility_changed",
      matchId: null,
      userId: args.actorId,
      payload: {
        squadId: args.squadId,
        before: squad.visibility,
        after: args.input.visibility,
      },
    });
    const memberIds = await tx.select({ userId: squadMembers.userId })
      .from(squadMembers)
      .where(eq(squadMembers.squadId, args.squadId));

    return {
      squad: await memberSquadView(tx, updated, args.actorId, actorRole),
      notification: {
        memberIds: memberIds
          .map((member) => member.userId)
          .filter((userId) => userId !== args.actorId),
        squadName: squad.name,
        visibility: args.input.visibility,
      },
    };
  });
}
