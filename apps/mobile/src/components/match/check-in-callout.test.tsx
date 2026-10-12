import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({ primary: '#19823b', onPrimary: '#ffffff' }),
}));

import { CheckInCallout } from './check-in-callout';

describe('CheckInCallout', () => {
  it('gives a long venue both visible title lines without weakening the accessible action', () => {
    const markup = renderToStaticMarkup(
      <CheckInCallout
        prompt={{
          phase: 'started',
          venueName: 'Riverside Training Ground',
          title: 'Check in at Riverside Training Ground',
          line: 'Started 12 min ago. Late still counts, so check in.',
        }}
        onCheckIn={() => {}}
      />,
    );

    expect(markup).toContain('Riverside Training Ground');
    expect(markup).not.toContain('>Check in at Riverside Training Ground<');
    expect(markup).toContain('aria-label="Check in at Riverside Training Ground. Started 12 min ago. Late still counts, so check in."');
  });
});
