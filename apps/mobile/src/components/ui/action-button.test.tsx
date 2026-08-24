import type { ReactElement } from 'react';
import type { PressableProps } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-symbols', () => ({ SymbolView: (props: unknown) => ({ type: 'symbol-view', props }) }));
vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    backgroundSelected: '#222',
    danger: '#a00',
    dangerSoft: '#b00',
    onDanger: '#fff',
    onDangerSoft: '#fff',
    onPrimary: '#000',
    onWarning: '#000',
    primary: '#0f0',
    text: '#fff',
    warning: '#fa0',
  }),
}));

import { ActionButton } from './action-button';
import { CornerActionButton } from './corner-action-button';

describe('shared button accessibility state', () => {
  it('announces the real disabled state while preserving caller state', () => {
    const output = ActionButton({
      label: 'Selected option',
      disabled: true,
      accessibilityState: { selected: true },
    }) as ReactElement<PressableProps>;

    expect(output.props.accessibilityState).toEqual({ selected: true, disabled: true });
  });

  it('does not announce an enabled corner action as disabled', () => {
    const output = CornerActionButton({
      glyph: '+',
      label: 'New ball',
    }) as ReactElement<PressableProps>;

    expect(output.props.accessibilityState).toEqual({ disabled: false });
  });
});
