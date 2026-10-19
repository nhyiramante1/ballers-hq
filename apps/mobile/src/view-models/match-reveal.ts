import { revealedDayScore, type RatingAdjustment } from "@campus-ball/shared/rating";
import { MIN_RATERS_TO_APPLY } from '@campus-ball/shared';
import type { MatchDetail, MyProfile } from '@campus-ball/shared/contract';
import { matchTitle } from './match-title';
import { playedOnLabel } from './match';

export type RevealCardHeader = { title: string; summary: string; date: string };
export type PersonalRevealData = {
  header: RevealCardHeader;
  displayName: string;
  nickname: string | null;
  jerseyNo: number | null;
  squadName: string;
  day: number;
  current: number | null;
  adjustment?: RatingAdjustment;
};

export function matchRevealAvailable(match: MatchDetail): boolean {
  if (match.notPlayedAt || match.attendanceUnrecorded) return false;
  if (match.status !== 'completed' && match.status !== 'settled') return false;
  return (match.ratingReceived != null && match.ratingReceived.status !== 'pending')
    || match.mvpResult?.status === 'revealed';
}

export function matchPodiumVersion(match: MatchDetail): string | null {
  return (match as MatchDetail & { podiumCardVersion?: string | null }).podiumCardVersion ?? null;
}

export function personalRevealData(match: MatchDetail, viewerId: string | null, profile: MyProfile | null): PersonalRevealData | null {
  if (!viewerId || !matchRevealAvailable(match) || match.ratingReceived?.status !== 'revealed'
    || match.ratingReceived.raterNames.length < MIN_RATERS_TO_APPLY) return null;
  const ownProfile = profile?.id === viewerId ? profile : null;
  const player = match.players.find(candidate => candidate.userId === viewerId);
  const result = match.result;
  const opponent = match.awaySquad?.name ?? match.opponentName;
  const score = result && (result.status === 'final' || result.status === 'pending') && result.homeScore !== null && result.awayScore !== null
    ? `${result.homeScore}–${result.awayScore}` : null;
  return {
    header: {
      title: match.title?.trim() || matchTitle(match),
      summary: [match.squad.name, score, opponent].filter(Boolean).join(' '),
      date: `${playedOnLabel(match.kickoffAt, match.squad.timezone)} · ${match.venue.name}`,
    },
    displayName: ownProfile?.displayName ?? player?.displayName ?? 'You',
    nickname: ownProfile?.nickname ?? null,
    jerseyNo: ownProfile?.jerseyNo ?? player?.jerseyNo ?? null,
    squadName: (match.viewer.viewerSquadId === match.awaySquad?.id ? match.awaySquad?.name : match.squad.name) ?? match.squad.name,
    day: revealedDayScore(match.ratingReceived)! / 10,
    ...(match.ratingReceived.adjustment ? {adjustment:match.ratingReceived.adjustment} : {}),
    current: ownProfile?.rating ?? player?.rating ?? null,
  };
}

export function insufficientRevealCopy(match: MatchDetail): string {
  const count = match.viewer.ratingsReceivedCount;
  return count == null
    ? 'Not enough teammates rated you this time.'
    : `Not enough teammates rated you this time (${count} of ${MIN_RATERS_TO_APPLY} needed)`;
}
