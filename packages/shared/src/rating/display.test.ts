import { describe, expect, it } from 'vitest';
import { formatRating100 } from './index';

describe('one 0–100 rating formatter', () => {
  it('keeps overall integers and converts display units without changing stored values', () => {
    expect(formatRating100(98)).toBe('98');
    expect(formatRating100(82)).toBe('82');
    expect(formatRating100(3.7, 'stars')).toBe('74');
    expect(formatRating100(4.9, 'stars')).toBe('98');
    expect(formatRating100(7.4, 'ten')).toBe('74');
    expect(formatRating100(9.8, 'ten')).toBe('98');
    expect(formatRating100(73.6)).toBe('73');
    expect(formatRating100(80.9)).toBe('80');
  });
  it('uses a missing marker, not a fabricated zero, and bounds display values', () => {
    for (const value of [null, undefined, Number.NaN, Infinity]) expect(formatRating100(value)).toBe('—');
    expect(formatRating100(-1)).toBe('0');
    expect(formatRating100(101)).toBe('100');
  });
});
