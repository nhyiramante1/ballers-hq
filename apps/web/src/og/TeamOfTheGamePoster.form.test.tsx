import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { GameTeamCard } from '@/server/match/team-of-the-game-card';
import { TeamOfTheGamePoster } from './TeamOfTheGamePoster';

it.each(['light', 'dark'] as const)('renders filled bright triangles from the shared field, never from a displayed score (%s)', theme => {
  const card: GameTeamCard = { version: 'fixture', matchId: 'form-proof', squad: 'Form FC', kickoffAt: '2026-10-19T17:00:00Z', timezone: 'America/New_York', venue: 'Field',
    players: [
      { id: 'above', name: 'Above Player', number: 1, colour: 'green', position: 'gk', score: 8, formDirection: 'up', xPercent: 50, yPercent: 86 },
      { id: 'below', name: 'Below Player', number: 2, colour: 'white', position: 'def', score: 7.8, formDirection: 'down', xPercent: 20, yPercent: 62 },
      { id: 'equal', name: 'Equal Player', number: 3, colour: 'green', position: 'mid', score: 8, formDirection: null, xPercent: 80, yPercent: 38 },
      { id: 'hidden', name: 'Hidden Player', number: 4, colour: 'white', position: 'fwd', score: null, formDirection: 'up', xPercent: 50, yPercent: 14 },
    ] };
  const html = renderToStaticMarkup(<TeamOfTheGamePoster card={card} theme={theme} shirtSources={{}} turfSource="data:image/png;base64," />);
  expect([...html.matchAll(/data-testid="game-team-form-([^"]+)"/g)].map(match => match[1])).toEqual(['above', 'below']);
  expect(html).toContain('points="5,1.5 9.5,9 0.5,9" fill="#2ee66b"');
  expect(html).toContain('points="0.5,2 9.5,2 5,9.5" fill="#ff3b3b"');
  expect(html).not.toContain('game-team-score-hidden');
  expect(html).toContain('>80<');
  expect(html).toContain('Day scores vs overall:');
  expect(html).not.toContain('↑'); expect(html).not.toContain('↓'); expect(html).not.toContain('★');
});
