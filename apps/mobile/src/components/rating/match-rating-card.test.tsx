import type { MatchSummary } from '@campus-ball/shared/contract';
import { RATING_WINDOW_MS } from '@campus-ball/shared';
import { createReviewFixtureState, createMockApi } from '@campus-ball/shared/mock';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
const seams = vi.hoisted(() => ({ push: vi.fn(), actions: [] as { label: string; onPress(): void }[] }));
vi.mock('expo-router', () => ({ router: { push: seams.push } }));
vi.mock('@/hooks/use-theme', () => ({ useTheme: () => ({ primary: '#77d787', backgroundSelected: '#223b29', backgroundElement: '#fff' }) }));
vi.mock('@/components/themed-text', () => ({ ThemedText: ({ children }: { children?: import('react').ReactNode }) => children }));
vi.mock('@/components/ui/action-button', () => ({ ActionButton: (props: { label: string; onPress(): void }) => { seams.actions.push(props); return props.label; } }));
import { MatchRatingCard } from './match-rating-card';
const match = { id: 'match-one', title: 'Monday ball', venue: { name: 'Field' }, squad: { name: 'EZ DUB' }, viewer: { canRate: true, hasRatedTeammates: false, ratingsGiven: [], ratingsReceivedCount: 2 } } as unknown as MatchSummary;
beforeEach(() => { seams.actions.length = 0; seams.push.mockReset(); });
it('names the unrated match and opens its rating screen', () => {
  const html = renderToStaticMarkup(<MatchRatingCard match={match} />);
  expect(html).toContain('Rate your teammates from Monday ball');
  expect(seams.actions[0]?.label).toBe('Rate players');
  seams.actions[0]!.onPress();
  expect(seams.push).toHaveBeenCalledWith('/rate/match-one');
});
it.each([undefined, null, 0, 2, 4])('keeps the edit button after rating, even with count %s', count => {
  const html = renderToStaticMarkup(<MatchRatingCard match={{ ...match, viewer: { ...match.viewer, hasRatedTeammates: true, ratingsReceivedCount: count } }} />);
  expect(html).toContain('You have rated.');
  expect(seams.actions[0]?.label).toBe('Change ratings');
  if (count === 2) expect(html).toContain('One more needed for your rating to lock');
});
it.each([1, 2])('shows %s genuinely new candidates and retains the same route', count => {
  const html = renderToStaticMarkup(<MatchRatingCard match={{ ...match, viewer: { ...match.viewer, hasRatedTeammates: true, newPlayersToRate: count } }} />);
  expect(html).toContain(`${count} new ${count === 1 ? 'player' : 'players'} to rate`);
  expect(seams.actions[0]?.label).toBe('Rate new players');
  seams.actions[0]!.onPress();
  expect(seams.push).toHaveBeenCalledWith('/rate/match-one');
});
it('hides the entire card when the server closes the window', () => {
  expect(renderToStaticMarkup(<MatchRatingCard match={{ ...match, viewer: { ...match.viewer, canRate: false } }} />)).toBe('');
  expect(seams.actions).toEqual([]);
});

it('keeps the demo rating card open until sixteen hours after full time, then closes it', async () => {
  const seed = createReviewFixtureState();
  const finished = seed.matches.find(candidate => candidate.status === 'completed')!;
  const end = new Date(seed.now.getTime() - 60 * 60_000);
  finished.endedAt = end.toISOString();
  delete seed.ratingsRevealedAt[finished.id];
  const api = createMockApi(seed);
  api.advanceTo(new Date(end.getTime() + RATING_WINDOW_MS - 1));
  const before = (await api.listMatches()).find(candidate => candidate.id === finished.id)!;
  expect(before.viewer.canRate).toBe(true);
  expect(renderToStaticMarkup(<MatchRatingCard match={before} />)).toContain('match-rating-card');
  api.advanceTo(new Date(end.getTime() + RATING_WINDOW_MS));
  const after = (await api.listMatches()).find(candidate => candidate.id === finished.id)!;
  expect(after.viewer.canRate).toBe(false);
  expect(renderToStaticMarkup(<MatchRatingCard match={after} />)).toBe('');
});
