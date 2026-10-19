import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createMockApi, createReviewFixtureState, FIXTURE_ANCHOR } from '@campus-ball/shared/mock';
vi.mock('@/components/squad/squad-crest', () => ({ SquadCrestMark: () => null }));
vi.mock('@/components/ui/match-card', () => ({ kickoffLabel: () => 'Sun, Oct 18' }));
import { HomeResultArtwork } from './home-result-artwork';
const api = createMockApi(createReviewFixtureState(FIXTURE_ANCHOR));
it('keeps a disputed score off the artwork, while showing an undisputed pending score with its tag', async () => {
  const match = await api.getMatchBySlug('review-squad-completed');
  const base = { ...match, opponentName: 'Visitors', result: { ...match.result!, outcome: 'home_win' as const, homeScore: 3, awayScore: 1 } };
  const disputed = renderToStaticMarkup(<HomeResultArtwork match={{ ...base, result: { ...base.result, status: 'disputed' } }} />);
  expect(disputed).not.toContain('3:1');
  expect(disputed).toContain('Full time');
  const pending = renderToStaticMarkup(<HomeResultArtwork match={{ ...base, result: { ...base.result, status: 'pending' } }} />);
  expect(pending).toContain('3:1');
  expect(pending).toContain('PENDING');
});
describe('single-squad identity', () => {
  it('uses the title, then falls back to the squad name without inventing an opponent', async () => {
    const match = await api.getMatchBySlug('review-squad-completed');
    for (const title of ['EZ DUB', null]) {
      const html = renderToStaticMarkup(<HomeResultArtwork match={{ ...match, awaySquad: null, opponentName: null, result: null, title }} />);
      expect(html).toContain(title || match.squad.name);
      expect(html).toContain('FULL TIME');
      expect(html).not.toContain('SQUAD GAME');
      expect(html).not.toContain('SQUAD V SQUAD');
    }
  });
});
