import { getDb } from "@campus-ball/db";
import { myProfileSchema, updateAccountLineupViewInput } from "@campus-ball/shared";
import { apiResponse, parseJson, requireUserId } from "@/server/http";
import { updateAccountLineupView } from "@/server/lineup/preferences";
import { createPlayerService } from "@/server/player/service";
export async function PUT(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const input = await parseJson(request, updateAccountLineupViewInput);
    const db = getDb();
    await updateAccountLineupView(db, userId, input);
    return myProfileSchema.parse(await createPlayerService(db).getMine(userId));
  });
}
