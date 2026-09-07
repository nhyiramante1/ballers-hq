import type { ReactElement } from 'react';
import type { UserBlock } from '@campus-ball/shared/contract';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({ backgroundElement: '#111', border: '#222' }),
}));
vi.mock('expo-symbols', () => ({ SymbolView: (props: unknown) => ({ type: 'symbol-view', props }) }));

import { ActionButton } from '@/components/ui/action-button';
import { ThemedText } from '@/components/themed-text';
import { BlockedPlayersSection } from './blocked-players-section';

type TestElement = ReactElement<Record<string, unknown> & { children?: unknown }>;

const block = (id: string, displayName: string): UserBlock => ({
  blockedUserId: id,
  displayName,
  createdAt: '2026-09-07T12:00:00.000Z',
});

function collectByType(node: unknown, type: unknown): TestElement[] {
  if (node === null || node === undefined || typeof node === 'boolean') return [];
  if (Array.isArray(node)) return node.flatMap((child) => collectByType(child, type));
  if (typeof node !== 'object') return [];
  const element = node as TestElement;
  return [
    ...(element.type === type ? [element] : []),
    ...collectByType(element.props?.children, type),
  ];
}

describe('BlockedPlayersSection', () => {
  it('describes the interaction that blocking actually stops', () => {
    const output = BlockedPlayersSection({
      blocks: [], loading: false, pendingUserId: null, error: null, onUnblock: vi.fn(),
    });
    const copy = collectByType(output, ThemedText).map((text) => text.props.children);

    expect(copy).toContain('Direct invites stay stopped until you unblock someone.');
    expect(copy.some((text) => typeof text === 'string' && text.includes('notifications'))).toBe(false);
  });

  it('renders every blocked player with an identifiable unblock action', () => {
    const onUnblock = vi.fn();
    const blocks = [block('player-1', 'Ama Mensah'), block('player-2', 'Kojo Boateng')];
    const output = BlockedPlayersSection({
      blocks,
      loading: false,
      pendingUserId: null,
      error: null,
      onUnblock,
    });
    const actions = collectByType(output, ActionButton);

    expect(actions.map((action) => action.props.accessibilityLabel)).toEqual([
      'Unblock Ama Mensah',
      'Unblock Kojo Boateng',
    ]);
    const secondPress = actions[1]?.props.onPress;
    if (typeof secondPress !== 'function') throw new Error('Second unblock action is not pressable');
    secondPress();
    expect(onUnblock).toHaveBeenCalledWith(blocks[1]);
  });

  it('names the pending row and disables writes until it settles', () => {
    const output = BlockedPlayersSection({
      blocks: [block('player-1', 'Ama Mensah'), block('player-2', 'Kojo Boateng')],
      loading: false,
      pendingUserId: 'player-1',
      error: null,
      onUnblock: vi.fn(),
    });
    const actions = collectByType(output, ActionButton);

    expect(actions.map((action) => [action.props.label, action.props.disabled])).toEqual([
      ['Unblocking…', true],
      ['Unblock', true],
    ]);
  });

  it('keeps the section visible when the list is empty or unreadable', () => {
    const empty = BlockedPlayersSection({
      blocks: [], loading: false, pendingUserId: null, error: null, onUnblock: vi.fn(),
    });
    const failed = BlockedPlayersSection({
      blocks: [], loading: false, pendingUserId: null, error: 'Could not load blocked players.', onUnblock: vi.fn(),
    });

    expect(collectByType(empty, ThemedText).some((text) => text.props.children === 'You have not blocked anyone.')).toBe(true);
    const failedText = collectByType(failed, ThemedText);
    expect(failedText.some((text) => text.props.accessibilityRole === 'alert')).toBe(true);
    expect(failedText.some((text) => text.props.children === 'You have not blocked anyone.')).toBe(false);
  });
});
