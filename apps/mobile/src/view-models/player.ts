import type { PlayerSummary } from '@campus-ball/shared/contract';
import { RELIABILITY_MIN_MATCHES } from '@campus-ball/shared/reliability';
import { LATE_AFTER_MS } from '@campus-ball/shared/match-rules';

export type PlayerBlockState = 'unknown' | 'blocked' | 'clear';

/**
 * Reporting is available only after the safety-state read proves the viewer has not already
 * blocked this player. An unreadable state must fail closed: offering Report there can put a
 * no-op action beside a relationship that is already cut off.
 */
export function showsReportPlayer(blockState: PlayerBlockState): boolean {
  return blockState === 'clear';
}

const badgeOrder: Record<PlayerSummary['badge'], number> = {
  always: 0,
  usually: 1,
  flaky: 2,
  new: 3,
};

export function sortPlayers(players: PlayerSummary[]): PlayerSummary[] {
  return [...players].sort((a, b) =>
    badgeOrder[a.badge] - badgeOrder[b.badge] || a.displayName.localeCompare(b.displayName),
  );
}

export function ratingCopy(player: Pick<PlayerSummary, 'rating' | 'isProvisional'>): string {
  if (player.rating === null) return 'Rating hidden';
  return `${Math.round(player.rating)}${player.isProvisional ? ' · provisional' : ''}`;
}

export function showRateCopy(rate: number | null, matchesPlayed = Number.POSITIVE_INFINITY): string {
  if (rate === null) return 'New';
  /**
   * **CV-73. Below the badge's own threshold this states the record instead of a rate**, because
   * a percentage there is not a measurement of anybody.
   *
   * The owner reported "85% show rate" beside "Matches played: 1" and said, correctly, that one
   * game cannot produce 85%. It is not a bug in the arithmetic: `showRate` shrinks toward
   * `PRIOR_SHOW_RATE` 0.8 with `PRIOR_WEIGHT` 3, so one attended match gives
   * `(1 + 3×0.8) / (1 + 3)` — exactly 0.85. The model is right and the **label was lying**: it
   * presents a prior as an observed frequency, on a screen that says "New — no history yet" two
   * lines above and "Matches played: 1" one line below.
   *
   * **The threshold is `reliabilityBadge`'s own**, not a new one. That function already refuses
   * to characterise anybody under three matches, and this tile was the one presentation ignoring
   * the gate the rest of the product respects.
   *
   * **The count is shown rather than the tile being hidden**, which keeps the owner's 2026-08-13
   * decision that your own profile shows your real standing: self-knowledge is not a public
   * judgement. "1 of 3" is true, is the same information the gate is waiting on, and tells you
   * what makes it resolve.
   */
  if (matchesPlayed < RELIABILITY_MIN_MATCHES) {
    return `${matchesPlayed} of ${RELIABILITY_MIN_MATCHES} games`;
  }
  return `${Math.round(rate * 100)}% show rate`;
}

/**
 * Rating split into the number and its qualifier.
 *
 * `ratingCopy` fuses them into "80 · provisional", which forces both to the same type
 * size. On the player card the number is the dominant object — it is what the whole
 * rating engine exists to produce — and "provisional" is a footnote on it, so they
 * have to be renderable at different weights.
 */
export function ratingParts(
  player: Pick<PlayerSummary, 'rating' | 'isProvisional'>,
): { value: string | null; qualifier: string | null } {
  if (player.rating === null) return { value: null, qualifier: 'Rating hidden' };
  return {
    value: String(Math.round(player.rating)),
    qualifier: player.isProvisional ? 'Provisional' : null,
  };
}

const badgeLabels: Record<PlayerSummary['badge'], string> = {
  always: 'Always shows',
  usually: 'Usually shows',
  flaky: 'Sometimes misses',
  new: 'New — no history yet',
};

export function badgeLabel(badge: PlayerSummary['badge']): string {
  return badgeLabels[badge];
}

