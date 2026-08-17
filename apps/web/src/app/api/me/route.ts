import { playerSummarySchema, updateProfileInput } from "@campus-ball/shared";
import { apiResponse, parseJson, requireUserId } from "@/server/http";
import { createPlayerService } from "@/server/player/service";

export async function GET(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    return playerSummarySchema.parse(await createPlayerService().get(userId));
  });
}

/**
 * CB-31. Editing your own profile.
 *
 * **`PATCH` rather than `PUT`, and the verb is the contract here**: every field is optional
 * and an omitted one means *leave it alone*. A `PUT` would promise the opposite — replace the
 * resource — so a settings screen sending one changed field would be asking, by the verb, to
 * blank the rest.
 *
 * **The subject is the session user and there is no path parameter to disagree with it.**
 * Nobody can edit anybody else's profile through this route because the route cannot express
 * it, which is a stronger guarantee than a check that has to be right.
 */
export async function PATCH(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const input = await parseJson(request, updateProfileInput);
    return playerSummarySchema.parse(await createPlayerService().update(userId, input));
  });
}
