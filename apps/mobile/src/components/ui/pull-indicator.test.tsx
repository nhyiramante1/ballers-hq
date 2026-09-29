import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';

import { ThemedText } from '@/components/themed-text';
import { PullIndicator } from './pull-indicator';

type Node = ReactElement<{ children?: unknown; accessibilityLiveRegion?: string }>;

function findByType(node: unknown, type: unknown): Node | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findByType(child, type);
      if (found) return found;
    }
    return null;
  }
  if (node === null || typeof node !== 'object') return null;
  const element = node as Node;
  if (element.type === type) return element;
  return findByType(element.props?.children, type);
}

describe('deliberate pull indicator', () => {
  it('reserves no space at rest', () => {
    expect(PullIndicator({ stage: 'idle' })).toBeNull();
  });

  it.each([
    ['pulling', 'Pull further to refresh'],
    ['armed', 'Release to refresh'],
    ['refreshing', 'Refreshing…'],
  ] as const)('announces the %s state as %s', (stage, copy) => {
    const output = PullIndicator({ stage });
    if (output === null) throw new Error(`${stage} unexpectedly rendered nothing`);
    expect(output.props.accessibilityLiveRegion).toBe('polite');
    expect(findByType(output, ThemedText)?.props.children).toBe(copy);
  });
});
