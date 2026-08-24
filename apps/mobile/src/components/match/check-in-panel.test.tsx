import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-symbols', () => ({ SymbolView: (props: unknown) => ({ type: 'symbol-view', props }) }));

import { createFixtureState } from '@campus-ball/shared/mock';
import { CheckInPanel } from './check-in-panel';

type Button = ReactElement<{ label: string; tone?: string; onPress: () => void }>;

function buttons(node: unknown): Button[] {
  if (Array.isArray(node)) return node.flatMap(buttons);
  if (node === null || typeof node !== 'object') return [];
  const element = node as ReactElement<{ label?: string; children?: unknown }>;
  if (typeof element.props?.label === 'string') return [element as Button];
  return buttons(element.props?.children);
}

function panel(permissionDenied: boolean) {
  const match = createFixtureState().matches[0];
  if (!match) throw new Error('Missing match fixture');
  const onOpenSettings = vi.fn();
  const onSubmit = vi.fn();
  return {
    output: CheckInPanel({
      match,
      pending: false,
      error: permissionDenied ? 'Permission required' : null,
      permissionDenied,
      onOpenSettings,
      onSubmit,
    }),
    onOpenSettings,
    onSubmit,
  };
}

describe('CheckInPanel action hierarchy', () => {
  it("offers I'm here as the one primary while permission can be requested", () => {
    const output = buttons(panel(false).output);
    expect(output.map((button) => button.props.label)).toEqual(["I'm here"]);
    expect(output[0]?.props.tone).toBeUndefined();
  });

  it('replaces the dead retry with one viable Open Settings primary after denial', () => {
    const state = panel(true);
    const output = buttons(state.output);
    expect(output.map((button) => button.props.label)).toEqual(['Open Settings']);

    output[0]?.props.onPress();
    expect(state.onOpenSettings).toHaveBeenCalledOnce();
    expect(state.onSubmit).not.toHaveBeenCalled();
  });
});
