import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({ border: '#cccccc', backgroundElement: '#ffffff' }),
}));

import { RatingCrest } from './rating-crest';

describe('RatingCrest rating layout', () => {
  it('reserves enough trailing width and line height for a two-digit rating', () => {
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

    expect(StyleSheet.flatten(numberColumn.props.style)).toMatchObject({ minWidth: 76, flexShrink: 0 });
    expect(StyleSheet.flatten(number.props.style)).toMatchObject({ minWidth: 68, lineHeight: 64 });
  });
});
