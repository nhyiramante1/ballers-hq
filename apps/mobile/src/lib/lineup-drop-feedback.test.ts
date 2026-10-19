import { describe, expect, it } from 'vitest';
import { lineupDropFeedback } from './lineup-drop-feedback';

describe('lineup drop feedback boundary', () => {
  it('is a safe no-op until a native build ships haptics', () => {
    expect(() => lineupDropFeedback()).not.toThrow();
  });
});
