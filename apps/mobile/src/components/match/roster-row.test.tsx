import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-symbols', () => ({ SymbolView: (props: unknown) => ({ type: 'symbol-view', props }) }));
vi.mock('expo-router', () => ({ router: { push: vi.fn() } }));
vi.mock('@/components/ui/avatar', () => ({ Avatar: (props: unknown) => ({ type: 'avatar', props }) }));
vi.mock('@/components/ui/reliability-badge', () => ({
  ReliabilityBadge: (props: unknown) => ({ type: 'reliability-badge', props }),
}));

import { createFixtureState } from '@campus-ball/shared/mock';
import { RosterRow } from './roster-row';

type Button = ReactElement<{ label: string; tone?: string; onPress: () => void }>;

function buttons(node: unknown): Button[] {
  if (Array.isArray(node)) return node.flatMap(buttons);
  if (node === null || typeof node !== 'object') return [];
  const element = node as ReactElement<{ label?: string; children?: unknown }>;
  if (typeof element.props?.label === 'string') return [element as Button];
  return buttons(element.props?.children);
}

describe('RosterRow action consequences', () => {
  it('uses warning—not irreversible danger—for a recoverable guest rejection', () => {
    const match = createFixtureState().matches[0];
    const player = match?.players.find((candidate) => !candidate.isVerified);
    if (!player) throw new Error('Missing pending guest fixture');
    const onReject = vi.fn();

    const reject = buttons(RosterRow({ player, onReject }))
      .find((button) => button.props.label === 'Reject');
    expect(reject?.props.tone).toBe('warning');
    reject?.props.onPress();
    expect(onReject).toHaveBeenCalledOnce();
  });
});
