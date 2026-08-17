import { squads } from "@campus-ball/db";
import { LEGACY_SQUAD_HANDLE } from "@campus-ball/shared/squad";
import { eq } from "drizzle-orm";
import { ApiError } from "../errors";
import type { DbLike } from "../match/repository";

/**
 * Squad reads, at the minimum CB-27 needs.
 *
 * **This is deliberately not the squad feature.** `listMySquads`, `searchSquads`,
 * `createSquad`, `joinSquad` and the leave transaction are CB-28. What lives here is the one
 * thing making `matches.squad_id` NOT NULL requires: every writer must be able to name a
 * squad, and until selection exists there is exactly one to name.
 */

/**
 * The squad every match belongs to until CB-28 lets a caller choose.
 *
 * Resolved by handle rather than by a hardcoded id, so it agrees with migration `0001`'s
 * backfill by construction — the migration inserts on the same normalised handle, and
 * `packages/db/src/legacy-squad.test.ts` pins the two together.
 *
 * **Throws rather than creating one.** A missing legacy squad means the migration has not
 * run against this database, and inventing a squad here would let the app write matches into
 * a group the backfill will later contradict. Failing is the honest answer, and after CV-22
 * it surfaces as a diagnosable `internal_error` 500 rather than a silent 401.
 */
export async function legacySquadId(db: DbLike): Promise<string> {
  const [squad] = await db
    .select({ id: squads.id })
    .from(squads)
    .where(eq(squads.normalizedHandle, LEGACY_SQUAD_HANDLE))
    .limit(1);
  if (!squad) {
    throw new ApiError(
      "internal_error",
      "No squad is configured for this server. Migration 0001 has not been applied.",
    );
  }
  return squad.id;
}
