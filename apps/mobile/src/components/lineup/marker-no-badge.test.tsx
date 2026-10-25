import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-symbols', () => ({ SymbolView: (props: unknown) => ({ type: 'symbol-view', props }) }));
vi.mock('expo-image', () => ({ Image: 'Image' }));

import { AchievementBadge } from '@/components/player/achievement-badge';
import { LineupMarkerContent } from './marker-content';

const colour = { shirt: '#1b8f4d', trim: '#ffffff', number: '#ffffff' } as never;

function contains(node: unknown, type: unknown): boolean {
  if (Array.isArray(node)) return node.some(child => contains(child, type));
  if (node === null || typeof node !== 'object') return false;
  const element = node as ReactElement<{ children?: unknown }>;
  return element.type === type || contains(element.props?.children, type);
}

/** Owner, standing rule restated 2026-10-25: no badges on formation lineups. #363 had added one. */
describe('formation marker', () => {
  it.each(['founder', 'recruiter'] as const)('never draws the %s badge, even for a player who shows it elsewhere', badge => {
    const marker = LineupMarkerContent({
      player: {
        id: 'p1', userId: 'u1', displayName: 'Ama Boateng', avatarUrl: null, rsvp: 'in', rsvpAt: '', source: 'app',
        isVerified: true, checkedInAt: null, attendance: 'present', onMyWayAt: null, onMyWayEtaMin: null, team: 'a',
        lineupSlot: null, badge: 'new', rating: 70, jerseyNo: 9, preferredPositions: ['mid'],
        displayedBadge: badge, isFoundingMember: true,
      } as never,
      colour, isViewer: false, showArrival: false,
    });
    expect(contains(marker, AchievementBadge)).toBe(false);
  });
});
