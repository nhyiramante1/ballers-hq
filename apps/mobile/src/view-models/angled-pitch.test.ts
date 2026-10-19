import { describe, expect, it } from 'vitest';

import { lineupMarkerY } from '@campus-ball/shared/lineup';

import {
  angledBand,
  angledPitchDrawing,
  angledPoint,
  FAR_EDGE_SCALE,
  FAR_EDGE_WIDTH,
  FORMATION_FAR,
  FORMATION_NEAR,
  ownHalfAcrossPitch,
  projectedMarkerPoint,
} from './angled-pitch';

describe('angledPoint', () => {
  it.each(['a', 'b'] as const)('keeps flat one-side markers inside the same full-width bands for side %s', (team) => {
    const top = team === 'a' ? 63 : 25;
    const band = angledBand({ topPercent: top, heightPercent: 12 }, team, false);
    const point = projectedMarkerPoint({ xPercent: 30, yPercent: top + 6 }, team, false, true);
    expect(point).toEqual({ xPercent: 30, yPercent: ownHalfAcrossPitch(top + 6, team), scale: 1 });
    expect(band.leftPercent).toBe(0);
    expect(band.widthPercent).toBe(100);
    expect(point.yPercent).toBeGreaterThanOrEqual(band.topPercent);
    expect(point.yPercent).toBeLessThanOrEqual(band.topPercent + band.heightPercent);
  });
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
    // The halfway line is drawn above the image's middle: 0 → middle is the far half. This asserted
    // the opposite until 2026-09-15, which is how a far-stretched pitch passed (owner: "looks off").
    const middle = angledPoint({ xPercent: 50, yPercent: 50 }).yPercent;
    expect(middle).toBeLessThan(50);
    const farBox = angledPoint({ xPercent: 50, yPercent: 16 }).yPercent;
    const nearBox = 100 - angledPoint({ xPercent: 50, yPercent: 84 }).yPercent;
    expect(nearBox).toBeGreaterThan(farBox);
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
    expect(ownHalfAcrossPitch(50)).toBe(FORMATION_FAR);
    expect(ownHalfAcrossPitch(100)).toBe(FORMATION_NEAR);
  });

  /**
   * The real defect this exists to prevent: the four lines of a small-sided lineup sat 36 points
   * apart on the pitch and were drawn about 12 apart, so the shirts overlapped each other.
   */
  it('spreads the four formation lines across the whole pitch', () => {
    const lines = [93, 82, 69, 56.5].map((y) => ownHalfAcrossPitch(y));
    // Keeper, back line, midfield and striker at the owner's reference depths.
    expect(lines).toEqual([90, 71, 48, 12]);
    const projected = lines.map((y) => angledPoint({ xPercent: 50, yPercent: y }).yPercent);
    for (let index = 1; index < projected.length; index += 1) {
      expect(projected[index - 1]! - projected[index]!).toBeGreaterThan(12);
    }
  });

  it('clamps rather than reflecting a value from the other half', () => {
    expect(ownHalfAcrossPitch(20)).toBe(FORMATION_FAR);
    expect(ownHalfAcrossPitch(140)).toBe(FORMATION_NEAR);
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

describe('both sides are seen from their own goal', () => {
  /**
   * Codex Third's P1. `ownHalfAcrossPitch` documented team A's lower half, and the editor fed it
   * team B's upper-half bands (2..49) and markers (7..43.5). Every value clamped to zero, so all
   * four away drop targets collapsed onto the far edge with the away markers piled on top of them.
   */
  it('does not collapse team B to the far edge', () => {
    for (const y of [7, 18, 31, 43.5]) {
      expect(ownHalfAcrossPitch(y, 'b')).toBeGreaterThan(FORMATION_FAR);
    }
  });

  /** A keeper is nearest their own goal on either side; the drawing is symmetric. */
  it('gives each side the same drawing from its own goal', () => {
    expect(ownHalfAcrossPitch(93, 'a')).toBe(ownHalfAcrossPitch(7, 'b'));
    expect(ownHalfAcrossPitch(56.5, 'a')).toBe(ownHalfAcrossPitch(43.5, 'b'));
  });

  it('keeps every away band measurable rather than zero-height', () => {
    const awayBands = [
      { topPercent: 2, heightPercent: 7 },
      { topPercent: 10, heightPercent: 14 },
      { topPercent: 25, heightPercent: 12 },
      { topPercent: 38, heightPercent: 11 },
    ];
    for (const band of awayBands) {
      const projected = angledBand(band, 'b');
      expect(projected.heightPercent).toBeGreaterThan(0);
      expect(projected.widthPercent).toBeGreaterThan(0);
    }
  });

  it('orders away bands down the pitch, keeper nearest', () => {
    const keeper = angledBand({ topPercent: 2, heightPercent: 7 }, 'b');
    const forward = angledBand({ topPercent: 38, heightPercent: 11 }, 'b');
    expect(keeper.topPercent).toBeGreaterThan(forward.topPercent);
  });

  it('leaves a flat pitch untouched whichever side asks', () => {
    for (const team of ['a', 'b'] as const) {
      expect(projectedMarkerPoint({ xPercent: 30, yPercent: 82 }, team, false))
        .toEqual({ xPercent: 30, yPercent: 82, scale: 1 });
    }
  });
});

/**
 * **Owner, 2026-09-14: "the striker is also off the pitch".** The paint came from a CSS tilt and the
 * players from `angledPoint`, so they disagreed. The drawing now uses the markers' own projection;
 * every position, for either side, must stand between the painted goal lines and touchlines.
 */
describe('angledPitchDrawing', () => {
  const W = 400;
  const H = 400;
  const drawing = angledPitchDrawing(W, H);
  const farLine = drawing.segments[0]!;
  const nearLine = drawing.segments[2]!;

  it.each(['a', 'b'] as const)('keeps every position of team %s inside the painted pitch', (team) => {
    for (const position of ['gk', 'def', 'mid', 'fwd'] as const) {
      for (const xPercent of [10, 50, 90]) {
        const point = projectedMarkerPoint({ xPercent, yPercent: lineupMarkerY(team, position) }, team, true);
        const y = (point.yPercent / 100) * H;
        expect(y).toBeGreaterThanOrEqual(farLine.y1);
        expect(y).toBeLessThanOrEqual(nearLine.y1);
        const edges = angledPoint({ xPercent: 0, yPercent: point.yPercent });
        expect((point.xPercent / 100) * W).toBeGreaterThanOrEqual(0);
        expect(point.xPercent).toBeGreaterThanOrEqual(edges.xPercent - 1e-9);
      }
    }
  });

  it('narrows the far goal line and fills the stage at the near one', () => {
    expect(farLine.y1).toBe(0);
    expect(nearLine.y1).toBe(H);
    expect(Math.abs(farLine.x2 - farLine.x1)).toBeCloseTo(W * FAR_EDGE_WIDTH);
    expect(Math.abs(nearLine.x2 - nearLine.x1)).toBeCloseTo(W);
  });
});
