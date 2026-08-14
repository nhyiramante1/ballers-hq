import { getDb } from "@campus-ball/db";
import { createMatchService, type MatchService } from "@/server/match/service";
import type { HomeMatch } from "@/view-models/home";

/** One list read; viewer-relative state now survives the summary projection. */
export async function loadHomeMatches(
  userId: string,
  service: Pick<MatchService, "list"> = createMatchService(getDb()),
): Promise<HomeMatch[]> {
  return service.list(userId);
}
