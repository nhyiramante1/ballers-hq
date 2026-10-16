import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ResultPoster } from './ResultPoster';
import type { PublicMatch } from '@campus-ball/shared/contract';
import type { ResultCardData } from '@/server/match/result-card';

const match: PublicMatch = { slug: 'local-match', status: 'settled', venueName: 'Phi Chi', venueArea: 'Test', kickoffAt: '2026-10-15T23:00:00Z', timezone: 'UTC', minPlayers: 10, counts: { confirmed: 12, guestsPending: 0, expectedTurnout: 12, checkedIn: 12 }, guestSquadChoices: [], players: [], roles: [] };
const card: ResultCardData = { id: 'local-match', status: 'settled', home: { name: 'Home', crest: null }, away: null, opponentName: 'Visitors', result: null, score: { home: 3, away: 1, pending: false }, playedCount: 12, ratingsRevealed: true, mvp: { name: 'Maya', score: 98, dayRating: 9.8, raterCount: 3, voted: true } };

describe('result poster day-rating scale', () => {
  it.each(['feed', 'story'] as const)('shows 0–100 in both headline and figure (%s)', format => {
    const html = renderToStaticMarkup(<ResultPoster match={match} card={card} format={format} theme="dark" crestSources={{}} dayLabel="Thu, Oct 15" kickoffTime="7:00 PM" />);
    expect(html).toContain('Maya steals the show with a 98.');
    expect(html).toContain('>98<');
    expect(html).not.toContain('9.8 / 10');
  });
});
