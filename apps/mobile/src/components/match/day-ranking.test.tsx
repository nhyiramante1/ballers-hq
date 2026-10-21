import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { DayRanking } from './day-ranking';

it('renders places, hidden scores, own scores and unranked players without inventing scores', () => {
  const html = renderToStaticMarkup(<DayRanking rows={[
    { matchPlayerId: 'a', userId: 'a', displayName: 'First', rank: 1, score: 8.6, hidden: false, isViewer: false },
    { matchPlayerId: 'b', userId: 'b', displayName: 'Private', rank: 2, score: null, hidden: true, isViewer: false },
    { matchPlayerId: 'c', userId: 'c', displayName: 'My name', rank: 2, score: 8.2, hidden: true, isViewer: true },
    { matchPlayerId: 'd', userId: 'd', displayName: 'Unqualified', rank: null, score: null, hidden: false, isViewer: false },
  ]} />);
  expect(html).toContain('Full ranking');
  expect(html).toContain('Place 2, Private, Hidden');
  expect(html).toContain('Place 2, My name, you, 82');
  expect(html).toContain('Unranked, Unqualified, Not enough ratings');
  expect(html).toContain('>86<');
  expect(html).toContain('>82<');
  expect(html.indexOf('First')).toBeLessThan(html.indexOf('Unqualified'));
});

it('is absent on older servers and until a ranking is available', () => {
  for (const rows of [undefined, null, []]) expect(renderToStaticMarkup(<DayRanking rows={rows} />)).toBe('');
});
