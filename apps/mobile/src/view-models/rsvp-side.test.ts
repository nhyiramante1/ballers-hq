import { describe, expect, it } from 'vitest';
import type { MatchDetail } from '@campus-ball/shared/contract';
import { rsvpSideOptions } from './rsvp-side';

const match = {
  squad: { id: 'home', name: 'Home squad' },
  awaySquad: { id: 'away', name: 'Away squad' },
  viewer: { sideSelectionNeeded: true, viewerSquadId: null },
  opponentResponse: { status: 'accepted', respondedAt: null },
} as MatchDetail;

describe('RSVP side requirement', () => {
  it.each(['pending', 'declined'] as const)('does not offer the unavailable away side while %s', status => {
    expect(rsvpSideOptions({ ...match, opponentResponse: { status, respondedAt: null } })).toBeNull();
  });
  it('does not infer acceptance from absent response data', () => {
    expect(rsvpSideOptions({ ...match, opponentResponse: null })).toBeNull();
  });
  it('offers both named sides for an unassigned dual member', () => {
    expect(rsvpSideOptions(match)).toEqual([match.squad, match.awaySquad]);
  });
  it.each([false, undefined])('does not invent a requirement when the server says %s', flag => {
    expect(rsvpSideOptions({ ...match, viewer: { ...match.viewer, sideSelectionNeeded: flag } })).toBeNull();
  });
  it.each(['home', 'away'])('preserves a side already selected: %s', viewerSquadId => {
    expect(rsvpSideOptions({ ...match, viewer: { ...match.viewer, viewerSquadId } })).toBeNull();
  });
  it('does not offer a choice without an away squad', () => {
    expect(rsvpSideOptions({ ...match, awaySquad: null })).toBeNull();
  });
});
