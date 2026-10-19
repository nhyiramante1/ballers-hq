import type { MatchDetail } from '@campus-ball/shared/contract';
import { createMockApi, createReviewFixtureState, FIXTURE_ANCHOR } from '@campus-ball/shared/mock';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-router', () => ({ router: { push: vi.fn() } }));
vi.mock('@/hooks/use-theme', () => ({ useTheme: () => ({ backgroundElement: '#fff', border: '#ddd' }) }));
vi.mock('@/components/themed-text', () => ({ ThemedText: ({ children }: { children?: unknown }) => children ?? null }));
vi.mock('@/components/home/home-result-artwork', () => ({ HomeResultArtwork: () => 'result-poster-marker' }));
vi.mock('@/components/match/result-card-share', () => ({
  ResultCardPoster: () => 'result-poster-marker',
  ShareResultButton: () => 'share-button-marker',
}));
vi.mock('@/components/ui/action-button', () => ({ ActionButton: () => null }));

import { HomeResultBanner } from './home-result-banner';

async function ratedMatch(): Promise<MatchDetail> {
  const match = await createMockApi(createReviewFixtureState(FIXTURE_ANCHOR)).getMatchBySlug('review-squad-completed');
  return { ...match, viewer: { ...match.viewer, hasRatedTeammates: true } };
}

describe('rated-by progress under the Home result poster', () => {
  it.each([false, true])('places the supplied timeline after artwork and before share actions (compact: %s)', async compact => {
    const html = renderToStaticMarkup(<HomeResultBanner match={await ratedMatch()} compact={compact} actions timeline="finished-timeline-marker" />);
    expect(html.indexOf('result-poster-marker')).toBeLessThan(html.indexOf('finished-timeline-marker'));
    expect(html.indexOf('finished-timeline-marker')).toBeLessThan(html.indexOf('share-button-marker'));
    expect(html.match(/finished-timeline-marker/g)).toHaveLength(1);
  });
  it('renders the lead poster without the thumbnail strip or duplicate score copy', async () => {
    const match = await ratedMatch();
    const html = renderToStaticMarkup(<HomeResultBanner match={match} />);
    expect(html).toContain('result-poster-marker');
    expect(html).toContain('share-button-marker');
    expect(html).toContain('aria-label="Open last match"');
    expect(html).not.toContain('LAST TIME');
  });
  it.each([false, true])('places the line below the poster and before actions (compact: %s)', async compact => {
    const match = await ratedMatch();
    expect(match.viewer.canRate).toBe(true);
    for (const count of [0, 1, 2, 4]) {
      const html = renderToStaticMarkup(<HomeResultBanner
        match={{ ...match, viewer: { ...match.viewer, ratingsReceivedCount: count } }} compact={compact} actions />);
      const progress = `${count} ${count === 1 ? 'teammate has' : 'teammates have'} rated you so far.`;
      expect(html).toContain(progress);
      expect(html.indexOf('result-poster-marker')).toBeLessThan(html.indexOf(progress));
      expect(html.indexOf(progress)).toBeLessThan(html.indexOf('share-button-marker'));
      expect(html.split('You have rated.')).toHaveLength(2);
      if (count < 3) expect(html).toContain(`${['Zero', 'One', 'Two', 'Three'][3 - count]} more needed for your rating to lock.`);
      else expect(html).not.toContain('more needed');
    }
  });

  it.each([false, true])('hides the line before rating, after reveal or without a count (compact: %s)', async compact => {
    const match = await ratedMatch();
    for (const viewer of [
      { ...match.viewer, canRate: false },
      { ...match.viewer, hasRatedTeammates: false, ratingsGiven: [] },
      { ...match.viewer, ratingsReceivedCount: null },
      { ...match.viewer, ratingsReceivedCount: undefined },
    ]) {
      const html = renderToStaticMarkup(<HomeResultBanner match={{ ...match, viewer }} compact={compact} actions />);
      expect(html).not.toContain('You have rated.');
      expect(html).toContain('result-poster-marker');
    }
  });
});
