import { getDb } from "@campus-ball/db";
import { addPlayerInput, matchDetailSchema } from "@campus-ball/shared";
import { apiResponse, parseJson, parseId, requireUserId } from "@/server/http";
import { addPlayer } from "@/server/match/add-player";
import { createMatchService } from "@/server/match/service";

/**
 * `POST /api/matches/[id]/players` — the host adds somebody who is not on the app.
 *
 * `routes.addPlayer` and `addPlayerInput` have been in the contract since before any route
 * stood behind them. This is the route, and it is the last of the three "complete path with
 * nothing on the end of it" findings the board has been collecting.
 *
 * Returns the whole updated `MatchDetail` rather than the created row, matching every other
 * write here: the add can cross the lock threshold, so the caller needs the new status and
 * counts, not an acknowledgement it would have to re-fetch behind.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    const hostId = await requireUserId(request);
    const { id: rawId } = await params;
    const matchId = parseId(rawId);
    const input = await parseJson(request, addPlayerInput);
    const db = getDb();
    await addPlayer(db, { matchId, hostId, name: input.name, squadId: input.squadId });
    return matchDetailSchema.parse(await createMatchService(db).get(matchId, hostId));
  });
}
