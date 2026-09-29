import { getDb } from "@campus-ball/db";
import { createSquadVenueInput, venueSchema } from "@campus-ball/shared";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { createSquadVenue } from "@/server/venue/service";

export async function POST(request: Request, context: RouteContext<"/api/squads/[id]/venues">) {
  return apiResponse(async () => {
    const [userId, { id }] = await Promise.all([requireUserId(request), context.params]);
    return venueSchema.parse(await createSquadVenue(getDb(), {
      squadId: parseId(id),
      userId,
      input: await parseJson(request, createSquadVenueInput),
    }));
  }, { status: 201 });
}
