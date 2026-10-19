import { and, eq } from "drizzle-orm";
import { matchPlayers, type Db } from "@campus-ball/db";
import type { OnMyWayInput } from "@campus-ball/shared/contract";
import {
  acceptsMatchActions,
  countsAsConfirmed,
  playerHasArrived,
} from "@campus-ball/shared/match-rules";
import { ApiError } from "../errors";
import { loadMatchForUpdate, recordEvent } from "./repository";
import { deriveStatus } from "./state";

/**
 * "On my way", with an ETA of five, ten or twenty minutes — #273.
 *
 * This is the gentle answer to the arrival nudges: it records that somebody is coming, shows the
 * squad "On my way · 10 min", and stops the asking until that promise runs out. It is **not** a
 * check-in and never becomes one — no geofence, no attendance, nothing that decides whether the
 * match counted. Only arriving does that.
 *
 * ## What it refuses, and why each refusal is a real state rather than defensive noise
 *
 * **Already here.** `playerHasArrived` covers both a check-in and a vouch. Saying "on my way"
 * when the squad has already seen you is not a thing to record, and accepting it would let a
 * stale notification tapped twenty minutes late overwrite the fact that somebody is on the pitch.
 *
 * **Not confirmed.** The nudges only ever reach confirmed players, so only a confirmed player can
 * be answering one. Someone who is `out` or waitlisted saying "on my way" is a contradiction the
 * roster would then have to display.
 *
 * **Match no longer taking changes.** Reuses `acceptsMatchActions` rather than inventing a second
 * idea of "open", which is the mistake `acceptsActions` and `acceptsGuestTapIn` already cost this
 * repo once.
 *
 * ## Saying it again is allowed, and replaces
 *
 * Someone who said five minutes and is still walking should be able to say twenty. Latest wins,
 * the event log keeps every answer, and the reliability maths later has the full picture — three
 * promises and no arrival is exactly the signal it exists for. That is also why nothing here ever
 * clears the pair: `checked_in_at` and `attendance` answer "are they here", so erasing a lapsed
 * promise would only destroy evidence.
 */
export async function sayOnMyWay(
  db: Db,
  args: { matchId: string; userId: string; input: OnMyWayInput; now?: Date },
): Promise<{ onMyWayAt: Date; onMyWayEtaMin: number }> {
  const now = args.now ?? new Date();
  return db.transaction(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    if (loaded.facts.cancelledAt) {
      throw new ApiError("match_cancelled", "This match was cancelled");
    }
    if (!loaded.facts.publishedAt) {
      throw new ApiError("forbidden", "A draft match cannot accept arrival answers");
    }
    const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
    if (!acceptsMatchActions(status)) {
      throw new ApiError("rsvp_closed", "This match is no longer taking changes");
    }

    const [player] = await tx
      .select({
        id: matchPlayers.id,
        rsvp: matchPlayers.rsvp,
        isVerified: matchPlayers.isVerified,
        checkedInAt: matchPlayers.checkedInAt,
        attendance: matchPlayers.attendance,
      })
      .from(matchPlayers)
      .where(and(
        eq(matchPlayers.matchId, args.matchId),
        eq(matchPlayers.userId, args.userId),
      ));
    if (!player || !countsAsConfirmed(player)) {
      throw new ApiError("forbidden", "Only a confirmed player can say they are on the way");
    }
    if (playerHasArrived(player)) {
      throw new ApiError("already_checked_in", "You are already down as here");
    }

    await tx.update(matchPlayers)
      .set({ onMyWayAt: now, onMyWayEtaMin: args.input.etaMinutes, updatedAt: now })
      .where(eq(matchPlayers.id, player.id));
    await recordEvent(tx, {
      kind: "arrival.on_my_way",
      matchId: args.matchId,
      userId: args.userId,
      payload: { playerId: player.id, etaMinutes: args.input.etaMinutes },
    });
    return { onMyWayAt: now, onMyWayEtaMin: args.input.etaMinutes };
  });
}
