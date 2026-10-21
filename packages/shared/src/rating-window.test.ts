import { expect, it } from 'vitest';
import { RATING_WINDOW_MS } from './types';

it('exports exactly sixteen hours as the shared rating-window policy', () => {
  expect(RATING_WINDOW_MS).toBe(16 * 60 * 60_000);
});
