import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Pressable, StyleSheet } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { contrastRatio } from '@campus-ball/shared/theme';

const seams = vi.hoisted(() => ({ visible: true, mode: 'dark' as 'dark' | 'light', dismiss: vi.fn() }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
vi.mock('@/hooks/use-first-visit-hint', () => ({ useFirstVisitHint: () => ({ visible: seams.visible, dismiss: seams.dismiss }) }));
vi.mock('@/hooks/use-theme', async () => {
  const { Colors } = await import('@/constants/theme');
  return { useTheme: () => Colors[seams.mode] };
});
import { Colors, MinTouchTarget } from '@/constants/theme';
import { FIRST_VISIT_HINTS, hintSurfaceColor, type FirstVisitHintId } from '@/view-models/first-visit-hints';
import { FirstVisitHint } from './first-visit-hint';

function walk(node: ReactNode): ReactElement<Record<string, any>>[] {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(walk);
  const element = node as ReactElement<Record<string, any>>;
  return [element, ...walk(element.props?.children)];
}
beforeEach(() => { seams.visible = true; seams.mode = 'dark'; seams.dismiss.mockReset(); });
describe.each(['light', 'dark'] as const)('shared hint treatment in %s', mode => {
  it.each(Object.keys(FIRST_VISIT_HINTS) as FirstVisitHintId[])('labels %s as a tip and keeps its existing title/body', id => {
    seams.mode = mode;
    const html = renderToStaticMarkup(<FirstVisitHint id={id} />);
    expect(html).toContain('TIP');
    expect(html).toContain(FIRST_VISIT_HINTS[id].title);
    expect(html).toContain(FIRST_VISIT_HINTS[id].body);
    expect(html).toContain('Got it');
    expect(html).toContain(`first-visit-hint-${id}`);
  });
  it('uses a distinct opaque tint, a left accent, readable text and a quiet 44-point dismiss button', () => {
    seams.mode = mode;
    const element = FirstVisitHint({ id: 'squad' })!;
    const surface = StyleSheet.flatten(element.props.style);
    const theme = Colors[mode];
    expect(surface.backgroundColor).toBe(hintSurfaceColor(theme));
    expect(surface.backgroundColor).not.toBe(theme.backgroundSelected);
    expect(surface.borderLeftWidth).toBeGreaterThanOrEqual(4);
    expect(contrastRatio(theme.text, surface.backgroundColor)).toBeGreaterThanOrEqual(7);
    expect(contrastRatio(theme.primary, surface.backgroundColor)).toBeGreaterThanOrEqual(4.5);
    const control = walk(element).find(node => node.type === Pressable)!;
    const style = StyleSheet.flatten(control.props.style({ pressed: false }));
    expect(style.minHeight).toBeGreaterThanOrEqual(MinTouchTarget);
    expect(style.minWidth).toBeGreaterThanOrEqual(MinTouchTarget);
    expect(style.backgroundColor).toBeUndefined();
    expect(control.props.accessibilityLabel).toBe('Got it: Your squad');
    control.props.onPress();
    expect(seams.dismiss).toHaveBeenCalledTimes(1);
  });
});
it('does not flash a hidden, loading or already-dismissed hint', () => {
  seams.visible = false;
  expect(renderToStaticMarkup(<FirstVisitHint id="squad" />)).toBe('');
});
