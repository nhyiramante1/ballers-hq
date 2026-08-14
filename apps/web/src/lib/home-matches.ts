import { getDb } from "@campus-ball/db";
import { createMatchService } from "@/server/match/service";
import type { HomeMatch } from "@/view-models/home";

/**
 * The signed-in home's data read — and the one place the missing summary field is paid for.
 *
 * `service.list(userId)` returns `MatchSummary[]`, and `matchSummarySchema` carries no
 * viewer. The home screen's entire ordering is "the match you are in" versus "one you have
 * not answered", so both halves need `viewer.rsvp` and neither is derivable from a summary:
 * `counts.confirmed` says how many people are in, never whether *you* are.
 *
 * So this re-reads each match through `service.get()`, which returns `MatchDetail` and does
 * carry `viewer`. That is a genuine N+1 and it is deliberate, kept in one function at the
 * page boundary rather than smuggled into a view-model:
 *
 * - It invents no contract field and guesses at nothing.
 * - `list()` *already* loads the full detail for every row — `summary(await loadDetail(...))`
 *   — and then discards `viewer`. The data is computed and thrown away, so the fix is
 *   deleting a narrowing rather than adding a query.
 * - Raised on the board as a Codex dependency. The day `MatchSummary` carries `viewer`,
 *   this whole function becomes `service.list(userId)` and nothing else changes.
 *
 * Sized for a squad, not a directory: `list()` returns upcoming matches for one group of
 * friends, so this is a handful of reads per render, not a page of them. It is wasteful
 * rather than dangerous, and worth removing rather than worth blocking on.
 */
export async function loadHomeMatches(userId: string): Promise<HomeMatch[]> {
  const service = createMatchService(getDb());
  const summaries = await service.list(userId);
  return Promise.all(
    summaries.map(async (summary) => {
      const detail = await service.get(summary.id, userId);
      return { ...summary, viewerRsvp: detail.viewer.rsvp };
    }),
  );
}
