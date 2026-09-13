import { describe, expect, it } from 'vitest';

import { angledBand, angledPoint, FAR_EDGE_SCALE, FAR_EDGE_WIDTH, ownHalfAcrossPitch } from './angled-pitch';

describe('angledPoint', () => {
  it('leaves the near edge alone', () => {
    const near = angledPoint({ xPercent: 20, yPercent: 100 });
    expect(near).toEqual({ xPercent: 20, yPercent: 100, scale: 1 });
  });

  it('pulls the far edge inward and draws it smaller', () => {
    const far = angledPoint({ xPercent: 0, yPercent: 0 });
    expect(far.xPercent).toBeCloseTo(50 - 50 * FAR_EDGE_WIDTH, 5);
    expect(far.scale).toBeCloseTo(FAR_EDGE_SCALE, 5);
  });

  it('keeps the centre line central at every depth', () => {
    for (const yPercent of [0, 25, 50, 75, 100]) {
      expect(angledPoint({ xPercent: 50, yPercent }).xPercent).toBeCloseTo(50, 5);
    }
  });

  /**
   * The far half must take less of the image than the near half, or the drawing looks flat — which
   * is the whole thing this view exists to avoid.
   */
  it('gives the near half more of the image than the far half', () => {
    const middle = angledPoint({ xPercent: 50, yPercent: 50 }).yPercent;
    expect(middle).toBeGreaterThan(50);
  });

  it('never leaves the pitch, whatever it is given', () => {
    for (const yPercent of [-20, 0, 50, 100, 140]) {
      const point = angledPoint({ xPercent: 120, yPercent });
      expect(point.yPercent).toBeGreaterThanOrEqual(0);
      expect(point.yPercent).toBeLessThanOrEqual(100);
    }
  });
});

describe('ownHalfAcrossPitch', () => {
  it('keeps the halfway line and the goal line where they are', () => {
    expect(ownHalfAcrossPitch(50)).toBe(0);
    expect(ownHalfAcrossPitch(100)).toBe(100);
  });

  /**
   * The real defect this exists to prevent: the four lines of a small-sided lineup sat 36 points
   * apart on the pitch and were drawn about 12 apart, so the shirts overlapped each other.
   */
  it('spreads the four formation lines across the whole pitch', () => {
    const lines = [93, 82, 69, 56.5].map(ownHalfAcrossPitch);
    expect(lines).toEqual([86, 64, 38, 13]);
    const projected = lines.map((y) => angledPoint({ xPercent: 50, yPercent: y }).yPercent);
    for (let index = 1; index < projected.length; index += 1) {
      expect(projected[index - 1]! - projected[index]!).toBeGreaterThan(12);
    }
  });

  it('clamps rather than reflecting a value from the other half', () => {
    expect(ownHalfAcrossPitch(20)).toBe(0);
    expect(ownHalfAcrossPitch(140)).toBe(100);
  });
});

describe('angledBand', () => {
  /** Team a's own bands, from the shared layout, top of its half downward. */
  const fwd = { topPercent: 51, heightPercent: 11 };
  const gk = { topPercent: 91, heightPercent: 7 };

  it('keeps the near band wider than the far one', () => {
    expect(angledBand(gk).widthPercent).toBeGreaterThan(angledBand(fwd).widthPercent);
  });

  it('centres every band, so the pitch does not lean', () => {
    for (const band of [fwd, gk]) {
      const projected = angledBand(band);
      expect(projected.leftPercent + projected.widthPercent / 2).toBeCloseTo(50, 5);
    }
  });

  it('orders bands down the pitch without overlapping', () => {
    const above = angledBand(fwd);
    const below = angledBand(gk);
    expect(above.topPercent).toBeLessThan(below.topPercent);
    expect(above.topPercent + above.heightPercent).toBeLessThanOrEqual(below.topPercent + 0.001);
  });

  /**
   * The property the insertion index depends on: a marker inside a band is compressed toward the
   * centre by exactly the factor the band is, so a touch's proportion across the band is unchanged
   * by projection.
   */
  it('compresses markers by the same factor as the band that holds them', () => {
    const band = angledBand(gk);
    const middleY = ownHalfAcrossPitch(gk.topPercent + gk.heightPercent / 2);
    const marker = angledPoint({ xPercent: 25, yPercent: middleY });
    const proportion = (marker.xPercent - band.leftPercent) / band.widthPercent;
    expect(proportion).toBeCloseTo(0.25, 2);
  });

  it('never gives a band negative height', () => {
    expect(angledBand({ topPercent: 90, heightPercent: 0 }).heightPercent).toBe(0);
  });
});
