import type { MatchDetail, MatchPlayer } from '@campus-ball/shared/contract';

/**
 * Who a viewer may rate after a match, and what a star value has to be — CV-37's screen half.
 *
 * **Every rule here is the server's, restated so the screen can render an answer instead of a
 * refusal.** The authority is `ratePlayer` in `packages/shared/src/mock` and the route behind it;
 * this file must never be more permissive, and where it is narrower it says so. CV-49 is what a
 * client rule that drifted from a server one costs.
 */

/** The star values the control offers. A subset of the contract — see {@link starRefusal}. */
export const STAR_CHOICES = [1, 2, 3, 4, 5] as const;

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
 * **CB-36 is why this exists.** `MIN_RATERS_TO_APPLY` is 2 on anonymity grounds, and rating is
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
