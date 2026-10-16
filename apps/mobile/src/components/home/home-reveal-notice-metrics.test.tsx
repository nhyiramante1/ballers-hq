import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, type TextStyle } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
vi.mock('expo-router', () => ({ router: { push: vi.fn() } }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
import { HomeRevealNotice } from './home-reveal-notice';
import { createRevealedMatchApi } from '@/screen-tests/fixtures/revealed-match';
import { Section } from '@/components/ui/section';
import { ActionButton } from '@/components/ui/action-button';
import { Spacing } from '@/constants/theme';

type Node = ReactElement<{ children?: ReactNode; type?: string; style?: TextStyle; allowFontScaling?: boolean }>;
function nodes(node: ReactNode): Node[] {
  return Children.toArray(node).flatMap(child => {
    if (!isValidElement(child)) return [];
    const element = child as Node;
    return [element, ...nodes(element.props.children)];
  });
}

describe('Home revealed rating local ink metrics', () => {
  it('reduces only local card spacing, leaving the primary button and text unconstrained', async () => {
    const api = createRevealedMatchApi();
    const [match] = await api.listMatches();
    const elements = nodes(HomeRevealNotice({ match, viewer: await api.me() }));
    const section = elements.find(element => element.type === Section)!;
    expect(StyleSheet.flatten(section.props.style)).toEqual({ paddingVertical: Spacing.compact, gap: Spacing.one });
    const button = elements.find(element => element.type === ActionButton)!;
    expect(button.props.style).toBeUndefined();
  });
  // React Native glyph rasterisation/scaled text still requires a physical-device check.
  it.each([[1, '20'], [3.8, '76'], [5, '100']] as const)('keeps the scoreboard and its ink room at %s stars', async (averageStars, display) => {
    const api = createRevealedMatchApi();
    const [match] = await api.listMatches();
    const viewer = await api.me();
    const tree = HomeRevealNotice({ match: { ...match, ratingReceived: { status: 'revealed', averageStars, raterNames: ['A', 'B', 'C'] } }, viewer });
    const elements = nodes(tree);
    const rating = elements.find(element => element.props.type === 'scoreboard')!;
    expect(rating.props.children).toBe(display);
    expect(rating.props.allowFontScaling).not.toBe(false);
    const style = StyleSheet.flatten(rating.props.style);
    expect(style).toMatchObject({ lineHeight: 80, letterSpacing: 0, flexShrink: 0, includeFontPadding: true });
    expect(style.paddingVertical).toBeGreaterThan(0);
    expect(style.paddingHorizontal).toBeGreaterThan(0);
    expect(style).not.toHaveProperty('fontSize'); // Do not shrink the shared scoreboard to hide clipping.
    const figure = elements.find(element => Children.toArray(element.props.children)
      .some(child => isValidElement<{ type?: string }>(child) && child.props.type === 'scoreboard'));
    expect(StyleSheet.flatten(figure?.props.style)).toMatchObject({ alignItems: 'center', minWidth: 120, flexShrink: 0 });
    const columns = elements.find(element => StyleSheet.flatten(element.props.style)?.flexWrap === 'wrap');
    expect(StyleSheet.flatten(columns?.props.style)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
  });
});
