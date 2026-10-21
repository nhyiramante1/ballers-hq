import { getDb } from '@campus-ball/db';
import { squadVenueSchema } from '@campus-ball/shared';
import { apiResponse, parseId, requireUserId } from '@/server/http';
import { removeSquadVenue } from '@/server/venue/service';

export async function DELETE(request: Request, context: { params: Promise<{ id: string; venueId: string }> }) {
  return apiResponse(async () => {
    const [userId, { id, venueId }] = await Promise.all([requireUserId(request), context.params]);
    return squadVenueSchema.array().parse(await removeSquadVenue(getDb(), { squadId: parseId(id), venueId: parseId(venueId), userId }));
  });
}
