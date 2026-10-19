import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ResultPoster, resultPosterSize } from './ResultPoster';
import { ImageResponse } from 'next/og';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { loadResultPosterCrestSources, resultPosterBoldFont, resultPosterAppIcon } from './result-poster-assets.server';
import { loadPodiumShirtSources } from './podium-assets.server';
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
    expect(html).toMatch(/Maya[^<]*98|98[^<]*Maya/);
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
      expect(html).toContain('white-space:nowrap');
      expect(html).not.toContain('width:62%');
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

describe('#305 rendered headline stages and long full-width titles', () => {
  const cases: Array<[string, ResultCardData]> = [
    ['crest', { ...card, title: 'Jama Boys vs Black Stars', home: { name: 'Jama Boys', crest: { id: 'lion', primary: 'crimson', secondary: 'gold' } }, away: null, opponentName: null, score: null, mvp: null, ratingsRevealed: false }],
    ['kits', { ...card, title: 'Jama Boys vs Black Stars', home: { name: 'Black', crest: null, kit: 'black' }, away: { name: 'White', crest: null, kit: 'white' }, opponentName: null, score: { home: 9, away: 9, pending: false }, mvp: null, ratingsRevealed: false }],
    ['near-perfect', { ...card, mvp: { name: 'Xanku', dayRating: 9.8, score: 98, raterCount: 4, voted: true } }],
    ['narrow', { ...card, score: { home: 2, away: 3, pending: true }, mvp: null, ratingsRevealed: false }],
    ['goalless', { ...card, score: { home: 0, away: 0, pending: false }, mvp: null, ratingsRevealed: false }],
  ];
  it.each(cases)('renders %s with factual copy in both themes', async (name, fixture) => {
    const crestSources = await loadResultPosterCrestSources([fixture.home.crest, fixture.away?.crest]);
    const shirtSources = await loadPodiumShirtSources(['black','white']);
    for (const theme of ['light', 'dark'] as const) {
      const element = <ResultPoster match={{ ...match, venueName: 'Phi Chi Field' }} card={fixture} format="feed" theme={theme} crestSources={crestSources} shirtSources={shirtSources} appIconSrc={await resultPosterAppIcon} dayLabel="Sun, Oct 18" kickoffTime="5:00 PM" />;
      const html = renderToStaticMarkup(element);
      if (name === 'crest' || name === 'kits') { expect(html).toContain('Jama Boys vs Black Stars'); expect(html).toContain('white-space:nowrap'); }
      const response = new ImageResponse(element, { ...resultPosterSize('feed'), fonts: [{ name: 'Inter', data: await resultPosterBoldFont, weight: 700, style: 'normal' }] });
      const bytes = Buffer.from(await response.arrayBuffer()); expect(bytes.readUInt32BE(20)).toBe(1120);
      if (process.env.HEADLINE_EVIDENCE_DIR) { await mkdir(process.env.HEADLINE_EVIDENCE_DIR, { recursive: true }); await writeFile(join(process.env.HEADLINE_EVIDENCE_DIR, `${name}-${theme}.png`), bytes); }
    }
  }, 20000);
});
