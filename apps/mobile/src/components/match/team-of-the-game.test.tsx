import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { gameTeamFixture } from '@/screen-tests/fixtures/team-of-the-game';
import { TeamOfTheGame } from './team-of-the-game';

vi.mock('expo-image', () => ({ Image: 'img' }));
vi.mock('@/providers/theme-preference-provider', () => ({ useThemePreference: () => ({ mode: 'dark' }) }));

it('renders the real pitch and seven real-shirt markers with day scores, not cumulative scores', async () => {
  const match = await gameTeamFixture();
  match.dayRanking![0] = { ...match.dayRanking![0]!, hidden: true };
  const html = renderToStaticMarkup(<TeamOfTheGame match={match} viewerId="user-0" />);
  expect(html).toContain('Team of the Game');
  expect(html).toContain('7 of 14 rated players');
  expect(html.match(/data-testid="game-team-/g)).toHaveLength(7);
  expect(html.match(/<img/g)).toHaveLength(8); // Turf plus seven existing PlayerJersey images.
  expect(html).toContain('Player 0, GK');
  expect(html).not.toContain('day score 99');
  expect(html).toContain('Player 1, DEF, day score 98');
  expect(html).not.toContain('>51<');
  expect(html).not.toContain('>99<');
});

it('renders a small team of two, and hides if the reveal marker is missing', async () => {
  const match = await gameTeamFixture(4);
  const html = renderToStaticMarkup(<TeamOfTheGame match={match} viewerId={null} />);
  expect(html).toContain('2 of 4 rated players');
  expect(html.match(/data-testid="game-team-/g)).toHaveLength(2);
  expect(renderToStaticMarkup(<TeamOfTheGame match={{ ...match, ratingsRevealedAt: null }} viewerId={null} />)).toBe('');
});
