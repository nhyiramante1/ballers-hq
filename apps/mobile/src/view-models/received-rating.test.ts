import { describe, expect, it } from 'vitest';

import { raterCountCopy, revealedRaterNames } from './received-rating';

describe('received rating presentation — CV-161', () => {
  it('does not expose names before a rating is revealed', () => {
    expect(revealedRaterNames(null)).toBeNull();
    expect(revealedRaterNames({ status: 'pending' })).toBeNull();
    expect(revealedRaterNames({ status: 'not_enough' })).toBeNull();
  });

  it('preserves the server-owned name order without pairing names to scores', () => {
    const names = ['Amir', 'Bo', 'Zara'];
    expect(revealedRaterNames({ status: 'revealed', averageStars: 4.4, raterNames: names }))
      .toEqual(names);
  });

  it('replaces a long joined sentence with a bounded count', () => {
    const names = Array.from({ length: 10 }, (_, index) => `Teammate ${index + 1}`);
    expect(raterCountCopy(names)).toBe('10 teammates rated you.');
  });
});
