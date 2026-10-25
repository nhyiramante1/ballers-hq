import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { gameTeamFixture } from '@/screen-tests/fixtures/team-of-the-game';
import { TeamOfTheGame } from './team-of-the-game';
import { setPitchStyle } from '@/lib/pitch-style';

vi.mock('expo-image', () => ({ Image: 'img' }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
vi.mock('@/providers/theme-preference-provider', () => ({ useThemePreference: () => ({ mode: 'dark' }) }));

it('renders the real pitch and seven real-shirt markers with day scores, not cumulative scores', async () => {
  setPitchStyle('flat');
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

// Owner, standing rule restated 2026-10-25: no achievement badges on formations. #363 had added
// one beside the lineup shirt; this pinned that, and now pins its absence.
it('draws no achievement badge on the Team of the Game formation, whichever badge a player shows', async () => {
  const match = await gameTeamFixture(4);
  match.players[0]!.displayedBadge = 'recruiter';
  match.players[1]!.displayedBadge = 'founder';
  const html = renderToStaticMarkup(<TeamOfTheGame match={match} viewerId={null} />);
  expect(html).not.toContain('aria-label="Recruiter"');
  expect(html).not.toContain('aria-label="Founding member"');
});

it('uses the same full-size flat pitch for small and large teams, retaining the saved angled preference', async () => {
  const small = await gameTeamFixture(4), large = await gameTeamFixture(14);
  const render = (match: typeof small) => renderToStaticMarkup(<TeamOfTheGame match={match} viewerId={null} />);
  setPitchStyle('flat');
  expect(render(small)).toContain('Full flat pitch');
  expect(render(large)).toContain('Full flat pitch');
  for (const match of [small, await gameTeamFixture(8), await gameTeamFixture(10), await gameTeamFixture(12), large]) {
    const html = render(match);
    expect(html).toContain('aspect-ratio:0.7');
    expect(html).not.toContain('top:-100%');
    expect(html).not.toContain('height:200%');
  }
  setPitchStyle('angled');
  expect(render(small)).toContain('Full angled pitch');
  expect(render(large)).toContain('Full angled pitch');
  expect(render(large)).toContain('Share Team of the Game');
  setPitchStyle('flat');
});

it.each(['flat', 'angled'] as const)('shows shaped form arrows beside day scores on the %s pitch, withholding hidden and legacy arrows', async style => {
  setPitchStyle(style);
  const match = await gameTeamFixture(8);
  match.dayRanking = match.dayRanking!.map((row, i) => ({ ...row,
    formDirection: i === 1 ? 'down' : 'up', hidden: i === 2 }));
  delete match.dayRanking[3]!.formDirection; // older server
  const html = renderToStaticMarkup(<TeamOfTheGame match={match} viewerId="user-2" />);
  expect(html).toContain('rating-form-player-0'); expect(html).toContain('rating-form-player-1');
  expect(html).not.toContain('rating-form-player-2'); expect(html).not.toContain('rating-form-player-3');
  expect(html).toContain('Player 0, GK, day score 99, above overall rating');
  expect(html).toContain('Player 1, DEF, day score 98, below overall rating');
  expect(html).not.toContain('day score 97');
  expect(html).toContain('▲'); expect(html).toContain('▼');
  expect(html).toContain('rgba(46,230,107,1.00)'); expect(html).toContain('rgba(255,59,59,1.00)');
  setPitchStyle('flat');
});
