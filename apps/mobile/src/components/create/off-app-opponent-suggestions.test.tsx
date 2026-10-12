import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/squad/squad-crest', () => ({ SquadCrestMark: () => 'CREST' }));
vi.mock('@/components/themed-text', () => ({ ThemedText: ({ children }: { children: unknown }) => children }));
vi.mock('@/constants/theme', () => ({ Radius: { md: 8 }, Spacing: { one: 4, two: 8, compact: 12 } }));
vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({ primary: '#fff', border: '#999', backgroundElement: '#000' }),
}));

import { OffAppOpponentSuggestions } from './off-app-opponent-suggestions';

describe('OffAppOpponentSuggestions', () => {
  it('offers the on-app squad without removing the different-team path', () => {
    const markup = renderToStaticMarkup(
      <OffAppOpponentSuggestions
        rows={[{
          id: 'unatletico',
          name: 'Unatletico Madrid',
          handle: 'unatletico-madrid',
          crest: null,
          memberCount: 4,
          reason: 'close',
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
});
