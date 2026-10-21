import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({ mode: 'dark' }));
vi.mock('react', async original => ({ ...await original<object>(), useState: () => [{ width: 353.78125, height: 285.671875 }, () => {}], useMemo: (calculate: () => unknown) => calculate() }));
vi.mock('react-native', async original => ({ ...await original<object>(), PixelRatio: { get: () => 3 } }));
vi.mock('@/providers/theme-preference-provider', () => ({ useThemePreference: () => fixture }));
import { AngledPitchSurface } from './angled-pitch-surface';

type Element = ReactElement<{ style?: object; children?: unknown }>;
function paint(node: unknown): Element[] {
  if (Array.isArray(node)) return node.flatMap(paint);
  if (!node || typeof node !== 'object' || !('props' in node)) return [];
  const element = node as Element;
  // Expand the two local leaf components (Stripe and Segment), retaining native Views.
  if (typeof element.type === 'function' && ['Stripe', 'Segment'].includes(element.type.name)) {
    return paint((element.type as (props: Element['props']) => Element)(element.props));
  }
  return [element, ...paint(element.props.children)];
}

describe('pitch stroke joints', () => {
  it.each(['light', 'dark'])('uses uniform round, opaque, overlapping strokes in %s with no extra joint Views', mode => {
    fixture.mode = mode;
    const nodes = paint(AngledPitchSurface());
    const lines = nodes.map(n => StyleSheet.flatten(n.props.style)).filter(s => s && 'transform' in s);
    expect(lines.length).toBeGreaterThan(100);
    expect(nodes.length).toBe(lines.length + 3); // outer surface + turf + centre spot
    for (const line of lines) {
      expect(line).toMatchObject({ height: 4 / 3, borderRadius: 2 / 3, backgroundColor: mode === 'dark' ? '#8c9296' : '#90979b' });
    }
  });
});
