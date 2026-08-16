import { squads } from "@campus-ball/db";
import type { DbLike } from "../src/server/match/repository";
import { LEGACY_SQUAD_HANDLE, LEGACY_SQUAD_NAME } from "@campus-ball/shared/squad";
import { eq } from "drizzle-orm";

/**
 * Resolve-or-create the legacy squad, **for the live-database scripts only**.
 *
 * `matches.squad_id` is NOT NULL as of CB-27, so every script that seeds a match needs a
 * squad to put it in. These scripts run against the owner's real database on purpose and
 * already create their own users, venues and matches; this is the same kind of setup.
 *
 * **Deliberately not the same function the server uses.** `legacySquadId` in
 * `src/server/squad/service.ts` *throws* when the squad is missing, because a running app
 * inventing one would write matches into a group migration `0001` will later contradict.
 * A script is the opposite case: it is allowed to build the world it needs, and refusing to
 * run because a migration has not been applied would make these scripts unusable on a fresh
 * environment. Two callers, two correct behaviours — so two functions rather than a flag.
 *
 * Idempotent on the same unique handle the migration uses, so running a script before or
 * after `0001` converges on one squad rather than two.
 */
export async function ensureLegacySquad(db: DbLike, createdBy: string): Promise<string> {
  await db
    .insert(squads)
    .values({ name: LEGACY_SQUAD_NAME, normalizedHandle: LEGACY_SQUAD_HANDLE, createdBy })
    .onConflictDoNothing({ target: squads.normalizedHandle });

  const [squad] = await db
    .select({ id: squads.id })
    .from(squads)
    .where(eq(squads.normalizedHandle, LEGACY_SQUAD_HANDLE))
    .limit(1);
  if (!squad) throw new Error("Could not resolve the legacy squad after inserting it");
  return squad.id;
}
