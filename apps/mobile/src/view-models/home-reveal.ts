import type { MatchDetail, MatchSummary } from '@campus-ball/shared/contract';

import { hasPlayedEvidence } from '@/view-models/home-history';

export const HOME_REVEAL_WINDOW_MS = 48 * 60 * 60_000;

/** A new game removes the previous reveal's prominence, not access to its results. */
export function newerMatchHasKickedOff(matches: readonly MatchSummary[], reveal: MatchSummary, now: Date): boolean {
  const kickoff = Date.parse(reveal.kickoffAt);
  return matches.some(match => match.id !== reveal.id && match.status !== 'draft' && match.status !== 'cancelled'
    && !match.notPlayedAt && Date.parse(match.kickoffAt) > kickoff && Date.parse(match.kickoffAt) <= now.getTime());
}

export function latestHomeReveal(matches: readonly MatchSummary[], now = new Date()): MatchSummary | null {
  return matches.filter(match => {
    if (match.notPlayedAt || match.attendanceUnrecorded) return false;
    if (!hasPlayedEvidence(match) || !match.ratingsRevealedAt || (match.status !== 'completed' && match.status !== 'settled')) return false;
    const revealed = Date.parse(match.ratingsRevealedAt);
    return Number.isFinite(revealed) && now.getTime() >= revealed && now.getTime() < revealed + HOME_REVEAL_WINDOW_MS;
  }).sort((left, right) => Date.parse(right.ratingsRevealedAt!) - Date.parse(left.ratingsRevealedAt!))[0] ?? null;
}

export function homeRevealMvp(match: MatchDetail): string | null {
  if (match.mvpResult?.status !== 'revealed') return null;
  return match.mvpResult.contests.flatMap(contest => contest.outcome.status === 'awarded'
    ? [`${contest.squad ? `${contest.squad.name}: ` : ''}${contest.outcome.winners.map(player => player.displayName).join(' & ')}`]
    : []).join(' · ') || null;
}
