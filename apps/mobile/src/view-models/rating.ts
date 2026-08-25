import { STARS_MAX, STARS_MIN } from '@campus-ball/shared';
import type { MatchDetail, MatchPlayer } from '@campus-ball/shared/contract';

/**
 * Who a viewer may rate after a match, and what a star value has to be — CV-37's screen half.
 *
 * **Every rule here is the server's, restated so the screen can render an answer instead of a
 * refusal.** The authority is `ratePlayer` in `packages/shared/src/mock` and the route behind it;
 * this file must never be more permissive, and where it is narrower it says so. CV-49 is what a
 * client rule that drifted from a server one costs.
 */

/** The whole-star values the tap row offers — the fast path. Tenths come from {@link stepStars}. */
export const STAR_CHOICES = [1, 2, 3, 4, 5] as const;

/**
 * One tenth of a star, up or down, clamped to the scale — CV-100.
 *
 * **The owner asked for this when the rating flow was written** and
 * `FUTURE_PRODUCT_BRIEF.md` has carried it since: *"A tap on a star is the fast path for whole
 * stars. They may optionally specify a one-decimal score such as `4.3` when they want to be
 * precise."* The read path shipped and the control did not, so this is the missing half rather
 * than a new idea.
 *
 * **It counts in tenths and divides once, and that is the whole reason this is a function.**
 * The obvious implementation is `current + 0.1`, and in binary floating point
 * `4.1 + 0.1 === 4.199999999999999` — which {@link starRefusal} correctly rejects, because it is
 * not a whole tenth. A stepper written the obvious way would be refused by the exact rule that
 * exists to permit it, and would do so only at some values, which is the kind of defect that
 * reaches a device before it reaches a test.
 *
 * Clamped rather than wrapped or refused: a `+` at 5.0 that silently does nothing is honest,
 * where one that jumps to 1.0 is not.
 */
export function stepStars(current: number, direction: 1 | -1): number {
  const tenths = Math.round(current * 10) + direction;
  const lowest = STARS_MIN * 10;
  const highest = STARS_MAX * 10;
  return Math.min(highest, Math.max(lowest, tenths)) / 10;
}

/** Whether a step in this direction would change anything — the control disables itself at the ends. */
export function canStepStars(current: number, direction: 1 | -1): boolean {
  return stepStars(current, direction) !== current;
}

/**
 * How a star value reads back to the person who chose it.
 *
 * Whole values stay whole — *"4 stars"*, not *"4.0 stars"* — because the fast path is most of the
 * traffic and a trailing zero makes a plain tap look like a measurement. A tenth shows its
 * decimal, since that is the only reason somebody used the stepper.
 */
export function starsLabel(stars: number): string {
  return Number.isInteger(stars) ? String(stars) : stars.toFixed(1);
}

/**
 * Whether the rating surface should exist for this viewer at all.
 *
 * `viewer.canRate` is computed by the server and carries the parts a client cannot see — the
 * window being open, and the viewer having checked in. **Trusting it rather than recomputing it
 * is the point**: a second opinion here is a copy that can disagree, and the server refuses
 * anyway. It lives on `viewer` precisely because `matchViewerSchema` exists to let a UI render
 * without re-deriving permissions.
 */
export function canRateMatch(detail: MatchDetail): boolean {
  return detail.viewer.canRate;
}

/**
 * The teammates a viewer may rate, in roster order.
 *
 * Three exclusions, all the server's and each for its own reason:
 *
 * - **not checked in** — attendance is what makes a rating about a game somebody played;
 * - **no `userId`** — guests and host-added players have no account to carry a rating;
 * - **yourself** — `ratePlayer` refuses it, and offering it would be an invitation to a refusal.
 *
 * Returned rather than filtered in the screen so the emptiness is testable: a match where you
 * were the only person to check in produces an empty list, and the screen has to say something
 * about that rather than render nothing.
 */
export function rateableTeammates(
  detail: MatchDetail,
  viewerUserId: string | null,
): MatchPlayer[] {
  return detail.players.filter((player) =>
    player.checkedInAt !== null &&
    player.userId !== null &&
    player.userId !== viewerUserId);
}

/**
 * Why a star value cannot be submitted, or `null` when it can.
 *
 * **The contract accepts one-decimal increments between 1 and 5; this screen offers whole stars
 * only.** That is a deliberate narrowing rather than an oversight — a half-star control is a
 * different interaction and `STARS_MIN`/`STARS_MAX` are the constraint either way — so the
 * refusal covers the whole contract rather than just what the control can produce. If a
 * half-star control lands, this function is already correct for it.
 */
export function starRefusal(stars: number): string | null {
  if (!Number.isFinite(stars)) return 'Pick a rating.';
  if (stars < 1 || stars > 5) return 'A rating is between 1 and 5 stars.';
  if (Math.round(stars * 10) !== stars * 10) return 'Ratings go in tenths of a star.';
  return null;
}

/**
 * The ratings this viewer has already given, as the screen keys them — CV-85.
 *
 * **The screen kept this in local state only, so leaving and returning showed nothing.** The
 * owner reported it as a rating that vanished; it had saved, and the contract had no read path
 * until the fourth amendment added one. This is the seed that makes a revisit honest.
 */
export function ratingsAlreadyGiven(detail: MatchDetail): Record<string, number> {
  return Object.fromEntries(
    detail.viewer.ratingsGiven.map((given) => [given.playerId, given.stars]),
  );
}

/**
 * What the screen can honestly say about a rating once it is stored.
 *
 * **CB-36 is why this exists.** `MIN_RATERS_TO_APPLY` is **3** on anonymity grounds — this
 * comment said 2, which the code never did (`types.ts:65`), and the owner's 2026-08-15
 * correction is the reason it is 3: at two raters an average binds the pair narrowly enough to
 * leak. Only the comment was wrong; fixed in passing under CV-100. Rating is also
 * optional — so a rating from one person moves nothing, and the board's own warning is that
 * ratings may almost never move. **A screen that implies otherwise is lying**, and one that says
 * nothing leaves somebody wondering whether the tap registered.
 *
 * So the copy is about the rating being *recorded*, never about a number changing. The owner's
 * decision that ratings are stored even when a lone rater cannot move them is what makes that
 * honest rather than evasive: the tap did do something, and this says what.
 */
export function ratingStoredNotice(): string {
  return 'Saved. Ratings stay hidden until everyone has had their say.';
}

/**
 * **The recent match this viewer could rate and has not — CV-131.**
 *
 * Owner, walking build 13: *"the only way to rate it is to click the completed icon in recent
 * matches, so a user who doesn't know they can rate players wouldn't rate."* Ratings are the
 * product's memory and they sat behind an unlabelled affordance on a row most people scroll past.
 *
 * **Both halves are required and they are different questions.** `canRate` is the window — the
 * match is rateable, the reveal has not passed, and this viewer checked in. `hasRatedTeammates`
 * is whether they have answered. Prompting on the window alone would keep asking somebody who
 * has already rated, which is the fastest way to make a prompt worth ignoring.
 *
 * **One at a time, the most recent first.** The caller hands in `recentMatches`' output, which is
 * already ordered and already bounded to the recent window; a list of nags is not a prompt.
 */
export function matchAwaitingRating<T extends {
  viewer: { canRate: boolean; hasRatedTeammates?: boolean };
}>(recent: readonly T[]): T | null {
  return recent.find((match) => match.viewer.canRate && !match.viewer.hasRatedTeammates) ?? null;
}
