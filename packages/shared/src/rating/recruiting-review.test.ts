import { expect, it } from 'vitest';
import { recruitingCredit } from './recruiting';

/** Independent closed-form allocation and linear-search countdown, without calling
 * computePlayerRating, the production allocation loop, or its binary search. */
it('matches a closed-form day-point oracle across mixed weights, windows and fractional losses', () => {
  let state = 382;
  const random = (max: number) => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state % max; };
  for (let sample = 0; sample < 600; sample++) {
    const rows = Array.from({ length: 1 + random(17) }, (_, i) => {
      const raw = 70 + random(25), loss = random(33) / 4;
      return { matchId: String(i), score: raw - loss * 49 / 80, rawEngineScore: raw,
        raterCount: 2 + random(12), loss };
    });
    const window = rows.filter(row => row.raterCount >= 3).slice(-10);
    const lost = window.reduce((sum, row) => sum + row.loss, 0);
    const rating = (count: number) => {
      const restored = Math.min(lost, count * 2);
      const allocations = window.map((row, i) => Math.min(row.loss,
        Math.max(0, restored - window.slice(i + 1).reduce((sum, newer) => sum + newer.loss, 0))));
      const weights = window.map(row => row.raterCount / (row.raterCount + 2));
      const value = (80 + window.reduce((sum, row, i) => sum + weights[i]! * (row.score + allocations[i]! * 49 / 80), 0)) /
        (1 + weights.reduce((sum, weight) => sum + weight, 0));
      return { value: Math.min(99, Math.max(50, value)), allocations };
    };
    const recruits = random(16), current = rating(recruits);
    const expectedRemaining = Math.ceil(Math.max(0, lost - 2 * recruits) / 2);
    const target = Math.floor(current.value) + 1;
    const next = Array.from({ length: expectedRemaining }, (_, i) => i + 1)
      .find(extra => rating(recruits + extra).value >= target) ?? null;
    const result = recruitingCredit(rows, recruits);
    const label = `sample ${sample}, losses ${window.map(row => row.loss)}, recruits ${recruits}`;
    expect(result.latenessLost, label).toBeCloseTo(lost, 9);
    expect(result.rating, label).toBeCloseTo(current.value, 9);
    expect(result.restored, label).toBeCloseTo(Math.min(lost, recruits * 2), 9);
    expect(result.invitesToRecoverAll, label).toBe(expectedRemaining);
    expect(result.invitesToNextRating, label).toBe(next);
    expect(result.targetRating, label).toBe(next === null ? null : target);
    for (let i = 0; i < window.length; i++) expect(result.restoredByMatch[window[i]!.matchId], label)
      .toBeCloseTo(current.allocations[i]!, 9);
  }
});
