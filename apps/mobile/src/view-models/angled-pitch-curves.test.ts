import { describe, expect, it } from 'vitest';
import { angledPitchDrawing, angledPoint, FAR_EDGE_WIDTH, pitchSegmentStroke, type DrawnSegment } from './angled-pitch';

function chains(segments: DrawnSegment[]) {
  const result: DrawnSegment[][] = [];
  for (const segment of segments.slice(17)) {
    const previous = result.at(-1)?.at(-1);
    if (!previous || Math.hypot(previous.x2 - segment.x1, previous.y2 - segment.y1) > 1e-6) result.push([]);
    result.at(-1)!.push(segment);
  }
  return result;
}

describe('adaptive projected pitch paint', () => {
  it.each([280, 353.78125, 700])('keeps curve chords short at stage width %s without wasting Views on corners', width => {
    const curves = chains(angledPitchDrawing(width, width * 0.8074).segments);
    expect(curves).toHaveLength(7);
    for (const curve of curves) for (const s of curve) expect(Math.hypot(s.x2 - s.x1, s.y2 - s.y1)).toBeLessThanOrEqual(3.001);
    const circle = curves[0]!;
    expect(circle.at(-1)!.x2).toBeCloseTo(circle[0]!.x1, 8);
    expect(circle.at(-1)!.y2).toBeCloseTo(circle[0]!.y1, 8);
    expect(curves.slice(3).every(c => c.length <= 16)).toBe(true);
    expect(curves.flat().length + 17).toBeLessThan(400);
  });

  it('follows the same perspective ellipse within a subpixel error', () => {
    const width = 353.78125, height = 285.671875;
    const circle = chains(angledPitchDrawing(width, height).segments)[0]!;
    for (const s of circle) {
      const x = (s.x1 + s.x2) / 2, y = (s.y1 + s.y2) / 2;
      const inverseZ = FAR_EDGE_WIDTH + y / height * (1 - FAR_EDGE_WIDTH);
      const v = (1 / inverseZ - 1 / FAR_EDGE_WIDTH) / (1 - 1 / FAR_EDGE_WIDTH) * 100;
      const u = 50 + (x / width * 100 - 50) / inverseZ;
      const angle = Math.atan2((v - 50) / (9.15 / 105 * 100), (u - 50) / (9.15 / 68 * 100));
      const exact = angledPoint({ xPercent: 50 + 9.15 / 68 * 100 * Math.cos(angle), yPercent: 50 + 9.15 / 105 * 100 * Math.sin(angle) });
      expect(Math.hypot(x - exact.xPercent / 100 * width, y - exact.yPercent / 100 * height)).toBeLessThan(0.15);
    }
  });

  it.each([1, 2, 3])('meets both penalty boxes exactly and snaps paint at DPR %s', ratio => {
    const drawing = angledPitchDrawing(353.78125, 285.671875, ratio), curves = chains(drawing.segments);
    expect(curves).toHaveLength(7);
    for (const [curve, box] of [[curves[1]!, drawing.segments[6]!], [curves[2]!, drawing.segments[12]!]] as const) {
      expect(Math.abs(curve[0]!.y1 - box.y1)).toBeLessThanOrEqual(0.5 / ratio);
      expect(Math.abs(curve.at(-1)!.y2 - box.y1)).toBeLessThanOrEqual(0.5 / ratio);
    }
    for (const s of drawing.segments) {
      const stroke = pitchSegmentStroke(s, ratio);
      for (const value of [stroke.width, stroke.thickness]) expect(value * ratio).toBeCloseTo(Math.round(value * ratio), 8);
      expect(stroke.left + stroke.width / 2).toBeCloseTo((s.x1 + s.x2) / 2, 8);
      expect(stroke.top + stroke.thickness / 2).toBeCloseTo((s.y1 + s.y2) / 2, 8);
      expect(stroke.width).toBeGreaterThanOrEqual(Math.hypot(s.x2 - s.x1, s.y2 - s.y1) + stroke.thickness - 1e-8);
    }
    for (const s of drawing.segments.slice(0, 17)) for (const value of [s.x1, s.y1, s.x2, s.y2]) expect(value * ratio).toBeCloseTo(Math.round(value * ratio), 8);
  });

  it('assigns more segments to a larger screen, with fewer than the old 313 on a phone', () => {
    const phone = angledPitchDrawing(353.78125, 285.671875, 3).segments.length;
    expect(phone).toBeLessThan(313);
    expect(angledPitchDrawing(700, 565, 3).segments.length).toBeGreaterThan(phone);
  });
});
