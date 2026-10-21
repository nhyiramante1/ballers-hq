import { getDb } from "@campus-ball/db";
import { matchDetailSchema } from "@campus-ball/shared";
import { parseId } from "@/server/http";
import { createMatchService } from "@/server/match/service";
import { supportsBuild20, supportsSocialPlatform } from "@/server/client-build";
import { matchReadResponse } from '@/server/match/read-validator';

/**
 * `GET /api/matches/by-slug/[slug]` — CB-32.
 *
 * A shared link carries a slug and never an id, because `publicMatchSchema` withholds ids
 * from strangers. Without this, a member following a link had to be found by scanning
 * `listMatches`, which stops working the moment squad scoping means they cannot enumerate
 * matches they are not a member of.
 *
 * **The slug is not `parseId`'d.** It is a short opaque token, not a uuid, so validating it
 * as one would reject every real slug. It reaches the query as a bound parameter.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  return matchReadResponse(request, async userId => {
    const { slug } = await params;
    const db = getDb();
    const side = new URL(request.url).searchParams.get("sideSquadId");
    const build20 = supportsBuild20(request);
    const service = createMatchService(db);
    return matchDetailSchema.parse(await service.getBySlug(
      slug, userId, side === null ? undefined : parseId(side), build20, supportsSocialPlatform(request),
    ));
  });
}
