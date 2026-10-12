import { remindSquadInput, squadReminderResultSchema } from "@campus-ball/shared";
import { getDb } from "@campus-ball/db";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { remindSquad } from "@/server/match/reach";
import { bestEffortApnsSender } from "@/server/push/runtime";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const input = await parseJson(request, remindSquadInput);
    const { id: rawId } = await params;
    const result = await remindSquad(getDb(), bestEffortApnsSender(), {
      matchId: parseId(rawId),
      userId,
      squadId: input.squadId,
    });
    return squadReminderResultSchema.parse({
      nextAvailableAt: result.nextAvailableAt.toISOString(),
    });
  });
}
