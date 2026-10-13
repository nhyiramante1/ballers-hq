import type { PlayerSummary } from '@campus-ball/shared/contract';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

/**
 * Same collection-time traps the neighbouring suites document: `expo-image` reads `__DEV__` at
 * module load and `expo-symbols` needs a stand-in, both reached transitively through `PlayerBadge`.
 */
vi.mock('expo-image', () => ({ Image: 'Image' }));
vi.mock('expo-router', () => ({ router: { push: () => {} } }));
vi.mock('expo-symbols', () => ({ SymbolView: (props: unknown) => ({ type: 'symbol-view', props }) }));
vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    background: '#000',
    backgroundElement: '#111',
    backgroundSelected: '#222',
    border: '#333',
    primary: '#0f0',
    text: '#fff',
    textSecondary: '#aaa',
    warning: '#fa0',
  }),
}));

import { BlockedMark } from './blocked-mark';
import { PlayerRow, shownNickname } from './player-row';

function flatten(node: ReactNode): ReactElement[] {
  if (Array.isArray(node)) return node.flatMap(flatten);
  if (!isValidElement(node)) return [];
  const children = (node.props as { children?: ReactNode }).children;
  return [node, ...flatten(children)];
}

function player(overrides: Partial<PlayerSummary> = {}): PlayerSummary {
  return {
    id: 'p1',
    displayName: 'Grace',
    nickname: null,
    avatarUrl: null,
    snapHandle: null,
    positions: ['midfielder'],
    jerseyNo: 8,
    rating: 82,
    isProvisional: false,
    matchesPlayed: 12,
    badge: 'always',
    showRate: 0.9,
    punctualityMinutes: -2,
    isFoundingMember: false,
    ogBadgeRevealedAt: null,
    ...overrides,
  } as PlayerSummary;
}

/**
 * **CV-165.** Un-excluding put blocked people back into every list; these pin the half that keeps
 * that honest. Without the mark a blocked person is indistinguishable from anyone else, and the
 * only feedback available is an invite that fails.
 */
describe('PlayerRow marks a player the viewer has blocked', () => {
  it('renders the blocked mark only when the viewer blocked this player', () => {
    const marked = flatten(PlayerRow({ player: player(), blocked: true }));
    const plain = flatten(PlayerRow({ player: player(), blocked: false }));

    expect(marked.some((element) => element.type === BlockedMark)).toBe(true);
    expect(plain.some((element) => element.type === BlockedMark)).toBe(false);
  });

  /**
   * **The mark must be spoken, and its own label cannot do it.** The row sets an
   * `accessibilityLabel` on its container, which collapses the card into one accessibility element
   * and discards every child label — so a mark that only labelled itself would be visible and
   * silent. This asserts the container's label, which is the string actually read out.
   */
  it('announces the block in the row label rather than relying on the mark alone', () => {
    const marked = PlayerRow({ player: player(), blocked: true }) as ReactElement<{ accessibilityLabel: string }>;
    const plain = PlayerRow({ player: player(), blocked: false }) as ReactElement<{ accessibilityLabel: string }>;

    expect(marked.props.accessibilityLabel).toContain('Grace, blocked');
    expect(plain.props.accessibilityLabel).toContain('Grace');
    expect(plain.props.accessibilityLabel).not.toContain('blocked');
  });

  /**
   * **Absent by default, deliberately.** Every existing call site omitted the prop, and a mark
   * that defaulted on would accuse everybody. This is the assertion that would fail if the default
   * were ever flipped to make some call site "work".
   */
  it('shows no mark when the caller says nothing about the block state', () => {
    const row = flatten(PlayerRow({ player: player() }));

    expect(row.some((element) => element.type === BlockedMark)).toBe(false);
  });
});

describe('shownNickname', () => {
  it('shows a nickname that differs from the name and hides one that repeats it', () => {
    expect(shownNickname({ displayName: 'Kwame Asante', nickname: 'Speedy' })).toBe('Speedy');
    expect(shownNickname({ displayName: 'Kwame Asante', nickname: ' kwame asante ' })).toBeNull();
    expect(shownNickname({ displayName: 'Kwame Asante', nickname: null })).toBeNull();
  });
});
