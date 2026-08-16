import { getDb } from "@campus-ball/db";
import { matchDetailSchema } from "@campus-ball/shared";
import { apiResponse, parseId, requireUserId } from "@/server/http";
import { removePlayer } from "@/server/match/remove-player";
import { createMatchService } from "@/server/match/service";

/**
 * `DELETE /api/matches/[id]/players/[playerId]` — the host removes somebody they added.
 *
 * The only non-POST write in this API, and `DELETE` is right rather than stylistic: it is
 * the removal of one subordinate resource, addressed by its own id, and nothing about it
 * needs a body. The collection it hangs off is the same one `addPlayer` posts to.
 *
 * Returns the whole updated `MatchDetail`, like every other write here: removing a confirmed
 * player can drop a locked match below its threshold, so the caller needs the new status and
 * counts rather than an acknowledgement it would have to re-fetch behind.
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; playerId: string }> },
) {
  return apiResponse(async () => {
    const hostId = await requireUserId(request);
    const { id: rawId, playerId: rawPlayerId } = await params;
    const matchId = parseId(rawId);
    const playerId = parseId(rawPlayerId);
    const db = getDb();
    await removePlayer(db, { matchId, playerId, hostId });
    return matchDetailSchema.parse(await createMatchService(db).get(matchId, hostId));
  });
}
