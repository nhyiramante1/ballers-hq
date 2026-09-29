import { and, asc, desc, eq, inArray, or } from "drizzle-orm";
import {
  accounts,
  matches,
  moderationReports,
  profiles,
  squads,
  userBlocks,
  users,
  venues,
  type Db,
} from "@campus-ball/db";
import type {
  CreateModerationReportInput,
  ModerationEnforcementInput,
  ModerationReport,
  UpdateModerationReportInput,
  UserBlock,
} from "@campus-ball/shared";
import { matchTitle } from "@campus-ball/shared/match-title";

import { ApiError } from "../errors";
import type { DbLike } from "../match/repository";
import { cancelUnplayedCompetitionFixtures } from "../competition/lifecycle";

function reportView(row: typeof moderationReports.$inferSelect): ModerationReport {
  const targetType = row.targetUserId ? "user" as const
    : row.targetSquadId ? "squad" as const
      : row.targetMatchId ? "match" as const : "venue" as const;
  const targetId = row.targetUserId ?? row.targetSquadId ?? row.targetMatchId ?? row.targetVenueId;
  if (!targetId) throw new Error("Moderation report has no target");
  return {
    id: row.id,
    reporterId: row.reporterId,
    targetType,
    targetId,
    targetLabel: row.targetLabel,
    category: row.category,
    details: row.details,
    status: row.status,
    reviewedBy: row.reviewedBy,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    resolutionNote: row.resolutionNote,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function operatorIds(raw = process.env["MODERATION_OPERATOR_USER_IDS"]): Set<string> {
  return new Set((raw ?? "").split(",").map((value) => value.trim()).filter(Boolean));
}

export function assertModerationOperator(userId: string, raw?: string): void {
  if (!operatorIds(raw).has(userId)) {
    throw new ApiError("forbidden", "Moderation operator access required");
  }
}

async function assertReportTargetExists(
  db: DbLike,
  targetType: CreateModerationReportInput["targetType"],
  targetId: string,
): Promise<string> {
  if (targetType === "user") {
    const [target] = await db.select({ id: users.id, name: users.name, nickname: profiles.nickname })
      .from(users)
      .innerJoin(accounts, eq(accounts.userId, users.id))
      .leftJoin(profiles, eq(profiles.userId, users.id))
      .where(eq(users.id, targetId));
    if (!target) throw new ApiError("not_found", "Player not found");
    return target.nickname?.trim() || target.name;
  }
  if (targetType === "squad") {
    const [target] = await db.select({ id: squads.id, name: squads.name }).from(squads)
      .where(eq(squads.id, targetId));
    if (!target) throw new ApiError("squad_not_found", "Squad not found");
    return target.name;
  }
  if (targetType === "venue") {
    const [target] = await db.select({ id: venues.id, name: venues.name }).from(venues)
      .where(eq(venues.id, targetId));
    if (!target) throw new ApiError("not_found", "Venue not found");
    return target.name;
  }
  const [target] = await db.select({
    id: matches.id, title: matches.title, squadId: matches.squadId,
    awaySquadId: matches.awaySquadId, opponentName: matches.opponentName, venueName: venues.name,
  }).from(matches).innerJoin(venues, eq(venues.id, matches.venueId)).where(eq(matches.id, targetId));
  if (!target) throw new ApiError("not_found", "Match not found");
  const sideIds = [target.squadId, target.awaySquadId].filter((id): id is string => id !== null);
  const sides = await db.select({ id: squads.id, name: squads.name }).from(squads).where(inArray(squads.id, sideIds));
  const home = sides.find((squad) => squad.id === target.squadId);
  if (!home) throw new ApiError("not_found", "Match not found");
  return matchTitle({
    title: target.title,
    squad: home,
    awaySquad: sides.find((squad) => squad.id === target.awaySquadId) ?? null,
    opponentName: target.opponentName,
    venue: { name: target.venueName },
  });
}

/**
 * Serializes rating-interaction decisions even when no `user_blocks` row exists yet.
 * The retained profile rows are acquired in lexical user-id order so opposite-direction actions
 * take the same locks in the same order. Rating submission, block/unblock, and CV-190's preference
 * update share this boundary; the relation or preference must be read only after it returns.
 */
export async function lockRatingInteraction(
  tx: DbLike,
  leftId: string,
  rightId: string,
): Promise<Set<string>> {
  const userIds = interactionUserPairIds(leftId, rightId);
  const rows = await tx.select({ userId: profiles.userId }).from(profiles)
    .where(inArray(profiles.userId, userIds))
    .orderBy(asc(profiles.userId))
    .for("update");
  return new Set(rows.map((row) => row.userId));
}

export function interactionUserPairIds(leftId: string, rightId: string): string[] {
  return [...new Set([leftId, rightId])].sort();
}

export async function createModerationReport(
  db: Db,
  args: { reporterId: string; input: CreateModerationReportInput; now?: Date },
): Promise<ModerationReport> {
  if (args.input.targetType === "user" && args.input.targetId === args.reporterId) {
    throw new ApiError("validation_failed", "You cannot report yourself");
  }
  const targetLabel = await assertReportTargetExists(db, args.input.targetType, args.input.targetId);
  const targetPredicate = args.input.targetType === "user"
    ? eq(moderationReports.targetUserId, args.input.targetId)
    : args.input.targetType === "squad"
      ? eq(moderationReports.targetSquadId, args.input.targetId)
      : args.input.targetType === "match"
        ? eq(moderationReports.targetMatchId, args.input.targetId)
        : eq(moderationReports.targetVenueId, args.input.targetId);
  const [existing] = await db.select().from(moderationReports).where(and(
    eq(moderationReports.reporterId, args.reporterId),
    targetPredicate,
    eq(moderationReports.category, args.input.category),
    or(eq(moderationReports.status, "open"), eq(moderationReports.status, "reviewing")),
  )).orderBy(desc(moderationReports.createdAt)).limit(1);
  if (existing) return reportView(existing);

  const now = args.now ?? new Date();
  const inserted = await db.insert(moderationReports).values({
    reporterId: args.reporterId,
    targetUserId: args.input.targetType === "user" ? args.input.targetId : null,
    targetSquadId: args.input.targetType === "squad" ? args.input.targetId : null,
    targetMatchId: args.input.targetType === "match" ? args.input.targetId : null,
    targetVenueId: args.input.targetType === "venue" ? args.input.targetId : null,
    targetLabel,
    category: args.input.category,
    details: args.input.details?.trim() || null,
    createdAt: now,
    updatedAt: now,
  }).onConflictDoNothing().returning();
  const created = inserted[0] ?? (await db.select().from(moderationReports).where(and(
    eq(moderationReports.reporterId, args.reporterId),
    targetPredicate,
    eq(moderationReports.category, args.input.category),
    or(eq(moderationReports.status, "open"), eq(moderationReports.status, "reviewing")),
  )).limit(1))[0];
  if (!created) throw new Error("Moderation report insert returned no row");
  return reportView(created);
}

export async function blockUser(
  db: Db,
  args: { blockerId: string; blockedUserId: string; now?: Date },
): Promise<UserBlock> {
  if (args.blockerId === args.blockedUserId) {
    throw new ApiError("validation_failed", "You cannot block yourself");
  }
  return db.transaction(async (tx) => {
    const lockedProfiles = await lockRatingInteraction(tx, args.blockerId, args.blockedUserId);
    if (lockedProfiles.size !== 2) throw new ApiError("not_found", "Player not found");
    await assertReportTargetExists(tx, "user", args.blockedUserId);
    const [blockedProfile] = await tx.select({ displayName: profiles.displayName }).from(profiles)
      .where(eq(profiles.userId, args.blockedUserId));
    if (!blockedProfile) throw new Error("Blocked player profile not found");
    const now = args.now ?? new Date();
    const inserted = await tx.insert(userBlocks).values({
      blockerId: args.blockerId,
      blockedUserId: args.blockedUserId,
      createdAt: now,
    }).onConflictDoNothing().returning();
    const row = inserted[0] ?? (await tx.select().from(userBlocks).where(and(
      eq(userBlocks.blockerId, args.blockerId),
      eq(userBlocks.blockedUserId, args.blockedUserId),
    )))[0];
    if (!row) throw new Error("User block insert returned no row");
    return {
      blockedUserId: row.blockedUserId,
      displayName: blockedProfile.displayName,
      createdAt: row.createdAt.toISOString(),
    };
  });
}

export async function unblockUser(
  db: Db,
  args: { blockerId: string; blockedUserId: string },
): Promise<void> {
  await db.transaction(async (tx) => {
    const lockedProfiles = await lockRatingInteraction(tx, args.blockerId, args.blockedUserId);
    if (lockedProfiles.size !== 2) return;
    await tx.delete(userBlocks).where(and(
      eq(userBlocks.blockerId, args.blockerId),
      eq(userBlocks.blockedUserId, args.blockedUserId),
    ));
  });
}

export async function listUserBlocks(db: Db, blockerId: string): Promise<UserBlock[]> {
  const rows = await db.select({
    blockedUserId: userBlocks.blockedUserId,
    displayName: profiles.displayName,
    createdAt: userBlocks.createdAt,
  }).from(userBlocks)
    .innerJoin(profiles, eq(profiles.userId, userBlocks.blockedUserId))
    .where(eq(userBlocks.blockerId, blockerId))
    .orderBy(desc(userBlocks.createdAt));
  return rows.map((row) => ({
    blockedUserId: row.blockedUserId,
    displayName: row.displayName,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function usersBlockEachOther(db: DbLike, leftId: string, rightId: string): Promise<boolean> {
  const [row] = await db.select({ id: userBlocks.id }).from(userBlocks).where(or(
    and(eq(userBlocks.blockerId, leftId), eq(userBlocks.blockedUserId, rightId)),
    and(eq(userBlocks.blockerId, rightId), eq(userBlocks.blockedUserId, leftId)),
  )).limit(1);
  return Boolean(row);
}

export async function assertDirectInteractionAllowed(
  db: DbLike,
  leftId: string,
  rightId: string,
): Promise<void> {
  if (await usersBlockEachOther(db, leftId, rightId)) {
    throw new ApiError("forbidden", "This interaction is not available");
  }
}

export async function listModerationReports(db: Db, operatorId: string): Promise<ModerationReport[]> {
  assertModerationOperator(operatorId);
  const rows = await db.select().from(moderationReports)
    .orderBy(desc(moderationReports.createdAt));
  return rows.map(reportView);
}

export async function updateModerationReport(
  db: Db,
  args: { operatorId: string; reportId: string; input: UpdateModerationReportInput; now?: Date },
): Promise<ModerationReport> {
  assertModerationOperator(args.operatorId);
  const now = args.now ?? new Date();
  const [updated] = await db.update(moderationReports).set({
    status: args.input.status,
    resolutionNote: args.input.resolutionNote?.trim() || null,
    reviewedBy: args.operatorId,
    reviewedAt: now,
    updatedAt: now,
  }).where(eq(moderationReports.id, args.reportId)).returning();
  if (!updated) throw new ApiError("not_found", "Report not found");
  return reportView(updated);
}

function enforcementReason(input: ModerationEnforcementInput): string | null {
  const reason = input.reason?.trim() || null;
  if (input.suspended && !reason) {
    throw new ApiError("validation_failed", "A suspension reason is required");
  }
  return reason;
}

export async function setUserSuspension(
  db: Db,
  args: { operatorId: string; userId: string; input: ModerationEnforcementInput; now?: Date },
): Promise<void> {
  assertModerationOperator(args.operatorId);
  const now = args.now ?? new Date();
  const updated = await db.update(profiles).set({
    suspendedAt: args.input.suspended ? now : null,
    suspensionReason: args.input.suspended ? enforcementReason(args.input) : null,
    updatedAt: now,
  }).where(eq(profiles.userId, args.userId)).returning({ id: profiles.userId });
  if (updated.length !== 1) throw new ApiError("not_found", "Player not found");
}

export async function setSquadSuspension(
  db: Db,
  args: { operatorId: string; squadId: string; input: ModerationEnforcementInput; now?: Date },
): Promise<void> {
  assertModerationOperator(args.operatorId);
  const now = args.now ?? new Date();
  const reason = args.input.suspended ? enforcementReason(args.input) : null;
  await db.transaction(async (tx) => {
    const updated = await tx.update(squads).set({
      suspendedAt: args.input.suspended ? now : null,
      suspensionReason: reason,
    }).where(eq(squads.id, args.squadId)).returning({ id: squads.id });
    if (updated.length !== 1) throw new ApiError("squad_not_found", "Squad not found");
    if (args.input.suspended) {
      await cancelUnplayedCompetitionFixtures(tx, args.squadId, now);
    }
  });
}

export async function assertActiveAccount(db: Db, userId: string): Promise<void> {
  const [profile] = await db.select({ suspendedAt: profiles.suspendedAt }).from(profiles)
    // Deleted accounts deliberately retain an anonymised profile tombstone. Requiring the
    // durable identity row as well closes the window where a request obtained its session
    // just before deletion committed and would otherwise continue as that tombstone.
    .innerJoin(accounts, eq(accounts.userId, profiles.userId))
    .where(eq(profiles.userId, userId));
  if (!profile) throw new ApiError("not_found", "Player not found");
  if (profile.suspendedAt) throw new ApiError("forbidden", "This account has been suspended");
}
