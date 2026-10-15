import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createRevealPreviewApi } from '@/lib/reveal-preview-api';

vi.mock('expo-image', () => ({ Image: ({ source }: { source: { uri?: string } }) => createElement('img', { src: source?.uri, alt: 'podium' }) }));
vi.mock('expo-router', () => ({ router: { push: vi.fn() } }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
vi.mock('@/hooks/use-match-api', () => ({ useMatchApi: () => ({ me: vi.fn() }) }));

import { MatchRevealBlock } from './match-reveal-block';

describe('tonight finished-match reveal', () => {
  it('does not display even a supplied podium version before the actual reveal', async () => {
    const [match] = await createRevealPreviewApi().listMatches();
    const html = renderToStaticMarkup(<MatchRevealBlock match={{ ...match, ratingReceived: { status: 'pending' }, mvpResult: { status: 'pending' }, podiumCardVersion: 'pv1-test' } as typeof match} viewerId={null} />);
    expect(html).toBe('');
  });
  it('displays the versioned server podium, personal card and rater link without personal sharing', async () => {
    const api = createRevealPreviewApi();
    const [match] = await api.listMatches();
    const profile = await api.me();
    const html = renderToStaticMarkup(<MatchRevealBlock match={{ ...match, title: 'Actual title', podiumCardVersion: 'pv1-test' } as typeof match} viewerId={profile.id} />);
    expect(html).toContain('Match Podium');
    expect(html).toContain('/podium?theme=dark');
    expect(html).toContain('pv1-test');
    expect(html).toContain('Actual title');
    expect(html).toContain('See who rated you');
    expect(html).not.toContain('Share my rating');
    expect(html).not.toContain('Share my rating share card');
  });
  it('uses the pd3 server podium directly, so app places, source captions and scales cannot drift', async () => {
    const [match] = await createRevealPreviewApi().listMatches();
    const html = renderToStaticMarkup(<MatchRevealBlock match={{ ...match, podiumCardVersion: 'pd3-filled-places' }} viewerId={null} />);
    expect(html.match(/<img/g)).toHaveLength(1);
    expect(html).toContain('/podium?theme=dark');
    expect(html).toContain('v=pd3-filled-places');
    expect(html).not.toContain('Not enough data');
    expect(html).not.toContain('Theo Brandt');
  });
});
