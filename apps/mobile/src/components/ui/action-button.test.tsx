import type { ReactElement } from 'react';
import { StyleSheet, type PressableProps } from 'react-native';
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

/**
 * **Owner-reported twice, and fixed on the wrong axis the first time.** A button whose label
 * wraps — "Remove member" and "Tap again to remove" in the manage tab's 128pt column — centred
 * its text *block* but left the second line hard against that block's left edge. The Pressable's
 * `justifyContent`/`alignItems` cannot fix this: they position the block, not the lines inside
 * it. Only `textAlign` on the label does, so it is pinned here rather than left to a style
 * anyone could tidy away.
 */
describe('a wrapping label stays centred', () => {
  it('supports a quieter label without shrinking the button or leaking text styles to the pressable', () => {
    const output = ActionButton({ label: 'Feedback', tone: 'secondary', labelStyle: { fontWeight: '500', textTransform: 'none' } }) as ReactElement<{
      children: ReactElement<{ style: object }>[];
      labelStyle?: unknown;
      style: (state: { pressed: boolean }) => object;
    }>;
    const label = output.props.children.filter(Boolean).at(-1) as ReactElement<{ style: object }>;
    expect(StyleSheet.flatten(label.props.style)).toMatchObject({ fontWeight: '500', textTransform: 'none', textAlign: 'center' });
    expect(StyleSheet.flatten(output.props.style({ pressed: false }))).toMatchObject({ minHeight: 48 });
    expect(output.props.labelStyle).toBeUndefined();
  });

  it('centres every line of the label, not just the text block', () => {
    const output = ActionButton({ label: 'Tap again to remove' }) as ReactElement<{
      children: ReactElement<{ style: object }>[];
    }>;
    const label = output.props.children.filter(Boolean).at(-1) as ReactElement<{ style: object }>;

    expect(StyleSheet.flatten(label.props.style)).toMatchObject({ textAlign: 'center' });
  });
});
