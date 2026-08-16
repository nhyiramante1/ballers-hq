import { getDb } from "@campus-ball/db";
import { squadSearchResultSchema } from "@campus-ball/shared";
import { apiResponse, requireUserId } from "@/server/http";
import { searchSquads } from "@/server/squad/membership";

/**
 * `GET /api/squads/search?q=` — global discovery.
 *
 * **Still session-gated even though the results are public-safe.** The brief makes squads
 * globally searchable so joining needs no invitation, which is about who may *find* a squad,
 * not about who may call this endpoint. Leaving it open would publish a searchable index of
 * every group in the product to anybody who found the URL, and the only caller is a
 * signed-in Squad tab.
 *
 * The response is `squadSearchResultSchema` — a name, a handle and a size, never a roster.
 */
export async function GET(request: Request) {
  return apiResponse(async () => {
    await requireUserId(request);
    const query = new URL(request.url).searchParams.get("q") ?? "";
    const results = await searchSquads(getDb(), query);
    return squadSearchResultSchema.array().parse(results);
  });
}
