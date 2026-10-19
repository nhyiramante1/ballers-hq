import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../theme';
import { PODIUM_SHIRT_PAIRS, podiumShirtPairs } from './podium-shirts';

describe('curated podium shirts', () => {
  it('keeps every inscription above the normal-text WCAG AA floor', () => {
    expect(new Set(PODIUM_SHIRT_PAIRS.map(pair => pair.colour)).size).toBe(PODIUM_SHIRT_PAIRS.length);
    for (const pair of PODIUM_SHIRT_PAIRS) {
      expect(contrastRatio(pair.fabric, pair.ink), pair.colour).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('chooses three distinct pairs per match without mutating the curated list', () => {
    const original = PODIUM_SHIRT_PAIRS.map(pair => ({ ...pair }));
    const combinations = new Set<string>();
    for (let index = 0; index < 1000; index++) {
      const pairs = podiumShirtPairs(`match-${index}`);
      expect(pairs).toHaveLength(3);
      expect(new Set(pairs.map(pair => pair.colour)).size).toBe(3);
      pairs.forEach(pair => expect(PODIUM_SHIRT_PAIRS).toContainEqual(pair));
      expect(podiumShirtPairs(`match-${index}`)).toEqual(pairs);
      combinations.add(pairs.map(pair => pair.colour).join(','));
    }
    expect(combinations.size).toBeGreaterThan(30);
    expect(PODIUM_SHIRT_PAIRS).toEqual(original);
  });

  it('is stable across reloads and unrelated selections, including non-ASCII match identifiers', () => {
    expect(podiumShirtPairs('podium-shirts-example-1').map(pair => pair.colour)).toEqual(['black', 'white', 'blue']);
    for (const matchId of ['match-a', 'match-b', '球場-⚽']) {
      const pairs = podiumShirtPairs(matchId).map(pair => ({ ...pair }));
      podiumShirtPairs('unrelated-match');
      expect(podiumShirtPairs(matchId)).toEqual(pairs);
    }
  });
});
