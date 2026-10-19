import { matchDetailSchema, rsvpInput } from "@campus-ball/shared";
import { getDb } from "@campus-ball/db";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { setRsvp } from "@/server/match/rsvp";
import { createMatchService } from "@/server/match/service";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const input = await parseJson(request, rsvpInput);
    const { id: rawId } = await params;
    const id = parseId(rawId);
    await setRsvp(getDb(), {
      matchId: id,
      userId,
      requested: input.rsvp,
      squadId: input.squadId,
      arrangedArrivalAt: input.arrangedArrivalAt,
    });
    return matchDetailSchema.parse(await createMatchService().get(id, userId));
  });
}
