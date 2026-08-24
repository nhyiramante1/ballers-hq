import { and, eq, inArray, isNull, or, type SQL } from "drizzle-orm";
import { profiles, squadMembers, squads, type Db } from "@campus-ball/db";

/**
 * The single user-visibility rule.
 *
 * A private profile is visible only to itself or to a member of at least one squad the
 * profile also belongs to. Archived squads deliberately grant nothing; invitations never
 * enter this query because they are not memberships.
 */
export function profileVisibleTo(db: Db, viewerId: string | null): SQL {
  if (!viewerId) return eq(profiles.visibility, "public");

  const viewerSquads = db
    .select({ squadId: squadMembers.squadId })
    .from(squadMembers)
    .innerJoin(squads, eq(squads.id, squadMembers.squadId))
    .where(and(eq(squadMembers.userId, viewerId), isNull(squads.archivedAt)));

  const squadmates = db
    .select({ userId: squadMembers.userId })
    .from(squadMembers)
    .where(inArray(squadMembers.squadId, viewerSquads));

  return or(
    eq(profiles.visibility, "public"),
    eq(profiles.userId, viewerId),
    inArray(profiles.userId, squadmates),
  )!;
}

/** Batched form for projections such as a public match roster. */
export async function fullIdentityUserIds(
  db: Db,
  viewerId: string | null,
  userIds: readonly string[],
): Promise<Set<string>> {
  const uniqueIds = [...new Set(userIds)];
  if (uniqueIds.length === 0) return new Set();

  const rows = await db
    .select({ userId: profiles.userId })
    .from(profiles)
    .where(and(inArray(profiles.userId, uniqueIds), profileVisibleTo(db, viewerId)));
  return new Set(rows.map((row) => row.userId));
}
