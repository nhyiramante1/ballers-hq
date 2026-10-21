import { matchDetailSchema, updateMatchVenueInput } from '@campus-ball/shared';
import { apiResponse, parseId, parseJson, requireUserId } from '@/server/http';
import { createMatchService } from '@/server/match/service';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const { id } = await params;
    const input = await parseJson(request, updateMatchVenueInput);
    return matchDetailSchema.parse(await createMatchService().updateVenue(parseId(id), input, userId));
  });
}
