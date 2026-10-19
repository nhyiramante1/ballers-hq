import type { MatchDetail } from '@campus-ball/shared/contract';

import { hasPlayedEvidence } from '@/view-models/home-history';

export const HOME_REVEAL_WINDOW_MS = 48 * 60 * 60_000;

export function latestHomeReveal(matches: readonly MatchDetail[], now = new Date()): MatchDetail | null {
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
