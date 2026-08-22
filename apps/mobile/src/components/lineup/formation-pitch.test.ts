import { describe, expect, it } from 'vitest';

import { compactPreferredPosition } from './formation-pitch';

describe('compactPreferredPosition', () => {
  it('uses a deliberate readable fallback instead of a dash glyph', () => {
    expect(compactPreferredPosition(null)).toBe('NO PREF');
  });

  it('keeps the existing position vocabulary compact on the pitch', () => {
    expect(compactPreferredPosition('gk')).toBe('GK');
  });
});
