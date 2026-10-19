import type { MatchSummary } from '@campus-ball/shared/contract';

import { latestHomeResult } from './home-result-banner';
import { latestHomeReveal } from './home-reveal';
import { orderMatches } from './match';

/**
 * **The matches Home draws something for that only a full detail can supply — #279 fix 1.**
 *
 * Home used to fetch `getMatch` for every match the list had just returned, so a squad with a long
 * history paid one request per game on every load and every refresh. Checked component by
 * component, almost everything Home draws reads only summary fields. Exactly two things do not:
 *
 * - **the next match** — `SquadNextMatch` draws the pitch from `players` and `lineup`, and the wide
 *   web's squad card counts the viewer's side and bench from `players`;
 * - **the latest reveal** — `HomeRevealNotice` names the MVP winners from `mvpResult` and counts
 *   raters from `ratingReceived`;
 * - **the latest played result** — its card's `resultCardVersion`. The list stamps one row only,
 *   chosen server-side by kickoff before any played-evidence check, so it can stamp a newer match
 *   Home skips (nobody present) or order by kickoff where Home orders by full time. The detail
 *   always carries the stamp, so the card Home actually draws keeps its cache-busting version
 *   (#300 review).
 *
 * They are chosen here with **the same functions the screen renders with**, so the match that gets
 * a detail is by construction the match Home shows it for. A second definition of "next" or "the
 * reveal" could disagree with the screen's and leave a card with nothing to draw.
 *
 * At most three ids, and **never the same one twice**: `orderMatches` drops every finished match, so
 * next never coincides with the other two, but the latest result is often the latest reveal too.
 */
export function homeDetailIds(matches: readonly MatchSummary[], now: Date): string[] {
  const ids = [
    orderMatches([...matches])[0]?.id,
    latestHomeReveal(matches, now)?.id,
    latestHomeResult(matches, false, now)?.id,
  ].filter((id): id is string => id != null);
  return [...new Set(ids)];
}
