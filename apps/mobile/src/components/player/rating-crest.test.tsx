import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

/**
 * `expo-image` reads `__DEV__` at module load, which vitest does not define, so any suite that
 * transitively imports `PlayerBadge` fails at *collection* rather than in a test. Same trap
 * CV-101 hit with `expo-symbols` and CV-102 avoided with a type-only import; the badge now
 * renders a real asset, so the value import is unavoidable here and gets stubbed instead.
 */
vi.mock('expo-image', () => ({ Image: 'Image' }));
// CV-117: the manager mark is now an expo-symbols icon, same trap, same fix — see its use
// across this codebase (action-button.test.tsx, roster-row.test.tsx, and others).
vi.mock('expo-symbols', () => ({ SymbolView: (props: unknown) => ({ type: 'symbol-view', props }) }));

vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({ border: '#cccccc', backgroundElement: '#ffffff' }),
}));

import { RatingCrest } from './rating-crest';

describe('RatingCrest rating layout', () => {
  it('reserves internal trailing space for a two-digit rating without tightening the shared line height', () => {
    const output = RatingCrest({
      player: {
        id: '10000000-0000-4000-8000-000000000001',
        displayName: 'Nhyira Mante',
        nickname: null,
        avatarUrl: null,
        snapHandle: 'mante_jnr',
        positions: ['fwd', 'mid'],
        jerseyNo: 11,
        rating: 80,
        isProvisional: false,
        matchesPlayed: 3,
        badge: 'always',
        showRate: 0.9,
        punctualityMinutes: 1,
        isFoundingMember: false,
        ogBadgeRevealedAt: null,
      },
    }) as ReactElement<{ children: ReactElement[] }>;
    const numberColumn = output.props.children[2] as ReactElement<{ children: ReactElement[]; style: object }>;
    const number = numberColumn.props.children[0] as ReactElement<{ style: object }>;

    expect(StyleSheet.flatten(numberColumn.props.style)).toMatchObject({ minWidth: 84, flexShrink: 0 });
    const numberStyle = StyleSheet.flatten(number.props.style);
    expect(numberStyle).toMatchObject({ minWidth: 76, paddingRight: 4 });
    expect(numberStyle).not.toHaveProperty('lineHeight');
  });

  it('can hand matches and contact to a wide context rail without changing its identity line', () => {
    const output = RatingCrest({
      player: {
        id: '10000000-0000-4000-8000-000000000001',
        displayName: 'Nhyira Mante',
        nickname: null,
        avatarUrl: null,
        snapHandle: 'mante_jnr',
        positions: ['fwd'],
        jerseyNo: 11,
        rating: 80,
        isProvisional: false,
        matchesPlayed: 3,
        badge: 'always',
        showRate: 0.9,
        punctualityMinutes: 1,
        isFoundingMember: false,
        ogBadgeRevealedAt: null,
      },
      detailsShown: false,
    }) as ReactElement<{ children: ReactElement[] }>;
    const identity = output.props.children[1] as ReactElement<{ children: unknown[] }>;

    expect(identity.props.children[1]).toBeTruthy();
    expect(identity.props.children[2]).toBe(false);
    expect(identity.props.children[3]).toBe(false);
  });
});
