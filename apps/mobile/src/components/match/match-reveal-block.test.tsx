import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createRevealedMatchApi } from '@/screen-tests/fixtures/revealed-match';
import { podiumCardUrl } from '@/lib/share-podium';

const theme = vi.hoisted(() => ({ mode: 'dark' as 'dark' | 'light' }));
vi.mock('@/providers/theme-preference-provider', () => ({ useThemePreference: () => theme }));

vi.mock('expo-image', () => ({ Image: ({ source, style }: { source: { uri?: string }; style: { aspectRatio?: number } }) => createElement('img', { src: source?.uri, alt: 'podium', 'data-aspect-ratio': style.aspectRatio }) }));
const seams = vi.hoisted(() => ({ focus: [] as (() => void)[], markSeen: vi.fn() }));
vi.mock('expo-router', () => ({ router: { push: vi.fn() }, useFocusEffect: (callback: () => void) => { seams.focus.push(callback); } }));
vi.mock('@/lib/reveal-seen-store', () => ({ markRevealSeen: seams.markSeen }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
vi.mock('@/hooks/use-match-api', () => ({ useMatchApi: () => ({ me: vi.fn() }) }));

import { MatchPodium, MatchRevealBlock } from './match-reveal-block';

describe('tonight finished-match reveal', () => {
  it('puts Full ranking under the podium only after an actual reveal marker', async () => {
    const [match] = await createRevealedMatchApi().listMatches();
    const dayRanking = [{ matchPlayerId: 'test', userId: null, displayName: 'Day ranking player', rank: 1, score: 8.6, hidden: false, isViewer: false }];
    const render = (ratingsRevealedAt: string | null) => renderToStaticMarkup(<MatchRevealBlock match={{ ...match, podiumCardVersion: 'pd7-test', ratingsRevealedAt, dayRanking }} viewerId={null} />);
    for (const marker of [null, new Date(Date.now() + 60000).toISOString()]) expect(render(marker)).not.toContain('Full ranking');
    const html = render(new Date(Date.now() - 1000).toISOString());
    expect(html.indexOf('Match Podium')).toBeLessThan(html.indexOf('Full ranking'));
    expect(html).toContain('Day ranking player');
  });
  it.each(['dark', 'light'] as const)('uses the exact versioned server image, not a separately recoloured native podium (%s)', async mode => {
    theme.mode = mode;
    const [match] = await createRevealedMatchApi().listMatches();
    const version = 'pd7-match-seeded-shirts';
    const html = renderToStaticMarkup(<><MatchPodium match={{ ...match, podiumCardVersion: version }} /><MatchRevealBlock match={{ ...match, podiumCardVersion: version }} viewerId={null} /></>);
    const expected = podiumCardUrl(match.slug, mode, version).replaceAll('&', '&amp;');
    expect(html).toContain(`src="${expected}"`);
    expect(html.match(/<img/g)).toHaveLength(1);
    theme.mode = 'dark';
  });

  it('records seen only when an available reveal is opened on the focused match screen', async () => {
    const api = createRevealedMatchApi();
    const [match] = await api.listMatches();
    const viewer = await api.me();
    seams.focus = [];
    seams.markSeen.mockClear();
    renderToStaticMarkup(<MatchRevealBlock match={match} viewerId={viewer.id} />);
    expect(seams.markSeen).not.toHaveBeenCalled();
    seams.focus.at(-1)!();
    expect(seams.markSeen).toHaveBeenCalledWith(viewer.id, match.id);
    seams.markSeen.mockClear();
    renderToStaticMarkup(<MatchRevealBlock match={{ ...match, ratingReceived: { status: 'pending' }, mvpResult: { status: 'pending' } }} viewerId={viewer.id} />);
    seams.focus.at(-1)!();
    expect(seams.markSeen).not.toHaveBeenCalled();
  });
  it('does not display even a supplied podium version before the actual reveal', async () => {
    const [match] = await createRevealedMatchApi().listMatches();
    const html = renderToStaticMarkup(<MatchRevealBlock match={{ ...match, ratingReceived: { status: 'pending' }, mvpResult: { status: 'pending' }, podiumCardVersion: 'pv1-test' } as typeof match} viewerId={null} />);
    expect(html).toBe('');
  });
  it('displays the versioned server podium, personal card and rater link without personal sharing', async () => {
    const api = createRevealedMatchApi();
    const [match] = await api.listMatches();
    const profile = await api.me();
    const html = renderToStaticMarkup(<><MatchPodium match={{ ...match, title: 'Actual title', podiumCardVersion: 'pv1-test' } as typeof match} /><MatchRevealBlock match={{ ...match, title: 'Actual title', podiumCardVersion: 'pv1-test' } as typeof match} viewerId={profile.id} /></>);
    expect(html).toContain('Match Podium');
    expect(html).toContain('/podium?theme=dark');
    expect(html).toContain('pv1-test');
    expect(html).toContain('Actual title');
    expect(html).toContain('See who rated you');
    expect(html).not.toContain('Share my rating');
    expect(html).not.toContain('Share my rating share card');
  });
  it('uses the versioned server podium directly with the compact canvas ratio', async () => {
    const [match] = await createRevealedMatchApi().listMatches();
    const html = renderToStaticMarkup(<><MatchPodium match={{ ...match, podiumCardVersion: 'pd4-filled-hundred' }} /><MatchRevealBlock match={{ ...match, podiumCardVersion: 'pd4-filled-hundred' }} viewerId={null} /></>);
    expect(html.match(/<img/g)).toHaveLength(1);
    expect(html).toContain('/podium?theme=dark');
    expect(html).toContain('v=pd4-filled-hundred');
    expect(html).toContain(`data-aspect-ratio="${1080 / 1040}"`);
    expect(html).not.toContain('Not enough data');
    expect(html).not.toContain('Theo Brandt');
  });
});
