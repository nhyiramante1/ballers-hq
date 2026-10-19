import type { ReliabilityBadge } from "../types";

const HISTORY_LIMIT = 20;
const RECENCY_FACTOR = 0.95;
const PRIOR_SHOW_RATE = 0.8;
const PRIOR_WEIGHT = 3;

export type MatchOutcome = {
  kickoffAt: Date;
  attendance: "present" | "late" | "no_show";
  checkedInAt: Date | null;
  firstCommittedAt?: Date | null;
  arrangedArrivalAt?: Date | null;
  addedAfterFullTimeAt?: Date | null;
};

function showedUp(outcome: MatchOutcome): boolean {
  return outcome.attendance === "present" || outcome.attendance === "late";
}

export function showRate(history: MatchOutcome[]): number {
  const recentHistory = history.slice(0, HISTORY_LIMIT);

  if (recentHistory.length === 0) {
    return PRIOR_SHOW_RATE;
  }

  let showsWeight = 0;
  let confirmedWeight = 0;

  recentHistory.forEach((outcome, index) => {
    const weight = RECENCY_FACTOR ** index;
    confirmedWeight += weight;

    if (showedUp(outcome)) {
      showsWeight += weight;
    }
  });

  return (showsWeight + PRIOR_WEIGHT * PRIOR_SHOW_RATE) / (confirmedWeight + PRIOR_WEIGHT);
}

export function expectedTurnout(rates: number[]): number {
  return rates.reduce((total, rate) => total + rate, 0);
}

export function punctualityMinutes(history: MatchOutcome[]): number | null {
  const offsets = history
    .filter(
      (outcome): outcome is MatchOutcome & { checkedInAt: Date } =>
        showedUp(outcome) && outcome.checkedInAt !== null && !outcome.addedAfterFullTimeAt &&
        !(outcome.firstCommittedAt && outcome.firstCommittedAt >= outcome.kickoffAt),
    )
    .map((outcome) => (outcome.checkedInAt.getTime() - (outcome.arrangedArrivalAt ? outcome.arrangedArrivalAt.getTime() + 10 * 60_000 : outcome.kickoffAt.getTime())) / 60_000)
    .sort((left, right) => left - right);

  if (offsets.length === 0) {
    return null;
  }

  const middle = Math.floor(offsets.length / 2);

  if (offsets.length % 2 === 1) {
    return offsets.at(middle) ?? null;
  }

  const lower = offsets.at(middle - 1);
  const upper = offsets.at(middle);

  if (lower === undefined || upper === undefined) {
    return null;
  }

  return (lower + upper) / 2;
}

/**
 * Whether a reliability tier earns a visible mark beside someone else's name.
 *
 * Only the top tier does. Settled by the owner on 2026-08-13: the top tier gets a mark,
 * nobody gets a negative one, and the honest number — the show rate — carries the rest.
 * A label is a threshold that sticks until you cross it; a percentage moves every match
 * played, so it rewards turning up rather than recording that you did not.
 *
 * This governs how a player appears to *other people*. Your own profile still shows your
 * full show rate, because self-knowledge is not a public judgement.
 *
 * It lives here, beside `reliabilityBadge` which produces the tiers, because the rule
 * spans both surfaces: the mobile squad screen, the shared badge primitive, and the
 * public match page — which is unauthenticated and opened cold from a shared link, so
 * its audience is not the squad but whoever the link reached. It was previously declared
 * three times; they agreed, but one of them being tuned would have made the surfaces
 * disagree silently.
 */
export function showsReliabilityMark(badge: ReliabilityBadge): boolean {
  return badge === "always";
}

/**
 * How many matches before this product will characterise somebody — CV-73.
 *
 * **Exported because it stopped being one function's business.** It was a literal inside
 * `reliabilityBadge`, which was fine while that function was the only thing gating on it. It is
 * not: mobile's "Turning up" tile printed a percentage under the same threshold the badge was
 * refusing to judge at, so a player with one match read "New — no history yet" above "85% show
 * rate". Two presentations of one rule, and only one of them knew the rule.
 *
 * Below this, `showRate` is dominated by `PRIOR_SHOW_RATE` rather than by anything the person
 * did — one attended match yields `(1 + 3×0.8) / (1 + 3)` = 0.85 — which is the right way to
 * model an unknown and the wrong thing to call a show rate.
 */
export const RELIABILITY_MIN_MATCHES = 3;

export function reliabilityBadge(
  rate: number,
  matchesPlayed: number,
): ReliabilityBadge {
  if (matchesPlayed < RELIABILITY_MIN_MATCHES) {
    return "new";
  }

  if (rate >= 0.9) {
    return "always";
  }

  if (rate >= 0.7) {
    return "usually";
  }

  return "flaky";
}
