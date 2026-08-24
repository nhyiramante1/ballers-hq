import { squads } from "@campus-ball/db";
import { LEGACY_SQUAD_HANDLE } from "@campus-ball/shared/squad";
import { eq } from "drizzle-orm";
import { env } from "@/lib/env";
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
 * **Resolved by id when `BOOTSTRAP_SQUAD_ID` is set, by handle otherwise — CV-109.** The
 * handle path is what agrees with migration `0001`'s backfill by construction, and it is
 * also the coupling that made this function's own name a trap: `LEGACY_SQUAD_HANDLE` is
 * derived from `LEGACY_SQUAD_NAME`, a display string, so renaming that squad's handle to
 * match reality breaks every account bootstrap with an `internal_error` 500 — production
 * hit exactly this, which is why `Mandem Fc` still holds the handle `calvin-ballers` today.
 * The env override exists so the anchor can finally be stable while the display name and
 * handle stay free to change.
 *
 * Existence is checked either way, by id or by handle, so a stale or mistyped
 * `BOOTSTRAP_SQUAD_ID` fails the same honest way an unmigrated database always has —
 * loudly, not by silently falling back to a squad nobody intended.
 *
 * **Throws rather than creating one.** A missing legacy squad means the migration has not
 * run against this database, and inventing a squad here would let the app write matches into
 * a group the backfill will later contradict. Failing is the honest answer, and after CV-22
 * it surfaces as a diagnosable `internal_error` 500 rather than a silent 401.
 */
export async function legacySquadId(db: DbLike): Promise<string> {
  const bootstrapSquadId = env.bootstrapSquadId;
  const [squad] = await db
    .select({ id: squads.id })
    .from(squads)
    .where(bootstrapSquadId ? eq(squads.id, bootstrapSquadId) : eq(squads.normalizedHandle, LEGACY_SQUAD_HANDLE))
    .limit(1);
  if (!squad) {
    throw new ApiError(
      "internal_error",
      "No squad is configured for this server. Migration 0001 has not been applied.",
    );
  }
  return squad.id;
}