/**
 * Re-exported from `@campus-ball/shared/reliability`, which is now canonical — it sits
 * beside `reliabilityBadge`, the function that decides the tiers, with a sweep test
 * asserting exactly one tier earns a mark so a new tier cannot quietly default to
 * labelled.
 *
 * The product rationale is kept here because it is screen-level and the shared module's
 * comment is deliberately shorter. Positive-only, by owner decision (2026-08-13):
 * reliability is real information and the product turns on it, but there is a difference
 * between the app helping you judge a count and the app publishing a verdict on a named
 * friend. The top tier gets a mark; nobody gets a negative one.
 *
 * The signal is not lost — it moves to where it does its work without naming anyone:
 * `squadSummary` carries the aggregate, list order carries the ranking, and expected
 * turnout on the match screens is computed from the same show rates.
 *
 * This governs other people's rows only. Your own profile shows your full show rate,
 * because self-knowledge is not a public judgement.
 */
export { showsReliabilityMark } from '@campus-ball/shared/reliability';

/**
 * The show rate as it appears on someone else's row in the squad list.
 *
 * An earlier pass removed this entirely, on the reasoning that a precise figure beside a
 * named friend is a grade. The owner overruled it on 2026-08-13 with a better argument:
 * **a number is honest and can be improved as time goes.** That is literally true of this
 * implementation — `showRate` is recency-weighted and smoothed toward a prior, so it moves
 * every match played. A badge is a threshold: you sit at `flaky` until you cross 0.7 and
 * then it jumps. The percentage rewards turning up; the label only records that you did
 * not.
 *
 * It appears on **every** row, including the marked ones. If only the unmarked rows
 * carried a number, the number would itself become the mark of the less reliable — the
 * exact thing the positive-only rule exists to prevent.
 *
 * The `new` badge is returned by `reliabilityBadge` precisely when `matchesPlayed < 3`, so
 * reading the badge reuses that cut rather than restating the threshold here. A percentage
 * derived from one or two outcomes is mostly the smoothing prior, and printing it would
 * put a confident-looking number on the player who has earned the least of it.
 */
export function squadShowRateCopy(player: Pick<PlayerSummary, 'badge' | 'showRate'>): string {
  return player.badge === 'new' ? 'New' : showRateCopy(player.showRate);
}

/**
 * One line for the top of the squad screen. Counts the players you can actually rely
 * on rather than just the headcount, which is the same distinction the match screens
 * make between "confirmed" and "likely".
 *
 * **The total is `Squad.memberCount`, never `players.length` — owner 2026-09-25: the header said
 * 9 members and this line said 8 players.** `players` is the privacy-filtered roster (someone who
 * blocked you, or a suspended profile, is not in it), so its length cannot be the squad's size;
 * `squad/manage.tsx` settled that rule and this line had not followed it. "Members" matches the
 * selector above it, so the two read as the same number because they are.
 *
 * **No "0 always show".** A count of nobody is not information, and on a new squad it read as a
 * verdict. The clause appears once somebody has earned it.
 */
export function squadSummary(players: PlayerSummary[], memberCount: number): string {
  if (memberCount === 0) return 'No players yet';
  const dependable = players.filter((player) => player.badge === 'always').length;
  const total = `${memberCount} ${memberCount === 1 ? 'member' : 'members'}`;
  return dependable > 0 ? `${total} · ${dependable} always ${dependable === 1 ? 'shows' : 'show'}` : total;
}

export function punctualityCopy(minutes: number | null): string {
  if (minutes === null) return 'No timing history';
  const rounded = Math.round(Math.abs(minutes));
  if (minutes < 0) return rounded === 0 ? 'Usually on time' : `Usually ${rounded} min early`;
  if (minutes * 60_000 >= LATE_AFTER_MS) return `Usually ${rounded} min late`;
  return 'Usually on time';
}
