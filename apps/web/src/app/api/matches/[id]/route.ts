import { matchDetailSchema, updateMatchDetailsInput } from "@campus-ball/shared";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { createMatchService } from "@/server/match/service";
import { supportsBuild20, supportsSocialPlatform } from "@/server/client-build";
import { matchReadResponse } from '@/server/match/read-validator';
import { getDb } from '@campus-ball/db';
import { recordRatingScreenSeen } from '@/server/rating/screen-seen';
import { maybeRevealRatingsEarly } from '@/server/rating/service';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (new URL(request.url).searchParams.get('ratingScreen') === '1') {
    const response = await apiResponse(async () => {
      const userId = await requireUserId(request);
      const { id: rawId } = await params;
      const id = parseId(rawId);
      const side = new URL(request.url).searchParams.get('sideSquadId');
      const service = createMatchService();
      const load = () => service.get(id, userId, side === null ? undefined : parseId(side),
        supportsBuild20(request), supportsSocialPlatform(request));
      const openedAt = new Date();
      const detail = matchDetailSchema.parse(await load());
      await recordRatingScreenSeen(getDb(), detail, userId, openedAt);
      await maybeRevealRatingsEarly(getDb(), id);
      return matchDetailSchema.parse(await load());
    });
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }
  return matchReadResponse(request, async userId => {
    const { id: rawId } = await params;
    const id = parseId(rawId);
    const side = new URL(request.url).searchParams.get("sideSquadId");
    const build20 = supportsBuild20(request);
    const service = createMatchService();
    return matchDetailSchema.parse(await service.get(
      id, userId, side === null ? undefined : parseId(side), build20, supportsSocialPlatform(request),
    ));
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const { id: rawId } = await params;
    const input = await parseJson(request, updateMatchDetailsInput);
    return matchDetailSchema.parse(await createMatchService().updateDetails(parseId(rawId), input, userId));
  });
}
