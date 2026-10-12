import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/squad/squad-crest', () => ({ SquadCrestMark: () => 'CREST' }));
vi.mock('@/components/themed-text', () => ({ ThemedText: ({ children }: { children: unknown }) => children }));
vi.mock('@/constants/theme', () => ({ Radius: { md: 8 }, Spacing: { one: 4, two: 8, compact: 12 } }));
vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({ primary: '#fff', border: '#999', backgroundElement: '#000' }),
}));

import { OffAppOpponentSuggestions } from './off-app-opponent-suggestions';

const candidate = {
  id: 'unatletico',
  name: 'Unatletico Madrid',
  handle: 'unatletico-madrid',
  crest: null,
  memberCount: 4,
  reason: 'close' as const,
};

function findPressable(node: ReactNode, label: string): ReactElement<{ onPress(): void }> | null {
  if (node === null || node === undefined || typeof node === 'boolean' ||
    typeof node === 'string' || typeof node === 'number') return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findPressable(child, label);
      if (found) return found;
    }
    return null;
  }
  if (typeof node === 'object' && 'props' in node) {
    const element = node as ReactElement<{
      accessibilityLabel?: string;
      children?: ReactNode;
      onPress?: () => void;
    }>;
    if (element.props.accessibilityLabel === label && element.props.onPress) {
      return element as ReactElement<{ onPress(): void }>;
    }
    return findPressable(element.props.children, label);
  }
  return null;
}

describe('OffAppOpponentSuggestions', () => {
  it('offers the on-app squad without removing the different-team path', () => {
    const markup = renderToStaticMarkup(
      <OffAppOpponentSuggestions
        rows={[{
          ...candidate,
        }]}
        onCallAgainst={() => {}}
        onDifferentTeam={() => {}}
      />,
    );

    expect(markup).toContain('Did you mean the squad on the app?');
    expect(markup).toContain('Call against Unatletico Madrid instead');
    expect(markup).toContain('4 members');
    expect(markup).toContain('No, a different team');
  });

  it('returns the exact on-app squad when the suggested action is pressed', () => {
    const onCallAgainst = vi.fn();
    const tree = OffAppOpponentSuggestions({
      rows: [candidate],
      onCallAgainst,
      onDifferentTeam: vi.fn(),
    });

    findPressable(tree, 'Call against Unatletico Madrid instead')?.props.onPress();

    expect(onCallAgainst).toHaveBeenCalledOnce();
    expect(onCallAgainst).toHaveBeenCalledWith(candidate);
  });

  it('keeps the typed off-app path actionable after a suggestion appears', () => {
    const onDifferentTeam = vi.fn();
    const tree = OffAppOpponentSuggestions({
      rows: [candidate],
      onCallAgainst: vi.fn(),
      onDifferentTeam,
    });

    findPressable(tree, 'No, a different team')?.props.onPress();

    expect(onDifferentTeam).toHaveBeenCalledOnce();
  });
});
