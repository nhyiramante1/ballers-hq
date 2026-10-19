import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ResultPoster, resultPosterSize } from './ResultPoster';
import { ImageResponse } from 'next/og';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { resultPosterBoldFont, resultPosterAppIcon } from './result-poster-assets.server';
import type { PublicMatch } from '@campus-ball/shared/contract';
import type { ResultCardData } from '@/server/match/result-card';

const match: PublicMatch = { slug: 'local-match', status: 'settled', venueName: 'Phi Chi', venueArea: 'Test', kickoffAt: '2026-10-15T23:00:00Z', timezone: 'UTC', minPlayers: 10, counts: { confirmed: 12, guestsPending: 0, expectedTurnout: 12, checkedIn: 12 }, guestSquadChoices: [], players: [], roles: [] };
const card: ResultCardData = { id: 'local-match', status: 'settled', home: { name: 'Home', crest: null }, away: null, opponentName: 'Visitors', result: null, score: { home: 3, away: 1, pending: false }, playedCount: 12, ratingsRevealed: true, mvp: { name: 'Maya', score: 98, dayRating: 9.8, raterCount: 3, voted: true } };

describe('result poster day-rating scale', () => {
  it('renders the compact feed canvas in both themes and retains the story size', async () => {
    expect(resultPosterSize('feed')).toEqual({ width: 1080, height: 1120 });
    expect(resultPosterSize('story')).toEqual({ width: 1080, height: 1920 });
    for (const theme of ['light', 'dark'] as const) {
      const response = new ImageResponse(<ResultPoster match={match} card={card} format="feed" theme={theme} appIconSrc={await resultPosterAppIcon} dayLabel="Thu, Oct 15" kickoffTime="7:00 PM" />, { ...resultPosterSize('feed'), fonts: [{ name: 'Inter', data: await resultPosterBoldFont, weight: 700, style: 'normal' }] });
      const bytes = Buffer.from(await response.arrayBuffer());
      expect(bytes.readUInt32BE(20)).toBe(1120);
      if (process.env.PODIUM_EVIDENCE_DIR) {
        await mkdir(process.env.PODIUM_EVIDENCE_DIR, { recursive: true });
        await writeFile(join(process.env.PODIUM_EVIDENCE_DIR, `result-${theme}.png`), bytes);
      }
    }
  }, 20_000); // two full PNG renders; the 5 s default timed out under a loaded release run
  it.each(['feed', 'story'] as const)('shows 0–100 in both headline and figure (%s)', format => {
    const html = renderToStaticMarkup(<ResultPoster match={match} card={card} format={format} theme="dark" crestSources={{}} dayLabel="Thu, Oct 15" kickoffTime="7:00 PM" />);
    expect(html).toContain('Maya steals the show with a 98.');
    expect(html).toContain('>98<');
    expect(html).not.toContain('9.8 / 10');
  });
});

describe('#268 single-squad shared poster', () => {
  it.each(['feed', 'story'] as const)('renders a complete full-time badge and titled single-squad card (%s)', async format => {
    for (const theme of ['dark', 'light'] as const) {
      const single = { ...card, title: 'EZ DUB', away: null, opponentName: null, result: null, score: null, mvp: null };
      const element = <ResultPoster match={match} card={single} format={format} theme={theme} dayLabel="Sun, Oct 18" kickoffTime="5:00 PM" />;
      const html = renderToStaticMarkup(element);
      expect(html).toContain('EZ DUB');
      expect(html).toContain('FULL TIME');
      expect(html).toContain('width:62%');
      const response = new ImageResponse(element, { ...resultPosterSize(format), fonts: [{ name: 'Inter', data: await resultPosterBoldFont, weight: 700, style: 'normal' }] });
      const bytes = Buffer.from(await response.arrayBuffer());
      expect(bytes.readUInt32BE(20)).toBe(resultPosterSize(format).height);
      if (process.env.HOME_EVIDENCE_DIR) {
        await mkdir(process.env.HOME_EVIDENCE_DIR, { recursive: true });
        await writeFile(join(process.env.HOME_EVIDENCE_DIR, `single-${format}-${theme}.png`), bytes);
      }
    }
  });
  it('uses the squad name when a single-squad match has no title', () => {
    const html = renderToStaticMarkup(<ResultPoster match={match} card={{ ...card, title: ' ', opponentName: null, score: null }} format="feed" theme="dark" dayLabel="Sun" kickoffTime="5PM" />);
    expect(html).toContain('Home');
    expect(html).not.toContain('SQUAD GAME');
  });
});
