import { and, eq } from "drizzle-orm";
import { lineupPreferences, matches, profiles, type Db } from "@campus-ball/db";
import { updateAccountLineupViewInput, updateMatchLineupViewInput,
  type UpdateAccountLineupViewInput, type UpdateMatchLineupViewInput } from "@campus-ball/shared";
import { ApiError } from "../errors";
import { assertMatchSquadsAvailable } from "../match/repository";
import { lineupContext } from "./context";

/** One account-owned clock serializes account defaults and explicit overrides.
 * Overrides are genuinely deleted on reset; the clock survives reset/recreation. */
export async function updateAccountLineupView(db: Db, userId: string, input: UpdateAccountLineupViewInput) {
  const parsed = updateAccountLineupViewInput.safeParse(input);
  if (!parsed.success) throw new ApiError("validation_failed", "Choose Both or Only ours with the current revision");
  return db.transaction(async tx => {
    const [account] = await tx.select().from(profiles).where(eq(profiles.userId, userId)).for("update");
    if (!account) throw new ApiError("not_found", "Player profile not found");
    if (account.lineupViewRevision !== input.expectedPreferenceRevision) {
      throw new ApiError("lineup_conflict", "Your view choice changed. Refresh before saving");
    }
    if (account.lineupViewMode === input.mode) return account.lineupViewRevision;
    const revision = account.lineupViewRevision + 1;
    await tx.update(profiles).set({ lineupViewMode: input.mode, lineupViewRevision: revision })
      .where(eq(profiles.userId, userId));
    return revision;
  });
}

export async function updateMatchLineupView(db: Db, userId: string, matchId: string, input: UpdateMatchLineupViewInput) {
  const parsed = updateMatchLineupViewInput.safeParse(input);
  if (!parsed.success) throw new ApiError("validation_failed", "Choose a lineup view with the current revision");
  return db.transaction(async tx => {
    const [match] = await tx.select().from(matches).where(eq(matches.id, matchId)).for("update");
    if (!match) throw new ApiError("not_found", "Match not found");
    await assertMatchSquadsAvailable(tx, match);
    if (match.homeMinPlayers === null) throw new ApiError("forbidden", "This match uses the legacy lineup view");
    await lineupContext(tx, match, userId, "preference", input.sideSquadId);
    const [account] = await tx.select().from(profiles).where(eq(profiles.userId, userId)).for("update");
    if (!account) throw new ApiError("not_found", "Player profile not found");
    if (account.lineupViewRevision !== input.expectedPreferenceRevision) {
      throw new ApiError("lineup_conflict", "Your view choice changed. Refresh before saving");
    }
    const key = and(eq(lineupPreferences.userId, userId), eq(lineupPreferences.matchId, matchId),
      eq(lineupPreferences.squadId, input.sideSquadId));
    const [existing] = await tx.select().from(lineupPreferences).where(key);
    if ((existing?.mode ?? null) === input.mode) return account.lineupViewRevision;
    if (input.mode === null) await tx.delete(lineupPreferences).where(key);
    else await tx.insert(lineupPreferences).values({ userId, matchId, squadId: input.sideSquadId, mode: input.mode })
      .onConflictDoUpdate({ target: [lineupPreferences.userId, lineupPreferences.matchId, lineupPreferences.squadId],
        set: { mode: input.mode, updatedAt: new Date() } });
    const revision = account.lineupViewRevision + 1;
    await tx.update(profiles).set({ lineupViewRevision: revision }).where(eq(profiles.userId, userId));
    return revision;
  });
}
