import { eq } from "drizzle-orm";
import { accounts, squadMembers, type Db } from "@campus-ball/db";
import type { DbLike } from "../match/repository";
import { joinSquadMembership } from "./membership";
import { legacySquadId } from "./service";

export type LegacyMembershipAudit = {
  totalUsers: number;
  legacyMembers: number;
  missingUserIds: string[];
};

/**
 * Joins one account to the one squad every pre-CB-28 match belongs to.
 *
 * This is deliberately not a general auto-join rule. The legacy squad is transitional;
 * explicit squad selection and the mobile join surface remain separate work. Reusing
 * `joinSquadMembership` keeps archived-squad refusal and conflict-safe idempotency identical
 * to a user pressing Join.
 */
export async function ensureLegacySquadMembership(
  db: DbLike,
  userId: string,
  options?: { accountIsBeingCreated?: boolean },
): Promise<boolean> {
  const squadId = await legacySquadId(db);
  const result = await joinSquadMembership(db, {
    squadId,
    userId,
    admission: "bootstrap",
    ...(options?.accountIsBeingCreated ? { accountIsBeingCreated: true } : {}),
  });
  return result.inserted;
}

/** Count-only audit input for the owner-run backfill. Never returns personal fields. */
export async function auditLegacySquadMemberships(
  db: DbLike,
): Promise<LegacyMembershipAudit> {
  const squadId = await legacySquadId(db);
  // The OAuth account row is the durable definition of an active identity. Historical user
  // tombstones remain for match truth but must not be audited or backfilled into live squads.
  const accountRows = await db.select({ userId: accounts.userId }).from(accounts);
  const activeUserIds = [...new Set(accountRows.map((row) => row.userId))];
  const activeUserIdSet = new Set(activeUserIds);
  const memberships = await db
    .select({ userId: squadMembers.userId })
    .from(squadMembers)
    .where(eq(squadMembers.squadId, squadId));
  const memberIds = new Set(
    memberships.map((row) => row.userId).filter((id) => activeUserIdSet.has(id)),
  );

  return {
    totalUsers: activeUserIds.length,
    legacyMembers: memberIds.size,
    missingUserIds: activeUserIds.filter((id) => !memberIds.has(id)),
  };
}

/**
 * Idempotent existing-account repair. The shared join operation makes a concurrent sign-in
 * harmless: whichever insert wins, the unique key leaves one membership and this reports
 * only rows this invocation actually inserted.
 */
export async function backfillLegacySquadMemberships(db: Db): Promise<number> {
  return db.transaction(async (tx) => {
    const audit = await auditLegacySquadMemberships(tx);
    let inserted = 0;
    for (const userId of audit.missingUserIds) {
      if (await ensureLegacySquadMembership(tx, userId)) inserted += 1;
    }
    return inserted;
  });
}
