import type { PlayerSummary } from '@campus-ball/shared/contract';
import { describe, expect, it } from 'vitest';

import { punctualityCopy, ratingCopy, showRateCopy, sortPlayers } from './player';

function player(displayName: string, badge: PlayerSummary['badge']): PlayerSummary {
  return { id: crypto.randomUUID(), displayName, avatarUrl: null, snapHandle: null, positions: [], jerseyNo: null, rating: 80, isProvisional: false, matchesPlayed: 5, badge, showRate: 0.8, punctualityMinutes: 0 };
}

describe('player view model', () => {
  it('sorts by reliability badge and then display name', () => {
    const values = [player('Yaw', 'new'), player('Kojo', 'usually'), player('Ama', 'always'), player('Abena', 'usually'), player('Kofi', 'flaky')];
    expect(sortPlayers(values).map((value) => value.displayName)).toEqual(['Ama', 'Abena', 'Kojo', 'Kofi', 'Yaw']);
  });

  it('uses New instead of a fabricated zero rate', () => expect(showRateCopy(null)).toBe('New'));
  it('marks provisional ratings', () => expect(ratingCopy({ rating: 81, isProvisional: true })).toBe('81 · provisional'));
  it('formats show rate percentages', () => expect(showRateCopy(0.846)).toBe('85% show rate'));
  it('formats early, late, and missing timing history', () => {
    expect(punctualityCopy(-4)).toBe('Usually 4 min early');
    expect(punctualityCopy(9)).toBe('Usually 9 min late');
    expect(punctualityCopy(null)).toBe('No timing history');
  });
});
