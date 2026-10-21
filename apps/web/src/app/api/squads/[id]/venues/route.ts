import { getDb } from "@campus-ball/db";
import { createSquadVenueInput, venueSchema, squadVenueSchema } from "@campus-ball/shared";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { createSquadVenue, listSquadVenues } from "@/server/venue/service";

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

export async function GET(request: Request, context: RouteContext<'/api/squads/[id]/venues'>) {
  return apiResponse(async () => {
    const [userId, { id }] = await Promise.all([requireUserId(request), context.params]);
    return squadVenueSchema.array().parse(await listSquadVenues(getDb(), parseId(id), userId));
  });
}
