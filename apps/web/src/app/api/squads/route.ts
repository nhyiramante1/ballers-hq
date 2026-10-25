import { getDb } from "@campus-ball/db";
import { createSquadInput, squadSchema } from "@campus-ball/shared";
import { apiResponse, parseJson, requireUserId } from "@/server/http";
import { createSquad, listMySquads } from "@/server/squad/membership";
import { notifyRecruitQualified } from '@/server/push/recruiting-events';
import { bestEffortApnsSender } from '@/server/push/runtime';

/**
 * `GET /api/squads` — the squads you belong to, which the Squad tab's switcher lists.
 *
 * CB-34. This and its three siblings are the routes CB-28's contract entries were missing:
 * `listMySquads`, `searchSquads`, `createSquad` and `joinSquad` all existed on `MatchApi` and
 * in the http client, and every one of them 404'd.
 */
export async function GET(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const squads = await listMySquads(getDb(), userId);
    return squadSchema.array().parse(squads);
  });
}

/** `POST /api/squads` — create one and join it, in the same transaction. */
export async function POST(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const input = await parseJson(request, createSquadInput);
    const db = getDb();
    const squad = await createSquad(db, { userId, input });
    await notifyRecruitQualified(db, bestEffortApnsSender(), userId);
    return squadSchema.parse(squad);
  });
}
