import { describe, expect, it } from 'vitest';

import { footballDisplayName } from './index';

describe('footballDisplayName', () => {
  it('prefers a set nickname for match-facing labels', () => {
    expect(footballDisplayName({ displayName: 'Nhyira Mante', nickname: 'Mante' })).toBe('Mante');
  });

  it.each([null, '', '   '])('falls back to the account name for %s', (nickname) => {
    expect(footballDisplayName({ displayName: 'Nhyira Mante', nickname })).toBe('Nhyira Mante');
  });
});
