import { playerSummarySchema } from "@campus-ball/shared";
import { apiResponse, parseId, requireUserId } from "@/server/http";
import { createPlayerService } from "@/server/player/service";
import { supportsSocialPlatform } from "@/server/client-build";

export async function GET(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    /**
     * CV-79. Absent means every registered profile — the invite picker's question. Present
     * means one squad's members, which is what the Squad tab asks now that "squad" no longer
     * means "everybody".
     */
    const rawSquadId = new URL(request.url).searchParams.get("squadId");
    const squadId = rawSquadId === null ? undefined : parseId(rawSquadId);
    const rawQuery = new URL(request.url).searchParams.get("q")?.trim();
    if (rawQuery !== undefined && rawQuery.length < 2) return [];
    const query = rawQuery && rawQuery.length >= 2 ? rawQuery : undefined;
    return playerSummarySchema.array().parse(await createPlayerService().list(
      squadId, userId, query, supportsSocialPlatform(request),
    ));
  });
}
