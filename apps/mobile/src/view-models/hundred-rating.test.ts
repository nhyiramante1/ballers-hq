import { describe, expect, it } from 'vitest';
import { formatRating100, ratingStarsToEngineScore, engineScoreToRatingStars } from '@campus-ball/shared/rating';
import { hundredScaleRefusal } from './rating';

describe('0–100 rating input preserves stored stars', () => {
  it('round-trips every supported whole point without changing the saved rating', () => {
    for (let points = 20; points <= 100; points++) {
      const parsed = hundredScaleRefusal(String(points));
      expect('stars' in parsed).toBe(true);
      if ('stars' in parsed) {
        expect(formatRating100(parsed.stars, 'stars')).toBe(String(points));
        expect(formatRating100(engineScoreToRatingStars(ratingStarsToEngineScore(parsed.stars)), 'stars')).toBe(String(points));
      }
    }
    expect(hundredScaleRefusal('87')).toEqual({ stars: 4.35 });
    expect(hundredScaleRefusal('74')).toEqual({ stars: 3.7 });
  });
  it.each(['', '19', '101', '8.7', '87.5', 'ninety'])('rejects invalid display input without silently storing a different rating: %s', value => {
    expect(hundredScaleRefusal(value)).toHaveProperty('message');
  });
});
