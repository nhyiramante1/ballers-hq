import { matchDetailSchema } from '@campus-ball/shared';
import { getDb } from '@campus-ball/db';
import { apiResponse, parseId, requireUserId } from '@/server/http';
import { createMatchService } from '@/server/match/service';
import { removeMatchFromHistory } from '@/server/match/history-visibility';
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const matchId = parseId((await params).id);
    await removeMatchFromHistory(getDb(), { matchId, userId });
    return matchDetailSchema.parse(await createMatchService().get(matchId, userId));
  });
}
