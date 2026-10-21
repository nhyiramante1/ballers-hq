import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { accounts, events, matchPlayers, matches, profiles, ratings, squadMembers, squads } from "@campus-ball/db";
import type { RatingParticipant } from "@campus-ball/shared/rating";
import type { DbLike } from "../match/repository";

export async function ratingMembers(db: DbLike, matchId: string): Promise<RatingParticipant[]> {
  const [match] = await db.select().from(matches).where(eq(matches.id, matchId));
  if (!match) return [];
  const sideIds = [match.squadId, ...(match.awaySquadId && match.awaySquadAcceptedAt && !match.awaySquadDeclinedAt
    ? [match.awaySquadId] : [])];
  const members = await db.select({ userId: squadMembers.userId, squadId: squadMembers.squadId })
    .from(squadMembers)
    .innerJoin(squads, eq(squads.id, squadMembers.squadId))
    .innerJoin(profiles, eq(profiles.userId, squadMembers.userId))
    .innerJoin(accounts, eq(accounts.userId, squadMembers.userId))
    .where(and(inArray(squadMembers.squadId, sideIds), isNull(squads.archivedAt),
      isNull(squads.suspendedAt), isNull(profiles.suspendedAt)));
  const roster = await db.select().from(matchPlayers).where(eq(matchPlayers.matchId, matchId));
  return projectRatingMembers(match, members, roster);
}

/** Identical participant/side selection for detail reads and the batched list. */
export function projectRatingMembers(match: Pick<typeof matches.$inferSelect, 'organizerUserId' | 'squadId' | 'awaySquadId' | 'awaySquadAcceptedAt' | 'awaySquadDeclinedAt'>,
  members: readonly { userId: string; squadId: string }[],
  roster: readonly Pick<typeof matchPlayers.$inferSelect, 'userId' | 'squadId' | 'checkedInAt' | 'attendance'>[]): RatingParticipant[] {
  const sideIds = [match.squadId, ...(match.awaySquadId && match.awaySquadAcceptedAt && !match.awaySquadDeclinedAt ? [match.awaySquadId] : [])];
  const byUser = new Map<string, RatingParticipant>();
  for (const member of members) {
    if (member.userId === match.organizerUserId) continue;
    const player = roster.find(candidate => candidate.userId === member.userId);
    const existing = byUser.get(member.userId);
    if (existing && (existing.squadId === player?.squadId ||
      (member.squadId !== player?.squadId && member.squadId !== match.squadId))) continue;
    byUser.set(member.userId, {
      userId: member.userId,
      squadId: player?.squadId && sideIds.includes(player.squadId) ? player.squadId : member.squadId,
      activeSquadMember: true,
      checkedInAt: player?.checkedInAt ?? null, attendance: player?.attendance ?? "unknown",
    });
  }
  return [...byUser.values()];
}

/** Explicit adjudicated attendance, active profile, and a real sign-in account; never guests. */
export async function playedRatingUserIds(db: DbLike, matchId: string): Promise<string[]> {
  const rows = await db.select({ userId: profiles.userId }).from(matchPlayers)
    .innerJoin(profiles, eq(profiles.userId, matchPlayers.userId))
    .innerJoin(accounts, eq(accounts.userId, profiles.userId))
    .where(and(eq(matchPlayers.matchId, matchId),
      inArray(matchPlayers.attendance, ["present", "late"]), isNull(profiles.suspendedAt)));
  return [...new Set(rows.map((row) => row.userId))];
}

export async function submittedRatingUserIds(db: DbLike, matchId: string): Promise<Set<string>> {
  const rows = await db.select({ userId: ratings.raterId }).from(ratings)
    .where(and(eq(ratings.matchId, matchId), ne(ratings.raterId, ratings.rateeId)));
  return new Set(rows.map((row) => row.userId));
}

export async function attendanceWasClosed(db: DbLike, matchId: string): Promise<boolean> {
  const rows = await db.select({ id: events.id }).from(events).where(and(
    eq(events.matchId, matchId), eq(events.kind, "attendance.close.adjudicated"),
  )).limit(1);
  return rows.length > 0;
}

export function everyoneSubmitted(played: readonly string[], submitted: ReadonlySet<string>): boolean {
  return played.length > 0 && played.every((userId) => submitted.has(userId));
}
