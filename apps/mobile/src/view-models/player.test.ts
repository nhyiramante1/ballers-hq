import type { PlayerSummary } from '@campus-ball/shared/contract';
import { describe, expect, it } from 'vitest';

import {
  badgeLabel,
  punctualityCopy,
  ratingCopy,
  ratingParts,
  showRateCopy,
  showsReliabilityMark,
  showsReportPlayer,
  sortPlayers,
  squadShowRateCopy,
  squadSummary,
  type PlayerBlockState,
} from './player';
import { RELIABILITY_MIN_MATCHES } from '@campus-ball/shared/reliability';

function player(displayName: string, badge: PlayerSummary['badge']): PlayerSummary {
  return { id: crypto.randomUUID(), displayName, nickname: null, avatarUrl: null, snapHandle: null, positions: [], jerseyNo: null, rating: 80, isProvisional: false, matchesPlayed: 5, badge, showRate: 0.8, punctualityMinutes: 0, isFoundingMember: false, ogBadgeRevealedAt: null };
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
    expect(punctualityCopy(0)).toBe('Usually on time');
    expect(punctualityCopy(59 / 60)).toBe('Usually on time');
    expect(punctualityCopy(59_999 / 60_000)).toBe('Usually on time');
    expect(punctualityCopy(1)).toBe('Usually 1 min late');
  });
});

describe('player safety actions', () => {
  it.each<[PlayerBlockState, boolean]>([
    ['clear', true],
    ['blocked', false],
    ['unknown', false],
  ])('shows Report for %s block state: %s', (blockState, expected) => {
    expect(showsReportPlayer(blockState)).toBe(expected);
  });
});

describe('player card and squad presentation', () => {
  it('separates the rating number from its qualifier so they can be sized apart', () => {
    expect(ratingParts({ rating: 81.4, isProvisional: true })).toEqual({ value: '81', qualifier: 'Provisional' });
    expect(ratingParts({ rating: 81.4, isProvisional: false })).toEqual({ value: '81', qualifier: null });
  });

  it('reports a hidden rating without inventing a number', () => {
    expect(ratingParts({ rating: null, isProvisional: false })).toEqual({ value: null, qualifier: 'Rating hidden' });
  });

  it('shows a percentage on every tier, not only the unmarked ones', () => {
    // The point of putting it on every row: a number that appeared only on the lower
    // tiers would itself become the mark of the less reliable, which is the exact thing
    // the positive-only rule exists to prevent.
    for (const badge of ['always', 'usually', 'flaky'] as const) {
      expect(squadShowRateCopy({ badge, showRate: 0.846 })).toBe('85% show rate');
    }
  });

  it('withholds the percentage until three matches are played', () => {
    // `new` is what reliabilityBadge returns exactly when matchesPlayed < 3, so this
    // reuses that cut rather than restating the threshold. A rate derived from one or
    // two outcomes is mostly the smoothing prior.
    expect(squadShowRateCopy({ badge: 'new', showRate: 0.5 })).toBe('New');
    expect(squadShowRateCopy({ badge: 'new', showRate: 1 })).toBe('New');
  });

  it('does not fabricate a rate for a player with no history at all', () => {
    expect(squadShowRateCopy({ badge: 'usually', showRate: null })).toBe('New');
  });

  // Asserted exhaustively and negatively on purpose. The value of a positive-only
  it('summarises dependable players, not just headcount', () => {
    const values = [player('Ama', 'always'), player('Kojo', 'always'), player('Kofi', 'flaky')];
    expect(squadSummary(values, 3)).toBe('3 members · 2 always show');
    expect(squadSummary([player('Ama', 'always'), player('Kofi', 'flaky')], 2)).toBe('2 members · 1 always shows');
  });

  it('takes the squad total from the membership count, not the privacy-filtered roster', () => {
    // Owner 2026-09-25, Mandem FC: the selector said 9 members and this line said 8 players. The
    // roster omits whoever blocked the viewer or is suspended, so its length is not the squad.
    const visible = Array.from({ length: 8 }, (_, index) => player(`P${index}`, 'flaky'));
    expect(squadSummary(visible, 9)).toBe('9 members');
  });

  it('says nothing about dependability until somebody has earned it', () => {
    // "0 always show" on a new squad read as a verdict, and it is not information.
    expect(squadSummary([player('Ama', 'flaky'), player('Kojo', 'new')], 2)).toBe('2 members');
    expect(squadSummary([player('Ama', 'flaky')], 1)).not.toContain('always');
  });

  it('handles an empty squad and a single member without broken grammar', () => {
    expect(squadSummary([], 0)).toBe('No players yet');
    expect(squadSummary([player('Ama', 'flaky')], 1)).toBe('1 member');
  });

  it('labels a new player as having no history rather than being unreliable', () => {
    expect(badgeLabel('new')).toBe('New — no history yet');
    expect(badgeLabel('flaky')).toBe('Sometimes misses');
  });
});

describe('showRateCopy under the reliability threshold', () => {
  /**
   * **CV-73, reported from a device.** One attended match produced "85% show rate" beside
   * "Matches played: 1" and under a badge reading "New — no history yet". The arithmetic is
   * right — `showRate` shrinks toward a 0.8 prior with weight 3, so `(1 + 2.4) / 4` is exactly
   * 0.85 — and the label was the lie: a prior presented as an observed frequency.
   */
  it('states the record rather than a percentage before the badge would judge', () => {
    expect(showRateCopy(0.85, 1)).toBe(`1 of ${RELIABILITY_MIN_MATCHES} games`);
    expect(showRateCopy(0.85, 2)).toBe(`2 of ${RELIABILITY_MIN_MATCHES} games`);
  });

  /** The same threshold `reliabilityBadge` uses, so the two presentations cannot disagree. */
  it('gives the percentage once the badge is willing to characterise somebody', () => {
    expect(showRateCopy(0.85, RELIABILITY_MIN_MATCHES)).toBe('85% show rate');
  });

  /** Unchanged: a null rate is somebody with nothing at all, and still reads New. */
  it('still says New when there is no rate at all', () => {
    expect(showRateCopy(null, 0)).toBe('New');
  });
});
