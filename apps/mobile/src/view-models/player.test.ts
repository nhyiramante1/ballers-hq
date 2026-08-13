import type { PlayerSummary } from '@campus-ball/shared/contract';
import { describe, expect, it } from 'vitest';

import { punctualityCopy, ratingCopy, showRateCopy, sortPlayers, ratingParts, groupPlayersByBadge, squadSummary, badgeLabel } from './player';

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

describe('player card and squad grouping', () => {
  it('separates the rating number from its qualifier so they can be sized apart', () => {
    expect(ratingParts({ rating: 81.4, isProvisional: true })).toEqual({ value: '81', qualifier: 'Provisional' });
    expect(ratingParts({ rating: 81.4, isProvisional: false })).toEqual({ value: '81', qualifier: null });
  });

  it('reports a hidden rating without inventing a number', () => {
    expect(ratingParts({ rating: null, isProvisional: false })).toEqual({ value: null, qualifier: 'Rating hidden' });
  });

  it('groups the squad by reliability in descending dependability', () => {
    const values = [player('Yaw', 'new'), player('Kojo', 'usually'), player('Ama', 'always'), player('Kofi', 'flaky')];
    expect(groupPlayersByBadge(values).map((group) => group.badge)).toEqual(['always', 'usually', 'flaky', 'new']);
  });

  it('drops empty tiers rather than advertising an absence', () => {
    const values = [player('Ama', 'always'), player('Kojo', 'always')];
    const groups = groupPlayersByBadge(values);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.players.map((p) => p.displayName)).toEqual(['Ama', 'Kojo']);
  });

  it('keeps name sorting inside each tier', () => {
    const values = [player('Zoe', 'usually'), player('Abena', 'usually')];
    expect(groupPlayersByBadge(values)[0]?.players.map((p) => p.displayName)).toEqual(['Abena', 'Zoe']);
  });

  it('summarises dependable players, not just headcount', () => {
    const values = [player('Ama', 'always'), player('Kojo', 'always'), player('Kofi', 'flaky')];
    expect(squadSummary(values)).toBe('3 players · 2 always show');
  });

  it('handles an empty squad and a single player without broken grammar', () => {
    expect(squadSummary([])).toBe('No players yet');
    expect(squadSummary([player('Ama', 'flaky')])).toBe('1 player · 0 always show');
  });

  it('labels a new player as having no history rather than being unreliable', () => {
    expect(badgeLabel('new')).toBe('New — no history yet');
    expect(badgeLabel('flaky')).toBe('Sometimes misses');
  });
});
