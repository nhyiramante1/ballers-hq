import { describe, expect, it } from 'vitest';

import { homeTitle } from './home-title';

describe('homeTitle', () => {
  it('uses the football nickname instead of the old Next ball heading', () => {
    expect(homeTitle({ displayName: 'Nhyira Mante', nickname: 'Mante' })).toBe('Mante');
  });

  it('falls back to the account name and has a neutral signed-out label', () => {
    expect(homeTitle({ displayName: 'Nhyira Mante', nickname: null })).toBe('Nhyira Mante');
    expect(homeTitle(null)).toBe('Home');
  });
});
