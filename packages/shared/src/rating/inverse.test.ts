import { describe, expect, it } from 'vitest';

import { engineScoreToRatingStars, ratingStarsToEngineScore } from './index';
import { STARS_MAX, STARS_MIN } from '../types';

/**
 * **The round trip, which had a caller before it had a test — CV-100.**
 *
 * `engineScoreToRatingStars` exists so the rating screen can show somebody the number they
 * tapped. Its docblock rests the whole claim on a property: the engine step is `49/40 = 1.225`,
 * which exceeds 1, **so all 41 admissible star values round to 41 distinct stored integers** and
 * nothing collapses. CV-37's sign-off measured that property by hand and filed it as *incidental,
 * no caller* — and then CV-85's read path became the caller and no test was opened.
 *
 * `index.test.ts` covers `ratingStarsToEngineScore` in the forward direction only. Forward-only
 * coverage cannot see a narrowed band: if the engine range shrank so two star values shared a
 * stored integer, every existing assertion would still pass while the screen began **attributing
 * to somebody a rating they did not give**. That is a truthfulness defect on the one number this
 * product stakes its credibility on, and it would be silent.
 *
 * This is deliberately a property over the whole domain rather than a handful of literals. A
 * literal copied from the implementation can only confirm the implementation.
 */

/** Every value the scale admits: 1.0, 1.1, … 5.0, built in tenths so no float drift creeps in. */
const ALL_STARS: number[] = Array.from(
  { length: (STARS_MAX - STARS_MIN) * 10 + 1 },
  (_, i) => (STARS_MIN * 10 + i) / 10,
);

describe('the star ↔ engine round trip', () => {
  it('offers exactly the 41 values the scale is meant to admit', () => {
    // Guards the guard: if this list silently shrank, every property below would still pass
    // while covering less. 41 is (5 - 1) * 10 + 1.
    expect(ALL_STARS).toHaveLength(41);
    expect(ALL_STARS[0]).toBe(1);
    expect(ALL_STARS.at(-1)).toBe(5);
  });

  it('returns every star value unchanged after a round trip', () => {
    for (const stars of ALL_STARS) {
      expect(
        engineScoreToRatingStars(ratingStarsToEngineScore(stars)),
        `${stars} did not survive the round trip`,
      ).toBe(stars);
    }
  });

  /**
   * **The injectivity property itself**, which is the one the docblock argues from. Two different
   * star values must never land on the same stored integer — that is what makes recovering a
   * rating honest rather than a guess.
   */
  it('maps all 41 star values to 41 distinct stored integers', () => {
    const stored = ALL_STARS.map((stars) => Math.round(ratingStarsToEngineScore(stars)));

    expect(new Set(stored).size).toBe(ALL_STARS.length);
  });

  it('keeps a whole tenth of separation, so the step really does exceed 1', () => {
    // The docblock's number, asserted rather than restated in prose: consecutive star values
    // are 1.225 engine points apart, and it is that margin over 1 which prevents a collision.
    const gaps = ALL_STARS.slice(1).map(
      (stars, i) => ratingStarsToEngineScore(stars) - ratingStarsToEngineScore(ALL_STARS[i] as number),
    );

    for (const gap of gaps) expect(gap).toBeGreaterThan(1);
  });

  it('refuses a value off the grid rather than rounding it into one', () => {
    // The grid became 0.05 on 2026-08-25 so the owner's typed ten-point figures land on it —
    // 4.25 is 8.5/10 and is now admissible, where it was not before. 4.23 is still between two
    // ratings, and accepting it would store a score nobody chose.
    expect(() => ratingStarsToEngineScore(4.25)).not.toThrow();
    expect(() => ratingStarsToEngineScore(4.23)).toThrow(RangeError);
    expect(() => ratingStarsToEngineScore(0.9)).toThrow(RangeError);
    expect(() => ratingStarsToEngineScore(5.1)).toThrow(RangeError);
  });
});
