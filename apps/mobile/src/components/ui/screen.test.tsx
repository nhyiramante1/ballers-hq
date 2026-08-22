import type { ReactElement } from 'react';
import { ScrollView } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/use-theme', () => ({ useTheme: () => ({ background: '#000000', warning: '#ffff00', onWarning: '#000000', divider: '#222222' }) }));
vi.mock('@/providers/experience-mode-provider', () => ({ useExperienceMode: () => ({ mode: 'real', returnToChoices: vi.fn() }) }));
vi.mock('react-native-safe-area-context', async () => {
  const { View } = await import('react-native');
  return { SafeAreaView: View };
});

import { Screen } from './screen';

type TestElement = ReactElement<{ children?: unknown; scrollEnabled?: boolean }>;

function findByType(node: unknown, type: unknown): TestElement | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findByType(child, type);
      if (found) return found;
    }
    return null;
  }
  if (node === null || typeof node !== 'object') return null;
  const element = node as TestElement;
  if (element.type === type) return element;
  return findByType(element.props?.children, type);
}

describe('Screen scroll ownership', () => {
  it('forwards a temporary scroll lock to its native ScrollView', () => {
    const output = Screen({ children: 'lineup editor', scrollEnabled: false });
    const scrollView = findByType(output, ScrollView);

    expect(scrollView).not.toBeNull();
    expect(scrollView?.props.scrollEnabled).toBe(false);
  });

  it('keeps ordinary screens scrollable by default', () => {
    const output = Screen({ children: 'ordinary screen' });
    expect(findByType(output, ScrollView)?.props.scrollEnabled).toBe(true);
  });
});
