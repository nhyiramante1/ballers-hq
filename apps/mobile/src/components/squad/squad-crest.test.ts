import { SQUAD_CREST } from '@campus-ball/shared';
import { crestShowcase } from '@campus-ball/shared/squad';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-image', () => ({ Image: 'image' }));
vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    backgroundSelected: '#111111',
    border: '#222222',
    primary: '#33cc66',
    text: '#ffffff',
  }),
}));

import { crestAfterShapeChoice } from './squad-crest';

const first = SQUAD_CREST[0];
const second = SQUAD_CREST[1];

if (!first || !second) throw new Error('Crest picker tests need two shapes');

describe('crestAfterShapeChoice', () => {
  it('adopts the chosen gallery cell before any crest exists', () => {
    expect(crestAfterShapeChoice(null, second, 1)).toEqual({
      id: second,
      ...crestShowcase(1),
    });
  });

  it('adopts the next gallery pair while the current crest is still its untouched preset', () => {
    expect(crestAfterShapeChoice({ id: first, ...crestShowcase(0) }, second, 1)).toEqual({
      id: second,
      ...crestShowcase(1),
    });
  });

  it.each([
    { primary: 'teal' as const, secondary: crestShowcase(0).secondary },
    { primary: crestShowcase(0).primary, secondary: 'gold' as const },
  ])('carries the whole pair after either colour is customized', ({ primary, secondary }) => {
    expect(crestAfterShapeChoice({ id: first, primary, secondary }, second, 1)).toEqual({
      id: second,
      primary,
      secondary,
    });
  });
});
