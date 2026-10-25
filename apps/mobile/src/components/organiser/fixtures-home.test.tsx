import { renderToStaticMarkup } from 'react-dom/server';
import { type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-router', () => ({ router: { push: vi.fn() } }));
vi.mock('@/components/referrals/recruiting-announcement', () => ({ RecruitingAnnouncement: () => null }));
vi.mock('react-native', async () => {
  const React = await vi.importActual<typeof import('react')>('react');
  return {
    Platform: { select: (options: { default?: unknown; web?: unknown }) => options.web ?? options.default },
    View: ({ children }: { children?: ReactNode }) => React.createElement('div', null, children),
    Pressable: ({ children, testID, onPress }: { children?: ReactNode; testID?: string; onPress?: () => void }) =>
      React.createElement('button', { 'data-testid': testID, onClick: onPress }, children),
    StyleSheet: { create: (styles: unknown) => styles },
  };
});
vi.mock('@/components/themed-text', async () => {
  const React = await vi.importActual<typeof import('react')>('react');
  return {
    ThemedText: ({ children, type = 'default', style }: {
      children?: ReactNode;
      type?: string;
      style?: { fontWeight?: string };
    }) => React.createElement('span', {
      'data-type': type,
      'data-font-weight': style?.fontWeight,
    }, children),
  };
});
vi.mock('@/components/ui/action-button', async () => {
  const React = await vi.importActual<typeof import('react')>('react');
  return { ActionButton: ({ label }: { label: string }) => React.createElement('button', null, label) };
});
vi.mock('@/components/ui/corner-action-button', () => ({ CornerActionButton: () => null }));
vi.mock('@/components/ui/how-it-works', async () => {
  const React = await vi.importActual<typeof import('react')>('react');
  return { HowItWorks: () => React.createElement('div', null, 'How it works') };
});
vi.mock('@/components/ui/loading-ball', () => ({ CenteredLoadingScreen: () => null }));
vi.mock('@/components/ui/match-row-compact', () => ({ MatchRowCompact: () => null }));
vi.mock('@/components/ui/screen', async () => {
  const React = await vi.importActual<typeof import('react')>('react');
  return { Screen: ({ children }: { children?: ReactNode }) => React.createElement('main', null, children) };
});
vi.mock('@/hooks/use-matches', () => ({
  useMatches: () => ({ matches: [], loading: false, error: null, refresh: vi.fn() }),
}));
vi.mock('@/hooks/use-wide-web-layout', () => ({ useWideWebLayout: () => false }));
vi.mock('@/components/organiser/organiser-wide-context', () => ({ FixturesWideContext: () => null }));

import { FixturesHome } from './fixtures-home';

describe('empty organiser Fixtures hierarchy', () => {
  it('keeps the screen title above the first-fixture prompt', () => {
    const markup = renderToStaticMarkup(<FixturesHome />);

    expect(markup).toContain('<span data-type="section">Fixtures</span>');
    expect(markup).toContain(
      '<span data-type="default" data-font-weight="800">Run your first fixture</span>',
    );
    expect(markup.indexOf('>Fixtures</span>')).toBeLessThan(
      markup.indexOf('>Run your first fixture</span>'),
    );
    expect(markup).toContain('Something off or missing?');
    expect(markup.indexOf('home-feedback')).toBeGreaterThan(markup.indexOf('Run your first fixture'));
  });
});
