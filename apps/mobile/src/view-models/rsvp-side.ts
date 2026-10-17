import type { MatchDetail } from '@campus-ball/shared/contract';

export type RsvpSide = { id: string; name: string };

/** The server asks only unassigned dual members to choose; never infer it from RSVP. */
export function rsvpSideOptions(match: Pick<MatchDetail, 'viewer' | 'squad' | 'awaySquad'>): readonly RsvpSide[] | null {
  if (match.viewer.sideSelectionNeeded !== true || match.viewer.viewerSquadId != null || !match.awaySquad) return null;
  return [match.squad, match.awaySquad];
}
