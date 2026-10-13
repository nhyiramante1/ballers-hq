import type { PlayerSummary } from '@campus-ball/shared/contract';
import { describe, expect, it } from 'vitest';

import { filterSquadMembers } from './squad-member-search';

function player(displayName: string, snapHandle: string | null = null): PlayerSummary {
  return {
    id: displayName,
    displayName,
    nickname: null,
    avatarUrl: null,
    snapHandle,
    positions: [],
    jerseyNo: null,
    rating: 80,
    isProvisional: false,
    matchesPlayed: 5,
    badge: 'flaky',
    showRate: 0.8,
    punctualityMinutes: 0,
    isFoundingMember: false,
    ogBadgeRevealedAt: null,
  };
}

const roster = [
  player('Ama Mensah', 'ama.m'),
  player('Zoë Boateng', 'zoboat'),
  player('Kofi Owusu', 'ko7'),
];

describe('squad member search', () => {
  it('treats an empty or whitespace-only query as the full roster', () => {
    expect(filterSquadMembers(roster, '')).toEqual(roster);
    expect(filterSquadMembers(roster, '   ')).toEqual(roster);
  });

  it('trims the query and matches display names without case or accents', () => {
    expect(filterSquadMembers(roster, '  ZOE  ')).toEqual([roster[1]]);
    expect(filterSquadMembers(roster, 'mens')).toEqual([roster[0]]);
  });

  it('does not produce a mysterious match from a handle hidden by the row', () => {
    expect(filterSquadMembers(roster, 'zoboat')).toEqual([]);
  });

  it('matches a visible social handle with or without its @ prefix', () => {
    expect(filterSquadMembers(roster, 'zoboat', { includeSocialHandle: true })).toEqual([roster[1]]);
    expect(filterSquadMembers(roster, '@ZOBOAT', { includeSocialHandle: true })).toEqual([roster[1]]);
  });

  it('matches a football nickname as well as the name', () => {
    const withNickname = [...roster, { ...player('Kwame Asante'), nickname: 'Speedy' }];
    expect(filterSquadMembers(withNickname, 'speedy').map((p) => p.displayName)).toEqual(['Kwame Asante']);
    expect(filterSquadMembers(withNickname, 'kwame').map((p) => p.displayName)).toEqual(['Kwame Asante']);
  });

  it('preserves roster order when several members match', () => {
    expect(filterSquadMembers(roster, 'o')).toEqual([roster[1], roster[2]]);
  });
});
