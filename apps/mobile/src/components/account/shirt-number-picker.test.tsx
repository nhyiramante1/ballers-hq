import { Children, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, TextInput, type TextInputProps } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    background: '#000',
    backgroundElement: '#111',
    backgroundSelected: '#222',
    border: '#333',
    onPrimary: '#000',
    primary: '#0f0',
    text: '#fff',
    textSecondary: '#aaa',
  }),
}));

import { QUICK_SHIRT_NUMBERS, ShirtNumberPicker } from './shirt-number-picker';

type ElementWithChildren = ReactElement<{ children?: ReactNode }>;
type OptionElement = ReactElement<{
  accessibilityLabel: string;
  accessibilityRole: string;
  accessibilityState: { checked: boolean; disabled: boolean };
  disabled: boolean;
  onPress: () => void;
  style: (state: { pressed: boolean }) => unknown;
}>;

function picker(value: string, onChange = vi.fn(), disabled = false) {
  const output = ShirtNumberPicker({ value, onChange, disabled }) as ElementWithChildren;
  const [, row, input] = Children.toArray(output.props.children) as ReactElement[];
  return {
    output,
    options: Children.toArray((row as ElementWithChildren).props.children) as OptionElement[],
    input: input as ReactElement<TextInputProps>,
    onChange,
  };
}

describe('shirt number picker', () => {
  it('offers the complete ordered quick-number set and applies a one-tap choice', () => {
    const rendered = picker('');

    expect(QUICK_SHIRT_NUMBERS).toEqual(['7', '9', '10', '11', '14', '23']);
    expect(rendered.options.map((option) => option.props.accessibilityLabel))
      .toEqual(['Number 7', 'Number 9', 'Number 10', 'Number 11', 'Number 14', 'Number 23']);
    rendered.options[2]?.props.onPress();
    expect(rendered.onChange).toHaveBeenCalledWith('10');
  });

  it('announces the selected number and keeps the typed path within the 1–99 shape', () => {
    const rendered = picker(' 10 ');
    const selected = rendered.options[2];

    expect(selected?.props.accessibilityRole).toBe('radio');
    expect(selected?.props.accessibilityState).toEqual({ checked: true, disabled: false });
    expect(StyleSheet.flatten(selected?.props.style({ pressed: false }))).toMatchObject({ backgroundColor: '#0f0' });
    expect(rendered.input.type).toBe(TextInput);
    expect(rendered.input.props).toMatchObject({
      accessibilityLabel: 'Your shirt number',
      keyboardType: 'number-pad',
      maxLength: 2,
      editable: true,
    });
  });

  it('disables both quick and typed choices while a profile save is in flight', () => {
    const rendered = picker('', vi.fn(), true);

    for (const option of rendered.options) {
      expect(option.props.disabled).toBe(true);
      expect(option.props.accessibilityState).toEqual({ checked: false, disabled: true });
    }
    expect(rendered.input.props.editable).toBe(false);
  });
});
