import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StyleSheet, type TextStyle } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
const seams = vi.hoisted(() => ({ width: 393, fontScale: 1, score: null as { children: unknown; style: TextStyle } | null, jerseyWidths: [] as number[] }));
vi.mock('react-native', async original => ({ ...await original<object>(), useWindowDimensions: () => ({ width: seams.width, height: 900, scale: 3, fontScale: seams.fontScale }) }));
vi.mock('@/components/player/jersey-card', () => ({ JerseyCard: ({ width }: { width: number }) => { seams.jerseyWidths.push(width); return null; } }));
vi.mock('@/components/themed-text', () => ({ ThemedText: (props: { type?: string; children: unknown; style: TextStyle }) => {
  if (props.type === 'scoreboard') seams.score = props;
  return createElement('span', null, props.children as string);
} }));
import { PersonalRatingCard } from './personal-rating-card';

describe('personal rating ink and column budget', () => {
  it.each([320, 375, 393])('keeps every 20–100 score inside its column at %s px, with normal/enlarged text', width => {
    seams.width = width;
    for (const scale of [1, 1.3]) {
      seams.fontScale = scale; seams.jerseyWidths = [];
      for (let value = 20; value <= 100; value++) {
        renderToStaticMarkup(<PersonalRatingCard data={{ header: { title: 'Match', summary: 'Squad', date: 'Wednesday' }, displayName: 'Player', nickname: null, jerseyNo: 8, squadName: 'Squad', day: value / 10, current: 81 }} />);
        expect(seams.score?.children).toBe(String(value));
        const style = StyleSheet.flatten(seams.score!.style);
        expect(style).toMatchObject({ paddingHorizontal: 8, letterSpacing: 0.5, fontVariant: ['tabular-nums'], overflow: 'visible', flexShrink: 0, includeFontPadding: true });
        expect(style).not.toHaveProperty('width'); expect(style).not.toHaveProperty('maxWidth');
        const columnWidth = (width - 80) / 2.2;
        const inkAndInsets = Number(style.fontSize) * scale * String(value).length * 0.65 + 16 + String(value).length * 0.5 * scale;
        expect(inkAndInsets).toBeLessThanOrEqual(columnWidth);
      }
      expect(new Set(seams.jerseyWidths).size).toBe(1);
    }
  });
});
