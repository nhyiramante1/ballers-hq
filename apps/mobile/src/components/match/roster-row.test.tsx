import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

// `expo-image` reads __DEV__ at module load; PlayerBadge now renders a real asset through it.
vi.mock('expo-image', () => ({ Image: 'Image' }));


vi.mock('expo-symbols', () => ({ SymbolView: (props: unknown) => ({ type: 'symbol-view', props }) }));

/** One fixed instant, so an arrival label cannot make this suite depend on the wall clock. */
const NOW = new Date('2026-08-14T20:30:00Z');
vi.mock('expo-router', () => ({ router: { push: vi.fn() } }));
vi.mock('@/components/ui/avatar', () => ({ Avatar: (props: unknown) => ({ type: 'avatar', props }) }));
vi.mock('@/components/ui/reliability-badge', () => ({
  ReliabilityBadge: (props: unknown) => ({ type: 'reliability-badge', props }),
}));

import { createFixtureState } from '@campus-ball/shared/mock';
import { BlockedMark } from '@/components/player/blocked-mark';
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

    const reject = buttons(RosterRow({ now: NOW, player, onReject }))
      .find((button) => button.props.label === 'Reject');
    expect(reject?.props.tone).toBe('warning');
    reject?.props.onPress();
    expect(onReject).toHaveBeenCalledOnce();
  });

  it('carries the manager role in both the visible mark and spoken row label', () => {
    const player = createFixtureState().matches[0]?.players.find((candidate) => candidate.isVerified);
    if (!player) throw new Error('Missing verified player fixture');

    const row = RosterRow({ now: NOW, player, squadRole: 'manager' }) as ReactElement<{
      accessibilityLabel: string;
      children: unknown;
    }>;
    const roles = findProps(row, 'role');

    expect(row.props.accessibilityLabel).toContain('squad manager');
    expect(roles).toContain('manager');
  });

  /**
   * **CV-165b.** The roster used to answer "is this person blocked" by renaming the row to
   * *"Blocked player"* and nulling their avatar and rating. That mask is gone — one treatment
   * everywhere — so the row keeps the real name and carries a mark instead.
   *
   * **Both halves are asserted because either alone can regress silently.** A mark with no spoken
   * label is invisible to VoiceOver, since this row sets `accessibilityLabel` on its container and
   * that discards every child label; a label with no mark is invisible to everyone else.
   */
  it('marks a blocked player without touching their name', () => {
    const player = createFixtureState().matches[0]?.players.find((candidate) => candidate.isVerified);
    if (!player) throw new Error('Missing verified player fixture');

    const marked = RosterRow({ now: NOW, player, blocked: true }) as ReactElement<{ accessibilityLabel: string }>;
    const plain = RosterRow({ now: NOW, player, blocked: false }) as ReactElement<{ accessibilityLabel: string }>;

    expect(marked.props.accessibilityLabel).toContain(`${player.displayName}, blocked`);
    expect(marked.props.accessibilityLabel).not.toContain('Blocked player');
    expect(plain.props.accessibilityLabel).not.toContain('blocked');
    expect(hasType(marked, BlockedMark)).toBe(true);
    expect(hasType(plain, BlockedMark)).toBe(false);
  });
});

function findProps(node: unknown, name: string): unknown[] {
  if (Array.isArray(node)) return node.flatMap((child) => findProps(child, name));
  if (node === null || typeof node !== 'object') return [];
  const element = node as ReactElement<Record<string, unknown> & { children?: unknown }>;
  const own = name in element.props ? [element.props[name]] : [];
  return [...own, ...findProps(element.props.children, name)];
}

/** Whether a component of this type appears anywhere in the returned element tree. */
function hasType(node: unknown, type: unknown): boolean {
  if (Array.isArray(node)) return node.some((child) => hasType(child, type));
  if (node === null || typeof node !== 'object') return false;
  const element = node as ReactElement<{ children?: unknown }>;
  return element.type === type || hasType(element.props?.children, type);
}
