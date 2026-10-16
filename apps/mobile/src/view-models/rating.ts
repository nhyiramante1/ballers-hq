import { STARS_MAX, STARS_MIN } from '@campus-ball/shared';
import type { MatchDetail, MatchPlayer, SquadCrestChoice } from '@campus-ball/shared/contract';
import { attended } from '@campus-ball/shared/rating';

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
    player.showAsRatingCandidateToViewer === true &&
    attended(player) &&
    player.userId !== null &&
    player.userId !== viewerUserId);
}

/** MVP permits attended accountless guests, unlike skill ratings, and trusts server projection. */
export function mvpCandidates(detail: MatchDetail): MatchPlayer[] {
  return detail.players.filter((player) => player.showAsMvpCandidateToViewer === true);
}

/** Empty copy without disclosing whether an opponent opted out or a block exists. */
export function ratingEmptyNotice(
  detail: MatchDetail,
  viewerUserId: string | null,
): string {
  const anotherCheckedInAccount = detail.players.some((player) =>
    attended(player) &&
    player.userId !== null &&
    player.userId !== viewerUserId);
  return anotherCheckedInAccount
    ? "No players are available to rate."
    : "Nobody else checked in to this match.";
}

/** Quietly explains why an accepted squad opponent has no rating cards without naming an opt-out. */
export function opponentRatingConsentNotice(
  detail: MatchDetail,
  viewerUserId: string | null,
): string | null {
  const away = detail.awaySquad ?? null;
  if (away === null) return null;
  const viewerSquadId = detail.players.find((player) => player.userId === viewerUserId)?.squadId
    ?? null;
  const opponent = viewerSquadId === detail.squad.id
    ? away
    : viewerSquadId === away.id
      ? detail.squad
      : null;
  if (opponent === null) return null;
  const opponentIsOffered = rateableTeammates(detail, viewerUserId)
    .some((player) => player.squadId === opponent.id);
  return opponentIsOffered
    ? null
    : `${opponent.name} players appear here if they allow cross-squad ratings.`;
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
  if (stars < 1 || stars > 5) return 'A rating is between 20 and 100.';
  // A whole 0–100 point maps to 0.05 internal stars. Round before checking binary precision.
  if (Math.round(stars * 1000) % 50 !== 0) return 'Ratings go in whole points out of 100.';
  return null;
}

/** The ten-point figure a star rating is shown as: 5★ is 10.0 and 2★ is 4.0. */
export function starsAsTenScale(stars: number): number {
  return Math.round(stars * 2 * 10) / 10;
}

/**
 * **Reads what somebody typed into the ten-point box — CV-130.**
 *
 * The owner wanted football's conventional notation available beside the stars, and was explicit
 * that the two must agree: *"the same looking rating on both surfaces must be applied the same in
 * the backend."* So this is only a change of units — ten-scale halves to stars — never a second
 * opinion about what a rating is worth.
 *
 * **The floor is 2.0, not 0.** `STARS_MIN` is 1, so one star is the worst rating the scale can
 * express and `2.0/10` is its ten-point name. A box captioned "/10" that quietly accepted `1.5`
 * would be promising a range the rest of the product cannot store; refusing it and saying so is
 * the honest half of offering the control at all.
 */
export function tenScaleRefusal(raw: string): { stars: number } | { message: string } {
  const trimmed = raw.trim();
  if (trimmed === '') return { message: 'Type a rating out of 10.' };
  if (!/^\d{1,2}(\.\d)?$/.test(trimmed)) return { message: 'Use a number like 8.7.' };
  const ten = Number(trimmed);
  if (ten < STARS_MIN * 2 || ten > STARS_MAX * 2) {
    return { message: `A rating is between ${(STARS_MIN * 2).toFixed(1)} and ${(STARS_MAX * 2).toFixed(1)}.` };
  }
  const stars = Math.round((ten / 2) * 100) / 100;
  const refusal = starRefusal(stars);
  return refusal ? { message: refusal } : { stars };
}

export function hundredScaleRefusal(raw: string): { stars: number } | { message: string } {
  const trimmed = raw.trim();
  if (trimmed === '') return { message: 'Type a rating out of 100.' };
  if (!/^\d{1,3}$/.test(trimmed)) return { message: 'Use a whole number like 87.' };
  const points = Number(trimmed);
  if (points < STARS_MIN * 20 || points > STARS_MAX * 20) return { message: `A rating is between ${STARS_MIN * 20} and ${STARS_MAX * 20}.` };
  const stars = Math.round(points * 5) / 100;
  const refusal = starRefusal(stars);
  return refusal ? { message: refusal } : { stars };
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
  viewer: {
    canRate: boolean;
    hasRatedTeammates?: boolean;
    hasRatingCandidates?: boolean;
    hasVotedMvp?: boolean;
  };
}>(recent: readonly T[]): T | null {
  return recent.find((match) =>
    match.viewer.canRate &&
    match.viewer.hasRatingCandidates !== false &&
    !match.viewer.hasRatedTeammates &&
    !match.viewer.hasVotedMvp) ?? null;
}

