import { getDb } from "@campus-ball/db";
import { venueSchema } from "@campus-ball/shared";
import { apiResponse, requireUserId } from "@/server/http";
import { listActiveVenues } from "@/server/venue/service";

export async function GET(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    return venueSchema.array().parse(await listActiveVenues(getDb(), userId));
  });
}
