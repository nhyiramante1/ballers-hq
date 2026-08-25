import { getDb } from "@campus-ball/db";
import { squadSearchResultSchema } from "@campus-ball/shared";
import { apiResponse, requireUserId } from "@/server/http";
import { popularSquads } from "@/server/squad/membership";

/**
 * `GET /api/squads/popular` — CV-135, the three most popular public squads.
 *
 * **Session-gated for the same reason `/api/squads/search` is**: the results are public-safe,
 * but the endpoint is not — leaving it open would publish a ranked index of every group in the
 * product to anybody who found the URL. The only caller is onboarding, already behind sign-in.
 *
 * The response is `squadSearchResultSchema`, the same narrow shape search returns — a stranger
 * sees a name, a handle and a size, never a roster.
 */
export async function GET(request: Request) {
  return apiResponse(async () => {
    await requireUserId(request);
    const rawLimit = new URL(request.url).searchParams.get("limit");
    const limit = rawLimit === null ? undefined : Number(rawLimit);
    const results = await popularSquads(getDb(), limit);
    return squadSearchResultSchema.array().parse(results);
  });
}
