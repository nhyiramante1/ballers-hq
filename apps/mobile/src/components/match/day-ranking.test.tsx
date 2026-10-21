import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { DayRanking, DayRankingContent } from './day-ranking';

vi.mock('expo-symbols', () => ({ SymbolView: () => null }));

it('renders places, hidden scores, own scores and unranked players without inventing scores', () => {
  const html = renderToStaticMarkup(<DayRankingContent expanded onToggle={() => {}} rows={[
    { matchPlayerId: 'a', userId: 'a', displayName: 'First', rank: 1, score: 8.6, hidden: false, isViewer: false },
    { matchPlayerId: 'b', userId: 'b', displayName: 'Private', rank: 2, score: null, hidden: true, isViewer: false },
    { matchPlayerId: 'c', userId: 'c', displayName: 'My name', rank: 2, score: 8.2, hidden: true, isViewer: true },
    { matchPlayerId: 'd', userId: 'd', displayName: 'Unqualified', rank: null, score: null, hidden: false, isViewer: false },
  ]} />);
  expect(html).toContain('Full ranking');
  expect(html).toContain('Place 2, Private, Hidden');
  expect(html).toContain('Place 2, My name, you, 82');
  expect(html).not.toContain(' (you)');
  expect(html).toContain('day-ranking-you-c');
  expect(html).not.toContain('day-ranking-you-a');
  expect(html).toContain('★');
  expect(html).toContain('aria-hidden="true"');
  expect(html).toContain('Unranked, Unqualified, Not enough ratings');
  expect(html).toContain('>86<');
  expect(html).toContain('>82<');
  expect(html.indexOf('First')).toBeLessThan(html.indexOf('Unqualified'));
});

const roster = (viewer = 1) => Array.from({ length: 22 }, (_, index) => ({
  matchPlayerId: `row-${index + 1}`, userId: `user-${index + 1}`, displayName: `Player ${index + 1}`,
  rank: index < 20 ? index + 1 : null, score: index < 20 ? 9.9 - index / 10 : null,
  hidden: false, isViewer: index + 1 === viewer,
}));

it('defaults to five ranked rows and labels the actual full count', () => {
  const html = renderToStaticMarkup(<DayRanking rows={roster()} />);
  expect(html.match(/data-testid="day-ranking-row-/g)).toHaveLength(5);
  expect(html).toContain('Show all 22');
  expect(html).toContain('aria-expanded="false"');
  expect(html).not.toContain('day-ranking-gap');
  expect(html).not.toContain('Not enough ratings');
});

it('keeps the ranked viewer in 14th below the top five with a gap', () => {
  const html = renderToStaticMarkup(<DayRanking rows={roster(14)} />);
  expect(html.match(/data-testid="day-ranking-row-/g)).toHaveLength(6);
  expect(html).toContain('day-ranking-gap');
  expect(html).toContain('Place 14, Player 14, you, 86');
  expect(html).toContain('day-ranking-you-row-14');
  expect(html).not.toContain('day-ranking-row-6"');
  expect(html).not.toContain('day-ranking-row-21"');
});

it('shows all ranked and unranked players only when expanded, including an unranked viewer', () => {
  const rows = roster(22);
  const collapsed = renderToStaticMarkup(<DayRanking rows={rows} />);
  expect(collapsed).not.toContain('day-ranking-row-22"');
  const expanded = renderToStaticMarkup(<DayRankingContent rows={rows} expanded onToggle={() => {}} />);
  expect(expanded.match(/data-testid="day-ranking-row-/g)).toHaveLength(22);
  expect(expanded).toContain('Unranked, Player 22, you, Not enough ratings');
  expect(expanded).toContain('day-ranking-you-row-22');
  expect(expanded).toContain('Show less');
  expect(expanded).toContain('aria-expanded="true"');
  expect(expanded).not.toContain('day-ranking-gap');
});

it('does not offer expansion when every row is already shown', () => {
  const html = renderToStaticMarkup(<DayRanking rows={roster().slice(0, 4)} />);
  expect(html).not.toContain('Show all');
  expect(html.match(/data-testid="day-ranking-row-/g)).toHaveLength(4);
});

it('is absent on older servers and until a ranking is available', () => {
  for (const rows of [undefined, null, []]) expect(renderToStaticMarkup(<DayRanking rows={rows} />)).toBe('');
});
