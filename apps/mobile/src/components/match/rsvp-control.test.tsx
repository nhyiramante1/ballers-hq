import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { RsvpControl } from './rsvp-control';

type ButtonElement = ReactElement<{
  label: string;
  accessibilityState: { selected: boolean; disabled: boolean };
}>;

describe('RsvpControl', () => {
  it('marks the current commitment in visible copy and accessibility state', () => {
    const output = RsvpControl({ value: 'conditional', disabled: false, onChange: vi.fn() });
    const buttons = output.props.children as ButtonElement[];
    const selected = buttons.find((button) => button.props.accessibilityState.selected);

    expect(selected?.props.label).toBe('✓ In if it locks · Selected');
    expect(buttons.filter((button) => button.props.accessibilityState.selected)).toHaveLength(1);
  });
});