/**
 * Whether a recent row should say you rated it, still owe it, or say nothing — CV-152.
 *
 * **Owner:** *"once you have rated a match should show that you have rated with like some sort of
 * a badge or something?"* Recent showed the prompt for the one match awaiting a rating and said
 * nothing about the rest, so a rated match and an unrated one looked identical the moment the
 * prompt moved on.
 *
 * **Three states, and the third is the one worth naming.** `null` is not "unrated" — it is *this
 * question does not apply to you*: a match you never checked into, or whose ratings have already
 * been revealed. Marking those "not rated" would invent an obligation the server would refuse to
 * let anyone discharge, which is the dead-control shape this codebase keeps rejecting.
 *
 * **`hasRatedTeammates` alone decides `rated`, deliberately without consulting `canRate`.**
 * `canRate` is the *window* — `ratingWindowIsOpen`, which closes at the reveal — while having
 * rated is a fact that does not expire. Gating the badge on the window would erase the owner's
 * badge from every match the moment its reveal passed, which is precisely when somebody scrolling
 * back would want it. `unrated` does consult the window, because an obligation you can no longer
 * meet is not one worth showing.
 *
 * A `viewer` shape rather than a whole match: this is the only part either renderer needs, and it
 * keeps the function callable from a test without building a `MatchDetail`.
 */
export function ratingMark(
  viewer: { canRate: boolean; hasRatedTeammates?: boolean; hasRatingCandidates?: boolean },
): 'rated' | 'unrated' | null {
  if (viewer.hasRatedTeammates) return 'rated';
  return viewer.canRate && viewer.hasRatingCandidates !== false ? 'unrated' : null;
}

export type RatingSquadGroup = {
  key: string;
  /** Null means "no heading": an ordinary match, or players the data cannot attribute. */
  squad: { name: string; crest: SquadCrestChoice | null } | null;
  /** Marked with the same star the viewer's own player carries. */
  isViewers: boolean;
  label: string | null;
  players: MatchPlayer[];
};

/**
 * **Rating a squad match, grouped by squad — owner review 3.**
 *
 * **Owner:** *"ratings screens for svs should show opposing team and then home team separated…
 * squad a with crest with their pill and squad b you scroll to at the bottom with their name and
 * crest… and then your squad always shows first so the opposing squad is the one that has to be
 * scrolled to."*
 *
 * One flat list of everybody who checked in is fine when everybody was on one pitch together as a
 * single squad. In a squad match it asks the rater to remember which of sixteen names was on their
 * side, which is exactly the thing the pitch already knows.
 *
 * **An ordinary match keeps one unlabelled group**, so nothing changes for the matches that were
 * never two squads.
 *
 * **Players the data cannot attribute get their own trailing group rather than being folded into
 * one side.** A guest added by a host may carry no `squadId`, and putting them under a crest would
 * be inventing which squad they played for — on a screen whose whole output is attributed judgement
 * about named people.
 */
export function rateableSquadGroups(
  detail: MatchDetail,
  viewerUserId: string | null,
): RatingSquadGroup[] {
  const players = rateableTeammates(detail, viewerUserId);
  const away = detail.awaySquad ?? null;
  if (away === null) {
    return players.length === 0
      ? []
      : [{ key: 'all', squad: null, isViewers: false, label: null, players }];
  }

  /**
   * **The server decides who is rateable; this only groups them.** Cross-squad rating shipped with
   * per-person consent, and the server projects `showAsRatingCandidateToViewer` from the same
   * predicate its write enforces (side, block, window, the ratee's opt-in). Re-deriving any of that
   * here is how the screen previously offered cards the server refused — so an opponent appears
   * exactly when the server marked them, grouped below the viewer's own squad.
   */
  const viewerSquadId = detail.players.find((player) => player.userId === viewerUserId)?.squadId
    ?? null;
  const ordered = viewerSquadId === away.id ? [away, detail.squad] : [detail.squad, away];
  const groups: RatingSquadGroup[] = ordered.map((squad) => ({
    key: squad.id,
    squad: { name: squad.name, crest: squad.crest },
    isViewers: squad.id === viewerSquadId,
    label: null,
    players: players.filter((player) => player.squadId === squad.id),
  })).filter((group) => group.players.length > 0);

  const unattributed = players.filter((player) =>
    player.squadId !== detail.squad.id && player.squadId !== away.id);
  if (unattributed.length > 0) {
    groups.push({ key: 'unattributed', squad: null, isViewers: false, label: 'Also played', players: unattributed });
  }
  return groups;
}
