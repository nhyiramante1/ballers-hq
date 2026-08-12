import type { ReliabilityBadge } from "../types";

const HISTORY_LIMIT = 20;
const RECENCY_FACTOR = 0.95;
const PRIOR_SHOW_RATE = 0.8;
const PRIOR_WEIGHT = 3;

export type MatchOutcome = {
  kickoffAt: Date;
  attendance: "present" | "late" | "no_show";
  checkedInAt: Date | null;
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
        showedUp(outcome) && outcome.checkedInAt !== null,
    )
    .map((outcome) => (outcome.checkedInAt.getTime() - outcome.kickoffAt.getTime()) / 60_000)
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

export function reliabilityBadge(
  rate: number,
  matchesPlayed: number,
): ReliabilityBadge {
  if (matchesPlayed < 3) {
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
