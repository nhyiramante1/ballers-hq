import { getDb } from "@campus-ball/db";
import { squadSchema } from "@campus-ball/shared";
import { apiResponse, parseId, requireUserId } from "@/server/http";
import { joinSquad } from "@/server/squad/membership";

/**
 * `POST /api/squads/[id]/join` — immediate for public squads and refused for private ones.
 * Invitation acceptance has its own route and admission flag. No body: the squad comes from
 * the path and the person from the session.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const { id } = await params;
    const squadId = parseId(id);
    return squadSchema.parse(await joinSquad(getDb(), { squadId, userId }));
  });
}
